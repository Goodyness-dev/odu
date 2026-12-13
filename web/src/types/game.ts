import type { ArtifactInventoryCounts } from "../scene/ArtifactsMesh";
import type { ChaliceSlotVisualState } from "../scene/ChaliceMesh";

export type AclStatusLabel =
  | "LOCKED (FHE Ciphertext)"
  | "PRIVATE PEEK (FHE.allow → Player)"
  | "PUBLICLY DECRYPTABLE (KMS)"
  | "KMS PROOF VERIFIED (checkSignatures ✓)";

export interface GameSnapshot {
  networkMode: "LOCAL" | "SEPOLIA";
  gameMode: "SOLO" | "PVP";
  modeLabel: string;
  phase: "TITLE" | "LOADING" | "PLAYER_TURN" | "DECRYPTING" | "REVEALING" | "ORACLE_TURN" | "FINISHED";
  matchId: string | null;
  contractAddress: string | null;
  walletAddress: string | null;
  lastTxHash: string | null;
  reloadCount: number;
  cursor: number;
  initialVenom: number;
  remainingVenom: number;
  playerHp: number;
  oracleHp: number;
  doubleDamageActive: boolean;
  playerInventory: ArtifactInventoryCounts;
  slotStates: ChaliceSlotVisualState[];
  activeHandle: string;
  allHandles: string[];
  aclStatus: AclStatusLabel;
  whisper: string;
  whisperTone: "default" | "venom" | "nectar" | "oath";
  winner: "PLAYER" | "ORACLE" | null;
  pendingManualResolve: boolean;
  /** True when Zama KMS decryption failed after all retries and the match awaits a manual retry. */
  kmsRecoveryNeeded: boolean;
  waitingForOpponent: boolean;
  canClaimTimeout: boolean;
  rivalLabel: string;
  logs: string[];
}

export interface EngineEffects {
  onStateChange: (state: GameSnapshot) => void;
  onChamberLoad: (venomCount: number, nectarCount: number) => void;
  onAlignSlot: (cursor: number, lift: boolean) => void;
  onDecryptStart: (actor: "PLAYER" | "ORACLE", targetSelf: boolean, isShatter: boolean) => void;
  onRevealResult: (
    index: number,
    isVenom: boolean,
    isShatter: boolean,
    targetSelf: boolean,
    actor: "PLAYER" | "ORACLE",
    damage: number,
  ) => void;
  onPrivatePeek: (index: number, isVenom: boolean) => void;
  onBloodOath: (actor: "PLAYER" | "ORACLE") => void;
  onAntidote: (actor: "PLAYER" | "ORACLE") => void;
}
