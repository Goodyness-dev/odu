import * as THREE from "three";
import type { SanctumTextureLibrary } from "./ProceduralTextures";

export interface SanctumTableRig {
  group: THREE.Group;
  brazierPositions: THREE.Vector3[];
  setBloodOathActive: (active: boolean) => void;
  update: (time: number) => void;
}

function buildCowrieShell(
  geo: THREE.SphereGeometry,
  slitGeo: THREE.BoxGeometry,
  ivoryMat: THREE.Material,
  slitMat: THREE.Material,
  shadowMat: THREE.Material,
  shadowGeo: THREE.PlaneGeometry,
): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(geo, ivoryMat);
  shell.scale.set(0.68, 0.45, 1.15);
  shell.position.y = 0.006;
  shell.castShadow = true;

  const slit = new THREE.Mesh(slitGeo, slitMat);
  slit.position.y = 0.0115;

  const shad = new THREE.Mesh(shadowGeo, shadowMat);
  shad.rotation.x = -Math.PI / 2;
  shad.position.y = 0.0012;

  g.add(shad, shell, slit);
  return g;
}

export function buildSanctuaryAndTable(textures: SanctumTextureLibrary): SanctumTableRig {
  const group = new THREE.Group();
  group.name = "SanctuaryAndTable";

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: "#B4833E",
    map: textures.hammeredBronze.map,
    bumpMap: textures.hammeredBronze.bumpMap,
    bumpScale: 0.014,
    roughnessMap: textures.hammeredBronze.roughnessMap,
    metalness: 0.7,
    roughness: 0.32,
  });

  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: "#3C2418",
    map: textures.irokoWood.map,
    bumpMap: textures.irokoWood.bumpMap,
    bumpScale: 0.018,
    roughness: 0.68,
    metalness: 0.06,
  });

  const terracottaMat = new THREE.MeshStandardMaterial({
    color: "#9E7A65",
    map: textures.terracottaWall,
    bumpMap: textures.terracottaWall,
    bumpScale: 0.032,
    roughness: 0.94,
    metalness: 0.02,
  });

  const asoOkeMat = new THREE.MeshStandardMaterial({
    color: "#AEB2BE",
    map: textures.asoOkeCloth,
    bumpMap: textures.asoOkeCloth,
    bumpScale: 0.008,
    roughness: 0.94,
    metalness: 0.02,
  });

  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  // 1. Earthen Floor + Woven Reed Floor Mat under Table
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(6.5, 48),
    new THREE.MeshStandardMaterial({
      color: "#3A281E",
      map: textures.terracottaWall,
      bumpMap: textures.terracottaWall,
      bumpScale: 0.02,
      roughness: 0.95,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.78;
  floor.receiveShadow = true;
  group.add(floor);

  // 2. Enclosed Yoruba Mud-Brick Shrine Alcove (Back + Angled Side Walls)
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.6), terracottaMat);
  backWall.position.set(0, 0.95, -2.18);
  backWall.receiveShadow = true;
  group.add(backWall);

  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.6), terracottaMat);
    sideWall.position.set(side * 2.35, 0.95, -0.35);
    sideWall.rotation.y = side * -Math.PI * 0.42;
    sideWall.receiveShadow = true;
    group.add(sideWall);
  }

  // Dark Recessed Niche Behind Oracle (creates dramatic depth framing the mask)
  const alcoveBack = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 2.35),
    new THREE.MeshStandardMaterial({
      color: "#1B120E",
      map: textures.terracottaWall,
      roughness: 0.96,
    }),
  );
  alcoveBack.position.set(0, 0.65, -2.12);
  group.add(alcoveBack);

  const alcoveArch = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 0.16), terracottaMat);
  alcoveArch.position.set(0, 1.72, -2.06);
  group.add(alcoveArch);

  // 3. Hand-Carved Timber Shrine Pillars + Hanging Aso-Oke Wall Tapestries
  const pillarBaseGeo = new THREE.BoxGeometry(0.32, 0.68, 0.32);
  const pillarCarveGeo = new THREE.CylinderGeometry(0.125, 0.145, 0.95, 12);
  const pillarTopGeo = new THREE.BoxGeometry(0.34, 0.52, 0.34);
  const tapestryGeo = new THREE.PlaneGeometry(0.68, 1.05);
  const tapestryMat = new THREE.MeshStandardMaterial({
    color: "#7E8290",
    map: textures.asoOkeCloth,
    bumpMap: textures.asoOkeCloth,
    bumpScale: 0.008,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });

  for (const side of [-1, 1]) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * 1.24, -0.78, -1.62);

    const base = new THREE.Mesh(pillarBaseGeo, darkWoodMat);
    base.position.y = 0.34;
    const mid = new THREE.Mesh(pillarCarveGeo, darkWoodMat);
    mid.position.y = 1.12;
    const cap = new THREE.Mesh(pillarTopGeo, darkWoodMat);
    cap.position.y = 1.82;

    // Carved bronze accent rings on shrine pillar
    const pRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 8, 20), bronzeMat);
    pRing.rotation.x = Math.PI / 2;
    pRing.position.y = 0.72;
    const pRing2 = pRing.clone();
    pRing2.position.y = 1.54;

    pGroup.add(base, mid, cap, pRing, pRing2);
    group.add(pGroup);

    // Hanging Aso-Oke Tapestry beside the alcove
    const tap = new THREE.Mesh(tapestryGeo, tapestryMat);
    tap.position.set(side * 0.92, 1.02, -2.06);
    group.add(tap);
  }

  // Hand-thrown clay shrine pot on floor left
  const potProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.09, 0.0),
    new THREE.Vector2(0.15, 0.14),
    new THREE.Vector2(0.14, 0.24),
    new THREE.Vector2(0.08, 0.3),
    new THREE.Vector2(0.1, 0.34),
    new THREE.Vector2(0.075, 0.34),
  ];
  const clayPot = new THREE.Mesh(
    new THREE.LatheGeometry(potProfile, 20),
    new THREE.MeshStandardMaterial({ color: "#6E3522", roughness: 0.85 }),
  );
  clayPot.position.set(-1.38, -0.78, -1.25);
  group.add(clayPot);

  // 4. Incense Braziers flanking the shrine
  const brazierPositions = [
    new THREE.Vector3(-1.35, -0.35, -1.05),
    new THREE.Vector3(1.35, -0.35, -1.05),
  ];
  const emberBedMat = new THREE.MeshStandardMaterial({
    color: "#2E1006",
    emissive: "#FF5A00",
    emissiveIntensity: 1.15,
    roughness: 0.85,
  });
  for (const pos of brazierPositions) {
    const bGroup = new THREE.Group();
    bGroup.position.copy(pos);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.08, 0.13, 16), bronzeMat);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.44, 12), darkWoodMat);
    stand.position.y = -0.24;
    const embers = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), emberBedMat);
    embers.rotation.x = -Math.PI / 2;
    embers.position.y = 0.068;
    bGroup.add(bowl, stand, embers);
    group.add(bGroup);
  }

  // 5. Octagonal Opon Ifa Carved Hardwood Table (top at y = 0.0m)
  const tableTopDisk = new THREE.Mesh(
    new THREE.CircleGeometry(1.06, 8),
    new THREE.MeshStandardMaterial({
      color: "#C4A68E",
      map: textures.irokoTablePhoto,
      bumpMap: textures.irokoTablePhoto,
      bumpScale: 0.018,
      roughness: 0.62,
      metalness: 0.05,
    }),
  );
  tableTopDisk.rotation.x = -Math.PI / 2;
  tableTopDisk.rotation.z = Math.PI / 8;
  tableTopDisk.position.y = 0.0005;
  tableTopDisk.receiveShadow = true;
  group.add(tableTopDisk);

  // Solid octagonal carved wood rim & apron underneath
  const tableSkirt = new THREE.Mesh(new THREE.CylinderGeometry(1.055, 1.0, 0.095, 8, 1), darkWoodMat);
  tableSkirt.position.y = -0.048;
  tableSkirt.rotation.y = Math.PI / 8;
  tableSkirt.receiveShadow = true;
  tableSkirt.castShadow = true;
  group.add(tableSkirt);

  // Pedestal base
  const pedProfile = [
    new THREE.Vector2(0.0, -0.78),
    new THREE.Vector2(0.46, -0.78),
    new THREE.Vector2(0.42, -0.7),
    new THREE.Vector2(0.2, -0.6),
    new THREE.Vector2(0.15, -0.35),
    new THREE.Vector2(0.26, -0.14),
    new THREE.Vector2(0.4, -0.08),
  ];
  const ped = new THREE.Mesh(new THREE.LatheGeometry(pedProfile, 24), darkWoodMat);
  group.add(ped);

  // 6. Draped Indigo & Gold Aso-Oke Ceremonial Cloth Runner
  const runnerTop = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.98), asoOkeMat);
  runnerTop.rotation.x = -Math.PI / 2;
  runnerTop.position.set(0, 0.0022, 0);
  runnerTop.receiveShadow = true;
  group.add(runnerTop);

  // Front & back hanging cloth flaps over the octagonal edges
  for (const dir of [-1, 1]) {
    const flap = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.24), asoOkeMat);
    flap.position.set(0, -0.105, dir * 1.005);
    flap.rotation.x = dir * 0.14;
    if (dir < 0) flap.rotation.y = Math.PI;
    group.add(flap);
  }

  // 7. Blood Oath Crimson Perimeter Halo Ring
  const oathMat = new THREE.MeshBasicMaterial({
    color: "#FF2A3B",
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const oathHalo = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.685, 64), oathMat);
  oathHalo.rotation.x = -Math.PI / 2;
  oathHalo.position.y = 0.0045;
  group.add(oathHalo);

  // 8. Central Active Chalice Pedestal Ring (subtle carved bronze ring inside carousel)
  const dais = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 0.016, 32),
    new THREE.MeshStandardMaterial({
      color: "#151114",
      map: textures.obsidianSeal.map,
      bumpMap: textures.obsidianSeal.bumpMap,
      bumpScale: 0.008,
      roughness: 0.55,
      metalness: 0.2,
    }),
  );
  dais.position.y = 0.009;
  dais.receiveShadow = true;
  group.add(dais);

  const daisRim = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.006, 10, 48), bronzeMat);
  daisRim.rotation.x = Math.PI / 2;
  daisRim.position.y = 0.017;
  group.add(daisRim);

  // Balance Dish for Round-Load Bead Presentation
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.064, 0.012, 24), bronzeMat);
  dish.position.set(0, 0.007, 0.24);
  dish.receiveShadow = true;
  group.add(dish);

  // 9. 14 Scattered White Cowrie Shells
  const cowrieGeo = new THREE.SphereGeometry(0.018, 14, 12);
  const slitGeo = new THREE.BoxGeometry(0.0028, 0.0025, 0.028);
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: "#E4D7C1",
    roughness: 0.26,
    metalness: 0.04,
  });
  const slitMat = new THREE.MeshStandardMaterial({ color: "#2D211A", roughness: 0.7 });
  const cowrieShadowGeo = new THREE.PlaneGeometry(0.044, 0.056);

  const cowriePlacements: Array<[number, number, number]> = [
    [-0.48, 0.36, 0.4],
    [-0.56, 0.24, 1.2],
    [-0.44, 0.50, -0.5],
    [-0.34, 0.56, 0.8],
    [-0.58, -0.08, -1.1],
    [-0.49, -0.26, 0.3],
    [0.48, 0.35, -0.6],
    [0.57, 0.21, 0.9],
    [0.44, 0.51, 0.2],
    [0.35, 0.55, -1.0],
    [0.56, -0.10, 1.3],
    [0.48, -0.28, -0.4],
    [-0.22, 0.56, 0.7],
    [0.21, 0.55, -0.8],
  ];

  for (const [cx, cz, rotY] of cowriePlacements) {
    const shell = buildCowrieShell(cowrieGeo, slitGeo, ivoryMat, slitMat, contactShadowMat, cowrieShadowGeo);
    shell.position.set(cx, 0.002, cz);
    shell.rotation.y = rotY;
    group.add(shell);
  }

  let oathTarget = 0;
  let oathCurrent = 0;

  return {
    group,
    brazierPositions: brazierPositions.map((p) => p.clone().add(new THREE.Vector3(0, 0.08, 0))),
    setBloodOathActive: (active: boolean) => {
      oathTarget = active ? 0.78 : 0.0;
    },
    update: (time: number) => {
      oathCurrent += (oathTarget - oathCurrent) * 0.08;
      if (oathCurrent > 0.01) {
        oathMat.opacity = oathCurrent * (0.78 + 0.22 * Math.sin(time * 5.2));
      } else {
        oathMat.opacity = 0;
      }
      emberBedMat.emissiveIntensity = 1.05 + 0.2 * Math.sin(time * 3.8);
    },
  };
}
