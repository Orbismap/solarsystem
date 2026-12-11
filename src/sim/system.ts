import { BODIES, BODY, type Body } from '../data/bodies';
import { add, cross, norm, scale, sub, type V3 } from './math';
import { equatorFrame, primeMeridian, relativePosition, type OrbitModel } from './orbits';

/** Earth/Moon mass ratio: Earth sits this fraction of the Moon's distance away from the barycentre. */
const EARTH_MOON_MASS = 81.30057;

export interface BodyState {
  body: Body;
  /** Heliocentric position, ecliptic J2000, km. */
  pos: V3;
  /** Position relative to the parent, km. */
  rel: V3;
  /** Spin axis (unit, ecliptic). */
  pole: V3;
  /** Body-fixed x axis: longitude 0 on the equator. */
  meridian: V3;
}

const MOON_MODEL: OrbitModel = { kind: 'moon-meeus' };

/** A body's position relative to its parent (km); `moon` is the geocentric Moon if already known. */
function relativeOf(b: Body, ms: number, moon?: V3): V3 {
  const rel = relativePosition(b.orbit, ms, b.parent ? BODY.get(b.parent)?.rotation : undefined);
  // the JPL elements describe the Earth–Moon barycentre; Earth itself wobbles around it
  if (b.id !== 'earth') return rel;
  return sub(rel, scale(moon ?? relativePosition(MOON_MODEL, ms), 1 / (1 + EARTH_MOON_MASS)));
}

/** Heliocentric position of one body (km), without computing the whole system. */
export function heliocentric(id: string, ms: number): V3 {
  const b = BODY.get(id);
  if (!b) throw new Error(`unknown body ${id}`);
  const rel = relativeOf(b, ms);
  return b.parent ? add(heliocentric(b.parent, ms), rel) : rel;
}

/** Positions and orientations of every body at one instant. Plain data, recomputed each frame (cheap: ~40 bodies). */
export function computeSystem(ms: number): Map<string, BodyState> {
  const out = new Map<string, BodyState>();
  const moon = relativePosition(MOON_MODEL, ms);

  for (const b of BODIES) {
    const parent = b.parent ? out.get(b.parent) : undefined;
    const parentBody = b.parent ? BODY.get(b.parent) : undefined;
    const rel = relativeOf(b, ms, moon);
    const pos = parent ? add(parent.pos, rel) : rel;

    let pole: V3 = [0, 0, 1];
    let meridian: V3 = [1, 0, 0];
    if (b.rotation) {
      const f = equatorFrame(b.rotation, ms);
      pole = f.pole;
      meridian = primeMeridian(b.rotation, ms, f);
    } else if (b.locked && parent) {
      // tidally locked: spin axis along the orbit normal, longitude 0 facing the parent
      const toParent = norm(scale(rel, -1));
      const ahead = norm(sub(relativePosition(b.orbit, ms + 60_000, parentBody?.rotation), rel));
      pole = norm(cross(scale(toParent, -1), ahead));
      meridian = toParent;
    }
    out.set(b.id, { body: b, pos, rel, pole, meridian });
  }
  return out;
}
