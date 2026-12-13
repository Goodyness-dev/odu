import * as THREE from "three";
import type { SanctumTextureLibrary } from "./ProceduralTextures";
import type { ParticleSystem } from "./ParticleSystem";

export type OracleMood = "IDLE" | "THINKING" | "VENOM_HIT" | "PLAYER_HIT" | "DEFEATED";

interface LampUnit {
  group: THREE.Group;
  coreSprite: THREE.Sprite;
  glowSprite: THREE.Sprite;
  emberMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight | null;
  worldTip: THREE.Vector3;
  seed: number;
  lit: boolean;
  intensity: number;
}

function buildMonumentalIfeMaskGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1.75, 2.25, 44, 44);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / 0.875;
    const ny = y / 1.125;
    const r2 = nx * nx + ny * ny;
    const dome = Math.max(0, 1 - r2 * 0.58);
    const zCurve = Math.cos(nx * 1.05) * Math.cos(ny * 0.88) * 0.48 * dome;
    const noseRidge = Math.exp(-nx * nx * 24) * Math.exp(-(ny + 0.04) * (ny + 0.04) * 8) * 0.12;
    pos.setZ(i, zCurve + noseRidge);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Monumental floating Ife bronze head matching concept_master.jpg:
 * - Clean background-keyed bronze sculpture (NO black oval smudge, NO cartoon rectangle eyes!)
 * - Sleek luminous double golden halo rings hovering above the glowing coal pit
 * - Dedicated warm front-under ember fill so the Ife bronze striations & serene face are crystal clear
 * - 6 low terracotta oil bowls sitting directly on the wet stone floor with soft teardrop glow flames
 */
export class OracleAndCandlesRig {
  public readonly group = new THREE.Group();

  private readonly oracleGroup = new THREE.Group();
  private readonly maskGroup = new THREE.Group();
  private readonly innerHaloMesh: THREE.Mesh;
  private readonly outerHaloMesh: THREE.Mesh;
  private readonly haloGlowMat: THREE.MeshStandardMaterial;
  private readonly emberLight: THREE.PointLight;
  private readonly maskFrontFill: THREE.PointLight;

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

    // 1. Monumental Floating Ife Bronze Head centered cleanly below the top whisper pill (0, 1.56, -1.08)
    this.oracleGroup.position.set(0, 1.56, -1.08);
    this.oracleGroup.scale.setScalar(0.78);
    this.group.add(this.oracleGroup);

    // Sleek, controlled golden halo rings (no blown-out white hotspot at 6 o'clock!)
    this.haloGlowMat = new THREE.MeshStandardMaterial({
      color: 0xf5c862,
      emissive: 0xd98a1e,
      emissiveIntensity: 0.78,
      metalness: 0.88,
      roughness: 0.22,
    });

    this.outerHaloMesh = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.024, 16, 96), this.haloGlowMat);
    this.outerHaloMesh.position.z = -0.18;
    this.oracleGroup.add(this.outerHaloMesh);

    this.innerHaloMesh = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.011, 12, 84), this.haloGlowMat);
    this.innerHaloMesh.position.z = -0.14;
    this.innerHaloMesh.rotation.y = 0.18;
    this.innerHaloMesh.rotation.x = 0.08;
    this.oracleGroup.add(this.innerHaloMesh);

    // Cleanly keyed Ife Bronze Head Sculpture (zero black background smudge, zero rectangle eyes)
    this.oracleGroup.add(this.maskGroup);

    const maskMat = new THREE.MeshPhysicalMaterial({
      map: textures.maskAlbedo,
      normalMap: textures.maskNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: 0xe6be84,
      metalness: 0.62,
      roughness: 0.36,
      clearcoat: 0.25,
      transparent: true,
      alphaTest: 0.15,
      envMapIntensity: 1.5,
    });
    const maskMesh = new THREE.Mesh(buildMonumentalIfeMaskGeometry(), maskMat);
    maskMesh.castShadow = true;
    this.maskGroup.add(maskMesh);

    // Position ember underlight at y = 1.05 so it warms the Ife bronze chin without washing out the black coals!
    this.emberLight = new THREE.PointLight(0xff7a2a, 14, 6.5, 1.6);
    this.emberLight.position.set(0, 1.05, -0.65);
    this.group.add(this.emberLight);

    this.maskFrontFill = new THREE.PointLight(0xffc88a, 11.5, 8.0, 1.4);
    this.maskFrontFill.position.set(0.25, 1.75, 0.85);
    this.group.add(this.maskFrontFill);

    // 2. Six Low Terracotta Oil Bowls tucked neatly along the outer stone arc (100% framed in viewport!)
    const playerCoords: Array<[number, number]> = [
      [-2.68, 0.72],
      [-2.25, 1.52],
      [-1.42, 2.02],
    ];
    const oracleCoords: Array<[number, number]> = [
      [1.42, 2.02],
      [2.25, 1.52],
      [2.68, 0.72],
    ];

    const terracottaMat = new THREE.MeshPhysicalMaterial({
      map: textures.terracottaAlbedo,
      color: 0xb85a36,
      roughness: 0.76,
      metalness: 0.0,
      clearcoat: 0.2,
    });

    const bowlProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.11, 0.0),
      new THREE.Vector2(0.185, 0.045),
      new THREE.Vector2(0.2, 0.095),
      new THREE.Vector2(0.175, 0.1),
      new THREE.Vector2(0.145, 0.045),
      new THREE.Vector2(0.0, 0.03),
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlProfile, 24);
    const oilGeo = new THREE.CircleGeometry(0.15, 20);

    let lightBudget = maxLampLights;
    playerCoords.forEach(([x, z], idx) => {
      const lamp = this.createFloorLamp(x, z, idx * 1.4, bowlGeo, oilGeo, terracottaMat, textures.spark, lightBudget > 0);
      lightBudget--;
      this.playerLamps.push(lamp);
      this.allFlameOrigins.push(lamp.worldTip);
    });
    oracleCoords.forEach(([x, z], idx) => {
      const lamp = this.createFloorLamp(x, z, idx * 1.9 + 3.7, bowlGeo, oilGeo, terracottaMat, textures.spark, lightBudget > 0);
      lightBudget--;
      this.oracleLamps.push(lamp);
      this.allFlameOrigins.push(lamp.worldTip);
    });
  }

  private createFloorLamp(
    x: number,
    z: number,
    seed: number,
    bowlGeo: THREE.LatheGeometry,
    oilGeo: THREE.CircleGeometry,
    clayMat: THREE.Material,
    sparkTex: THREE.Texture,
    withLight: boolean,
  ): LampUnit {
    const lGroup = new THREE.Group();
    lGroup.position.set(x, 0.005, z);
    this.group.add(lGroup);

    const bowl = new THREE.Mesh(bowlGeo, clayMat);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    lGroup.add(bowl);

    const emberMat = new THREE.MeshStandardMaterial({
      color: 0x3b1506,
      emissive: 0xff8524,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    });
    const oil = new THREE.Mesh(oilGeo, emberMat);
    oil.rotation.x = -Math.PI / 2;
    oil.position.y = 0.068;
    lGroup.add(oil);

    // Natural soft billboarded candle flame (inner hot teardrop core + warm amber halo — NO white cone!)
    const coreMat = new THREE.SpriteMaterial({
      map: sparkTex,
      color: 0xfff4c8,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreSprite = new THREE.Sprite(coreMat);
    coreSprite.position.set(0, 0.145, 0);
    coreSprite.scale.set(0.11, 0.24, 1);
    lGroup.add(coreSprite);

    const glowMat = new THREE.SpriteMaterial({
      map: sparkTex,
      color: 0xff8a24,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.position.set(0, 0.15, 0);
    glowSprite.scale.set(0.38, 0.42, 1);
    lGroup.add(glowSprite);

    let light: THREE.PointLight | null = null;
    if (withLight) {
      light = new THREE.PointLight(0xff9a42, 2.2, 4.0, 1.8);
      light.position.set(0, 0.26, 0);
      lGroup.add(light);
    }

    return {
      group: lGroup,
      coreSprite,
      glowSprite,
      emberMat,
      light,
      worldTip: new THREE.Vector3(x, 0.16, z),
      seed,
      lit: true,
      intensity: 1.0,
    };
  }

  public getFlameOrigins(): THREE.Vector3[] {
    return this.allFlameOrigins;
  }

  public getLampStrikePosition(victim: "PLAYER" | "ORACLE", hpAfterHit: number): THREE.Vector3 {
    const list = victim === "PLAYER" ? this.playerLamps : this.oracleLamps;
    const idx = Math.max(0, Math.min(2, hpAfterHit));
    return (list[idx]?.worldTip ?? new THREE.Vector3(0, 0.16, 1.5)).clone();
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

    const hoverY = reducedMotion ? 0 : Math.sin(scaledTime * 1.15) * 0.07;
    this.recoil = Math.max(0, this.recoil - scaledDt * 1.8);
    this.handReach += (this.handReachTarget - this.handReach) * (1 - Math.exp(-4.5 * scaledDt));

    this.oracleGroup.position.y = 1.56 + hoverY - (this.mood === "DEFEATED" ? 0.36 : 0);
    this.oracleGroup.position.z = -1.08 + this.handReach * 0.32;
    this.maskGroup.rotation.x = this.mood === "THINKING" ? 0.09 : -this.recoil * 0.28;
    this.maskGroup.rotation.y = reducedMotion ? 0 : Math.sin(scaledTime * 0.5) * 0.07;

    if (!reducedMotion) {
      this.innerHaloMesh.rotation.z = scaledTime * 0.35;
      this.innerHaloMesh.rotation.y = Math.sin(scaledTime * 0.45) * 0.22;
      this.outerHaloMesh.rotation.z = -scaledTime * 0.15;
    }

    const emberNoise = 0.9 + 0.1 * Math.sin(scaledTime * 6.3) + 0.05 * Math.cos(scaledTime * 13.7);
    this.emberLight.intensity = (this.mood === "DEFEATED" ? 3.0 : 14.0) * emberNoise;

    if (this.mood === "VENOM_HIT") {
      this.haloGlowMat.emissive.setHex(0xeaf4ff);
      this.haloGlowMat.emissiveIntensity = 1.7;
    } else if (this.mood === "PLAYER_HIT") {
      this.haloGlowMat.emissive.setHex(0xc4161c);
      this.haloGlowMat.emissiveIntensity = 1.4;
    } else if (this.mood === "THINKING") {
      this.haloGlowMat.emissive.setHex(0xffd26a);
      this.haloGlowMat.emissiveIntensity = 1.25;
    } else if (this.mood === "DEFEATED") {
      this.haloGlowMat.emissive.setHex(0x4a2a12);
      this.haloGlowMat.emissiveIntensity = 0.2;
    } else {
      this.haloGlowMat.emissive.setHex(0xd98a1e);
      this.haloGlowMat.emissiveIntensity = 0.78;
    }

    const updateLamp = (l: LampUnit) => {
      const target = l.lit ? 1.0 : 0.0;
      l.intensity += (target - l.intensity) * (1 - Math.exp(-8.0 * scaledDt));
      const vis = l.intensity > 0.02;
      l.coreSprite.visible = vis;
      l.glowSprite.visible = vis;

      const flick = reducedMotion ? 1.0 : 0.9 + 0.16 * Math.sin(scaledTime * 11.2 + l.seed * 4.1);
      l.coreSprite.scale.set(0.1 * l.intensity, 0.22 * l.intensity * flick, 1);
      l.glowSprite.scale.set(0.36 * l.intensity * flick, 0.4 * l.intensity * flick, 1);
      l.coreSprite.material.opacity = 0.95 * l.intensity;
      l.glowSprite.material.opacity = 0.52 * l.intensity;
      l.emberMat.emissiveIntensity = l.lit ? 1.1 : 0.12;

      if (l.light) {
        l.light.intensity = 2.2 * l.intensity * flick;
      }
    };
    this.playerLamps.forEach(updateLamp);
    this.oracleLamps.forEach(updateLamp);
  }

  public dispose(): void {
    this.haloGlowMat.dispose();
  }
}
