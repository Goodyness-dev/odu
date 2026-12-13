const MUTE_KEY = "odus_chalice_muted_v1";

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private droneStarted = false;
  private muted: boolean;
  private heartbeatTimer: number | null = null;

  constructor() {
    this.muted = localStorage.getItem(MUTE_KEY) === "1";
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.75;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    if (!this.droneStarted) {
      this.startAmbience();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.75, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  private startAmbience(): void {
    if (!this.ctx || !this.masterGain) return;
    this.droneStarted = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;
    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.04;
    filter.connect(droneGain);
    droneGain.connect(this.masterGain);

    for (const freq of [55, 82.41]) {
      const osc = this.ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }

    // Looping storm rain bed (filtered white noise)
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    const rainBuf = this.ctx.createBuffer(1, len, sampleRate);
    const ch = rainBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * 0.5;
    }
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = rainBuf;
    rainSrc.loop = true;

    const rainBand = this.ctx.createBiquadFilter();
    rainBand.type = "bandpass";
    rainBand.frequency.value = 1150;
    rainBand.Q.value = 0.7;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.055;
    rainSrc.connect(rainBand);
    rainBand.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();
  }

  /** Section 18: Layered thunder crack + low rumble delayed 120 to 400 ms after lightning strike. */
  public playThunder(delayMs = 160): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    window.setTimeout(() => {
      if (!this.ctx || !this.masterGain || this.muted) return;
      const now = this.ctx.currentTime;
      const sampleRate = this.ctx.sampleRate;
      const dur = 1.6;
      const buf = this.ctx.createBuffer(1, Math.floor(sampleRate * dur), sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t = i / d.length;
        const env = Math.pow(1 - t, 1.8) * (0.65 + 0.35 * Math.sin(t * 24));
        d[i] = (Math.random() * 2 - 1) * env;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const low = this.ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.setValueAtTime(900, now);
      low.frequency.exponentialRampToValueAtTime(95, now + 1.3);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(low);
      low.connect(g);
      g.connect(this.masterGain);
      src.start(now);
    }, delayMs);
  }

  /** Section 18: Ducks rain volume for ~800ms during Nectar warm relief. */
  public duckRainForNectar(): void {
    if (!this.ctx || !this.rainGain) return;
    const now = this.ctx.currentTime;
    this.rainGain.gain.cancelScheduledValues(now);
    this.rainGain.gain.setTargetAtTime(0.012, now, 0.08);
    this.rainGain.gain.setTargetAtTime(0.055, now + 0.85, 0.25);
  }

  public playHoverChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const [freq, amp] of [
      [660, 0.04],
      [1320, 0.018],
    ]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.34);
    }
  }

  public playCarouselSpin(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.55);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  public startDecryptHeartbeat(): void {
    this.stopDecryptHeartbeat();
    let intervalMs = 780;
    const pulse = () => {
      this.playHeartbeatThump();
      intervalMs = Math.max(420, intervalMs * 0.9);
      this.heartbeatTimer = window.setTimeout(pulse, intervalMs);
    };
    pulse();
  }

  public stopDecryptHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private playHeartbeatThump(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const offset of [0, 0.13]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(62, now + offset);
      osc.frequency.exponentialRampToValueAtTime(32, now + offset + 0.11);
      gain.gain.setValueAtTime(offset === 0 ? 0.16 : 0.11, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.16);
    }
  }

  public playShatter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Noise burst
    const bufLen = Math.floor(this.ctx.sampleRate * 0.18);
    const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.25));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1800;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);

    for (const [idx, freq] of [1850, 2740, 3520].entries()) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.02);
      g.gain.setValueAtTime(0.05, now + idx * 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22 + idx * 0.03);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.02);
      osc.stop(now + 0.28);
    }
  }

  public playVenomStrike(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const outGain = this.ctx.createGain();

    carrier.type = "sawtooth";
    carrier.frequency.setValueAtTime(110, now);
    carrier.frequency.exponentialRampToValueAtTime(52, now + 0.65);

    mod.type = "sine";
    mod.frequency.setValueAtTime(155, now);
    modGain.gain.setValueAtTime(90, now);

    outGain.gain.setValueAtTime(0.2, now);
    outGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(outGain);
    outGain.connect(this.masterGain);

    mod.start(now);
    carrier.start(now);
    mod.stop(now + 0.75);
    carrier.stop(now + 0.75);
  }

  public playNectarBlessing(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 369.99, 440.0, 659.25];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const start = now + i * 0.06;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.75);
    });
  }

  public playPeekScan(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.45);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  public playBloodOath(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.9);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.98);
  }

  public playAntidote(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const [idx, freq] of [523.25, 659.25, 783.99].entries()) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + idx * 0.05;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.48);
    }
  }
}
