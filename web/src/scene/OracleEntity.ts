import * as THREE from "three";
import type { SanctumTextureLibrary } from "./ProceduralTextures";
import { createFlameMaterial } from "./Shaders";
import type { ParticleSystem } from "./ParticleSystem";

export type OracleMood = "IDLE" | "THINKING" | "VENOM_HIT" | "PLAYER_HIT" | "DEFEATED";

interface FitilaLampUnit {
  flameMesh: THREE.Mesh;
  flameMat: THREE.ShaderMaterial;
  oilMat: THREE.MeshStandardMaterial;
  worldTip: THREE.Vector3;
  lit: boolean;
  intensity: number;
}

function buildSculptedFaceGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(0.32, 0.36, 28, 28);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / 0.16;
    const ny = y / 0.18;
    const r2 = nx * nx + ny * ny;
    // Convex skull/mask dome + subtle nose ridge prominence
    const dome = Math.max(0, 1 - r2 * 0.65);
    const zCurve = Math.cos(nx * 1.15) * Math.cos(ny * 0.95) * 0.085 * dome;
    const noseRidge = Math.exp(-nx * nx * 24) * Math.exp(-(ny + 0.05) * (ny + 0.05) * 8) * 0.022;
    pos.setZ(i, zCurve + noseRidge);
  }
  geo.computeVertexNormals();
  return geo;
}

export class OracleAndCandlesRig {
  public readonly group = new THREE.Group();

  private readonly oracleGroup = new THREE.Group();
  private readonly maskGroup = new THREE.Group();
  private readonly eyeMat: THREE.MeshBasicMaterial;
  private readonly leftHand: THREE.Group;
  private readonly rightHand: THREE.Group;

  private readonly playerLamps: FitilaLampUnit[] = [];
  private readonly oracleLamps: FitilaLampUnit[] = [];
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
    this.group.name = "OracleAndFitilaLamps";

    // 1. Seated Masked Oracle across table at (0, 0.02, -1.26m)
    this.oracleGroup.position.set(0, 0.02, -1.26);
    this.group.add(this.oracleGroup);

    const robeMat = new THREE.MeshStandardMaterial({
      color: "#7E8394",
      map: textures.asoOkeCloth,
      bumpMap: textures.asoOkeCloth,
      bumpScale: 0.01,
      roughness: 0.94,
      metalness: 0.03,
    });

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: "#B4833E",
      map: textures.hammeredBronze.map,
      bumpMap: textures.hammeredBronze.bumpMap,
      bumpScale: 0.014,
      roughnessMap: textures.hammeredBronze.roughnessMap,
      metalness: 0.72,
      roughness: 0.3,
    });

    // Draped Aso-Oke ceremonial torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 0.78, 24), robeMat);
    torso.position.y = 0.06;
    torso.scale.set(1.18, 1.0, 0.85);
    torso.castShadow = true;
    this.oracleGroup.add(torso);

    // Layered woven shoulder shawl wraps (matching concept art draped scarf)
    const shawl1 = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.075, 14, 28), robeMat);
    shawl1.rotation.x = Math.PI / 2 - 0.25;
    shawl1.position.set(0, 0.34, 0.03);
    shawl1.scale.set(1.25, 0.95, 0.9);
    shawl1.castShadow = true;
    this.oracleGroup.add(shawl1);

    const shawl2 = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.055, 12, 24), robeMat);
    shawl2.rotation.x = Math.PI / 2 - 0.15;
    shawl2.position.set(0, 0.41, 0.04);
    shawl2.scale.set(1.18, 0.9, 0.85);
    this.oracleGroup.add(shawl2);

    // Sculpted Benin/Ife Ancestral Mask Group
    this.maskGroup.position.set(0, 0.62, 0.09);
    this.oracleGroup.add(this.maskGroup);

    // Dark obsidian/ebony skull backing so mask edges blend cleanly into shadow
    const backingHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 24, 20),
      new THREE.MeshStandardMaterial({ color: "#0B090C", roughness: 0.8 }),
    );
    backingHead.scale.set(0.84, 1.08, 0.82);
    backingHead.position.set(0, 0.01, -0.02);
    this.maskGroup.add(backingHead);

    // Photorealistic Benin/Ife sculpted 3D mask shell
    const maskFaceGeo = buildSculptedFaceGeometry();
    const maskMat = new THREE.MeshStandardMaterial({
      map: textures.beninMask,
      bumpMap: textures.beninMask,
      bumpScale: 0.022,
      roughness: 0.44,
      metalness: 0.22,
      alphaMap: textures.contactShadow, // smooth radial fade of pure black background corners
      transparent: true,
      alphaTest: 0.05,
    });
    const maskMesh = new THREE.Mesh(maskFaceGeo, maskMat);
    maskMesh.position.set(0, 0.01, 0.035);
    maskMesh.castShadow = true;
    this.maskGroup.add(maskMesh);

    // Subtle smoldering inner eye slits aligned inside the mask eye sockets
    const eyeGeo = new THREE.PlaneGeometry(0.03, 0.0085);
    this.eyeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#FFB347").multiplyScalar(1.2),
      transparent: true,
      opacity: 0.72,
    });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, this.eyeMat);
      eye.position.set(side * 0.04, 0.032, 0.114);
      eye.rotation.z = side * -0.08;
      this.maskGroup.add(eye);
    }

    // Natural dark bronze/ebony hands resting at the back table edge
    const darkSkinMat = new THREE.MeshStandardMaterial({ color: "#281A14", roughness: 0.65, metalness: 0.1 });
    const buildHand = (side: number): THREE.Group => {
      const h = new THREE.Group();
      h.position.set(side * 0.34, 0.06, 0.38);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 0.18, 12), robeMat);
      sleeve.rotation.x = Math.PI / 2 - 0.18;
      sleeve.position.z = -0.09;
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.022, 0.075), darkSkinMat);
      const bangle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.007, 8, 16), bronzeMat);
      bangle.position.z = -0.04;
      h.add(sleeve, palm, bangle);
      for (let f = -1; f <= 1; f++) {
        const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.055, 8), darkSkinMat);
        finger.rotation.x = Math.PI / 2;
        finger.position.set(f * 0.017, -0.003, 0.055);
        h.add(finger);
      }
      this.oracleGroup.add(h);
      return h;
    };

    this.leftHand = buildHand(-1);
    this.rightHand = buildHand(1);

    // 2. Six Clay Terracotta Fitila Palm-Oil Lamps (3 Player front-left, 3 Oracle back-right)
    const playerCoords: Array<[number, number]> = [
      [-0.78, 0.36],
      [-0.69, 0.50],
      [-0.56, 0.62],
    ];
    const oracleCoords: Array<[number, number]> = [
      [0.56, -0.62],
      [0.69, -0.50],
      [0.78, -0.36],
    ];

    const clayMat = new THREE.MeshStandardMaterial({
      color: "#7E3C26",
      bumpMap: textures.terracottaWall,
      bumpScale: 0.008,
      roughness: 0.88,
      metalness: 0.04,
    });
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const fitilaProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.03, 0.0),
      new THREE.Vector2(0.052, 0.014),
      new THREE.Vector2(0.056, 0.028),
      new THREE.Vector2(0.049, 0.029),
      new THREE.Vector2(0.042, 0.014),
      new THREE.Vector2(0.0, 0.01),
    ];
    const bowlGeo = new THREE.LatheGeometry(fitilaProfile, 22);
    const oilGeo = new THREE.CircleGeometry(0.044, 20);
    const shadowGeo = new THREE.PlaneGeometry(0.14, 0.14);

    playerCoords.forEach(([x, z], idx) => {
      const lamp = this.createFitilaLamp(x, z, idx * 1.4, bowlGeo, oilGeo, shadowGeo, clayMat, shadowMat);
      this.playerLamps.push(lamp);
      this.allFlameOrigins.push(lamp.worldTip);
    });
    oracleCoords.forEach(([x, z], idx) => {
      const lamp = this.createFitilaLamp(x, z, idx * 1.9 + 3.7, bowlGeo, oilGeo, shadowGeo, clayMat, shadowMat);
      this.oracleLamps.push(lamp);
      this.allFlameOrigins.push(lamp.worldTip);
    });
  }

  private createFitilaLamp(
    x: number,
    z: number,
    seed: number,
    bowlGeo: THREE.LatheGeometry,
    oilGeo: THREE.CircleGeometry,
    shadowGeo: THREE.PlaneGeometry,
    clayMat: THREE.Material,
    shadowMat: THREE.Material,
  ): FitilaLampUnit {
    const lGroup = new THREE.Group();
    lGroup.position.set(x, 0.001, z);
    this.group.add(lGroup);

    const shad = new THREE.Mesh(shadowGeo, shadowMat);
    shad.rotation.x = -Math.PI / 2;
    shad.position.y = 0.001;
    lGroup.add(shad);

    const bowl = new THREE.Mesh(bowlGeo, clayMat);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    lGroup.add(bowl);

    const oilMat = new THREE.MeshStandardMaterial({
      color: "#C46210",
      emissive: "#B34B00",
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.05,
    });
    const oil = new THREE.Mesh(oilGeo, oilMat);
    oil.rotation.x = -Math.PI / 2;
    oil.position.y = 0.021;
    lGroup.add(oil);

    // Pinched wick sitting at inner lip
    const wick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.003, 0.004, 0.016, 8),
      new THREE.MeshStandardMaterial({ color: "#1A120E", roughness: 0.9 }),
    );
    wick.position.set(0.022, 0.026, 0);
    wick.rotation.z = -0.35;
    lGroup.add(wick);

    const flameGeo = new THREE.ConeGeometry(0.013, 0.044, 10, 4, true);
    flameGeo.translate(0, 0.022, 0);
    const flameMat = createFlameMaterial(seed);
    const flameMesh = new THREE.Mesh(flameGeo, flameMat);
    flameMesh.position.set(0.025, 0.029, 0);
    lGroup.add(flameMesh);

    return {
      flameMesh,
      flameMat,
      oilMat,
      worldTip: new THREE.Vector3(x + 0.025, 0.055, z),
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

  private syncLamps(list: FitilaLampUnit[], nextHp: number, prevHp: number): void {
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

    const breathY = reducedMotion ? 0 : Math.sin(time * 1.45) * 0.012;
    this.recoil = Math.max(0, this.recoil - dt * 1.8);
    this.maskGroup.position.y = 0.62 + breathY;
    this.maskGroup.rotation.x = this.mood === "THINKING" ? 0.1 : -this.recoil * 0.32;
    this.maskGroup.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.6) * 0.05;

    let eyeHex = "#FFB347";
    let eyeGain = 1.1;
    let eyeOpacity = 0.55;
    if (this.mood === "THINKING") {
      eyeHex = "#FFE8A3";
      eyeGain = 1.85;
      eyeOpacity = 0.85;
    } else if (this.mood === "VENOM_HIT") {
      eyeHex = "#00FFA3";
      eyeGain = 2.4;
      eyeOpacity = 0.95;
    } else if (this.mood === "PLAYER_HIT") {
      eyeHex = "#FF2A3B";
      eyeGain = 2.0;
      eyeOpacity = 0.9;
    } else if (this.mood === "DEFEATED") {
      eyeHex = "#2A1E18";
      eyeGain = 0.25;
      eyeOpacity = 0.15;
    }
    this.eyeMat.color.set(eyeHex).multiplyScalar(eyeGain);
    this.eyeMat.opacity = eyeOpacity;

    // Hands reach onto table on Oracle's turn
    this.handReach += (this.handReachTarget - this.handReach) * (1 - Math.exp(-5.0 * dt));
    const hover = reducedMotion ? 0 : Math.sin(time * 1.9) * 0.008;
    this.leftHand.position.y = 0.06 + hover;
    this.rightHand.position.y = 0.06 - hover + this.handReach * 0.14;
    this.rightHand.position.z = 0.38 + this.handReach * 0.48;
    this.rightHand.position.x = 0.34 - this.handReach * 0.32;

    const updateLamp = (l: FitilaLampUnit) => {
      const target = l.lit ? 1.0 : 0.0;
      l.intensity += (target - l.intensity) * (1 - Math.exp(-10 * dt));
      l.flameMesh.visible = l.intensity > 0.02;
      l.flameMat.uniforms.uTime.value = reducedMotion ? 0 : time;
      l.flameMat.uniforms.uIntensity.value = l.intensity;
      l.oilMat.emissiveIntensity = 0.45 * l.intensity;
    };
    this.playerLamps.forEach(updateLamp);
    this.oracleLamps.forEach(updateLamp);
  }

  public dispose(): void {
    this.eyeMat.dispose();
  }
}
