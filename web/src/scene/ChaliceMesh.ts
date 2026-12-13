import * as THREE from "three";
import type { SanctumTextureLibrary } from "./ProceduralTextures";
import { createPeekBeamMaterial } from "./Shaders";
import { createCipherRingMesh } from "./cipherRing";
import type { ParticleSystem } from "./ParticleSystem";

export type ChaliceSlotVisualState =
  | "SEALED"
  | "REVEALED_NECTAR"
  | "REVEALED_VENOM"
  | "SHATTERED_NECTAR"
  | "SHATTERED_VENOM";

interface ChaliceUnit {
  slotIndex: number;
  root: THREE.Group;
  pedestalGroup: THREE.Group;
  chaliceRig: THREE.Group;
  bodyMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  ringMat: THREE.ShaderMaterial;
  ringGeo: THREE.RingGeometry;
  arcPos: THREE.Vector3;
  state: ChaliceSlotVisualState;
  peekedSecret: boolean | null;
  lifted: boolean;
  offerSlide: number;
  offerSlideTarget: number;
  tiltAngle: number;
  tiltTarget: number;
  ringSpinBoost: number;
  revealLevel: number;
  revealTarget: number;
  shattered: boolean;
}

// Wide foot, sculpted knop stem, flaring hammered-gold bowl, rolled lip (matches concept_master.jpg!)
const CHALICE_PROFILE: Array<[number, number]> = [
  [0.0, 0.0],
  [0.175, 0.0],
  [0.182, 0.025],
  [0.125, 0.055],
  [0.058, 0.1],
  [0.092, 0.15],
  [0.054, 0.195],
  [0.085, 0.235],
  [0.185, 0.31],
  [0.245, 0.43],
  [0.268, 0.54],
  [0.256, 0.56],
  [0.236, 0.54],
  [0.195, 0.33],
  [0.0, 0.28],
];

const BLOCK_HEIGHT = 0.28;

// Open 136-degree foreground horseshoe arc framed 100% inside 16:9 & 16:10 viewports with zero edge cropping!
const ARC_ANGLES = [-1.12, -0.67, -0.22, 0.22, 0.67, 1.12];
const ARC_RX = 2.38;
const ARC_RZ = 1.88;
const ARC_CENTER_Z = -0.32;

/**
 * 6 hammered-gold ritual chalices on low chiseled wet-basalt stone blocks arranged
 * in an open foreground horseshoe arc (matching concept_master.jpg — zero occlusion!).
 */
export class ChaliceCarouselRig {
  public readonly group = new THREE.Group();

  private readonly units: ChaliceUnit[] = [];
  private readonly peekBeamMesh: THREE.Mesh;
  private readonly peekBeamMat: THREE.ShaderMaterial;
  private readonly sharedBodyGeo: THREE.LatheGeometry;
  private readonly sharedBlockGeo: THREE.BoxGeometry;
  private readonly sharedLiquidGeo: THREE.CircleGeometry;
  private readonly goldMat: THREE.MeshPhysicalMaterial;
  private readonly darkLiquidMat: THREE.MeshStandardMaterial;
  private readonly basaltBlockMat: THREE.MeshPhysicalMaterial;

  private activeIndex = 0;
  private shuffleTimer = 0;
  private isDecrypting = false;
  private bloodOathActive = false;
  private peekBeamTimer = 0;
  private particles: ParticleSystem;

  constructor(textures: SanctumTextureLibrary, particles: ParticleSystem, radialSegments = 96) {
    this.particles = particles;
    this.group.name = "StormAltarChalices";

    this.basaltBlockMat = new THREE.MeshPhysicalMaterial({
      map: textures.basaltAlbedo,
      normalMap: textures.basaltNormal,
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughnessMap: textures.basaltRoughness,
      color: 0x343c48,
      roughness: 0.34,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.09,
      envMapIntensity: 1.4,
    });

    this.goldMat = new THREE.MeshPhysicalMaterial({
      map: textures.goldAlbedo,
      normalMap: textures.goldNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      color: 0xe6b655,
      metalness: 0.96,
      roughness: 0.24,
      clearcoat: 0.4,
      clearcoatRoughness: 0.14,
      envMapIntensity: 2.0,
    });

    // Identical dark liquid inside all 6 cups
    this.darkLiquidMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f18,
      emissive: 0x111a2c,
      emissiveIntensity: 0.35,
      roughness: 0.1,
      metalness: 0.3,
    });

    // Chiseled square wet-stone plinth block (like concept_master.jpg!)
    this.sharedBlockGeo = new THREE.BoxGeometry(0.62, BLOCK_HEIGHT, 0.62);
    this.sharedBodyGeo = new THREE.LatheGeometry(
      CHALICE_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
      radialSegments,
    );
    this.sharedLiquidGeo = new THREE.CircleGeometry(0.238, 32);

    for (let i = 0; i < 6; i++) {
      const ang = ARC_ANGLES[i];
      const ax = Math.sin(ang) * ARC_RX;
      const az = ARC_CENTER_Z + Math.cos(ang) * ARC_RZ;
      const arcPos = new THREE.Vector3(ax, 0, az);

      const root = new THREE.Group();
      root.position.copy(arcPos);
      this.group.add(root);

      const pedestalGroup = new THREE.Group();
      root.add(pedestalGroup);

      const block = new THREE.Mesh(this.sharedBlockGeo, this.basaltBlockMat);
      block.position.y = BLOCK_HEIGHT * 0.5;
      // Angle each stone block slightly toward the center of the arc like real masonry
      block.rotation.y = -ang * 0.65;
      block.castShadow = true;
      block.receiveShadow = true;
      pedestalGroup.add(block);

      const chaliceRig = new THREE.Group();
      chaliceRig.position.y = BLOCK_HEIGHT;
      pedestalGroup.add(chaliceRig);

      const bodyMesh = new THREE.Mesh(this.sharedBodyGeo, this.goldMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      chaliceRig.add(bodyMesh);

      const liquidMesh = new THREE.Mesh(this.sharedLiquidGeo, this.darkLiquidMat);
      liquidMesh.rotation.x = -Math.PI / 2;
      liquidMesh.position.y = 0.495;
      chaliceRig.add(liquidMesh);

      // Subtle floating Odù Ifá Encrypted Cipher Ring above the chalice rim
      const { mesh: ringMesh, mat: ringMat, geo: ringGeo } = createCipherRingMesh(
        textures.oduAtlas,
        1.7 + i * 3.13,
      );
      ringMesh.position.y = 0.56 + 0.24;
      ringMesh.scale.setScalar(0.88);
      chaliceRig.add(ringMesh);

      this.units.push({
        slotIndex: i,
        root,
        pedestalGroup,
        chaliceRig,
        bodyMesh,
        ringMesh,
        ringMat,
        ringGeo,
        arcPos,
        state: "SEALED",
        peekedSecret: null,
        lifted: false,
        offerSlide: 0,
        offerSlideTarget: 0,
        tiltAngle: 0,
        tiltTarget: 0,
        ringSpinBoost: 0,
        revealLevel: 0,
        revealTarget: 0,
        shattered: false,
      });
    }

    const beamGeo = new THREE.CylinderGeometry(0.05, 0.22, 1.35, 24, 1, true);
    this.peekBeamMat = createPeekBeamMaterial();
    this.peekBeamMesh = new THREE.Mesh(beamGeo, this.peekBeamMat);
    this.peekBeamMesh.visible = false;
    this.group.add(this.peekBeamMesh);

    this.alignSlot(0, false);
  }

  public setBloodOathActive(active: boolean): void {
    this.bloodOathActive = active;
  }

  public getActivePedestalWorldPos(): THREE.Vector3 {
    const u = this.units[this.activeIndex];
    if (u) {
      const wp = new THREE.Vector3();
      u.chaliceRig.getWorldPosition(wp);
      wp.y += 0.45;
      return wp;
    }
    return new THREE.Vector3(0, 0.85, 1.75);
  }

  public alignSlot(index: number, liftToPedestal: boolean): void {
    const clamped = Math.max(0, Math.min(5, index));
    this.activeIndex = clamped;
    for (const u of this.units) {
      u.lifted = liftToPedestal && u.slotIndex === clamped;
      u.offerSlideTarget = 0;
    }
  }

  public setDecrypting(active: boolean, slideToOracle = false): void {
    this.isDecrypting = active;
    const u = this.units[this.activeIndex];
    if (u) {
      u.lifted = active;
      u.offerSlideTarget = active && slideToOracle ? 1.0 : 0.0;
    }
  }

  public playChamberLoad(_venomCount: number, _nectarCount: number): void {
    for (const u of this.units) {
      u.state = "SEALED";
      u.peekedSecret = null;
      u.lifted = false;
      u.offerSlide = 0;
      u.offerSlideTarget = 0;
      u.tiltAngle = 0;
      u.tiltTarget = 0;
      u.revealLevel = 0;
      u.revealTarget = 0;
      u.shattered = false;
      u.chaliceRig.visible = true;
      u.ringMesh.visible = true;
      u.ringMat.uniforms.uKind.value = 0;
      u.ringMat.uniforms.uReveal.value = 0;
      u.ringSpinBoost = 4.2;
    }
    this.activeIndex = 0;
    this.shuffleTimer = 2.0;
  }

  public playPrivatePeek(index: number, isVenom: boolean): void {
    const u = this.units[index];
    if (!u) return;
    u.peekedSecret = isVenom;
    u.lifted = true;
    u.revealTarget = 1.0;
    u.ringMat.uniforms.uKind.value = isVenom ? 2.0 : 1.0;
    u.ringSpinBoost = 3.2;

    this.peekBeamTimer = 1.1;
    this.peekBeamMesh.visible = true;
  }

  public revealChalice(
    index: number,
    isVenom: boolean,
    isShatter: boolean,
    targetSelf: boolean,
    isOracleActor: boolean,
  ): void {
    const u = this.units[index];
    if (!u) return;

    this.isDecrypting = false;
    u.lifted = true;
    u.revealTarget = 1.0;
    u.ringMat.uniforms.uKind.value = isVenom ? 2.0 : 1.0;

    const worldPos = new THREE.Vector3();
    u.chaliceRig.getWorldPosition(worldPos);
    const burstOrigin = worldPos.clone().add(new THREE.Vector3(0, 0.5, 0));

    if (isShatter) {
      u.state = isVenom ? "SHATTERED_VENOM" : "SHATTERED_NECTAR";
      u.shattered = true;
      u.chaliceRig.visible = false;
      this.particles.burstObsidianShards(burstOrigin);
      this.particles.burstReveal(burstOrigin, isVenom);
    } else {
      u.state = isVenom ? "REVEALED_VENOM" : "REVEALED_NECTAR";
      const drinkerIsPlayer = isOracleActor ? !targetSelf : targetSelf;
      u.tiltTarget = drinkerIsPlayer ? 0.35 : -0.35;
      this.particles.burstReveal(burstOrigin, isVenom);
    }
  }

  public syncSlotStates(states: ChaliceSlotVisualState[], cursor: number): void {
    for (let i = 0; i < 6; i++) {
      const u = this.units[i];
      if (!u) continue;
      u.state = states[i] ?? "SEALED";
      if (u.state !== "SEALED") {
        u.revealLevel = 1.0;
        u.revealTarget = 1.0;
        const isV = u.state === "REVEALED_VENOM" || u.state === "SHATTERED_VENOM";
        u.ringMat.uniforms.uKind.value = isV ? 2.0 : 1.0;
        u.ringMat.uniforms.uReveal.value = 1.0;
        u.shattered = u.state === "SHATTERED_VENOM" || u.state === "SHATTERED_NECTAR";
        u.chaliceRig.visible = !u.shattered;
      } else {
        u.shattered = false;
        u.chaliceRig.visible = true;
      }
    }
    this.alignSlot(Math.min(5, cursor), false);
  }

  public update(scaledDt: number, scaledTime: number): void {
    this.shuffleTimer = Math.max(0, this.shuffleTimer - scaledDt);
    const damp = 1 - Math.exp(-6.0 * scaledDt);

    for (const u of this.units) {
      const isActive = u.slotIndex === this.activeIndex;

      // During round reload, chalices levitate in a sweeping wave across the arc while cipher rings scramble
      let shuffleX = 0;
      let shuffleZ = 0;
      let shuffleLift = 0;
      if (this.shuffleTimer > 0) {
        const k = 1 - this.shuffleTimer / 2.0;
        const env = Math.sin(k * Math.PI);
        const phase = k * Math.PI * 2 + u.slotIndex * 1.05;
        shuffleLift = env * (0.28 + 0.1 * Math.sin(phase));
        shuffleX = Math.sin(phase) * 0.25 * env;
        shuffleZ = Math.cos(phase) * 0.15 * env;
      }

      u.root.position.set(u.arcPos.x + shuffleX, 0, u.arcPos.z + shuffleZ);

      const activeLift = isActive ? (u.lifted ? 0.22 : 0.1) : 0.0;
      u.pedestalGroup.position.y += (activeLift + shuffleLift - u.pedestalGroup.position.y) * damp;

      u.offerSlide += (u.offerSlideTarget - u.offerSlide) * damp;
      u.chaliceRig.position.z = -u.offerSlide * 1.4;
      u.chaliceRig.position.y = BLOCK_HEIGHT + u.offerSlide * 0.25;

      u.tiltAngle += (u.tiltTarget - u.tiltAngle) * damp;
      u.chaliceRig.rotation.x = u.tiltAngle;

      u.ringSpinBoost = Math.max(0, u.ringSpinBoost - scaledDt * 2.4);
      const ringSpeed = 0.4 + u.ringSpinBoost + (this.isDecrypting && isActive ? 2.8 : 0);
      u.ringMesh.rotation.z += ringSpeed * scaledDt;

      u.revealLevel += (u.revealTarget - u.revealLevel) * (1 - Math.exp(-3.8 * scaledDt));
      u.ringMat.uniforms.uTime.value = scaledTime;
      u.ringMat.uniforms.uReveal.value = u.revealLevel;
      u.ringMat.uniforms.uActive.value = isActive ? 1.0 : 0.0;
      u.ringMat.uniforms.uOath.value = this.bloodOathActive && isActive ? 1.0 : 0.0;
    }

    if (this.peekBeamTimer > 0) {
      this.peekBeamTimer = Math.max(0, this.peekBeamTimer - scaledDt);
      const activePos = this.getActivePedestalWorldPos();
      this.peekBeamMesh.position.set(activePos.x, activePos.y + 0.45, activePos.z);
      this.peekBeamMat.uniforms.uTime.value = scaledTime;
      this.peekBeamMat.uniforms.uOpacity.value = Math.sin((this.peekBeamTimer / 1.1) * Math.PI) * 0.85;
      if (this.peekBeamTimer === 0) this.peekBeamMesh.visible = false;
    }
  }

  public dispose(): void {
    this.sharedBodyGeo.dispose();
    this.sharedBlockGeo.dispose();
    this.sharedLiquidGeo.dispose();
    this.goldMat.dispose();
    this.darkLiquidMat.dispose();
    this.basaltBlockMat.dispose();
    this.peekBeamMesh.geometry.dispose();
    this.peekBeamMat.dispose();
    for (const u of this.units) {
      u.ringGeo.dispose();
      u.ringMat.dispose();
    }
  }
}
