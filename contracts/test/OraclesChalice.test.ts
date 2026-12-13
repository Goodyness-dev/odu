import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import type { OraclesChalice, OraclesChalice__factory } from "../typechain-types";

describe("OraclesChalice (Zama FHEVM)", function () {
  let contract: OraclesChalice;
  let contractAddress: string;
  let player1: HardhatEthersSigner;
  let player2: HardhatEthersSigner;

  const Phase = {
    WAITING_OPPONENT: 0n,
    ACTIVE: 1n,
    AWAITING_REVEAL: 2n,
    FINISHED: 3n,
  };

  async function resolveCurrentReveal(matchId: bigint, caller: HardhatEthersSigner = player1) {
    const handle = await contract.getActiveChaliceHandle(matchId);
    const publicResult = await fhevm.publicDecrypt([handle]);
    const decoded = ethers.AbiCoder.defaultAbiCoder().decode(
      ["bool"],
      publicResult.abiEncodedClearValues,
    );
    const clearIsVenom = Boolean(decoded[0]);

    const tx = await contract
      .connect(caller)
      .resolveReveal(matchId, clearIsVenom, publicResult.decryptionProof);
    await tx.wait();
    return { handle, clearIsVenom, publicResult };
  }

  beforeEach(async function () {
    if (!fhevm.isMock) {
      this.skip();
    }
    [, player1, player2] = await ethers.getSigners();
    const factory = (await ethers.getContractFactory("OraclesChalice")) as OraclesChalice__factory;
    contract = await factory.deploy();
    await contract.waitForDeployment();
    contractAddress = await contract.getAddress();
  });

  it("creates a Solo match with 3 HP, 2V/4N chamber, and guaranteed Oracle's Eye", async function () {
    const tx = await contract.connect(player1).createSoloMatch();
    await tx.wait();

    const matchId = 1n;
    const state = await contract.getMatchPublicState(matchId);
    expect(state.mode).to.equal(0n);
    expect(state.phase).to.equal(Phase.ACTIVE);
    expect(state.player1).to.equal(player1.address);
    expect(state.activeActor).to.equal(player1.address);
    expect(state.hp1).to.equal(3n);
    expect(state.hp2).to.equal(3n);
    expect(state.reloadCount).to.equal(1n);
    expect(state.initialVenom).to.equal(2n);
    expect(state.remainingVenom).to.equal(2n);

    const [inv1] = await contract.getInventories(matchId);
    expect(inv1.oraclesEye).to.be.greaterThanOrEqual(1n);

    const handles = await contract.getChaliceHandles(matchId);
    expect(handles.length).to.equal(6);
    for (const h of handles) {
      expect(h).to.not.equal(ethers.ZeroHash);
    }
  });

  it("enforces ACL isolation on Oracle's Eye private FHE.allow peek", async function () {
    await (await contract.connect(player1).createSoloMatch()).wait();
    const matchId = 1n;

    const handle = await contract.getActiveChaliceHandle(matchId);

    // Before using Oracle's Eye, player1 cannot user-decrypt
    let failedBefore = false;
    try {
      await fhevm.userDecryptEbool(handle, contractAddress, player1);
    } catch {
      failedBefore = true;
    }
    expect(failedBefore).to.equal(true);

    // Player 1 uses Oracle's Eye -> private FHE.allow granted solely to player1
    await (await contract.connect(player1).useOraclesEye(matchId)).wait();
    expect(await contract.hasPeekedActive(matchId, player1.address)).to.equal(true);

    const peekedVal = await fhevm.userDecryptEbool(handle, contractAddress, player1);
    expect(typeof peekedVal).to.equal("boolean");

    // Player 2 must STILL be blocked from decrypting the private handle
    let player2Blocked = false;
    try {
      await fhevm.userDecryptEbool(handle, contractAddress, player2);
    } catch {
      player2Blocked = true;
    }
    expect(player2Blocked).to.equal(true);

    // Cannot peek the same chalice twice
    await expect(contract.connect(player1).useOraclesEye(matchId)).to.be.revertedWithCustomError(
      contract,
      "AlreadyPeeked",
    );

    // Public reveal matches the privately peeked value
    await (await contract.connect(player1).drink(matchId, true)).wait();
    const { clearIsVenom } = await resolveCurrentReveal(matchId, player1);
    expect(clearIsVenom).to.equal(peekedVal);
  });

  it("rejects tampered cleartexts in FHE.checkSignatures and blocks proof replay", async function () {
    await (await contract.connect(player1).createSoloMatch()).wait();
    const matchId = 1n;

    await (await contract.connect(player1).drink(matchId, true)).wait();
    const handle = await contract.getActiveChaliceHandle(matchId);
    const publicResult = await fhevm.publicDecrypt([handle]);
    const decoded = ethers.AbiCoder.defaultAbiCoder().decode(
      ["bool"],
      publicResult.abiEncodedClearValues,
    );
    const clearIsVenom = Boolean(decoded[0]);

    // Tampered cleartext must revert
    await expect(
      contract.connect(player1).resolveReveal(matchId, !clearIsVenom, publicResult.decryptionProof),
    ).to.be.reverted;

    // Valid proof succeeds
    await (
      await contract.connect(player1).resolveReveal(matchId, clearIsVenom, publicResult.decryptionProof)
    ).wait();

    // Replay must revert (if Oracle bot triggered AWAITING_REVEAL, handle changed; if ACTIVE, InvalidPhase)
    await expect(
      contract.connect(player1).resolveReveal(matchId, clearIsVenom, publicResult.decryptionProof),
    ).to.be.reverted;
  });

  it("preserves exact 2V/4N distribution across Reload 1 and escalates to 3V/3N on Reload 2", async function () {
    // Use 1v1 PvP so both sides just drink Nectar/targetSelf or force rival safely without premature death?
    // Even simpler: in PvP we can control both players and alternate targetSelf=false only if needed,
    // or verify Reload 1 -> Reload 2 when total Venom in Reload 1 is only 2 and each player has 3 HP!
    // If P1 targets P2 with first 2 venoms? Wait: 2 venoms split across P1 (1) and P2 (1) means NOBODY can die in Reload 1!
    await (await contract.connect(player1).createPvpMatch()).wait();
    const matchId = 1n;
    await (await contract.connect(player2).joinPvpMatch(matchId)).wait();

    let venomCount = 0;
    let nectarCount = 0;

    for (let step = 0; step < 6; step++) {
      const stateBefore = await contract.getMatchPublicState(matchId);
      const actor = stateBefore.activeActor === player1.address ? player1 : player2;
      const otherHp = actor === player1 ? stateBefore.hp2 : stateBefore.hp1;

      // Keep damage balanced so neither hits 0 HP during Reload 1 (only 2 Venoms exist vs 3+3=6 total HP)
      const targetSelf = otherHp <= 1n ? true : false;
      await (await contract.connect(actor).drink(matchId, targetSelf)).wait();
      const { clearIsVenom } = await resolveCurrentReveal(matchId, actor);
      if (clearIsVenom) venomCount++;
      else nectarCount++;
    }

    expect(venomCount).to.equal(2);
    expect(nectarCount).to.equal(4);

    const stateAfter = await contract.getMatchPublicState(matchId);
    expect(stateAfter.phase).to.equal(Phase.ACTIVE);
    expect(stateAfter.reloadCount).to.equal(2n);
    expect(stateAfter.cursor).to.equal(0n);
    expect(stateAfter.initialVenom).to.equal(3n);
    expect(stateAfter.remainingVenom).to.equal(3n);
  });

  it("handles Nectar extra turn, Blood Oath 2x damage, Antidote heal, and Shatter", async function () {
    // Deterministic PvP setup: play until we verify Nectar extra turn + Blood Oath / Antidote / Shatter
    await (await contract.connect(player1).createPvpMatch()).wait();
    const matchId = 1n;
    await (await contract.connect(player2).joinPvpMatch(matchId)).wait();

    // Test Antidote revert at full HP if player1 holds one
    const [inv1] = await contract.getInventories(matchId);
    if (inv1.antidote > 0n) {
      await expect(contract.connect(player1).useAntidote(matchId)).to.be.revertedWithCustomError(
        contract,
        "HpAlreadyFull",
      );
    }

    // Player 1 peeks chalice 0 with guaranteed Oracle's Eye
    const handle0 = await contract.getActiveChaliceHandle(matchId);
    await (await contract.connect(player1).useOraclesEye(matchId)).wait();
    const isVenom0 = await fhevm.userDecryptEbool(handle0, contractAddress, player1);

    if (!isVenom0) {
      // Drink self on known Nectar -> must keep turn!
      await (await contract.connect(player1).drink(matchId, true)).wait();
      await resolveCurrentReveal(matchId, player1);
      const after = await contract.getMatchPublicState(matchId);
      expect(after.activeActor).to.equal(player1.address);
      expect(after.hp1).to.equal(3n);
    } else {
      // Offer known Venom to player2 -> player2 loses 1 HP and turn passes to player2
      await (await contract.connect(player1).drink(matchId, false)).wait();
      await resolveCurrentReveal(matchId, player1);
      const after = await contract.getMatchPublicState(matchId);
      expect(after.hp2).to.equal(2n);
      expect(after.activeActor).to.equal(player2.address);
    }

    // Play out remaining turns while testing Shatter & BloodOath whenever held by active actor
    let testedShatter = false;
    let testedBloodOath = false;
    let testedAntidote = false;

    for (let guard = 0; guard < 30; guard++) {
      const s = await contract.getMatchPublicState(matchId);
      if (s.phase === Phase.FINISHED) break;

      const actor = s.activeActor === player1.address ? player1 : player2;
      const [i1, i2] = await contract.getInventories(matchId);
      const actorInv = actor === player1 ? i1 : i2;
      const actorHp = actor === player1 ? s.hp1 : s.hp2;

      if (!testedAntidote && actorInv.antidote > 0n && actorHp < 3n) {
        await (await contract.connect(actor).useAntidote(matchId)).wait();
        const afterHeal = await contract.getMatchPublicState(matchId);
        const newHp = actor === player1 ? afterHeal.hp1 : afterHeal.hp2;
        expect(newHp).to.equal(actorHp + 1n);
        testedAntidote = true;
      }

      if (!testedShatter && actorInv.shatter > 0n) {
        const hp1Before = s.hp1;
        const hp2Before = s.hp2;
        const cursorBefore = s.cursor;
        await (await contract.connect(actor).useShatter(matchId)).wait();
        await resolveCurrentReveal(matchId, actor);
        const afterShatter = await contract.getMatchPublicState(matchId);
        // No HP change on shatter, actor keeps turn (unless chamber reloaded cursor==0, still same actor)
        expect(afterShatter.hp1).to.equal(hp1Before);
        expect(afterShatter.hp2).to.equal(hp2Before);
        expect(afterShatter.activeActor).to.equal(actor.address);
        if (cursorBefore < 5n) {
          expect(afterShatter.cursor).to.equal(cursorBefore + 1n);
        }
        testedShatter = true;
        continue;
      }

      if (!testedBloodOath && actorInv.bloodOath > 0n && !s.doubleDamageActive) {
        await (await contract.connect(actor).useBloodOath(matchId)).wait();
        const afterOath = await contract.getMatchPublicState(matchId);
        expect(afterOath.doubleDamageActive).to.equal(true);
        await (await contract.connect(actor).drink(matchId, false)).wait();
        const { clearIsVenom } = await resolveCurrentReveal(matchId, actor);
        const afterDrink = await contract.getMatchPublicState(matchId);
        expect(afterDrink.doubleDamageActive).to.equal(false);
        if (clearIsVenom) {
          const rivalBefore = actor === player1 ? s.hp2 : s.hp1;
          const rivalAfter = actor === player1 ? afterDrink.hp2 : afterDrink.hp1;
          const expectedHp = rivalBefore <= 2n ? 0n : rivalBefore - 2n;
          expect(rivalAfter).to.equal(expectedHp);
        }
        testedBloodOath = true;
        continue;
      }

      await (await contract.connect(actor).drink(matchId, false)).wait();
      await resolveCurrentReveal(matchId, actor);
    }
  });

  it("enforces PvP turn rules, rejects self-join, and supports 5-minute timeout win", async function () {
    await (await contract.connect(player1).createPvpMatch()).wait();
    const matchId = 1n;

    await expect(contract.connect(player1).joinPvpMatch(matchId)).to.be.revertedWithCustomError(
      contract,
      "CannotJoinOwnMatch",
    );

    await (await contract.connect(player2).joinPvpMatch(matchId)).wait();

    // Non-active player cannot act
    await expect(contract.connect(player2).drink(matchId, false)).to.be.revertedWithCustomError(
      contract,
      "NotActiveActor",
    );

    // Timeout before 5 minutes reverts
    await expect(contract.connect(player2).claimTimeoutWin(matchId)).to.be.revertedWithCustomError(
      contract,
      "TimeoutNotReached",
    );

    // Advance time 5 minutes + 1s and claim win
    await ethers.provider.send("evm_increaseTime", [301]);
    await ethers.provider.send("evm_mine", []);

    await (await contract.connect(player2).claimTimeoutWin(matchId)).wait();
    const finalState = await contract.getMatchPublicState(matchId);
    expect(finalState.phase).to.equal(Phase.FINISHED);
    expect(finalState.winner).to.equal(player2.address);
  });

  it("only grants the Solo Oracle Bot items it can spend (Blood Oath / Antidote)", async function () {
    await (await contract.connect(player1).createSoloMatch()).wait();
    const matchId = 1n;

    let maxReload = 0n;
    for (let step = 0; step < 40; step++) {
      const [, botInv] = await contract.getInventories(matchId);
      expect(botInv.oraclesEye).to.equal(0n);
      expect(botInv.shatter).to.equal(0n);
      expect(botInv.bloodOath + botInv.antidote).to.be.lessThanOrEqual(4n);

      const state = await contract.getMatchPublicState(matchId);
      if (state.reloadCount > maxReload) maxReload = state.reloadCount;
      if (state.phase === Phase.FINISHED) break;

      if (state.phase === Phase.AWAITING_REVEAL) {
        await resolveCurrentReveal(matchId, player1);
      } else {
        // Burn through chambers with Shatter when possible to reach later reloads without dying
        const [playerInv] = await contract.getInventories(matchId);
        if (playerInv.shatter > 0n) {
          await (await contract.connect(player1).useShatter(matchId)).wait();
        } else {
          await (await contract.connect(player1).drink(matchId, false)).wait();
        }
        await resolveCurrentReveal(matchId, player1);
      }
    }
    expect(maxReload).to.be.greaterThanOrEqual(1n);
  });

  it("plays a complete Solo match vs. Oracle Bot all the way to FINISHED", async function () {
    await (await contract.connect(player1).createSoloMatch()).wait();
    const matchId = 1n;

    for (let step = 0; step < 30; step++) {
      const state = await contract.getMatchPublicState(matchId);
      if (state.phase === Phase.FINISHED) break;

      if (state.phase === Phase.AWAITING_REVEAL) {
        // Oracle Bot triggered a reveal automatically; anyone can resolve it
        await resolveCurrentReveal(matchId, player1);
      } else if (state.phase === Phase.ACTIVE) {
        expect(state.activeActor).to.equal(player1.address);
        // Alternate offering to Oracle to drive match to a guaranteed finish
        await (await contract.connect(player1).drink(matchId, false)).wait();
        await resolveCurrentReveal(matchId, player1);
      }
    }

    const endState = await contract.getMatchPublicState(matchId);
    expect(endState.phase).to.equal(Phase.FINISHED);
    expect(endState.hp1 === 0n || endState.hp2 === 0n).to.equal(true);
    if (endState.hp2 === 0n) {
      expect(endState.winner).to.equal(player1.address);
    } else {
      expect(endState.winner).to.equal(ethers.ZeroAddress);
    }
  });
});
