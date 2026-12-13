import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import type { SanctumTextureLibrary } from "./ProceduralTextures";

export interface SanctumTableRig {
  group: THREE.Group;
  brazierPositions: THREE.Vector3[];
  setBloodOathActive: (active: boolean) => void;
  update: (time: number) => void;
}

/**
 * Builds "The Sunken Impluvium": an open-air Benin Kingdom rainwater courtyard
 * at golden-hour dusk, centered on a real-time mirror-black reflection pool
 * surrounded by rain-slicked basalt steps and sunlit terracotta colonnades.
 */
export function buildSanctuaryAndTable(textures: SanctumTextureLibrary): SanctumTableRig {
  const group = new THREE.Group();
  group.name = "SunkenImpluviumCourtyard";

  // 1. Golden-Hour Dusk to Deep Indigo Twilight Sky Dome
  const skyGeo = new THREE.SphereGeometry(22, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        // Deep indigo zenith -> royal twilight mid -> warm amber golden-hour horizon
        vec3 zenith = vec3(0.04, 0.07, 0.16);
        vec3 twilight = vec3(0.12, 0.18, 0.32);
        vec3 horizon = vec3(0.78, 0.42, 0.19);

        vec3 col = mix(horizon, twilight, smoothstep(0.46, 0.66, h));
        col = mix(col, zenith, smoothstep(0.64, 0.94, h));

        // Low golden-hour sun glow on the right-back horizon
        vec3 sunDir = normalize(vec3(0.58, 0.24, -0.78));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.68, 0.34) * pow(sunAmt, 14.0) * 0.85;
        col += vec3(1.0, 0.88, 0.64) * pow(sunAmt, 160.0) * 1.4;

        // Subtle cool moonlit rim glow opposite the sun
        vec3 moonDir = normalize(vec3(-0.45, 0.55, -0.7));
        float moonAmt = max(dot(dir, moonDir), 0.0);
        col += vec3(0.42, 0.62, 0.95) * pow(moonAmt, 12.0) * 0.25;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // Shared Photorealistic PBR Materials
  const wetBasaltMat = new THREE.MeshPhysicalMaterial({
    color: "#3A3E46",
    map: textures.wetBasalt,
    bumpMap: textures.wetBasalt,
    bumpScale: 0.022,
    roughness: 0.22,
    metalness: 0.08,
    clearcoat: 0.95,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.15,
  });

  const terracottaMat = new THREE.MeshStandardMaterial({
    color: "#C47D5B",
    map: textures.terracottaWall,
    bumpMap: textures.terracottaWall,
    bumpScale: 0.035,
    roughness: 0.84,
    metalness: 0.03,
  });

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: "#E2B45C",
    map: textures.beninBronzePhoto,
    bumpMap: textures.beninBronzePhoto,
    bumpScale: 0.016,
    roughnessMap: textures.hammeredBronze.roughnessMap,
    metalness: 0.84,
    roughness: 0.26,
  });

  const asoOkeMat = new THREE.MeshStandardMaterial({
    color: "#C4C8D8",
    map: textures.asoOkeCloth,
    bumpMap: textures.asoOkeCloth,
    bumpScale: 0.008,
    roughness: 0.9,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  // 2. Real-Time Mirror-Black Sacred Reflection Pool (y = 0.0m)
  const poolSize = 5.4;
  const reflector = new Reflector(new THREE.PlaneGeometry(poolSize, poolSize), {
    clipBias: 0.002,
    textureWidth: Math.min(1024, window.innerWidth),
    textureHeight: Math.min(1024, window.innerHeight),
    color: 0x3b485c,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.0;
  group.add(reflector);

  // Subtle animated water ripple & twilight sheen film right above the mirror surface
  const waterFilmMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uOath: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uOath;
      void main() {
        vec2 p = vWorldPos.xz;
        float r = length(p);

        // Gentle concentric sacred pool ripples radiating from the 6-chalice ring (r ~ 0.72)
        float ringWave = sin((r - 0.72) * 34.0 - uTime * 2.2) * 0.5 + 0.5;
        float fineWave = sin(p.x * 16.0 + uTime * 1.1) * cos(p.y * 16.0 - uTime * 0.9);
        float ripple = smoothstep(0.78, 1.0, ringWave) * exp(-abs(r - 0.72) * 2.2) * 0.16;
        float glint = smoothstep(0.65, 1.0, fineWave) * 0.045;

        // Subtle golden-hour + twilight tint over mirror water
        vec3 baseTint = vec3(0.03, 0.06, 0.11);
        vec3 rippleCol = mix(vec3(0.85, 0.76, 0.58), vec3(1.0, 0.22, 0.28), uOath);
        vec3 col = baseTint + rippleCol * (ripple + glint);

        // Soft edge darkening near courtyard stone walls
        float edgeShade = smoothstep(1.6, 2.7, r) * 0.35;
        float alpha = clamp(0.18 + ripple * 0.9 + glint + edgeShade, 0.0, 0.62);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const waterFilm = new THREE.Mesh(new THREE.PlaneGeometry(poolSize, poolSize), waterFilmMat);
  waterFilm.rotation.x = -Math.PI / 2;
  waterFilm.position.y = 0.002;
  group.add(waterFilm);

  // Subtle submerged bronze Odù geometry ring visible beneath the clear shallow pool center
  const submergedRing = new THREE.Mesh(
    new THREE.RingGeometry(0.66, 0.78, 64),
    new THREE.MeshStandardMaterial({
      color: "#B5853A",
      metalness: 0.78,
      roughness: 0.28,
      transparent: true,
      opacity: 0.36,
    }),
  );
  submergedRing.rotation.x = -Math.PI / 2;
  submergedRing.position.y = 0.003;
  group.add(submergedRing);

  // 3. Rain-Slicked Basalt Impluvium Coping Steps & Foreground Viewing Ledge
  const addCoping = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wetBasaltMat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.castShadow = true;
    group.add(m);
  };

  // Front carved stone viewing terrace & artifact altar edge (player stands right behind this)
  addCoping(4.8, 0.14, 1.35, 0, 0.04, 1.88);
  addCoping(1.42, 0.06, 0.36, 0, 0.08, 1.24); // Raised foreground altar stone for the 4 artifacts

  // Bronze inlay trim along the foreground altar edge
  const altarTrim = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.014, 0.025), bronzeMat);
  altarTrim.position.set(0, 0.112, 1.07);
  group.add(altarTrim);

  // Left, right & back sunken impluvium perimeter steps
  addCoping(1.2, 0.22, 5.6, -2.55, 0.08, -0.35);
  addCoping(1.2, 0.22, 5.6, 2.55, 0.08, -0.35);
  addCoping(6.3, 0.26, 1.5, 0, 0.1, -2.65);

  // Outer courtyard stepped veranda floor
  addCoping(10.0, 0.2, 2.4, 0, 0.16, -4.1);

  // 4. Open-Air Benin Terracotta Colonnade Pillars & Skywell Lintels
  const pillarPositions: Array<[number, number]> = [
    [-2.15, -2.15],
    [-0.95, -2.28],
    [0.95, -2.28],
    [2.15, -2.15],
    [-2.2, -0.75],
    [2.2, -0.75],
    [-2.2, 0.65],
    [2.2, 0.65],
  ];

  const baseGeo = new THREE.BoxGeometry(0.46, 0.36, 0.46);
  const shaftGeo = new THREE.CylinderGeometry(0.17, 0.21, 3.0, 16);
  const capGeo = new THREE.BoxGeometry(0.48, 0.24, 0.48);
  const collarGeo = new THREE.TorusGeometry(0.195, 0.02, 10, 24);

  for (const [px, pz] of pillarPositions) {
    const pGroup = new THREE.Group();
    pGroup.position.set(px, 0.18, pz);

    const pBase = new THREE.Mesh(baseGeo, wetBasaltMat);
    pBase.position.y = 0.18;
    pBase.castShadow = true;
    pBase.receiveShadow = true;

    const pShaft = new THREE.Mesh(shaftGeo, terracottaMat);
    pShaft.position.y = 1.72;
    pShaft.castShadow = true;
    pShaft.receiveShadow = true;

    const pCap = new THREE.Mesh(capGeo, terracottaMat);
    pCap.position.y = 3.22;
    pCap.castShadow = true;

    const collar1 = new THREE.Mesh(collarGeo, bronzeMat);
    collar1.rotation.x = Math.PI / 2;
    collar1.position.y = 0.62;
    const collar2 = collar1.clone();
    collar2.position.y = 2.85;

    pGroup.add(pBase, pShaft, pCap, collar1, collar2);
    group.add(pGroup);
  }

  // Open-air impluvium roof beams framing the twilight skywell above
  const backLintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.32, 0.45), terracottaMat);
  backLintel.position.set(0, 3.48, -2.22);
  backLintel.castShadow = true;
  group.add(backLintel);

  for (const side of [-1, 1]) {
    const sideLintel = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 4.6), terracottaMat);
    sideLintel.position.set(side * 2.2, 3.48, -0.3);
    sideLintel.castShadow = true;
    group.add(sideLintel);

    // Low terracotta outer courtyard walls with open sky above
    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.55, 5.2), terracottaMat);
    lowWall.position.set(side * 3.15, 0.92, -0.5);
    lowWall.receiveShadow = true;
    group.add(lowWall);

    // Hanging Aso-Oke royal banners flanking the rear colonnade
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 1.85), asoOkeMat);
    banner.position.set(side * 1.55, 2.05, -2.18);
    group.add(banner);
  }

  // Rear low terraced shrine wall behind the Oracle (leaves open sunset sky above y = 1.85)
  const rearLowWall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.5, 0.34), terracottaMat);
  rearLowWall.position.set(0, 0.92, -3.25);
  rearLowWall.receiveShadow = true;
  group.add(rearLowWall);

  // 5. Four Corner Bronze Fire Braziers on the Wet Basalt Steps
  const brazierPositions = [
    new THREE.Vector3(-1.72, 0.44, -1.65),
    new THREE.Vector3(1.72, 0.44, -1.65),
    new THREE.Vector3(-1.82, 0.44, 0.65),
    new THREE.Vector3(1.82, 0.44, 0.65),
  ];

  const emberMat = new THREE.MeshStandardMaterial({
    color: "#3A1406",
    emissive: "#FF6A14",
    emissiveIntensity: 1.55,
    roughness: 0.75,
  });

  for (const pos of brazierPositions) {
    const bGroup = new THREE.Group();
    bGroup.position.copy(pos);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.09, 0.14, 20), bronzeMat);
    bowl.castShadow = true;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 0.36, 12), wetBasaltMat);
    stand.position.y = -0.22;
    const embers = new THREE.Mesh(new THREE.CircleGeometry(0.13, 18), emberMat);
    embers.rotation.x = -Math.PI / 2;
    embers.position.y = 0.072;

    bGroup.add(bowl, stand, embers);
    group.add(bGroup);
  }

  // 6. Blood Oath Crimson Water Ring (pulses across the reflection pool when active)
  const oathMat = new THREE.MeshBasicMaterial({
    color: "#FF2A3B",
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const oathHalo = new THREE.Mesh(new THREE.RingGeometry(0.88, 0.94, 64), oathMat);
  oathHalo.rotation.x = -Math.PI / 2;
  oathHalo.position.y = 0.006;
  group.add(oathHalo);

  let bloodOathActive = false;

  return {
    group,
    brazierPositions,
    setBloodOathActive: (active: boolean) => {
      bloodOathActive = active;
      if (!active) {
        oathMat.opacity = 0;
        waterFilmMat.uniforms.uOath.value = 0;
      }
    },
    update: (time: number) => {
      skyMat.uniforms.uTime.value = time;
      waterFilmMat.uniforms.uTime.value = time;
      if (bloodOathActive) {
        const pulse = 0.55 + Math.sin(time * 5.2) * 0.25;
        oathMat.opacity = pulse;
        waterFilmMat.uniforms.uOath.value = 0.75;
        oathHalo.scale.setScalar(1 + Math.sin(time * 3.0) * 0.025);
      }
    },
  };
}
