#!/usr/bin/env node
/**
 * Fetches spacecraft trajectories from JPL Horizons and writes compact tables to public/trajectories/<id>.json.
 *
 *   node scripts/fetch-trajectories.mjs            all spacecraft
 *   node scripts/fetch-trajectories.mjs juno       only some
 *
 * State vectors (position km, velocity km/s) are in the ecliptic J2000 frame at UTC instants, the frame the app
 * simulates in. The app interpolates between samples with cubic Hermite polynomials (position and velocity), so a
 * quiet cruise needs a sample every few weeks while a flyby needs one every minute. The script starts coarse,
 * re-fetches finer wherever the interpolation misses a sample by more than the tolerance, and finally drops every
 * sample the interpolation can do without. The tolerance is a small part of the distance to the nearest planet:
 * a few km at a flyby, thousands of km in deep space.
 *
 * Segments: the app's planet positions come from approximate elements (Jupiter can be off by a million km), so a
 * craft stored only around the Sun would miss its planet. Inside a planet's (or the Moon's) sphere of influence the
 * path is therefore stored relative to that body, and the app adds its own position of the body. Each such segment
 * also carries Horizons' position of the body at its ends, so the app can smooth the hand-over.
 *
 * Responses are cached in node_modules/.cache/horizons.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/trajectories');
const CACHE = join(ROOT, 'node_modules/.cache/horizons');

/** Horizons ids and the span to store (UTC). Names, colours and texts live in src/data/spacecraft.ts. */
const CRAFT = [
  { id: 'voyager-1', horizons: '-31', start: '1977-09-05 14:00', stop: '2035-01-01' },
  { id: 'voyager-2', horizons: '-32', start: '1977-08-20 15:40', stop: '2035-01-01' },
  { id: 'new-horizons', horizons: '-98', start: '2006-01-19 20:00', stop: '2035-01-01' },
  { id: 'juno', horizons: '-61', start: '2011-08-05 17:30', stop: '2028-09-01' },
  { id: 'mars-2020', horizons: '-168', start: '2020-07-30 13:00', stop: '2021-02-18 20:44' },
  { id: 'parker', horizons: '-96', start: '2018-08-12 08:30', stop: '2032-12-31' },
  { id: 'juice', horizons: '-28', start: '2023-04-14 13:00', stop: '2031-07-21' },
  { id: 'psyche', horizons: '-255', start: '2023-10-13 15:30', stop: '2029-02-27' },
  { id: 'europa-clipper', horizons: '-159', start: '2024-10-14 16:30', stop: '2034-09-01' },
  { id: 'artemis-2', horizons: '-1024', start: '2026-04-02 02:00', stop: '2026-04-10 23:50' },
];

/** Bodies a craft can be stored relative to: Horizons id, app id, sphere of influence (km). Moon before Earth. */
const CENTERS = [
  { hz: '301', id: 'moon', soi: 66_100 },
  { hz: '199', id: 'mercury', soi: 112_400 },
  { hz: '299', id: 'venus', soi: 616_300 },
  { hz: '399', id: 'earth', soi: 924_600 },
  { hz: '499', id: 'mars', soi: 577_200 },
  { hz: '599', id: 'jupiter', soi: 48_200_000 },
  { hz: '699', id: 'saturn', soi: 54_800_000 },
  { hz: '799', id: 'uranus', soi: 51_800_000 },
  { hz: '899', id: 'neptune', soi: 86_800_000 },
  { hz: '999', id: 'pluto', soi: 3_100_000 },
];

/** Sample steps, coarse to fine (seconds and the Horizons spelling). */
const LEVELS = [
  { s: 86400, h: '1 d' },
  { s: 3600, h: '1 h' },
  { s: 300, h: '5 m' },
  { s: 60, h: '1 m' },
];
const MAX_STEPS = 40_000; // per request; Horizons caps the output
const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const DAY = 86_400_000;

const utcMs = (s) => Date.parse(`${s.replace(' ', 'T')}${s.includes(' ') ? ':00' : 'T00:00:00'}Z`);
const fmt = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
let requests = 0;

async function horizons(cmd, center, startMs, stopMs, step) {
  const q = new URLSearchParams({
    format: 'json',
    COMMAND: `'${cmd}'`,
    OBJ_DATA: 'NO',
    MAKE_EPHEM: 'YES',
    EPHEM_TYPE: 'VECTORS',
    CENTER: `'500@${center}'`,
    REF_PLANE: 'ECLIPTIC',
    REF_SYSTEM: 'ICRF',
    VEC_TABLE: '2',
    OUT_UNITS: 'KM-S',
    CSV_FORMAT: 'YES',
    TIME_TYPE: 'UT',
    START_TIME: `'${fmt(startMs)}'`,
    STOP_TIME: `'${fmt(stopMs)}'`,
    STEP_SIZE: `'${step}'`,
  });
  const url = `${API}?${q}`;
  const file = join(CACHE, `${createHash('sha1').update(url).digest('hex')}.txt`);
  let result;
  if (existsSync(file)) result = readFileSync(file, 'utf8');
  else {
    for (let attempt = 0; ; attempt++) {
      // network hiccups (connection resets) and server errors get a few more tries
      const res = await fetch(url).catch((err) => ({ ok: false, status: String(err.cause?.code ?? err) }));
      requests++;
      if (res.ok) {
        result = (await res.json()).result;
        break;
      }
      if (attempt > 4) throw new Error(`Horizons: ${res.status}`);
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
    const body = result.split('$$SOE')[1];
    if (body) {
      mkdirSync(CACHE, { recursive: true });
      writeFileSync(file, result);
    }
  }
  const body = result.split('$$SOE')[1]?.split('$$EOE')[0];
  if (!body) throw new Error(`Horizons ${cmd}@${center}: ${result.slice(0, 400)}`);
  return body
    .trim()
    .split('\n')
    .map((line) => {
      const c = line.split(',').map((x) => x.trim());
      const t = Math.round((Number(c[0]) - 2440587.5) * 86400) * 1000;
      return { t, p: [+c[2], +c[3], +c[4]], v: [+c[5], +c[6], +c[7]] };
    });
}

async function fetchRange(cmd, center, startMs, stopMs, level) {
  const out = [];
  const chunk = MAX_STEPS * level.s * 1000;
  for (let a = startMs; a < stopMs; a += chunk) {
    const b = Math.min(stopMs, a + chunk);
    for (const s of await horizons(cmd, center, a, b, level.h)) if (!out.length || s.t > out[out.length - 1].t) out.push(s);
  }
  // the stop time is not always on the step grid: make sure the exact end is a sample
  if (out.length && out[out.length - 1].t < stopMs) {
    const [last] = await horizons(cmd, center, stopMs, stopMs + 60_000, '1 m');
    if (last) out.push(last);
  }
  return out;
}

/** Cubic Hermite position between two samples at time t (ms). Same formula as src/sim/trajectory.ts. */
function hermite(a, b, t) {
  const h = (b.t - a.t) / 1000;
  const s = (t - a.t) / (b.t - a.t);
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  return [0, 1, 2].map((k) => h00 * a.p[k] + h10 * h * a.v[k] + h01 * b.p[k] + h11 * h * b.v[k]);
}
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const add = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];

/** Heliocentric tables of the centre bodies over a span, interpolated. */
async function loadCenters(startMs, stopMs) {
  const level = stopMs - startMs > 60 * DAY ? LEVELS[0] : LEVELS[1];
  const tables = new Map();
  for (const c of CENTERS) tables.set(c.id, await fetchRange(c.hz, '10', startMs - DAY, stopMs + DAY, level));
  const at = (id, t) => {
    const tab = tables.get(id);
    let lo = 0, hi = tab.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (tab[mid].t <= t) lo = mid;
      else hi = mid;
    }
    return hermite(tab[lo], tab[hi], t);
  };
  /** Distance from a heliocentric point to the nearest of Sun, planets, Moon and Pluto. */
  const near = (t, p) => Math.min(Math.hypot(p[0], p[1], p[2]), ...CENTERS.map((c) => dist(at(c.id, t), p)));
  /** The body whose sphere of influence holds the point, or the Sun. */
  const centerOf = (t, p) => CENTERS.find((c) => dist(at(c.id, t), p) < c.soi)?.id ?? 'sun';
  return { at, near, centerOf };
}

/**
 * Samples a craft between two instants around one centre, refining wherever the interpolation is too rough.
 * `tol(sample)` is the allowed error in km.
 */
async function sampleAdaptive(cmd, center, startMs, stopMs, tol) {
  const span = stopMs - startMs;
  let level = span > 60 * DAY ? 0 : span > 3 * DAY ? 1 : 2;
  let list = await fetchRange(cmd, center, startMs, stopMs, LEVELS[level]);
  const tolOf = (s) => (s.tol ??= tol(s));
  while (level + 1 < LEVELS.length) {
    const win = [];
    for (let k = 1; k + 1 < list.length; k++) {
      if (dist(hermite(list[k - 1], list[k + 1], list[k].t), list[k].p) <= tolOf(list[k])) continue;
      const a = list[k - 1].t, b = list[k + 1].t;
      const last = win[win.length - 1];
      // neighbouring windows merge, so a busy stretch costs one request, not dozens
      if (last && a - last[1] < 6 * LEVELS[level].s * 1000) last[1] = Math.max(last[1], b);
      else win.push([a, b]);
    }
    if (!win.length) break;
    level++;
    const finer = [];
    for (const [a, b] of win) finer.push(...(await fetchRange(cmd, center, a, b, LEVELS[level])));
    let w = 0;
    const kept = list.filter((s) => {
      while (w < win.length && win[w][1] < s.t) w++;
      return !(w < win.length && s.t > win[w][0] && s.t < win[w][1]);
    });
    list = [...kept, ...finer].sort((a, b) => a.t - b.t).filter((s, k, arr) => k === 0 || s.t !== arr[k - 1].t);
  }
  for (const s of list) tolOf(s);
  return list;
}

/** Keeps the fewest samples that still reproduce all the others within tolerance. */
function decimate(list) {
  const keep = [list[0]];
  let i = 0;
  while (i < list.length - 1) {
    let j = i + 1;
    // grow the span while every skipped sample is still matched (spans capped to keep this quadratic loop short)
    for (let c = i + 2; c < list.length && c - i < 600; c++) {
      let ok = true;
      for (let m = i + 1; m < c && ok; m++) ok = dist(hermite(list[i], list[c], list[m].t), list[m].p) <= list[m].tol;
      if (!ok) break;
      j = c;
    }
    keep.push(list[j]);
    i = j;
  }
  return keep;
}

const round = (x, f) => Math.round(x * f) / f;

async function build(craft) {
  requests = 0;
  const startMs = utcMs(craft.start);
  const stopMs = utcMs(craft.stop);
  const bodies = await loadCenters(startMs, stopMs);

  // 1. the whole flight around the Sun, to find where it enters spheres of influence
  const helio = await sampleAdaptive(craft.horizons, '10', startMs, stopMs, (s) => Math.min(20_000, Math.max(0.2, 1e-4 * bodies.near(s.t, s.p))));
  const runs = [];
  for (const s of helio) {
    const c = bodies.centerOf(s.t, s.p);
    if (runs.length && runs[runs.length - 1].c === c) runs[runs.length - 1].end = s.t;
    else runs.push({ c, start: s.t, end: s.t });
  }
  // each segment runs up to the first sample of the next, so together they cover the flight without gaps
  for (let k = 0; k + 1 < runs.length; k++) runs[k].end = runs[k + 1].start;

  // 2. every segment in its own frame
  const segments = [];
  for (const run of runs) {
    let list;
    if (run.c === 'sun') {
      list = helio.filter((s) => s.t >= run.start && s.t <= run.end);
    } else {
      const center = CENTERS.find((c) => c.id === run.c);
      list = await sampleAdaptive(craft.horizons, center.hz, run.start, run.end, (s) => {
        const p = add(s.p, bodies.at(run.c, s.t));
        return Math.min(20_000, Math.max(0.2, 1e-4 * bodies.near(s.t, p)));
      });
    }
    if (list.length < 2) continue;
    const kept = decimate(list);
    const t0 = kept[0].t;
    const s = [];
    for (const x of kept) s.push(Math.round((x.t - t0) / 1000), ...x.p.map((v) => round(v, 10)), ...x.v.map((v) => round(v, 1e5)));
    const seg = { c: run.c, t0, s };
    if (run.c !== 'sun') {
      // the centre at the segment's ends as the craft's own two tables see it (heliocentric minus relative):
      // Horizons' heliocentric and planet-centred vectors differ slightly (13 000 km at Neptune), and this way
      // the hand-over in the app matches both exactly
      const centreAt = (x) => {
        const h = helio.find((y) => y.t === x.t);
        return (h ? h.p.map((v, a) => v - x.p[a]) : bodies.at(run.c, x.t)).map((v) => round(v, 1));
      };
      seg.h0 = centreAt(kept[0]);
      seg.h1 = centreAt(kept[kept.length - 1]);
    }
    segments.push(seg);
  }
  const json = JSON.stringify({ id: craft.id, source: `JPL Horizons ${craft.horizons}`, segments });
  writeFileSync(join(OUT, `${craft.id}.json`), `${json}\n`);
  const n = segments.reduce((a, s) => a + s.s.length / 7, 0);
  console.log(`${craft.id}: ${segments.map((s) => s.c).join(' → ')}; ${n} samples, ${(json.length / 1024).toFixed(0)} KB, ${requests} requests`);
}

mkdirSync(OUT, { recursive: true });
const wanted = process.argv.slice(2);
for (const c of CRAFT.filter((c) => !wanted.length || wanted.includes(c.id))) await build(c);
