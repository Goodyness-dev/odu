import * as THREE from "three";
import type { SanctumTextureLibrary } from "./ProceduralTextures";
import {
  createChaliceLiquidMaterial,
  createEncryptedMistMaterial,
  createPeekBeamMaterial,
} from "./Shaders";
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
  chaliceRig: THREE.Group;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  bandMat: THREE.MeshStandardMaterial;
  lidGroup: THREE.Group;
  lidMat: THREE.MeshStandardMaterial;
  liquidMesh: THREE.Mesh;
  liquidMat: THREE.ShaderMaterial;
  mistMesh: THREE.Mesh;
  mistMat: THREE.ShaderMaterial;
  haloMat: THREE.MeshBasicMaterial;
  baseSlotPos: THREE.Vector3;
  state: ChaliceSlotVisualState;
  peekedSecret: boolean | null;
  lifted: boolean;
  tiltAngle: number;
  tiltTarget: number;
}

const CHALICE_PROFILE: Array<[number, number]> = [
  [0.0, 0.0],
  [0.052, 0.0],
  [0.054, 0.01],
  [0.038, 0.02],
  [0.018, 0.036],
  [0.029, 0.062],
  [0.016, 0.086],
  [0.024, 0.102],
  [0.056, 0.132],
  [0.063, 0.175],
  [0.07, 0.205],
  [0.064, 0.21],
  [0.057, 0.205],
  [0.05, 0.14],
  [0.0, 0.118],
];

export class ChaliceCarouselRig {
  public readonly group = new THREE.Group();

  private readonly carousel = new THREE.Group();
  private readonly units: ChaliceUnit[] = [];
  private readonly peekBeamMesh: THREE.Mesh;
  private readonly peekBeamMat: THREE.ShaderMaterial;
  private readonly beadGroup = new THREE.Group();

  private readonly sharedBodyGeo: THREE.LatheGeometry;
  private readonly sharedBandGeo: THREE.CylinderGeometry;
  private readonly sharedLidGeo: THREE.CylinderGeometry;
  private readonly sharedLiquidGeo: THREE.CircleGeometry;
  private readonly sharedMistGeo: THREE.CylinderGeometry;
  private readonly sharedHaloGeo: THREE.RingGeometry;

  private activeIndex = 0;
  private carouselAngle = 0;
  private targetCarouselAngle = 0;
  private spinBoost = 0;
  private isDecrypting = false;
  private peekTimer = 0;
  private peekIndex = -1;
  private loadBeadTimer = 0;
  private loadBeads: Array<{ mesh: THREE.Mesh; targetSlot: number; startPos: THREE.Vector3 }> = [];
  private particles: ParticleSystem;

  constructor(textures: SanctumTextureLibrary, particles: ParticleSystem) {
    this.particles = particles;
    this.group.name = "ChaliceCarouselRig";
    this.carousel.position.set(0, 0.01, 0);
    this.group.add(this.carousel);
    this.group.add(this.beadGroup);

    // Carousel bronze ring
    const ringGeo = new THREE.RingGeometry(0.45, 0.63, 64);
    const ringMat = new THREE.MeshStandardMaterial({
      color: "#A87932",
      map: textures.hammeredBronze.map,
      bumpMap: textures.hammeredBronze.bumpMap,
      bumpScale: 0.012,
      roughnessMap: textures.hammeredBronze.roughnessMap,
      metalness: 0.62,
      roughness: 0.34,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.002;
    ringMesh.receiveShadow = true;
    this.carousel.add(ringMesh);

    const ringEdgeGeo = new THREE.TorusGeometry(0.63, 0.009, 8, 64);
    const ringEdge = new THREE.Mesh(ringEdgeGeo, ringMat);
    ringEdge.rotation.x = Math.PI / 2;
    ringEdge.position.y = 0.005;
    this.carousel.add(ringEdge);

    // Shared Chalice Geometries
    this.sharedBodyGeo = new THREE.LatheGeometry(
      CHALICE_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
      48,
    );
    this.sharedBandGeo = new THREE.CylinderGeometry(0.061, 0.058, 0.028, 36, 1, true);
    this.sharedLidGeo = new THREE.CylinderGeometry(0.066, 0.072, 0.02, 24);
    this.sharedLiquidGeo = new THREE.CircleGeometry(0.056, 32);
    this.sharedMistGeo = new THREE.CylinderGeometry(0.058, 0.044, 0.065, 24, 1, true);
    this.sharedHaloGeo = new THREE.RingGeometry(0.06, 0.078, 32);

    const radius = 0.54;
    const contactShadowGeo = new THREE.PlaneGeometry(0.165, 0.165);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    for (let i = 0; i < 6; i++) {
      // Slot 0 starts facing +Z (theta = 0 at sin=0, cos=1)
      const theta = (i / 6) * Math.PI * 2;
      const sx = Math.sin(theta) * radius;
      const sz = Math.cos(theta) * radius;

      const root = new THREE.Group();
      root.position.set(sx, 0, sz);
      this.carousel.add(root);

      const shadowDisc = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.0025;
      root.add(shadowDisc);

      const haloMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? "#FFE8A3" : "#B68D4C",
        transparent: true,
        opacity: i === 0 ? 0.78 : 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const haloMesh = new THREE.Mesh(this.sharedHaloGeo, haloMat);
      haloMesh.rotation.x = -Math.PI / 2;
      haloMesh.position.y = 0.004;
      root.add(haloMesh);

      const chaliceRig = new THREE.Group();
      root.add(chaliceRig);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: "#A8793A",
        map: textures.hammeredBronze.map,
        bumpMap: textures.hammeredBronze.bumpMap,
        bumpScale: 0.018,
        roughnessMap: textures.hammeredBronze.roughnessMap,
        metalness: 0.72,
        roughness: 0.34,
        transparent: false,
        opacity: 1.0,
      });
      const bodyMesh = new THREE.Mesh(this.sharedBodyGeo, bodyMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      chaliceRig.add(bodyMesh);

      const bandMat = new THREE.MeshStandardMaterial({
        color: "#4A3118",
        bumpMap: textures.yorubaBandBump,
        bumpScale: 0.018,
        metalness: 0.55,
        roughness: 0.42,
        transparent: false,
        opacity: 1.0,
      });
      const bandMesh = new THREE.Mesh(this.sharedBandGeo, bandMat);
      bandMesh.position.y = 0.156;
      chaliceRig.add(bandMesh);

      const liquidMat = createChaliceLiquidMaterial(false);
      const liquidMesh = new THREE.Mesh(this.sharedLiquidGeo, liquidMat);
      liquidMesh.rotation.x = -Math.PI / 2;
      liquidMesh.position.y = 0.184;
      liquidMesh.visible = false;
      chaliceRig.add(liquidMesh);

      const mistMat = createEncryptedMistMaterial();
      const mistMesh = new THREE.Mesh(this.sharedMistGeo, mistMat);
      mistMesh.position.y = 0.205;
      mistMesh.visible = false;
      chaliceRig.add(mistMesh);

      const lidGroup = new THREE.Group();
      lidGroup.position.y = 0.214;
      const lidMat = new THREE.MeshStandardMaterial({
        map: textures.obsidianSeal.map,
        bumpMap: textures.obsidianSeal.bumpMap,
        bumpScale: 0.014,
        emissiveMap: textures.obsidianSeal.emissiveMap,
        emissive: new THREE.Color("#E8B954"),
        emissiveIntensity: 0.45,
        roughness: 0.52,
        metalness: 0.22,
        transparent: false,
        opacity: 1.0,
      });
      const lidMesh = new THREE.Mesh(this.sharedLidGeo, lidMat);
      lidMesh.castShadow = true;
      lidGroup.add(lidMesh);
      chaliceRig.add(lidGroup);

      this.units.push({
        slotIndex: i,
        root,
        chaliceRig,
        bodyMesh,
        bodyMat,
        bandMat,
        lidGroup,
        lidMat,
        liquidMesh,
        liquidMat,
        mistMesh,
        mistMat,
        haloMat,
        baseSlotPos: new THREE.Vector3(sx, 0, sz),
        state: "SEALED",
        peekedSecret: null,
        lifted: false,
        tiltAngle: 0,
        tiltTarget: 0,
      });
    }

    // Golden X-ray Peek Beam cone above the central active pedestal
    const beamGeo = new THREE.CylinderGeometry(0.03, 0.12, 0.42, 32, 1, true);
    this.peekBeamMat = createPeekBeamMaterial();
    this.peekBeamMesh = new THREE.Mesh(beamGeo, this.peekBeamMat);
    this.peekBeamMesh.position.set(0, 0.26, 0);
    this.peekBeamMesh.visible = false;
    this.group.add(this.peekBeamMesh);

    this.alignSlot(0, false);
  }

  public getActivePedestalWorldPos(): THREE.Vector3 {
    return new THREE.Vector3(0, 0.21, 0);
  }

  public alignSlot(index: number, liftToPedestal: boolean): void {
    const clamped = Math.max(0, Math.min(5, index));
    this.activeIndex = clamped;
    const baseTarget = -(clamped / 6) * Math.PI * 2;
    // Keep target angle continuous with any shuffle spins
    const turns = Math.round((this.targetCarouselAngle - baseTarget) / (Math.PI * 2));
    this.targetCarouselAngle = baseTarget + turns * Math.PI * 2;

    for (const u of this.units) {
      u.lifted = liftToPedestal && u.slotIndex === clamped;
      this.refreshUnitHalo(u);
    }
  }

  public setDecrypting(active: boolean): void {
    this.isDecrypting = active;
    if (active) {
      const u = this.units[this.activeIndex];
      if (u) u.lifted = true;
    }
  }

  public playChamberLoad(venomCount: number, nectarCount: number): void {
    // Reset all 6 chalices to SEALED
    for (const u of this.units) {
      u.state = "SEALED";
      u.peekedSecret = null;
      u.lifted = false;
      u.tiltAngle = 0;
      u.tiltTarget = 0;
      u.lidGroup.visible = true;
      u.lidGroup.position.y = 0.214;
      u.liquidMesh.visible = false;
      u.mistMesh.visible = false;
      u.bodyMat.opacity = 1;
      u.bodyMat.transparent = false;
      u.bandMat.opacity = 1;
      u.bandMat.transparent = false;
      u.lidMat.opacity = 1;
      u.lidMat.transparent = false;
      this.refreshUnitHalo(u);
    }

    // Clear old beads
    while (this.beadGroup.children.length > 0) {
      const c = this.beadGroup.children[0] as THREE.Mesh;
      this.beadGroup.remove(c);
      c.geometry.dispose();
      (c.material as THREE.Material).dispose();
    }
    this.loadBeads = [];

    const total = venomCount + nectarCount;
    const beadGeo = new THREE.SphereGeometry(0.019, 16, 16);
    for (let i = 0; i < total; i++) {
      const isVenom = i < venomCount;
      const mat = new THREE.MeshStandardMaterial({
        color: isVenom ? "#00E676" : "#F5A623",
        emissive: isVenom ? "#00FFA3" : "#FFD166",
        emissiveIntensity: 1.7,
        roughness: 0.25,
      });
      const mesh = new THREE.Mesh(beadGeo.clone(), mat);
      const ang = (i / total) * Math.PI * 2;
      const startPos = new THREE.Vector3(Math.cos(ang) * 0.045, 0.032, 0.25 + Math.sin(ang) * 0.045);
      mesh.position.copy(startPos);
      this.beadGroup.add(mesh);
      this.loadBeads.push({ mesh, targetSlot: i % 6, startPos });
    }
    beadGeo.dispose();

    this.loadBeadTimer = 1.65;
    this.activeIndex = 0;
    // Dramatic 720-degree shuffle rotation
    this.targetCarouselAngle += Math.PI * 4;
    this.spinBoost = 1.0;
  }

  public playPrivatePeek(index: number, isVenom: boolean): void {
    const u = this.units[index];
    if (!u) return;
    u.peekedSecret = isVenom;
    u.lifted = true;
    u.liquidMat.uniforms.uIsVenom.value = isVenom ? 1.0 : 0.0;
    u.liquidMat.uniforms.uRevealFlash.value = 1.0;
    u.liquidMesh.visible = true;
    this.refreshUnitHalo(u);

    this.peekIndex = index;
    this.peekTimer = 3.2;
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
    u.lidGroup.visible = false;
    u.mistMesh.visible = false;
    u.liquidMat.uniforms.uIsVenom.value = isVenom ? 1.0 : 0.0;
    u.liquidMat.uniforms.uRevealFlash.value = 1.25;
    u.liquidMesh.visible = true;

    if (isShatter) {
      u.state = isVenom ? "SHATTERED_VENOM" : "SHATTERED_NECTAR";
      u.tiltTarget = 0;
    } else {
      u.state = isVenom ? "REVEALED_VENOM" : "REVEALED_NECTAR";
      // Tilt chalice toward whoever drinks it
      const drinkerIsPlayer = isOracleActor ? !targetSelf : targetSelf;
      u.tiltTarget = drinkerIsPlayer ? 0.34 : -0.34;
    }
    this.refreshUnitHalo(u);

    const worldPos = new THREE.Vector3();
    u.chaliceRig.getWorldPosition(worldPos);
    const lidOrigin = worldPos.clone().add(new THREE.Vector3(0, 0.21, 0));
    this.particles.burstObsidianShards(lidOrigin);
    this.particles.burstReveal(lidOrigin, isVenom);
  }

  public syncSlotStates(states: ChaliceSlotVisualState[], cursor: number): void {
    for (let i = 0; i < 6; i++) {
      const u = this.units[i];
      if (!u) continue;
      u.state = states[i] ?? "SEALED";
      if (u.state !== "SEALED") {
        u.lidGroup.visible = false;
        u.mistMesh.visible = false;
        u.liquidMesh.visible = true;
        u.liquidMat.uniforms.uIsVenom.value =
          u.state === "REVEALED_VENOM" || u.state === "SHATTERED_VENOM" ? 1.0 : 0.0;
      }
      this.refreshUnitHalo(u);
    }
    this.alignSlot(Math.min(5, cursor), false);
  }

  private refreshUnitHalo(u: ChaliceUnit): void {
    if (u.state === "REVEALED_VENOM" || u.state === "SHATTERED_VENOM") {
      u.haloMat.color.set("#00E676");
      u.haloMat.opacity = 0.22;
      return;
    }
    if (u.state === "REVEALED_NECTAR" || u.state === "SHATTERED_NECTAR") {
      u.haloMat.color.set("#F5A623");
      u.haloMat.opacity = 0.22;
      return;
    }
    if (u.peekedSecret !== null) {
      u.haloMat.color.set(u.peekedSecret ? "#00FFA3" : "#FFD166");
      u.haloMat.opacity = 0.92;
      return;
    }
    if (u.slotIndex === this.activeIndex) {
      u.haloMat.color.set("#FFE8A3");
      u.haloMat.opacity = 0.85;
    } else {
      u.haloMat.color.set("#B68D4C");
      u.haloMat.opacity = 0.25;
    }
  }

  public update(dt: number, time: number): void {
    // Carousel damping
    const rotLambda = this.spinBoost > 0.05 ? 2.4 : 5.2;
    this.carouselAngle += (this.targetCarouselAngle - this.carouselAngle) * (1 - Math.exp(-rotLambda * dt));
    this.carousel.rotation.y = this.carouselAngle;
    this.spinBoost = Math.max(0, this.spinBoost - dt * 0.55);

    // Bead loading animation
    if (this.loadBeadTimer > 0) {
      this.loadBeadTimer = Math.max(0, this.loadBeadTimer - dt);
      const progress = 1 - this.loadBeadTimer / 1.65;
      for (const b of this.loadBeads) {
        if (progress < 0.45) {
          b.mesh.position.y = b.startPos.y + Math.sin(time * 8 + b.targetSlot) * 0.004;
        } else {
          const arcT = Math.min(1, (progress - 0.45) / 0.5);
          const u = this.units[b.targetSlot];
          const dest = new THREE.Vector3();
          u.chaliceRig.getWorldPosition(dest);
          dest.y += 0.22;
          b.mesh.position.lerpVectors(b.startPos, dest, arcT);
          b.mesh.position.y += Math.sin(arcT * Math.PI) * 0.16;
          b.mesh.scale.setScalar(1 - arcT * 0.7);
        }
      }
      if (this.loadBeadTimer === 0) {
        for (const b of this.loadBeads) {
          this.beadGroup.remove(b.mesh);
          b.mesh.geometry.dispose();
          (b.mesh.material as THREE.Material).dispose();
        }
        this.loadBeads = [];
      }
    }

    // Private X-ray Peek Beam animation
    if (this.peekTimer > 0) {
      this.peekTimer = Math.max(0, this.peekTimer - dt);
      this.peekBeamMat.uniforms.uTime.value = time;
      const fade = this.peekTimer < 0.4 ? this.peekTimer / 0.4 : 1.0;
      this.peekBeamMat.uniforms.uOpacity.value = 0.85 * fade;

      const u = this.units[this.peekIndex];
      if (u) {
        const worldPos = new THREE.Vector3();
        u.chaliceRig.getWorldPosition(worldPos);
        this.peekBeamMesh.position.set(worldPos.x, worldPos.y + 0.24, worldPos.z);

        const xrayOpacity = this.peekTimer > 0.35 ? 0.22 : 0.22 + (1 - this.peekTimer / 0.35) * 0.78;
        u.bodyMat.transparent = xrayOpacity < 0.99;
        u.bodyMat.opacity = xrayOpacity;
        u.bandMat.transparent = xrayOpacity < 0.99;
        u.bandMat.opacity = xrayOpacity;
        u.lidMat.transparent = xrayOpacity < 0.99;
        u.lidMat.opacity = xrayOpacity;

        if (this.peekTimer === 0) {
          this.peekBeamMesh.visible = false;
          if (u.state === "SEALED") {
            u.liquidMesh.visible = false;
          }
          u.bodyMat.transparent = false;
          u.bodyMat.opacity = 1;
          u.bandMat.transparent = false;
          u.bandMat.opacity = 1;
          u.lidMat.transparent = false;
          u.lidMat.opacity = 1;
          u.lifted = false;
        }
      }
    }

    // Per-chalice lifting, tilting & shader updates
    for (const u of this.units) {
      // If lifted onto the center pedestal, counter-offset root position inside carousel local space
      let targetLocalX = 0;
      let targetLocalY = 0;
      let targetLocalZ = 0;

      if (u.lifted) {
        // World origin (0, 0.025, 0) transformed into root's local frame (root sits at baseSlotPos in carousel)
        targetLocalX = -u.baseSlotPos.x;
        targetLocalY = 0.028;
        targetLocalZ = -u.baseSlotPos.z;
      }

      const damp = 1 - Math.exp(-6.5 * dt);
      u.chaliceRig.position.x += (targetLocalX - u.chaliceRig.position.x) * damp;
      u.chaliceRig.position.y += (targetLocalY - u.chaliceRig.position.y) * damp;
      u.chaliceRig.position.z += (targetLocalZ - u.chaliceRig.position.z) * damp;

      u.tiltAngle += (u.tiltTarget - u.tiltAngle) * damp;
      u.chaliceRig.rotation.x = u.tiltAngle;

      // Update shaders (keep sealed mist hidden at rest so chalices stay razor-sharp, show only during decrypt)
      const dec = this.isDecrypting && u.slotIndex === this.activeIndex ? 1.0 : 0.0;
      u.mistMat.uniforms.uTime.value = time + u.slotIndex * 1.7;
      u.mistMat.uniforms.uHover.value = 0.0;
      u.mistMat.uniforms.uDecrypting.value += (dec - u.mistMat.uniforms.uDecrypting.value) * damp;
      u.mistMesh.visible = u.state === "SEALED" && u.mistMat.uniforms.uDecrypting.value > 0.05;

      if (this.isDecrypting && u.slotIndex === this.activeIndex && u.lidGroup.visible) {
        u.lidMat.emissiveIntensity = 1.45 + Math.sin(time * 16) * 0.45;
        u.lidGroup.position.x = Math.sin(time * 42) * 0.0022;
        u.lidGroup.position.z = Math.cos(time * 37) * 0.0022;
      } else {
        u.lidMat.emissiveIntensity = u.slotIndex === this.activeIndex ? 0.65 : 0.35;
        u.lidGroup.position.x = 0;
        u.lidGroup.position.z = 0;
      }

      u.liquidMat.uniforms.uTime.value = time;
      u.liquidMat.uniforms.uRevealFlash.value = Math.max(0, u.liquidMat.uniforms.uRevealFlash.value - dt * 1.1);
    }
  }

  public dispose(): void {
    this.sharedBodyGeo.dispose();
    this.sharedBandGeo.dispose();
    this.sharedLidGeo.dispose();
    this.sharedLiquidGeo.dispose();
    this.sharedMistGeo.dispose();
    this.sharedHaloGeo.dispose();
    this.peekBeamMesh.geometry.dispose();
    this.peekBeamMat.dispose();
    for (const u of this.units) {
      u.bodyMat.dispose();
      u.bandMat.dispose();
      u.lidMat.dispose();
      u.liquidMat.dispose();
      u.mistMat.dispose();
      u.haloMat.dispose();
    }
  }
}
