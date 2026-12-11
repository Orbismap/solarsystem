import { BODIES, BODY, type Body } from '../data/bodies';
import { add, cross, norm, scale, sub, type V3 } from './math';
import { equatorFrame, primeMeridian, relativePosition } from './orbits';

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

/** Positions and orientations of every body at one instant. Plain data, recomputed each frame (cheap: ~40 bodies). */
export function computeSystem(ms: number): Map<string, BodyState> {
  const out = new Map<string, BodyState>();
  const moon = relativePosition({ kind: 'moon-meeus' }, ms);

  for (const b of BODIES) {
    const parent = b.parent ? out.get(b.parent) : undefined;
    const parentBody = b.parent ? BODY.get(b.parent) : undefined;
    let rel = relativePosition(b.orbit, ms, parentBody?.rotation);
    // the JPL elements describe the Earth–Moon barycentre; Earth itself wobbles around it
    if (b.id === 'earth') rel = sub(rel, scale(moon, 1 / (1 + EARTH_MOON_MASS)));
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
