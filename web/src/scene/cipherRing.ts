import * as THREE from "three";

const INNER_R = 0.25;
const OUTER_R = 0.34;

/**
 * Floating Odù Ifá Encrypted Cipher Ring above each chalice.
 * Visually proves Zama FHEVM confidentiality:
 * - Unknown cups scramble glyphs 9x/sec in cool electric white-blue
 * - Oracle's Eye (FHE.allow) unscrambles ONLY the local player's active ring into gold or crimson
 */
export function createCipherRingMesh(oduAtlas: THREE.Texture, seed: number): {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  geo: THREE.RingGeometry;
} {
  const geo = new THREE.RingGeometry(INNER_R, OUTER_R, 96, 1);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAtlas: { value: oduAtlas },
      uReveal: { value: 0 }, // 0 scrambled -> 1 revealed
      uKind: { value: 0 }, // 0 unknown, 1 nectar, 2 venom
      uActive: { value: 0 }, // 1 for active front chalice
      uSeed: { value: seed },
      uOath: { value: 0 }, // 1 when Blood Oath Seal is active on this chalice
    },
    vertexShader: /* glsl */ `
      varying vec2 vPolarUv;
      void main() {
        float angle = atan(position.y, position.x) / 6.2831853 + 0.5;
        float radial = clamp((length(position.xy) - ${INNER_R.toFixed(3)}) / ${(OUTER_R - INNER_R).toFixed(3)}, 0.0, 1.0);
        vPolarUv = vec2(angle, radial);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uReveal, uKind, uActive, uSeed, uOath;
      uniform sampler2D uAtlas;
      varying vec2 vPolarUv;

      float hash(float n) { return fract(sin(n) * 43758.5453123); }

      void main() {
        float cells = 16.0;
        float cellId = floor(vPolarUv.x * cells);
        float localU = fract(vPolarUv.x * cells);

        // Scrambled ciphertext state: each glyph flips 9 times per second
        float tick = floor(uTime * 9.0);
        float scrambled = floor(hash(cellId + uSeed * 7.0 + tick) * 16.0);
        float stable = floor(hash(cellId * 3.1 + uSeed) * 16.0);

        float glyph = mix(scrambled, stable, step(0.5, uReveal));
        float col = mod(glyph, 4.0);
        float row = floor(glyph / 4.0);

        vec2 atlasUv = (vec2(col, row) + vec2(localU, vPolarUv.y)) / 4.0;
        float g = texture2D(uAtlas, atlasUv).r;

        // Color coding: unknown electric blue-white, nectar warm gold, venom deep crimson
        vec3 unknownCol = vec3(0.55, 0.72, 1.0);
        vec3 nectarCol  = vec3(1.0, 0.78, 0.34);
        vec3 venomCol   = vec3(0.92, 0.1, 0.12);
        vec3 revealCol  = mix(nectarCol, venomCol, step(1.5, uKind));
        vec3 col3 = mix(unknownCol, revealCol, uReveal);

        float edge = smoothstep(0.0, 0.12, vPolarUv.y) * smoothstep(1.0, 0.88, vPolarUv.y);
        float pulse = 0.75 + 0.25 * sin(uTime * 3.0 + uSeed);
        float intensity = g * edge * pulse * mix(0.55, 1.45, uActive);

        // Thin crimson outer rim pulse when Blood Oath Seal is armed
        float oathRim = smoothstep(0.84, 0.96, vPolarUv.y) * uOath * uActive * (0.65 + 0.35 * sin(uTime * 7.0));
        vec3 finalRgb = col3 * intensity + vec3(0.95, 0.1, 0.14) * oathRim;
        float alpha = clamp(intensity + oathRim * 0.9, 0.0, 1.0);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(finalRgb, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, mat, geo };
}
