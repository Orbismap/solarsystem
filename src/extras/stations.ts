import * as THREE from 'three';
import { eqToEcl, toScene, type V3 } from '../sim/math';
import type { Extra, ExtraContext, ExtraFrame } from './types';

/**
 * Crewed space stations (ISS, Tiangong) around the Earth: CelesTrak element sets from the Orbis live bucket,
 * propagated with SGP4 at the scene's time. Each station shows its position and the next orbit ahead.
 */
const TLE_URL = 'https://orbis-live.maltee.dev/space/tle/stations.txt';
const WANTED: { match: RegExp; name: string; color: string }[] = [
  { match: /^ISS \(ZARYA\)/, name: 'ISS', color: '#ffd166' },
  { match: /^CSS \(TIANHE\)/, name: 'Tiangong', color: '#ff9f6b' },
];
const PATH = 180;

type SatLib = typeof import('satellite.js');

interface Station {
  name: string;
  color: string;
  rec: ReturnType<SatLib['twoline2satrec']>;
  periodMin: number;
  now: V3 | null;
  marker: THREE.Sprite;
  path: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  pathAt: number;
}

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

export function stations(): Extra {
  let lib: SatLib | undefined;
  const list: Station[] = [];
  let anchor: THREE.Group | undefined;
  let disposed = false;

  const eci = (s: Station, ms: number): V3 | null => {
    const pv = lib!.propagate(s.rec, new Date(ms));
    const p = pv?.position;
    if (!p || typeof p === 'boolean') return null;
    // TEME ≈ equator of date; the 0.3° of precession since J2000 is far below what the view shows
    return toScene(eqToEcl([p.x, p.y, p.z]));
  };

  return {
    id: 'stations',
    name: 'Raumstationen',
    async mount(ctx: ExtraContext) {
      anchor = ctx.anchor('earth');
      const [satLib, text] = await Promise.all([import('satellite.js'), fetch(TLE_URL).then((r) => (r.ok ? r.text() : ''))]);
      if (disposed) return;
      lib = satLib;
      const lines = text.split(/\r?\n/);
      for (let k = 0; k + 2 < lines.length; k++) {
        const want = WANTED.find((w) => w.match.test(lines[k]!.trim()));
        if (!want || !lines[k + 1]!.startsWith('1 ') || !lines[k + 2]!.startsWith('2 ')) continue;
        if (list.some((s) => s.name === want.name)) continue;
        const rec = lib.twoline2satrec(lines[k + 1]!, lines[k + 2]!);
        const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(want.color), depthWrite: false, transparent: true, sizeAttenuation: false }));
        marker.renderOrder = 5;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PATH * 3), 3));
        const path = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: want.color, transparent: true, opacity: 0.55, depthWrite: false }));
        path.frustumCulled = false;
        const st: Station = { name: want.name, color: want.color, rec, periodMin: (2 * Math.PI) / rec.no, now: null, marker, path, pathAt: Number.NaN };
        anchor.add(marker, path);
        list.push(st);
        ctx.label({ id: `sat-${want.name}`, text: want.name, anchor: 'earth', color: want.color, pos: () => st.now });
      }
    },
    update(f: ExtraFrame) {
      if (!lib || !anchor) return;
      for (const s of list) {
        s.now = eci(s, f.time);
        s.marker.visible = !!s.now;
        if (s.now) s.marker.position.set(s.now[0], s.now[1], s.now[2]);
        // screen-sized dot: undo the anchor's km scale
        s.marker.scale.setScalar(0.022 / anchor.scale.x);
        // the path ahead: one orbit, re-sampled every simulated minute
        if (!(Math.abs(f.time - s.pathAt) < 60_000)) {
          const pos = s.path.geometry.attributes.position as THREE.BufferAttribute;
          for (let k = 0; k < PATH; k++) {
            const p = eci(s, f.time + (k / (PATH - 1)) * s.periodMin * 60_000);
            if (p) pos.setXYZ(k, p[0], p[1], p[2]);
          }
          pos.needsUpdate = true;
          s.pathAt = f.time;
        }
      }
    },
    dispose() {
      disposed = true;
      for (const s of list) {
        s.marker.removeFromParent();
        s.path.removeFromParent();
        s.path.geometry.dispose();
        s.marker.material.map?.dispose();
        s.marker.material.dispose();
      }
      list.length = 0;
    },
  };
}
