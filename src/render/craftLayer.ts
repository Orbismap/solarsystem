import * as THREE from 'three';
import { BODY, childrenOf, type Body } from '../data/bodies';
import type { Scene } from '../data/scenes';
import { SPACECRAFT, type Spacecraft } from '../data/spacecraft';
import { add, len, lerpV, scale, sub, toScene, type V3 } from '../sim/math';
import { heliocentric } from '../sim/system';
import { craftState, knotsBetween, parseTrajectory, type CraftState, type Trajectory, type TrajectoryJson } from '../sim/trajectory';
import { DAY_MS } from '../sim/time';
import { KM, displayOffset, moonDistance, type Layout } from './layout';
import { LOGDEPTH } from './shading';

/**
 * Spacecraft on their real trajectories (sim/trajectory.ts), drawn into whatever layout the scene uses.
 *
 * A craft is a free point, not a body with an orbit, so the layout has to be applied to it by hand. Far from
 * everything it follows the compression around the Sun; inside a planet's sphere of influence it blends over to the
 * planet's own compression (the one its moons use), so a craft circling Jupiter circles the Jupiter you see, among
 * its moons, and a flyby of Europa passes Europa and not some point inside it. Where a scene hides a planet's moons
 * (overviews, where planets are enlarged hundreds of times), a nearby craft hugs the enlarged planet instead.
 *
 * Trails show the path in the frame of the scene's centre body: around the Sun in overviews, around the planet in a
 * planet scene (Juno's loops stay around Jupiter instead of smearing along Jupiter's own orbit).
 */
const SOI: Record<string, number> = {
  mercury: 112_400,
  venus: 616_300,
  earth: 924_600,
  mars: 577_200,
  jupiter: 48_200_000,
  saturn: 54_800_000,
  uranus: 51_800_000,
  neptune: 86_800_000,
  pluto: 3_100_000,
};
const SUN = BODY.get('sun')!;
const MAX_VERTS = 1600;
const MAX_KNOTS = 1100;
const UNIFORM = 360;

/** How far a planet's moons reach (km): the planet's own frame must hold out to beyond them. */
const moonReach = new Map<string, number>();
function reachOf(planet: Body): number {
  let r = moonReach.get(planet.id);
  if (r === undefined) {
    r = 25 * planet.radius;
    for (const m of childrenOf(planet.id)) {
      const o = m.orbit;
      const apo = o.kind === 'moon-meeus' ? 406_700 : o.kind === 'mean' ? o.a * (1 + (o.e ?? 0)) : 0;
      r = Math.max(r, apo * 1.5);
    }
    moonReach.set(planet.id, r);
  }
  return r;
}

/** 1 near the body, 0 beyond `b`, a smooth step in log distance between. */
function weight(d: number, a: number, b: number): number {
  if (d <= a) return 1;
  if (d >= b) return 0;
  const x = Math.log(d / a) / Math.log(b / a);
  return 1 - x * x * (3 - 2 * x);
}

/** Display offset (scene units) of a craft at true offset `rel` from a planet or moon. */
function localOffset(rel: V3, body: Body, l: Layout, hug: boolean): V3 {
  const d = len(rel);
  if (!d) return [0, 0, 0];
  const R = body.radius;
  const x = Math.max(1, d / R);
  // true distances (times the enlargement) near the surface, the moons' compression further out
  const dd = hug ? R * l.planetBoost * (1.12 + 0.4 * (1 - 1 / (1 + (x - 1) / 20))) : Math.min(d * l.planetBoost, moonDistance(d, R, l));
  return scale(rel, (dd / d) * KM);
}

/** One point of a path: the craft and the bodies it is drawn relative to, all true heliocentric km. */
interface Sample {
  t: number;
  P: V3;
  planet?: Body;
  Q?: V3;
  moon?: Body;
  M?: V3;
  /** The scene's centre body at this instant (for drawing paths in its frame). */
  R?: V3;
  /** In orbit around the planet (a segment of more than a year), not just flying by. */
  bound?: boolean;
}

interface Mapped {
  /** Display position, scene units, ecliptic axes. */
  pos: V3;
  /** How much the planet's frame counts (0…1) and the planet's display position. */
  w: number;
  planetPos?: V3;
}

/**
 * How much a body's own frame may shape a point of the path: fully where the body is drawn at that spot, that is
 * now, or anywhere along the path in the scene that is centred on it. A flyby long past happened where the planet
 * was back then, where nothing is drawn any more; bending the path around an enlarged planet there would only
 * draw loops around empty space.
 */
interface LocalWeights {
  planet: number;
  moon: number;
}
const NOW: LocalWeights = { planet: 1, moon: 1 };

function localWeights(s: Sample, time: number, refId: string): LocalWeights {
  const dt = Math.abs(s.t - time) / DAY_MS;
  const near = dt <= 2 ? 1 : dt >= 10 ? 0 : 1 - smooth01((dt - 2) / 8);
  return { planet: s.planet?.id === refId ? 1 : near, moon: near };
}
const smooth01 = (x: number) => x * x * (3 - 2 * x);

function mapSample(s: Sample, l: Layout, moonsShown: (planetId: string) => boolean, lw: LocalWeights = NOW): Mapped {
  let pos = displayOffset(s.P, SUN, l);
  if (!s.planet || !s.Q) return { pos, w: 0 };
  const planet = s.planet;
  const rel = sub(s.P, s.Q);
  // the planet's frame holds out past its moons and hands over to the Sun's by the edge of its sphere of influence
  // (beyond it the craft's table is heliocentric and no longer names the planet)
  const soi = SOI[planet.id] ?? 250 * planet.radius;
  const w = weight(len(rel), Math.min(reachOf(planet), soi / 1.5), soi) * lw.planet;
  const Qd = displayOffset(s.Q, SUN, l);
  if (w <= 0) return { pos, w, planetPos: Qd };
  const shown = moonsShown(planet.id) || l.moonQ > 0.99;
  pos = lerpV(pos, add(Qd, localOffset(rel, planet, l, !shown)), w);
  if (!shown) {
    // an enlarged planet would swallow the approach: keep the craft just outside it
    const off = sub(pos, Qd);
    const r = len(off);
    const min = planet.radius * l.planetBoost * KM * 1.12;
    if (r > 0 && r < min) pos = lerpV(pos, add(Qd, scale(off, min / r)), lw.planet);
  }
  if (shown && s.moon && s.M && lw.moon > 0) {
    const relM = sub(s.P, s.M);
    const wm = weight(len(relM), 4 * s.moon.radius, 25 * s.moon.radius) * lw.moon;
    if (wm > 0) {
      const Md = add(Qd, displayOffset(sub(s.M, s.Q), planet, l));
      pos = lerpV(pos, add(Md, localOffset(relM, s.moon, l, false)), wm);
    }
  }
  return { pos, w, planetPos: Qd };
}

const trailMaterial = (color: string) =>
  new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0.6 } },
    vertexShader: /* glsl */ `
      ${LOGDEPTH.vertPars}
      attribute float aPhase;
      varying float vPhase;
      void main() {
        vPhase = aPhase;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        ${LOGDEPTH.vert}
      }`,
    fragmentShader: /* glsl */ `
      ${LOGDEPTH.fragPars}
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vPhase;
      void main() {
        ${LOGDEPTH.frag}
        if (vPhase < 0.0) discard;
        // the past fades in towards now; the path ahead is a faint hint
        float a = vPhase <= 1.0 ? 0.22 + 0.78 * pow(vPhase, 1.4) : 0.2;
        gl_FragColor = vec4(uColor, a * uOpacity);
      }`,
    transparent: true,
    depthWrite: false,
  });

function dotTexture(color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.22, color);
  grad.addColorStop(0.45, `${color}55`);
  grad.addColorStop(1, `${color}00`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class CraftView {
  traj?: Trajectory;
  loading = false;
  state: CraftState | null = null;
  /** Current display position (scene units, ecliptic) and a camera distance that shows its surroundings. */
  pos: V3 | null = null;
  viewDistance = 1;
  readonly marker: THREE.Sprite;
  readonly trail: THREE.Line<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private samples: Sample[] = [];
  private sampledAt = Number.NaN;
  private sampleKey = '';
  private readonly trailPts: V3[] = [];
  private readonly trailPhase: number[] = [];

  constructor(readonly craft: Spacecraft) {
    this.marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(craft.color), transparent: true, depthWrite: false, sizeAttenuation: false }));
    this.marker.scale.setScalar(0.014);
    this.marker.renderOrder = 6;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_VERTS * 3), 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(MAX_VERTS), 1));
    this.trail = new THREE.Line(geo, trailMaterial(craft.color));
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 4;
  }

  load() {
    if (this.traj || this.loading) return;
    this.loading = true;
    void fetch(`/trajectories/${this.craft.id}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<TrajectoryJson>) : null))
      .then((json) => {
        if (json) this.traj = parseTrajectory(json);
      })
      .catch(() => undefined);
  }

  /** The craft and the bodies around it at `t` (true km), or null outside the table. */
  sample(t: number, refId: string, moonsShown: (planetId: string) => boolean): Sample | null {
    const cs = craftState(this.traj!, t, heliocentric);
    if (!cs) return null;
    const s: Sample = { t, P: cs.pos };
    if (cs.center !== 'sun') {
      s.bound = cs.segment[1] - cs.segment[0] > 365 * DAY_MS;
      const c = BODY.get(cs.center)!;
      const planet = c.kind === 'moon' ? BODY.get(c.parent!)! : c;
      s.planet = planet;
      s.Q = heliocentric(planet.id, t);
      if (moonsShown(planet.id)) {
        let best = Infinity;
        for (const m of childrenOf(planet.id)) {
          const M = heliocentric(m.id, t);
          const r = len(sub(cs.pos, M)) / m.radius;
          if (r < 25 && r < best) {
            best = r;
            s.moon = m;
            s.M = M;
          }
        }
      }
    }
    if (refId !== 'sun') s.R = heliocentric(refId, t);
    return s;
  }

  /** Re-samples the path when time has moved on, then maps it into the layout. */
  update(time: number, l: Layout, scene: Scene, refId: string, moonsShown: (planetId: string) => boolean, showTrail: boolean) {
    const tr = this.traj!;
    const overview = scene.focus === 'sun';
    const back = overview ? Math.min(time - tr.start, 60 * 365.25 * DAY_MS) : 2 * scene.span * DAY_MS;
    const fwd = overview ? Math.min(back / 4, 3 * 365.25 * DAY_MS) : back / 4;
    const a = Math.max(tr.start, time - back);
    const b = Math.min(tr.end, time + fwd);
    const key = `${refId}|${scene.moonsOf.join(',')}`;
    const span = Math.max(b - a, 60_000);
    if (key !== this.sampleKey || !(Math.abs(time - this.sampledAt) < span / 400)) {
      this.sampleKey = key;
      this.sampledAt = time;
      let times = knotsBetween(tr, a, b);
      if (times.length > MAX_KNOTS) times = times.filter((_, k) => k % Math.ceil(times.length / MAX_KNOTS) === 0);
      for (let k = 0; k <= UNIFORM; k++) times.push(a + (k / UNIFORM) * (b - a));
      times = times.filter((t) => t >= tr.start && t <= tr.end).sort((x, y) => x - y);
      this.samples = [];
      for (const t of times) {
        if (this.samples.length && t - this.samples[this.samples.length - 1]!.t < 1) continue;
        const s = this.sample(t, refId, moonsShown);
        if (s) this.samples.push(s);
      }
    }

    // the craft itself, now
    const now = this.sample(time, refId, moonsShown);
    if (!now) {
      this.pos = null;
      return;
    }
    const m = mapSample(now, l, moonsShown);
    this.pos = m.pos;
    this.viewDistance =
      m.planetPos && m.w > 0.5 ? Math.max(len(sub(m.pos, m.planetPos)) * 1.4, now.planet!.radius * l.planetBoost * KM * 3) : Math.max(len(m.pos) * 0.12, 50);

    this.trailPts.length = 0;
    this.trailPhase.length = 0;
    if (!showTrail || this.samples.length < 2) return;
    // paths in the frame of the scene's centre: shift each point by how far the centre has moved since
    const refNow = refId === 'sun' ? null : displayOffset(heliocentric(refId, time), SUN, l);
    const past = Math.max(1, time - a);
    const put = (s: Sample, p: V3) => {
      if (this.trailPts.length >= MAX_VERTS) return;
      this.trailPts.push(refNow && s.R ? add(p, sub(refNow, displayOffset(s.R, SUN, l))) : p);
      // years of loops around a planet whose moons the scene hides would coil along the planet's whole orbit:
      // of an orbital phase only the last two days are drawn (the planet scene shows the loops properly)
      const hidden = s.bound && s.planet && !moonsShown(s.planet.id) && l.moonQ < 0.99 && Math.abs(s.t - time) > 2 * DAY_MS;
      this.trailPhase.push(hidden ? -1 : s.t <= time ? (s.t - a) / past : 1.5);
    };
    // the line runs exactly through the marker: the samples before now, now, the samples after
    let placedNow = false;
    for (const s of this.samples) {
      if (!placedNow && s.t >= time) {
        put(now, m.pos);
        placedNow = true;
        if (s.t === time) continue;
      }
      put(s, mapSample(s, l, moonsShown, localWeights(s, time, refId)).pos);
    }
    if (!placedNow) put(now, m.pos);
  }

  /** Writes marker and trail relative to the floating origin. */
  draw(origin: V3) {
    if (!this.pos) return;
    const c = toScene(sub(this.pos, origin));
    this.marker.position.set(c[0], c[1], c[2]);
    this.marker.visible = true;
    const n = this.trailPts.length;
    this.trail.visible = n > 1;
    if (!this.trail.visible) return;
    const geo = this.trail.geometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const ph = geo.attributes.aPhase as THREE.BufferAttribute;
    for (let k = 0; k < n; k++) {
      const q = toScene(sub(this.trailPts[k]!, origin));
      pos.setXYZ(k, q[0], q[1], q[2]);
      ph.setX(k, this.trailPhase[k]!);
    }
    pos.needsUpdate = true;
    ph.needsUpdate = true;
    geo.setDrawRange(0, n);
  }
}

export interface CraftFrame {
  time: number;
  /** The craft in focus draws its path brighter. */
  focusId: string;
  layout: Layout;
  scene: Scene;
  showTrails: boolean;
}

/** All spacecraft: loads tables on demand, places markers and trails, and tells the engine where each one is. */
export class CraftLayer {
  readonly group = new THREE.Group();
  private readonly views = new Map<string, CraftView>();
  enabled = true;

  constructor() {
    for (const c of SPACECRAFT) {
      const v = new CraftView(c);
      this.views.set(c.id, v);
      this.group.add(v.marker, v.trail);
    }
  }

  /** Which craft a scene shows: a mission its own; overviews every one; a planet scene those near the planet. */
  private wanted(v: CraftView, scene: Scene): boolean {
    if (!v.state) return false;
    if (scene.craft) return scene.craft.includes(v.craft.id);
    if (scene.focus === 'sun') return true;
    const c = BODY.get(v.state.center);
    return v.state.center === scene.focus || c?.parent === scene.focus;
  }

  update(f: CraftFrame) {
    const moonsShown = (id: string) => f.scene.moonsOf.includes(id);
    const refId = BODY.get(f.scene.focus)?.kind === 'moon' ? BODY.get(f.scene.focus)!.parent! : f.scene.focus;
    for (const v of this.views.values()) {
      v.marker.visible = v.trail.visible = false;
      v.pos = null;
      if (!this.enabled) continue;
      // load a table a little before it is needed: the dates are in the catalogue
      const launch = Date.parse(v.craft.launch);
      if (!v.traj) {
        if (f.time > launch - 30 * DAY_MS) v.load();
        continue;
      }
      if (f.time < v.traj.start || f.time > v.traj.end) {
        v.state = null;
        continue;
      }
      v.state = craftState(v.traj, f.time, heliocentric);
      if (!this.wanted(v, f.scene)) continue;
      v.update(f.time, f.layout, f.scene, refId, moonsShown, f.showTrails);
      v.trail.material.uniforms.uOpacity!.value = v.craft.id === f.focusId || f.scene.craft ? 1 : 0.6;
    }
  }

  /** Second pass, once the engine knows the floating origin (which may be a craft). */
  draw(origin: V3) {
    for (const v of this.views.values()) v.draw(origin);
  }

  /** Craft shown right now, with display positions (scene units, ecliptic). */
  *shown(): Generator<{ id: string; pos: V3; viewDistance: number }> {
    for (const [id, v] of this.views) if (v.pos) yield { id, pos: v.pos, viewDistance: v.viewDistance };
  }

  state(id: string): CraftState | null {
    return this.views.get(id)?.state ?? null;
  }

  dispose() {
    for (const v of this.views.values()) {
      v.trail.geometry.dispose();
      v.trail.material.dispose();
      v.marker.material.map?.dispose();
      v.marker.material.dispose();
    }
  }
}
