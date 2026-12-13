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
  pedestalGroup: THREE.Group;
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

// Sculpted royal Benin-bronze ritual vessel profile (bold, razor-sharp silhouette)
const CHALICE_PROFILE: Array<[number, number]> = [
  [0.0, 0.0],
  [0.068, 0.0],
  [0.072, 0.014],
  [0.048, 0.028],
  [0.023, 0.048],
  [0.038, 0.082],
  [0.022, 0.112],
  [0.032, 0.132],
  [0.074, 0.172],
  [0.084, 0.228],
  [0.092, 0.268],
  [0.084, 0.275],
  [0.075, 0.268],
  [0.066, 0.184],
  [0.0, 0.155],
];

const PEDESTAL_HEIGHT = 0.22;
const RING_RADIUS = 0.72;

export class ChaliceCarouselRig {
  public readonly group = new THREE.Group();

  private readonly carousel = new THREE.Group();
  private readonly units: ChaliceUnit[] = [];
  private readonly peekBeamMesh: THREE.Mesh;
  private readonly peekBeamMat: THREE.ShaderMaterial;
  private readonly beadGroup = new THREE.Group();

  private readonly sharedPedestalGeo: THREE.CylinderGeometry;
  private readonly sharedPedestalTrimGeo: THREE.TorusGeometry;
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
    this.group.name = "ImpluviumChalicePedestals";
    this.carousel.position.set(0, 0, 0);
    this.group.add(this.carousel);
    this.group.add(this.beadGroup);

    // Shared Wet Basalt Pedestal + Hero Benin-Bronze Chalice Geometries
    this.sharedPedestalGeo = new THREE.CylinderGeometry(0.115, 0.145, PEDESTAL_HEIGHT + 0.16, 8);
    this.sharedPedestalTrimGeo = new THREE.TorusGeometry(0.116, 0.008, 10, 32);
    this.sharedBodyGeo = new THREE.LatheGeometry(
      CHALICE_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
      48,
    );
    this.sharedBandGeo = new THREE.CylinderGeometry(0.081, 0.077, 0.036, 36, 1, true);
    this.sharedLidGeo = new THREE.CylinderGeometry(0.086, 0.094, 0.026, 24);
    this.sharedLiquidGeo = new THREE.CircleGeometry(0.074, 32);
    this.sharedMistGeo = new THREE.CylinderGeometry(0.076, 0.058, 0.085, 24, 1, true);
    this.sharedHaloGeo = new THREE.RingGeometry(0.145, 0.175, 36);

    const wetPedestalMat = new THREE.MeshPhysicalMaterial({
      color: "#323740",
      map: textures.wetBasalt,
      bumpMap: textures.wetBasalt,
      bumpScale: 0.02,
      roughness: 0.18,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.25,
    });

    const trimBronzeMat = new THREE.MeshStandardMaterial({
      color: "#E8BC64",
      map: textures.beninBronzePhoto,
      metalness: 0.86,
      roughness: 0.24,
    });

    for (let i = 0; i < 6; i++) {
      // Slot 0 starts facing +Z toward the viewer
      const theta = (i / 6) * Math.PI * 2;
      const sx = Math.sin(theta) * RING_RADIUS;
      const sz = Math.cos(theta) * RING_RADIUS;

      const root = new THREE.Group();
      root.position.set(sx, 0, sz);
      this.carousel.add(root);

      // Glowing water ripple halo right at the mirror surface around the basalt pedestal
      const haloMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? "#FFE8A3" : "#7B92B4",
        transparent: true,
        opacity: i === 0 ? 0.85 : 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const haloMesh = new THREE.Mesh(this.sharedHaloGeo, haloMat);
      haloMesh.rotation.x = -Math.PI / 2;
      haloMesh.position.y = 0.005;
      root.add(haloMesh);

      // Wet basalt stone pedestal that rises out of the water
      const pedestalGroup = new THREE.Group();
      root.add(pedestalGroup);

      const pedMesh = new THREE.Mesh(this.sharedPedestalGeo, wetPedestalMat);
      pedMesh.position.y = (PEDESTAL_HEIGHT - 0.16) * 0.5;
      pedMesh.rotation.y = Math.PI / 8;
      pedMesh.castShadow = true;
      pedMesh.receiveShadow = true;
      pedestalGroup.add(pedMesh);

      const trimMesh = new THREE.Mesh(this.sharedPedestalTrimGeo, trimBronzeMat);
      trimMesh.rotation.x = Math.PI / 2;
      trimMesh.position.y = PEDESTAL_HEIGHT - 0.006;
      pedestalGroup.add(trimMesh);

      // Hero hammered Benin-bronze chalice atop the basalt pedestal
      const chaliceRig = new THREE.Group();
      chaliceRig.position.y = PEDESTAL_HEIGHT;
      pedestalGroup.add(chaliceRig);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: "#F0C878",
        map: textures.beninBronzePhoto,
        bumpMap: textures.beninBronzePhoto,
        bumpScale: 0.02,
        roughnessMap: textures.hammeredBronze.roughnessMap,
        metalness: 0.85,
        roughness: 0.24,
        transparent: false,
        opacity: 1.0,
      });
      const bodyMesh = new THREE.Mesh(this.sharedBodyGeo, bodyMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      chaliceRig.add(bodyMesh);

      const bandMat = new THREE.MeshStandardMaterial({
        color: "#5C3918",
        bumpMap: textures.yorubaBandBump,
        bumpScale: 0.02,
        metalness: 0.65,
        roughness: 0.35,
        transparent: false,
        opacity: 1.0,
      });
      const bandMesh = new THREE.Mesh(this.sharedBandGeo, bandMat);
      bandMesh.position.y = 0.205;
      chaliceRig.add(bandMesh);

      const liquidMat = createChaliceLiquidMaterial(false);
      const liquidMesh = new THREE.Mesh(this.sharedLiquidGeo, liquidMat);
      liquidMesh.rotation.x = -Math.PI / 2;
      liquidMesh.position.y = 0.242;
      liquidMesh.visible = false;
      chaliceRig.add(liquidMesh);

      const mistMat = createEncryptedMistMaterial();
      const mistMesh = new THREE.Mesh(this.sharedMistGeo, mistMat);
      mistMesh.position.y = 0.27;
      mistMesh.visible = false;
      chaliceRig.add(mistMesh);

      // Crimson-black obsidian wax seal lid with glowing Odù strokes
      const lidGroup = new THREE.Group();
      lidGroup.position.y = 0.28;
      const lidMat = new THREE.MeshStandardMaterial({
        color: "#5B1418",
        map: textures.obsidianSeal.map,
        bumpMap: textures.obsidianSeal.bumpMap,
        bumpScale: 0.016,
        emissiveMap: textures.obsidianSeal.emissiveMap,
        emissive: new THREE.Color("#F5C156"),
        emissiveIntensity: 0.72,
        roughness: 0.36,
        metalness: 0.24,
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
        pedestalGroup,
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

    // Golden X-ray Peek Beam cone descending onto the raised active chalice
    const beamGeo = new THREE.CylinderGeometry(0.045, 0.16, 0.62, 32, 1, true);
    this.peekBeamMat = createPeekBeamMaterial();
    this.peekBeamMesh = new THREE.Mesh(beamGeo, this.peekBeamMat);
    this.peekBeamMesh.position.set(0, 0.56, RING_RADIUS);
    this.peekBeamMesh.visible = false;
    this.group.add(this.peekBeamMesh);

    this.alignSlot(0, false);
  }

  public getActivePedestalWorldPos(): THREE.Vector3 {
    const u = this.units[this.activeIndex];
    if (u) {
      const wp = new THREE.Vector3();
      u.chaliceRig.getWorldPosition(wp);
      wp.y += 0.22;
      return wp;
    }
    return new THREE.Vector3(0, 0.45, RING_RADIUS);
  }

  public alignSlot(index: number, liftToPedestal: boolean): void {
    const clamped = Math.max(0, Math.min(5, index));
    this.activeIndex = clamped;
    const baseTarget = -(clamped / 6) * Math.PI * 2;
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
    for (const u of this.units) {
      u.state = "SEALED";
      u.peekedSecret = null;
      u.lifted = false;
      u.tiltAngle = 0;
      u.tiltTarget = 0;
      u.lidGroup.visible = true;
      u.lidGroup.position.y = 0.28;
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

    while (this.beadGroup.children.length > 0) {
      const c = this.beadGroup.children[0] as THREE.Mesh;
      this.beadGroup.remove(c);
      c.geometry.dispose();
      (c.material as THREE.Material).dispose();
    }
    this.loadBeads = [];

    const total = venomCount + nectarCount;
    const beadGeo = new THREE.SphereGeometry(0.024, 16, 16);
    for (let i = 0; i < total; i++) {
      const isVenom = i < venomCount;
      const mat = new THREE.MeshStandardMaterial({
        color: isVenom ? "#00E676" : "#F5A623",
        emissive: isVenom ? "#00FFA3" : "#FFD166",
        emissiveIntensity: 1.8,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(beadGeo.clone(), mat);
      const ang = (i / total) * Math.PI * 2;
      const startPos = new THREE.Vector3(Math.cos(ang) * 0.12, 0.58, Math.sin(ang) * 0.12);
      mesh.position.copy(startPos);
      this.beadGroup.add(mesh);
      this.loadBeads.push({ mesh, targetSlot: i % 6, startPos });
    }
    beadGeo.dispose();

    this.loadBeadTimer = 1.65;
    this.activeIndex = 0;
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
      const drinkerIsPlayer = isOracleActor ? !targetSelf : targetSelf;
      u.tiltTarget = drinkerIsPlayer ? 0.34 : -0.34;
    }
    this.refreshUnitHalo(u);

    const worldPos = new THREE.Vector3();
    u.chaliceRig.getWorldPosition(worldPos);
    const lidOrigin = worldPos.clone().add(new THREE.Vector3(0, 0.28, 0));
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
      u.haloMat.opacity = 0.25;
      return;
    }
    if (u.state === "REVEALED_NECTAR" || u.state === "SHATTERED_NECTAR") {
      u.haloMat.color.set("#F5A623");
      u.haloMat.opacity = 0.25;
      return;
    }
    if (u.peekedSecret !== null) {
      u.haloMat.color.set(u.peekedSecret ? "#00FFA3" : "#FFD166");
      u.haloMat.opacity = 0.95;
      return;
    }
    if (u.slotIndex === this.activeIndex) {
      u.haloMat.color.set("#FFE8A3");
      u.haloMat.opacity = 0.88;
    } else {
      u.haloMat.color.set("#7B92B4");
      u.haloMat.opacity = 0.26;
    }
  }

  public update(dt: number, time: number): void {
    const rotLambda = this.spinBoost > 0.05 ? 2.4 : 5.2;
    this.carouselAngle += (this.targetCarouselAngle - this.carouselAngle) * (1 - Math.exp(-rotLambda * dt));
    this.carousel.rotation.y = this.carouselAngle;
    this.spinBoost = Math.max(0, this.spinBoost - dt * 0.55);

    // Bead drop animation into the 6 water-pedestal chalices
    if (this.loadBeadTimer > 0) {
      this.loadBeadTimer = Math.max(0, this.loadBeadTimer - dt);
      const progress = 1 - this.loadBeadTimer / 1.65;
      for (const b of this.loadBeads) {
        if (progress < 0.4) {
          b.mesh.position.y = b.startPos.y + Math.sin(time * 8 + b.targetSlot) * 0.012;
        } else {
          const arcT = Math.min(1, (progress - 0.4) / 0.55);
          const u = this.units[b.targetSlot];
          const dest = new THREE.Vector3();
          u.chaliceRig.getWorldPosition(dest);
          dest.y += 0.29;
          b.mesh.position.lerpVectors(b.startPos, dest, arcT);
          b.mesh.position.y += Math.sin(arcT * Math.PI) * 0.18;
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
        this.peekBeamMesh.position.set(worldPos.x, worldPos.y + 0.3, worldPos.z);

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

    // Per-pedestal elevation out of the mirror pool + chalice tilt & shader updates
    const damp = 1 - Math.exp(-6.0 * dt);
    for (const u of this.units) {
      const isActive = u.slotIndex === this.activeIndex;
      const spinDip = this.spinBoost > 0.05 ? -0.05 * Math.sin(time * 5 + u.slotIndex) : 0;
      const targetPedY = u.lifted ? 0.16 : isActive ? 0.08 : 0.0;
      u.pedestalGroup.position.y += (targetPedY + spinDip - u.pedestalGroup.position.y) * damp;

      u.tiltAngle += (u.tiltTarget - u.tiltAngle) * damp;
      u.chaliceRig.rotation.x = u.tiltAngle;

      const dec = this.isDecrypting && isActive ? 1.0 : 0.0;
      u.mistMat.uniforms.uTime.value = time + u.slotIndex * 1.7;
      u.mistMat.uniforms.uHover.value = 0.0;
      u.mistMat.uniforms.uDecrypting.value += (dec - u.mistMat.uniforms.uDecrypting.value) * damp;
      u.mistMesh.visible = u.state === "SEALED" && u.mistMat.uniforms.uDecrypting.value > 0.05;

      if (this.isDecrypting && isActive && u.lidGroup.visible) {
        u.lidMat.emissiveIntensity = 1.65 + Math.sin(time * 16) * 0.45;
        u.lidGroup.position.x = Math.sin(time * 42) * 0.003;
        u.lidGroup.position.z = Math.cos(time * 37) * 0.003;
      } else {
        u.lidMat.emissiveIntensity = isActive ? 0.85 : 0.45;
        u.lidGroup.position.x = 0;
        u.lidGroup.position.z = 0;
      }

      u.liquidMat.uniforms.uTime.value = time;
      u.liquidMat.uniforms.uRevealFlash.value = Math.max(0, u.liquidMat.uniforms.uRevealFlash.value - dt * 1.1);
    }
  }

  public dispose(): void {
    this.sharedPedestalGeo.dispose();
    this.sharedPedestalTrimGeo.dispose();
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
