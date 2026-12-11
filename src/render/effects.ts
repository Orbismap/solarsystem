import * as THREE from 'three';
import type { Atmosphere } from '../data/bodies';
import { LOGDEPTH, NOISE_GLSL } from './shading';

/**
 * Atmosphere: one shell around the planet whose fragment shader traces the view ray through it. The glow follows the
 * optical path length (bright at the limb), the local sun angle (lit side, warm at the terminator) and the density
 * falling off with height. Works from far away and from just above the clouds.
 */
export function atmosphereMaterial(a: Atmosphere) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCenter: { value: new THREE.Vector3() },
      uR: { value: 1 },
      uRa: { value: 1 + a.height },
      uSun: { value: new THREE.Vector3() },
      uDay: { value: new THREE.Color(a.day) },
      uDusk: { value: new THREE.Color(a.dusk) },
      uStrength: { value: a.strength },
    },
    vertexShader: /* glsl */ `
      ${LOGDEPTH.vertPars}
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        ${LOGDEPTH.vert}
      }`,
    fragmentShader: /* glsl */ `
      ${LOGDEPTH.fragPars}
      uniform vec3 uCenter;
      uniform float uR;
      uniform float uRa;
      uniform vec3 uSun;
      uniform vec3 uDay;
      uniform vec3 uDusk;
      uniform float uStrength;
      varying vec3 vWPos;
      void main() {
        ${LOGDEPTH.frag}
        vec3 rd = normalize(vWPos - cameraPosition);
        vec3 oc = uCenter - cameraPosition;
        float tca = dot(oc, rd);
        float d2 = dot(oc, oc) - tca * tca;
        float ra2 = uRa * uRa;
        if (d2 > ra2) discard;
        float thc = sqrt(ra2 - d2);
        float t0 = max(tca - thc, 0.0);
        float t1 = d2 < uR * uR ? tca - sqrt(uR * uR - d2) : tca + thc;
        float path = max(t1 - t0, 0.0);
        float maxPath = 2.0 * sqrt(ra2 - uR * uR);
        vec3 mid = cameraPosition + rd * (t0 + t1) * 0.5;
        float h = clamp((length(mid - uCenter) - uR) / (uRa - uR), 0.0, 1.0);
        float density = exp(-h * 2.6);
        vec3 up = normalize(mid - uCenter);
        float mu = dot(up, normalize(uSun - mid));
        float light = smoothstep(-0.32, 0.35, mu);
        vec3 col = mix(uDusk, uDay, smoothstep(-0.05, 0.45, mu));
        // forward scattering when looking towards the Sun through the limb
        float fwd = pow(max(dot(rd, normalize(uSun - mid)), 0.0), 8.0) * 0.8;
        float glow = (path / maxPath) * density * light * uStrength;
        gl_FragColor = vec4(col * glow * (1.0 + fwd), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Planetary ring: textured annulus, lit from either side, darkened where the planet blocks the Sun. */
export function ringMaterial(tex: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: tex },
      uSun: { value: new THREE.Vector3() },
      uPlanet: { value: new THREE.Vector4() },
      uNormal: { value: new THREE.Vector3(0, 1, 0) },
    },
    vertexShader: /* glsl */ `
      ${LOGDEPTH.vertPars}
      varying vec2 vUv;
      varying vec3 vWPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        ${LOGDEPTH.vert}
      }`,
    fragmentShader: /* glsl */ `
      ${LOGDEPTH.fragPars}
      uniform sampler2D uTex;
      uniform vec3 uSun;
      uniform vec4 uPlanet;
      uniform vec3 uNormal;
      varying vec2 vUv;
      varying vec3 vWPos;
      void main() {
        ${LOGDEPTH.frag}
        vec4 c = texture2D(uTex, vec2(vUv.x, 0.5));
        if (c.a < 0.01) discard;
        vec3 L = normalize(uSun - vWPos);
        vec3 V = normalize(cameraPosition - vWPos);
        // lit face vs. the face turned away from the Sun (light shining through)
        float sameSide = sign(dot(L, uNormal)) * sign(dot(V, uNormal));
        float lit = sameSide > 0.0 ? 1.0 : mix(0.18, 0.55, 1.0 - c.a);
        // planet shadow (soft edge)
        vec3 oc = uPlanet.xyz - vWPos;
        float tca = dot(oc, L);
        float shadow = 1.0;
        if (tca > 0.0) {
          float d = sqrt(max(dot(oc, oc) - tca * tca, 0.0));
          shadow = smoothstep(uPlanet.w * 0.985, uPlanet.w * 1.02, d);
        }
        float phase = 0.85 + 0.35 * pow(max(dot(-L, V), 0.0), 6.0);
        vec3 col = c.rgb * lit * mix(0.04, 1.0, shadow) * phase * 1.25;
        gl_FragColor = vec4(col, c.a * 0.96);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

/** Ring geometry whose u runs from the inner to the outer edge, lying in the XZ plane. */
export function ringGeometry(inner: number, outer: number) {
  const g = new THREE.RingGeometry(inner, outer, 384, 4);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k);
    uv.setXY(k, (v.length() - inner) / (outer - inner), 0.5);
  }
  g.rotateX(-Math.PI / 2);
  return g;
}

/** The Sun's photosphere: two drifting layers of the photo map, limb darkening, HDR output for the bloom. */
export function sunMaterial(tex: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tex }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      ${LOGDEPTH.vertPars}
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vWPos;
      varying vec3 vOPos;
      void main() {
        vUv = uv;
        vOPos = position;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        ${LOGDEPTH.vert}
      }`,
    fragmentShader: /* glsl */ `
      ${LOGDEPTH.fragPars}
      uniform sampler2D uTex;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vWPos;
      varying vec3 vOPos;
      ${NOISE_GLSL}
      void main() {
        ${LOGDEPTH.frag}
        vec3 p = normalize(vOPos);
        float n = fbm(p * 6.0 + vec3(uTime * 0.05, uTime * 0.03, 0.0));
        float g = fbm(p * 26.0 - vec3(0.0, uTime * 0.11, uTime * 0.07));
        vec2 uv = vUv + vec2(uTime * 0.0015, 0.0) + (vec2(n, g) - 0.5) * 0.012;
        vec3 c = texture2D(uTex, uv).rgb;
        c *= 0.75 + 0.5 * g;
        float mu = clamp(dot(normalize(vN), normalize(cameraPosition - vWPos)), 0.0, 1.0);
        float limb = 0.28 + 0.72 * pow(mu, 0.6);
        vec3 hot = mix(vec3(1.0, 0.38, 0.06), vec3(1.0, 0.8, 0.5), pow(mu, 0.7));
        gl_FragColor = vec4(c * hot * limb * 2.6, 1.0);
      }`,
  });
}

/** Radial glow texture for the corona and the starlike halo of distant suns. */
export function glowTexture(stops: [number, string][]) {
  const s = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
