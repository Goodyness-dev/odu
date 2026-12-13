import type { ArtifactId } from "../scene/ArtifactsMesh";
import type { ArtifactHoverEvent } from "../scene/SceneManager";
import type { GameSnapshot } from "../types/game";

export interface HudCallbacks {
  onStartLocalPreview: () => void;
  onStartSepoliaSolo: (contractAddress: string, rpcUrl: string) => void;
  onCreateSepoliaPvp: (contractAddress: string, rpcUrl: string) => void;
  onJoinSepoliaPvp: (contractAddress: string, rpcUrl: string, matchId: string) => void;
  onResumeMatch: (contractAddress: string, rpcUrl: string, matchId: string) => void;
  onRetryKms: () => void;
  onConfirmPendingReveal: () => void;
  onClaimTimeoutWin: () => void;
  onDrinkSelf: () => void;
  onOfferOracle: () => void;
  onArtifactClick: (id: ArtifactId) => void;
  onToggleMute: () => void;
  onCycleQuality: () => void;
  onRestoreContext: () => void;
  onToggleRelayer: (enabled: boolean) => void;
  onFundRelayer: () => void;
  onSweepRelayer: () => void;
  onRefreshRelayer: () => void;
  onReturnToTitle: () => void;
}

export interface HudDefaults {
  contractAddress: string;
  rpcUrl: string;
  relayerAddress: string;
  relayerEnabled: boolean;
  /** Match ID from a ?match= duel link (prefills Join). */
  duelMatchId: string;
  /** Last match this browser played on the current contract (enables Resume). */
  resumeMatchId: string;
}

const ARTIFACT_META: Record<ArtifactId, { title: string; desc: string }> = {
  oraclesEye: {
    title: "Oracle's Eye",
    desc: "Privately decrypts the active chalice using FHE.allow — only you see inside.",
  },
  shatter: {
    title: "Obsidian Dagger",
    desc: "Shatters & discards the active chalice publicly without drinking it.",
  },
  bloodOath: {
    title: "Blood Oath Seal",
    desc: "Doubles damage if the next drink is Venom (consumed on the next drink, even if Nectar).",
  },
  antidote: {
    title: "Golden Antidote",
    desc: "Restores +1 extinguished Life Candle (up to 3 HP).",
  },
};

export class HudController {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private roundPillEl!: HTMLElement;
  private modePillEl!: HTMLElement;
  private whisperEl!: HTMLElement;
  private playerFlamesEl!: HTMLElement;
  private oracleFlamesEl!: HTMLElement;
  private rivalLabelEl!: HTMLElement;
  private actionBarEl!: HTMLElement;
  private drinkBtn!: HTMLButtonElement;
  private offerBtn!: HTMLButtonElement;
  private commitFateBtn!: HTMLButtonElement;
  private retryKmsBtn!: HTMLButtonElement;
  private timeoutBtn!: HTMLButtonElement;
  private pvpLobbyBannerEl!: HTMLElement;
  private pvpLobbyIdEl!: HTMLElement;
  private chipButtons: Partial<Record<ArtifactId, HTMLButtonElement>> = {};
  private muteBtn!: HTMLButtonElement;
  private qualityBtn!: HTMLButtonElement;
  private drawerEl!: HTMLElement;
  private drawerToggleBtn!: HTMLButtonElement;
  private rulesModalEl!: HTMLElement;
  private titleOverlayEl!: HTMLElement;
  private titleErrorEl!: HTMLElement;
  private contractInputEl!: HTMLInputElement;
  private rpcInputEl!: HTMLInputElement;
  private joinIdInputEl!: HTMLInputElement;
  private finishOverlayEl!: HTMLElement;
  private finishTitleEl!: HTMLElement;
  private finishSubEl!: HTMLElement;
  private contextOverlayEl!: HTMLElement;
  private tooltipEl!: HTMLElement;
  private tooltipTitleEl!: HTMLElement;
  private tooltipDescEl!: HTMLElement;

  private telNetworkEl!: HTMLElement;
  private telContractEl!: HTMLElement;
  private telTxEl!: HTMLElement;
  private telHandleEl!: HTMLElement;
  private telHandlesListEl!: HTMLElement;
  private telAclEl!: HTMLElement;
  private telLogEl!: HTMLElement;
  private relayerToggleBtn!: HTMLButtonElement;
  private relayerBalEl!: HTMLElement;
  private relayerBoxEl!: HTMLElement;
  private playerPanelEl!: HTMLElement;
  private oraclePanelEl!: HTMLElement;

  private currentMatchId = "";

  constructor(
    root: HTMLElement,
    callbacks: HudCallbacks,
    initialMuted: boolean,
    defaults: HudDefaults,
  ) {
    this.root = root;
    this.callbacks = callbacks;
    this.renderShell(initialMuted, defaults);
  }

  private renderShell(initialMuted: boolean, defaults: HudDefaults): void {
    this.root.innerHTML = `
      <div class="top-bar hud-interactive">
        <div class="brand-group">
          <div class="brand-mark">ODÙ</div>
          <div class="pill" id="round-pill">ROUND 1 • 6 SEALED</div>
          <div class="pill" id="mode-pill">SANCTUM</div>
        </div>
        <div class="controls-group">
          <button class="icon-btn" id="btn-quality">Quality: Auto</button>
          <button class="icon-btn" id="btn-mute">${initialMuted ? "Audio: Off" : "Audio: On"}</button>
          <button class="icon-btn" id="btn-rules">Rules</button>
          <button class="icon-btn" id="btn-fhe-drawer">FHE Proof</button>
        </div>
      </div>

      <div class="status-whisper" id="status-whisper">Connect Sepolia wallet or preview in 3D.</div>

      <div class="life-panel player" id="panel-player">
        <div class="life-label">Your Candles</div>
        <div class="life-flames" id="player-flames"></div>
      </div>

      <div class="life-panel oracle" id="panel-oracle">
        <div class="life-label" id="rival-label">Masked Oracle</div>
        <div class="life-flames" id="oracle-flames"></div>
      </div>

      <div class="fhe-drawer hud-interactive hidden" id="fhe-drawer">
        <div class="drawer-header">
          <span class="drawer-title">ZAMA FHEVM TELEMETRY</span>
          <button class="icon-btn" id="btn-close-drawer">Close</button>
        </div>
        <div class="telemetry-row">
          <span class="telemetry-label">Network & Match</span>
          <span class="telemetry-val" id="tel-network">Local 3D Preview</span>
        </div>
        <div class="telemetry-row">
          <span class="telemetry-label">Sepolia Contract</span>
          <span class="telemetry-val" id="tel-contract">Not connected</span>
        </div>
        <div class="telemetry-row">
          <span class="telemetry-label">Last Transaction</span>
          <span class="telemetry-val" id="tel-tx">—</span>
        </div>
        <div class="telemetry-row">
          <span class="telemetry-label">Active Chalice ebool Handle</span>
          <span class="telemetry-val" id="tel-handle">0x0000...</span>
        </div>
        <div class="telemetry-row">
          <span class="telemetry-label">ACL Confidentiality State</span>
          <div><span class="acl-badge" id="tel-acl">LOCKED (FHE Ciphertext)</span></div>
        </div>
        <div class="telemetry-row">
          <span class="telemetry-label">Chamber Ciphertexts (6 ebool)</span>
          <div class="handles-grid" id="tel-handles-list"></div>
        </div>

        <div class="relayer-box" id="relayer-box">
          <div class="telemetry-label">Session Fate Relayer (1-Click/Turn UX)</div>
          <div class="telemetry-val" style="font-size:0.66rem">${defaults.relayerAddress}</div>
          <div class="telemetry-val" id="relayer-bal">Balance: — ETH</div>
          <div class="relayer-actions">
            <button class="icon-btn ${defaults.relayerEnabled ? "active" : ""}" id="btn-relayer-toggle">
              ${defaults.relayerEnabled ? "Auto-Settle: ON" : "Auto-Settle: OFF"}
            </button>
            <button class="icon-btn" id="btn-relayer-fund">Fund 0.005</button>
            <button class="icon-btn" id="btn-relayer-sweep">Sweep</button>
          </div>
        </div>

        <div class="telemetry-log" id="tel-log"></div>
      </div>

      <div class="action-bar hud-interactive hidden" id="action-bar">
        <div class="pvp-lobby-banner hidden" id="pvp-lobby-banner">
          <span>Share Duel Link: <strong id="pvp-lobby-id">—</strong></span>
          <button class="icon-btn" id="btn-copy-match-id">Copy Duel Link</button>
        </div>

        <div class="artifact-strip" id="artifact-strip"></div>

        <div class="action-buttons">
          <button class="ritual-btn commit-fate-btn hidden" id="btn-retry-kms">
            Retry KMS Proof &amp; Resolve
            <small>Your move is safe on-chain</small>
          </button>
          <button class="ritual-btn commit-fate-btn hidden" id="btn-commit-fate">
            Commit Fate On-Chain
            <small>Submit verified Zama KMS proof</small>
          </button>
          <button class="ritual-btn hidden" id="btn-claim-timeout">
            Claim Timeout Win
            <small>Rival inactive > 5 min</small>
          </button>
          <button class="ritual-btn primary" id="btn-drink-self">
            Drink Chalice
            <small>Nectar grants extra turn</small>
          </button>
          <button class="ritual-btn danger" id="btn-offer-oracle">
            Offer to Rival
            <small>Force rival to drink</small>
          </button>
        </div>
      </div>

      <div class="tooltip-3d hidden" id="tooltip-3d">
        <div class="tooltip-title" id="tooltip-title"></div>
        <div class="tooltip-desc" id="tooltip-desc"></div>
      </div>

      <div class="center-overlay title-hero-overlay hud-interactive" id="title-overlay">
        <div class="sanctum-card title-hero-card">
          <div class="sanctum-eyebrow">SEPOLIA FHEVM • CONFIDENTIAL DUEL</div>
          <h1 class="sanctum-title">ODÙ<span class="sanctum-title-sub">The Oracle's Chalice</span></h1>
          <p class="sanctum-sub">
            Six sealed chalices shuffled in encrypted FHEVM memory. Peek privately with the Oracle's Eye, bluff your rival, and survive Sango's storm.
          </p>

          <div class="card-actions">
            <button class="ritual-btn primary hero-cta" id="btn-resume-match" ${defaults.resumeMatchId ? "" : 'style="display:none"'}>
              Resume Match #${defaults.resumeMatchId}
              <small>Reconnect and settle pending reveal</small>
            </button>

            <button class="ritual-btn primary hero-cta" id="btn-sepolia-solo">
              Play Solo on Sepolia
              <small>1 Wallet • Blind Onchain Oracle + FHEVM</small>
            </button>

            <div class="pvp-row">
              <button class="ritual-btn pvp-create-btn" id="btn-sepolia-pvp-create">
                Create 1v1
              </button>
              <input class="sanctum-input pvp-id-input" id="input-pvp-id" placeholder="Match ID" inputmode="numeric" value="${defaults.duelMatchId}" aria-label="PvP Match ID" />
              <button class="ritual-btn ${defaults.duelMatchId ? "primary" : ""} pvp-join-btn" id="btn-sepolia-pvp-join">${defaults.duelMatchId ? "Accept" : "Join"}</button>
            </div>

            <button class="secondary-preview-btn" id="btn-enter-preview">
              Try Instant 3D Preview (No Wallet)
            </button>

            <details class="config-details" ${defaults.contractAddress ? "" : "open"}>
              <summary>Sepolia Network Config</summary>
              <div class="config-fields">
                <div>
                  <label class="config-field-label" for="input-contract-addr">OraclesChalice v2 Address</label>
                  <input class="sanctum-input" id="input-contract-addr" value="${defaults.contractAddress}" placeholder="0x..." />
                </div>
                <div>
                  <label class="config-field-label" for="input-rpc-url">Sepolia RPC URL</label>
                  <input class="sanctum-input" id="input-rpc-url" value="${defaults.rpcUrl}" placeholder="https://eth-sepolia.g.alchemy.com/v2/..." />
                </div>
              </div>
            </details>
          </div>
          <div class="title-error" id="title-error"></div>
        </div>
      </div>

      <div class="center-overlay hud-interactive hidden" id="finish-overlay">
        <div class="sanctum-card">
          <div class="sanctum-eyebrow">THE RITUAL CONCLUDES</div>
          <h2 class="sanctum-title" id="finish-title">VICTORY</h2>
          <p class="sanctum-sub" id="finish-sub"></p>
          <div class="card-actions">
            <button class="ritual-btn primary" id="btn-play-again">Return to Sanctum Lobby</button>
          </div>
        </div>
      </div>

      <div class="center-overlay hud-interactive hidden" id="rules-modal">
        <div class="sanctum-card">
          <div class="sanctum-eyebrow">CODEX OF THE SANCTUM</div>
          <h2 class="sanctum-title" style="font-size:1.5rem;">HOW TO PLAY</h2>
          <ul class="rules-list">
            <li><strong>Encrypted Chamber:</strong> Each round seals 6 chalices with a known Venom/Nectar ratio (2V/4N → 3V/3N → 4V/2N) shuffled homomorphically via <code>FHE.randEuint8</code>.</li>
            <li><strong>Drink Yourself:</strong> Safe <em>Sacred Nectar</em> grants an extra turn. <em>Venom</em> extinguishes 1 Fitila lamp.</li>
            <li><strong>Offer to Rival:</strong> Forces the Oracle (or PvP rival) to drink; turn passes afterward.</li>
            <li><strong>Table Artifacts (Click in 3D or below):</strong>
              <br/>• <em>Oracle's Eye:</em> Private <code>FHE.allow</code> X-ray peek for your eyes only.
              <br/>• <em>Obsidian Dagger:</em> Publicly shatters and skips the active chalice.
              <br/>• <em>Blood Oath:</em> If the next drink is Venom it deals 2 candles (consumed on the next drink, even if Nectar).
              <br/>• <em>Golden Antidote:</em> Relights +1 Fitila lamp (max 3).
            </li>
          </ul>
          <button class="ritual-btn primary" id="btn-close-rules">Return to Table</button>
        </div>
      </div>

      <div class="center-overlay hud-interactive hidden" id="context-overlay">
        <div class="sanctum-card">
          <div class="sanctum-eyebrow">GRAPHICS INTERRUPTED</div>
          <h2 class="sanctum-title" style="font-size:1.45rem;">SANCTUM PAUSED</h2>
          <p class="sanctum-sub">WebGL graphics context was lost. Click below to restore the ritual chamber.</p>
          <button class="ritual-btn primary" id="btn-restore-webgl">Restore Graphics</button>
        </div>
      </div>

      <div class="app-disclaimer" role="note">
        This project is not audited, endorsed or operated by Zama. Use at your own risk.
      </div>
    `;

    this.roundPillEl = this.q("#round-pill");
    this.modePillEl = this.q("#mode-pill");
    this.whisperEl = this.q("#status-whisper");
    this.playerFlamesEl = this.q("#player-flames");
    this.oracleFlamesEl = this.q("#oracle-flames");
    this.rivalLabelEl = this.q("#rival-label");
    this.actionBarEl = this.q("#action-bar");
    this.drinkBtn = this.q("#btn-drink-self") as HTMLButtonElement;
    this.offerBtn = this.q("#btn-offer-oracle") as HTMLButtonElement;
    this.commitFateBtn = this.q("#btn-commit-fate") as HTMLButtonElement;
    this.retryKmsBtn = this.q("#btn-retry-kms") as HTMLButtonElement;
    this.timeoutBtn = this.q("#btn-claim-timeout") as HTMLButtonElement;
    this.pvpLobbyBannerEl = this.q("#pvp-lobby-banner");
    this.pvpLobbyIdEl = this.q("#pvp-lobby-id");
    this.muteBtn = this.q("#btn-mute") as HTMLButtonElement;
    this.qualityBtn = this.q("#btn-quality") as HTMLButtonElement;
    this.drawerEl = this.q("#fhe-drawer");
    this.drawerToggleBtn = this.q("#btn-fhe-drawer") as HTMLButtonElement;
    this.rulesModalEl = this.q("#rules-modal");
    this.titleOverlayEl = this.q("#title-overlay");
    this.titleErrorEl = this.q("#title-error");
    this.contractInputEl = this.q("#input-contract-addr") as HTMLInputElement;
    this.rpcInputEl = this.q("#input-rpc-url") as HTMLInputElement;
    this.joinIdInputEl = this.q("#input-pvp-id") as HTMLInputElement;
    this.finishOverlayEl = this.q("#finish-overlay");
    this.finishTitleEl = this.q("#finish-title");
    this.finishSubEl = this.q("#finish-sub");
    this.contextOverlayEl = this.q("#context-overlay");
    this.tooltipEl = this.q("#tooltip-3d");
    this.tooltipTitleEl = this.q("#tooltip-title");
    this.tooltipDescEl = this.q("#tooltip-desc");

    this.telNetworkEl = this.q("#tel-network");
    this.telContractEl = this.q("#tel-contract");
    this.telTxEl = this.q("#tel-tx");
    this.telHandleEl = this.q("#tel-handle");
    this.telHandlesListEl = this.q("#tel-handles-list");
    this.telAclEl = this.q("#tel-acl");
    this.telLogEl = this.q("#tel-log");
    this.relayerToggleBtn = this.q("#btn-relayer-toggle") as HTMLButtonElement;
    this.relayerBalEl = this.q("#relayer-bal");
    this.relayerBoxEl = this.q("#relayer-box");
    this.playerPanelEl = this.q("#panel-player");
    this.oraclePanelEl = this.q("#panel-oracle");

    const strip = this.q("#artifact-strip");
    (["oraclesEye", "shatter", "bloodOath", "antidote"] as ArtifactId[]).forEach((id) => {
      const btn = document.createElement("button");
      btn.className = "artifact-chip";
      btn.innerHTML = `<span>${ARTIFACT_META[id].title}</span> <span class="count">0</span>`;
      btn.addEventListener("click", () => this.callbacks.onArtifactClick(id));
      strip.appendChild(btn);
      this.chipButtons[id] = btn;
    });

    this.q("#btn-enter-preview").addEventListener("click", () => {
      this.setTitleError("");
      this.callbacks.onStartLocalPreview();
    });
    this.q("#btn-sepolia-solo").addEventListener("click", () => {
      this.setTitleError("");
      this.callbacks.onStartSepoliaSolo(this.contractInputEl.value, this.rpcInputEl.value);
    });
    this.q("#btn-sepolia-pvp-create").addEventListener("click", () => {
      this.setTitleError("");
      this.callbacks.onCreateSepoliaPvp(this.contractInputEl.value, this.rpcInputEl.value);
    });
    this.q("#btn-sepolia-pvp-join").addEventListener("click", () => {
      this.setTitleError("");
      this.callbacks.onJoinSepoliaPvp(
        this.contractInputEl.value,
        this.rpcInputEl.value,
        this.joinIdInputEl.value,
      );
    });

    this.q("#btn-resume-match").addEventListener("click", () => {
      this.setTitleError("");
      this.callbacks.onResumeMatch(this.contractInputEl.value, this.rpcInputEl.value, defaults.resumeMatchId);
    });
    this.retryKmsBtn.addEventListener("click", () => this.callbacks.onRetryKms());

    this.q("#btn-copy-match-id").addEventListener("click", () => {
      if (this.currentMatchId) {
        const url = `${window.location.origin}${window.location.pathname}?match=${this.currentMatchId}`;
        void navigator.clipboard?.writeText(url);
        const btn = this.q("#btn-copy-match-id");
        btn.textContent = "Copied!";
        window.setTimeout(() => (btn.textContent = "Copy Duel Link"), 1600);
      }
    });
    this.q("#btn-play-again").addEventListener("click", () => this.callbacks.onReturnToTitle());
    this.commitFateBtn.addEventListener("click", () => this.callbacks.onConfirmPendingReveal());
    this.timeoutBtn.addEventListener("click", () => this.callbacks.onClaimTimeoutWin());
    this.drinkBtn.addEventListener("click", () => this.callbacks.onDrinkSelf());
    this.offerBtn.addEventListener("click", () => this.callbacks.onOfferOracle());
    this.muteBtn.addEventListener("click", () => this.callbacks.onToggleMute());
    this.qualityBtn.addEventListener("click", () => this.callbacks.onCycleQuality());

    this.drawerToggleBtn.addEventListener("click", () => {
      const hidden = this.drawerEl.classList.toggle("hidden");
      this.drawerToggleBtn.classList.toggle("active", !hidden);
      if (!hidden) this.callbacks.onRefreshRelayer();
    });
    this.q("#btn-close-drawer").addEventListener("click", () => {
      this.drawerEl.classList.add("hidden");
      this.drawerToggleBtn.classList.remove("active");
    });

    this.relayerToggleBtn.addEventListener("click", () => {
      const next = !this.relayerToggleBtn.classList.contains("active");
      this.callbacks.onToggleRelayer(next);
    });
    this.q("#btn-relayer-fund").addEventListener("click", () => this.callbacks.onFundRelayer());
    this.q("#btn-relayer-sweep").addEventListener("click", () => this.callbacks.onSweepRelayer());

    this.q("#btn-rules").addEventListener("click", () => this.rulesModalEl.classList.remove("hidden"));
    this.q("#btn-close-rules").addEventListener("click", () => this.rulesModalEl.classList.add("hidden"));
    this.q("#btn-restore-webgl").addEventListener("click", () => {
      this.contextOverlayEl.classList.add("hidden");
      this.callbacks.onRestoreContext();
    });
  }

  private q(selector: string): HTMLElement {
    const el = this.root.querySelector(selector);
    if (!el) throw new Error(`Missing HUD element: ${selector}`);
    return el as HTMLElement;
  }

  public setTitleError(msg: string, showFaucet = false): void {
    this.titleErrorEl.textContent = msg;
    if (showFaucet) {
      const link = document.createElement("a");
      link.href = "https://cloud.google.com/application/web3/faucet/ethereum/sepolia";
      link.target = "_blank";
      link.rel = "noopener";
      link.className = "telemetry-link";
      link.textContent = " Open Sepolia faucet →";
      this.titleErrorEl.appendChild(link);
    }
  }

  public setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? "Audio: Off" : "Audio: On";
  }

  public setQualityLabel(setting: string, activeTier: string): void {
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    this.qualityBtn.textContent =
      setting === "auto" ? `Quality: Auto (${cap(activeTier)})` : `Quality: ${cap(setting)}`;
  }

  public setRelayerStatus(enabled: boolean, balanceEth: string): void {
    this.relayerToggleBtn.classList.toggle("active", enabled);
    this.relayerToggleBtn.textContent = enabled ? "Auto-Settle: ON" : "Auto-Settle: OFF";
    this.relayerBalEl.textContent = `Balance: ${balanceEth} ETH`;
  }

  public showContextLost(): void {
    this.contextOverlayEl.classList.remove("hidden");
  }

  public updateArtifactHover(ev: ArtifactHoverEvent): void {
    if (!ev.id) {
      this.tooltipEl.classList.add("hidden");
      return;
    }
    const meta = ARTIFACT_META[ev.id];
    this.tooltipTitleEl.textContent = meta.title;
    this.tooltipDescEl.textContent = meta.desc;
    this.tooltipEl.style.left = `${ev.screenX}px`;
    this.tooltipEl.style.top = `${ev.screenY}px`;
    this.tooltipEl.classList.remove("hidden");
  }

  public sync(state: GameSnapshot): void {
    const sealedLeft = Math.max(0, 6 - state.cursor);
    const nectarLeft = Math.max(0, sealedLeft - state.remainingVenom);

    this.roundPillEl.innerHTML = `ROUND <strong>${state.reloadCount || 1}</strong> • ${sealedLeft}/6 SEALED • <span class="pill-venom">${state.remainingVenom}V</span> / <span class="pill-nectar">${nectarLeft}N</span>`;
    this.modePillEl.textContent = state.modeLabel;
    this.rivalLabelEl.textContent = state.rivalLabel;

    this.whisperEl.textContent = state.whisper;
    this.whisperEl.className = `status-whisper ${state.whisperTone === "default" ? "" : state.whisperTone}`;

    this.renderFlames(this.playerFlamesEl, state.playerHp);
    this.renderFlames(this.oracleFlamesEl, state.oracleHp);

    const inTitle = state.phase === "TITLE";
    this.titleOverlayEl.classList.toggle("hidden", !inTitle);

    // Hide gameplay HUD clutter while on Title screen so nothing bleeds behind the hero!
    this.roundPillEl.classList.toggle("hidden", inTitle);
    this.modePillEl.classList.toggle("hidden", inTitle);
    this.whisperEl.classList.toggle("hidden", inTitle);
    this.playerPanelEl.classList.toggle("hidden", inTitle);
    this.oraclePanelEl.classList.toggle("hidden", inTitle);
    this.drawerToggleBtn.classList.toggle("hidden", inTitle);
    if (inTitle) {
      this.drawerEl.classList.add("hidden");
      this.drawerToggleBtn.classList.remove("active");
    }

    // Only show Sepolia Fate Relayer controls when playing on Sepolia
    this.relayerBoxEl.classList.toggle("hidden", state.networkMode !== "SEPOLIA");

    const isFinished = state.phase === "FINISHED";
    this.finishOverlayEl.classList.toggle("hidden", !isFinished);
    if (isFinished) {
      const playerWon = state.winner === "PLAYER";
      this.finishTitleEl.textContent = playerWon ? "YOU SURVIVED" : "THE ORACLE CLAIMS YOU";
      this.finishSubEl.textContent = playerWon
        ? "Your rival's final oil lamp fades in the storm. Victory verified on FHEVM."
        : "Your final oil lamp went dark. Sango's Storm Altar claims another challenger.";
    }

    this.currentMatchId = state.matchId || "";
    this.pvpLobbyBannerEl.classList.toggle("hidden", !state.waitingForOpponent);
    this.pvpLobbyIdEl.textContent = state.matchId || "—";

    const canAct = state.phase === "PLAYER_TURN";
    this.actionBarEl.classList.toggle("hidden", inTitle || isFinished);

    this.commitFateBtn.classList.toggle("hidden", !state.pendingManualResolve);
    this.retryKmsBtn.classList.toggle("hidden", !state.kmsRecoveryNeeded);
    this.timeoutBtn.classList.toggle("hidden", !state.canClaimTimeout);

    const showTurnBtns = !state.pendingManualResolve && !state.waitingForOpponent && !state.kmsRecoveryNeeded;
    this.drinkBtn.classList.toggle("hidden", !showTurnBtns);
    this.offerBtn.classList.toggle("hidden", !showTurnBtns);
    this.drinkBtn.disabled = !canAct;
    this.offerBtn.disabled = !canAct;

    (["oraclesEye", "shatter", "bloodOath", "antidote"] as ArtifactId[]).forEach((id) => {
      const btn = this.chipButtons[id];
      if (!btn) return;
      const cnt = state.playerInventory[id];
      btn.disabled = !canAct || cnt <= 0 || state.pendingManualResolve;
      const countEl = btn.querySelector(".count");
      if (countEl) countEl.textContent = String(cnt);
    });

    // Telemetry Drawer
    this.telNetworkEl.textContent =
      state.networkMode === "SEPOLIA"
        ? `Sepolia FHEVM (11155111) • Match #${state.matchId ?? "—"}`
        : "Local 3D Preview";

    if (state.contractAddress) {
      this.telContractEl.innerHTML = `<a class="telemetry-link" target="_blank" rel="noopener" href="https://sepolia.etherscan.io/address/${state.contractAddress}">${state.contractAddress}</a>`;
    } else {
      this.telContractEl.textContent = "Not connected";
    }

    if (state.lastTxHash) {
      this.telTxEl.innerHTML = `<a class="telemetry-link" target="_blank" rel="noopener" href="https://sepolia.etherscan.io/tx/${state.lastTxHash}">${state.lastTxHash.slice(0, 14)}...${state.lastTxHash.slice(-10)}</a>`;
    } else {
      this.telTxEl.textContent = "—";
    }

    this.telHandleEl.textContent = state.activeHandle;
    this.telAclEl.textContent = state.aclStatus;
    this.telAclEl.className = "acl-badge";
    if (state.aclStatus.includes("PRIVATE")) this.telAclEl.classList.add("private");
    else if (state.aclStatus.includes("VERIFIED") && !state.pendingManualResolve) {
      this.telAclEl.classList.add(state.whisperTone === "venom" ? "venom" : "nectar");
    }

    this.telHandlesListEl.innerHTML = (state.allHandles || [])
      .map((h, i) => {
        const st = state.slotStates[i] ?? "SEALED";
        const shortH = `${h.slice(0, 10)}...${h.slice(-6)}`;
        return `<div class="handle-item ${i === state.cursor ? "active" : ""}"><span>#${i + 1} ${shortH}</span><span>${st}</span></div>`;
      })
      .join("");

    this.telLogEl.innerHTML = state.logs
      .map((line) => `<div class="log-entry"><strong>›</strong> ${line}</div>`)
      .join("");
  }

  private renderFlames(container: HTMLElement, hp: number): void {
    let html = "";
    for (let i = 0; i < 3; i++) {
      html += `<span class="flame-pip ${i < hp ? "" : "extinguished"}"></span>`;
    }
    container.innerHTML = html;
  }
}
