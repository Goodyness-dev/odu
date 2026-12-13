import * as THREE from "three";
import type { SanctumTextureLibrary } from "./ProceduralTextures";
import { createFlameMaterial } from "./Shaders";
import type { ParticleSystem } from "./ParticleSystem";

export type OracleMood = "IDLE" | "THINKING" | "VENOM_HIT" | "PLAYER_HIT" | "DEFEATED";

interface LampUnit {
  group: THREE.Group;
  flameMesh: THREE.Mesh;
  flameMat: THREE.ShaderMaterial;
  emberMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight | null;
  worldTip: THREE.Vector3;
  seed: number;
  lit: boolean;
  intensity: number;
}

function buildMonumentalIfeMaskGeometry(): THREE.PlaneGeometry {
  // 2.4m tall monumental sculpted Ife bronze mask relief
  const geo = new THREE.PlaneGeometry(1.85, 2.35, 40, 40);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / 0.925;
    const ny = y / 1.175;
    const r2 = nx * nx + ny * ny;
    const dome = Math.max(0, 1 - r2 * 0.6);
    const zCurve = Math.cos(nx * 1.1) * Math.cos(ny * 0.9) * 0.52 * dome;
    const noseRidge = Math.exp(-nx * nx * 24) * Math.exp(-(ny + 0.04) * (ny + 0.04) * 8) * 0.14;
    pos.setZ(i, zCurve + noseRidge);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Monumental 2.4m floating Ife bronze mask at (0, 2.6, -3.2) backed by a
 * rotating 1.9m hammered-gold halo and ember underlight, plus 6 terracotta
 * oil-lamp braziers on bronze tripods (3 player front-left, 3 Oracle back-right).
 */
export class OracleAndCandlesRig {
  public readonly group = new THREE.Group();

  private readonly oracleGroup = new THREE.Group();
  private readonly maskGroup = new THREE.Group();
  private readonly haloMesh: THREE.Mesh;
  private readonly outerRingMesh: THREE.Mesh;
  private readonly eyeMat: THREE.MeshBasicMaterial;
  private readonly emberLight: THREE.PointLight;

  private readonly playerLamps: LampUnit[] = [];
  private readonly oracleLamps: LampUnit[] = [];
  private readonly allFlameOrigins: THREE.Vector3[] = [];

  private mood: OracleMood = "IDLE";
  private moodTimer = 0;
  private handReach = 0;
  private handReachTarget = 0;
  private recoil = 0;
  private particles: ParticleSystem;

  private playerHp = 3;
  private oracleHp = 3;

  constructor(textures: SanctumTextureLibrary, particles: ParticleSystem, maxLampLights = 6) {
    this.particles = particles;
    this.group.name = "StormOracleAndLamps";

    // 1. Monumental Floating Ife Bronze Mask at (0, 2.6, -3.2)
    this.oracleGroup.position.set(0, 2.6, -3.2);
    this.group.add(this.oracleGroup);

    // True 3D Sculpted Forged-Gold Concentric Benin Halo (catches real specular moonlight & ember reflections!)
    const goldTrimMat = new THREE.MeshPhysicalMaterial({
      map: textures.goldAlbedo,
      normalMap: textures.goldNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      color: 0xd9a441,
      metalness: 1.0,
      roughness: 0.22,
      clearcoat: 0.45,
      envMapIntensity: 1.9,
    });
    const bronzeHaloMat = new THREE.MeshPhysicalMaterial({
      map: textures.bronzeAlbedo,
      normalMap: textures.bronzeNormal,
      color: 0x9b6834,
      metalness: 0.96,
      roughness: 0.32,
      clearcoat: 0.3,
      envMapIntensity: 1.6,
    });

    // Inner 3D gold filigree halo assembly (stored in haloMesh slot for rotation)
    const innerHaloGroup = new THREE.Group();
    const innerTorus = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.032, 14, 72), goldTrimMat);
    innerHaloGroup.add(innerTorus);
    const spokeGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.36, 8);
    const studGeo = new THREE.OctahedronGeometry(0.055, 0);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, bronzeHaloMat);
      spoke.position.set(Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0);
      spoke.rotation.z = a - Math.PI / 2;
      innerHaloGroup.add(spoke);

      if (i % 2 === 0) {
        const stud = new THREE.Mesh(studGeo, goldTrimMat);
        stud.position.set(Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0.02);
        stud.rotation.z = a;
        innerHaloGroup.add(stud);
      }
    }
    innerHaloGroup.position.z = -0.36;
    this.haloMesh = innerHaloGroup as unknown as THREE.Mesh;
    this.oracleGroup.add(innerHaloGroup);

    this.outerRingMesh = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.052, 16, 84), goldTrimMat);
    this.outerRingMesh.position.z = -0.34;
    this.oracleGroup.add(this.outerRingMesh);

    // Sculpted Mask Core
    this.oracleGroup.add(this.maskGroup);

    const backingSkull = new THREE.Mesh(
      new THREE.SphereGeometry(0.84, 28, 22),
      new THREE.MeshPhysicalMaterial({
        color: 0x0b0e14,
        roughness: 0.35,
        metalness: 0.3,
        clearcoat: 0.5,
      }),
    );
    backingSkull.scale.set(0.82, 1.12, 0.55);
    backingSkull.position.set(0, 0.02, -0.14);
    this.maskGroup.add(backingSkull);

    const maskMat = new THREE.MeshPhysicalMaterial({
      map: textures.maskAlbedo,
      normalMap: textures.maskNormal,
      normalScale: new THREE.Vector2(1.4, 1.4),
      color: 0xb07c44,
      metalness: 0.85,
      roughness: 0.36,
      clearcoat: 0.25,
      alphaMap: textures.contactShadow,
      transparent: true,
      alphaTest: 0.06,
      envMapIntensity: 1.35,
    });
    const maskMesh = new THREE.Mesh(buildMonumentalIfeMaskGeometry(), maskMat);
    maskMesh.position.set(0, 0, 0.04);
    maskMesh.castShadow = true;
    this.maskGroup.add(maskMesh);

    // Emissive eyes inside the Ife mask sockets
    const eyeGeo = new THREE.PlaneGeometry(0.17, 0.046);
    this.eyeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff9b3a).multiplyScalar(1.3),
      transparent: true,
      opacity: 0.82,
    });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, this.eyeMat);
      eye.position.set(side * 0.23, 0.17, 0.56);
      eye.rotation.z = side * -0.07;
      this.maskGroup.add(eye);
    }

    // Section 8 Ember Underlight (0xff7a2a, intensity 18, distance 9, at (0, 0.6, -2.6))
    this.emberLight = new THREE.PointLight(0xff7a2a, 18, 9, 1.7);
    this.emberLight.position.set(0, 0.6, -2.6);
    this.group.add(this.emberLight);

    // 2. Six Terracotta Oil-Lamp Braziers on Bronze Stands (3 Player left, 3 Oracle right)
    const playerCoords: Array<[number, number]> = [
      [-2.85, 3.35],
      [-2.42, 3.82],
      [-1.95, 4.18],
    ];
    const oracleCoords: Array<[number, number]> = [
      [2.15, -2.55],
      [2.65, -2.2],
      [3.12, -1.8],
    ];

    const terracottaMat = new THREE.MeshPhysicalMaterial({
      map: textures.terracottaAlbedo,
      color: 0xa64d2e,
      roughness: 0.8,
      metalness: 0.0,
    });
    const bronzeStandMat = new THREE.MeshPhysicalMaterial({
      map: textures.bronzeAlbedo,
      normalMap: textures.bronzeNormal,
      color: 0x8c5a2b,
      metalness: 0.9,
      roughness: 0.38,
    });

    const bowlProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.11, 0.0),
      new THREE.Vector2(0.19, 0.06),
      new THREE.Vector2(0.21, 0.13),
      new THREE.Vector2(0.18, 0.135),
      new THREE.Vector2(0.15, 0.06),
      new THREE.Vector2(0.0, 0.045),
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlProfile, 24);
    const standGeo = new THREE.CylinderGeometry(0.045, 0.12, 0.56, 12);
    const emberGeo = new THREE.CircleGeometry(0.155, 20);

    let lightBudget = maxLampLights;
    playerCoords.forEach(([x, z], idx) => {
      const lamp = this.createLamp(x, z, idx * 1.4, bowlGeo, standGeo, emberGeo, terracottaMat, bronzeStandMat, lightBudget > 0);
      lightBudget--;
      this.playerLamps.push(lamp);
      this.allFlameOrigins.push(lamp.worldTip);
    });
    oracleCoords.forEach(([x, z], idx) => {
      const lamp = this.createLamp(x, z, idx * 1.9 + 3.7, bowlGeo, standGeo, emberGeo, terracottaMat, bronzeStandMat, lightBudget > 0);
      lightBudget--;
      this.oracleLamps.push(lamp);
      this.allFlameOrigins.push(lamp.worldTip);
    });
  }

  private createLamp(
    x: number,
    z: number,
    seed: number,
    bowlGeo: THREE.LatheGeometry,
    standGeo: THREE.CylinderGeometry,
    emberGeo: THREE.CircleGeometry,
    clayMat: THREE.Material,
    standMat: THREE.Material,
    withLight: boolean,
  ): LampUnit {
    const lGroup = new THREE.Group();
    lGroup.position.set(x, 0, z);
    this.group.add(lGroup);

    const stand = new THREE.Mesh(standGeo, standMat);
    stand.position.y = 0.28;
    stand.castShadow = true;
    lGroup.add(stand);

    const bowl = new THREE.Mesh(bowlGeo, clayMat);
    bowl.position.y = 0.56;
    bowl.castShadow = true;
    lGroup.add(bowl);

    const emberMat = new THREE.MeshStandardMaterial({
      color: 0x3b1206,
      emissive: 0xff7a2a,
      emissiveIntensity: 1.2,
      roughness: 0.4,
    });
    const ember = new THREE.Mesh(emberGeo, emberMat);
    ember.rotation.x = -Math.PI / 2;
    ember.position.y = 0.655;
    lGroup.add(ember);

    const flameGeo = new THREE.ConeGeometry(0.068, 0.24, 12, 4, true);
    flameGeo.translate(0, 0.12, 0);
    const flameMat = createFlameMaterial(seed);
    const flameMesh = new THREE.Mesh(flameGeo, flameMat);
    flameMesh.position.y = 0.67;
    lGroup.add(flameMesh);

    let light: THREE.PointLight | null = null;
    if (withLight) {
      light = new THREE.PointLight(0xff9a4a, 2.5, 5.5, 1.8);
      light.position.set(0, 0.85, 0);
      lGroup.add(light);
    }

    return {
      group: lGroup,
      flameMesh,
      flameMat,
      emberMat,
      light,
      worldTip: new THREE.Vector3(x, 0.78, z),
      seed,
      lit: true,
      intensity: 1.0,
    };
  }

  public getFlameOrigins(): THREE.Vector3[] {
    return this.allFlameOrigins;
  }

  /** Returns the world position of the lamp about to be struck for lightning targeting. */
  public getLampStrikePosition(victim: "PLAYER" | "ORACLE", hpAfterHit: number): THREE.Vector3 {
    const list = victim === "PLAYER" ? this.playerLamps : this.oracleLamps;
    const idx = Math.max(0, Math.min(2, hpAfterHit));
    return (list[idx]?.worldTip ?? new THREE.Vector3(0, 0.78, 0)).clone();
  }

  public setHp(playerHp: number, oracleHp: number): void {
    this.syncLamps(this.playerLamps, playerHp, this.playerHp);
    this.syncLamps(this.oracleLamps, oracleHp, this.oracleHp);
    this.playerHp = playerHp;
    this.oracleHp = oracleHp;
  }

  private syncLamps(list: LampUnit[], nextHp: number, prevHp: number): void {
    list.forEach((l, idx) => {
      const shouldBeLit = idx < nextHp;
      if (l.lit && !shouldBeLit && nextHp < prevHp) {
        this.particles.burstSmoke(l.worldTip);
      } else if (!l.lit && shouldBeLit && nextHp > prevHp) {
        // Antidote rekindle golden mote burst
        this.particles.burstReveal(l.worldTip, false);
      }
      l.lit = shouldBeLit;
    });
  }

  public setMood(mood: OracleMood, duration = 2.2): void {
    this.mood = mood;
    this.moodTimer = duration;
    if (mood === "VENOM_HIT") {
      this.recoil = 1.0;
    }
  }

  public setHandReach(reach: boolean): void {
    this.handReachTarget = reach ? 1.0 : 0.0;
  }

  public update(scaledDt: number, scaledTime: number, reducedMotion: boolean): void {
    if (this.moodTimer > 0 && this.mood !== "DEFEATED") {
      this.moodTimer = Math.max(0, this.moodTimer - scaledDt);
      if (this.moodTimer === 0) this.mood = "IDLE";
    }

    const hoverY = reducedMotion ? 0 : Math.sin(scaledTime * 1.1) * 0.1;
    this.recoil = Math.max(0, this.recoil - scaledDt * 1.8);
    this.handReach += (this.handReachTarget - this.handReach) * (1 - Math.exp(-4.5 * scaledDt));

    this.oracleGroup.position.y = 2.6 + hoverY - (this.mood === "DEFEATED" ? 0.65 : 0);
    this.oracleGroup.position.z = -3.2 + this.handReach * 0.45;
    this.maskGroup.rotation.x = this.mood === "THINKING" ? 0.12 : -this.recoil * 0.34;
    this.maskGroup.rotation.y = reducedMotion ? 0 : Math.sin(scaledTime * 0.5) * 0.06;

    if (!reducedMotion) {
      this.haloMesh.rotation.z = scaledTime * (0.18 + this.handReach * 0.45);
      this.outerRingMesh.rotation.z = -scaledTime * (0.12 + this.handReach * 0.35);
    }

    // Ember underlight flicker
    const emberNoise = 0.88 + 0.12 * Math.sin(scaledTime * 6.3) + 0.06 * Math.cos(scaledTime * 14.1);
    this.emberLight.intensity = (this.mood === "DEFEATED" ? 4.0 : 18.0) * emberNoise;

    let eyeHex = 0xff9b3a;
    let eyeGain = 1.3;
    let eyeOpacity = 0.8;
    if (this.mood === "THINKING") {
      eyeHex = 0xffc857;
      eyeGain = 2.1;
      eyeOpacity = 0.95;
    } else if (this.mood === "VENOM_HIT") {
      eyeHex = 0xeaf4ff;
      eyeGain = 2.8;
      eyeOpacity = 1.0;
    } else if (this.mood === "PLAYER_HIT") {
      eyeHex = 0xc4161c;
      eyeGain = 2.4;
      eyeOpacity = 0.95;
    } else if (this.mood === "DEFEATED") {
      eyeHex = 0x2a1814;
      eyeGain = 0.2;
      eyeOpacity = 0.15;
    }
    this.eyeMat.color.setHex(eyeHex).multiplyScalar(eyeGain);
    this.eyeMat.opacity = eyeOpacity;

    const updateLamp = (l: LampUnit) => {
      const target = l.lit ? 1.0 : 0.0;
      l.intensity += (target - l.intensity) * (1 - Math.exp(-8.0 * scaledDt));
      l.flameMesh.visible = l.intensity > 0.02;
      l.flameMesh.scale.set(
        0.85 + 0.15 * l.intensity,
        Math.max(0.01, l.intensity * (1.0 + Math.sin(scaledTime * 9.3 + l.seed) * 0.12)),
        0.85 + 0.15 * l.intensity,
      );
      l.flameMat.uniforms.uTime.value = reducedMotion ? 0 : scaledTime;
      l.flameMat.uniforms.uIntensity.value = l.intensity;
      l.emberMat.emissiveIntensity = l.lit ? 1.2 : 0.18;

      if (l.light) {
        const flicker = 0.8 + 0.4 * (0.5 + 0.5 * Math.sin(scaledTime * 8.1 + l.seed * 3.1));
        l.light.intensity = 2.5 * l.intensity * flicker;
      }
    };
    this.playerLamps.forEach(updateLamp);
    this.oracleLamps.forEach(updateLamp);
  }

  public dispose(): void {
    this.eyeMat.dispose();
  }
}
