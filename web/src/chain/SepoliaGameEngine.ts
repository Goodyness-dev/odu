import { ethers } from "ethers";
import type { ArtifactId, ArtifactInventoryCounts } from "../scene/ArtifactsMesh";
import type { ChaliceSlotVisualState } from "../scene/ChaliceMesh";
import type { EngineEffects, GameSnapshot } from "../types/game";
import {
  connectSepoliaWallet,
  ContractClient,
  type ConnectedWallet,
  type OnChainMatchView,
} from "./contractClient";
import { FateRelayer } from "./fateRelayer";
import { ZamaClient } from "../fhe/zamaClient";

const SLOT_LABELS: ChaliceSlotVisualState[] = [
  "SEALED",
  "REVEALED_NECTAR",
  "REVEALED_VENOM",
  "SHATTERED_NECTAR",
  "SHATTERED_VENOM",
];

function shortAddr(addr: string): string {
  if (!addr || addr === ethers.ZeroAddress) return "Masked Oracle";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

/** Minimum SepoliaETH needed in the active signer to comfortably play a full FHEVM match. */
const MIN_PLAY_BALANCE_WEI = ethers.parseEther("0.008");
/** Threshold below which the 1-Click Session Wallet auto-requests a single top-up from MetaMask. */
const SESSION_TOPUP_THRESHOLD_WEI = ethers.parseEther("0.012");
const SESSION_TARGET_TOPUP_WEI = ethers.parseEther("0.025");

export const SEPOLIA_FAUCET_URL = "https://cloud.google.com/application/web3/faucet/ethereum/sepolia";

export class LowBalanceError extends Error {
  public readonly address: string;
  constructor(address: string, balanceEth: string) {
    super(
      `Your wallet ${shortAddr(address)} has only ${balanceEth} SepoliaETH. Grab free test ETH from a Sepolia faucet, then try again.`,
    );
    this.name = "LowBalanceError";
    this.address = address;
  }
}

const LS_LAST_MATCH = "odu_last_match_v2";

export interface SavedMatchRef {
  contract: string;
  matchId: string;
}

export function loadSavedMatch(contractAddress: string): SavedMatchRef | null {
  try {
    const raw = localStorage.getItem(LS_LAST_MATCH);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedMatchRef;
    if (!parsed?.matchId || parsed.contract?.toLowerCase() !== contractAddress.toLowerCase()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveMatchRef(contract: string, matchId: bigint): void {
  localStorage.setItem(LS_LAST_MATCH, JSON.stringify({ contract, matchId: matchId.toString() }));
}

export function clearSavedMatch(): void {
  localStorage.removeItem(LS_LAST_MATCH);
}

interface PendingProofPayload {
  matchId: bigint;
  cursor: number;
  actor: "PLAYER" | "ORACLE";
  targetSelf: boolean;
  isShatter: boolean;
  clearIsVenom: boolean;
  decryptionProof: `0x${string}`;
}

export class SepoliaGameEngine {
  private readonly effects: EngineEffects;
  public readonly relayer = new FateRelayer();

  private wallet: ConnectedWallet | null = null;
  private contract: ContractClient | null = null;
  private zama: ZamaClient | null = null;
  private rpcUrl = "";
  private matchId: bigint | null = null;
  private pollTimer: number | null = null;
  private busy = false;
  private pendingProof: PendingProofPayload | null = null;

  private state: GameSnapshot = {
    networkMode: "SEPOLIA",
    gameMode: "SOLO",
    modeLabel: "SEPOLIA FHEVM • SOLO VS ORACLE",
    phase: "TITLE",
    matchId: null,
    contractAddress: null,
    walletAddress: null,
    lastTxHash: null,
    reloadCount: 0,
    cursor: 0,
    initialVenom: 2,
    remainingVenom: 2,
    playerHp: 3,
    oracleHp: 3,
    doubleDamageActive: false,
    playerInventory: { oraclesEye: 0, shatter: 0, bloodOath: 0, antidote: 0 },
    slotStates: ["SEALED", "SEALED", "SEALED", "SEALED", "SEALED", "SEALED"],
    activeHandle: "0x0000000000000000000000000000000000000000000000000000000000000000",
    allHandles: [],
    aclStatus: "LOCKED (FHE Ciphertext)",
    whisper: "Connect Sepolia wallet to enter the Sanctum.",
    whisperTone: "default",
    winner: null,
    pendingManualResolve: false,
    kmsRecoveryNeeded: false,
    waitingForOpponent: false,
    canClaimTimeout: false,
    rivalLabel: "Masked Oracle",
    logs: [],
  };

  constructor(effects: EngineEffects) {
    this.effects = effects;
  }

  public getSnapshot(): GameSnapshot {
    return this.state;
  }

  public getWallet(): ConnectedWallet | null {
    return this.wallet;
  }

  public getRpcUrl(): string {
    return this.rpcUrl;
  }

  public stop(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.pendingProof = null;
    this.busy = false;
  }

  private activeAddress(): string {
    return (this.state.walletAddress || this.wallet?.address || "").toLowerCase();
  }

  public async connect(contractAddress: string, rpcUrl: string): Promise<string> {
    if (!ethers.isAddress(contractAddress)) {
      throw new Error("Please enter a valid deployed Sepolia OraclesChalice contract address.");
    }
    this.rpcUrl = rpcUrl.trim();
    this.wallet = await connectSepoliaWallet(this.rpcUrl);

    if (this.relayer.isEnabled()) {
      // 1-Interaction Zero-Popup Session Wallet Mode!
      const sessionAddr = this.relayer.getAddress();
      let sessionBal = await this.relayer.getBalanceWei(this.rpcUrl);

      if (sessionBal < SESSION_TOPUP_THRESHOLD_WEI) {
        const mainBal = await this.wallet.provider.getBalance(this.wallet.address);
        const reserveGas = ethers.parseEther("0.002");
        if (mainBal <= reserveGas + ethers.parseEther("0.006")) {
          throw new LowBalanceError(this.wallet.address, Number(ethers.formatEther(mainBal)).toFixed(4));
        }
        const needed = SESSION_TARGET_TOPUP_WEI - sessionBal;
        const maxSend = mainBal - reserveGas;
        const sendWei = needed < maxSend ? needed : maxSend;
        const sendEthStr = Number(ethers.formatEther(sendWei)).toFixed(4);

        this.state.phase = "LOADING";
        this.state.whisperTone = "default";
        this.state.whisper = `1-Time Session Deposit (${sendEthStr} SepoliaETH) — approve ONCE in MetaMask for zero popups all match!`;
        this.emit();

        const fundTx = await this.relayer.fundFromUser(this.wallet.signer, sendEthStr);
        this.state.lastTxHash = fundTx;
        this.pushLog(`Session Wallet funded (${sendEthStr} ETH, tx ${fundTx.slice(0, 10)}...) — zero popups active!`);
        sessionBal = await this.relayer.getBalanceWei(this.rpcUrl);
      }

      const sessionSigner = this.relayer.getWallet(this.rpcUrl);
      const sessionProvider = this.relayer.createEip1193Provider(this.rpcUrl);
      this.contract = new ContractClient(contractAddress, sessionSigner, this.rpcUrl);
      this.zama = new ZamaClient(sessionProvider, this.rpcUrl);
      // Pre-warm EIP-712 permit in background so Oracle's Eye decrypts instantly!
      void this.zama.warmPermit(this.contract.address as `0x${string}`);
      this.state.contractAddress = this.contract.address;
      this.state.walletAddress = sessionAddr;
      this.pushLog(
        `1-Click Session active (${shortAddr(sessionAddr)}, ${Number(ethers.formatEther(sessionBal)).toFixed(4)} ETH).`,
      );
      this.emit();
      return sessionAddr;
    }

    // Fallback: manual MetaMask signing mode (when user toggles Session Mode OFF)
    this.contract = new ContractClient(contractAddress, this.wallet.signer, this.rpcUrl);
    this.zama = new ZamaClient(window.ethereum, this.rpcUrl);
    this.state.contractAddress = this.contract.address;
    this.state.walletAddress = this.wallet.address;
    this.pushLog(`Connected ${shortAddr(this.wallet.address)} on Sepolia (manual wallet signing).`);
    this.emit();
    return this.wallet.address;
  }

  /** Throws a friendly LowBalanceError (with faucet link in the UI) instead of a raw gas error. */
  private async assertPlayableBalance(): Promise<void> {
    if (!this.wallet) return;
    const bal = this.relayer.isEnabled()
      ? await this.relayer.getBalanceWei(this.rpcUrl)
      : await this.wallet.provider.getBalance(this.wallet.address);
    const addr = this.relayer.isEnabled() ? this.relayer.getAddress() : this.wallet.address;
    if (bal < MIN_PLAY_BALANCE_WEI) {
      throw new LowBalanceError(addr, Number(ethers.formatEther(bal)).toFixed(4));
    }
  }

  /**
   * Re-attaches to an existing match (after a refresh, or via a ?match= duel link).
   * If the match is mid-reveal (AWAITING_REVEAL), immediately re-runs KMS settlement
   * so a session can never be soft-locked.
   */
  public async resumeMatch(contractAddress: string, rpcUrl: string, rawMatchId: string): Promise<void> {
    if (this.busy) return;
    const parsedId = BigInt(rawMatchId.trim());
    this.busy = true;
    try {
      await this.connect(contractAddress, rpcUrl);
      const view = await this.contract!.getMatchPublicState(parsedId);
      if (!this.isParticipant(view)) {
        throw new Error(`Connected wallet is not a player in Match #${parsedId}.`);
      }
      this.matchId = parsedId;
      this.state.matchId = parsedId.toString();
      this.state.gameMode = view.mode === 0 ? "SOLO" : "PVP";
      this.state.modeLabel = view.mode === 0 ? "SEPOLIA FHEVM • SOLO VS ORACLE" : "SEPOLIA FHEVM • 1V1 PVP";
      this.state.phase = "LOADING";
      this.pushLog(`Resumed Match #${parsedId}.`);
      saveMatchRef(this.contract!.address, parsedId);

      await this.syncFromChain(false);
      if (view.mode === 1) this.startPolling();
      if (view.phase === 2) {
        await this.handlePendingReveal();
      }
    } finally {
      this.busy = false;
    }
  }

  /** Manual recovery when Zama KMS decryption failed after all automatic retries. */
  public async retryKmsRecovery(): Promise<void> {
    if (this.busy || !this.contract || this.matchId === null) return;
    this.busy = true;
    try {
      this.state.kmsRecoveryNeeded = false;
      this.pushLog("Manual KMS proof retry requested.");
      await this.handlePendingReveal();
    } catch (err) {
      this.surfaceError(err);
    } finally {
      this.busy = false;
    }
  }

  public async startSoloMatch(contractAddress: string, rpcUrl: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.connect(contractAddress, rpcUrl);
      await this.assertPlayableBalance();
      this.state.phase = "LOADING";
      this.state.gameMode = "SOLO";
      this.state.modeLabel = "SEPOLIA FHEVM • SOLO VS ORACLE";
      this.state.whisperTone = "default";
      this.state.whisper = "Shuffling 6 encrypted chalices on Sepolia via FHE.randEuint8...";
      this.emit();

      const { matchId, txHash } = await this.contract!.createSoloMatch();
      this.matchId = matchId;
      saveMatchRef(this.contract!.address, matchId);
      this.state.matchId = matchId.toString();
      this.state.lastTxHash = txHash;
      this.pushLog(`Solo Match #${matchId} created (tx ${txHash.slice(0, 10)}...).`);

      await this.syncFromChain(true);
    } finally {
      this.busy = false;
    }
  }

  public async createPvpMatch(contractAddress: string, rpcUrl: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.connect(contractAddress, rpcUrl);
      await this.assertPlayableBalance();
      this.state.phase = "LOADING";
      this.state.gameMode = "PVP";
      this.state.modeLabel = "SEPOLIA FHEVM • 1V1 PVP";
      this.state.whisper = "Creating 1v1 PvP ritual on Sepolia...";
      this.emit();

      const { matchId, txHash } = await this.contract!.createPvpMatch();
      this.matchId = matchId;
      saveMatchRef(this.contract!.address, matchId);
      this.state.matchId = matchId.toString();
      this.state.lastTxHash = txHash;
      this.pushLog(`PvP Match #${matchId} created. Share Match ID with rival!`);

      await this.syncFromChain(false);
      this.startPolling();
    } finally {
      this.busy = false;
    }
  }

  public async joinPvpMatch(
    contractAddress: string,
    rpcUrl: string,
    rawMatchId: string,
  ): Promise<void> {
    if (this.busy) return;
    const parsedId = BigInt(rawMatchId.trim());
    // If this wallet is already seated in the match, resume instead of re-joining.
    {
      await this.connect(contractAddress, rpcUrl);
      const existing = await this.contract!.getMatchPublicState(parsedId);
      if (this.isParticipant(existing)) {
        await this.resumeMatch(contractAddress, rpcUrl, rawMatchId);
        return;
      }
    }
    this.busy = true;
    try {
      await this.assertPlayableBalance();
      this.state.phase = "LOADING";
      this.state.gameMode = "PVP";
      this.state.modeLabel = "SEPOLIA FHEVM • 1V1 PVP";
      this.state.whisper = `Joining PvP Match #${parsedId}...`;
      this.emit();

      const txHash = await this.contract!.joinPvpMatch(parsedId);
      this.matchId = parsedId;
      saveMatchRef(this.contract!.address, parsedId);
      this.state.matchId = parsedId.toString();
      this.state.lastTxHash = txHash;
      this.pushLog(`Joined PvP Match #${parsedId} (tx ${txHash.slice(0, 10)}...).`);

      await this.syncFromChain(true);
      this.startPolling();
    } finally {
      this.busy = false;
    }
  }

  public async useArtifact(id: ArtifactId): Promise<void> {
    if (this.busy || !this.contract || !this.zama || this.matchId === null) return;
    if (this.state.phase !== "PLAYER_TURN") return;

    this.busy = true;
    try {
      if (id === "oraclesEye") {
        this.state.whisperTone = "default";
        this.state.whisper = "Invoking Oracle's Eye — granting FHE.allow on Sepolia...";
        this.emit();

        const txHash = await this.contract.useOraclesEye(this.matchId);
        this.state.lastTxHash = txHash;
        const handle = await this.contract.getActiveChaliceHandle(this.matchId);
        this.state.activeHandle = handle;

        this.state.whisper = this.relayer.isEnabled()
          ? "Session signing EIP-712 permit to privately decrypt chalice..."
          : "Authorize EIP-712 permit to privately decrypt chalice...";
        this.emit();

        const isVenom = await this.zama.privatePeekBool(
          handle,
          this.contract.address as `0x${string}`,
          (attempt, max, delayMs) => {
            this.state.whisper = `Zama relayer busy — retrying private decrypt (${attempt}/${max - 1}) in ${delayMs / 1000}s...`;
            this.pushLog(`userDecrypt retry ${attempt} (backoff ${delayMs}ms)`);
            this.emit();
          },
        );

        this.state.aclStatus = "PRIVATE PEEK (FHE.allow → Player)";
        this.state.whisperTone = isVenom ? "venom" : "nectar";
        this.state.whisper = isVenom
          ? "Oracle's Eye reveals: VENOM lurks inside this chalice."
          : "Oracle's Eye reveals: SACRED NECTAR fills this chalice.";
        this.pushLog(`FHE.allow private peek -> ${isVenom ? "VENOM" : "NECTAR"}`);

        await this.syncInventoryOnly();
        this.effects.onPrivatePeek(this.state.cursor, isVenom);
        this.emit();
        return;
      }

      if (id === "bloodOath") {
        this.state.whisper = "Swearing Blood Oath on Sepolia...";
        this.emit();
        const txHash = await this.contract.useBloodOath(this.matchId);
        this.state.lastTxHash = txHash;
        this.state.doubleDamageActive = true;
        this.state.whisperTone = "oath";
        this.state.whisper = "Blood Oath sworn — if the next drink is Venom, it deals 2 damage!";
        this.pushLog("Blood Oath activated on-chain.");
        await this.syncInventoryOnly();
        this.effects.onBloodOath("PLAYER");
        this.emit();
        return;
      }

      if (id === "antidote") {
        this.state.whisper = "Drinking Golden Antidote on Sepolia...";
        this.emit();
        const txHash = await this.contract.useAntidote(this.matchId);
        this.state.lastTxHash = txHash;
        this.state.playerHp = Math.min(3, this.state.playerHp + 1);
        this.state.whisperTone = "nectar";
        this.state.whisper = "Golden Antidote restores +1 Life Candle.";
        this.pushLog(`Antidote healed HP -> ${this.state.playerHp}/3.`);
        await this.syncInventoryOnly();
        this.effects.onAntidote("PLAYER");
        this.emit();
        return;
      }

      if (id === "shatter") {
        this.state.whisper = this.relayer.isEnabled()
          ? "Shattering seal on Sepolia (zero-popup session)..."
          : "Shattering seal on Sepolia — sign transaction...";
        this.emit();
        const txHash = await this.contract.useShatter(this.matchId);
        this.state.lastTxHash = txHash;
        this.pushLog(`useShatter confirmed (${txHash.slice(0, 10)}...).`);
        await this.handlePendingReveal();
      }
    } catch (err) {
      this.surfaceError(err);
    } finally {
      this.busy = false;
    }
  }

  public async commitDrink(targetSelf: boolean): Promise<void> {
    if (this.busy || !this.contract || this.matchId === null) return;
    if (this.state.phase !== "PLAYER_TURN") return;

    this.busy = true;
    try {
      this.state.whisperTone = "default";
      this.state.whisper = targetSelf
        ? this.relayer.isEnabled()
          ? "Lifting chalice to your lips — committing on Sepolia..."
          : "Lifting chalice to your lips — sign Sepolia tx..."
        : this.relayer.isEnabled()
          ? "Offering chalice to rival — committing on Sepolia..."
          : "Offering chalice to rival — sign Sepolia tx...";
      this.emit();

      const txHash = await this.contract.drink(this.matchId, targetSelf);
      this.state.lastTxHash = txHash;
      this.pushLog(`drink(targetSelf=${targetSelf}) confirmed (${txHash.slice(0, 10)}...).`);
      await this.handlePendingReveal();
    } catch (err) {
      this.surfaceError(err);
    } finally {
      this.busy = false;
    }
  }

  public async confirmPendingReveal(): Promise<void> {
    if (this.busy || !this.pendingProof || !this.contract) return;
    this.busy = true;
    try {
      const payload = this.pendingProof;
      this.state.pendingManualResolve = false;
      this.state.whisper = "Submitting KMS proof to FHE.checkSignatures on Sepolia...";
      this.emit();

      const txHash = await this.contract.resolveReveal(
        payload.matchId,
        payload.clearIsVenom,
        payload.decryptionProof,
      );
      this.state.lastTxHash = txHash;
      this.pendingProof = null;
      await this.finalizeRevealVisuals(payload);
    } catch (err) {
      this.surfaceError(err);
    } finally {
      this.busy = false;
    }
  }

  public async claimTimeoutWin(): Promise<void> {
    if (this.busy || !this.contract || this.matchId === null) return;
    this.busy = true;
    try {
      const txHash = await this.contract.claimTimeoutWin(this.matchId);
      this.state.lastTxHash = txHash;
      this.pushLog("Claimed 5-minute inactivity timeout victory.");
      await this.syncFromChain(false);
    } catch (err) {
      this.surfaceError(err);
    } finally {
      this.busy = false;
    }
  }

  private async handlePendingReveal(): Promise<void> {
    if (!this.contract || !this.zama || this.matchId === null) return;

    const [view, handle] = await Promise.all([
      this.contract.getMatchPublicState(this.matchId),
      this.contract.getActiveChaliceHandle(this.matchId),
    ]);
    if (view.phase !== 2) {
      await this.syncFromChain(false);
      return;
    }
    const isOracleActor = view.mode === 0 && view.pendingActor === ethers.ZeroAddress;
    const actor: "PLAYER" | "ORACLE" = isOracleActor
      ? "ORACLE"
      : view.pendingActor.toLowerCase() === this.activeAddress()
        ? "PLAYER"
        : "ORACLE";
    const isShatter = view.pendingAction === 2;

    this.state.phase = "DECRYPTING";
    this.state.kmsRecoveryNeeded = false;
    this.state.activeHandle = handle;
    this.state.aclStatus = "PUBLICLY DECRYPTABLE (KMS)";
    this.state.whisperTone = "default";
    this.state.whisper = isOracleActor
      ? view.pendingTargetSelf
        ? "ORACLE'S TURN: The Oracle drinks the chalice itself — querying Zama KMS..."
        : "ORACLE'S TURN: The Oracle forces the chalice upon YOU — querying Zama KMS..."
      : "Querying Zama KMS threshold decryption for outcome & proof...";

    this.effects.onDecryptStart(actor, view.pendingTargetSelf, isShatter);
    this.emit();

    // Wait for Zama KMS public decryption + cryptographic proof (auto-retries 2s/4s/6s)
    let clearIsVenom: boolean;
    let decryptionProof: `0x${string}`;
    try {
      ({ clearIsVenom, decryptionProof } = await this.zama.publicDecryptBool(
        handle,
        (attempt, max, delayMs) => {
          this.state.whisper = `Zama KMS still computing — retry ${attempt}/${max - 1} in ${delayMs / 1000}s...`;
          this.pushLog(`publicDecrypt retry ${attempt} (backoff ${delayMs}ms)`);
          this.emit();
        },
      ));
    } catch (kmsErr) {
      // Never soft-lock: surface a recovery button. The match stays safely in AWAITING_REVEAL on-chain.
      this.state.kmsRecoveryNeeded = true;
      this.state.whisperTone = "oath";
      this.state.whisper = "Zama KMS is slow to respond. Your move is safe on-chain — click Retry KMS Proof.";
      this.pushLog(`KMS decrypt failed after retries: ${(kmsErr as Error)?.message ?? "unknown"}`);
      this.emit();
      return;
    }

    const payload: PendingProofPayload = {
      matchId: this.matchId,
      cursor: view.cursor,
      actor,
      targetSelf: view.pendingTargetSelf,
      isShatter,
      clearIsVenom,
      decryptionProof,
    };

    // Auto-submit resolveReveal immediately via Session Wallet (no extra balance RPC round-trip!)
    if (this.relayer.isEnabled()) {
      try {
        this.state.whisper = "KMS proof verified — settling on Sepolia...";
        this.emit();
        const txHash = await this.relayer.submitResolveReveal(
          this.contract.address,
          this.matchId,
          clearIsVenom,
          decryptionProof,
          this.rpcUrl,
        );
        this.state.lastTxHash = txHash;
        await this.finalizeRevealVisuals(payload);
        return;
      } catch (relayerErr) {
        this.pushLog(`Session auto-settle fallback: ${(relayerErr as Error).message}`);
      }
    }

    // Otherwise pause smoothly and ask user to click Commit Fate On-Chain (no surprise MetaMask popup!)
    this.pendingProof = payload;
    this.state.pendingManualResolve = true;
    this.state.aclStatus = "KMS PROOF VERIFIED (checkSignatures ✓)";
    // Keep tone neutral so the outcome isn't spoiled before the on-chain commit
    this.state.whisperTone = "default";
    this.state.whisper = "Zama KMS decrypted the seal — click Commit Fate to finalize on Sepolia.";
    this.emit();
  }

  private async finalizeRevealVisuals(payload: PendingProofPayload): Promise<void> {
    if (!this.contract || this.matchId === null) return;

    const prevReload = this.state.reloadCount;
    const prevHp1 = this.state.playerHp;
    const prevHp2 = this.state.oracleHp;

    const view = await this.contract.getMatchPublicState(this.matchId);
    const localIsP1 = this.isLocalPlayer1(view);
    const nextPlayerHp = localIsP1 ? view.hp1 : view.hp2;
    const nextRivalHp = localIsP1 ? view.hp2 : view.hp1;
    const dmg = Math.max(prevHp1 - nextPlayerHp, prevHp2 - nextRivalHp, 0);

    this.state.aclStatus = "KMS PROOF VERIFIED (checkSignatures ✓)";
    this.state.phase = "REVEALING";
    this.state.playerHp = nextPlayerHp;
    this.state.oracleHp = nextRivalHp;
    this.state.whisperTone = payload.clearIsVenom ? "venom" : "nectar";
    const hitPlayer = prevHp1 > nextPlayerHp;
    this.state.whisper = payload.isShatter
      ? `Shattered! Cup #${payload.cursor + 1} held ${payload.clearIsVenom ? "VENOM" : "SACRED NECTAR"}.`
      : payload.clearIsVenom
        ? `VENOM! ${hitPlayer ? "YOU" : "RIVAL"} lost ${dmg} Life Candle${dmg > 1 ? "s" : ""}!`
        : payload.targetSelf
          ? `SACRED NECTAR! ${payload.actor === "PLAYER" ? "Extra turn granted!" : "Rival keeps the turn!"}`
          : "SACRED NECTAR! Safe — turn passes.";

    this.pushLog(
      `Slot #${payload.cursor + 1} verified -> ${payload.clearIsVenom ? "VENOM" : "NECTAR"} | HP ${nextPlayerHp}-${nextRivalHp}`,
    );

    this.effects.onRevealResult(
      payload.cursor,
      payload.clearIsVenom,
      payload.isShatter,
      payload.targetSelf,
      payload.actor,
      dmg,
    );
    this.emit();

    await sleep(950);

    if (view.reloadCount > prevReload && view.phase !== 3) {
      this.effects.onChamberLoad(view.initialVenom, 6 - view.initialVenom);
      await sleep(1050);
    }

    await this.syncFromChain(false);

    // If Solo Oracle Bot immediately executed its turn and entered AWAITING_REVEAL, resolve it!
    if (view.mode === 0 && view.phase === 2 && view.pendingActor === ethers.ZeroAddress) {
      this.state.phase = "ORACLE_TURN";
      this.state.whisperTone = "default";
      this.state.whisper = "ORACLE'S TURN: The Oracle reaches for a chalice...";
      this.emit();
      await sleep(350);
      await this.handlePendingReveal();
    }
  }

  private async syncFromChain(triggerChamberLoad: boolean): Promise<void> {
    if (!this.contract || this.matchId === null) return;

    const [view, [inv1, inv2], handles, rawSlots] = await Promise.all([
      this.contract.getMatchPublicState(this.matchId),
      this.contract.getInventories(this.matchId),
      this.contract.getChaliceHandles(this.matchId),
      this.contract.getSlotStates(this.matchId),
    ]);

    const localIsP1 = this.isLocalPlayer1(view);
    const playerHp = localIsP1 ? view.hp1 : view.hp2;
    const rivalHp = localIsP1 ? view.hp2 : view.hp1;
    const inv: ArtifactInventoryCounts = localIsP1 ? inv1 : inv2;

    const myTurn =
      view.phase === 1 &&
      view.activeActor.toLowerCase() === this.activeAddress();
    const waitingOpponent = view.mode === 1 && view.phase === 0;
    const nowSec = BigInt(Math.floor(Date.now() / 1000));
    const canTimeout =
      view.mode === 1 &&
      view.phase === 1 &&
      !myTurn &&
      nowSec >= view.lastActionAt + 300n;

    let phase: GameSnapshot["phase"] = "PLAYER_TURN";
    let winner: GameSnapshot["winner"] = null;
    if (view.phase === 3) {
      phase = "FINISHED";
      winner =
        view.winner.toLowerCase() === this.activeAddress()
          ? "PLAYER"
          : "ORACLE";
    } else if (view.phase === 2) {
      phase = "DECRYPTING";
    } else if (waitingOpponent) {
      phase = "LOADING";
    } else if (!myTurn) {
      phase = "ORACLE_TURN";
    }

    const slotStates = rawSlots.map((s) => SLOT_LABELS[s] ?? "SEALED");
    const activeHandle = view.cursor < 6 ? handles[view.cursor] : ethers.ZeroHash;

    this.state = {
      ...this.state,
      phase,
      reloadCount: view.reloadCount,
      cursor: view.cursor,
      initialVenom: view.initialVenom,
      remainingVenom: view.remainingVenom,
      playerHp,
      oracleHp: rivalHp,
      doubleDamageActive: view.doubleDamageActive,
      playerInventory: inv,
      slotStates,
      activeHandle,
      allHandles: handles,
      aclStatus: view.phase === 2 ? "PUBLICLY DECRYPTABLE (KMS)" : "LOCKED (FHE Ciphertext)",
      waitingForOpponent: waitingOpponent,
      canClaimTimeout: canTimeout,
      rivalLabel: view.mode === 0 ? "Masked Oracle" : shortAddr(localIsP1 ? view.player2 : view.player1),
      winner,
      whisper: waitingOpponent
        ? `Waiting for Rival to join PvP Match #${this.matchId}...`
        : phase === "FINISHED"
          ? winner === "PLAYER"
            ? "Victory! You survived the encrypted ritual."
            : "Extinguished. Your rival claims the Sanctum."
          : myTurn
            ? "Your turn — drink, offer to rival, or invoke a table artifact."
            : `Waiting for ${view.mode === 0 ? "Oracle" : shortAddr(view.activeActor)}...`,
    };

    if (triggerChamberLoad && !waitingOpponent) {
      this.effects.onChamberLoad(view.initialVenom, 6 - view.initialVenom);
    } else {
      this.effects.onAlignSlot(Math.min(5, view.cursor), false);
    }
    this.emit();
  }

  private async syncInventoryOnly(): Promise<void> {
    if (!this.contract || this.matchId === null) return;
    const [view, [inv1, inv2]] = await Promise.all([
      this.contract.getMatchPublicState(this.matchId),
      this.contract.getInventories(this.matchId),
    ]);
    const localIsP1 = this.isLocalPlayer1(view);
    this.state.playerInventory = localIsP1 ? inv1 : inv2;
  }

  private startPolling(): void {
    if (this.pollTimer !== null) clearInterval(this.pollTimer);
    this.pollTimer = window.setInterval(() => {
      if (this.busy || !this.contract || this.matchId === null) return;
      if (this.state.phase === "FINISHED") {
        this.stop();
        return;
      }
      if (this.state.waitingForOpponent || this.state.phase === "ORACLE_TURN") {
        void this.pollTick();
      }
    }, 3500);
  }

  private async pollTick(): Promise<void> {
    if (!this.contract || this.matchId === null || this.busy) return;
    try {
      const view = await this.contract.getMatchPublicState(this.matchId);
      const wasWaiting = this.state.waitingForOpponent;
      if (wasWaiting && view.phase === 1) {
        this.pushLog("Rival joined the PvP Sanctum!");
        await this.syncFromChain(true);
        return;
      }
      if (view.phase === 2 && !this.pendingProof && !this.state.kmsRecoveryNeeded) {
        this.busy = true;
        await this.handlePendingReveal();
        this.busy = false;
        return;
      }
      if (view.phase === 1 || view.phase === 3) {
        await this.syncFromChain(false);
      }
    } catch {
      // Transient RPC poll error ignored
    }
  }

  private isParticipant(view: OnChainMatchView): boolean {
    const addr = this.activeAddress();
    if (!addr) return false;
    return view.player1.toLowerCase() === addr || view.player2.toLowerCase() === addr;
  }

  private isLocalPlayer1(view: OnChainMatchView): boolean {
    const addr = this.activeAddress();
    if (!addr) return true;
    return view.player1.toLowerCase() === addr;
  }

  private surfaceError(err: unknown): void {
    const raw = (err as { shortMessage?: string; message?: string })?.shortMessage ||
      (err as { message?: string })?.message ||
      "Transaction failed.";
    this.state.whisperTone = "oath";
    this.state.whisper = raw.length > 110 ? `${raw.slice(0, 107)}...` : raw;
    this.pushLog(`Error: ${this.state.whisper}`);
    this.emit();
  }

  private pushLog(entry: string): void {
    this.state.logs = [entry, ...this.state.logs].slice(0, 16);
  }

  private emit(): void {
    this.effects.onStateChange({
      ...this.state,
      playerInventory: { ...this.state.playerInventory },
      slotStates: [...this.state.slotStates],
      allHandles: [...this.state.allHandles],
      logs: [...this.state.logs],
    });
  }
}
