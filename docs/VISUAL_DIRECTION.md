# ODÙ: THE ORACLE'S CHALICE — Three.js Visual Direction & Aesthetic Specification

> **Project:** ODÙ: The Oracle's Chalice (Zama Developer Program Season 5: Confidential Gaming Bounty)  
> **Rendering Engine:** Three.js (`three@^0.187.0`) + Custom GLSL Shaders + Post-Processing (`EffectComposer`)  
> **Core Aesthetic Pillar:** *Ceremonial Chiaroscuro* — turning cryptographic latency into physical ritual suspense.

---

## 1. Concept & Art Direction — "Ceremonial Chiaroscuro"

### 1.1 Setting & Atmosphere
The player sits inside an ancient, candlelit West African–inspired divination sanctum. The camera looks across a heavy octagonal table carved from aged **Iroko hardwood**, inlaid with a rotating **hammered-bronze astrological carousel**. Upon that ring sit **six ceremonial chalices**, each capped with a dark **obsidian wax seal** bearing faint golden cryptographic runes. Across the table sits **The Oracle** — a silent, masked entity draped in obsidian cloth, lit from below by warm palm-oil candle flames and rim-lit from behind by cool moonlight/slate ether.

Every interaction is **diegetic** (grounded inside the 3D scene rather than floating in generic 2D SaaS cards):
* **Encrypted state** looks like swirling dark-gold vapor trapped beneath an obsidian seal.
* **Player health (3 HP)** is represented by three physical beeswax life candles flanking each side of the table — taking damage literally snuffs a flame into curling smoke.
* **Tactical items** are four physical ritual artifacts resting within arm's reach on the player's side of the table, clickable via 3D raycasting with hover elevation, rim illumination, and resonant chimes.

### 1.2 Strict Anti-Slop Design Rules
1. **Zero "Cyberpunk Purple/Blue Neon":** No grid floors, no wireframe synthwave mountains, no generic sci-fi laser HUDs. The mood is tactile, ancient, smoky, and precious — closer to *Inscryption* meets *Yoruba bronze craftsmanship* and *Buckshot Roulette* tension.
2. **Zero Raw Primitives:** Never leave an untextured `BoxGeometry` or flat `MeshBasicMaterial` on screen. Every surface carries procedural PBR maps (`map`, `roughnessMap`, `bumpMap`, and `metalnessMap` where metallic) generated at startup on offscreen HTML5 `<canvas>` elements.
3. **Zero External Asset Fragility:** 100% of geometry, PBR textures, GLSL shaders, particle sprites, and synthesized audio are generated procedurally in TypeScript. Zero external `.glb`, `.hdr`, or `.mp3` CDN requests that could 404, stall, or break during live Sepolia judging.
4. **Visual Storytelling Over Text:** Before a round begins, emerald **Venom** and amber **Nectar** beads physically drop onto a bronze balance dish, rise into the six chalices, seal themselves, and spin in a 3D shuffle — teaching the player *"2 Venom, 4 Nectar — order encrypted on-chain"* without a wall of instructions.

### 1.3 Color Palette & Emissive Bloom Budget
Selective bloom (`UnrealBloomPass` threshold `0.82`) requires strict separation between **diffuse/PBR scene colors** (luminance `< 0.75`) and **emissive focal elements** (HDR/emissive intensity `> 1.2`).

| Token | Hex | Linear / Temp Equivalent | Material / Usage | Emissive Intensity |
| :--- | :--- | :--- | :--- | :--- |
| **Obsidian Void** | `#09080A` | Deep night chamber | Scene background, exponential fog (`FogExp2`), shadow troughs | `0.0` |
| **Aged Iroko** | `#2A1A12` | Dark oiled hardwood | Octagonal table top, chamber pillars, mask base | `0.0` |
| **Charred Ebony** | `#141013` | Burnt wood / basalt | Obsidian wax lids, pedestal plinth, Oracle robes | `0.0` |
| **Hammered Bronze** | `#B68D4C` | Warm antique brass (`metalness: 0.88`) | Chalice bodies, carousel ring, artifact trims, inlay | `0.0` (subtle `0.05` rim on hover) |
| **Terracotta Ochre** | `#8C3B2B` | Fired clay accent | Engraved table ring border, candle saucers | `0.0` |
| **Warm Candlelight** | `#FFB347` | `2200K` palm-oil flame | Key `PointLight`s, beeswax candle flames | `2.2` (blooms softly) |
| **Sacred Nectar** | `#F5A623` / `#FFD166` | Liquid amber honey | Safe chalice liquid, Antidote vial, Nectar beads | `1.6` |
| **Bioluminescent Venom** | `#00E676` / `#00FFA3` | Supernatural emerald toxin | Poisoned chalice liquid, Venom beads, hit flash | `2.4` |
| **Blood Oath Crimson** | `#C1121F` / `#FF2A3B` | Ritual cinnabar | Blood Oath seal rune, double-damage table halo | `1.9` |
| **Oracle's Eye Gold** | `#FFE8A3` | Ethereal divination light | Private peek (`FHE.allow`) X-ray scan beam & iris | `2.6` |
| **Moonlit Slate Rim** | `#4A6582` | `6500K` cool backlight | Rim `DirectionalLight` separating Oracle silhouette | `0.0` (light only) |

---

## 2. Scene Graph & Spatial Layout (Metric Coordinate System)

All coordinates are in **meters** (`1 unit = 1m`), `Y-up`, right-handed, with the center of the ritual table surface at `(0, 0, 0)`.

```text
Scene (background: #09080A, FogExp2(#09080A, 0.14))
├── SanctuaryRoom
│   ├── FloorDisc (y = -0.78m, radius = 6.0m, dark slate/sandstone)
│   ├── CarvedPillars[4] (radius = 3.2m at ±45°, ±135°, dark wood + bronze bands)
│   └── IncenseBraziers[2] (x = ±1.45m, y = -0.35m, z = -0.95m)
├── LightingRig
│   ├── AmbientFill (HemisphereLight #3A2820 / #09080A, intensity 0.35)
│   ├── OverheadSanctumSpot (SpotLight at (0, 2.8, 0.1), shadows 1024x1024)
│   ├── OverheadLightShaft (additive tapered cone mesh, opacity 0.045)
│   ├── OracleBackRim (DirectionalLight from (0, 1.8, -3.2) -> #4A6582)
│   ├── PlayerCandleLight (PointLight at (-0.62, 0.24, 0.62), noisy flicker)
│   ├── OracleCandleLight (PointLight at (0.62, 0.24, -0.62), noisy flicker)
│   └── ActiveRevealLight (dynamic PointLight at (0, 0.35, 0), fades in on reveal)
├── RitualTable (centered at (0, 0, 0), top surface y = 0.0m)
│   ├── TableTopMesh (Octagonal CylinderGeometry, radius = 1.05m, thickness = 0.09m)
│   ├── PedestalBase (LatheGeometry central pillar down to y = -0.78m)
│   ├── InlaidCompassRing (Torus + recessed geometric brass trim, r = 0.72m)
│   ├── ActiveChalicePedestal (center raised bronze dais at (0, 0.015, 0), r = 0.16m)
│   └── BalanceDish (small brass bead tray at (0, 0.01, 0.26) for round-load anim)
├── ChaliceCarousel (group at (0, 0.01, 0), rotates around Y so active slot faces +Z)
│   ├── CarouselRingMesh (bronze ring r = 0.54m, 6 recessed circular sockets)
│   └── ChaliceSlot[0..5] (polar angles i * 60° on radius r = 0.54m)
│       ├── SocketHaloMesh (emissive ring indicating active/consumed/peeked)
│       └── ChaliceRig (y = 0.0m, lifts to ActiveChalicePedestal on turn)
│           ├── ChaliceBody (LatheGeometry, height = 0.21m, maxRadius = 0.068m)
│           ├── EngravedBand (CylinderGeometry motif band around bowl belly)
│           ├── LiquidCore (inner cylinder + meniscus cap with ChaliceLiquidShader)
│           ├── EncryptedMistMesh (volumetric shader dome inside open/sealed cup)
│           └── ObsidianLid (detachable beveled cap + glowing FHE rune ring)
├── OracleEntity (seated at (0, 0.05, -1.32m), facing +Z toward player)
│   ├── TorsoShroud (sculpted draped mantle, Lathe + vertex noise folds)
│   ├── MaskGroup (y = 0.52m, subtle sinusoidal hover/breath)
│   │   ├── MaskBase (carved dark wood + bronze nose ridge & cheek striations)
│   │   ├── MaskCrown (fan crest of 5 hammered-bronze blades)
│   │   └── OracleEyes[2] (recessed glowing slit meshes, color-driven by state)
│   └── OracleHands[2] (left/right floating articulated pointer silhouettes)
├── LifeCandles
│   ├── PlayerCandles[3] (arc at x = [-0.72, -0.64, -0.54], z = [0.44, 0.54, 0.62])
│   └── OracleCandles[3] (arc at x = [0.54, 0.64, 0.72], z = [-0.62, -0.54, -0.44])
├── ArtifactTray (curved wooden tray at (0, 0.01, 0.78m), tilted 8° toward camera)
│   ├── Artifact_OraclesEye (x = -0.27m)
│   ├── Artifact_ShatterDagger (x = -0.09m)
│   ├── Artifact_BloodOath (x = +0.09m)
│   └── Artifact_AntidoteVial (x = +0.27m)
└── AtmosphereParticles
    ├── EmberParticles (GPU ShaderMaterial points rising from candles & braziers)
    ├── IncenseWisps (slow upward drifting smoke quads/points)
    ├── RevealBurstParticles (emerald/gold burst on chalice unseal)
    └── ShatterShards (InstancedMesh of 24 obsidian fragments per shatter)
```

### 2.1 Camera Framing Guarantee
* **Lens:** `PerspectiveCamera(42, aspect, 0.08, 30)` — `42°` mimics a cinema ~45mm portrait lens, avoiding wide-angle fisheye distortion on the table and Oracle mask.
* **Default `TABLE_OVERVIEW` Pose:** `position = (0, 0.96, 1.56)`, `target = (0, 0.14, -0.18)`.
  * At `42°` vertical FOV, this frames:
    * **Lower third (`y ≈ -0.05` to `+0.10`):** The 4 clickable 3D ritual artifacts at `z = +0.78m` and player life candles on the left.
    * **Center (`z ≈ 0`):** All 6 chalices on the `0.54m` carousel + the center active pedestal.
    * **Upper third (`z = -1.32m`):** The Masked Oracle torso, glowing slit eyes, and crown crest emerging from shadow.
* **Responsive Aspect Guard:** On narrower screens (`aspect < 1.35`), dynamically widen FOV slightly up to `49°` or step camera `z` back by `clamp((1.4 - aspect) * 0.45, 0, 0.35)` so the side candles and artifacts never clip off horizontal edges.

---

## 3. Hero 3D Asset & Procedural Geometry Specifications

### 3.1 The 6 Ritual Chalices (`LatheGeometry`, 48 Radial Segments)
Each chalice stands `0.21m` tall with a heavy ceremonial silhouette. Profile `(radius, y)` control points in meters:

```ts
const CHALICE_PROFILE: Array<[number, number]> = [
  [0.000, 0.000], // Foot bottom center
  [0.052, 0.000], // Foot base outer rim
  [0.054, 0.010], // Foot bevel
  [0.038, 0.020], // Foot taper
  [0.018, 0.036], // Lower stem
  [0.029, 0.062], // Stem central knop (bulbous grip)
  [0.016, 0.086], // Upper stem neck
  [0.024, 0.102], // Bowl collar
  [0.056, 0.132], // Bowl belly
  [0.063, 0.175], // Bowl upper wall
  [0.070, 0.205], // Flared drinking lip outer
  [0.064, 0.210], // Lip top bevel
  [0.057, 0.205], // Inner lip wall
  [0.050, 0.140], // Inner bowl wall
  [0.000, 0.118], // Inner bowl floor
];
```

* **Materials:**
  * Body: `MeshStandardMaterial` (`color: #B68D4C`, `metalness: 0.88`, `roughness: 0.32`, procedural **hammered-dimple bumpMap** + brushed patina roughnessMap).
  * Engraved Motif Band: Thin radial band at `y = 0.145m..0.170m` using a procedural Yoruba-inspired diamond/interlace **bump & roughness canvas texture** (`repeat: 4x1`).
* **Detachable Obsidian Wax Seal Lid:**
  * Sits cleanly inside/over the `0.070m` rim (`y = 0.204m..0.226m`), sculpted with a stepped hexagonal/circular rim, matte charred obsidian (`color: #141013`, `roughness: 0.65`, `metalness: 0.15`), and a recessed glowing **FHE Cipher Ring** (`emissive: #B68D4C`, `emissiveIntensity: 0.9` when sealed, ramping up to `2.5` during KMS decryption).
  * On reveal/shatter: lid splits along pre-computed radial fracture segments (`3` to `5` wedge pieces) or blasts into 24 `InstancedMesh` obsidian shards.

### 3.2 Octagonal Iroko Table & Rotating Carousel
* **TableTop:** `CylinderGeometry(1.05, 1.02, 0.09, 8, 1)` rotated `Math.PI / 8` so a flat edge faces the player cleanly.
  * **Procedural Iroko Wood Texture (`1024×1024` CanvasTexture):** Multi-octave horizontal grain lines, dark knots, subtle radial edge wear, paired with a matching high-contrast grain `bumpMap` and `roughnessMap` (`roughness: 0.42..0.72` so candlelight glints softly across oiled wood).
* **Carousel Ring:** Outer radius `0.62m`, inner radius `0.45m`, thickness `0.018m` with 6 recessed bronze sockets (`r = 0.062m`).
  * Each socket has an under-lip **SocketHaloMesh** (`RingGeometry`) showing state:
    * *Sealed/Unplayed:* dim warm amber (`#B68D4C`, opacity `0.25`)
    * *Active Target:* bright gold pulse (`#FFE8A3`, opacity `0.85`)
    * *Privately Peeked (`Oracle's Eye`):* secret inner tint visible **only** to the peeking player's camera (`#00FFA3` or `#FFD166`)
    * *Consumed / Shattered:* dark extinguished ember (`#1C1719`, opacity `0.15`)

### 3.3 The Masked Oracle (Rival Entity)
Positioned at `(0, 0.05, -1.32m)` so the player always feels watched across the table:
* **Mask (`MaskGroup`):** Built from layered procedural geometry — an elongated oval/shield face (`LatheGeometry` flattened on Z `scale.z = 0.45`), sharp bronze brow ridge, vertical carved cheek scarification ridges, and a 5-blade fan crest (`ExtrudeGeometry` with bevels).
* **Emissive Slit Eyes (`OracleEyes`):** Two angled diamond-slit meshes recessed behind the brow shadow. Their color & pulse map directly to game state:
  * *Idle / Player Turn:* slow breathing amber (`#FFB347`, intensity `1.3`).
  * *Oracle Thinking / Turn:* sharp intense gold (`#FFE8A3`, intensity `2.2`), head tilts `6°` toward the chosen chalice.
  * *Oracle Drinks Venom:* brief blinding emerald flare (`#00FFA3`, intensity `3.5`) + violent recoil tilt backward.
  * *Player Drinks Venom:* cold predatory crimson glint (`#FF2A3B`, intensity `2.4`) + slow nod.
* **Articulated Pointer Hands:** Two stylized dark-bronze/obsidian gauntleted hands hovering beside the Oracle (`x = ±0.34m, y = 0.28m, z = -0.88m`). On the Oracle's turn, the right hand glides smoothly forward over the carousel to seize the chosen chalice and lift it to the center pedestal.

### 3.4 The 4 Tactile 3D Ritual Artifacts (Player Side Tray, `z = +0.78m`)
Every artifact rests on a velvet-lined recessed slot on the wooden tray, scales up `1.12×` and floats `+0.025m` with a golden under-glow when hovered, and triggers its action on click (disabled cleanly with dimmed opacity when `count === 0` or not player's turn):

1. **Oracle's Eye (`x = -0.27m`) — Private FHE Peek (`FHE.allow`)**
   * Geometry: Concentric hammered-brass astrolabe/monocle ring (`TorusGeometry`) cradling an octagonal faceted crystal (`OctahedronGeometry`, `MeshPhysicalMaterial` with `transmission: 0.85`, `ior: 1.52`, `thickness: 0.08`, golden inner core light).
2. **Obsidian Shatter Dagger (`x = -0.09m`) — Discard Active Chalice**
   * Geometry: Fluted black obsidian blade (`ExtrudeGeometry` diamond cross-section) with a bronze crossguard and cord-wrapped pommel.
3. **Blood Oath Seal (`x = +0.09m`) — 2× Next Venom Damage**
   * Geometry: Heavy bronze signet stamp topped by a thick glowing crimson wax disc (`CylinderGeometry` + embossed rune ring, `emissive: #C1121F`).
4. **Golden Antidote Vial (`x = +0.27m`) — Restore +1 HP**
   * Geometry: Corked hexagonal glass phial (`CylinderGeometry(..., 6)`) filled 70% with glowing swirling amber nectar (`ChaliceLiquidShader` in Nectar mode).

### 3.5 Diegetic Life Candles & Round Balance Tray
* **Life Candles (`PlayerCandles[3]`, `OracleCandles[3]`):**
  * Hand-melted beeswax cylinders (`CylinderGeometry` with top wax rim torus and slight melted drip bumps) sitting on terracotta saucers.
  * Flame: Teardrop custom billboard/lathe mesh with `EmberParticleShader`-style vertical gradient (`#FFFFFF` core → `#FFB347` mid → `#FF5500` tip) swaying with `sin(uTime * 5.0 + seed)`.
  * When HP drops: the corresponding candle's `PointLight` snaps off, flame shrinks to `0` over `180ms`, wick glows dull orange for `2.5s`, and 18 gray-amber smoke particles curl upward.
* **Round Balance Dish (`(0, 0.01, 0.26m)`):**
  * At the start of each round (reload), glowing emerald **Venom** spheres and golden **Nectar** spheres materialize on the brass dish for `1.4s`, then arc smoothly into the 6 open chalices before the obsidian lids snap shut and the carousel spins `720°` while decelerating — visually grounding the on-chain `FHE.randEuint8` Fisher-Yates shuffle.

---

## 4. Custom GLSL Shaders

All four shaders compile cleanly under WebGL2 (`THREE.ShaderMaterial`) with zero external includes.

### 4.1 `EncryptedMistShader` (Sealed Chalice Ciphertext Aura)
Rendered on a subtly dome-topped cylinder inside/above the chalice rim when sealed (and dimly pulsing around the lid seam) to visually represent FHE encryption.

```glsl
// Uniforms:
// uniform float uTime;
// uniform float uHover;      // 0.0 .. 1.0
// uniform float uDecrypting; // 0.0 .. 1.0 (ramps during KMS decryptPublicValues)
// uniform vec3  uBaseColor;  // #B68D4C (sealed) or #FFE8A3 (decrypting)

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;

// Compact 2D hash + value noise for procedural smoke
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 viewDir = normalize(-vViewPos);
  float fresnel = pow(1.0 - clamp(dot(normalize(vNormalView), viewDir), 0.0, 1.0), 2.2);

  float speed = mix(0.25, 1.35, uDecrypting);
  vec2 swirlUv = vUv * 3.5 + vec2(uTime * speed * 0.4, -uTime * speed * 0.6);
  float mist = fbm(swirlUv + fbm(swirlUv * 1.4 - uTime * 0.2));

  float intensity = mist * (0.45 + 0.35 * uHover + 0.9 * uDecrypting) + fresnel * 0.65;
  vec3 col = mix(vec3(0.06, 0.04, 0.05), uBaseColor, clamp(intensity, 0.0, 1.0));
  col *= (1.0 + uDecrypting * 1.4 + uHover * 0.4);

  float alpha = clamp(mist * 0.65 + fresnel * 0.5, 0.0, 0.88) * (1.0 - smoothstep(0.85, 1.0, vUv.y));
  gl_FragColor = vec4(col, alpha);
}
```

### 4.2 `ChaliceLiquidShader` (Venom vs. Nectar Surface & Subsurface Glow)
Rendered on the liquid disc inside each chalice (revealed when lid opens or during X-ray Peek).

```glsl
// Uniforms:
// uniform float uTime;
// uniform float uIsVenom;     // 0.0 = Sacred Nectar (#F5A623), 1.0 = Venom (#00E676)
// uniform float uRevealFlash; // 0.0 .. 1.0 spike on unseal

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;

void main() {
  vec2 centered = vUv * 2.0 - 1.0;
  float r = length(centered);

  // Concentric surface ripples + organic convection cells
  float ripple = sin(r * 18.0 - uTime * (2.5 + uIsVenom * 2.5)) * 0.5 + 0.5;
  float swirl = sin(centered.x * 7.0 + uTime * 1.6) * cos(centered.y * 7.0 - uTime * 1.3);
  float caustics = smoothstep(0.15, 0.95, 0.5 + 0.3 * ripple + 0.2 * swirl);

  vec3 nectarDeep = vec3(0.55, 0.24, 0.02);
  vec3 nectarBright = vec3(1.00, 0.82, 0.40);
  vec3 venomDeep = vec3(0.01, 0.22, 0.10);
  vec3 venomBright = vec3(0.00, 1.00, 0.64);

  vec3 deepCol = mix(nectarDeep, venomDeep, uIsVenom);
  vec3 brightCol = mix(nectarBright, venomBright, uIsVenom);

  vec3 viewDir = normalize(-vViewPos);
  float fresnel = pow(1.0 - clamp(dot(normalize(vNormalView), viewDir), 0.0, 1.0), 2.5);

  vec3 col = mix(deepCol, brightCol, caustics);
  // Meniscus rim highlight + HDR boost for selective UnrealBloomPass
  col += brightCol * (fresnel * 0.9 + uRevealFlash * 1.3 + 0.35);
  col *= (1.15 + uIsVenom * 0.25);

  gl_FragColor = vec4(col, 1.0);
}
```

### 4.3 `PeekBeamShader` (Oracle's Eye Private Decryption Scan)
When the player triggers `Oracle's Eye` (`FHE.allow` user decryption):
1. A tapered golden scan cone descends over the active chalice (`PeekBeamShader`: vertical scanline + Fresnel edge falloff, `AdditiveBlending`, `depthWrite: false`).
2. Simultaneously, the active chalice's `ChaliceBody` and `ObsidianLid` switch smoothly for `3.0s` to `transparent: true, opacity: 0.22` with a golden wireframe overlay, revealing the `ChaliceLiquidShader` glowing inside (`Emerald` for Venom or `Amber` for Nectar) **strictly on the local client** that decrypted it.
3. After `3.0s`, opacity lerps back to `1.0` and the scan cone collapses into the Oracle's Eye amulet.

### 4.4 `EmberParticleShader` & `ShatterShards`
* **Ember & Incense (`THREE.Points` + `ShaderMaterial`):** 180 pre-allocated particles recycled in a zero-GC ring buffer on CPU (`Float32Array` attributes `aPos`, `aLife`, `aSize`, `aType`), rendered with smooth radial falloff (`smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5))`) so particles look like soft glowing embers and smoke, never hard squares.
* **Shatter Shards (`THREE.InstancedMesh`):** Pre-allocated 24 angular obsidian tetrahedron/wedge shards initialized once at scene load. On shatter/unseal, shards burst outward from the lid perimeter with deterministic velocity + angular spin and bounce once off `y = 0.0` (table surface) before fading out.

---

## 5. Lighting Rig, Post-Processing & Tone Mapping

```ts
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
```

### 5.1 Four-Point Sanctum Lighting Rig
1. **Overhead Sanctum Key (`SpotLight`):** `color: #FFD9A0`, `intensity: 4.5`, `position: (0, 2.8, 0.15)`, `angle: 0.58 rad`, `penumbra: 0.78`, `castShadow: true` (`1024×1024`, `bias: -0.0005`, `normalBias: 0.02`). This is the **only** shadow-casting light in the scene to stay within the 60 FPS GPU budget.
2. **Candle Flicker Lights (`PointLight × 2`):** Warm `#FFB347`, `intensity: 1.6`, `distance: 2.8`, `decay: 2`. Intensity modulates smoothly every frame via summed multi-frequency sines:  
   `flicker = 1.0 + 0.08 * sin(t * 7.3) + 0.05 * sin(t * 17.1 + seed) + 0.03 * sin(t * 31.7)`  
   *(Never rapid harsh strobing; disabled if `prefers-reduced-motion` is active.)*
3. **Oracle Slate Rim (`DirectionalLight`):** `color: #4A6582`, `intensity: 1.25`, `position: (0, 1.7, -3.0)`. Carves a crisp cool silver-blue edge along the Oracle's mask blades and shoulders against the `#09080A` void.
4. **Reveal / Oath Dynamic Fill (`PointLight` at `(0, 0.35, 0)`):** `intensity: 0` at rest; spikes to `4.2` in `#00FFA3` (Venom), `#FFD166` (Nectar), or `#C1121F` (Blood Oath) on revelation, decaying exponentially over `1.2s`.

### 5.2 Post-Processing Pipeline (`EffectComposer`)
1. **`RenderPass`** (base HDR scene).
2. **`UnrealBloomPass`**:
   * `threshold = 0.82` (ensures wood, bronze, and obsidian stay crisp and grounded).
   * `strength = 0.52` (soft atmospheric glow around flames, liquid, and runes).
   * `radius = 0.45`.
3. **`VignetteAndGrainPass` (`ShaderPass`):**
   * Subtle radial dark vignette (`smoothstep(0.45, 1.15, dist)`) pulling eyes to the center pedestal.
   * Micro film grain (`±0.018` luminance noise animated with `uTime`) to eliminate dark-gradient banding in WebGL.
4. **`OutputPass`** (applies ACES Filmic tone mapping + sRGB conversion cleanly at the end of the composer chain).

---

## 6. Cinematic Camera Choreography & Turn-Suspense State Machine

### 6.1 Camera Presets (`CameraRig.ts`)
Driven by frame-rate-independent exponential damping:  
`pos.lerp(targetPos, 1 - Math.exp(-lambda * dt))` (typically `lambda = 4.5` for smooth glide, `lambda = 10.0` for snap focus).

| Preset ID | Position `(x, y, z)` | LookAt `(x, y, z)` | Purpose |
| :--- | :--- | :--- | :--- |
| `TITLE_SANCTUARY` | `(0.42, 0.72, 1.85)` | `(0.0, 0.24, -0.35)` | Slow sinusoidal drift (`±0.08m`) behind the title overlay |
| `TABLE_OVERVIEW` | `(0.0, 0.96, 1.56)` | `(0.0, 0.14, -0.18)` | Default player turn view: chalices + 4 artifacts + Oracle |
| `CHALICE_FOCUS` | `(0.0, 0.58, 0.92)` | `(0.0, 0.16, 0.0)` | Inspecting the active chalice on center pedestal before acting |
| `SUSPENSE_DECRYPT_ORBIT` | `(0.18*sin(t), 0.34, 0.54)` | `(0.0, 0.18, 0.0)` | Tight dramatic orbit around the cracking seal during KMS decrypt |
| `DRINK_SELF_POV` | `(0.0, 0.32, 0.38)` | `(0.0, 0.18, 0.0)` | Chalice rises toward camera as player drinks |
| `FORCE_ORACLE_POV` | `(0.0, 0.44, 0.45)` | `(0.0, 0.46, -1.15)` | Low-angle push past the chalice onto the Oracle's mask & eyes |
| `PEEK_XRAY_CLOSEUP` | `(-0.18, 0.40, 0.56)` | `(0.0, 0.17, 0.0)` | Angled close-up during private `Oracle's Eye` X-ray scan |
| `IMPACT_SHAKE` | *(Additive trauma decay)* | *(Additive trauma)* | Perlin/sin trauma offset (`amp = 0.035m`, decays in `0.45s`) on Venom/Shatter |
| `VICTORY_ASCENT` | `(0.0, 1.25, 1.45)` | `(0.0, 0.25, -0.60)` | Golden upward pull as Oracle mask fractures & fades into embers |
| `DEFEAT_EXTINGUISH` | `(0.0, 0.38, 1.15)` | `(0.0, 0.50, -1.25)` | Slow sink downward as last player candle goes out & Oracle eyes flare |

### 6.2 Turning FHE Latency into Pure Ritual Drama (3-Phase Choreography)
Instead of showing a boring spinner while Sepolia confirms and KMS decrypts, every reveal turn runs an exact **3-act sequence**:

1. **Act I — The Offering (`tx signing → receipt`):**
   * Player clicks **DRINK** or **OFFER TO ORACLE** (or clicks the Shatter Dagger).
   * Active chalice smoothly lifts off the carousel slot onto the raised **ActiveChalicePedestal** `(0, 0.015, 0)`.
   * Candle flames lean slightly inward; low ambient drone drops an octave; camera transitions to `CHALICE_FOCUS`.
2. **Act II — Decrypting Fate (`sdk.decryption.decryptPublicValues`):**
   * Camera smoothly creeps into `SUSPENSE_DECRYPT_ORBIT` slowly circling the chalice.
   * `EncryptedMistShader` speeds up (`uDecrypting: 0.0 → 1.0`), turning turbulent gold.
   * Hairline glowing cracks appear across the `ObsidianLid` seam while synthesized ceremonial heartbeats accelerate from `65 BPM` to `120 BPM`.
3. **Act III — Revelation (`resolveReveal` proof verified):**
   * Seal fractures and blasts open (`ShatterShards` burst).
   * **If VENOM (`clearIsVenom == true`):**
     * Blinding emerald spike in `ActiveRevealLight` + `ChaliceLiquidShader` ripples violently.
     * `IMPACT_SHAKE` trauma kicks in; emerald spore particles erupt; target's life candle snuffs out (`1` or `2` candles if Blood Oath was active) with rising smoke.
   * **If NECTAR (`clearIsVenom == false`):**
     * Warm golden bloom wave sweeps across the table; harmonic fifth chime plays; **Golden Extra-Turn Halo** pulses around the player's side if they drank it themselves!
   * Carousel rotates `60°` smoothly to align the next chalice for the following turn.

---

## 7. Synthesized Web Audio Soundscape (Zero External Files)

Implemented in `AudioEngine.ts` using native browser `AudioContext` (lazy-unlocked on first pointer/key gesture, with a persistent `localStorage` mute toggle in the top bar):

| Cue | Synthesis Architecture |
| :--- | :--- |
| **Sanctuary Ambience** | Two detuned low-pass filtered `55Hz` + `82.4Hz` triangle drones (`Gain: 0.04`) + pink-noise crackle filtered through `1800Hz` bandpass with random impulse envelopes (candle fire). |
| **Chalice / Artifact Hover** | Short struck bronze bell: `660Hz` + `1320Hz` + `1980Hz` sine partials with exponential `0.35s` decay. |
| **Carousel Rotation** | Low wooden/stone grind: bandpass-filtered noise (`220Hz -> 140Hz`) + soft wooden thud on socket lock (`90Hz` pitch-drop sine). |
| **Decrypting Heartbeat** | Dual-thump sub-bass (`58Hz -> 34Hz` pitch envelope, 120ms apart) scheduled at accelerating tempo while `uDecrypting > 0`. |
| **Obsidian Seal Shatter** | High-pass noise burst (`2400Hz`, `0.12s`) + 3 staggered metallic/glass ping partials (`1850Hz`, `2740Hz`, `3610Hz`). |
| **Venom Strike** | Aggressive dissonant tritone FM growl (`110Hz` modulated by `155Hz`) + filtered steam/acid hiss (`3200Hz` bandpass decay `0.8s`). |
| **Nectar Blessing** | Warm major-ninth arpeggio (`D4 - F#4 - A4 - E5`) through soft lowpass + subtle shimmer delay feedback. |
| **Candle Snuff** | Short breathy noise sweep (`900Hz -> 250Hz`, `0.25s`) ending in faint ember crackle. |

---

## 8. Minimalist Editorial HUD & Diegetic FHE Telemetry

The 3D canvas occupies `100vw × 100vh`. UI overlays use restrained **editorial typography** (`Cinzel` / `Cormorant Garamond` for ritual headings, `Inter` for controls, `JetBrains Mono` for hex handles/addresses), warm obsidian translucent glass (`rgba(9, 8, 10, 0.72)` with `1px solid rgba(182, 141, 76, 0.28)`), and never block the center table.

### Layout Regions
1. **Top Minimal Bar:**
   * Left: Title mark **ODÙ** + current Mode badge (`SOLO VS ORACLE` or `1v1 PVP • MATCH #12`) + Round & Chamber Counter (`ROUND 2 • 4/6 SEALED • 2 VENOM LEFT`).
   * Right: Mute Audio button, Rules (`?`) popover, Wallet pill (`0x...` on Sepolia), and **FHE Proof Drawer** toggle.
2. **Center-Bottom Action Bar (Shown only on Player's Turn during `PLAYING` phase):**
   * Two clean tactile buttons hovering just below the active chalice:
     * **`DRINK CHALICE`** *(Nectar = Extra Turn)*
     * **`OFFER TO ORACLE`** *(Force Rival to Drink)*
   * Artifact tooltips appear softly on 3D mesh hover (`Oracle's Eye — Privately decrypt next chalice via FHE.allow`, etc.) — clicking the 3D artifact directly triggers it.
3. **Phase Status Banner (Top-Center Whisper):**
   * Subtle 1-line ritual subtitle synced to the 3-Act flow: *"Chalice lifted — sign transaction to unseal..."*, *"Querying Zama KMS threshold decryption..."*, *"Oracle contemplates the remaining odds..."*
4. **FHE Proof & Telemetry Drawer (Collapsible Corner Panel — Built for Zama Judges):**
   * Displays live cryptographic proof of what is happening on Sepolia right now:
     * **Contract:** Clickable Etherscan Sepolia link (`0x...`)
     * **Active Chalice `ebool` Handle:** `0x7a3f...91c0`
     * **ACL State Badge:** `LOCKED (FHE Ciphertext)` / `PRIVATE PEEK (FHE.allow → Player)` / `PUBLICLY DECRYPTABLE` / `KMS PROOF VERIFIED (checkSignatures ✓)`
     * **Last Tx & HCU Info:** Direct link to last Sepolia tx hash.

---

## 9. Performance Budget & Browser Resilience

* **Target:** Locked **60 FPS** on integrated laptops (e.g., Intel HD 520 / Apple M-series / standard Windows laptops) and `> 45 FPS` on mid-range mobile.
* **Hard Caps:**
  * `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))`
  * Single shadow caster (`1024×1024` shadow map); all point/directional rim lights run shadow-free.
  * Total draw calls kept under **85** via shared geometries (`ChaliceGeometry` shared across all 6 chalices, `InstancedMesh` for obsidian shatter shards, single `Points` batch for embers/incense).
  * Procedural `CanvasTexture`s generated once at boot with `anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())`.
* **Context Loss & Accessibility:**
  * Listen to `webglcontextlost` (`e.preventDefault()`, pause animation loop, show clean *"Sanctum graphics paused — Click to Restore"* overlay) and `webglcontextrestored` (rebind textures/composer).
  * Respect `window.matchMedia('(prefers-reduced-motion: reduce)')` — disables camera trauma shake, idle title sway, and rapid flame flicker while keeping all gameplay transitions crisp.
  * Full `.dispose()` teardown on scene unmount for all geometries, materials, textures, and `EffectComposer` render targets.
