import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { createSanctumTextures, type SanctumTextureLibrary } from "./ProceduralTextures";
import { VignetteGrainShader } from "./Shaders";
import { buildSanctuaryAndTable, type SanctumTableRig } from "./TableBuilder";
import { ParticleSystem } from "./ParticleSystem";
import { ChaliceCarouselRig } from "./ChaliceMesh";
import { OracleAndCandlesRig } from "./OracleEntity";
import { ArtifactsTrayRig, type ArtifactId, type ArtifactInventoryCounts } from "./ArtifactsMesh";
import { CameraRig, type CameraPreset } from "./CameraRig";

export interface ArtifactHoverEvent {
  id: ArtifactId | null;
  screenX: number;
  screenY: number;
}

export interface SceneCallbacks {
  onArtifactClick: (id: ArtifactId) => void;
  onArtifactHover: (ev: ArtifactHoverEvent) => void;
  onContextLost: () => void;
}

export class SceneManager {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly cameraRig: CameraRig;
  private readonly composer: EffectComposer;
  private readonly vignettePass: ShaderPass;
  private readonly textures: SanctumTextureLibrary;
  private readonly envRenderTarget: THREE.WebGLRenderTarget;

  private readonly tableRig: SanctumTableRig;
  private readonly particles: ParticleSystem;
  public readonly chalices: ChaliceCarouselRig;
  public readonly oracle: OracleAndCandlesRig;
  public readonly artifacts: ArtifactsTrayRig;

  private readonly playerCandleLight: THREE.PointLight;
  private readonly oracleCandleLight: THREE.PointLight;
  private readonly revealLight: THREE.PointLight;
  private revealLightIntensity = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly callbacks: SceneCallbacks;

  private rafId: number | null = null;
  private lastTime = performance.now();
  private elapsed = 0;
  private reducedMotion = false;
  private lastHoveredId: ArtifactId | null = null;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#101728");
    this.scene.fog = new THREE.FogExp2("#141C2E", 0.032);

    // Crisp studio reflection environment for hammered bronze, wet basalt clearcoat & glass lenses
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.52;
    roomEnv.dispose();
    pmrem.dispose();

    this.cameraRig = new CameraRig(width / height);
    this.cameraRig.setReducedMotion(this.reducedMotion);

    this.textures = createSanctumTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.particles = new ParticleSystem();
    this.tableRig = buildSanctuaryAndTable(this.textures);
    this.chalices = new ChaliceCarouselRig(this.textures, this.particles);
    this.oracle = new OracleAndCandlesRig(this.textures, this.particles);
    this.artifacts = new ArtifactsTrayRig(this.textures);

    this.scene.add(
      this.tableRig.group,
      this.chalices.group,
      this.oracle.group,
      this.artifacts.group,
      this.particles.group,
    );

    this.particles.setAmbientSources([
      ...this.tableRig.brazierPositions,
      ...this.oracle.getFlameOrigins(),
    ]);

    // Golden-Hour Dusk + Cool Twilight Impluvium Lighting Rig (High Clarity & Crisp Silhouettes)
    const hemi = new THREE.HemisphereLight("#8AB4E8", "#5A3A24", 0.72);
    this.scene.add(hemi);

    // Diagonal warm West African golden-hour sun raking across terracotta arches, bronze & wet stone
    const goldenSun = new THREE.DirectionalLight("#FFC67A", 2.85);
    goldenSun.position.set(3.8, 3.6, 2.2);
    goldenSun.castShadow = true;
    goldenSun.shadow.mapSize.set(2048, 2048);
    goldenSun.shadow.camera.near = 0.5;
    goldenSun.shadow.camera.far = 14;
    goldenSun.shadow.camera.left = -3.2;
    goldenSun.shadow.camera.right = 3.2;
    goldenSun.shadow.camera.top = 3.2;
    goldenSun.shadow.camera.bottom = -3.2;
    goldenSun.shadow.bias = -0.0005;
    goldenSun.shadow.normalBias = 0.02;
    this.scene.add(goldenSun);

    // Cool twilight sky rim light carving razor-sharp silhouettes on the mask & chalices
    const twilightRim = new THREE.DirectionalLight("#7EB8FF", 1.55);
    twilightRim.position.set(-2.8, 2.8, -3.6);
    this.scene.add(twilightRim);

    // Focused golden sunbeam pool on the raised active front chalice
    const activeSpot = new THREE.SpotLight("#FFE2AD", 2.4, 8.5, 0.52, 0.55, 1.3);
    activeSpot.position.set(0.45, 3.2, 1.15);
    activeSpot.target.position.set(0, 0.45, 0.72);
    this.scene.add(activeSpot, activeSpot.target);

    this.playerCandleLight = new THREE.PointLight("#FFA844", 1.25, 3.0, 1.8);
    this.playerCandleLight.position.set(-0.95, 0.26, 0.68);
    this.scene.add(this.playerCandleLight);

    this.oracleCandleLight = new THREE.PointLight("#FFA844", 1.25, 3.0, 1.8);
    this.oracleCandleLight.position.set(0.95, 0.26, -0.68);
    this.scene.add(this.oracleCandleLight);

    this.revealLight = new THREE.PointLight("#FFD166", 0, 3.5, 1.8);
    this.revealLight.position.set(0, 0.55, 0.72);
    this.scene.add(this.revealLight);

    // Post-Processing Composer (tight bloom threshold so only glints & flames bloom)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.cameraRig.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.22, 0.28, 1.15);
    this.composer.addPass(bloom);
    this.composer.addPass(new OutputPass());
    this.vignettePass = new ShaderPass(VignetteGrainShader);
    this.composer.addPass(this.vignettePass);

    // Event bindings
    window.addEventListener("resize", this.onResize);
    this.renderer.domElement.addEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.addEventListener("click", this.onClick);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost);

    this.startLoop();
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraRig.setPreset(preset);
  }

  public triggerShake(amount = 0.035): void {
    this.cameraRig.triggerShake(amount);
  }

  public flashRevealLight(hexColor: string, intensity = 2.4): void {
    this.revealLight.color.set(hexColor);
    this.revealLightIntensity = Math.min(2.6, intensity);
  }

  public setBloodOathActive(active: boolean): void {
    this.tableRig.setBloodOathActive(active);
  }

  public syncInventory(inv: ArtifactInventoryCounts, playerCanAct: boolean): void {
    this.artifacts.setInventory(inv, playerCanAct);
  }

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.cameraRig.camera);
    const hits = this.raycaster.intersectObjects(this.artifacts.interactables, false);
    const hovered = hits.length > 0 ? (hits[0].object.userData.artifactId as ArtifactId) : null;

    this.artifacts.setHovered(hovered);
    this.renderer.domElement.style.cursor = hovered ? "pointer" : "default";

    if (hovered !== this.lastHoveredId || hovered !== null) {
      this.lastHoveredId = hovered;
      this.callbacks.onArtifactHover({
        id: hovered,
        screenX: e.clientX,
        screenY: e.clientY,
      });
    }
  };

  private onClick = (e: MouseEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.cameraRig.camera);
    const hits = this.raycaster.intersectObjects(this.artifacts.interactables, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.artifactId as ArtifactId;
      this.callbacks.onArtifactClick(id);
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.callbacks.onContextLost();
  };

  private onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.cameraRig.setAspect(width / height);
  };

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += dt;

      // Candle flicker
      if (!this.reducedMotion) {
        const f1 = 1.0 + 0.08 * Math.sin(this.elapsed * 7.3) + 0.05 * Math.sin(this.elapsed * 17.1);
        const f2 = 1.0 + 0.08 * Math.sin(this.elapsed * 6.9 + 2.1) + 0.05 * Math.sin(this.elapsed * 19.3);
        this.playerCandleLight.intensity = 0.95 * f1;
        this.oracleCandleLight.intensity = 0.95 * f2;
      }

      if (this.revealLightIntensity > 0.01) {
        this.revealLightIntensity *= Math.exp(-3.2 * dt);
        this.revealLight.intensity = this.revealLightIntensity;
      } else {
        this.revealLight.intensity = 0;
      }

      this.tableRig.update(this.elapsed);
      this.chalices.update(dt, this.elapsed);
      this.oracle.update(dt, this.elapsed, this.reducedMotion);
      this.artifacts.update(dt, this.elapsed);
      this.particles.update(dt);
      this.cameraRig.update(dt, this.elapsed);

      this.vignettePass.uniforms.uTime.value = this.reducedMotion ? 0 : this.elapsed;

      this.composer.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.onResize);
    this.renderer.domElement.removeEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.removeEventListener("click", this.onClick);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);

    this.textures.dispose();
    this.envRenderTarget.dispose();
    this.chalices.dispose();
    this.oracle.dispose();
    this.artifacts.dispose();
    this.particles.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
