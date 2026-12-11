/**
 * Double-precision vectors for the simulation. Rendering works in float32 relative to a floating origin
 * (see render/engine.ts), so all absolute positions stay here as plain JS numbers.
 *
 * Frames:
 *  - ICRF / equatorial J2000: x = vernal equinox, z = celestial north pole.
 *  - Ecliptic J2000: x = vernal equinox, z = ecliptic north pole. All positions in the sim use this frame, in km.
 *  - Scene (three.js): x = ecl x, y = ecl z (up), z = −ecl y. See toScene().
 */
export type V3 = [number, number, number];

export const DEG = Math.PI / 180;
export const AU = 149_597_870.7; // km
export const OBLIQUITY = 23.43928 * DEG; // J2000

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpV = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Equatorial (ICRF) → ecliptic J2000. */
export function eqToEcl([x, y, z]: V3): V3 {
  const c = Math.cos(OBLIQUITY);
  const s = Math.sin(OBLIQUITY);
  return [x, c * y + s * z, -s * y + c * z];
}

/** Ecliptic → three.js scene axes (y up). */
export const toScene = ([x, y, z]: V3): V3 => [x, z, -y];

/** Unit vector from right ascension / declination (radians) in the equatorial frame. */
export const radec = (ra: number, de: number): V3 => [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)];

/** Rotates `v` by angle `a` around unit axis `k` (Rodrigues). */
export function rotate(v: V3, k: V3, a: number): V3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const kv = cross(k, v);
  const kd = dot(k, v) * (1 - c);
  return [v[0] * c + kv[0] * s + k[0] * kd, v[1] * c + kv[1] * s + k[1] * kd, v[2] * c + kv[2] * s + k[2] * kd];
}

export const wrapDeg = (d: number) => ((d % 360) + 360) % 360;
