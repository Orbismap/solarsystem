import * as THREE from 'three';

/**
 * Shared lighting for every solid body. Patches MeshStandardMaterial so that
 *  - eclipses work: up to four spheres (moons, parent) cast soft shadows with a penumbra from the Sun's real disc,
 *  - a ring casts its shadow on the planet (Saturn),
 *  - night lights glow only on the dark side (Earth),
 *  - a specular map drives the roughness (shiny oceans),
 *  - moons without photo maps get a procedural surface (noise + borrowed relief).
 * All positions are in world space of the floating origin; the engine updates the uniforms each frame.
 */
export const MAX_OCCLUDERS = 4;

export interface ShadingUniforms {
  uSun: { value: THREE.Vector3 };
  uSunR: { value: number };
  uOcc: { value: THREE.Vector4[] };
  uOccN: { value: number };
  uRingOn: { value: number };
  uRingC: { value: THREE.Vector3 };
  uRingN: { value: THREE.Vector3 };
  uRingIn: { value: number };
  uRingOut: { value: number };
  uRingTex: { value: THREE.Texture | null };
  uNight: { value: number };
  uTint0: { value: THREE.Color };
  uTint1: { value: THREE.Color };
  uProc: { value: THREE.Vector4 }; // detailMix, noise frequency, seed, twoTone
}

export function shadingUniforms(): ShadingUniforms {
  return {
    uSun: { value: new THREE.Vector3() },
    uSunR: { value: 1 },
    uOcc: { value: Array.from({ length: MAX_OCCLUDERS }, () => new THREE.Vector4()) },
    uOccN: { value: 0 },
    uRingOn: { value: 0 },
    uRingC: { value: new THREE.Vector3() },
    uRingN: { value: new THREE.Vector3(0, 1, 0) },
    uRingIn: { value: 0 },
    uRingOut: { value: 0 },
    uRingTex: { value: null },
    uNight: { value: 0 },
    uTint0: { value: new THREE.Color() },
    uTint1: { value: new THREE.Color() },
    uProc: { value: new THREE.Vector4() },
  };
}

/** GLSL: value noise and fbm on the unit sphere (no seams, no poles). */
export const NOISE_GLSL = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int k = 0; k < 5; k++) { s += a * vnoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s;
}
`;

/** GLSL: fraction of the Sun's disc visible from p, given occluding spheres. */
const ECLIPSE_GLSL = /* glsl */ `
uniform vec3 uSun;
uniform float uSunR;
uniform vec4 uOcc[${MAX_OCCLUDERS}];
uniform int uOccN;
uniform float uRingOn;
uniform vec3 uRingC;
uniform vec3 uRingN;
uniform float uRingIn;
uniform float uRingOut;
uniform sampler2D uRingTex;
uniform float uNight;
uniform vec3 uTint0;
uniform vec3 uTint1;
uniform vec4 uProc;
varying vec3 vWPos;
varying vec3 vWNormal;
varying vec3 vOPos;

float discOverlap(float rs, float ro, float d) {
  // area fraction of a disc of radius rs covered by a disc of radius ro at distance d (smooth approximation)
  if (d >= rs + ro) return 0.0;
  float full = min(1.0, (ro * ro) / (rs * rs));
  if (d <= abs(rs - ro)) return full;
  float t = (d - abs(rs - ro)) / (rs + ro - abs(rs - ro));
  return full * (1.0 - smoothstep(0.0, 1.0, t));
}

float sunVisibility(vec3 p) {
  vec3 toSun = uSun - p;
  float dS = length(toSun);
  vec3 dir = toSun / dS;
  float aS = asin(clamp(uSunR / dS, 0.0, 1.0));
  float vis = 1.0;
  for (int k = 0; k < ${MAX_OCCLUDERS}; k++) {
    if (k >= uOccN) break;
    vec3 toO = uOcc[k].xyz - p;
    float dO = length(toO);
    if (dot(toO, dir) <= 0.0 || dO <= uOcc[k].w * 1.0001) continue;
    float aO = asin(clamp(uOcc[k].w / dO, 0.0, 1.0));
    float sep = acos(clamp(dot(toO / dO, dir), -1.0, 1.0));
    vis *= 1.0 - discOverlap(aS, aO, sep);
  }
  if (uRingOn > 0.5) {
    float den = dot(dir, uRingN);
    if (abs(den) > 1e-4) {
      float t = dot(uRingC - p, uRingN) / den;
      if (t > 0.0) {
        float r = length(p + dir * t - uRingC);
        if (r > uRingIn && r < uRingOut) {
          float a = texture2D(uRingTex, vec2((r - uRingIn) / (uRingOut - uRingIn), 0.5)).a;
          vis *= 1.0 - a * 0.9;
        }
      }
    }
  }
  return vis;
}
`;

export interface PatchOptions {
  night?: boolean;
  specularRoughness?: boolean;
  procedural?: boolean;
}

/** Installs the shared shading into a MeshStandardMaterial. */
export function patchMaterial(mat: THREE.MeshStandardMaterial, u: ShadingUniforms, opts: PatchOptions = {}) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNormal;\nvarying vec3 vOPos;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNormal = normalize(mat3(modelMatrix) * objectNormal);\nvOPos = position;',
      );
    let frag = shader.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}\n${ECLIPSE_GLSL}`);
    if (opts.procedural) {
      frag = frag.replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec3 sp = normalize(vOPos);
        float n = fbm(sp * uProc.y + uProc.z);
        float relief = 0.5;
        #ifdef USE_MAP
          vec2 duv = vec2(fract(vMapUv.x + uProc.z * 0.137), clamp(vMapUv.y * 0.9 + 0.05, 0.0, 1.0));
          vec3 dtex = texture2D(map, duv).rgb;
          relief = dot(dtex, vec3(0.299, 0.587, 0.114));
        #endif
        float m = mix(n * 1.25 - 0.12, (relief - 0.25) * 1.9, uProc.x);
        vec3 surf = mix(uTint0, uTint1, clamp(m, 0.0, 1.0));
        surf = mix(surf, uTint0 * 0.45, uProc.w * smoothstep(-0.25, 0.35, sp.z));
        diffuseColor.rgb *= surf;
        `,
      );
    }
    if (opts.specularRoughness) {
      frag = frag.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n#ifdef USE_ROUGHNESSMAP\nroughnessFactor = mix(0.92, 0.38, texelRoughness.g);\n#endif');
    }
    if (opts.night) {
      frag = frag.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nfloat nightNdl = dot(normalize(vWNormal), normalize(uSun - vWPos));\ntotalEmissiveRadiance *= smoothstep(0.08, -0.22, nightNdl) * uNight;',
      );
    }
    frag = frag.replace(
      '#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nfloat sunVis = sunVisibility(vWPos);\nreflectedLight.directDiffuse *= sunVis;\nreflectedLight.directSpecular *= sunVis;',
    );
    shader.fragmentShader = frag;
  };
  mat.customProgramCacheKey = () => `body:${!!opts.night}:${!!opts.specularRoughness}:${!!opts.procedural}`;
}

/** Vertex/fragment pieces for custom ShaderMaterials that must respect the logarithmic depth buffer. */
export const LOGDEPTH = {
  vertPars: '#include <common>\n#include <logdepthbuf_pars_vertex>',
  vert: '#include <logdepthbuf_vertex>',
  fragPars: '#include <logdepthbuf_pars_fragment>',
  frag: '#include <logdepthbuf_fragment>',
};
