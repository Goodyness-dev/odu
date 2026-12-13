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
 * Sàngó's Storm Altar — Faithful to concept_master.jpg:
 * - Open circular rain-slicked cut-stone basalt cliff platform (no black pillars or ugly low-poly triangles!)
 * - Real-time planar wet-puddle reflection blended beneath the basalt stone slabs
 * - Sunken stone fire-ring filled with 3D glowing volcanic coals, ash & drifting steam beneath the Ife Oracle
 * - Volumetric fBm storm-cloud & misty Osun river canyon sky dome
 */
export function buildSanctuaryAndTable(textures: SanctumTextureLibrary): SanctumTableRig {
  const group = new THREE.Group();
  group.name = "SangosStormAltar";

  // 1. Atmospheric fBm Storm Clouds & Misty Osun River Gorge Sky Dome (matches concept_master.jpg)
  const skyDomeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;

        // Stormy slate-blue cloud canopy above, misty cliff canyon & winding river glow near horizon
        vec3 zenith = vec3(0.07, 0.11, 0.17);
        vec3 midSky = vec3(0.16, 0.24, 0.34);
        vec3 mistHorizon = vec3(0.24, 0.33, 0.43);
        vec3 gorgeDark = vec3(0.05, 0.08, 0.12);

        vec2 cloudUv = d.xz / (max(y, 0.08) + 0.35) * 1.4 + vec2(uTime * 0.012, uTime * 0.006);
        float clouds = fbm(cloudUv * 2.2);
        float cloudDetail = fbm(cloudUv * 5.5 - uTime * 0.02);

        vec3 sky = mix(mistHorizon, midSky, smoothstep(-0.02, 0.35, y));
        sky = mix(sky, zenith, smoothstep(0.32, 0.88, y));

        // Dramatic silver-blue storm cloud breaks (upper left like concept_master.jpg)
        vec3 breakDir = normalize(vec3(-0.45, 0.32, -0.82));
        float breakGlow = pow(max(dot(d, breakDir), 0.0), 6.0);
        sky += vec3(0.32, 0.44, 0.58) * breakGlow * (0.55 + 0.45 * clouds);
        sky = mix(sky * 0.72, sky * 1.24, smoothstep(0.28, 0.75, clouds * 0.7 + cloudDetail * 0.3));

        // Layered distant misty canyon silhouettes & winding river reflection below horizon (y < 0.06)
        float angle = atan(d.x, -d.z);
        float ridge1 = 0.045 + 0.035 * fbm(vec2(angle * 3.5, 1.2));
        float ridge2 = 0.012 + 0.028 * fbm(vec2(angle * 6.0 + 4.1, 2.7));

        if (y < ridge1) {
          vec3 farCliff = mix(vec3(0.11, 0.16, 0.22), mistHorizon, 0.48);
          sky = mix(sky, farCliff, smoothstep(ridge1, ridge1 - 0.015, y));
        }
        if (y < ridge2) {
          vec3 nearCliff = mix(gorgeDark, mistHorizon, 0.22);
          // Subtle winding Osun river sheen down the left-center gorge
          float riverMask = exp(-pow((angle + 0.42) * 4.2 + sin(y * 28.0) * 0.35, 2.0)) * smoothstep(0.0, -0.18, y);
          vec3 riverCol = vec3(0.24, 0.35, 0.46) * (0.75 + 0.25 * cloudDetail);
          sky = mix(sky, mix(nearCliff, riverCol, riverMask * 0.75), smoothstep(ridge2, ridge2 - 0.015, y));
        }

        // Soft canyon mist band hugging the horizon
        float mistBand = exp(-pow((y + 0.015) * 14.0, 2.0)) * (0.42 + 0.25 * clouds);
        sky = mix(sky, vec3(0.30, 0.39, 0.49), mistBand * 0.55);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(95, 40, 28), skyDomeMat);
  group.add(skyDome);

  // Materials
  const basaltMat = new THREE.MeshPhysicalMaterial({
    map: textures.basaltAlbedo,
    normalMap: textures.basaltNormal,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: textures.basaltRoughness,
    color: 0x46505e,
    roughness: 0.38,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.45,
  });

  const wetFloorMat = new THREE.MeshPhysicalMaterial({
    map: textures.basaltAlbedo,
    normalMap: textures.basaltNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: textures.basaltRoughness,
    color: 0x3b4452,
    roughness: 0.26,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 1.55,
  });

  const stoneRimMat = new THREE.MeshPhysicalMaterial({
    map: textures.basaltAlbedo,
    normalMap: textures.basaltNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    color: 0x4f5866,
    roughness: 0.46,
    metalness: 0.05,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.25,
  });

  // 2. Circular Wet Cut-Stone Cliff Altar Platform (radius 5.4m, compact & tactile like concept_master.jpg)
  const platformRadius = 5.4;
  const reflector = new Reflector(new THREE.CircleGeometry(platformRadius - 0.05, 64), {
    clipBias: 0.003,
    textureWidth: Math.min(768, window.innerWidth),
    textureHeight: Math.min(768, window.innerHeight),
    color: 0x62748a,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = -0.004;
  group.add(reflector);

  const wetTopDisc = new THREE.Mesh(new THREE.CircleGeometry(platformRadius, 72), wetFloorMat);
  wetTopDisc.rotation.x = -Math.PI / 2;
  wetTopDisc.position.y = 0.0;
  wetTopDisc.receiveShadow = true;
  group.add(wetTopDisc);

  // Chiseled multi-step stone cliff curb around the circular altar edge
  const altarCurb = new THREE.Mesh(
    new THREE.CylinderGeometry(platformRadius + 0.04, platformRadius + 0.25, 0.55, 64),
    basaltMat,
  );
  altarCurb.position.y = -0.28;
  altarCurb.receiveShadow = true;
  group.add(altarCurb);

  const lowerCliff = new THREE.Mesh(
    new THREE.CylinderGeometry(platformRadius + 0.22, platformRadius + 0.9, 1.6, 48),
    stoneRimMat,
  );
  lowerCliff.position.y = -1.3;
  group.add(lowerCliff);

  // 3. Center-Back Raised Stone Fire-Ring & 3D Glowing Volcanic Coals (matches concept_master.jpg!)
  const pitZ = -1.05;
  const pitOuterR = 1.68;
  const pitInnerR = 1.44;

  // Carved wet-stone fire pit curb ring (hollow cylinder via LatheGeometry)
  const curbProfile = [
    new THREE.Vector2(pitInnerR, 0.0),
    new THREE.Vector2(pitOuterR + 0.08, 0.0),
    new THREE.Vector2(pitOuterR + 0.04, 0.22),
    new THREE.Vector2(pitOuterR - 0.02, 0.26),
    new THREE.Vector2(pitInnerR + 0.02, 0.26),
    new THREE.Vector2(pitInnerR, 0.22),
    new THREE.Vector2(pitInnerR, 0.02),
  ];
  const pitCurb = new THREE.Mesh(new THREE.LatheGeometry(curbProfile, 56), stoneRimMat);
  pitCurb.position.set(0, 0, pitZ);
  pitCurb.castShadow = true;
  pitCurb.receiveShadow = true;
  group.add(pitCurb);

  // Procedural glowing lava-crack ember bed shader inside the fire-ring (NO flat orange circle!)
  const emberBedMat = new THREE.ShaderMaterial({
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
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec2 p = (vUv - 0.5) * 9.0;
        float r = length(vUv - 0.5) * 2.0;
        float n1 = noise(p * 1.4 + uTime * 0.15);
        float n2 = noise(p * 3.2 - uTime * 0.22);
        float cracks = pow(clamp(n1 * 0.65 + n2 * 0.45, 0.0, 1.0), 2.2);
        float pulse = 0.85 + 0.15 * sin(uTime * 2.8 + n1 * 6.0);

        vec3 ash = vec3(0.08, 0.04, 0.03);
        vec3 deepRed = vec3(0.72, 0.16, 0.03);
        vec3 brightAmber = vec3(1.55, 0.68, 0.16);

        vec3 col = mix(ash, deepRed, smoothstep(0.18, 0.55, cracks));
        col = mix(col, brightAmber * pulse, smoothstep(0.52, 0.88, cracks));
        col *= smoothstep(1.05, 0.45, r); // darker toward stone wall edge
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const emberBed = new THREE.Mesh(new THREE.CircleGeometry(pitInnerR + 0.02, 48), emberBedMat);
  emberBed.rotation.x = -Math.PI / 2;
  emberBed.position.set(0, 0.09, pitZ);
  group.add(emberBed);

  // 64 smooth charred dark volcanic coal chunks (dark tops + fiery glow peeking from underneath!)
  const coalGeo = new THREE.SphereGeometry(0.115, 10, 8);
  const coalPos = coalGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < coalPos.count; i++) {
    const vx = coalPos.getX(i);
    const vy = coalPos.getY(i);
    const vz = coalPos.getZ(i);
    const jitter = 0.82 + 0.24 * Math.sin(vx * 22 + vy * 15 + vz * 19);
    coalPos.setXYZ(i, vx * jitter, vy * jitter * 0.58, vz * jitter);
  }
  coalGeo.computeVertexNormals();

  const coalMat = new THREE.MeshStandardMaterial({
    color: 0x030304,
    roughness: 0.98,
    metalness: 0.0,
    emissive: 0x160300,
    emissiveIntensity: 0.18,
  });

  const coalsMesh = new THREE.InstancedMesh(coalGeo, coalMat, 64);
  const dummy = new THREE.Object3D();
  let s = 4201;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 64; i++) {
    const rad = Math.sqrt(rand()) * (pitInnerR - 0.16);
    const ang = rand() * Math.PI * 2;
    const sc = 0.65 + rand() * 0.85;
    dummy.position.set(Math.cos(ang) * rad, 0.105 + (1 - rad / pitInnerR) * 0.045, pitZ + Math.sin(ang) * rad);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    dummy.scale.set(sc * 1.15, sc * 0.72, sc);
    dummy.updateMatrix();
    coalsMesh.setMatrixAt(i, dummy.matrix);
  }
  coalsMesh.castShadow = true;
  coalsMesh.receiveShadow = true;
  group.add(coalsMesh);

  // Soft drifting heat-steam billboards rising out of the coals under the floating Ife head
  const steamSprites: Array<{ sprite: THREE.Sprite; baseX: number; baseZ: number; phase: number }> = [];
  for (let i = 0; i < 7; i++) {
    const smat = new THREE.SpriteMaterial({
      map: textures.steamPuff,
      color: 0xffb478,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(smat);
    const ang = (i / 7) * Math.PI * 2;
    const bx = Math.cos(ang) * 0.75;
    const bz = pitZ + Math.sin(ang) * 0.65;
    sp.position.set(bx, 0.45, bz);
    sp.scale.set(1.25, 0.9, 1);
    group.add(sp);
    steamSprites.push({ sprite: sp, baseX: bx, baseZ: bz, phase: i * 1.3 });
  }

  // 4. Blood Oath Crimson Water-Sheen Pulse Ring around the Fire-Pit
  const oathMat = new THREE.MeshBasicMaterial({
    color: 0xc4161c,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const oathRing = new THREE.Mesh(new THREE.RingGeometry(pitOuterR + 0.12, pitOuterR + 0.26, 64), oathMat);
  oathRing.rotation.x = -Math.PI / 2;
  oathRing.position.set(0, 0.015, pitZ);
  group.add(oathRing);

  const brazierPositions = [
    new THREE.Vector3(0, 0.22, pitZ),
    new THREE.Vector3(-0.65, 0.22, pitZ + 0.2),
    new THREE.Vector3(0.65, 0.22, pitZ + 0.2),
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
      skyDomeMat.uniforms.uTime.value = t;
      emberBedMat.uniforms.uTime.value = t;
      coalMat.emissiveIntensity = 0.18 + Math.sin(t * 3.1) * 0.06;

      for (const st of steamSprites) {
        const cycle = ((t * 0.28 + st.phase) % 1.0);
        st.sprite.position.y = 0.28 + cycle * 0.95;
        st.sprite.position.x = st.baseX + Math.sin(t * 0.7 + st.phase) * 0.18;
        st.sprite.material.opacity = Math.sin(cycle * Math.PI) * 0.18;
      }

      if (bloodOathActive) {
        oathMat.opacity = 0.55 + Math.sin(t * 5.2) * 0.25;
      }
    },
  };
}
