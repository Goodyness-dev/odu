import * as THREE from "three";

export type CameraPreset =
  | "TITLE_SANCTUARY"
  | "TABLE_OVERVIEW"
  | "CHALICE_FOCUS"
  | "SUSPENSE_DECRYPT_ORBIT"
  | "DRINK_SELF_POV"
  | "FORCE_ORACLE_POV"
  | "PEEK_XRAY_CLOSEUP"
  | "VICTORY_ASCENT"
  | "DEFEAT_EXTINGUISH";

interface PresetCoords {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  lambda: number;
}

// Asymmetric Title camera frames the Oracle & altar cleanly on the open RIGHT 65% of the screen!
// Gameplay overview matches concept_master.jpg's elevated 35mm vantage looking across all 6 chalices.
const PRESETS: Record<CameraPreset, PresetCoords> = {
  TITLE_SANCTUARY: {
    pos: new THREE.Vector3(-1.35, 2.55, 6.25),
    look: new THREE.Vector3(-1.1, 0.86, -0.25),
    fov: 38,
    lambda: 2.2,
  },
  TABLE_OVERVIEW: {
    pos: new THREE.Vector3(0.0, 2.68, 6.35),
    look: new THREE.Vector3(0.0, 0.78, -0.15),
    fov: 38,
    lambda: 4.5,
  },
  CHALICE_FOCUS: {
    pos: new THREE.Vector3(0.0, 1.75, 4.15),
    look: new THREE.Vector3(0.0, 0.85, 1.45),
    fov: 33,
    lambda: 5.5,
  },
  SUSPENSE_DECRYPT_ORBIT: {
    pos: new THREE.Vector3(0.0, 1.68, 3.95),
    look: new THREE.Vector3(0.0, 0.88, 1.35),
    fov: 31,
    lambda: 3.8,
  },
  DRINK_SELF_POV: {
    pos: new THREE.Vector3(0.0, 1.62, 3.75),
    look: new THREE.Vector3(0.0, 0.86, 1.45),
    fov: 31,
    lambda: 6.0,
  },
  FORCE_ORACLE_POV: {
    pos: new THREE.Vector3(0.35, 1.95, 4.25),
    look: new THREE.Vector3(0.0, 1.75, -1.05),
    fov: 34,
    lambda: 4.8,
  },
  PEEK_XRAY_CLOSEUP: {
    pos: new THREE.Vector3(-0.42, 1.72, 4.05),
    look: new THREE.Vector3(0.0, 0.92, 1.45),
    fov: 32,
    lambda: 5.8,
  },
  VICTORY_ASCENT: {
    pos: new THREE.Vector3(0.0, 3.15, 5.9),
    look: new THREE.Vector3(0.0, 1.55, -1.05),
    fov: 38,
    lambda: 2.2,
  },
  DEFEAT_EXTINGUISH: {
    pos: new THREE.Vector3(-1.1, 1.55, 4.6),
    look: new THREE.Vector3(-2.4, 0.35, 1.6),
    fov: 33,
    lambda: 2.4,
  },
};

export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;

  private preset: CameraPreset = "TITLE_SANCTUARY";
  private readonly currentPos = PRESETS.TITLE_SANCTUARY.pos.clone();
  private readonly currentLook = PRESETS.TITLE_SANCTUARY.look.clone();
  private readonly targetPosScratch = new THREE.Vector3();
  private readonly targetLookScratch = new THREE.Vector3();
  private currentFov = 38;
  private shakeAmp = 0;
  private aspect = 16 / 9;
  private reducedMotion = false;

  constructor(aspect: number) {
    this.aspect = aspect;
    this.camera = new THREE.PerspectiveCamera(this.computeFov(38), aspect, 0.1, 200);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public setAspect(aspect: number): void {
    this.aspect = aspect;
    this.camera.fov = this.computeFov(this.currentFov);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private computeFov(baseFov: number): number {
    if (this.aspect >= 1.35) return baseFov;
    return Math.min(54, baseFov + (1.35 - this.aspect) * 18);
  }

  public setPreset(preset: CameraPreset): void {
    this.preset = preset;
  }

  /** Section 10: 0.06m for dmg 1, 0.11m for dmg 2, exponential decay over ~450ms. */
  public triggerShake(amount = 0.06): void {
    if (this.reducedMotion) return;
    this.shakeAmp = Math.min(0.14, Math.max(this.shakeAmp, amount));
  }

  public update(realDt: number, scaledTime: number): void {
    const cfg = PRESETS[this.preset];
    this.targetPosScratch.copy(cfg.pos);
    this.targetLookScratch.copy(cfg.look);

    if (!this.reducedMotion) {
      // Section 13.2: Idle tiny sway (0.03m on x & y) + gentle orbit during decrypt
      this.targetPosScratch.x += Math.sin(scaledTime * 0.55) * 0.03;
      this.targetPosScratch.y += Math.cos(scaledTime * 0.42) * 0.03;
      if (this.preset === "TITLE_SANCTUARY") {
        this.targetPosScratch.x += Math.sin(scaledTime * 0.3) * 0.28;
      } else if (this.preset === "SUSPENSE_DECRYPT_ORBIT") {
        this.targetPosScratch.x += Math.sin(scaledTime * 0.85) * 0.55;
      }
    }

    if (this.aspect < 1.35 && this.preset === "TABLE_OVERVIEW") {
      this.targetPosScratch.z += Math.min(1.2, (1.35 - this.aspect) * 1.4);
    }

    const damp = 1 - Math.exp(-cfg.lambda * realDt);
    this.currentPos.lerp(this.targetPosScratch, damp);
    this.currentLook.lerp(this.targetLookScratch, damp);

    const nextFov = this.currentFov + (cfg.fov - this.currentFov) * damp;
    if (Math.abs(nextFov - this.currentFov) > 0.01) {
      this.currentFov = nextFov;
      this.camera.fov = this.computeFov(this.currentFov);
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.currentPos);
    if (this.shakeAmp > 0.0005) {
      this.camera.position.x += Math.sin(scaledTime * 68) * this.shakeAmp;
      this.camera.position.y += Math.cos(scaledTime * 74) * this.shakeAmp * 0.85;
      this.shakeAmp *= Math.exp(-realDt / 0.16);
    }

    this.camera.lookAt(this.currentLook);

    if (!this.reducedMotion) {
      // Subtle 0.4-degree slow storm roll
      this.camera.rotation.z += Math.sin(scaledTime * 0.35) * ((0.4 * Math.PI) / 180);
    }
  }
}
