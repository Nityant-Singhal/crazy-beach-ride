// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import * as THREE from 'three';
import type { TimeOfDay } from '../sim/types';

/**
 * Animated GLSL Ocean / Arctic Sea / Lava / Canyon Pool shader
 * with multi-wave vertex displacement, specular sun glints, and glowing molten veins.
 */
export function createWaterShaderMaterial(
  waterType: 'ocean' | 'lava' | 'arctic' | 'canyon_pool',
  sunDir: THREE.Vector3
): THREE.ShaderMaterial {
  const isLava = waterType === 'lava';
  const isArctic = waterType === 'arctic';
  const isCanyon = waterType === 'canyon_pool';

  const shallowColor = isLava
    ? new THREE.Color('#ff8c1a')
    : isArctic
      ? new THREE.Color('#38bdf8')
      : isCanyon
        ? new THREE.Color('#d97706')
        : new THREE.Color('#19e8e0');

  const deepColor = isLava
    ? new THREE.Color('#450a0a')
    : isArctic
      ? new THREE.Color('#0c2e59')
      : isCanyon
        ? new THREE.Color('#78350f')
        : new THREE.Color('#0155a5');

  const glintColor = isLava
    ? new THREE.Color('#fef08a')
    : isArctic
      ? new THREE.Color('#a5f3fc')
      : new THREE.Color('#fffbeb');

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: shallowColor },
      uDeep: { value: deepColor },
      uGlint: { value: glintColor },
      uSunDir: { value: sunDir.clone().normalize() },
      uIsLava: { value: isLava ? 1.0 : 0.0 },
      uWaveAmp: { value: isLava ? 0.45 : isArctic ? 0.55 : isCanyon ? 0.15 : 0.85 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveAmp;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float w1 = sin(worldPos.x * 0.045 + uTime * 1.45) * 0.5;
        float w2 = cos(worldPos.z * 0.055 + uTime * 1.12) * 0.35;
        float w3 = sin((worldPos.x + worldPos.z) * 0.09 - uTime * 2.1) * 0.2;
        float h = (w1 + w2 + w3) * uWaveAmp;
        worldPos.y += h;
        vWaveH = h;
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uGlint;
      uniform vec3 uSunDir;
      uniform float uIsLava;
      varying vec3 vWorldPos;
      varying float vWaveH;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec2 uv = vWorldPos.xz * 0.04;
        float n1 = noise(uv + vec2(uTime * 0.06, uTime * 0.04));
        float n2 = noise(uv * 2.1 - vec2(uTime * 0.09, -uTime * 0.05));
        float foam = smoothstep(0.62, 0.9, n1 * 0.55 + n2 * 0.45 + vWaveH * 0.25);

        if (uIsLava > 0.5) {
          float crack = smoothstep(0.32, 0.72, abs(n1 - n2) * 2.4);
          float pulse = 0.75 + 0.25 * sin(uTime * 3.0 + vWorldPos.x * 0.08);
          vec3 col = mix(uShallow * 1.15 * pulse, uDeep, crack);
          col += uGlint * pow(max(0.0, 1.0 - crack), 4.0) * 0.85;
          gl_FragColor = vec4(col, 1.0);
          return;
        }

        // Ocean / Arctic depth gradient from track center outward
        float dist = length(vWorldPos.xz - vec2(85.0, -5.0));
        float depthMix = smoothstep(70.0, 320.0, dist);
        vec3 base = mix(uShallow, uDeep, depthMix);
        base = mix(base, uGlint * 0.95, foam * 0.38);

        // Specular sun glint
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 norm = normalize(vec3(
          cos(vWorldPos.x * 0.09 + uTime * 1.5) * 0.16,
          1.0,
          sin(vWorldPos.z * 0.09 + uTime * 1.3) * 0.16
        ));
        vec3 halfVec = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(norm, halfVec), 0.0), 54.0);
        base += uGlint * spec * 1.65;

        // Soft shoreline shimmer & horizon fade
        float fog = smoothstep(280.0, 650.0, length(cameraPosition - vWorldPos));
        base = mix(base, mix(uShallow, uGlint, 0.52), fog * 0.42);

        gl_FragColor = vec4(base, 0.96);
      }
    `,
    transparent: false,
    side: THREE.FrontSide,
  });
}

/**
 * Dynamic GLSL Sky Dome Shader supporting Morning Azure, Golden Sunset,
 * Starry Aurora Night, and Warm Golden Mesa.
 */
export function createSkyShaderMaterial(
  timeOfDay: TimeOfDay,
  sunDir: THREE.Vector3
): THREE.ShaderMaterial {
  let zenith = '#0284c7';
  let horizon = '#bae6fd';
  let sunColor = '#fef08a';
  let isNight = 0;

  if (timeOfDay === 'sunset') {
    zenith = '#3b1d5e';
    horizon = '#fb923c';
    sunColor = '#fde047';
  } else if (timeOfDay === 'aurora_night') {
    zenith = '#020617';
    horizon = '#0e4c64';
    sunColor = '#67e8f9';
    isNight = 1;
  } else if (timeOfDay === 'golden_mesa') {
    zenith = '#0369a1';
    horizon = '#fdba74';
    sunColor = '#fef08a';
  }

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(zenith) },
      uHorizon: { value: new THREE.Color(horizon) },
      uSunColor: { value: new THREE.Color(sunColor) },
      uSunDir: { value: sunDir.clone().normalize() },
      uIsNight: { value: isNight },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uIsNight;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float vnoise(vec2 p) {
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
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float elev = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(elev, 0.62));

        // Sun / Moon disc & warm halo
        float sunDot = max(dot(d, uSunDir), 0.0);
        col += uSunColor * pow(sunDot, 10.0) * 0.46;
        col += uSunColor * smoothstep(0.993, 0.9985, sunDot) * 1.55;

        // Soft puffy FBM daytime clouds OR starry aurora at night
        if (uIsNight > 0.5) {
          vec2 starUV = floor(d.xz / max(0.08, elev + 0.12) * 32.0);
          float s = hash(starUV);
          if (s > 0.992 && elev > 0.08) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + s * 100.0);
            col += vec3(0.9, 0.98, 1.0) * twinkle;
          }
          float band = sin(d.x * 5.0 + uTime * 0.4) * 0.5 + cos(d.z * 4.0 - uTime * 0.25) * 0.5;
          float aurora = smoothstep(0.18, 0.55, elev) * smoothstep(0.9, 0.35, elev);
          float ribbon = smoothstep(0.35, 0.9, sin(d.x * 11.0 + band * 3.2 + uTime * 0.6) * 0.5 + 0.5);
          vec3 aCol = mix(vec3(0.08, 0.95, 0.65), vec3(0.65, 0.28, 0.98), sin(d.z * 3.0 + uTime * 0.3) * 0.5 + 0.5);
          col += aCol * aurora * ribbon * 0.48;
        } else if (elev > 0.05) {
          // Project onto curved sky dome UV without extreme horizon stretching
          vec2 cUV = d.xz / (elev + 0.38) * 2.15 + vec2(uTime * 0.014, uTime * 0.005);
          float shape = fbm(cUV);
          float puff = smoothstep(0.51, 0.78, shape);
          float shade = smoothstep(0.45, 0.85, fbm(cUV + vec2(0.14, 0.14)));
          float fade = smoothstep(0.05, 0.24, elev) * smoothstep(0.98, 0.52, elev);
          vec3 cloudCol = mix(mix(vec3(0.86, 0.92, 0.98), uSunColor, 0.18), vec3(1.0), 0.35 + shade * 0.65);
          col = mix(col, cloudCol, puff * fade * 0.72);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}
