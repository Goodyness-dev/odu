import * as THREE from "three";

export function makeBolt(
  from: THREE.Vector3,
  to: THREE.Vector3,
  detail = 6,
  jitter = 1.1,
): THREE.Vector3[] {
  let pts = [from.clone(), to.clone()];
  let amp = jitter;
  for (let i = 0; i < detail; i++) {
    const next: THREE.Vector3[] = [];
    for (let j = 0; j < pts.length; j++) {
      next.push(pts[j]);
      if (j < pts.length - 1) {
        const m = pts[j].clone().add(pts[j + 1]).multiplyScalar(0.5);
        m.x += (Math.random() - 0.5) * amp;
        m.z += (Math.random() - 0.5) * amp;
        next.push(m);
      }
    }
    pts = next;
    amp *= 0.55;
  }
  return pts;
}

export interface LightningCallbacks {
  onScreenFlash: (opacity: number) => void;
  onBloomBoost: (strength: number) => void;
  onChromaticPulse: (strength: number) => void;
  onShake: (amplitude: number) => void;
}

/**
 * Sàngó's Thunder & Lightning system.
 * Always runs on real time (ignores slow-motion time scale) for visceral impact.
 */
export class StormLightningSystem {
  public readonly group = new THREE.Group();
  public readonly light: THREE.PointLight;

  private readonly boltGroup = new THREE.Group();
  private readonly callbacks: LightningCallbacks;

  private strikeActive = false;
  private strikeAgeMs = 0;
  private strikeFrom = new THREE.Vector3(0, 14, 0);
  private strikeTo = new THREE.Vector3(0, 0.7, 0);
  private strikeWarm = false;
  private lastJitterBucket = -1;

  private ambientTimer = 6 + Math.random() * 6;
  private ambientFlash = 0;
  public flashIntensity = 0;

  constructor(callbacks: LightningCallbacks) {
    this.callbacks = callbacks;
    this.group.name = "StormLightningSystem";
    this.group.add(this.boltGroup);

    this.light = new THREE.PointLight(0xeaf4ff, 0, 45, 1.5);
    this.light.position.set(0, 8, -4);
    this.group.add(this.light);
  }

  /** Fires a jagged main bolt + 3 branches from storm clouds directly to targetPos. */
  public triggerStrike(targetPos: THREE.Vector3, damage = 1, bloodOathWarm = false): void {
    this.strikeActive = true;
    this.strikeAgeMs = 0;
    this.lastJitterBucket = -1;
    this.strikeTo.copy(targetPos);
    this.strikeFrom.set(
      targetPos.x + (Math.random() - 0.5) * 3.0,
      14.5,
      targetPos.z - 2.0 + (Math.random() - 0.5) * 2.0,
    );
    this.strikeWarm = bloodOathWarm;

    this.light.position.set(targetPos.x, targetPos.y + 2.2, targetPos.z);
    this.light.color.setHex(bloodOathWarm ? 0xffe4d6 : 0xeaf4ff);
    this.light.intensity = 400;

    this.rebuildBoltMeshes(1.0);
    this.callbacks.onScreenFlash(0.85);
    this.callbacks.onBloomBoost(1.4);
    this.callbacks.onChromaticPulse(damage >= 2 ? 0.016 : 0.012);
    this.callbacks.onShake(damage >= 2 ? 0.11 : 0.06);
  }

  private clearBolts(): void {
    while (this.boltGroup.children.length > 0) {
      const m = this.boltGroup.children[0] as THREE.Mesh;
      this.boltGroup.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }

  private rebuildBoltMeshes(opacity: number): void {
    this.clearBolts();
    const mainPts = makeBolt(this.strikeFrom, this.strikeTo, 6, 1.15);
    this.addTube(mainPts, 0.055, opacity);

    // 3 jagged side branches spawning off mid-points of the main bolt
    for (let b = 0; b < 3; b++) {
      const idx = Math.floor(mainPts.length * (0.22 + b * 0.22));
      const start = mainPts[Math.min(mainPts.length - 1, idx)];
      const end = start
        .clone()
        .add(new THREE.Vector3((Math.random() - 0.5) * 3.8, -2.4 - Math.random() * 2.5, (Math.random() - 0.5) * 2.5));
      const branchPts = makeBolt(start, end, 4, 0.55);
      this.addTube(branchPts, 0.026, opacity * 0.75);
    }
  }

  private addTube(pts: THREE.Vector3[], radius: number, opacity: number): void {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, Math.max(12, pts.length * 2), radius, 5, false);
    const mat = new THREE.MeshBasicMaterial({
      color: this.strikeWarm ? 0xfff0e6 : 0xeaf4ff,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.boltGroup.add(new THREE.Mesh(geo, mat));
  }

  public update(realDt: number): void {
    // 1. Active strike timeline (real-time ms)
    if (this.strikeActive) {
      this.strikeAgeMs += realDt * 1000;

      if (this.strikeAgeMs <= 34) {
        // 0 to 33 ms: 2-frame blinding white flash
        this.callbacks.onScreenFlash(0.85);
        this.flashIntensity = 1.0;
      } else if (this.strikeAgeMs <= 165) {
        // 33 to 160 ms: bolt flickers 3x with fresh midpoint jitter, flash fades
        const k = (this.strikeAgeMs - 34) / 131;
        this.callbacks.onScreenFlash(0.32 * (1 - k));
        this.light.intensity = 400 * (1 - k * 0.65);
        this.flashIntensity = 1.0 - k * 0.4;
        const bucket = Math.floor((this.strikeAgeMs - 34) / 42);
        if (bucket !== this.lastJitterBucket) {
          this.lastJitterBucket = bucket;
          this.rebuildBoltMeshes(0.95 - k * 0.25);
        }
      } else if (this.strikeAgeMs <= 600) {
        // 160 to 600 ms: afterglow decay
        const k = (this.strikeAgeMs - 165) / 435;
        this.callbacks.onScreenFlash(0);
        this.light.intensity = 140 * Math.pow(1 - k, 2.2);
        this.flashIntensity = (1 - k) * 0.5;
        this.callbacks.onBloomBoost(0.28 + 0.85 * (1 - k));
        for (const child of this.boltGroup.children) {
          ((child as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.7 * (1 - k));
        }
      } else {
        this.strikeActive = false;
        this.clearBolts();
        this.light.intensity = 0;
        this.flashIntensity = 0;
        this.callbacks.onScreenFlash(0);
        this.callbacks.onBloomBoost(0.28);
      }
      return;
    }

    // 2. Ambient background storm sheet lightning every 6 to 14 seconds
    this.ambientTimer -= realDt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 6 + Math.random() * 8;
      this.ambientFlash = 1.0;
      this.light.position.set((Math.random() - 0.5) * 14, 11, -12);
      this.light.color.setHex(0x9bc4ff);
    }

    if (this.ambientFlash > 0.001) {
      this.ambientFlash = Math.max(0, this.ambientFlash - realDt * 3.8);
      const flicker = 0.65 + 0.35 * Math.sin(this.ambientFlash * 28);
      this.light.intensity = 65 * this.ambientFlash * flicker;
      this.flashIntensity = this.ambientFlash * 0.45;
    } else {
      this.light.intensity = 0;
      this.flashIntensity = 0;
    }
  }

  public dispose(): void {
    this.clearBolts();
  }
}
