import { AU, DEG, cross, eqToEcl, norm, radec, rotate, wrapDeg, type V3 } from './math';
import { centJ2000, daysJ2000 } from './time';

/**
 * Orbit models. Each returns the position of a body relative to its parent, in the ecliptic J2000 frame, in km.
 * New kinds (spacecraft trajectories from tables, SGP4 satellites, Horizons ephemerides) plug in as further
 * `OrbitModel` variants: the rest of the app only calls `relativePosition()`.
 */
export type OrbitModel =
  | { kind: 'fixed' }
  /** JPL "Approximate Positions of the Planets", table 1 (1800–2050): elements and rates per Julian century. */
  | { kind: 'kepler-jpl'; el: [number, number, number, number, number, number]; rate: [number, number, number, number, number, number] }
  /** Earth's Moon: main terms of Meeus' lunar theory (accurate to a few hundredths of a degree). */
  | { kind: 'moon-meeus' }
  /** Mean elements of a moon in its parent's equatorial plane (or the ecliptic), angles in degrees, a in km. */
  | {
      kind: 'mean';
      a: number;
      e?: number;
      i?: number;
      node?: number;
      peri?: number;
      /** Mean longitude at J2000 (degrees). */
      L0: number;
      /** Sidereal period in days. Retrograde orbits use an inclination above 90°. */
      period: number;
      /** Reference plane: the parent's equator (default) or the ecliptic. */
      plane?: 'equator' | 'ecliptic';
      /** Apsidal and nodal precession, degrees per day. */
      periRate?: number;
      nodeRate?: number;
    };

/** IAU WGCCRE rotation model: pole (RA/Dec, degrees, per century) and prime meridian (degrees, per day). */
export interface Rotation {
  ra: [number, number];
  dec: [number, number];
  w: [number, number];
}

/** Solves Kepler's equation for the eccentric anomaly (radians). */
export function eccentricAnomaly(M: number, e: number): number {
  let E = e < 0.8 ? M : Math.PI;
  for (let k = 0; k < 30; k++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-12) break;
  }
  return E;
}

/** Position on an ellipse from classical elements (angles in radians) in the reference plane frame. */
export function ellipsePosition(a: number, e: number, i: number, node: number, argPeri: number, M: number): V3 {
  const E = eccentricAnomaly(M, e);
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(argPeri), sw = Math.sin(argPeri);
  const cn = Math.cos(node), sn = Math.sin(node);
  const ci = Math.cos(i), si = Math.sin(i);
  return [
    (cw * cn - sw * sn * ci) * xp + (-sw * cn - cw * sn * ci) * yp,
    (cw * sn + sw * cn * ci) * xp + (-sw * sn + cw * cn * ci) * yp,
    sw * si * xp + cw * si * yp,
  ];
}

function keplerJpl(el: number[], rate: number[], ms: number): V3 {
  const T = centJ2000(ms);
  const [a, e, I, L, peri, node] = el.map((v, k) => v + rate[k]! * T) as [number, number, number, number, number, number];
  const M = wrapDeg(L - peri) * DEG;
  return ellipsePosition(a * AU, e, I * DEG, node * DEG, (peri - node) * DEG, M);
}

/** Geocentric Moon (Meeus, Astronomical Algorithms ch. 47, largest terms), ecliptic J2000. */
function moonMeeus(ms: number): V3 {
  const T = centJ2000(ms);
  const Lp = 218.3164477 + 481267.88123421 * T;
  const D = (297.8501921 + 445267.1114034 * T) * DEG;
  const M = (357.5291092 + 35999.0502909 * T) * DEG;
  const Mp = (134.9633964 + 477198.8675055 * T) * DEG;
  const F = (93.272095 + 483202.0175233 * T) * DEG;
  const lon =
    Lp +
    6.288774 * Math.sin(Mp) +
    1.274027 * Math.sin(2 * D - Mp) +
    0.658314 * Math.sin(2 * D) +
    0.213618 * Math.sin(2 * Mp) -
    0.185116 * Math.sin(M) -
    0.114332 * Math.sin(2 * F) +
    0.058793 * Math.sin(2 * D - 2 * Mp) +
    0.057066 * Math.sin(2 * D - M - Mp) +
    0.053322 * Math.sin(2 * D + Mp) +
    0.045758 * Math.sin(2 * D - M) -
    0.040923 * Math.sin(M - Mp) -
    0.03472 * Math.sin(D) -
    0.030383 * Math.sin(M + Mp) +
    0.015327 * Math.sin(2 * D - 2 * F) -
    0.012528 * Math.sin(Mp + 2 * F) +
    0.01098 * Math.sin(Mp - 2 * F) -
    1.3969713 * T; // precession: equinox of date → J2000
  const lat =
    5.128122 * Math.sin(F) +
    0.280602 * Math.sin(Mp + F) +
    0.277693 * Math.sin(Mp - F) +
    0.173237 * Math.sin(2 * D - F) +
    0.055413 * Math.sin(2 * D - F + Mp) +
    0.046271 * Math.sin(2 * D - F - Mp) +
    0.032573 * Math.sin(2 * D + F - Mp) +
    0.017198 * Math.sin(2 * Mp + F);
  const r =
    385000.56 -
    20905.355 * Math.cos(Mp) -
    3699.111 * Math.cos(2 * D - Mp) -
    2955.968 * Math.cos(2 * D) -
    569.925 * Math.cos(2 * Mp) +
    48.888 * Math.cos(M) -
    3.149 * Math.cos(2 * F) +
    246.158 * Math.cos(2 * D - 2 * Mp) -
    152.138 * Math.cos(2 * D - M - Mp) -
    170.733 * Math.cos(2 * D + Mp) -
    204.586 * Math.cos(2 * D - M) -
    129.62 * Math.cos(M - Mp) +
    108.743 * Math.cos(D) +
    104.755 * Math.cos(M + Mp);
  const l = lon * DEG;
  const b = lat * DEG;
  return [r * Math.cos(b) * Math.cos(l), r * Math.cos(b) * Math.sin(l), r * Math.sin(b)];
}

/** Body axes in the ecliptic frame: pole, and the node of the equator on the ICRF equator (x of the equatorial plane). */
export interface EquatorFrame {
  pole: V3;
  node: V3;
  /** 90° ahead of node along the equator (direction of rotation). */
  ahead: V3;
}

export function equatorFrame(rot: Rotation, ms: number): EquatorFrame {
  const T = centJ2000(ms);
  const ra = (rot.ra[0] + rot.ra[1] * T) * DEG;
  const de = (rot.dec[0] + rot.dec[1] * T) * DEG;
  const poleEq = radec(ra, de);
  const nodeEq: V3 = [-Math.sin(ra), Math.cos(ra), 0];
  const pole = eqToEcl(poleEq);
  const node = eqToEcl(nodeEq);
  return { pole, node, ahead: cross(pole, node) };
}

/** Prime meridian direction (ecliptic frame): the body-fixed x axis at longitude 0. */
export function primeMeridian(rot: Rotation, ms: number, frame = equatorFrame(rot, ms)): V3 {
  const W = wrapDeg(rot.w[0] + rot.w[1] * daysJ2000(ms)) * DEG;
  return norm(rotate(frame.node, frame.pole, W));
}

const ECLIPTIC_FRAME: EquatorFrame = { pole: [0, 0, 1], node: [1, 0, 0], ahead: [0, 1, 0] };

/** Position relative to the parent, ecliptic J2000, km. `parentRotation` is needed for moons in the parent's equator. */
export function relativePosition(model: OrbitModel, ms: number, parentRotation?: Rotation): V3 {
  switch (model.kind) {
    case 'fixed':
      return [0, 0, 0];
    case 'kepler-jpl':
      return keplerJpl(model.el, model.rate, ms);
    case 'moon-meeus':
      return moonMeeus(ms);
    case 'mean': {
      const d = daysJ2000(ms);
      const n = 360 / model.period;
      const node = (model.node ?? 0) + (model.nodeRate ?? 0) * d;
      const peri = (model.peri ?? 0) + (model.periRate ?? 0) * d;
      const L = model.L0 + n * d;
      // retrograde moons (Triton) have an inclination above 90°
      const M = wrapDeg(L - peri) * DEG;
      const local = ellipsePosition(model.a, model.e ?? 0, (model.i ?? 0) * DEG, node * DEG, (peri - node) * DEG, M);
      const f = model.plane === 'ecliptic' || !parentRotation ? ECLIPTIC_FRAME : equatorFrame(parentRotation, ms);
      return [
        f.node[0] * local[0] + f.ahead[0] * local[1] + f.pole[0] * local[2],
        f.node[1] * local[0] + f.ahead[1] * local[1] + f.pole[1] * local[2],
        f.node[2] * local[0] + f.ahead[2] * local[1] + f.pole[2] * local[2],
      ];
    }
  }
}

/** Orbital period in days, for sampling the path. */
export function orbitPeriod(model: OrbitModel): number {
  switch (model.kind) {
    case 'fixed':
      return 0;
    case 'kepler-jpl':
      return 36525 * (360 / model.rate[3]);
    case 'moon-meeus':
      return 27.321661;
    case 'mean':
      return model.period;
  }
}

