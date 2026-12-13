import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import { tickTime, time, tween, updateTweens, clearTweens } from "../core/time";
import { QualityMonitor, type QualitySetting, type QualityTier } from "../core/quality";
import { createSanctumTextures, type SanctumTextureLibrary } from "./ProceduralTextures";
import { VignetteGrainShader } from "./Shaders";
import { buildSanctuaryAndTable, type SanctumTableRig } from "./TableBuilder";
import { ParticleSystem } from "./ParticleSystem";
import { ChaliceCarouselRig } from "./ChaliceMesh";
import { OracleAndCandlesRig } from "./OracleEntity";
import { ArtifactsTrayRig, type ArtifactId, type ArtifactInventoryCounts } from "./ArtifactsMesh";
import { CameraRig, type CameraPreset } from "./CameraRig";
import { StormRainSystem } from "./rain";
import { StormLightningSystem } from "./lightning";

export interface ArtifactHoverEvent {
  id: ArtifactId | null;
  screenX: number;
  screenY: number;
}

export interface SceneCallbacks {
  onArtifactClick: (id: ArtifactId) => void;
  onArtifactHover: (ev: ArtifactHoverEvent) => void;
  onContextLost: () => void;
  onQualityChange?: (tier: QualityTier) => void;
}

export class SceneManager {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly cameraRig: CameraRig;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly hitPass: ShaderPass;
  private readonly textures: SanctumTextureLibrary;
  private readonly envRenderTarget: THREE.WebGLRenderTarget;
  private readonly qualityMonitor: QualityMonitor;

  private readonly tableRig: SanctumTableRig;
  private readonly particles: ParticleSystem;
  private readonly rain: StormRainSystem;
  private readonly lightning: StormLightningSystem;
  public readonly chalices: ChaliceCarouselRig;
  public readonly oracle: OracleAndCandlesRig;
  public readonly artifacts: ArtifactsTrayRig;

  private readonly moonKey: THREE.DirectionalLight;
  private readonly goldRimSpot: THREE.SpotLight;
  private readonly revealLight: THREE.PointLight;
  private revealLightIntensity = 0;

  private chromaticCurrent = 0;
  private lowHealthMode = false;
  private lowHealthMix = 0;
  private desatTarget = 0;
  private totalCandlesAlive = 6;
  private bloodOathActive = false;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly callbacks: SceneCallbacks;

  private rafId: number | null = null;
  private lastTime = performance.now();
  private reducedMotion = false;
  private lastHoveredId: ArtifactId | null = null;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.qualityMonitor = new QualityMonitor((droppedTier) => {
      this.applyQualityProfile(this.qualityMonitor.getProfile());
      this.callbacks.onQualityChange?.(droppedTier);
    });
    const initProfile = this.qualityMonitor.getProfile();

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, initProfile.pixelRatioCap));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = initProfile.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x131d2b);
    this.scene.fog = new THREE.FogExp2(0x182434, 0.016);

    this.cameraRig = new CameraRig(width / height);
    this.cameraRig.setReducedMotion(this.reducedMotion);

    this.textures = createSanctumTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Storm sky PMREM environment map (drives metallic gold & wet stone reflections; 3D skyDome renders background)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    this.envRenderTarget = pmrem.fromEquirectangular(this.textures.skyEquirect);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();

    this.particles = new ParticleSystem();
    this.tableRig = buildSanctuaryAndTable(this.textures);
    this.chalices = new ChaliceCarouselRig(this.textures, this.particles, initProfile.chaliceSegments);
    this.oracle = new OracleAndCandlesRig(this.textures, this.particles, initProfile.maxLampLights);
    this.artifacts = new ArtifactsTrayRig(this.textures);
    this.rain = new StormRainSystem(this.textures, initProfile.rainCount, initProfile.splashCount);

    this.lightning = new StormLightningSystem({
      onScreenFlash: (opacity) => {
        this.hitPass.uniforms.uFlash.value = this.reducedMotion ? opacity * 0.25 : opacity;
      },
      onBloomBoost: (strength) => {
        this.bloomPass.strength = strength;
      },
      onChromaticPulse: (strength) => {
        if (!this.reducedMotion && this.qualityMonitor.getProfile().chromaticEnabled) {
          this.chromaticCurrent = Math.max(this.chromaticCurrent, strength);
        }
      },
      onShake: (amp) => {
        this.cameraRig.triggerShake(amp);
      },
    });

    this.scene.add(
      this.tableRig.group,
      this.chalices.group,
      this.oracle.group,
      this.artifacts.group,
      this.particles.group,
      this.rain.group,
      this.lightning.group,
    );

    this.particles.setAmbientSources([
      ...this.tableRig.brazierPositions,
      ...this.oracle.getFlameOrigins(),
    ]);

    // Storm Sky + Warm Coal Hearth Lighting Rig (matches concept_master.jpg clarity & wet-stone contrast)
    const hemi = new THREE.HemisphereLight(0x7ca2cc, 0x3d2514, 1.25);
    this.scene.add(hemi);

    this.moonKey = new THREE.DirectionalLight(0xc2dcfa, 2.35);
    this.moonKey.position.set(-5.5, 9.5, 5.0);
    this.moonKey.castShadow = initProfile.shadowsEnabled;
    if (initProfile.shadowMapSize > 0) {
      this.moonKey.shadow.mapSize.set(initProfile.shadowMapSize, initProfile.shadowMapSize);
    }
    this.moonKey.shadow.camera.near = 1;
    this.moonKey.shadow.camera.far = 28;
    this.moonKey.shadow.camera.left = -8;
    this.moonKey.shadow.camera.right = 8;
    this.moonKey.shadow.camera.top = 8;
    this.moonKey.shadow.camera.bottom = -8;
    this.moonKey.shadow.bias = -0.0005;
    this.scene.add(this.moonKey);

    // Gold rim spotlight aimed at active front chalice (shifts crimson on low health)
    this.goldRimSpot = new THREE.SpotLight(0xffc857, 60, 16, 0.38, 0.6, 1.6);
    this.goldRimSpot.position.set(0.6, 5.2, 4.4);
    this.goldRimSpot.target.position.set(0, 1.45, 2.55);
    this.scene.add(this.goldRimSpot, this.goldRimSpot.target);

    this.revealLight = new THREE.PointLight(0xffc857, 0, 8, 1.6);
    this.revealLight.position.set(0, 1.7, 2.55);
    this.scene.add(this.revealLight);

    // Section 14 Post Processing Order: cinematic bloom threshold so gold & stone stay razor-sharp
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.cameraRig.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width * initProfile.bloomScale, height * initProfile.bloomScale),
      0.28,
      0.42,
      1.08,
    );
    this.bloomPass.enabled = initProfile.bloomEnabled;
    this.composer.addPass(this.bloomPass);

    this.hitPass = new ShaderPass(VignetteGrainShader);
    this.composer.addPass(this.hitPass);
    this.composer.addPass(new OutputPass());

    window.addEventListener("resize", this.onResize);
    this.renderer.domElement.addEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.addEventListener("click", this.onClick);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost);

    this.startLoop();
  }

  public setQuality(setting: QualitySetting): QualityTier {
    const profile = this.qualityMonitor.setSetting(setting);
    this.applyQualityProfile(profile);
    return profile.tier;
  }

  public getQualitySetting(): QualitySetting {
    return this.qualityMonitor.getSetting();
  }

  public getActiveQualityTier(): QualityTier {
    return this.qualityMonitor.getActiveTier();
  }

  private applyQualityProfile(profile: ReturnType<QualityMonitor["getProfile"]>): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatioCap));
    this.renderer.shadowMap.enabled = profile.shadowsEnabled;
    this.moonKey.castShadow = profile.shadowsEnabled;
    if (profile.shadowMapSize > 0) {
      this.moonKey.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      this.moonKey.shadow.map?.dispose();
      this.moonKey.shadow.map = null;
    }
    this.bloomPass.enabled = profile.bloomEnabled;
    this.bloomPass.setSize(width * profile.bloomScale, height * profile.bloomScale);
    this.rain.rebuild(profile.rainCount, profile.splashCount);
  }

  /** Section 13.2: Slow-motion drink/offer beat (time.scale -> 0.3 then back to 1). */
  public triggerSlowMotionBeat(durationRealSec = 0.7): void {
    const targetScale = this.reducedMotion ? 0.65 : 0.3;
    const hold = this.reducedMotion ? 0.25 : durationRealSec;
    void tween(0.25, (k) => {
      time.scale = 1 - (1 - targetScale) * k;
    }, undefined, true).then(() =>
      tween(hold, () => {}, undefined, true),
    ).then(() =>
      tween(0.4, (k) => {
        time.scale = targetScale + (1 - targetScale) * k;
      }, undefined, true),
    );
  }

  /** Fires Sàngó's jagged lightning bolt directly onto the victim's extinguishing oil lamp. */
  public triggerVenomLightning(victim: "PLAYER" | "ORACLE", hpAfterHit: number, damage: number): void {
    const targetPos = this.oracle.getLampStrikePosition(victim, hpAfterHit);
    this.lightning.triggerStrike(targetPos, damage, this.bloodOathActive);
    this.particles.burstReveal(targetPos, true);
    if (damage >= 2) {
      const secondPos = this.oracle.getLampStrikePosition(victim, Math.max(0, hpAfterHit + 1));
      window.setTimeout(() => {
        if (!this.disposed) {
          this.lightning.triggerStrike(secondPos, 2, this.bloodOathActive);
          this.particles.burstReveal(secondPos, true);
        }
      }, 180);
    }
  }

  /** Rain momentarily goes quiet & warm golden shimmer blooms on Nectar relief. */
  public triggerNectarRelief(): void {
    this.rain.triggerNectarCalm(0.85);
    this.flashRevealLight("#FFC857", 3.2);
  }

  /** Updates dynamic vignette, low-health crimson storm dread, and death desaturation. */
  public syncCandleMood(playerHp: number, oracleHp: number, finished: boolean): void {
    this.totalCandlesAlive = Math.max(0, Math.min(6, playerHp + oracleHp));
    this.lowHealthMode = !finished && (playerHp === 1 || oracleHp === 1);
    this.rain.setLowHealth(this.lowHealthMode);
    this.desatTarget = finished ? 0.72 : 0.0;
    if (finished && !this.reducedMotion) {
      void tween(0.5, (k) => {
        time.scale = 1 - 0.85 * k;
      }, undefined, true).then(() =>
        tween(0.8, (k) => {
          time.scale = 0.15 + 0.85 * k;
        }, undefined, true),
      );
    }
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraRig.setPreset(preset);
  }

  public triggerShake(amount = 0.06): void {
    this.cameraRig.triggerShake(amount);
  }

  public flashRevealLight(hexColor: string, intensity = 2.8): void {
    this.revealLight.color.set(hexColor);
    this.revealLightIntensity = Math.min(4.0, intensity);
  }

  public setBloodOathActive(active: boolean): void {
    this.bloodOathActive = active;
    this.tableRig.setBloodOathActive(active);
    this.chalices.setBloodOathActive(active);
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
    const goldColor = new THREE.Color(0xffc857);
    const crimsonColor = new THREE.Color(0xc4161c);

    const tick = (now: number) => {
      if (this.disposed) return;
      const realDt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      this.qualityMonitor.sampleFrame(realDt);
      tickTime(realDt);
      updateTweens(realDt);

      // Update lightning in real time (ignores slow motion)
      this.lightning.update(realDt);

      // Low-health crimson rim light override + rain slow + red post tint
      const targetLow = this.lowHealthMode ? 1.0 : 0.0;
      this.lowHealthMix += (targetLow - this.lowHealthMix) * (1 - Math.exp(-3.0 * realDt));
      this.goldRimSpot.color.copy(goldColor).lerp(crimsonColor, this.lowHealthMix);
      this.goldRimSpot.intensity = 60 * (1 + 0.3 * this.lowHealthMix);

      // Follow active front chalice with the gold/crimson rim spotlight
      const activePos = this.chalices.getActivePedestalWorldPos();
      this.goldRimSpot.target.position.lerp(activePos, 1 - Math.exp(-6.0 * realDt));
      this.revealLight.position.copy(activePos);

      if (this.revealLightIntensity > 0.01) {
        this.revealLightIntensity = Math.max(0, this.revealLightIntensity - realDt * 3.0);
        this.revealLight.intensity = this.revealLightIntensity * 6.0;
      } else {
        this.revealLight.intensity = 0;
      }

      // Post-processing hit pass uniforms
      this.chromaticCurrent = Math.max(0, this.chromaticCurrent - realDt * 0.032);
      const targetVig = 0.25 + (0.12 * (6 - this.totalCandlesAlive)) / 5;
      this.hitPass.uniforms.uTime.value = time.now;
      this.hitPass.uniforms.uCA.value = this.chromaticCurrent;
      this.hitPass.uniforms.uVignette.value +=
        (targetVig - this.hitPass.uniforms.uVignette.value) * (1 - Math.exp(-4.0 * realDt));
      this.hitPass.uniforms.uRedTint.value = this.lowHealthMix * 0.35;
      this.hitPass.uniforms.uDesat.value +=
        (this.desatTarget - this.hitPass.uniforms.uDesat.value) * (1 - Math.exp(-2.5 * realDt));

      // Scaled-time systems (all respond to slow motion!)
      this.tableRig.update(time.now);
      this.chalices.update(time.dt, time.now);
      this.oracle.update(time.dt, time.now, this.reducedMotion);
      this.artifacts.update(time.dt, time.now);
      this.particles.update(time.dt);
      this.rain.update(time.dt, time.now, this.lightning.flashIntensity);
      this.cameraRig.update(realDt, time.now);

      this.composer.render();
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    clearTweens();
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.onResize);
    this.renderer.domElement.removeEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.removeEventListener("click", this.onClick);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);

    this.chalices.dispose();
    this.oracle.dispose();
    this.particles.dispose();
    this.rain.dispose();
    this.lightning.dispose();
    this.textures.dispose();
    this.envRenderTarget.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
