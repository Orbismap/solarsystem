import { describe, expect, it } from 'vitest';
import { AU, DEG, dot, len, norm, sub } from './math';
import { computeSystem } from './system';

const at = (iso: string) => computeSystem(Date.parse(iso));

describe('simulation', () => {
  it('puts the Earth about 1 AU from the Sun, nearest in early January', () => {
    const jan = len(at('2026-01-03T12:00:00Z').get('earth')!.pos) / AU;
    const jul = len(at('2026-07-04T12:00:00Z').get('earth')!.pos) / AU;
    expect(jan).toBeCloseTo(0.9833, 2);
    expect(jul).toBeCloseTo(1.0167, 2);
  });

  it('keeps the Moon between perigee and apogee', () => {
    for (let d = 0; d < 60; d += 3) {
      const r = len(at(new Date(Date.UTC(2026, 0, 1 + d)).toISOString()).get('moon')!.rel);
      expect(r).toBeGreaterThan(355_000);
      expect(r).toBeLessThan(407_000);
    }
  });

  it('has a full moon on 2026-12-24 (Moon opposite the Sun)', () => {
    const s = at('2026-12-24T01:28:00Z');
    const earth = s.get('earth')!;
    const toSun = norm(sub([0, 0, 0], earth.pos));
    const toMoon = norm(s.get('moon')!.rel);
    expect(Math.acos(dot(toSun, toMoon)) / DEG).toBeGreaterThan(170);
  });

  it('turns Greenwich towards the Sun around 12:00 UTC', () => {
    // March equinox 2026: the subsolar point is near longitude −2° (equation of time −7.5 min) at 12:00 UTC
    const s = at('2026-03-20T12:00:00Z');
    const e = s.get('earth')!;
    const toSun = norm(sub([0, 0, 0], e.pos));
    const along = toSun.map((v, k) => v - dot(toSun, e.pole) * e.pole[k]!) as [number, number, number];
    const angle = Math.acos(dot(norm(along), e.meridian)) / DEG;
    expect(angle).toBeLessThan(4);
  });

  it('tilts the Earth 23.4° against the ecliptic', () => {
    const e = at('2026-06-01T00:00:00Z').get('earth')!;
    expect(Math.acos(e.pole[2]) / DEG).toBeCloseTo(23.44, 0);
  });

  it('places Jupiter about 5.2 AU out', () => {
    const r = len(at('2026-06-01T00:00:00Z').get('jupiter')!.pos) / AU;
    expect(r).toBeGreaterThan(4.9);
    expect(r).toBeLessThan(5.5);
  });
});
