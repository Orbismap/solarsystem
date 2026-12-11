import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BODIES, BODY, childrenOf, type Body } from '../data/bodies';
import type { Scene } from '../data/scenes';
import { CRAFT, SPACECRAFT } from '../data/spacecraft';
import { EXTRAS } from '../extras';
import type { Extra, ExtraLabel } from '../extras/types';
import { AU, DEG, OBLIQUITY, cross, len, lerpV, norm, rotate, scale, sub, toScene, type V3 } from '../sim/math';
import type { OrbitModel } from '../sim/orbits';
import { computeSystem, type BodyState } from '../sim/system';
import { BodyView } from './bodyView';
import { CraftLayer } from './craftLayer';
import { KM, TRUE_LAYOUT, helioDistance, lerpLayout, moonDistance, place, type Layout, type Placed } from './layout';
import { OrbitLine } from './orbitLine';
import { canUseHiTier, configureTextures, loadTexture } from './textures';

const MIN_TIME = Date.UTC(1900, 0, 1);
const MAX_TIME = Date.UTC(2100, 0, 1);
const FOV = 45;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Fly {
  from: string;
  to: string;
  t0: number;
  dur: number;
  fromDist: number;
  toDist: number;
  fromDir: V3;
  toDir: V3;
  /** Extra log-distance at mid-flight, so long hops pull back first. */
  bump: number;
}

interface LabelEntry {
  el: HTMLButtonElement;
  priority: number;
}

export interface EngineEvents {
  /** Focus moved to another body (click, scene change). */
  focus?: (id: string) => void;
  /** A body was picked by click/tap. */
  pick?: (id: string) => void;
}

/** Largest reach of an orbit (km), for framing. */
function apoapsis(o: OrbitModel): number {
  switch (o.kind) {
    case 'kepler-jpl':
      return o.el[0] * (1 + o.el[1]) * AU;
    case 'moon-meeus':
      return 406_700;
    case 'mean':
      return o.a * (1 + (o.e ?? 0));
    default:
      return 0;
  }
}

/**
 * The 3D view. Owns renderer, camera and the per-frame loop; knows nothing about the UI. The simulation runs in
 * float64 km; each frame every body is placed by the current layout and drawn relative to a floating origin at the
 * body in focus, so float32 on the GPU stays precise from a planet's surface out to Neptune.
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1e-4, 1e10);
  private readonly scene = new THREE.Scene();
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly views = new Map<string, BodyView>();
  private readonly orbits = new Map<string, OrbitLine>();
  private readonly orbitGroups = new Map<string, THREE.Group>();
  private readonly occluders = new Map<string, string[]>();
  private readonly labels = new Map<string, LabelEntry>();
  private readonly anchors = new Map<string, THREE.Group>();
  private readonly craft = new CraftLayer();
  private extraLabels: ExtraLabel[] = [];
  private extras: Extra[] = [];
  private raf = 0;
  private last = performance.now();
  private states = new Map<string, BodyState>();
  private placed = new Map<string, Placed>();
  private origin: V3 = [0, 0, 0];
  private fly: Fly | null = null;
  private layout: Layout;
  private layoutFrom: Layout;
  private layoutTo: Layout;
  private layoutT0 = 0;
  private hiTier: boolean;
  private resizeObs: ResizeObserver;
  private pointer = { x: 0, y: 0, down: false };

  time = Date.now();
  speed = 1;
  playing = true;
  focusId = 'earth';
  current!: Scene;
  realScale = false;
  showLabels = true;
  showOrbits = true;
  showCraft = true;
  events: EngineEvents = {};

  constructor(
    private readonly host: HTMLElement,
    private readonly labelLayer: HTMLElement,
    scene: Scene,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    host.prepend(this.renderer.domElement);
    configureTextures(this.renderer);
    this.hiTier = canUseHiTier(this.renderer);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.zoomSpeed = 1.1;
    this.controls.rotateSpeed = 0.6;

    this.scene.add(new THREE.AmbientLight(0xb8c4ff, 0.05));
    this.composer = new EffectComposer(
      this.renderer,
      // on high-density screens the pixels are small enough without multisampling, which costs a lot there
      new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.renderer.getPixelRatio() >= 2 ? 0 : 4 }),
    );
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // A single NaN pixel (some GPUs produce them where a line with logarithmic depth crosses behind the camera)
    // would be smeared over the whole frame by the bloom blur: zero them out first.
    this.composer.addPass(
      new ShaderPass({
        uniforms: { tDiffuse: { value: null } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = c; }',
      }),
    );
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 1.15);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.loadSky();
    this.build();
    this.scene.add(this.craft.group);

    this.current = scene;
    this.layout = this.layoutFrom = this.layoutTo = this.realScale ? TRUE_LAYOUT : scene.layout;
    this.focusId = scene.focus;
    this.speed = scene.speed;
    if (scene.time) this.time = Date.parse(scene.time);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();

    this.step(0);
    this.camera.position.copy(this.v(this.sceneDirection(scene))).multiplyScalar(this.frameDistance(scene));
    this.applyVisibility();
    this.mountExtras();

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => (this.pointer = { x: e.clientX, y: e.clientY, down: true }));
    el.addEventListener('pointerup', (e) => {
      if (this.pointer.down && Math.hypot(e.clientX - this.pointer.x, e.clientY - this.pointer.y) < 6) this.pickAt(e.clientX, e.clientY);
      this.pointer.down = false;
    });
    this.controls.addEventListener('start', () => {
      if (this.fly) this.finishFly();
    });

    this.raf = requestAnimationFrame(this.frame);
  }

  private v = (p: V3, out = new THREE.Vector3()) => out.set(p[0], p[1], p[2]);

  private loadSky() {
    const set = (t: THREE.Texture) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      this.scene.background = t;
    };
    void loadTexture('stars_milky_way', '2k').then((t) => {
      set(t);
      if (this.hiTier) void loadTexture('stars_milky_way', '8k').then(set);
    });
    this.scene.backgroundIntensity = 0.32;
    // the star map is in equatorial coordinates: tilt the celestial pole away from the ecliptic pole
    this.scene.backgroundRotation.set(-OBLIQUITY, 0, 0);
  }

  private build() {
    for (const b of BODIES) {
      const view = new BodyView(b);
      this.views.set(b.id, view);
      this.scene.add(view.group);
      if (b.parent) {
        const parent = BODY.get(b.parent)!;
        let g = this.orbitGroups.get(parent.id);
        if (!g) {
          g = new THREE.Group();
          this.orbitGroups.set(parent.id, g);
          this.scene.add(g);
        }
        const line = new OrbitLine(b, parent);
        this.orbits.set(b.id, line);
        g.add(line.line);
      }
      // shadows: the parent planet, then the body's largest moons, then its largest siblings
      const occ: string[] = [];
      if (b.parent && BODY.get(b.parent)!.kind !== 'star') occ.push(b.parent);
      occ.push(...childrenOf(b.id).sort((x, y) => y.radius - x.radius).map((x) => x.id));
      if (b.kind === 'moon') occ.push(...childrenOf(b.parent!).filter((x) => x.id !== b.id).sort((x, y) => y.radius - x.radius).map((x) => x.id));
      this.occluders.set(b.id, occ);

      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'lbl';
      el.dataset.kind = b.kind;
      el.style.setProperty('--c', b.color);
      el.innerHTML = '<i></i><span></span>';
      el.querySelector('span')!.textContent = b.name;
      el.addEventListener('click', () => this.events.pick?.(b.id));
      this.labelLayer.append(el);
      const priority = b.kind === 'star' ? 4 : b.kind === 'planet' ? 3 : b.kind === 'dwarf' ? 2 : 1 + b.radius / 10_000;
      this.labels.set(b.id, { el, priority });
    }
    for (const c of SPACECRAFT) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'lbl';
      el.dataset.kind = 'craft';
      el.style.setProperty('--c', c.color);
      el.innerHTML = '<i></i><span></span>';
      el.querySelector('span')!.textContent = c.name;
      el.addEventListener('click', () => this.events.pick?.(c.id));
      el.hidden = true;
      this.labelLayer.append(el);
      this.labels.set(c.id, { el, priority: 0.8 });
    }
  }

  // ---------- public API ----------

  setScene(scene: Scene) {
    const prev = this.current;
    this.current = scene;
    this.speed = scene.speed;
    if (scene.time) {
      // a mission starts at its own moment: aim the camera by the sky of that moment
      this.time = Date.parse(scene.time);
      this.states = computeSystem(this.time);
      this.placed = place(this.states, this.layout);
    }
    this.animateLayout(this.realScale ? TRUE_LAYOUT : scene.layout);
    this.applyVisibility();
    this.unmountExtras();
    this.mountExtras();
    const dir = this.sceneDirection(scene);
    // distance is measured in the target layout so the camera lands where the scene expects it
    this.flyTo(scene.focus, this.frameDistance(scene, this.layoutTo), dir, prev.focus === scene.focus ? 1.6 : 2.4);
  }

  /** Flies to a body within the current scene. */
  focus(id: string) {
    if (id === this.focusId && !this.fly) return;
    const p = this.placed.get(id);
    if (!p) return;
    const dir = norm([this.camera.position.x, -this.camera.position.z, this.camera.position.y]);
    const craft = CRAFT.has(id) ? [...this.craft.shown()].find((c) => c.id === id) : undefined;
    this.flyTo(id, craft ? craft.viewDistance : p.radius * 4.2, dir, 2);
  }

  setRealScale(on: boolean) {
    this.realScale = on;
    this.animateLayout(on ? TRUE_LAYOUT : this.current.layout);
  }

  setLabels(on: boolean) {
    this.showLabels = on;
    this.labelLayer.hidden = !on;
  }

  /** Spacecraft markers and paths. */
  setCraft(on: boolean) {
    this.showCraft = on;
    this.craft.enabled = on;
  }

  /** Height exaggeration of the bodies with real topography (1 = true scale). */
  setReliefScale(k: number) {
    for (const v of this.views.values()) v.setReliefScale(k);
  }

  setOrbits(on: boolean) {
    this.showOrbits = on;
    this.applyVisibility();
  }

  /** Multiplies the camera distance (zoom buttons). */
  zoom(factor: number) {
    const d = THREE.MathUtils.clamp(this.camera.position.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.setLength(d);
  }

  /** Live state for the UI. */
  state(id: string) {
    return this.states.get(id);
  }

  /** Live state of a spacecraft (null outside its table or before it has loaded). */
  craftState(id: string) {
    return this.craft.state(id);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.unmountExtras();
    this.craft.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelLayer.replaceChildren();
  }

  // ---------- scene logic ----------

  private visible(b: Body) {
    if (b.kind !== 'moon') return true;
    return this.current.moonsOf.includes(b.parent!) || this.focusId === b.id;
  }

  private applyVisibility() {
    for (const [id, view] of this.views) {
      const b = view.body;
      const vis = this.visible(b);
      view.setVisible(vis);
      const orbit = this.orbits.get(id);
      if (orbit) {
        // overviews: the paths around the Sun; planet scenes: only the moons' paths
        const show = this.showOrbits && vis && (b.kind === 'moon' || (b.parent === 'sun' && this.current.focus === 'sun' && this.current.frame.length > 0));
        orbit.line.visible = show;
        const strong = b.kind === 'moon' || this.current.focus === 'sun';
        orbit.style(b.kind === 'moon' ? '#dfe6f0' : b.color, strong ? 0.55 : 0.28);
      }
    }
  }

  private animateLayout(to: Layout) {
    this.layoutFrom = this.layout;
    this.layoutTo = to;
    this.layoutT0 = performance.now();
  }

  /** Camera direction for a scene: lit from the side, raised above the orbit plane (ecliptic, or the planet's equator). */
  private sceneDirection(scene: Scene): V3 {
    const s = this.states.get(scene.focus)!;
    const earth = this.states.get('earth')!;
    let up: V3 = [0, 0, 1];
    if (scene.focus !== 'sun' && childrenOf(scene.focus).length && scene.moonsOf.includes(scene.focus)) up = s.pole;
    const towardSun = scene.focus === 'sun' ? norm(earth.pos) : norm(scale(s.pos, -1));
    // horizontal: project onto the plane, then turn so the terminator runs through the disc
    let h = sub(towardSun, scale(up, towardSun[0] * up[0] + towardSun[1] * up[1] + towardSun[2] * up[2]));
    if (len(h) < 1e-6) h = norm(cross(up, [1, 0, 0]));
    h = rotate(norm(h), up, (scene.focus === 'sun' ? -40 : -100) * DEG);
    const e = scene.elevation * DEG;
    return norm([h[0] * Math.cos(e) + up[0] * Math.sin(e), h[1] * Math.cos(e) + up[1] * Math.sin(e), h[2] * Math.cos(e) + up[2] * Math.sin(e)]);
  }

  /** Camera distance that frames the scene's bodies (in the given layout). */
  private frameDistance(scene: Scene, layout = this.layout): number {
    const focus = BODY.get(scene.focus)!;
    const boost = focus.kind === 'star' ? layout.sunBoost : layout.planetBoost;
    const fr = focus.radius * boost * KM;
    let extent = 0;
    for (const id of scene.frame) {
      const b = BODY.get(id)!;
      const reach = apoapsis(b.orbit);
      const parent = BODY.get(b.parent!)!;
      const d = parent.kind === 'star' ? helioDistance(reach, layout) : moonDistance(reach, parent.radius, layout);
      extent = Math.max(extent, d * KM + b.radius * layout.planetBoost * KM);
    }
    const aspect = this.camera.aspect || 1;
    const halfV = (FOV / 2) * DEG;
    const halfH = Math.atan(Math.tan(halfV) * aspect);
    const half = Math.min(halfV, halfH);
    if (!extent) return fr / Math.sin(half * (focus.kind === 'star' ? 0.55 : 0.42));
    return Math.max(extent / Math.sin(half * 0.92), fr * 2.5);
  }

  private flyTo(id: string, toDist: number, toDir: V3, dur: number) {
    const from = this.fly ? this.fly.to : this.focusId;
    const fromDist = this.camera.position.length();
    const fromDir = norm([this.camera.position.x, -this.camera.position.z, this.camera.position.y]);
    const a = this.placed.get(from)?.pos ?? this.origin;
    const b = this.placed.get(id)!.pos;
    const sep = len(sub(a, b));
    const bump = Math.max(0, Math.log(sep / Math.max(fromDist, toDist)) * 0.45);
    this.fly = { from, to: id, t0: performance.now(), dur: dur * 1000, fromDist, toDist, fromDir, toDir, bump };
    this.focusId = id;
    this.applyVisibility();
    this.events.focus?.(id);
    if (this.hiTier) this.views.get(id)?.upgrade();
  }

  private finishFly() {
    this.fly = null;
  }

  private mountExtras() {
    const ids = this.current.extras ?? [];
    for (const id of ids) {
      const factory = EXTRAS[id];
      if (!factory) continue;
      const extra = factory();
      this.extras.push(extra);
      void extra.mount({
        anchor: (bodyId) => {
          let g = this.anchors.get(bodyId);
          if (!g) {
            g = new THREE.Group();
            this.anchors.set(bodyId, g);
            this.scene.add(g);
          }
          return g;
        },
        label: (spec) => {
          this.extraLabels.push(spec);
          const el = document.createElement('button');
          el.type = 'button';
          el.className = 'lbl';
          el.dataset.kind = 'extra';
          el.style.setProperty('--c', spec.color ?? '#fff');
          el.innerHTML = '<i></i><span></span>';
          el.querySelector('span')!.textContent = spec.text;
          if (spec.onClick) el.addEventListener('click', spec.onClick);
          this.labelLayer.append(el);
          this.labels.set(spec.id, { el, priority: 0.5 });
        },
      });
    }
  }

  private unmountExtras() {
    for (const e of this.extras) e.dispose();
    this.extras = [];
    for (const l of this.extraLabels) {
      this.labels.get(l.id)?.el.remove();
      this.labels.delete(l.id);
    }
    this.extraLabels = [];
  }

  private pickAt(cx: number, cy: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const meshes = [...this.views.values()].filter((v) => v.group.visible).map((v) => v.surface);
    const hit = ray.intersectObjects(meshes, false)[0];
    const id = hit?.object.userData.bodyId as string | undefined;
    if (id) this.events.pick?.(id);
  }

  private resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- per frame ----------

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
    this.composer.render();
  };

  private step(dt: number) {
    if (this.playing) this.time = THREE.MathUtils.clamp(this.time + dt * this.speed * 1000, MIN_TIME, MAX_TIME);

    const lt = Math.min(1, (performance.now() - this.layoutT0) / 2200);
    this.layout = lt >= 1 ? this.layoutTo : lerpLayout(this.layoutFrom, this.layoutTo, ease(lt));

    this.states = computeSystem(this.time);
    this.placed = place(this.states, this.layout);
    this.craft.update({ time: this.time, focusId: this.focusId, layout: this.layout, scene: this.current, showTrails: this.showOrbits });
    for (const c of this.craft.shown()) this.placed.set(c.id, { pos: c.pos, radius: 1e-4, localScale: KM });
    // a spacecraft in focus may have left the scene (its table ended, or it flew out of the planet's reach)
    if (!this.placed.has(this.focusId) || (this.fly && !(this.placed.has(this.fly.from) && this.placed.has(this.fly.to)))) {
      this.fly = null;
      this.focusId = this.current.focus;
      this.events.focus?.(this.focusId);
    }

    // floating origin and camera
    if (this.fly) {
      const f = this.fly;
      const t = Math.min(1, (performance.now() - f.t0) / f.dur);
      const e = ease(t);
      this.origin = lerpV(this.placed.get(f.from)!.pos, this.placed.get(f.to)!.pos, e);
      const logD = Math.log(f.fromDist) + (Math.log(f.toDist) - Math.log(f.fromDist)) * e + f.bump * Math.sin(Math.PI * e);
      const dir = norm(lerpV(f.fromDir, f.toDir, e));
      this.camera.position.copy(this.v(toScene(dir))).multiplyScalar(Math.exp(logD));
      this.camera.lookAt(0, 0, 0);
      if (t >= 1) this.finishFly();
    } else {
      this.origin = this.placed.get(this.focusId)!.pos;
    }
    const focus = this.placed.get(this.focusId)!;
    this.controls.minDistance = focus.radius * 1.06;
    this.controls.maxDistance = 2e7;
    if (!this.fly) this.controls.update();

    const viewH = this.renderer.domElement.clientHeight || 1;
    const pxK = viewH / (2 * Math.tan((FOV / 2) * DEG));
    const camPos = this.camera.position;
    const sunPlaced = this.placed.get('sun')!;
    const sunScene = this.v(toScene(sub(sunPlaced.pos, this.origin)));
    const occ: THREE.Vector4[] = [];

    for (const [id, view] of this.views) {
      if (!view.group.visible) continue;
      const placed = this.placed.get(id)!;
      occ.length = 0;
      for (const oid of this.occluders.get(id)!) {
        const ov = this.views.get(oid)!;
        if (!ov.group.visible) continue;
        const op = this.placed.get(oid)!;
        const s = toScene(sub(op.pos, this.origin));
        occ.push(new THREE.Vector4(s[0], s[1], s[2], op.radius));
      }
      const rel = toScene(sub(placed.pos, this.origin));
      const dist = Math.hypot(rel[0] - camPos.x, rel[1] - camPos.y, rel[2] - camPos.z);
      view.update(this.states.get(id)!, placed, this.origin, sunScene, sunPlaced.radius, occ, dist, this.time, pxK / Math.max(dist, 1e-9));
    }

    for (const [parentId, g] of this.orbitGroups) {
      const p = toScene(sub(this.placed.get(parentId)!.pos, this.origin));
      g.position.set(p[0], p[1], p[2]);
    }
    for (const [, line] of this.orbits) if (line.line.visible) line.update(this.time, this.layout);

    this.craft.draw(this.origin);

    for (const [bodyId, g] of this.anchors) {
      const p = this.placed.get(bodyId)!;
      const s = toScene(sub(p.pos, this.origin));
      g.position.set(s[0], s[1], s[2]);
      g.scale.setScalar(p.localScale);
    }
    for (const e of this.extras) {
      e.update({
        time: this.time,
        pxPerKm: (bodyId) => {
          const p = this.placed.get(bodyId)!;
          const s = toScene(sub(p.pos, this.origin));
          return (pxK / Math.max(1e-9, camPos.distanceTo(this.v(s)))) * p.localScale;
        },
      });
    }

    if (this.showLabels) this.placeLabels(pxK);
  }

  private placeLabels(pxK: number) {
    const w = this.renderer.domElement.clientWidth;
    const h = this.renderer.domElement.clientHeight;
    const cam = this.camera;
    cam.updateMatrixWorld();
    const tmp = new THREE.Vector3();
    type Cand = { id: string; x: number; y: number; r: number; pr: number; dist: number };
    const cands: Cand[] = [];
    const spheres: { pos: THREE.Vector3; r: number; dist: number }[] = [];
    for (const view of this.views.values()) {
      if (!view.group.visible) continue;
      spheres.push({ pos: view.group.position, r: view.radius, dist: view.group.position.distanceTo(cam.position) });
    }

    const consider = (id: string, world: THREE.Vector3, radius: number, priority: number) => {
      const dist = world.distanceTo(cam.position);
      tmp.copy(world).project(cam);
      if (tmp.z > 1 || tmp.z < -1) return;
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      const r = (radius * pxK) / dist;
      if (x < -80 || x > w + 80 || y < -40 || y > h + 40) return;
      // hidden behind a nearer, larger sphere?
      const dir = tmp.copy(world).sub(cam.position).normalize();
      for (const s of spheres) {
        if (s.dist >= dist - radius || s.r <= radius) continue;
        const oc = s.pos.clone().sub(cam.position);
        const tca = oc.dot(dir);
        if (tca <= 0) continue;
        if (oc.lengthSq() - tca * tca < s.r * s.r) return;
      }
      if (r > h * 0.42) return; // the body fills the view: a label would only sit on its surface
      cands.push({ id, x, y, r, pr: priority + (id === this.focusId ? 10 : 0), dist });
    };

    for (const [id, view] of this.views) {
      if (!view.group.visible) continue;
      consider(id, view.group.position, view.radius, this.labels.get(id)!.priority);
    }
    for (const c of this.craft.shown()) {
      const s = toScene(sub(c.pos, this.origin));
      // a mission's own craft is what the scene is about: its label comes before the planets'
      const featured = this.current.craft?.includes(c.id);
      consider(c.id, new THREE.Vector3(s[0], s[1], s[2]), 0, featured ? 3.5 : this.labels.get(c.id)!.priority);
    }
    for (const l of this.extraLabels) {
      const g = this.anchors.get(l.anchor);
      const p = l.pos();
      if (!g || !p) continue;
      const world = new THREE.Vector3(p[0], p[1], p[2]).multiplyScalar(g.scale.x).add(g.position);
      consider(l.id, world, 0, this.labels.get(l.id)!.priority);
    }

    cands.sort((a, b) => b.pr - a.pr);
    const placedBoxes: { x: number; y: number }[] = [];
    const shown = new Set<string>();
    for (const c of cands) {
      const ly = c.y + Math.max(c.r, 3) + 6;
      if (placedBoxes.some((p) => Math.abs(p.x - c.x) < 64 && Math.abs(p.y - ly) < 18)) continue;
      placedBoxes.push({ x: c.x, y: ly });
      const entry = this.labels.get(c.id)!;
      entry.el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0)`;
      entry.el.style.setProperty('--off', `${(Math.max(c.r, 3) + 6).toFixed(1)}px`);
      entry.el.dataset.dot = c.r < 2.5 ? 'on' : 'off';
      entry.el.dataset.focus = c.id === this.focusId ? 'true' : 'false';
      shown.add(c.id);
    }
    for (const [id, entry] of this.labels) entry.el.hidden = !shown.has(id);
  }
}
