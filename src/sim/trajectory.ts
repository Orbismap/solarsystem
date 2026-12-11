import { add, scale, sub, type V3 } from './math';
import { DAY_MS } from './time';

/**
 * Spacecraft trajectories from tables (written by scripts/fetch-trajectories.mjs from JPL Horizons).
 *
 * A trajectory is a chain of segments. Each segment holds state vectors (km, km/s, ecliptic J2000) relative to one
 * centre: the Sun, or a planet or the Moon while the craft is inside its sphere of influence. Between samples the
 * position is a cubic Hermite polynomial through both positions and velocities, which is why a cruise needs few
 * samples and a flyby many.
 *
 * The app's planets come from approximate elements, so a segment around a planet is placed on the app's planet,
 * not on Horizons' one: the craft circles the Jupiter you see. Where segments meet, the segment with the wider frame
 * (Sun, then planets) takes over the difference and fades it out over a few weeks (or half the segment), so the path
 * has no jump at the hand-over.
 */
export interface Segment {
  /** Centre body id ('sun', 'earth', 'moon', 'jupiter' …). */
  center: string;
  /** Sample times, ms (UTC). */
  t: Float64Array;
  p: Float64Array;
  v: Float64Array;
  /** Horizons' heliocentric position of the centre at the segment's first and last sample. */
  h0?: V3;
  h1?: V3;
}

export interface Trajectory {
  id: string;
  segments: Segment[];
  start: number;
  end: number;
}

export interface TrajectoryJson {
  id: string;
  segments: { c: string; t0: number; s: number[]; h0?: V3; h1?: V3 }[];
}

export function parseTrajectory(json: TrajectoryJson): Trajectory {
  const segments = json.segments.map((seg): Segment => {
    const n = seg.s.length / 7;
    const t = new Float64Array(n);
    const p = new Float64Array(n * 3);
    const v = new Float64Array(n * 3);
    for (let k = 0; k < n; k++) {
      t[k] = seg.t0 + seg.s[k * 7]! * 1000;
      for (let a = 0; a < 3; a++) {
        p[k * 3 + a] = seg.s[k * 7 + 1 + a]!;
        v[k * 3 + a] = seg.s[k * 7 + 4 + a]!;
      }
    }
    return { center: seg.c, t, p, v, h0: seg.h0, h1: seg.h1 };
  });
  const last = segments[segments.length - 1]!;
  return { id: json.id, segments, start: segments[0]!.t[0]!, end: last.t[last.t.length - 1]! };
}

/** Index of the last element of a sorted array that is ≤ x (or 0). */
function floorIndex(a: Float64Array, x: number): number {
  let lo = 0;
  let hi = a.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (a[mid]! <= x) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function segmentIndex(tr: Trajectory, ms: number): number {
  if (ms < tr.start || ms > tr.end) return -1;
  for (let k = 0; k < tr.segments.length; k++) {
    const t = tr.segments[k]!.t;
    if (ms <= t[t.length - 1]!) return k;
  }
  return -1;
}

/** Position and velocity relative to the segment's centre (cubic Hermite between the samples around `ms`). */
export function segmentState(seg: Segment, ms: number): { pos: V3; vel: V3 } {
  const n = seg.t.length;
  const i = Math.min(floorIndex(seg.t, ms), n - 2);
  const j = i + 1;
  const t0 = seg.t[i]!;
  const h = (seg.t[j]! - t0) / 1000;
  const s = (ms - t0) / (seg.t[j]! - t0);
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  const d00 = (6 * s2 - 6 * s) / h;
  const d10 = 3 * s2 - 4 * s + 1;
  const d01 = (-6 * s2 + 6 * s) / h;
  const d11 = 3 * s2 - 2 * s;
  const pos: V3 = [0, 0, 0];
  const vel: V3 = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    const p0 = seg.p[i * 3 + a]!, p1 = seg.p[j * 3 + a]!;
    const v0 = seg.v[i * 3 + a]!, v1 = seg.v[j * 3 + a]!;
    pos[a] = h00 * p0 + h10 * h * v0 + h01 * p1 + h11 * h * v1;
    vel[a] = d00 * p0 + d10 * v0 + d01 * p1 + d11 * v1;
  }
  return { pos, vel };
}

/** Heliocentric position of a body in the app's own model (sim/system.ts `heliocentric`). */
export type BodyPosition = (id: string, ms: number) => V3;

const HANDOVER_MS = 30 * DAY_MS;
/** At a hand-over the segment with the wider frame adapts, so the path stays true near the smaller body. */
const RANK: Record<string, number> = { sun: 2, moon: 0 };
const rank = (center: string) => RANK[center] ?? 1;
const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/** How far the app's centre is from Horizons' at a segment end (zero around the Sun). */
function centreError(seg: Segment, end: 0 | 1, bodyPos: BodyPosition): V3 {
  const h = end === 0 ? seg.h0 : seg.h1;
  if (seg.center === 'sun' || !h) return [0, 0, 0];
  return sub(bodyPos(seg.center, end === 0 ? seg.t[0]! : seg.t[seg.t.length - 1]!), h);
}

export interface CraftState {
  /** Heliocentric position in the app's frame, km. */
  pos: V3;
  /** Position and velocity relative to the segment's centre. */
  rel: V3;
  vel: V3;
  center: string;
  /** Start and end of the current segment, ms: a long one around a planet means the craft orbits it. */
  segment: [number, number];
}

/** Where the craft is at `ms`, placed on the app's own bodies; null outside the table. */
export function craftState(tr: Trajectory, ms: number, bodyPos: BodyPosition): CraftState | null {
  const k = segmentIndex(tr, ms);
  if (k < 0) return null;
  const seg = tr.segments[k]!;
  const { pos: rel, vel } = segmentState(seg, ms);
  let pos = seg.center === 'sun' ? rel : add(bodyPos(seg.center, ms), rel);
  // hand-overs: at each end, shift onto where the neighbouring segment puts the craft, fading towards the middle
  const a = seg.t[0]!;
  const b = seg.t[seg.t.length - 1]!;
  const fade = Math.min(HANDOVER_MS, (b - a) / 2);
  const prev = tr.segments[k - 1];
  const next = tr.segments[k + 1];
  if (prev && fade > 0 && rank(seg.center) >= rank(prev.center)) {
    const w = smooth(1 - (ms - a) / fade);
    if (w > 0) pos = add(pos, scale(sub(centreError(prev, 1, bodyPos), centreError(seg, 0, bodyPos)), w));
  }
  if (next && fade > 0 && rank(seg.center) > rank(next.center)) {
    const w = smooth(1 - (b - ms) / fade);
    if (w > 0) pos = add(pos, scale(sub(centreError(next, 0, bodyPos), centreError(seg, 1, bodyPos)), w));
  }
  return { pos, rel, vel, center: seg.center, segment: [a, b] };
}

/** Sample times of the table between two instants: the knots where the path bends, for drawing it. */
export function knotsBetween(tr: Trajectory, from: number, to: number, out: number[] = []): number[] {
  for (const seg of tr.segments) {
    const t = seg.t;
    if (t[t.length - 1]! < from || t[0]! > to) continue;
    for (let k = floorIndex(t, from); k < t.length && t[k]! <= to; k++) if (t[k]! >= from) out.push(t[k]!);
  }
  return out;
}
