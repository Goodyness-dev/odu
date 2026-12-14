import type { ArtifactId, ArtifactInventoryCounts } from "../scene/ArtifactsMesh";
import type { EngineEffects, GameSnapshot } from "../types/game";
export type { AclStatusLabel, EngineEffects, GameSnapshot } from "../types/game";

function randomHexHandle(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export class LocalPreviewEngine {
  private secrets: boolean[] = [];
  private handles: string[] = [];
  private peekedSlots = new Set<number>();
  private oracleInv: ArtifactInventoryCounts = { oraclesEye: 0, shatter: 0, bloodOath: 0, antidote: 0 };
  private effects: EngineEffects;
  private busy = false;

  private state: GameSnapshot = {
    networkMode: "LOCAL",
    gameMode: "SOLO",
    modeLabel: "LOCAL PREVIEW • SOLO VS ORACLE",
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
    activeHandle: "0x0000...0000",
    allHandles: [],
    aclStatus: "LOCKED (FHE Ciphertext)",
    whisper: "Enter the Sanctum to begin the ritual.",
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

  public async startMatch(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.state = {
      ...this.state,
      phase: "LOADING",
      reloadCount: 0,
      cursor: 0,
      playerHp: 3,
      oracleHp: 3,
      doubleDamageActive: false,
      playerInventory: { oraclesEye: 0, shatter: 0, bloodOath: 0, antidote: 0 },
      winner: null,
      logs: ["[LOCAL PREVIEW] Solo ritual initialized (3 HP each)."],
    };
    this.oracleInv = { oraclesEye: 0, shatter: 0, bloodOath: 0, antidote: 0 };
    await this.reloadChamber();
    this.busy = false;
  }

  private async reloadChamber(): Promise<void> {
    const nextReload = this.state.reloadCount + 1;
    const venomCount = nextReload === 1 ? 2 : nextReload === 2 ? 3 : 4;
    const nectarCount = 6 - venomCount;

    const arr: boolean[] = Array.from({ length: 6 }, (_, i) => i < venomCount);
    for (let i = 5; i >= 1; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    this.secrets = arr;
    this.handles = Array.from({ length: 6 }, () => randomHexHandle());
    this.peekedSlots.clear();

    // Grant 2 artifacts (guarantee Oracle's Eye on Reload 1)
    if (nextReload === 1) {
      this.addItem(this.state.playerInventory, 0);
      this.addItem(this.state.playerInventory, Math.floor(Math.random() * 4));
    } else {
      this.addItem(this.state.playerInventory, Math.floor(Math.random() * 4));
      this.addItem(this.state.playerInventory, Math.floor(Math.random() * 4));
    }
    this.addItem(this.oracleInv, Math.floor(Math.random() * 4));
    this.addItem(this.oracleInv, Math.floor(Math.random() * 4));

    this.state.reloadCount = nextReload;
    this.state.cursor = 0;
    this.state.initialVenom = venomCount;
    this.state.remainingVenom = venomCount;
    this.state.doubleDamageActive = false;
    this.state.slotStates = ["SEALED", "SEALED", "SEALED", "SEALED", "SEALED", "SEALED"];
    this.state.activeHandle = this.handles[0];
    this.state.allHandles = [...this.handles];
    this.state.aclStatus = "LOCKED (FHE Ciphertext)";
    this.state.phase = "LOADING";
    this.state.whisperTone = "default";
    this.state.whisper = `Chamber ${nextReload} sealed — ${venomCount} Venom, ${nectarCount} Nectar shuffled.`;
    this.pushLog(`Reload #${nextReload}: ${venomCount}V / ${nectarCount}N shuffled into 6 ebool handles.`);

    this.effects.onChamberLoad(venomCount, nectarCount);
    this.emit();
    await sleep(1850);

    this.state.phase = "PLAYER_TURN";
    this.state.whisper = "Your turn — drink, offer to the Oracle, or invoke a table artifact.";
    this.effects.onAlignSlot(0, false);
    this.emit();
  }

  private addItem(inv: ArtifactInventoryCounts, preferred: number): void {
    const total = inv.oraclesEye + inv.shatter + inv.bloodOath + inv.antidote;
    if (total >= 4) return;
    const keys: ArtifactId[] = ["oraclesEye", "shatter", "bloodOath", "antidote"];
    for (let off = 0; off < 4; off++) {
      const k = keys[(preferred + off) % 4];
      if (inv[k] < 2) {
        inv[k] += 1;
        return;
      }
    }
  }

  public async useArtifact(id: ArtifactId): Promise<void> {
    if (this.busy || this.state.phase !== "PLAYER_TURN") return;
    const inv = this.state.playerInventory;
    if (inv[id] <= 0) return;

    if (id === "oraclesEye") {
      if (this.peekedSlots.has(this.state.cursor)) {
        this.state.whisper = "You have already divined this chalice.";
        this.emit();
        return;
      }
      inv.oraclesEye -= 1;
      this.peekedSlots.add(this.state.cursor);
      const secret = this.secrets[this.state.cursor];
      this.state.aclStatus = "PRIVATE PEEK (FHE.allow → Player)";
      this.state.whisperTone = secret ? "venom" : "nectar";
      this.state.whisper = secret
        ? "Oracle's Eye reveals: VENOM lurks inside this chalice."
        : "Oracle's Eye reveals: SACRED NECTAR fills this chalice.";
      this.pushLog(`Oracle's Eye: FHE.allow granted on slot #${this.state.cursor + 1} -> ${secret ? "VENOM" : "NECTAR"}.`);
      this.effects.onPrivatePeek(this.state.cursor, secret);
      this.emit();
      return;
    }

    if (id === "bloodOath") {
      if (this.state.doubleDamageActive) {
        this.state.whisper = "Blood Oath is already active for this chalice.";
        this.emit();
        return;
      }
      inv.bloodOath -= 1;
      this.state.doubleDamageActive = true;
      this.state.whisperTone = "oath";
      this.state.whisper = "Blood Oath sworn — if the next drink is Venom, it deals 2 damage!";
      this.pushLog("Player invoked Blood Oath (2x Venom damage active).");
      this.effects.onBloodOath("PLAYER");
      this.emit();
      return;
    }

    if (id === "antidote") {
      if (this.state.playerHp >= 3) {
        this.state.whisper = "Your life candles already burn at full strength.";
        this.emit();
        return;
      }
      inv.antidote -= 1;
      this.state.playerHp += 1;
      this.state.whisperTone = "nectar";
      this.state.whisper = "Golden Antidote restores +1 Life Candle.";
      this.pushLog(`Player drank Antidote (HP -> ${this.state.playerHp}/3).`);
      this.effects.onAntidote("PLAYER");
      this.emit();
      return;
    }

    if (id === "shatter") {
      inv.shatter -= 1;
      await this.resolveAction("PLAYER", false, true);
    }
  }

  public async commitDrink(targetSelf: boolean): Promise<void> {
    if (this.busy || this.state.phase !== "PLAYER_TURN") return;
    await this.resolveAction("PLAYER", targetSelf, false);
  }

  private async resolveAction(
    actor: "PLAYER" | "ORACLE",
    targetSelf: boolean,
    isShatter: boolean,
  ): Promise<void> {
    this.busy = true;
    const idx = this.state.cursor;
    const isVenom = this.secrets[idx];

    this.state.phase = "DECRYPTING";
    this.state.aclStatus = "PUBLICLY DECRYPTABLE (KMS)";
    this.state.whisperTone = "default";
    this.state.whisper = isShatter
      ? "Shattering seal — decrypting discarded chalice..."
      : actor === "PLAYER"
        ? targetSelf
          ? "Chalice lifted to your lips — decrypting fate..."
          : "Offering chalice to the Oracle — decrypting fate..."
        : targetSelf
          ? "The Oracle drinks from the chalice — decrypting fate..."
          : "The Oracle forces the chalice upon you — decrypting fate...";

    this.effects.onDecryptStart(actor, targetSelf, isShatter);
    this.emit();

    await sleep(1550);

    this.state.phase = "REVEALING";
    this.state.aclStatus = "KMS PROOF VERIFIED (checkSignatures ✓)";
    if (isVenom && this.state.remainingVenom > 0) {
      this.state.remainingVenom -= 1;
    }

    this.state.slotStates[idx] = isShatter
      ? isVenom
        ? "SHATTERED_VENOM"
        : "SHATTERED_NECTAR"
      : isVenom
        ? "REVEALED_VENOM"
        : "REVEALED_NECTAR";

    let dmg = 0;
    let nextTurn: "PLAYER" | "ORACLE" = actor;

    let hitPlayerOnVenom = false;
    if (!isShatter) {
      const potentialDmg = this.state.doubleDamageActive ? 2 : 1;
      this.state.doubleDamageActive = false;

      if (isVenom) {
        dmg = potentialDmg;
        const hitPlayer = actor === "PLAYER" ? targetSelf : !targetSelf;
        hitPlayerOnVenom = hitPlayer;
        if (hitPlayer) {
          this.state.playerHp = Math.max(0, this.state.playerHp - dmg);
        } else {
          this.state.oracleHp = Math.max(0, this.state.oracleHp - dmg);
        }
      }

      if (!isVenom && targetSelf) {
        nextTurn = actor;
      } else {
        nextTurn = actor === "PLAYER" ? "ORACLE" : "PLAYER";
      }
    }

    this.state.cursor = idx + 1;
    this.state.whisperTone = isVenom ? "venom" : "nectar";
    this.state.whisper = isShatter
      ? `Shattered! Cup #${idx + 1} held ${isVenom ? "VENOM" : "SACRED NECTAR"}.`
      : isVenom
        ? `VENOM! ${hitPlayerOnVenom ? "YOU" : "THE ORACLE"} lost ${dmg} Life Candle${dmg > 1 ? "s" : ""}!`
        : targetSelf
          ? `SACRED NECTAR! ${actor === "PLAYER" ? "You keep" : "The Oracle keeps"} the turn!`
          : `SACRED NECTAR! Safe — now it is ${nextTurn === "ORACLE" ? "the Oracle's" : "YOUR"} turn.`;

    this.pushLog(
      `Slot #${idx + 1} (${isShatter ? "SHATTER" : "DRINK"}) -> ${isVenom ? "VENOM" : "NECTAR"} | HP ${this.state.playerHp}-${this.state.oracleHp}`,
    );

    this.effects.onRevealResult(idx, isVenom, isShatter, targetSelf, actor, dmg);
    this.emit();

    await sleep(1650);

    // Check win/loss
    if (this.state.playerHp === 0 || this.state.oracleHp === 0) {
      this.state.phase = "FINISHED";
      this.state.winner = this.state.oracleHp === 0 ? "PLAYER" : "ORACLE";
      this.state.whisperTone = this.state.winner === "PLAYER" ? "nectar" : "venom";
      this.state.whisper =
        this.state.winner === "PLAYER"
          ? "The Oracle falls silent. You claim the Sanctum."
          : "Your final candle fades into obsidian night.";
      this.busy = false;
      this.emit();
      return;
    }

    if (this.state.cursor >= 6) {
      await this.reloadChamber();
    } else {
      this.state.activeHandle = this.handles[this.state.cursor];
      this.state.aclStatus = "LOCKED (FHE Ciphertext)";
      this.effects.onAlignSlot(this.state.cursor, false);
    }

    if (nextTurn === "ORACLE") {
      await this.runOracleTurn();
    } else {
      this.state.phase = "PLAYER_TURN";
      this.state.whisperTone = "default";
      this.state.whisper = "Your turn — choose your fate.";
      this.busy = false;
      this.emit();
    }
  }

  private async runOracleTurn(): Promise<void> {
    const totalLeft = 6 - this.state.cursor;
    const remVenom = this.state.remainingVenom;
    this.state.phase = "ORACLE_TURN";
    this.state.whisperTone = "default";
    this.state.whisper = `ORACLE'S TURN: Weighing public odds (${remVenom}V / ${totalLeft - remVenom}N left)...`;
    this.emit();
    await sleep(1400);

    if (this.state.oracleHp < 3 && this.oracleInv.antidote > 0) {
      this.oracleInv.antidote -= 1;
      this.state.oracleHp += 1;
      this.state.whisper = "The Oracle drinks a Golden Antidote (+1 HP).";
      this.effects.onAntidote("ORACLE");
      this.emit();
      await sleep(800);
    }

    let targetSelf = true;

    if (remVenom === 0) {
      targetSelf = true;
    } else if (remVenom * 2 >= totalLeft) {
      targetSelf = false;
      if (!this.state.doubleDamageActive && this.oracleInv.bloodOath > 0 && (remVenom === totalLeft || remVenom * 3 >= totalLeft * 2)) {
        this.oracleInv.bloodOath -= 1;
        this.state.doubleDamageActive = true;
        this.state.whisperTone = "oath";
        this.state.whisper = "The Oracle invokes a Blood Oath (2x damage)!";
        this.effects.onBloodOath("ORACLE");
        this.emit();
        await sleep(850);
      }
    }

    await this.resolveAction("ORACLE", targetSelf, false);
  }

  private pushLog(entry: string): void {
    this.state.logs = [entry, ...this.state.logs].slice(0, 14);
  }

  private emit(): void {
    this.effects.onStateChange({
      ...this.state,
      playerInventory: { ...this.state.playerInventory },
      slotStates: [...this.state.slotStates],
      logs: [...this.state.logs],
    });
  }
}
