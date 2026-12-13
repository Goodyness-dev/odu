export type QualityTier = "high" | "medium" | "low";
export type QualitySetting = QualityTier | "auto";

export interface QualityProfile {
  tier: QualityTier;
  pixelRatioCap: number;
  shadowMapSize: number;
  shadowsEnabled: boolean;
  rainCount: number;
  splashCount: number;
  bloomEnabled: boolean;
  bloomScale: number;
  chromaticEnabled: boolean;
  chaliceSegments: number;
  maxLampLights: number;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  high: {
    tier: "high",
    pixelRatioCap: 2,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    rainCount: 6000,
    splashCount: 40,
    bloomEnabled: true,
    bloomScale: 1.0,
    chromaticEnabled: true,
    chaliceSegments: 96,
    maxLampLights: 6,
  },
  medium: {
    tier: "medium",
    pixelRatioCap: 1.5,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    rainCount: 3000,
    splashCount: 24,
    bloomEnabled: true,
    bloomScale: 0.5,
    chromaticEnabled: true,
    chaliceSegments: 64,
    maxLampLights: 6,
  },
  low: {
    tier: "low",
    pixelRatioCap: 1,
    shadowMapSize: 0,
    shadowsEnabled: false,
    rainCount: 1200,
    splashCount: 12,
    bloomEnabled: false,
    bloomScale: 0.5,
    chromaticEnabled: false,
    chaliceSegments: 48,
    maxLampLights: 3,
  },
};

export function detectInitialTier(): QualityTier {
  const cores = navigator.hardwareConcurrency || 4;
  const isTouch = window.matchMedia("(pointer: coarse)").matches;
  const dpr = window.devicePixelRatio || 1;
  if (isTouch && cores <= 4) return "low";
  if (isTouch || cores <= 4 || dpr > 2.5) return "medium";
  return "high";
}

export class QualityMonitor {
  private setting: QualitySetting = "auto";
  private activeTier: QualityTier;
  private slowAccumSec = 0;
  private warmupFrames = 0;
  private onTierDrop?: (tier: QualityTier) => void;

  constructor(onTierDrop?: (tier: QualityTier) => void) {
    this.activeTier = detectInitialTier();
    this.onTierDrop = onTierDrop;
  }

  public getSetting(): QualitySetting {
    return this.setting;
  }

  public getActiveTier(): QualityTier {
    return this.activeTier;
  }

  public getProfile(): QualityProfile {
    return QUALITY_PROFILES[this.activeTier];
  }

  public setSetting(setting: QualitySetting): QualityProfile {
    this.setting = setting;
    this.slowAccumSec = 0;
    this.activeTier = setting === "auto" ? detectInitialTier() : setting;
    return this.getProfile();
  }

  /** Automatically drops one tier if frame time stays above 24ms for 2 seconds in Auto mode. */
  public sampleFrame(realDtSec: number): void {
    if (this.setting !== "auto" || this.activeTier === "low") return;
    if (this.warmupFrames < 60) {
      this.warmupFrames++;
      return;
    }
    if (realDtSec > 0.024) {
      this.slowAccumSec += realDtSec;
      if (this.slowAccumSec >= 2.0) {
        this.slowAccumSec = 0;
        this.activeTier = this.activeTier === "high" ? "medium" : "low";
        this.onTierDrop?.(this.activeTier);
      }
    } else {
      this.slowAccumSec = Math.max(0, this.slowAccumSec - realDtSec * 0.5);
    }
  }
}
