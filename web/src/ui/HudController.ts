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
  onResetWalletSession: () => void;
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
  private oddsBarEl!: HTMLElement;
  private oddsPctEl!: HTMLElement;
  private oddsCountsEl!: HTMLElement;
  private oddsFillEl!: HTMLElement;
  private oddsSlotsEl!: HTMLElement;
  private turnBannerEl!: HTMLElement;
  private liveProofEl!: HTMLElement;
  private liveProofAclEl!: HTMLElement;
  private liveProofHandleEl!: HTMLElement;
  private liveProofLinksEl!: HTMLElement;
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

      <div class="suspense-odds-bar hidden" id="suspense-odds-bar">
        <div class="odds-top-row">
          <span class="turn-badge player-turn" id="turn-banner">YOUR TURN</span>
          <span class="odds-risk-pct" id="odds-pct">33% VENOM RISK</span>
          <span class="odds-counts" id="odds-counts">
            <strong class="v-cnt">2 VENOM</strong> • <strong class="n-cnt">4 NECTAR</strong>
          </span>
        </div>
        <div class="odds-meter-track">
          <div class="odds-meter-fill" id="odds-fill" style="width:33%"></div>
        </div>
        <div class="odds-slots-row" id="odds-slots"></div>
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
          <span class="telemetry-label">Sepolia Contract (Verified v2)</span>
          <span class="telemetry-val" id="tel-contract">Not connected</span>
        </div>
        <div class="telemetry-row">
          <span class="telemetry-label">Zama Sepolia Coprocessor (Verified)</span>
          <span class="telemetry-val" style="font-size:0.66rem; line-height:1.45;">
            ACL: <a class="telemetry-link" target="_blank" rel="noopener" href="https://sepolia.etherscan.io/address/0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D">0xf0Ffdc...433D</a><br/>
            FHEVM: <a class="telemetry-link" target="_blank" rel="noopener" href="https://sepolia.etherscan.io/address/0x92C920834Ec8941d2C77D188936E1f7A6f49c127">0x92C920...c127</a><br/>
            KMS: <a class="telemetry-link" target="_blank" rel="noopener" href="https://sepolia.etherscan.io/address/0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A">0xbE0E38...311A</a>
          </span>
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

        <div class="relayer-box">
          <div class="telemetry-label">1-Click Session Wallet (Zero Popups)</div>
          <div class="telemetry-val" style="font-size:0.66rem">${defaults.relayerAddress}</div>
          <div class="telemetry-val" id="relayer-bal">Balance: — ETH</div>
          <div class="relayer-actions">
            <button class="icon-btn ${defaults.relayerEnabled ? "active" : ""}" id="btn-relayer-toggle">
              ${defaults.relayerEnabled ? "Zero-Popup: ON" : "Zero-Popup: OFF"}
            </button>
            <button class="icon-btn" id="btn-relayer-fund">Top Up 0.02</button>
            <button class="icon-btn" id="btn-relayer-sweep">Sweep Back</button>
          </div>
        </div>

        <div class="telemetry-log" id="tel-log"></div>
      </div>

      <div class="live-proof-ribbon hud-interactive hidden" id="live-proof-ribbon">
        <div class="live-proof-head">
          <span class="live-proof-dot"></span>
          <span class="live-proof-title">LIVE FHEVM PROOF</span>
          <span class="acl-badge" id="live-proof-acl">LOCKED</span>
        </div>
        <div class="live-proof-handle" id="live-proof-handle">Cup #1 ebool: 0x0000...</div>
        <div class="live-proof-links" id="live-proof-links"></div>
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

      <div class="center-overlay hud-interactive" id="title-overlay">
        <div class="sanctum-card">
          <div class="sanctum-eyebrow">FHEVM • SEPOLIA CONFIDENTIAL GAMING</div>
          <h1 class="sanctum-title">ODÙ: THE ORACLE'S CHALICE</h1>
          <p class="sanctum-sub">
            Six Benin-bronze chalices. Encrypted Venom and Sacred Nectar shuffled in FHEVM ciphertext.
            Drink to earn extra turns, force the Oracle to sip, or invoke the Oracle's Eye to peek past the seal.
          </p>

          <div class="title-proof-bar">
            <span>✓ Verified Sepolia v2:</span>
            <a class="telemetry-link" target="_blank" rel="noopener" href="https://sepolia.etherscan.io/address/0x37925EEf8f81cd8D1DD2FBd4Bf00947b72e2B9A5#code">0x3792...B9A5 ↗</a>
            <span>•</span>
            <a class="telemetry-link" target="_blank" rel="noopener" href="https://sepolia.etherscan.io/tx/0x9fc67a7cd792d5fec3d210cd008c5fed02c1189f2663cb3581dab8fdf2108d73">Deploy Tx ↗</a>
            <span>•</span>
            <span>8/8 FHE Tests</span>
          </div>

          <div class="card-actions">
            <button class="ritual-btn primary ${defaults.resumeMatchId ? "" : "hidden"}" id="btn-resume-match">
              Resume Match #${defaults.resumeMatchId}
              <small>Reconnect &amp; finish any pending KMS reveal</small>
            </button>

            <button class="ritual-btn primary" id="btn-sepolia-solo">
              Play Solo on Sepolia
              <small>1-Click Session Wallet • Zero Popups All Match</small>
            </button>

            <div class="pvp-row">
              <button class="ritual-btn" id="btn-sepolia-pvp-create">
                Create 1v1 PvP
                <small>Host Sepolia match</small>
              </button>
              <div style="display:flex; gap:6px; flex:1.35;">
                <input class="sanctum-input" id="input-pvp-id" placeholder="Match ID #" inputmode="numeric" value="${defaults.duelMatchId}" />
                <button class="ritual-btn ${defaults.duelMatchId ? "primary" : ""}" id="btn-sepolia-pvp-join" style="padding:10px 14px;">${defaults.duelMatchId ? "Accept Duel" : "Join"}</button>
              </div>
            </div>

            <details class="config-details" ${defaults.contractAddress ? "" : "open"}>
              <summary>Sepolia Contract & RPC Config</summary>
              <div class="config-fields">
                <div>
                  <label class="config-field-label" for="input-contract-addr">OraclesChalice Sepolia Address</label>
                  <input class="sanctum-input" id="input-contract-addr" value="${defaults.contractAddress}" placeholder="0x..." />
                </div>
                <div>
                  <label class="config-field-label" for="input-rpc-url">Sepolia RPC URL (Infura / Alchemy / PublicNode)</label>
                  <input class="sanctum-input" id="input-rpc-url" value="${defaults.rpcUrl}" placeholder="https://sepolia.infura.io/v3/..." />
                </div>
              </div>
            </details>

            <button class="icon-btn" id="btn-enter-preview" style="justify-content:center; padding:10px;">
              Launch Offline 3D Preview (No Wallet)
            </button>

            <button class="icon-btn" id="btn-reset-wallet" style="justify-content:center; padding:8px; font-size:0.68rem; opacity:0.82;">
              Disconnect Wallet &amp; Fresh Slate
            </button>
          </div>
          <div class="title-error" id="title-error"></div>
          <p class="card-disclaimer">This project is not audited, endorsed or operated by Zama. Use at your own risk.</p>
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
    this.oddsBarEl = this.q("#suspense-odds-bar");
    this.oddsPctEl = this.q("#odds-pct");
    this.oddsCountsEl = this.q("#odds-counts");
    this.oddsFillEl = this.q("#odds-fill");
    this.oddsSlotsEl = this.q("#odds-slots");
    this.turnBannerEl = this.q("#turn-banner");
    this.liveProofEl = this.q("#live-proof-ribbon");
    this.liveProofAclEl = this.q("#live-proof-acl");
    this.liveProofHandleEl = this.q("#live-proof-handle");
    this.liveProofLinksEl = this.q("#live-proof-links");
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
    this.q("#btn-reset-wallet").addEventListener("click", () => {
      this.setTitleError("");
      this.callbacks.onResetWalletSession();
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
    this.relayerToggleBtn.textContent = enabled ? "Zero-Popup: ON" : "Zero-Popup: OFF";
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
    this.roundPillEl.classList.toggle("hidden", inTitle);
    this.modePillEl.classList.toggle("hidden", inTitle);
    this.whisperEl.classList.toggle("hidden", inTitle);
    this.playerPanelEl.classList.toggle("hidden", inTitle);
    this.oraclePanelEl.classList.toggle("hidden", inTitle);
    this.oddsBarEl.classList.toggle("hidden", inTitle);
    this.liveProofEl.classList.toggle("hidden", inTitle);

    // High-Suspense Chamber Odds Meter & Active Turn Banner
    const venomPct = sealedLeft > 0 ? Math.round((state.remainingVenom / sealedLeft) * 100) : 0;
    const riskTier = venomPct >= 66 ? "lethal" : venomPct >= 50 ? "high" : "calm";
    const riskWord =
      venomPct >= 100
        ? "100% GUARANTEED VENOM!"
        : venomPct === 0 && sealedLeft > 0
          ? "0% VENOM • 100% SAFE NECTAR"
          : venomPct >= 66
            ? `${venomPct}% LETHAL VENOM RISK`
            : `${venomPct}% VENOM RISK`;
    this.oddsPctEl.textContent = riskWord;
    this.oddsPctEl.className = `odds-risk-pct ${riskTier}`;
    this.oddsCountsEl.innerHTML = `<strong class="v-cnt">${state.remainingVenom} VENOM</strong> • <strong class="n-cnt">${nectarLeft} NECTAR</strong> <span class="sealed-cnt">(${sealedLeft} LEFT)</span>`;
    this.oddsFillEl.style.width = `${venomPct}%`;
    this.oddsFillEl.className = `odds-meter-fill ${riskTier}`;

    const isPlayerActive = state.phase === "PLAYER_TURN";
    const isOracleActive = state.phase === "ORACLE_TURN";
    this.playerPanelEl.classList.toggle("active-turn", isPlayerActive);
    this.oraclePanelEl.classList.toggle("active-turn", isOracleActive);

    if (state.waitingForOpponent) {
      this.turnBannerEl.textContent = "WAITING FOR RIVAL";
      this.turnBannerEl.className = "turn-badge waiting-turn";
    } else if (isPlayerActive) {
      this.turnBannerEl.textContent = "⚡ YOUR TURN";
      this.turnBannerEl.className = "turn-badge player-turn";
    } else if (isOracleActive) {
      this.turnBannerEl.textContent = `👁 ${state.rivalLabel.toUpperCase()} TURN`;
      this.turnBannerEl.className = "turn-badge oracle-turn";
    } else if (state.phase === "DECRYPTING") {
      this.turnBannerEl.textContent = "🔐 KMS DECRYPTING";
      this.turnBannerEl.className = "turn-badge decrypt-turn";
    } else if (state.phase === "REVEALING") {
      this.turnBannerEl.textContent = "⚡ FATE UNSEALED";
      this.turnBannerEl.className = "turn-badge decrypt-turn";
    } else {
      this.turnBannerEl.textContent = `ROUND ${state.reloadCount || 1}`;
      this.turnBannerEl.className = "turn-badge waiting-turn";
    }

    this.oddsSlotsEl.innerHTML = [0, 1, 2, 3, 4, 5]
      .map((i) => {
        const st = state.slotStates[i] ?? "SEALED";
        const isCurr = i === state.cursor && sealedLeft > 0 && state.phase !== "FINISHED";
        if (st === "REVEALED_VENOM" || st === "SHATTERED_VENOM") {
          return `<span class="chamber-pip used-venom" title="Cup #${i + 1}: Venom">#${i + 1} ☠</span>`;
        }
        if (st === "REVEALED_NECTAR" || st === "SHATTERED_NECTAR") {
          return `<span class="chamber-pip used-nectar" title="Cup #${i + 1}: Nectar">#${i + 1} ✦</span>`;
        }
        return `<span class="chamber-pip ${isCurr ? "active-cup" : "sealed-cup"}" title="Cup #${i + 1}: Encrypted ebool">#${i + 1} ${isCurr ? "◉" : "🔒"}</span>`;
      })
      .join("");

    // Always-Visible Live FHEVM Proof Ribbon (bottom-left)
    const activeH = state.activeHandle || "0x0000000000000000";
    const shortActiveH =
      activeH.length > 20 ? `${activeH.slice(0, 12)}...${activeH.slice(-8)}` : activeH;
    this.liveProofHandleEl.textContent = `Cup #${Math.min(6, state.cursor + 1)} ebool: ${shortActiveH}`;
    this.liveProofAclEl.textContent = state.aclStatus;
    this.liveProofAclEl.className = "acl-badge";
    if (state.aclStatus.includes("PRIVATE")) this.liveProofAclEl.classList.add("private");
    else if (state.aclStatus.includes("VERIFIED") && !state.pendingManualResolve) {
      this.liveProofAclEl.classList.add(state.whisperTone === "venom" ? "venom" : "nectar");
    }

    const contractAddr = state.contractAddress || "0x37925EEf8f81cd8D1DD2FBd4Bf00947b72e2B9A5";
    const txPart = state.lastTxHash
      ? ` • <a class="telemetry-link" target="_blank" rel="noopener" href="https://sepolia.etherscan.io/tx/${state.lastTxHash}">Tx ${state.lastTxHash.slice(0, 8)}... ↗</a>`
      : state.networkMode === "LOCAL"
        ? " • Mock FHE Preview"
        : "";
    this.liveProofLinksEl.innerHTML = `<a class="telemetry-link" target="_blank" rel="noopener" href="https://sepolia.etherscan.io/address/${contractAddr}#code">Contract ${contractAddr.slice(0, 6)}...${contractAddr.slice(-4)} ↗</a> • <a class="telemetry-link" target="_blank" rel="noopener" href="https://sepolia.etherscan.io/address/${contractAddr}#readContract">Verify Storage ↗</a>${txPart}`;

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
