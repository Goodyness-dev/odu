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
  lambda: number;
}

const PRESETS: Record<CameraPreset, PresetCoords> = {
  TITLE_SANCTUARY: {
    pos: new THREE.Vector3(0.58, 1.18, 2.65),
    look: new THREE.Vector3(0.0, 0.56, -0.45),
    lambda: 2.2,
  },
  TABLE_OVERVIEW: {
    pos: new THREE.Vector3(0.0, 1.24, 2.38),
    look: new THREE.Vector3(0.0, 0.46, -0.25),
    lambda: 4.5,
  },
  CHALICE_FOCUS: {
    pos: new THREE.Vector3(0.0, 0.82, 1.65),
    look: new THREE.Vector3(0.0, 0.46, 0.72),
    lambda: 5.5,
  },
  SUSPENSE_DECRYPT_ORBIT: {
    pos: new THREE.Vector3(0.0, 0.68, 1.48),
    look: new THREE.Vector3(0.0, 0.48, 0.72),
    lambda: 3.8,
  },
  DRINK_SELF_POV: {
    pos: new THREE.Vector3(0.0, 0.62, 1.26),
    look: new THREE.Vector3(0.0, 0.46, 0.72),
    lambda: 6.5,
  },
  FORCE_ORACLE_POV: {
    pos: new THREE.Vector3(0.0, 0.86, 1.28),
    look: new THREE.Vector3(0.0, 1.02, -1.62),
    lambda: 4.8,
  },
  PEEK_XRAY_CLOSEUP: {
    pos: new THREE.Vector3(-0.24, 0.72, 1.44),
    look: new THREE.Vector3(0.0, 0.48, 0.72),
    lambda: 6.0,
  },
  VICTORY_ASCENT: {
    pos: new THREE.Vector3(0.0, 1.68, 2.35),
    look: new THREE.Vector3(0.0, 0.55, -0.65),
    lambda: 2.4,
  },
  DEFEAT_EXTINGUISH: {
    pos: new THREE.Vector3(0.0, 0.62, 1.95),
    look: new THREE.Vector3(0.0, 1.02, -1.62),
    lambda: 2.4,
  },
};

export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;

  private preset: CameraPreset = "TITLE_SANCTUARY";
  private currentPos = PRESETS.TITLE_SANCTUARY.pos.clone();
  private currentLook = PRESETS.TITLE_SANCTUARY.look.clone();
  private trauma = 0;
  private aspect = 16 / 9;
  private reducedMotion = false;

  constructor(aspect: number) {
    this.aspect = aspect;
    this.camera = new THREE.PerspectiveCamera(this.computeFov(aspect), aspect, 0.08, 30);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public setAspect(aspect: number): void {
    this.aspect = aspect;
    this.camera.fov = this.computeFov(aspect);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private computeFov(aspect: number): number {
    if (aspect >= 1.35) return 42;
    return Math.min(52, 42 + (1.35 - aspect) * 16);
  }

  public setPreset(preset: CameraPreset): void {
    this.preset = preset;
  }

  public triggerShake(amount = 0.035): void {
    if (this.reducedMotion) return;
    this.trauma = Math.min(0.06, Math.max(this.trauma, amount));
  }

  public update(dt: number, time: number): void {
    const cfg = PRESETS[this.preset];
    const targetPos = cfg.pos.clone();
    const targetLook = cfg.look.clone();

    if (!this.reducedMotion) {
      if (this.preset === "TITLE_SANCTUARY") {
        targetPos.x += Math.sin(time * 0.35) * 0.08;
        targetPos.y += Math.cos(time * 0.28) * 0.03;
      } else if (this.preset === "SUSPENSE_DECRYPT_ORBIT") {
        targetPos.x = Math.sin(time * 0.9) * 0.18;
      }
    }

    if (this.aspect < 1.35 && this.preset === "TABLE_OVERVIEW") {
      targetPos.z += Math.min(0.38, (1.35 - this.aspect) * 0.5);
    }

    const damp = 1 - Math.exp(-cfg.lambda * dt);
    this.currentPos.lerp(targetPos, damp);
    this.currentLook.lerp(targetLook, damp);

    this.camera.position.copy(this.currentPos);
    if (this.trauma > 0.0005) {
      this.camera.position.x += Math.sin(time * 57) * this.trauma;
      this.camera.position.y += Math.cos(time * 63) * this.trauma * 0.8;
      this.trauma = Math.max(0, this.trauma - dt * 0.085);
    }

    this.camera.lookAt(this.currentLook);
  }
}
