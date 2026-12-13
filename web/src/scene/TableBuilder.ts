import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import type { SanctumTextureLibrary } from "./ProceduralTextures";

export interface SanctumTableRig {
  group: THREE.Group;
  brazierPositions: THREE.Vector3[];
  setBloodOathActive: (active: boolean) => void;
  update: (time: number) => void;
}

/** Creates an organic weathered volcanic cliff boulder with vertex noise (no raw primitives). */
function buildCliffCrag(radius: number, seed: number): THREE.IcosahedronGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      Math.sin(x * 1.9 + seed) * Math.cos(y * 2.3 - seed) * 0.16 +
      Math.sin(z * 3.1 + seed * 2) * 0.08;
    const scale = 1 + n;
    pos.setXYZ(i, x * scale, y * scale * 0.72, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sàngó's Storm Altar (Look-Dev Realism Pass):
 * - Real-time wet-stone planar Reflector blended underneath a rain-slicked basalt altar
 * - Organic displaced volcanic cliff boulders framing the dropoff over the Osun River
 * - Multi-tiered beveled bronze/basalt sanctuary steps, glowing ember hearth, and subtle volumetric storm shafts
 */
export function buildSanctuaryAndTable(textures: SanctumTextureLibrary): SanctumTableRig {
  const group = new THREE.Group();
  group.name = "SangosStormAltar";

  const basaltMat = new THREE.MeshPhysicalMaterial({
    map: textures.basaltAlbedo,
    normalMap: textures.basaltNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: textures.basaltRoughness,
    color: 0x2a313d,
    roughness: 0.42,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.35,
  });

  // Semi-transparent wet basalt surface layered over the real-time planar Reflector so puddles reflect the scene!
  const wetFloorMat = new THREE.MeshPhysicalMaterial({
    map: textures.basaltAlbedo,
    normalMap: textures.basaltNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: textures.basaltRoughness,
    color: 0x242a34,
    roughness: 0.32,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.76,
    envMapIntensity: 1.45,
  });

  const bronzeMat = new THREE.MeshPhysicalMaterial({
    map: textures.bronzeAlbedo,
    normalMap: textures.bronzeNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    color: 0x9b6834,
    metalness: 0.94,
    roughness: 0.3,
    clearcoat: 0.35,
    envMapIntensity: 1.75,
  });

  // 1. Real-Time Planar Wet-Stone Reflection Layer at y = -0.004
  const reflector = new Reflector(new THREE.CircleGeometry(8.95, 64), {
    clipBias: 0.003,
    textureWidth: Math.min(768, window.innerWidth),
    textureHeight: Math.min(768, window.innerHeight),
    color: 0x5c6d84,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = -0.004;
  group.add(reflector);

  // Rain-slicked basalt top disc blended over the reflector (real wet reflections + stone grain!)
  const wetTopDisc = new THREE.Mesh(new THREE.CircleGeometry(8.98, 72), wetFloorMat);
  wetTopDisc.rotation.x = -Math.PI / 2;
  wetTopDisc.position.y = 0.0;
  wetTopDisc.receiveShadow = true;
  group.add(wetTopDisc);

  // Solid basalt cliff foundation skirt below the top surface
  const altarBase = new THREE.Mesh(new THREE.CylinderGeometry(9.05, 9.6, 0.9, 72, 1, true), basaltMat);
  altarBase.position.y = -0.45;
  group.add(altarBase);

  // Multi-tiered beveled Benin bronze perimeter curbing
  const outerRim = new THREE.Mesh(new THREE.TorusGeometry(9.0, 0.14, 16, 96), bronzeMat);
  outerRim.rotation.x = Math.PI / 2;
  outerRim.position.y = 0.05;
  group.add(outerRim);

  const innerRim = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.045, 12, 72), bronzeMat);
  innerRim.rotation.x = Math.PI / 2;
  innerRim.position.set(0, 0.018, 0.8);
  group.add(innerRim);

  const innerRim2 = new THREE.Mesh(new THREE.TorusGeometry(3.75, 0.02, 10, 72), bronzeMat);
  innerRim2.rotation.x = Math.PI / 2;
  innerRim2.position.set(0, 0.012, 0.8);
  group.add(innerRim2);

  // 2. Organic Displaced Volcanic Cliff Boulders Around the Edge (breaks up flat cylinder silhouette)
  const cragSpecs: Array<[number, number, number, number, number]> = [
    [-8.6, -0.4, -3.2, 2.2, 1.1],
    [-6.8, -0.6, -6.5, 2.6, 2.3],
    [6.8, -0.5, -6.5, 2.5, 3.7],
    [8.6, -0.4, -3.2, 2.3, 4.9],
    [-9.2, -0.5, 1.8, 2.0, 6.1],
    [9.2, -0.5, 1.8, 2.1, 7.4],
    [0.0, -1.2, -9.8, 3.6, 8.8],
  ];
  for (const [cx, cy, cz, cr, seed] of cragSpecs) {
    const crag = new THREE.Mesh(buildCliffCrag(cr, seed), basaltMat);
    crag.position.set(cx, cy, cz);
    crag.receiveShadow = true;
    crag.castShadow = true;
    group.add(crag);
  }

  // Distant Osun River Plane far below the cliff (y = -30m)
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
        vec2 p = vUv * 28.0;
        float w = sin(p.x * 2.2 + uTime * 0.8) * cos(p.y * 1.8 - uTime * 0.6);
        float glint = smoothstep(0.62, 1.0, w) * 0.22;
        vec3 col = vec3(0.02, 0.05, 0.11) + vec3(0.22, 0.42, 0.72) * glint;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const osunRiver = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), riverMat);
  osunRiver.rotation.x = -Math.PI / 2;
  osunRiver.position.y = -30.0;
  group.add(osunRiver);

  // 3. Stepped Basalt & Bronze Ember Hearth Beneath the Floating Oracle Mask at (0, 0, -3.2)
  const hearthStep = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 0.14, 32), basaltMat);
  hearthStep.position.set(0, 0.07, -3.2);
  hearthStep.receiveShadow = true;
  group.add(hearthStep);

  const emberPitRim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.1, 14, 48), bronzeMat);
  emberPitRim.rotation.x = Math.PI / 2;
  emberPitRim.position.set(0, 0.15, -3.2);
  group.add(emberPitRim);

  const emberBedMat = new THREE.MeshStandardMaterial({
    color: 0x320e04,
    emissive: 0xff7a2a,
    emissiveIntensity: 2.1,
    roughness: 0.78,
  });
  const emberBed = new THREE.Mesh(new THREE.CircleGeometry(1.12, 32), emberBedMat);
  emberBed.rotation.x = -Math.PI / 2;
  emberBed.position.set(0, 0.145, -3.2);
  group.add(emberBed);

  // 4. Four Carved Stepped Sanctuary Monoliths Framing the Horizon
  const monolithCoords: Array<[number, number, number]> = [
    [-6.4, -4.4, 5.4],
    [-4.1, -6.5, 6.2],
    [4.1, -6.5, 6.2],
    [6.4, -4.4, 5.4],
  ];
  for (const [mx, mz, mh] of monolithCoords) {
    const pGroup = new THREE.Group();
    pGroup.position.set(mx, 0, mz);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.55, 8), basaltMat);
    plinth.position.y = 0.275;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.52, mh, 12), basaltMat);
    shaft.position.y = mh * 0.5 + 0.4;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 0.35, 8), basaltMat);
    cap.position.y = mh + 0.45;
    const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.04, 10, 28), bronzeMat);
    band1.rotation.x = Math.PI / 2;
    band1.position.y = 1.4;
    const band2 = band1.clone();
    band2.scale.setScalar(0.92);
    band2.position.y = mh * 0.74;

    pGroup.add(plinth, shaft, cap, band1, band2);
    group.add(pGroup);
  }

  // 5. Sculpted Beveled Foreground Stone & Bronze Altar Ledge + Indigo Aso-Oke Cloth
  const ledgeBase = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.68, 0.48, 8), basaltMat);
  ledgeBase.scale.set(1.0, 1.0, 0.34);
  ledgeBase.position.set(0, 0.24, 4.4);
  ledgeBase.castShadow = true;
  ledgeBase.receiveShadow = true;
  group.add(ledgeBase);

  const ledgeTop = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.54, 0.08, 8), bronzeMat);
  ledgeTop.scale.set(1.0, 1.0, 0.35);
  ledgeTop.position.set(0, 0.51, 4.4);
  ledgeTop.receiveShadow = true;
  group.add(ledgeTop);

  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x3f5482,
    map: textures.asoOkeCloth,
    bumpMap: textures.asoOkeCloth,
    bumpScale: 0.012,
    roughness: 0.9,
    metalness: 0.04,
  });
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 0.82), clothMat);
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.set(0, 0.556, 4.4);
  cloth.receiveShadow = true;
  group.add(cloth);

  // 6. Subtle Volumetric Storm Moonlight Shaft Descending onto the Active Altar
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float edge = pow(abs(dot(vNormal, vViewDir)), 1.6);
        float vertical = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float a = edge * vertical * 0.048;
        gl_FragColor = vec4(vec3(0.55, 0.72, 1.0) * a, a);
      }
    `,
  });
  const moonShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 3.4, 13.5, 28, 1, true), shaftMat);
  moonShaft.position.set(0.8, 6.2, 1.2);
  moonShaft.rotation.z = 0.24;
  group.add(moonShaft);

  // 7. Blood Oath Crimson Perimeter Pulse Ring on the Wet Altar Floor
  const oathMat = new THREE.MeshBasicMaterial({
    color: 0xc4161c,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const oathRing = new THREE.Mesh(new THREE.RingGeometry(3.58, 3.76, 72), oathMat);
  oathRing.rotation.x = -Math.PI / 2;
  oathRing.position.set(0, 0.025, 0.8);
  group.add(oathRing);

  const brazierPositions = [
    new THREE.Vector3(0, 0.18, -3.2),
    new THREE.Vector3(-0.7, 0.18, -3.0),
    new THREE.Vector3(0.7, 0.18, -3.0),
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
      shaftMat.uniforms.uTime.value = t;
      emberBedMat.emissiveIntensity = 1.85 + Math.sin(t * 3.4) * 0.3 + Math.sin(t * 7.1) * 0.14;
      if (bloodOathActive) {
        oathMat.opacity = 0.55 + Math.sin(t * 5.2) * 0.25;
      }
    },
  };
}
