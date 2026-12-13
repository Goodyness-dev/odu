import * as THREE from "three";
import type { SanctumTextureLibrary } from "./ProceduralTextures";
import { createChaliceLiquidMaterial } from "./Shaders";

export type ArtifactId = "oraclesEye" | "shatter" | "bloodOath" | "antidote";

export interface ArtifactInventoryCounts {
  oraclesEye: number;
  shatter: number;
  bloodOath: number;
  antidote: number;
}

interface ArtifactSlot {
  id: ArtifactId;
  root: THREE.Group;
  modelGroup: THREE.Group;
  socketRingMat: THREE.MeshBasicMaterial;
  baseY: number;
  hoverAmt: number;
  enabled: boolean;
}

export class ArtifactsTrayRig {
  public readonly group = new THREE.Group();
  public readonly interactables: THREE.Object3D[] = [];

  private readonly slots: ArtifactSlot[] = [];
  private readonly vialLiquidMat: THREE.ShaderMaterial;
  private hoveredId: ArtifactId | null = null;

  constructor(textures: SanctumTextureLibrary) {
    this.group.name = "ImpluviumArtifactAltar";
    // Rest the 4 hero artifacts on the raised wet-basalt foreground viewing altar
    this.group.position.set(0, 0.114, 1.22);
    this.group.scale.setScalar(1.35);

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: "#ECC06A",
      map: textures.beninBronzePhoto,
      bumpMap: textures.beninBronzePhoto,
      bumpScale: 0.014,
      roughnessMap: textures.hammeredBronze.roughnessMap,
      metalness: 0.84,
      roughness: 0.24,
    });

    const woodMat = new THREE.MeshStandardMaterial({
      color: "#4A2C1A",
      map: textures.irokoWood.map,
      bumpMap: textures.irokoWood.bumpMap,
      bumpScale: 0.012,
      roughness: 0.62,
      metalness: 0.06,
    });

    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });

    this.vialLiquidMat = createChaliceLiquidMaterial(false);

    const defs: Array<{ id: ArtifactId; x: number; build: () => THREE.Group }> = [
      {
        id: "oraclesEye",
        x: -0.22,
        build: () => {
          // Flat ornate brass magnifying lens with side lugs
          const g = new THREE.Group();
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.007, 12, 32), bronzeMat);
          rim.rotation.x = Math.PI / 2;
          const lens = new THREE.Mesh(
            new THREE.CylinderGeometry(0.04, 0.04, 0.008, 28),
            new THREE.MeshPhysicalMaterial({
              color: "#FFF4D6",
              emissive: "#FFB300",
              emissiveIntensity: 0.16,
              roughness: 0.08,
              metalness: 0.05,
              transmission: 0.68,
              thickness: 0.04,
            }),
          );
          const lugL = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.02, 10), bronzeMat);
          lugL.rotation.z = Math.PI / 2;
          lugL.position.x = -0.052;
          const lugR = lugL.clone();
          lugR.position.x = 0.052;
          const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.048, 12), bronzeMat);
          handle.rotation.x = Math.PI / 2;
          handle.rotation.z = -0.4;
          handle.position.set(0.025, 0, 0.058);
          g.add(rim, lens, lugL, lugR, handle);
          g.position.y = 0.008;
          return g;
        },
      },
      {
        id: "shatter",
        x: -0.06,
        build: () => {
          // Flaked black obsidian leaf dagger with cord-wrapped handle resting on cloth
          const g = new THREE.Group();
          const blade = new THREE.Mesh(
            new THREE.ConeGeometry(0.02, 0.105, 4),
            new THREE.MeshStandardMaterial({
              color: "#111015",
              roughness: 0.18,
              metalness: 0.55,
            }),
          );
          blade.scale.set(0.45, 1.0, 1.0);
          blade.rotation.z = Math.PI / 2;
          blade.position.x = -0.02;
          const guard = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.018, 0.036), bronzeMat);
          guard.position.x = 0.032;
          const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.052, 12), woodMat);
          grip.rotation.z = Math.PI / 2;
          grip.position.x = 0.06;
          g.add(blade, guard, grip);
          g.position.y = 0.01;
          g.rotation.y = -0.35;
          return g;
        },
      },
      {
        id: "bloodOath",
        x: 0.09,
        build: () => {
          // Crimson wax seal + turned brass handle resting beside it
          const g = new THREE.Group();
          const wax = new THREE.Mesh(
            new THREE.CylinderGeometry(0.031, 0.034, 0.011, 24),
            new THREE.MeshStandardMaterial({
              color: "#A80D1B",
              emissive: "#8A0A14",
              emissiveIntensity: 0.42,
              roughness: 0.36,
            }),
          );
          wax.position.set(-0.012, 0.006, 0.01);
          const stampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.018, 16), bronzeMat);
          stampBase.rotation.z = 1.25;
          stampBase.position.set(0.022, 0.016, -0.01);
          const stampHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.048, 14), woodMat);
          stampHandle.rotation.z = 1.25;
          stampHandle.position.set(0.048, 0.026, -0.018);
          g.add(wax, stampBase, stampHandle);
          g.position.y = 0.003;
          return g;
        },
      },
      {
        id: "antidote",
        x: 0.22,
        build: () => {
          // Upright corked apothecary glass bottle filled with golden amber elixir
          const g = new THREE.Group();
          const glass = new THREE.Mesh(
            new THREE.CylinderGeometry(0.022, 0.026, 0.068, 16),
            new THREE.MeshPhysicalMaterial({
              color: "#FFF1D0",
              roughness: 0.12,
              transparent: true,
              opacity: 0.48,
            }),
          );
          glass.position.y = 0.034;
          const neck = new THREE.Mesh(
            new THREE.CylinderGeometry(0.011, 0.014, 0.018, 14),
            new THREE.MeshPhysicalMaterial({
              color: "#FFF1D0",
              roughness: 0.14,
              transparent: true,
              opacity: 0.55,
            }),
          );
          neck.position.y = 0.076;
          const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.044, 14), this.vialLiquidMat);
          liquid.position.y = 0.026;
          const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.016, 12), woodMat);
          cork.position.y = 0.09;
          g.add(liquid, glass, neck, cork);
          g.position.y = 0.002;
          return g;
        },
      },
    ];

    const socketGeo = new THREE.RingGeometry(0.044, 0.052, 24);
    const shadowGeo = new THREE.PlaneGeometry(0.115, 0.115);
    const hitboxGeo = new THREE.BoxGeometry(0.13, 0.11, 0.14);
    const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });

    for (const def of defs) {
      const root = new THREE.Group();
      root.position.set(def.x, 0, 0);
      this.group.add(root);

      const shad = new THREE.Mesh(shadowGeo, shadowMat);
      shad.rotation.x = -Math.PI / 2;
      shad.position.y = 0.001;
      root.add(shad);

      const socketRingMat = new THREE.MeshBasicMaterial({
        color: "#FFE8A3",
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const socketRing = new THREE.Mesh(socketGeo, socketRingMat);
      socketRing.rotation.x = -Math.PI / 2;
      socketRing.position.y = 0.0018;
      root.add(socketRing);

      const modelGroup = def.build();
      root.add(modelGroup);

      const hitMesh = new THREE.Mesh(hitboxGeo, hitboxMat);
      hitMesh.position.y = 0.045;
      hitMesh.userData.artifactId = def.id;
      root.add(hitMesh);
      this.interactables.push(hitMesh);

      this.slots.push({
        id: def.id,
        root,
        modelGroup,
        socketRingMat,
        baseY: modelGroup.position.y,
        hoverAmt: 0,
        enabled: false,
      });
    }
  }

  public setHovered(id: ArtifactId | null): void {
    this.hoveredId = id;
  }

  public setInventory(counts: ArtifactInventoryCounts, playerCanAct: boolean): void {
    for (const slot of this.slots) {
      const count = counts[slot.id];
      slot.enabled = playerCanAct && count > 0;
      slot.modelGroup.visible = count > 0;
      slot.socketRingMat.opacity = slot.enabled ? 0.55 : count > 0 ? 0.18 : 0.04;
    }
  }

  public update(dt: number, time: number): void {
    this.vialLiquidMat.uniforms.uTime.value = time;
    const damp = 1 - Math.exp(-10 * dt);

    for (const slot of this.slots) {
      const isHovered = slot.enabled && this.hoveredId === slot.id;
      const targetHover = isHovered ? 1.0 : 0.0;
      slot.hoverAmt += (targetHover - slot.hoverAmt) * damp;

      slot.modelGroup.position.y = slot.baseY + slot.hoverAmt * 0.025;
      const s = 1.0 + slot.hoverAmt * 0.14;
      slot.modelGroup.scale.setScalar(s);
      if (slot.id === "oraclesEye") {
        slot.modelGroup.rotation.y = time * 0.35;
      }
      if (slot.enabled) {
        slot.socketRingMat.opacity = 0.38 + slot.hoverAmt * 0.48;
      }
    }
  }

  public dispose(): void {
    this.vialLiquidMat.dispose();
    for (const s of this.slots) {
      s.socketRingMat.dispose();
    }
  }
}
