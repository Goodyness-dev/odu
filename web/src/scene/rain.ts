import * as THREE from "three";
import type { SanctumTextureLibrary } from "./ProceduralTextures";

interface SplashDecal {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
}

/**
 * Single-draw-call instanced diagonal storm rain + wet basalt floor splash decals.
 * Reads from global scaled time so slow motion slows every raindrop smoothly.
 */
export class StormRainSystem {
  public readonly group = new THREE.Group();

  private rainMesh: THREE.Mesh | null = null;
  private rainMat: THREE.ShaderMaterial | null = null;
  private readonly splashes: SplashDecal[] = [];
  private readonly textures: SanctumTextureLibrary;
  private calmTarget = 1.0;
  private calmCurrent = 1.0;
  private nectarCalmTimer = 0;
  private lowHealthCalm = 1.0;
  private currentRainCount = 0;

  constructor(textures: SanctumTextureLibrary, rainCount: number, splashCount: number) {
    this.textures = textures;
    this.group.name = "StormRainSystem";
    this.rebuild(rainCount, splashCount);
  }

  public rebuild(rainCount: number, splashCount: number): void {
    if (this.currentRainCount === rainCount && this.splashes.length === splashCount) return;
    this.clearMeshes();
    this.currentRainCount = rainCount;

    // 1. Single-draw-call InstancedBufferGeometry rain streaks (fine, cinematic storm rain)
    const baseQuad = new THREE.PlaneGeometry(0.0085, 0.88);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseQuad.index;
    geo.attributes.position = baseQuad.attributes.position;
    geo.attributes.uv = baseQuad.attributes.uv;
    geo.instanceCount = rainCount;

    const seeds = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      seeds[i * 3 + 0] = Math.random();
      seeds[i * 3 + 1] = Math.random();
      seeds[i * 3 + 2] = Math.random();
    }
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 3));

    this.rainMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: 22.0 },
        uWind: { value: new THREE.Vector2(2.2, 0.4) },
        uCalm: { value: 1.0 },
        uFlash: { value: 0.0 },
        uMap: { value: this.textures.rainStreak },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uSpeed;
        uniform vec2 uWind;
        uniform float uCalm;
        varying vec2 vUv;
        varying float vAlpha;

        void main() {
          vUv = uv;
          vec3 p;
          p.x = (aSeed.x * 24.0) - 12.0;
          p.z = (aSeed.z * 24.0) - 10.0;
          float fall = mod(aSeed.y * 18.0 + uTime * uSpeed * uCalm, 18.0);
          p.y = 16.5 - fall;
          p.xz += uWind * (fall / 18.0);

          // Billboard horizontally around the slanted fall axis toward the camera
          vec3 fallAxis = normalize(vec3(uWind.x / 18.0, -1.0, uWind.y / 18.0));
          vec3 toCam = normalize(cameraPosition - p);
          vec3 side = normalize(cross(toCam, fallAxis));

          vec3 worldPos = p + side * position.x + (-fallAxis) * position.y;
          vAlpha = smoothstep(0.0, 2.0, p.y) * smoothstep(16.5, 13.5, p.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uFlash;
        uniform float uCalm;
        varying vec2 vUv;
        varying float vAlpha;

        void main() {
          vec4 s = texture2D(uMap, vUv);
          vec3 tint = mix(vec3(0.72, 0.84, 1.0), vec3(0.95, 0.98, 1.0), uFlash);
          float a = s.a * vAlpha * (0.16 + uFlash * 0.55) * mix(0.45, 1.0, uCalm);
          if (a < 0.01) discard;
          gl_FragColor = vec4(tint * a, a);
        }
      `,
    });

    this.rainMesh = new THREE.Mesh(geo, this.rainMat);
    this.rainMesh.frustumCulled = false;
    this.group.add(this.rainMesh);
    baseQuad.dispose();

    // 2. Wet basalt floor splash ring decals
    const splashGeo = new THREE.PlaneGeometry(0.18, 0.18);
    for (let i = 0; i < splashCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.spark,
        color: "#bcd4ff",
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(splashGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      this.respawnSplash(mesh);
      this.group.add(mesh);
      this.splashes.push({
        mesh,
        mat,
        age: Math.random() * 0.65,
        life: 0.35 + Math.random() * 0.3,
      });
    }
  }

  private respawnSplash(mesh: THREE.Mesh): void {
    const r = Math.sqrt(Math.random()) * 8.2;
    const a = Math.random() * Math.PI * 2;
    mesh.position.set(Math.cos(a) * r, 0.012, Math.sin(a) * r);
  }

  /** Rain momentarily goes quiet (0.15x) on Nectar relief for ~0.85s. */
  public triggerNectarCalm(duration = 0.85): void {
    this.nectarCalmTimer = Math.max(this.nectarCalmTimer, duration);
  }

  /** Low health slows storm rain to 55% speed. */
  public setLowHealth(low: boolean): void {
    this.lowHealthCalm = low ? 0.55 : 1.0;
  }

  public update(scaledDt: number, scaledTime: number, flashIntensity: number): void {
    if (this.nectarCalmTimer > 0) {
      this.nectarCalmTimer = Math.max(0, this.nectarCalmTimer - scaledDt);
    }
    this.calmTarget = this.nectarCalmTimer > 0 ? 0.15 : this.lowHealthCalm;
    this.calmCurrent += (this.calmTarget - this.calmCurrent) * (1 - Math.exp(-5.0 * scaledDt));

    if (this.rainMat) {
      this.rainMat.uniforms.uTime.value = scaledTime;
      this.rainMat.uniforms.uCalm.value = this.calmCurrent;
      this.rainMat.uniforms.uFlash.value = Math.min(1, flashIntensity);
    }

    for (const sp of this.splashes) {
      sp.age += scaledDt * this.calmCurrent;
      if (sp.age >= sp.life) {
        sp.age = 0;
        sp.life = 0.3 + Math.random() * 0.28;
        this.respawnSplash(sp.mesh);
      }
      const k = sp.age / sp.life;
      sp.mesh.scale.setScalar(0.35 + k * 1.45);
      sp.mat.opacity = Math.sin(k * Math.PI) * 0.28 * this.calmCurrent;
    }
  }

  private clearMeshes(): void {
    if (this.rainMesh) {
      this.group.remove(this.rainMesh);
      this.rainMesh.geometry.dispose();
      this.rainMat?.dispose();
      this.rainMesh = null;
      this.rainMat = null;
    }
    for (const sp of this.splashes) {
      this.group.remove(sp.mesh);
      sp.mesh.geometry.dispose();
      sp.mat.dispose();
    }
    this.splashes.length = 0;
  }

  public dispose(): void {
    this.clearMeshes();
  }
}
