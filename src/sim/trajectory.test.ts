/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SPACECRAFT } from '../data/spacecraft';
import { len, sub } from './math';
import { heliocentric } from './system';
import { craftState, parseTrajectory, segmentState, type TrajectoryJson } from './trajectory';

const load = (id: string) => parseTrajectory(JSON.parse(readFileSync(new URL(`../../public/trajectories/${id}.json`, import.meta.url), 'utf8')) as TrajectoryJson);
const at = (iso: string) => Date.parse(iso);
const distTo = (body: string, id: string, iso: string) => {
  const s = craftState(load(id), at(iso), heliocentric)!;
  return len(sub(s.pos, heliocentric(body, at(iso))));
};

describe('trajectories', () => {
  it('passes through every sample with its velocity', () => {
    const seg = load('artemis-2').segments[0]!;
    for (let k = 0; k < seg.t.length - 1; k++) {
      const { pos, vel } = segmentState(seg, seg.t[k]!);
      for (let a = 0; a < 3; a++) {
        expect(pos[a]).toBeCloseTo(seg.p[k * 3 + a]!, 6);
        expect(vel[a]).toBeCloseTo(seg.v[k * 3 + a]!, 6);
      }
    }
  });

  it('flies Artemis II around the Moon and back to the Earth', () => {
    const tr = load('artemis-2');
    expect(tr.segments.map((s) => s.center)).toEqual(['earth', 'moon', 'earth']);
    // closest approach to the Moon on 6 April 2026, a few thousand km above the far side
    let min = Infinity;
    for (let t = at('2026-04-06T12:00:00Z'); t < at('2026-04-07T12:00:00Z'); t += 60_000) {
      const s = craftState(tr, t, heliocentric)!;
      min = Math.min(min, len(sub(s.pos, heliocentric('moon', t))));
    }
    expect(min).toBeGreaterThan(1737 + 3000);
    expect(min).toBeLessThan(1737 + 12_000);
    expect(distTo('earth', 'artemis-2', '2026-04-10T23:00:00Z')).toBeLessThan(60_000);
  });

  it('brings Mars 2020 to Mars, not to where approximate elements would miss it', () => {
    expect(distTo('mars', 'mars-2020', '2021-02-18T20:40:00Z')).toBeLessThan(12_000);
    expect(distTo('earth', 'mars-2020', '2020-07-30T14:00:00Z')).toBeLessThan(100_000);
  });

  it('keeps Juno on its orbit around the app\'s own Jupiter', () => {
    // first close pass (perijove 1): 27 August 2016, about 4200 km above the clouds
    let min = Infinity;
    for (let t = at('2016-08-27T11:00:00Z'); t < at('2016-08-27T15:00:00Z'); t += 30_000) min = Math.min(min, distTo('jupiter', 'juno', new Date(t).toISOString()));
    expect(min - 71_492).toBeGreaterThan(2_000);
    expect(min - 71_492).toBeLessThan(8_000);
    // apojove of the 53-day orbits: about 8 million km
    expect(distTo('jupiter', 'juno', '2016-09-23T00:00:00Z')).toBeGreaterThan(6e6);
  });

  it('flies Voyager 2 past all four giant planets', () => {
    const passes: [string, string, number][] = [
      ['jupiter', '1979-07-09T22:29:00Z', 721_000],
      ['saturn', '1981-08-26T03:24:00Z', 161_000],
      ['uranus', '1986-01-24T17:59:00Z', 107_000],
      ['neptune', '1989-08-25T03:56:00Z', 29_240],
    ];
    for (const [body, iso, km] of passes) expect(Math.abs(distTo(body, 'voyager-2', iso) - km) / km).toBeLessThan(0.05);
  });

  it('has no jumps where segments hand over', () => {
    for (const id of SPACECRAFT.map((c) => c.id)) {
      const tr = load(id);
      for (let k = 1; k < tr.segments.length; k++) {
        const t = tr.segments[k]!.t[0]!;
        const a = craftState(tr, t - 1, heliocentric)!.pos;
        const b = craftState(tr, t + 1, heliocentric)!.pos;
        expect(len(sub(a, b))).toBeLessThan(50);
      }
    }
  });

  it('is empty outside the table', () => {
    expect(craftState(load('mars-2020'), at('2019-01-01T00:00:00Z'), heliocentric)).toBeNull();
  });
});
