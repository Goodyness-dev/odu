import * as THREE from "three";

const COMMON_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export function createEncryptedMistMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uHover: { value: 0 },
      uDecrypting: { value: 0 },
      uBaseColor: { value: new THREE.Color("#B68D4C") },
    },
    vertexShader: COMMON_VERTEX,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHover;
      uniform float uDecrypting;
      uniform vec3 uBaseColor;

      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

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

        float speed = mix(0.28, 1.45, uDecrypting);
        vec2 swirlUv = vUv * 3.6 + vec2(uTime * speed * 0.42, -uTime * speed * 0.65);
        float mist = fbm(swirlUv + fbm(swirlUv * 1.4 - uTime * 0.22));

        float intensity = mist * (0.45 + 0.35 * uHover + 0.95 * uDecrypting) + fresnel * 0.65;
        vec3 col = mix(vec3(0.06, 0.04, 0.05), uBaseColor, clamp(intensity, 0.0, 1.0));
        col *= (1.0 + uDecrypting * 1.55 + uHover * 0.45);

        float alpha = clamp(mist * 0.65 + fresnel * 0.5, 0.0, 0.88) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createChaliceLiquidMaterial(initialVenom = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIsVenom: { value: initialVenom ? 1.0 : 0.0 },
      uRevealFlash: { value: 0.0 },
    },
    vertexShader: COMMON_VERTEX,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIsVenom;
      uniform float uRevealFlash;

      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      void main() {
        vec2 centered = vUv * 2.0 - 1.0;
        float r = length(centered);

        float ripple = sin(r * 18.0 - uTime * (2.5 + uIsVenom * 2.6)) * 0.5 + 0.5;
        float swirl = sin(centered.x * 7.0 + uTime * 1.6) * cos(centered.y * 7.0 - uTime * 1.3);
        float caustics = smoothstep(0.15, 0.95, 0.5 + 0.3 * ripple + 0.2 * swirl);

        vec3 nectarDeep = vec3(0.43, 0.17, 0.00);
        vec3 nectarBright = vec3(1.00, 0.72, 0.19);
        vec3 venomDeep = vec3(0.00, 0.22, 0.09);
        vec3 venomBright = vec3(0.00, 0.91, 0.46);

        vec3 deepCol = mix(nectarDeep, venomDeep, uIsVenom);
        vec3 brightCol = mix(nectarBright, venomBright, uIsVenom);

        vec3 viewDir = normalize(-vViewPos);
        float fresnel = pow(1.0 - clamp(dot(normalize(vNormalView), viewDir), 0.0, 1.0), 2.5);

        vec3 col = mix(deepCol, brightCol, caustics);
        col += brightCol * (fresnel * 0.6 + uRevealFlash * 0.75 + 0.14);
        col *= (1.05 + uIsVenom * 0.12);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createPeekBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColor: { value: new THREE.Color("#FFE8A3") },
    },
    vertexShader: COMMON_VERTEX,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;

      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      void main() {
        vec3 viewDir = normalize(-vViewPos);
        float rim = pow(clamp(dot(normalize(vNormalView), viewDir), 0.0, 1.0), 1.3);
        float scan = smoothstep(0.08, 0.0, abs(fract(vUv.y * 2.0 - uTime * 1.3) - 0.5)) * 0.8;
        float fade = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
        float alpha = (rim * 0.45 + scan * 0.55) * fade * uOpacity;
        gl_FragColor = vec4(uColor * 1.8, alpha);
      }
    `,
  });
}

export function createFlameMaterial(seed: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float sway = sin(uTime * 5.2 + uSeed * 6.2831) * 0.0045 * pow(uv.y, 1.5);
        float swayZ = cos(uTime * 4.1 + uSeed * 3.1415) * 0.003 * pow(uv.y, 1.5);
        pos.x += sway;
        pos.z += swayZ;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIntensity;
      varying vec2 vUv;

      void main() {
        float y = vUv.y;
        vec3 core = vec3(1.4, 1.35, 1.0);
        vec3 mid = vec3(1.25, 0.72, 0.22);
        vec3 tip = vec3(0.95, 0.25, 0.04);

        vec3 col = mix(core, mid, smoothstep(0.05, 0.55, y));
        col = mix(col, tip, smoothstep(0.55, 0.96, y));

        float alpha = smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.72, 1.0, y));
        gl_FragColor = vec4(col * uIntensity, alpha * uIntensity);
      }
    `,
  });
}

export const VignetteGrainShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uCA: { value: 0.0 },
    uVignette: { value: 0.25 },
    uFlash: { value: 0.0 },
    uDesat: { value: 0.0 },
    uRedTint: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uCA;
    uniform float uVignette;
    uniform float uFlash;
    uniform float uDesat;
    uniform float uRedTint;
    varying vec2 vUv;

    void main() {
      vec2 c = vUv - 0.5;
      float d = length(c);
      vec2 dir = normalize(c + 0.0001);
      float ca = uCA * d;

      float r = texture2D(tDiffuse, vUv + dir * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * ca).b;
      vec3 col = vec3(r, g, b);

      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(lum), uDesat);
      col = mix(col, col * vec3(1.25, 0.8, 0.8), uRedTint);

      float vig = smoothstep(0.85, 0.2, d * (1.0 + uVignette * 2.0));
      col *= mix(1.0, vig, 0.9);

      col = mix(col, vec3(1.0), clamp(uFlash, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
