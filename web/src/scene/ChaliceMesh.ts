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
  baseAngle: number;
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

// Wide foot, thin stem with 2 knop rings, flaring bowl, rolled lip (height 0.55m, rim radius 0.24m)
const CHALICE_PROFILE: Array<[number, number]> = [
  [0.0, 0.0],
  [0.165, 0.0],
  [0.175, 0.025],
  [0.12, 0.055],
  [0.055, 0.095],
  [0.088, 0.14],
  [0.048, 0.18],
  [0.082, 0.22],
  [0.055, 0.26],
  [0.155, 0.34],
  [0.215, 0.44],
  [0.242, 0.535],
  [0.232, 0.55],
  [0.212, 0.535],
  [0.175, 0.36],
  [0.0, 0.31],
];

const PEDESTAL_HEIGHT = 0.9;
const PEDESTAL_RADIUS = 0.32;
const ARC_CENTER_Z = 0.25;
const ARC_RADIUS_X = 2.65;
const ARC_RADIUS_Z = 2.35;

/**
 * 6 identical hammered-gold ritual chalices on wet black basalt pedestals in a
 * curved foreground arc, each crowned with a floating Odù Ifá Encrypted Cipher Ring.
 * All 6 chalices look identical in liquid and gold; ONLY the cipher rings reveal state.
 */
export class ChaliceCarouselRig {
  public readonly group = new THREE.Group();

  private readonly units: ChaliceUnit[] = [];
  private readonly peekBeamMesh: THREE.Mesh;
  private readonly peekBeamMat: THREE.ShaderMaterial;
  private readonly sharedBodyGeo: THREE.LatheGeometry;
  private readonly sharedPedestalGeo: THREE.CylinderGeometry;
  private readonly sharedCapGeo: THREE.CylinderGeometry;
  private readonly sharedLiquidGeo: THREE.CircleGeometry;
  private readonly goldMat: THREE.MeshPhysicalMaterial;
  private readonly darkLiquidMat: THREE.MeshStandardMaterial;
  private readonly basaltMat: THREE.MeshPhysicalMaterial;
  private readonly bronzeMat: THREE.MeshPhysicalMaterial;

  private activeIndex = 0;
  private orbitAngle = 0;
  private targetOrbitAngle = 0;
  private shuffleSpin = 0;
  private isDecrypting = false;
  private bloodOathActive = false;
  private peekBeamTimer = 0;
  private peekBeamColor = new THREE.Color(0xffc857);
  private particles: ParticleSystem;

  constructor(textures: SanctumTextureLibrary, particles: ParticleSystem, radialSegments = 96) {
    this.particles = particles;
    this.group.name = "StormAltarChalices";

    this.basaltMat = new THREE.MeshPhysicalMaterial({
      map: textures.basaltAlbedo,
      normalMap: textures.basaltNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: textures.basaltRoughness,
      color: 0x262c36,
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.15,
    });

    this.goldMat = new THREE.MeshPhysicalMaterial({
      map: textures.goldAlbedo,
      normalMap: textures.goldNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      color: 0xe3b14d,
      metalness: 1.0,
      roughness: 0.22,
      clearcoat: 0.45,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.95,
    });

    this.bronzeMat = new THREE.MeshPhysicalMaterial({
      map: textures.bronzeAlbedo,
      normalMap: textures.bronzeNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      color: 0x8c5a2b,
      metalness: 0.95,
      roughness: 0.36,
      clearcoat: 0.25,
      envMapIntensity: 1.35,
    });

    // Identical dark ritual liquid inside every cup so cup contents NEVER leak visually
    this.darkLiquidMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e18,
      emissive: 0x10182b,
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.25,
    });

    this.sharedPedestalGeo = new THREE.CylinderGeometry(PEDESTAL_RADIUS, PEDESTAL_RADIUS + 0.05, PEDESTAL_HEIGHT, 24);
    this.sharedCapGeo = new THREE.CylinderGeometry(PEDESTAL_RADIUS - 0.02, PEDESTAL_RADIUS + 0.02, 0.06, 24);
    this.sharedBodyGeo = new THREE.LatheGeometry(
      CHALICE_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
      radialSegments,
    );
    this.sharedLiquidGeo = new THREE.CircleGeometry(0.215, 32);

    for (let i = 0; i < 6; i++) {
      // Spread evenly around the full circle so orbiting brings each slot cleanly to front center (theta = 0)
      const baseAngle = (i / 6) * Math.PI * 2;
      const root = new THREE.Group();
      this.group.add(root);

      const pedestalGroup = new THREE.Group();
      root.add(pedestalGroup);

      const ped = new THREE.Mesh(this.sharedPedestalGeo, this.basaltMat);
      ped.position.y = PEDESTAL_HEIGHT * 0.5;
      ped.castShadow = true;
      ped.receiveShadow = true;
      pedestalGroup.add(ped);

      // Stepped carved bronze base collar grounding each basalt pedestal into the wet stone floor
      const baseCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(PEDESTAL_RADIUS + 0.06, PEDESTAL_RADIUS + 0.1, 0.08, 24),
        this.bronzeMat,
      );
      baseCollar.position.y = 0.04;
      baseCollar.receiveShadow = true;
      pedestalGroup.add(baseCollar);

      const bevelCap = new THREE.Mesh(this.sharedCapGeo, this.bronzeMat);
      bevelCap.position.y = PEDESTAL_HEIGHT + 0.02;
      bevelCap.receiveShadow = true;
      pedestalGroup.add(bevelCap);

      const chaliceRig = new THREE.Group();
      chaliceRig.position.y = PEDESTAL_HEIGHT + 0.05;
      pedestalGroup.add(chaliceRig);

      const bodyMesh = new THREE.Mesh(this.sharedBodyGeo, this.goldMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      chaliceRig.add(bodyMesh);

      const liquidMesh = new THREE.Mesh(this.sharedLiquidGeo, this.darkLiquidMat);
      liquidMesh.rotation.x = -Math.PI / 2;
      liquidMesh.position.y = 0.485;
      chaliceRig.add(liquidMesh);

      // Floating Odù Ifá Encrypted Cipher Ring 0.35m above the chalice rim
      const { mesh: ringMesh, mat: ringMat, geo: ringGeo } = createCipherRingMesh(
        textures.oduAtlas,
        1.7 + i * 3.13,
      );
      ringMesh.position.y = 0.55 + 0.35;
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
        baseAngle,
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

    // Vertical beam for Oracle's Eye private reveal
    const beamGeo = new THREE.CylinderGeometry(0.05, 0.22, 1.4, 24, 1, true);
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
    return new THREE.Vector3(0, 1.5, ARC_CENTER_Z + ARC_RADIUS_Z);
  }

  public alignSlot(index: number, liftToPedestal: boolean): void {
    const clamped = Math.max(0, Math.min(5, index));
    this.activeIndex = clamped;
    const baseTarget = -(clamped / 6) * Math.PI * 2;
    const turns = Math.round((this.targetOrbitAngle - baseTarget) / (Math.PI * 2));
    this.targetOrbitAngle = baseTarget + turns * Math.PI * 2;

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
      u.ringSpinBoost = 4.0;
    }

    this.activeIndex = 0;
    this.targetOrbitAngle += Math.PI * 2.5;
    this.shuffleSpin = 2.2;
  }

  /** Section 11.3: Oracle's Eye unscrambles ONLY the local player's front cipher ring into gold or crimson. */
  public playPrivatePeek(index: number, isVenom: boolean): void {
    const u = this.units[index];
    if (!u) return;
    u.peekedSecret = isVenom;
    u.lifted = true;
    u.revealTarget = 1.0;
    u.ringMat.uniforms.uKind.value = isVenom ? 2.0 : 1.0;
    u.ringSpinBoost = 3.2;

    this.peekBeamColor.setHex(isVenom ? 0xc4161c : 0xffc857);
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
    // Smooth orbital rotation around the curved arc
    const rotLambda = this.shuffleSpin > 0.05 ? 2.2 : 5.0;
    this.orbitAngle += (this.targetOrbitAngle - this.orbitAngle) * (1 - Math.exp(-rotLambda * scaledDt));
    this.shuffleSpin = Math.max(0, this.shuffleSpin - scaledDt);

    const damp = 1 - Math.exp(-6.0 * scaledDt);

    for (const u of this.units) {
      const isActive = u.slotIndex === this.activeIndex;
      const theta = u.baseAngle + this.orbitAngle;

      // Arrange on a graceful curved arc facing the camera (+Z at theta = 0)
      const x = Math.sin(theta) * ARC_RADIUS_X;
      const z = ARC_CENTER_Z + Math.cos(theta) * ARC_RADIUS_Z;
      u.root.position.set(x, 0, z);

      // Elevation: +0.40m during round shuffle, +0.12m when front active, +0.20m when lifted
      const shuffleLift = this.shuffleSpin > 0 ? Math.sin(Math.min(1, this.shuffleSpin / 2.2) * Math.PI) * 0.42 : 0;
      const baseLift = isActive ? (u.lifted ? 0.2 : 0.12) : 0.0;
      u.pedestalGroup.position.y += (baseLift + shuffleLift - u.pedestalGroup.position.y) * damp;

      // Offer to Rival slides chalice smoothly across the altar toward the Oracle
      u.offerSlide += (u.offerSlideTarget - u.offerSlide) * damp;
      u.chaliceRig.position.z = -u.offerSlide * 2.2;
      u.chaliceRig.position.y = PEDESTAL_HEIGHT + 0.05 + u.offerSlide * 0.28;

      u.tiltAngle += (u.tiltTarget - u.tiltAngle) * damp;
      u.chaliceRig.rotation.x = u.tiltAngle;

      // Encrypted Cipher Ring updates
      u.ringSpinBoost = Math.max(0, u.ringSpinBoost - scaledDt * 2.4);
      const ringSpeed = 0.4 + u.ringSpinBoost + (this.isDecrypting && isActive ? 2.8 : 0);
      u.ringMesh.rotation.z += ringSpeed * scaledDt;

      u.revealLevel += (u.revealTarget - u.revealLevel) * (1 - Math.exp(-3.8 * scaledDt));
      u.ringMat.uniforms.uTime.value = scaledTime;
      u.ringMat.uniforms.uReveal.value = u.revealLevel;
      u.ringMat.uniforms.uActive.value = isActive ? 1.0 : 0.0;
      u.ringMat.uniforms.uOath.value = this.bloodOathActive && isActive ? 1.0 : 0.0;
    }

    // Vertical beam flash on Oracle's Eye private reveal
    if (this.peekBeamTimer > 0) {
      this.peekBeamTimer = Math.max(0, this.peekBeamTimer - scaledDt);
      const activePos = this.getActivePedestalWorldPos();
      this.peekBeamMesh.position.set(activePos.x, activePos.y + 0.45, activePos.z);
      this.peekBeamMat.uniforms.uTime.value = scaledTime;
      this.peekBeamMat.uniforms.uOpacity.value = Math.sin((this.peekBeamTimer / 1.1) * Math.PI) * 0.9;
      if (this.peekBeamTimer === 0) this.peekBeamMesh.visible = false;
    }
  }

  public dispose(): void {
    this.sharedBodyGeo.dispose();
    this.sharedPedestalGeo.dispose();
    this.sharedCapGeo.dispose();
    this.sharedLiquidGeo.dispose();
    this.goldMat.dispose();
    this.darkLiquidMat.dispose();
    this.basaltMat.dispose();
    this.bronzeMat.dispose();
    this.peekBeamMesh.geometry.dispose();
    this.peekBeamMat.dispose();
    for (const u of this.units) {
      u.ringGeo.dispose();
      u.ringMat.dispose();
    }
  }
}
