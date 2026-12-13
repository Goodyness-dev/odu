# ODÙ: THE ORACLE'S CHALICE — Technical Architecture & FHEVM Implementation Plan

> **Target Bounty:** Zama Developer Program Season 5 — Confidential Gaming Special Bounty  
> **Target Network:** Ethereum Sepolia (`chainId: 11155111`) + Zama Protocol Gateway (`chainId: 10901`)  
> **Submission Deadline:** December 14, 2026 at 23:59 AoE

---

## 1. System Overview & Why FHE Is Irreplaceable

**ODÙ: The Oracle's Chalice** is a 3D turn-based psychological survival game pitting a player against either **The Oracle** (an autonomous on-chain probabilistic bot — *default Solo mode* so any judge with 1 wallet can complete a match in 60 seconds) or **another player** (*1v1 PvP mode*).

### Why This Game Is Mathematically Impossible on a Transparent Blockchain
1. **Zero-Knowledge Chamber Order (`FHE.randEuint8` Fisher-Yates Shuffle):**  
   At the start of each round, 6 chalices are loaded with a known ratio of **Venom** (`true`) and **Nectar** (`false`) and shuffled homomorphically on-chain into `ebool[6]`. Everyone sees the public ratio (*"2 Venom, 4 Nectar"*), but **no one — not Player 1, not Player 2, not the deployer, and not an RPC/MEV observer — knows which chalice is which.** Commit-reveal cannot replicate Solo mode because *someone* off-chain would have to know the seed or shuffle order.
2. **Asymmetric Private Peeking (`FHE.allow` without Public Reveal):**  
   Using the **Oracle's Eye** artifact grants ACL permission (`FHE.allow(chalice, msg.sender)`) **solely to the acting player**, who decrypts that single `ebool` privately via an EIP-712 permit. The rival still knows *nothing* — enabling genuine bluffing when the peeker chooses whether to drink or force the rival to drink.
3. **Verifiable Public Unsealing (`FHE.makePubliclyDecryptable` + `FHE.checkSignatures`):**  
   When a chalice is drunk or shattered, only that single `ebool` handle is marked publicly decryptable, resolved off-chain via Zama's KMS threshold network, and cryptographically verified back on-chain using `FHE.checkSignatures` before damage, extra turns, or reloads apply.

### End-to-End Architecture

```mermaid
sequenceDiagram
    autonumber
    participant UI as Three.js + @zama-fhe/sdk
    participant SC as OraclesChalice.sol (Sepolia)
    participant COP as FHEVM Coprocessors
    participant KMS as Gateway & Threshold KMS

    UI->>SC: drink(matchId, targetSelf)
    SC->>SC: FHE.makePubliclyDecryptable(chalice[cursor])
    SC-->>UI: Emit RevealRequested(matchId, handle, ...)
    SC--)COP: Symbolic FHE & ACL events

    Note over UI,KMS: Three.js plays SUSPEND / DECRYPTING_FATE close-up orbit
    UI->>KMS: sdk.decryption.decryptPublicValues([handle])
    KMS-->>UI: { clearValues, abiEncodedClearValues, decryptionProof }

    UI->>SC: resolveReveal(matchId, clearIsVenom, decryptionProof)
    SC->>SC: FHE.checkSignatures(handlesList, abiEncoded, proof)
    SC->>SC: Update HP / Extra Turn / Reload / Winner
    alt Solo Mode & Oracle's Turn
        SC->>SC: Oracle Bot computes remaining odds -> drinks/offers -> RevealRequested
    end
    SC-->>UI: Emit RevealResolved -> Three.js Venom/Nectar Explosion
```

---

## 2. Verified Late-2026 Tech Stack & Directory Layout

### 2.1 Repository Structure (Fresh Standalone Monorepo)
```text
oracles-chalice/
├── docs/
│   ├── VISUAL_DIRECTION.md
│   └── TECHNICAL_ARCHITECTURE.md
├── contracts/                  # Hardhat + @fhevm/solidity workspace
│   ├── contracts/
│   │   └── OraclesChalice.sol
│   ├── deploy/
│   │   └── 01_deploy_oracles_chalice.ts
│   ├── test/
│   │   └── OraclesChalice.test.ts
│   ├── hardhat.config.ts
│   └── package.json
├── web/                        # Vite + TypeScript + Three.js + @zama-fhe/sdk
│   ├── src/
│   │   ├── fhe/zamaClient.ts
│   │   ├── chain/contractClient.ts
│   │   ├── chain/fateRelayer.ts
│   │   ├── state/gameMachine.ts
│   │   ├── scene/              # Modular Three.js engine & shaders
│   │   ├── audio/AudioEngine.ts
│   │   ├── ui/                 # Minimal editorial HUD & FHE proof drawer
│   │   └── main.ts
│   ├── index.html
│   └── package.json
└── README.md
```

### 2.2 Exact Verified Package Versions (Late-2026 Zama Protocol)
* **Runtime Prerequisite:** Node.js `>=20` (even-numbered LTS).
* **`contracts/package.json` (aligned with `zama-ai/fhevm-hardhat-template` v0.4.1):**
  * `dependencies`:
    * `"@fhevm/solidity": "^0.11.1"`
    * `"@fhevm/mock-utils": "^0.4.2"`
    * `"encrypted-types": "^0.0.4"`
  * `devDependencies`:
    * `"@fhevm/hardhat-plugin": "^0.4.2"`
    * `"hardhat": "^2.28.6"`
    * `"hardhat-deploy": "^0.11.45"`
    * `"ethers": "^6.16.0"`
    * `"@nomicfoundation/hardhat-ethers": "^3.1.3"`
    * `"@nomicfoundation/hardhat-chai-matchers": "^2.1.0"`
    * `"@nomicfoundation/hardhat-verify": "^2.1.3"`
    * `"@typechain/hardhat": "^9.1.0"`
    * `"@typechain/ethers-v6": "^0.5.1"`
* **`contracts/hardhat.config.ts` Compiler Settings:**
  ```ts
  import "@fhevm/hardhat-plugin";
  import "@nomicfoundation/hardhat-ethers";
  import "hardhat-deploy";
  import "@typechain/hardhat";

  solidity: {
    version: "0.8.27",
    settings: {
      metadata: { bytecodeHash: "none" },
      optimizer: { enabled: true, runs: 800 },
      evmVersion: "cancun",
    },
  }
  ```
* **`web/package.json`:**
  * `"@zama-fhe/sdk"` *(current official SDK — `@zama-fhe/relayer-sdk` was deprecated Nov 6, 2026; legacy `initSDK`, `createInstance`, and `SepoliaConfig` are removed in `@zama-fhe/sdk`)*
  * `"three": "^0.187.0"`, `"@types/three": "^0.187.0"`
  * `"ethers": "^6.16.0"`
  * `"vite"`, `"typescript"`

### 2.3 Sepolia Protocol Addresses & Endpoints
Handled automatically by `ZamaEthereumConfig` in Solidity and `@zama-fhe/sdk/chains` (`sepolia`) on the frontend:
* `ACL_CONTRACT`: `0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D`
* `FHEVM_EXECUTOR_CONTRACT`: `0x92C920834Ec8941d2C77D188936E1f7A6f49c127`
* `KMS_VERIFIER_CONTRACT`: `0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A`
* `HCU_LIMIT_CONTRACT`: `0xa10998783c8CF88D886Bc30307e631D6686F0A22`
* `INPUT_VERIFIER_CONTRACT`: `0xBBC1fFCdc7C316aAAd72E807D9b0272BE8F84DA0`
* `DECRYPTION_ADDRESS`: `0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478`
* `RELAYER_URL`: `https://relayer.testnet.zama.org` (`GATEWAY_CHAIN_ID`: `10901`)
* **Critical RPC Rule:** Override `sepolia.network` in `@zama-fhe/sdk` with a dedicated Infura/Alchemy Sepolia RPC URL to avoid `publicnode` rate limits (`RpcRateLimitError`) during ACL polling.

---

## 3. Smart Contract Specification (`contracts/contracts/OraclesChalice.sol`)

### 3.1 Verbatim Imports & Inheritance
```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, ebool, euint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract OraclesChalice is ZamaEthereumConfig {
    ...
}
```
*(No external `externalEuint*` encrypted user inputs are even required because chamber seeding is generated trustlessly on-chain via `FHE.randEuint8` — zero client input proof overhead during gameplay!)*

### 3.2 Game Modes, Rules & Escalation
* **Modes:**
  * `Mode.SOLO`: Player (`player1`) vs. The Oracle (`address(0)` sentinel). Immediately playable with 1 wallet.
  * `Mode.PVP`: Player 1 creates match; Player 2 calls `joinPvpMatch(matchId)` to start.
* **Starting State:** Both sides start with `MAX_HP = 3` (matching 3 physical life candles).
* **Chamber Reload Escalation (6 Chalices per Reload):**
  * **Reload 1:** `2 Venom` + `4 Nectar` (gentle opener, high odds of extra turns)
  * **Reload 2:** `3 Venom` + `3 Nectar` (50/50 tension)
  * **Reload 3+:** `4 Venom` + `2 Nectar` (sudden-death pressure)
  * At the start of each reload, each side receives **2 random tactical artifacts** (capped at `MAX_PER_ITEM = 2`, `TOTAL_CAP = 4` per player so inventory stays compact) generated cleanly via `uint256(blockhash/prevrandao)` or encrypted/public item rolls (items are public tactical inventory on the table, matching the physical 3D artifacts!).
* **Turn Rules:**
  * On your turn (`ACTIVE`), you may use any artifacts you hold (`useOraclesEye`, `useShatter`, `useBloodOath`, `useAntidote`), then commit one terminal turn action:
    * `drink(matchId, true)` — **Drink Yourself:** If `Nectar`, you **keep your turn**! If `Venom`, you take `1` (or `2` if Blood Oath active) damage and turn passes.
    * `drink(matchId, false)` — **Offer to Rival:** Target takes `1` (or `2`) damage if `Venom`; regardless of outcome, turn passes to the rival.
  * Whenever `cursor == 6` (all 6 chalices consumed/shattered) and both sides still have `HP > 0`, `_reloadChamber(matchId)` automatically shuffles a fresh 6-chalice set and grants fresh artifacts.

### 3.3 Data Model

```solidity
enum Mode { SOLO, PVP }
enum MatchPhase { WAITING_OPPONENT, ACTIVE, AWAITING_REVEAL, FINISHED }
enum PendingAction { NONE, DRINK, SHATTER }

struct Inventory {
    uint8 oraclesEye;   // Private FHE.allow peek on current chalice
    uint8 shatter;      // Publicly shatter & skip current chalice
    uint8 bloodOath;    // Double next Venom damage (2 HP)
    uint8 antidote;     // Restore +1 HP (max 3)
}

struct Match {
    Mode mode;
    MatchPhase phase;
    address player1;
    address player2;          // address(0) in SOLO mode
    address activeActor;      // player1, player2, or address(0) for Oracle Bot
    address winner;

    uint8 hp1;
    uint8 hp2;
    uint8 reloadCount;        // 1, 2, 3...
    uint8 cursor;             // 0..5 index of next chalice
    uint8 initialVenom;       // 2, 3, or 4
    uint8 remainingVenom;     // decremented publicly as reveals resolve
    bool doubleDamageActive;

    // Public reveal state
    PendingAction pendingAction;
    address pendingActor;
    bool pendingTargetSelf;
    uint64 lastActionAt;      // For PvP inactivity forfeit

    // 6 encrypted chambers: true = Venom, false = Nectar
    ebool[6] chalices;
    Inventory inv1;
    Inventory inv2;
}
```

### 3.4 On-Chain Encrypted Fisher-Yates Shuffle (`_reloadChamber`)
To shuffle an array `ebool[6]` without leaking *any* positional correlation or burning excessive HCU:

1. **Initialize unshuffled array by reload tier:**
   * `venomCount = reloadCount == 1 ? 2 : (reloadCount == 2 ? 3 : 4)`
   * For `i = 0..5`: `arr[i] = FHE.asEbool(i < venomCount);`
2. **Branchless 5-Step Fisher-Yates Swap (`i = 5` down to `1`):**
   * Pick encrypted random swap index `j` in `[0..i]`:
     * For power-of-2 bounds (`i + 1 == 4` or `2`, i.e., `i == 3` and `i == 1`), use bounded `FHE.randEuint8(4)` and `FHE.randEuint8(2)` directly!
     * For non-power-of-2 bounds (`i == 5, 4, 2`), draw `FHE.randEuint8()` and take `FHE.rem(r, uint8(i + 1))` (with `euint8` max `255`, modulo bias across 6/5/3 is `< 0.5%`, negligible for a game while saving huge HCU vs. rejection loops).
   * Read `ebool valI = arr[i]` and compute `ebool valJ` across `k = 0..i` using `FHE.select(FHE.eq(j, k), arr[k], valJ)`.
   * Write back across `k = 0..i`:
     * `ebool isJ = FHE.eq(j, k);`
     * `arr[k] = FHE.select(isJ, valI, arr[k]);`
   * Set `arr[i] = valJ;`
3. **Mandatory ACL Persistence:**
   * Loop `k = 0..5`: `m.chalices[k] = arr[k]; FHE.allowThis(m.chalices[k]);`

#### HCU Budget Verification
* Each step `i` performs ~`2 * (i + 1)` cheap `ebool` `FHE.select` + `(i + 1)` `FHE.eq` + 1 `FHE.rem` + 1 `FHE.randEuint8`.
* Across `i = 5..1`, that is roughly **~45 lightweight `ebool`/`euint8` ops total** — well under `~150,000` HCU total and `< 50,000` sequential depth, which is **< 1% of Sepolia's `20,000,000` global / `5,000,000` sequential HCU limits**.
* Gameplay functions (`drink`, `useOraclesEye`, `useShatter`, `resolveReveal`) use **0 to 1 FHE call** (`FHE.allow`, `FHE.makePubliclyDecryptable`, `FHE.checkSignatures`), so turns execute fast and cheaply.

### 3.5 Exact Artifact & Turn Functions

1. **`useOraclesEye(uint256 matchId)`**
   * Requires `m.phase == ACTIVE`, `msg.sender == m.activeActor`, `inv.oraclesEye > 0`.
   * Decrements `inv.oraclesEye`.
   * Calls `FHE.allow(m.chalices[m.cursor], msg.sender)` — **NEVER** `makePubliclyDecryptable`.
   * Emits `PrivatePeekGranted(matchId, msg.sender, m.cursor, FHE.toBytes32(m.chalices[m.cursor]))`.
2. **`useShatter(uint256 matchId)`**
   * Requires `m.phase == ACTIVE`, `msg.sender == m.activeActor`, `inv.shatter > 0`.
   * Decrements `inv.shatter`.
   * Sets `m.phase = AWAITING_REVEAL`, `m.pendingAction = PendingAction.SHATTER`, `m.pendingActor = msg.sender`.
   * Calls `FHE.makePubliclyDecryptable(m.chalices[m.cursor])`.
   * Emits `RevealRequested(matchId, m.cursor, PendingAction.SHATTER, msg.sender, false, FHE.toBytes32(m.chalices[m.cursor]))`.
3. **`useBloodOath(uint256 matchId)`**
   * Requires `m.phase == ACTIVE`, `msg.sender == m.activeActor`, `!m.doubleDamageActive`, `inv.bloodOath > 0`.
   * Decrements `inv.bloodOath`; sets `m.doubleDamageActive = true`.
   * Emits `BloodOathActivated(matchId, msg.sender)`.
4. **`useAntidote(uint256 matchId)`**
   * Requires `m.phase == ACTIVE`, `msg.sender == m.activeActor`, `inv.antidote > 0`, caller HP `< MAX_HP`.
   * Decrements `inv.antidote`; increments caller HP by `1`.
   * Emits `AntidoteUsed(matchId, msg.sender, newHp)`.
5. **`drink(uint256 matchId, bool targetSelf)`**
   * Requires `m.phase == ACTIVE`, `msg.sender == m.activeActor`.
   * Sets `m.phase = AWAITING_REVEAL`, `m.pendingAction = PendingAction.DRINK`, `m.pendingActor = msg.sender`, `m.pendingTargetSelf = targetSelf`.
   * Calls `FHE.makePubliclyDecryptable(m.chalices[m.cursor])`.
   * Emits `RevealRequested(matchId, m.cursor, PendingAction.DRINK, msg.sender, targetSelf, FHE.toBytes32(m.chalices[m.cursor]))`.
6. **`resolveReveal(uint256 matchId, bool clearIsVenom, bytes calldata publicDecryptionProof)`**
   * **Permissionless & Replay-Protected:** Anyone (player or ephemeral Fate Relayer) can submit once `m.phase == AWAITING_REVEAL`.
   * Verifies KMS signature:
     ```solidity
     bytes32[] memory handlesList = new bytes32[](1);
     handlesList[0] = FHE.toBytes32(m.chalices[m.cursor]);
     bytes memory abiEncodedCleartexts = abi.encode(clearIsVenom);
     FHE.checkSignatures(handlesList, abiEncodedCleartexts, publicDecryptionProof);
     ```
   * Immediately updates state before emitting/branching:
     * If `clearIsVenom && m.remainingVenom > 0`: `m.remainingVenom--`.
     * Advances `m.cursor++`.
     * If `pendingAction == DRINK`:
       * Computes `dmg = m.doubleDamageActive ? 2 : 1`; resets `m.doubleDamageActive = false`.
       * Applies `dmg` (clamped at `0`) to the target (`pendingTargetSelf ? actor : rival`) if `clearIsVenom`.
       * Checks win condition (`hp1 == 0` or `hp2 == 0`) → sets `FINISHED` and `winner`.
       * Turn transition: if `!clearIsVenom && pendingTargetSelf`, `activeActor` **keeps turn**; otherwise flips to rival.
     * If `pendingAction == SHATTER`: `activeActor` keeps turn (Blood Oath persists if active).
     * If not `FINISHED` and `m.cursor == 6`: calls `_reloadChamber(matchId)`.
     * **Solo Mode Oracle Bot Auto-Turn:** If `!FINISHED && m.mode == SOLO && m.activeActor == address(0)`:
       * Calls `_executeOracleTurn(matchId)` right inside `resolveReveal`!
       * **Fair Bot AI (Zero Cheating):** Uses **only public information** (`remainingVenom` vs. `6 - cursor`, `hp1`, `hp2`, `inv2`).
         * If `hp2 < MAX_HP && inv2.antidote > 0`: heals `+1 HP`.
         * Computes `venomOddsNumerator = remainingVenom`, `totalLeft = 6 - cursor`.
         * If `remainingVenom == 0`: drinks self (`targetSelf = true`).
         * If `remainingVenom == totalLeft`: activates `bloodOath` if owned, then offers to Player 1 (`targetSelf = false`).
         * Else if `remainingVenom * 2 > totalLeft`: offers to Player 1 (`targetSelf = false`, optionally with `bloodOath`).
         * Else: drinks self (`targetSelf = true`) hunting for Nectar extra turns!
       * Sets `AWAITING_REVEAL` and calls `FHE.makePubliclyDecryptable(m.chalices[m.cursor])`, emitting the Oracle's `RevealRequested` event so the frontend plays the Oracle's dramatic reach-and-drink sequence automatically.

### 3.6 Security, Invariants & Edge Cases
* **No `view` on FHE Mutators:** `FHE.randEuint8`, `FHE.select`, `FHE.allow`, and `FHE.makePubliclyDecryptable` are state-mutating; getter views only return `bytes32` handles or public metadata.
* **Strict Phase & Actor Guards:** `require(m.phase == MatchPhase.AWAITING_REVEAL)` inside `resolveReveal` blocks replay of old `decryptionProof`s.
* **PvP Timeout Escape Hatch:** `claimTimeoutWin(matchId)` lets the waiting opponent claim victory if `m.mode == PVP && block.timestamp > m.lastActionAt + 5 minutes`.
* **Safe Unchecked Arithmetic Guard:** HP subtraction uses explicit clamping (`hp = dmg >= hp ? 0 : hp - dmg`) — never underflows `uint8`.

---

## 4. Frontend Architecture & `@zama-fhe/sdk` Integration (`web/`)

### 4.1 `web/src/fhe/zamaClient.ts`
Uses **`@zama-fhe/sdk`** (NOT deprecated `@zama-fhe/relayer-sdk`):

```ts
import { createConfig } from "@zama-fhe/sdk/ethers";
import { ZamaSDK } from "@zama-fhe/sdk";
import { web } from "@zama-fhe/sdk/web";
import { sepolia, type FheChain } from "@zama-fhe/sdk/chains";

export function createChaliceZamaSDK(rpcUrl: string) {
  const customSepolia = {
    ...sepolia,
    network: rpcUrl, // Dedicated Infura/Alchemy URL to prevent publicnode rate limits
  } as const satisfies FheChain;

  const config = createConfig({
    chains: [customSepolia],
    ethereum: window.ethereum!,
    relayers: { [customSepolia.id]: web() },
  });

  return new ZamaSDK(config);
}
```

* **Public Decryption Helper:**
  ```ts
  const { clearValues, decryptionProof } = await sdk.decryption.decryptPublicValues([handle]);
  const clearIsVenom = Boolean(clearValues[handle]);
  ```
* **Private User Decryption (`Oracle's Eye`):**
  * Only triggered on explicit click of the Oracle's Eye artifact or **"Authorize Private Peek"** button:
    ```ts
    if (!(await sdk.permits.hasPermit([contractAddress]))) {
      await sdk.permits.grantPermit([contractAddress]);
    }
    const decrypted = await sdk.decryption.decryptValues([
      { encryptedValue: handle, contractAddress },
    ]);
    const isVenom = Boolean(decrypted[handle]);
    ```
* **Strict Receipt Ordering:** Every contract write calls `await tx.wait()` (or `sdk.provider.waitForTransactionReceipt(tx.hash)`) **before** reading the newly emitted handle or calling `decryptPublicValues` / `decryptValues`.

### 4.2 `web/src/chain/fateRelayer.ts` (Optional Zero-Popup UX Enhancement)
Because `resolveReveal(matchId, clearIsVenom, decryptionProof)` is **permissionless** (its security comes entirely from `FHE.checkSignatures`), the player can optionally toggle **"Auto-Settle Fate"** in settings:
* Generates an ephemeral `ethers.Wallet` in `sessionStorage` and lets the user fund it with ~`0.003 Sepolia ETH` once.
* Whenever `RevealRequested` fires, the browser decrypts via KMS and automatically signs & broadcasts `resolveReveal` via that session wallet — **cutting wallet popups in half (1 click per turn) and auto-resolving the Oracle Bot's turns seamlessly without a backend!**
* If disabled (default), the user simply confirms the standard MetaMask prompt with a crisp *"Seal Fractured — Click to Reveal Outcome"* button.

### 4.3 `web/src/state/gameMachine.ts`
Deterministic finite state machine syncing blockchain events with Three.js animations:
`IDLE_LOBBY` → `LOADING_CHAMBER` (bead drop + spin) → `PLAYER_TURN` → `AWAITING_TX` → `DECRYPTING_KMS` (`SUSPENSE_DECRYPT_ORBIT`) → `REVEALING_OUTCOME` (Venom/Nectar burst + candle snuff) → (`ORACLE_THINKING` → `DECRYPTING_KMS` → `REVEALING_OUTCOME`) → `MATCH_OVER`.

---

## 5. Testing, Deployment & Verification Strategy

### 5.1 Local FHEVM Mock Test Suite (`contracts/test/OraclesChalice.test.ts`)
Executed via `npx hardhat test` using `@fhevm/hardhat-plugin` mock FHEVM:
1. **Shuffle Distribution Invariant:** Decrypt all 6 `chalices` handles with test signers after a temporary test-harness check (or via full sequential round play) and verify exact Venom/Nectar counts (`2/4` on Reload 1, `3/3` on Reload 2, `4/2` on Reload 3).
2. **ACL Private Peek Isolation:** Player 1 calls `useOraclesEye` → `fhevm.userDecryptEbool(handle, addr, player1)` succeeds, while attempting `userDecryptEbool(..., player2)` **reverts / fails ACL check**.
3. **KMS Signature & Replay Guard:** Verify `FHE.checkSignatures` accepts valid mock public decryption proofs and reverts on tampered cleartexts or duplicate `resolveReveal` calls.
4. **Full Solo & PvP Lifecycles:** Test Nectar self-drink extra turn, Blood Oath `2 HP` damage, Antidote `+1 HP` capped at 3, Shatter skipping a Venom chalice cleanly, chamber reload at `cursor == 6`, and `FINISHED` winner state.

### 5.2 Sepolia Deployment & Verification Pipeline
```powershell
cd contracts
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY
npx hardhat vars set ETHERSCAN_API_KEY

# Required clean recompile targeting Sepolia FHEVM coprocessor addresses
npx hardhat clean
npx hardhat compile --network sepolia

npx hardhat deploy --network sepolia
npx hardhat fhevm check-fhevm-compatibility --network sepolia --address <DEPLOYED_ADDRESS>
npx hardhat verify --network sepolia <DEPLOYED_ADDRESS>
```

### 5.3 Live Frontend Verification & Hosting
* Configure `.env` in `web/` with `VITE_CONTRACT_ADDRESS` and `VITE_SEPOLIA_RPC_URL`.
* Run `npm run typecheck && npm run build` (must succeed with zero TypeScript or Vite errors).
* Deploy `web/dist` to **Vercel** or **Netlify** for the public live demo URL required by Zama Season 5.
* Perform a complete end-to-end live Sepolia browser test (Connect MetaMask → Create Solo Match → Use Oracle's Eye private peek → Drink/Offer → Verify KMS reveal & candle snuff → Finish match) before recording the video.

---

## 6. 48-Hour Execution Schedule (Targeting Dec 14, 2026 23:59 AoE)

| Phase | Hours | Deliverables & Verification Gate |
| :--- | :--- | :--- |
| **Phase A: Contract & Sepolia Deploy** | `0 – 10h` | Scaffold `contracts/` from Zama Hardhat config, write `OraclesChalice.sol`, pass 100% of `OraclesChalice.test.ts` mock FHEVM tests, clean-compile and deploy to **Sepolia**, pass `check-fhevm-compatibility` + Etherscan verify. |
| **Phase B: Three.js Sanctuary & Shaders** | `10 – 26h` | Scaffold `web/`, build procedural PBR textures, 6 Lathe chalices + wax lids, carousel, Masked Oracle, 4 clickable artifacts, life candles, `EncryptedMistShader` / `ChaliceLiquidShader` / `PeekBeamShader` / `EmberParticleShader`, `EffectComposer` bloom + vignette, `CameraRig`, and `AudioEngine`. Verify 60 FPS locally. |
| **Phase C: `@zama-fhe/sdk` & UI Integration** | `26 – 38h` | Wire `zamaClient.ts`, `contractClient.ts`, optional `fateRelayer.ts`, `gameMachine.ts`, editorial HUD, and **FHE Telemetry Drawer**. Run full Solo & 1v1 PvP rounds on live Sepolia. |
| **Phase D: Polish, Live Host & Zama Submission** | `38 – 48h` | Deploy live frontend (Vercel), write developer + player `README.md`, record **3-minute real-person pitch video** (no AI video/voice!), publish X intro post, and submit at `forms.zama.org/zama-developer-program-mainnet-season-5-confidential-gaming`. |
