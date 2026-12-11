import { BODIES, type Body } from '../data/bodies';
import { AU, add, len, scale, type V3 } from '../sim/math';
import type { BodyState } from '../sim/system';

/**
 * How the real system is drawn. True sizes and distances cannot be shown together on a screen, so each scene picks
 * a layout: distances around the Sun and around planets are compressed by a power law, and bodies can be enlarged.
 * All values are numbers so a change of scene animates smoothly (see lerpLayout); exponents of 1 and boosts of 1
 * give the true picture ("Maßstabsgetreu").
 */
export interface Layout {
  /** Exponent for distances from the Sun (1 = true). */
  helioQ: number;
  /** Exponent for moon distances in units of the parent's radius (1 = true). */
  moonQ: number;
  /** Enlargement of planets, dwarf planets and their moons. */
  planetBoost: number;
  /** Enlargement of the Sun. */
  sunBoost: number;
}

export const TRUE_LAYOUT: Layout = { helioQ: 1, moonQ: 1, planetBoost: 1, sunBoost: 1 };

export const lerpLayout = (a: Layout, b: Layout, t: number): Layout => ({
  helioQ: a.helioQ + (b.helioQ - a.helioQ) * t,
  moonQ: a.moonQ + (b.moonQ - a.moonQ) * t,
  // boosts interpolate geometrically so sizes grow evenly
  planetBoost: Math.exp(Math.log(a.planetBoost) + (Math.log(b.planetBoost) - Math.log(a.planetBoost)) * t),
  sunBoost: Math.exp(Math.log(a.sunBoost) + (Math.log(b.sunBoost) - Math.log(a.sunBoost)) * t),
});

/** Scene units: 1 unit = 1000 km. */
export const KM = 1 / 1000;

export interface Placed {
  /** Display position, scene units, ecliptic axes, double precision. */
  pos: V3;
  /** Display radius, scene units. */
  radius: number;
  /** Factor from true km offsets around this body to display offsets (for moons, rings, satellites). */
  localScale: number;
}

export const boostOf = (b: Body, l: Layout) => (b.kind === 'star' ? l.sunBoost : l.planetBoost);

/** Compresses a heliocentric distance (km). */
export const helioDistance = (d: number, l: Layout) => AU * Math.pow(d / AU, l.helioQ);

/**
 * Compresses a distance from a planet (km) in units of its true radius; the result is in display km around the
 * parent. q = 1 keeps it true (times the boost); below 1 the moons move in, but never inside the enlarged parent.
 */
export const moonDistance = (d: number, parentRadius: number, l: Layout) => {
  const x = d / parentRadius;
  return parentRadius * l.planetBoost * (Math.pow(x, l.moonQ) + (1 - l.moonQ));
};

/** Display offset of a point at true offset `rel` (km) from a body: used for orbits, moons and anything attached. */
export function displayOffset(rel: V3, parent: Body, l: Layout): V3 {
  const d = len(rel);
  if (d === 0) return [0, 0, 0];
  const dd = parent.kind === 'star' ? helioDistance(d, l) : moonDistance(d, parent.radius, l);
  return scale(rel, (dd / d) * KM);
}

/** Places every body: parents first (BODIES is ordered so). */
export function place(states: Map<string, BodyState>, l: Layout): Map<string, Placed> {
  const out = new Map<string, Placed>();
  for (const b of BODIES) {
    const s = states.get(b.id)!;
    const boost = boostOf(b, l);
    const radius = b.radius * boost * KM;
    if (!b.parent) {
      out.set(b.id, { pos: scale(s.pos, KM), radius, localScale: boost * KM });
      continue;
    }
    const parent = out.get(b.parent)!;
    const pb = states.get(b.parent)!.body;
    out.set(b.id, { pos: add(parent.pos, displayOffset(s.rel, pb, l)), radius, localScale: boost * KM });
  }
  return out;
}
