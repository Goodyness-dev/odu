import * as THREE from "three";
import type { SanctumTextureLibrary } from "./ProceduralTextures";

export interface SanctumTableRig {
  group: THREE.Group;
  brazierPositions: THREE.Vector3[];
  setBloodOathActive: (active: boolean) => void;
  update: (time: number) => void;
}

/**
 * Sàngó's Storm Altar: circular wet black basalt ritual platform (radius 9m)
 * perched on a jagged cliff above the Osun River at night, ringed with aged
 * Benin bronze trim, glowing ember pit beneath the Oracle, and foreground
 * indigo cloth altar ledge for the 4 tactical items.
 */
export function buildSanctuaryAndTable(textures: SanctumTextureLibrary): SanctumTableRig {
  const group = new THREE.Group();
  group.name = "SangosStormAltar";

  // Wet black volcanic basalt (Section 7 MeshPhysicalMaterial)
  const basaltMat = new THREE.MeshPhysicalMaterial({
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

  // Aged Benin bronze trim (Section 7)
  const bronzeMat = new THREE.MeshPhysicalMaterial({
    map: textures.bronzeAlbedo,
    normalMap: textures.bronzeNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    color: 0x8c5a2b,
    metalness: 0.92,
    roughness: 0.36,
    clearcoat: 0.25,
    envMapIntensity: 1.4,
  });

  // 1. Main Circular Wet Basalt Altar Platform (radius 9m, top surface at y = 0)
  const altarFloor = new THREE.Mesh(new THREE.CylinderGeometry(9.0, 9.4, 0.8, 72), basaltMat);
  altarFloor.position.y = -0.4;
  altarFloor.receiveShadow = true;
  group.add(altarFloor);

  // Raised Benin bronze outer perimeter rim ring
  const outerRim = new THREE.Mesh(new THREE.TorusGeometry(9.0, 0.14, 14, 96), bronzeMat);
  outerRim.rotation.x = Math.PI / 2;
  outerRim.position.y = 0.06;
  outerRim.receiveShadow = true;
  group.add(outerRim);

  // Inner sacred ceremonial bronze ring framing the chalice arc
  const innerRim = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.045, 10, 72), bronzeMat);
  innerRim.rotation.x = Math.PI / 2;
  innerRim.position.set(0, 0.02, 0.8);
  group.add(innerRim);

  // 2. Jagged Dark Cliff Dropoff + Distant Osun River Plane (y = -30m)
  const cliffSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(9.4, 16.5, 28, 36, 4, true),
    new THREE.MeshStandardMaterial({
      color: 0x070a10,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  cliffSkirt.position.y = -14.5;
  group.add(cliffSkirt);

  const riverMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 26.0;
        float w = sin(p.x * 2.1 + uTime * 0.8) * cos(p.y * 1.7 - uTime * 0.6);
        float glint = smoothstep(0.65, 1.0, w) * 0.18;
        vec3 col = vec3(0.02, 0.05, 0.11) + vec3(0.16, 0.34, 0.62) * glint;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const osunRiver = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), riverMat);
  osunRiver.rotation.x = -Math.PI / 2;
  osunRiver.position.y = -30.0;
  group.add(osunRiver);

  // 3. Glowing Ember Pit Beneath the Floating Oracle Mask at (0, 0.04, -3.2)
  const emberPitRim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.09, 12, 48), bronzeMat);
  emberPitRim.rotation.x = Math.PI / 2;
  emberPitRim.position.set(0, 0.05, -3.2);
  group.add(emberPitRim);

  const emberBedMat = new THREE.MeshStandardMaterial({
    color: 0x2a0c04,
    emissive: 0xff7a2a,
    emissiveIntensity: 1.85,
    roughness: 0.82,
  });
  const emberBed = new THREE.Mesh(new THREE.CircleGeometry(1.1, 32), emberBedMat);
  emberBed.rotation.x = -Math.PI / 2;
  emberBed.position.set(0, 0.03, -3.2);
  group.add(emberBed);

  // 4. Four Weathered Basalt Storm Monolith Pillars Framing the Cliff Horizon
  const monolithCoords: Array<[number, number, number]> = [
    [-6.6, -4.6, 5.2],
    [-4.2, -6.8, 6.0],
    [4.2, -6.8, 6.0],
    [6.6, -4.6, 5.2],
  ];
  for (const [mx, mz, mh] of monolithCoords) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, mh, 6), basaltMat);
    pillar.position.set(mx, mh * 0.5, mz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.04, 8, 24), bronzeMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(mx, mh * 0.72, mz);
    group.add(band);
  }

  // 5. Low Bronze Foreground Ledge + Deep Indigo Aso-Oke Cloth for the 4 Item Props
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.52, 0.95), basaltMat);
  ledge.position.set(0, 0.26, 4.4);
  ledge.castShadow = true;
  ledge.receiveShadow = true;
  group.add(ledge);

  const ledgeTrim = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.05, 1.0), bronzeMat);
  ledgeTrim.position.set(0, 0.53, 4.4);
  group.add(ledgeTrim);

  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d78,
    map: textures.asoOkeCloth,
    roughness: 0.92,
    metalness: 0.04,
  });
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 0.86), clothMat);
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.set(0, 0.558, 4.4);
  cloth.receiveShadow = true;
  group.add(cloth);

  // 6. Blood Oath Crimson Perimeter Pulse Ring on the Wet Altar Floor
  const oathMat = new THREE.MeshBasicMaterial({
    color: 0xc4161c,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const oathRing = new THREE.Mesh(new THREE.RingGeometry(3.58, 3.74, 72), oathMat);
  oathRing.rotation.x = -Math.PI / 2;
  oathRing.position.set(0, 0.025, 0.8);
  group.add(oathRing);

  const brazierPositions = [
    new THREE.Vector3(0, 0.12, -3.2),
    new THREE.Vector3(-0.7, 0.12, -3.0),
    new THREE.Vector3(0.7, 0.12, -3.0),
  ];

  let bloodOathActive = false;

  return {
    group,
    brazierPositions,
    setBloodOathActive: (active: boolean) => {
      bloodOathActive = active;
      if (!active) oathMat.opacity = 0;
    },
    update: (t: number) => {
      riverMat.uniforms.uTime.value = t;
      emberBedMat.emissiveIntensity = 1.65 + Math.sin(t * 3.4) * 0.28 + Math.sin(t * 7.1) * 0.12;
      if (bloodOathActive) {
        oathMat.opacity = 0.55 + Math.sin(t * 5.2) * 0.25;
      }
    },
  };
}
