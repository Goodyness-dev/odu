import * as THREE from "three";
import type { SanctumTextureLibrary } from "./ProceduralTextures";
import { createFlameMaterial } from "./Shaders";
import type { ParticleSystem } from "./ParticleSystem";

export type OracleMood = "IDLE" | "THINKING" | "VENOM_HIT" | "PLAYER_HIT" | "DEFEATED";

interface FloatingLampUnit {
  group: THREE.Group;
  flameMesh: THREE.Mesh;
  flameMat: THREE.ShaderMaterial;
  oilMat: THREE.MeshStandardMaterial;
  worldTip: THREE.Vector3;
  baseY: number;
  seed: number;
  lit: boolean;
  intensity: number;
}

function buildSculptedFaceGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(0.56, 0.64, 32, 32);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / 0.28;
    const ny = y / 0.32;
    const r2 = nx * nx + ny * ny;
    const dome = Math.max(0, 1 - r2 * 0.62);
    const zCurve = Math.cos(nx * 1.12) * Math.cos(ny * 0.92) * 0.145 * dome;
    const noseRidge = Math.exp(-nx * nx * 24) * Math.exp(-(ny + 0.05) * (ny + 0.05) * 8) * 0.036;
    pos.setZ(i, zCurve + noseRidge);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Monumental levitating Benin/Ife Ancestral Bronze Mask inside rotating gold
 * halo rings hovering above the mirror pool (reflected upside-down in water),
 * plus 6 floating terracotta Fitila lotus oil-lamp braziers drifting on the pool.
 */
export class OracleAndCandlesRig {
  public readonly group = new THREE.Group();

  private readonly oracleGroup = new THREE.Group();
  private readonly maskGroup = new THREE.Group();
  private readonly outerHalo: THREE.Group;
  private readonly innerHalo: THREE.Group;
  private readonly haloMat: THREE.MeshStandardMaterial;
  private readonly eyeMat: THREE.MeshBasicMaterial;

  private readonly playerLamps: FloatingLampUnit[] = [];
  private readonly oracleLamps: FloatingLampUnit[] = [];
  private readonly allFlameOrigins: THREE.Vector3[] = [];

  private mood: OracleMood = "IDLE";
  private moodTimer = 0;
  private handReach = 0;
  private handReachTarget = 0;
  private recoil = 0;
  private particles: ParticleSystem;

  private playerHp = 3;
  private oracleHp = 3;

  constructor(textures: SanctumTextureLibrary, particles: ParticleSystem) {
    this.particles = particles;
    this.group.name = "LevitatingOracleAndFloatingLamps";

    // 1. Monumental Levitating Ancestral Benin Mask hovering across the mirror pool
    this.oracleGroup.position.set(0, 1.04, -1.62);
    this.group.add(this.oracleGroup);

    this.haloMat = new THREE.MeshStandardMaterial({
      color: "#F0C468",
      map: textures.beninBronzePhoto,
      bumpMap: textures.beninBronzePhoto,
      bumpScale: 0.015,
      emissive: new THREE.Color("#C67C1E"),
      emissiveIntensity: 0.25,
      metalness: 0.88,
      roughness: 0.22,
    });

    // Outer celestial Odù gold halo ring
    this.outerHalo = new THREE.Group();
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.016, 14, 64), this.haloMat);
    outerRing.castShadow = true;
    this.outerHalo.add(outerRing);

    // 12 radial gold sun/Odù ticks around the outer halo
    const tickGeo = new THREE.BoxGeometry(0.014, 0.068, 0.012);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, this.haloMat);
      tick.position.set(Math.cos(a) * 0.59, Math.sin(a) * 0.59, 0);
      tick.rotation.z = a - Math.PI / 2;
      this.outerHalo.add(tick);
    }
    this.outerHalo.position.z = -0.08;
    this.oracleGroup.add(this.outerHalo);

    // Inner counter-rotating filigree gold ring
    this.innerHalo = new THREE.Group();
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.009, 10, 56), this.haloMat);
    this.innerHalo.add(innerRing);
    this.innerHalo.position.z = -0.05;
    this.oracleGroup.add(this.innerHalo);

    // Sculpted Mask Core
    this.oracleGroup.add(this.maskGroup);

    const backingCrest = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 28, 22),
      new THREE.MeshPhysicalMaterial({
        color: "#121318",
        roughness: 0.28,
        metalness: 0.25,
        clearcoat: 0.65,
      }),
    );
    backingCrest.scale.set(0.84, 1.08, 0.58);
    backingCrest.position.set(0, 0.01, -0.04);
    backingCrest.castShadow = true;
    this.maskGroup.add(backingCrest);

    const maskFaceGeo = buildSculptedFaceGeometry();
    const maskMat = new THREE.MeshStandardMaterial({
      map: textures.beninMask,
      bumpMap: textures.beninMask,
      bumpScale: 0.028,
      roughness: 0.34,
      metalness: 0.35,
      alphaMap: textures.contactShadow,
      transparent: true,
      alphaTest: 0.06,
    });
    const maskMesh = new THREE.Mesh(maskFaceGeo, maskMat);
    maskMesh.position.set(0, 0.01, 0.025);
    maskMesh.castShadow = true;
    this.maskGroup.add(maskMesh);

    // Glowing inner eye slits aligned inside the mask sockets
    const eyeGeo = new THREE.PlaneGeometry(0.052, 0.015);
    this.eyeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#FFD070").multiplyScalar(1.35),
      transparent: true,
      opacity: 0.82,
    });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, this.eyeMat);
      eye.position.set(side * 0.07, 0.054, 0.16);
      eye.rotation.z = side * -0.08;
      this.maskGroup.add(eye);
    }

    // 2. Six Floating Clay Fitila Lotus Oil-Lamp Braziers on the Mirror Pool
    const playerCoords: Array<[number, number]> = [
      [-1.08, 0.42],
      [-0.98, 0.68],
      [-0.82, 0.90],
    ];
    const oracleCoords: Array<[number, number]> = [
      [0.82, -0.90],
      [0.98, -0.68],
      [1.08, -0.42],
    ];

    const clayMat = new THREE.MeshStandardMaterial({
      color: "#A85232",
      map: textures.terracottaWall,
      bumpMap: textures.terracottaWall,
      bumpScale: 0.01,
      roughness: 0.78,
      metalness: 0.05,
    });
    const saucerMat = new THREE.MeshPhysicalMaterial({
      color: "#22262E",
      roughness: 0.2,
      metalness: 0.15,
      clearcoat: 0.9,
    });

    const fitilaProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.044, 0.0),
      new THREE.Vector2(0.072, 0.02),
      new THREE.Vector2(0.078, 0.04),
      new THREE.Vector2(0.068, 0.042),
      new THREE.Vector2(0.058, 0.02),
      new THREE.Vector2(0.0, 0.014),
    ];
    const bowlGeo = new THREE.LatheGeometry(fitilaProfile, 24);
    const saucerGeo = new THREE.CylinderGeometry(0.105, 0.088, 0.016, 16);
    const oilGeo = new THREE.CircleGeometry(0.06, 20);

    playerCoords.forEach(([x, z], idx) => {
      const lamp = this.createFloatingLamp(x, z, idx * 1.4, bowlGeo, saucerGeo, oilGeo, clayMat, saucerMat);
      this.playerLamps.push(lamp);
      this.allFlameOrigins.push(lamp.worldTip);
    });
    oracleCoords.forEach(([x, z], idx) => {
      const lamp = this.createFloatingLamp(x, z, idx * 1.9 + 3.7, bowlGeo, saucerGeo, oilGeo, clayMat, saucerMat);
      this.oracleLamps.push(lamp);
      this.allFlameOrigins.push(lamp.worldTip);
    });
  }

  private createFloatingLamp(
    x: number,
    z: number,
    seed: number,
    bowlGeo: THREE.LatheGeometry,
    saucerGeo: THREE.CylinderGeometry,
    oilGeo: THREE.CircleGeometry,
    clayMat: THREE.Material,
    saucerMat: THREE.Material,
  ): FloatingLampUnit {
    const baseY = 0.008;
    const lGroup = new THREE.Group();
    lGroup.position.set(x, baseY, z);
    this.group.add(lGroup);

    const saucer = new THREE.Mesh(saucerGeo, saucerMat);
    saucer.receiveShadow = true;
    lGroup.add(saucer);

    const bowl = new THREE.Mesh(bowlGeo, clayMat);
    bowl.position.y = 0.008;
    bowl.castShadow = true;
    lGroup.add(bowl);

    const oilMat = new THREE.MeshStandardMaterial({
      color: "#E07A18",
      emissive: "#D65A00",
      emissiveIntensity: 0.7,
      roughness: 0.16,
      metalness: 0.05,
    });
    const oil = new THREE.Mesh(oilGeo, oilMat);
    oil.rotation.x = -Math.PI / 2;
    oil.position.y = 0.036;
    lGroup.add(oil);

    const wick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.005, 0.022, 8),
      new THREE.MeshStandardMaterial({ color: "#1A120E", roughness: 0.9 }),
    );
    wick.position.set(0.026, 0.044, 0);
    wick.rotation.z = -0.3;
    lGroup.add(wick);

    const flameGeo = new THREE.ConeGeometry(0.019, 0.068, 12, 4, true);
    flameGeo.translate(0, 0.034, 0);
    const flameMat = createFlameMaterial(seed);
    const flameMesh = new THREE.Mesh(flameGeo, flameMat);
    flameMesh.position.set(0.028, 0.048, 0);
    lGroup.add(flameMesh);

    return {
      group: lGroup,
      flameMesh,
      flameMat,
      oilMat,
      worldTip: new THREE.Vector3(x + 0.028, baseY + 0.095, z),
      baseY,
      seed,
      lit: true,
      intensity: 1.0,
    };
  }

  public getFlameOrigins(): THREE.Vector3[] {
    return this.allFlameOrigins;
  }

  public setHp(playerHp: number, oracleHp: number): void {
    this.syncLamps(this.playerLamps, playerHp, this.playerHp);
    this.syncLamps(this.oracleLamps, oracleHp, this.oracleHp);
    this.playerHp = playerHp;
    this.oracleHp = oracleHp;
  }

  private syncLamps(list: FloatingLampUnit[], nextHp: number, prevHp: number): void {
    list.forEach((l, idx) => {
      const shouldBeLit = idx < nextHp;
      if (l.lit && !shouldBeLit && nextHp < prevHp) {
        this.particles.burstSmoke(l.worldTip);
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

  public update(dt: number, time: number, reducedMotion: boolean): void {
    if (this.moodTimer > 0 && this.mood !== "DEFEATED") {
      this.moodTimer = Math.max(0, this.moodTimer - dt);
      if (this.moodTimer === 0) this.mood = "IDLE";
    }

    const hoverY = reducedMotion ? 0 : Math.sin(time * 1.15) * 0.042;
    this.recoil = Math.max(0, this.recoil - dt * 1.8);
    this.handReach += (this.handReachTarget - this.handReach) * (1 - Math.exp(-4.5 * dt));

    this.oracleGroup.position.y = 1.04 + hoverY - (this.mood === "DEFEATED" ? 0.28 : 0);
    this.oracleGroup.position.z = -1.62 + this.handReach * 0.24;

    this.maskGroup.rotation.x = this.mood === "THINKING" ? 0.12 : -this.recoil * 0.34;
    this.maskGroup.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.55) * 0.06;

    if (!reducedMotion) {
      this.outerHalo.rotation.z = time * (0.18 + this.handReach * 0.55);
      this.innerHalo.rotation.z = -time * (0.28 + this.handReach * 0.75);
      this.outerHalo.rotation.x = this.handReach * 0.28;
    }

    let eyeHex = "#FFD070";
    let eyeGain = 1.25;
    let eyeOpacity = 0.72;
    let haloGlow = 0.25 + this.handReach * 0.55;
    if (this.mood === "THINKING") {
      eyeHex = "#FFF0B0";
      eyeGain = 2.0;
      eyeOpacity = 0.92;
      haloGlow = 0.85;
    } else if (this.mood === "VENOM_HIT") {
      eyeHex = "#00FFA3";
      eyeGain = 2.6;
      eyeOpacity = 0.96;
      haloGlow = 0.12;
    } else if (this.mood === "PLAYER_HIT") {
      eyeHex = "#FF2A3B";
      eyeGain = 2.2;
      eyeOpacity = 0.92;
    } else if (this.mood === "DEFEATED") {
      eyeHex = "#2A1E18";
      eyeGain = 0.2;
      eyeOpacity = 0.12;
      haloGlow = 0.04;
    }
    this.eyeMat.color.set(eyeHex).multiplyScalar(eyeGain);
    this.eyeMat.opacity = eyeOpacity;
    this.haloMat.emissiveIntensity = haloGlow;

    const updateLamp = (l: FloatingLampUnit) => {
      const target = l.lit ? 1.0 : 0.0;
      l.intensity += (target - l.intensity) * (1 - Math.exp(-10 * dt));
      l.flameMesh.visible = l.intensity > 0.02;
      l.flameMat.uniforms.uTime.value = reducedMotion ? 0 : time;
      l.flameMat.uniforms.uIntensity.value = l.intensity;
      l.oilMat.emissiveIntensity = 0.7 * l.intensity;

      if (!reducedMotion) {
        l.group.position.y = l.baseY + Math.sin(time * 1.65 + l.seed) * 0.005;
        l.group.rotation.z = Math.sin(time * 1.2 + l.seed) * 0.025;
      }
    };
    this.playerLamps.forEach(updateLamp);
    this.oracleLamps.forEach(updateLamp);
  }

  public dispose(): void {
    this.eyeMat.dispose();
    this.haloMat.dispose();
  }
}
