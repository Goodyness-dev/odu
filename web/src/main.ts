import "./styles/main.css";
import { SceneManager } from "./scene/SceneManager";
import { AudioEngine } from "./audio/AudioEngine";
import { LocalPreviewEngine } from "./demo/LocalPreviewEngine";
import { SepoliaGameEngine, LowBalanceError, loadSavedMatch, clearSavedMatch } from "./chain/SepoliaGameEngine";
import {
  DEFAULT_CONTRACT_ADDRESS,
  DEFAULT_SEPOLIA_RPC,
  ODU_V1_CONTRACT_ADDRESS,
} from "./chain/oraclesChaliceAbi";
import { HudController } from "./ui/HudController";
import type { ArtifactId } from "./scene/ArtifactsMesh";
import type { EngineEffects, GameSnapshot } from "./types/game";

const LS_CONTRACT = "odus_sepolia_contract_v2";
const LS_RPC = "odus_sepolia_rpc_v1";

function showEngineError(err: unknown): void {
  hud.setTitleError((err as Error).message, err instanceof LowBalanceError);
}

const canvasRoot = document.getElementById("canvas-root");
const hudRoot = document.getElementById("hud-root");
if (!canvasRoot || !hudRoot) {
  throw new Error("Root containers #canvas-root and #hud-root are required");
}

const audio = new AudioEngine();
let scene: SceneManager;
let hud: HudController;
let activeMode: "LOCAL" | "SEPOLIA" = "LOCAL";

const effects: EngineEffects = {
  onStateChange: (snapshot: GameSnapshot) => {
    hud.sync(snapshot);
    scene.oracle.setHp(snapshot.playerHp, snapshot.oracleHp);
    scene.syncCandleMood(snapshot.playerHp, snapshot.oracleHp, snapshot.phase === "FINISHED");
    scene.setBloodOathActive(snapshot.doubleDamageActive);
    scene.syncInventory(snapshot.playerInventory, snapshot.phase === "PLAYER_TURN");

    if (snapshot.phase === "ORACLE_TURN") {
      scene.oracle.setMood("THINKING", 2.0);
      scene.oracle.setHandReach(true);
    } else if (snapshot.phase === "FINISHED") {
      scene.oracle.setHandReach(false);
      if (snapshot.winner === "PLAYER") {
        scene.oracle.setMood("DEFEATED", 999);
        scene.setCameraPreset("VICTORY_ASCENT");
      } else {
        scene.oracle.setMood("PLAYER_HIT", 999);
        scene.setCameraPreset("DEFEAT_EXTINGUISH");
      }
    }
  },
  onChamberLoad: (venomCount, nectarCount) => {
    audio.playCarouselSpin();
    scene.setCameraPreset("TABLE_OVERVIEW");
    scene.chalices.playChamberLoad(venomCount, nectarCount);
  },
  onAlignSlot: (cursor, lift) => {
    scene.chalices.alignSlot(cursor, lift);
    scene.oracle.setHandReach(false);
    scene.setCameraPreset("TABLE_OVERVIEW");
  },
  onDecryptStart: (actor, targetSelf, isShatter) => {
    const slideToOracle = !isShatter && actor === "PLAYER" && !targetSelf;
    scene.chalices.setDecrypting(true, slideToOracle);
    scene.triggerSlowMotionBeat(0.7);
    scene.setCameraPreset(
      isShatter
        ? "CHALICE_FOCUS"
        : slideToOracle
          ? "FORCE_ORACLE_POV"
          : "SUSPENSE_DECRYPT_ORBIT",
    );
    audio.startDecryptHeartbeat();
  },
  onRevealResult: (index, isVenom, isShatter, targetSelf, actor, damage) => {
    audio.stopDecryptHeartbeat();
    audio.playShatter();
    scene.chalices.revealChalice(index, isVenom, isShatter, targetSelf, actor === "ORACLE");
    scene.oracle.setHandReach(false);

    if (isVenom) {
      audio.playVenomStrike();
      if (!isShatter) {
        const hitOracle = (actor === "PLAYER" && !targetSelf) || (actor === "ORACLE" && targetSelf);
        const snap = getActiveSnapshot();
        const victimHpAfter = hitOracle ? snap.oracleHp : snap.playerHp;
        scene.triggerVenomLightning(hitOracle ? "ORACLE" : "PLAYER", victimHpAfter, Math.max(1, damage));
        audio.playThunder(140 + Math.floor(Math.random() * 180));
        scene.oracle.setMood(hitOracle ? "VENOM_HIT" : "PLAYER_HIT", 2.4);
      } else {
        scene.flashRevealLight("#C4161C", 2.8);
        scene.triggerShake(0.05);
      }
    } else {
      audio.playNectarBlessing();
      audio.duckRainForNectar();
      scene.triggerNectarRelief();
      if (!isShatter && actor === "PLAYER" && targetSelf) {
        scene.setCameraPreset("DRINK_SELF_POV");
      }
    }
  },
  onPrivatePeek: (index, isVenom) => {
    audio.playPeekScan();
    scene.setCameraPreset("PEEK_XRAY_CLOSEUP");
    scene.chalices.playPrivatePeek(index, isVenom);
    window.setTimeout(() => {
      const snap = getActiveSnapshot();
      if (snap.phase === "PLAYER_TURN") {
        scene.setCameraPreset("TABLE_OVERVIEW");
      }
    }, 3200);
  },
  onBloodOath: () => {
    audio.playBloodOath();
    scene.flashRevealLight("#C1121F", 2.4);
    scene.triggerShake(0.02);
  },
  onAntidote: () => {
    audio.playAntidote();
    scene.flashRevealLight("#FFD166", 2.1);
  },
};

const localEngine = new LocalPreviewEngine(effects);
const sepoliaEngine = new SepoliaGameEngine(effects);

function getActiveSnapshot(): GameSnapshot {
  return activeMode === "SEPOLIA" ? sepoliaEngine.getSnapshot() : localEngine.getSnapshot();
}

function saveConfig(contractAddress: string, rpcUrl: string): void {
  if (contractAddress.trim()) localStorage.setItem(LS_CONTRACT, contractAddress.trim());
  if (rpcUrl.trim()) localStorage.setItem(LS_RPC, rpcUrl.trim());
}

async function refreshRelayerStatus(): Promise<void> {
  const rpc = localStorage.getItem(LS_RPC) || DEFAULT_SEPOLIA_RPC;
  try {
    const bal = await sepoliaEngine.relayer.getBalanceEth(rpc);
    hud.setRelayerStatus(sepoliaEngine.relayer.isEnabled(), Number(bal).toFixed(4));
  } catch {
    hud.setRelayerStatus(sepoliaEngine.relayer.isEnabled(), "—");
  }
}

function initScene(): SceneManager {
  return new SceneManager(canvasRoot!, {
    onArtifactClick: (id: ArtifactId) => {
      audio.unlock();
      if (activeMode === "SEPOLIA") void sepoliaEngine.useArtifact(id);
      else void localEngine.useArtifact(id);
    },
    onArtifactHover: (ev) => {
      hud.updateArtifactHover(ev);
      if (ev.id) audio.playHoverChime();
    },
    onContextLost: () => {
      hud.showContextLost();
    },
  });
}

scene = initScene();

const storedContract = localStorage.getItem(LS_CONTRACT);
const savedContract =
  storedContract && storedContract.toLowerCase() !== ODU_V1_CONTRACT_ADDRESS.toLowerCase()
    ? storedContract
    : DEFAULT_CONTRACT_ADDRESS;
const savedRpc = localStorage.getItem(LS_RPC) || DEFAULT_SEPOLIA_RPC;
const urlMatchId = new URLSearchParams(window.location.search).get("match")?.trim() || "";
const savedMatch = loadSavedMatch(savedContract);

hud = new HudController(
  hudRoot,
  {
    onStartLocalPreview: () => {
      audio.unlock();
      sepoliaEngine.stop();
      activeMode = "LOCAL";
      void localEngine.startMatch();
    },
    onStartSepoliaSolo: async (contractAddr, rpcUrl) => {
      audio.unlock();
      saveConfig(contractAddr, rpcUrl);
      activeMode = "SEPOLIA";
      try {
        await sepoliaEngine.startSoloMatch(contractAddr, rpcUrl);
        void refreshRelayerStatus();
      } catch (err) {
        showEngineError(err);
      }
    },
    onCreateSepoliaPvp: async (contractAddr, rpcUrl) => {
      audio.unlock();
      saveConfig(contractAddr, rpcUrl);
      activeMode = "SEPOLIA";
      try {
        await sepoliaEngine.createPvpMatch(contractAddr, rpcUrl);
        void refreshRelayerStatus();
      } catch (err) {
        showEngineError(err);
      }
    },
    onJoinSepoliaPvp: async (contractAddr, rpcUrl, matchId) => {
      audio.unlock();
      saveConfig(contractAddr, rpcUrl);
      activeMode = "SEPOLIA";
      try {
        await sepoliaEngine.joinPvpMatch(contractAddr, rpcUrl, matchId);
        void refreshRelayerStatus();
      } catch (err) {
        showEngineError(err);
      }
    },
    onResumeMatch: async (contractAddr, rpcUrl, matchId) => {
      audio.unlock();
      saveConfig(contractAddr, rpcUrl);
      activeMode = "SEPOLIA";
      try {
        await sepoliaEngine.resumeMatch(contractAddr, rpcUrl, matchId);
        void refreshRelayerStatus();
      } catch (err) {
        clearSavedMatch();
        showEngineError(err);
      }
    },
    onRetryKms: () => {
      audio.unlock();
      void sepoliaEngine.retryKmsRecovery();
    },
    onConfirmPendingReveal: () => {
      audio.unlock();
      void sepoliaEngine.confirmPendingReveal();
    },
    onClaimTimeoutWin: () => {
      audio.unlock();
      void sepoliaEngine.claimTimeoutWin();
    },
    onDrinkSelf: () => {
      audio.unlock();
      if (activeMode === "SEPOLIA") void sepoliaEngine.commitDrink(true);
      else void localEngine.commitDrink(true);
    },
    onOfferOracle: () => {
      audio.unlock();
      if (activeMode === "SEPOLIA") void sepoliaEngine.commitDrink(false);
      else void localEngine.commitDrink(false);
    },
    onArtifactClick: (id) => {
      audio.unlock();
      if (activeMode === "SEPOLIA") void sepoliaEngine.useArtifact(id);
      else void localEngine.useArtifact(id);
    },
    onToggleMute: () => {
      audio.unlock();
      const muted = audio.toggleMute();
      hud.setMuted(muted);
    },
    onCycleQuality: () => {
      const order: Array<"auto" | "high" | "medium" | "low"> = ["auto", "high", "medium", "low"];
      const curr = scene.getQualitySetting();
      const next = order[(order.indexOf(curr) + 1) % order.length];
      const active = scene.setQuality(next);
      hud.setQualityLabel(next, active);
    },
    onRestoreContext: () => {
      scene.dispose();
      scene = initScene();
      hud.sync(getActiveSnapshot());
    },
    onToggleRelayer: (enabled) => {
      sepoliaEngine.relayer.setEnabled(enabled);
      void refreshRelayerStatus();
    },
    onFundRelayer: async () => {
      const w = sepoliaEngine.getWallet();
      if (!w) {
        hud.setTitleError("Connect Sepolia wallet first before funding Session Fate Relayer.");
        return;
      }
      try {
        await sepoliaEngine.relayer.fundFromUser(w.signer, "0.02");
        await refreshRelayerStatus();
      } catch (err) {
        hud.setTitleError((err as Error).message);
      }
    },
    onSweepRelayer: async () => {
      const w = sepoliaEngine.getWallet();
      if (!w) return;
      try {
        await sepoliaEngine.relayer.sweepBackToUser(
          w.address,
          sepoliaEngine.getRpcUrl() || savedRpc,
        );
        await refreshRelayerStatus();
      } catch (err) {
        hud.setTitleError((err as Error).message);
      }
    },
    onRefreshRelayer: () => {
      void refreshRelayerStatus();
    },
    onResetWalletSession: async () => {
      sepoliaEngine.stop();
      // Revoke MetaMask site permission (EIP-2255) so the account picker shows fresh next time
      try {
        await window.ethereum?.request({
          method: "wallet_revokePermissions",
          params: [{ eth_accounts: {} }],
        });
      } catch {
        // Older wallets that don't support wallet_revokePermissions still clear local state below
      }
      localStorage.removeItem(LS_CONTRACT);
      localStorage.removeItem(LS_RPC);
      localStorage.removeItem("odu_last_match_v2");
      localStorage.removeItem("odus_session_wallet_pk_v2");
      localStorage.removeItem("odus_session_wallet_enabled_v2");
      sessionStorage.clear();
      window.location.href = window.location.pathname;
    },
    onReturnToTitle: () => {
      sepoliaEngine.stop();
      scene.setCameraPreset("TITLE_SANCTUARY");
      const snap = getActiveSnapshot();
      hud.sync({ ...snap, phase: "TITLE" });
    },
  },
  audio.isMuted(),
  {
    contractAddress: savedContract,
    rpcUrl: savedRpc,
    relayerAddress: sepoliaEngine.relayer.getAddress(),
    relayerEnabled: sepoliaEngine.relayer.isEnabled(),
    duelMatchId: urlMatchId,
    resumeMatchId: savedMatch?.matchId ?? "",
  },
);

hud.sync(localEngine.getSnapshot());
