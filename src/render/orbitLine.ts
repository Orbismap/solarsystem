import * as THREE from 'three';
import type { Body } from '../data/bodies';
import { toScene, type V3 } from '../sim/math';
import { orbitPeriod, relativePosition } from '../sim/orbits';
import { displayOffset, type Layout } from './layout';
import { LOGDEPTH } from './shading';

const SAMPLES = 360;

/**
 * The path a body has travelled over its last full orbit, drawn around its parent and fading towards the past, so
 * the direction of motion reads at a glance. Sampled from the orbit model itself (so it also shows precession and
 * the Moon's wobble) and re-sampled whenever the body has moved on by more than a small part of its period.
 */
export class OrbitLine {
  readonly line: THREE.Line<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private raw: V3[] = [];
  private sampledAt = Number.NaN;
  private layoutKey = '';
  private readonly period: number; // days

  constructor(readonly body: Body, private readonly parent: Body) {
    this.period = orbitPeriod(body.orbit);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SAMPLES + 1) * 3), 3));
    const phase = new Float32Array(SAMPLES + 1);
    for (let k = 0; k <= SAMPLES; k++) phase[k] = k / SAMPLES;
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0xffffff) }, uOpacity: { value: 0.5 } },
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
          float a = uOpacity * (0.12 + 0.88 * pow(vPhase, 2.2));
          gl_FragColor = vec4(uColor, a);
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.line = new THREE.Line(geo, mat);
    this.line.frustumCulled = false;
    this.line.renderOrder = 3;
  }

  /** `time` in ms; the line ends at the body's current position. */
  update(time: number, layout: Layout) {
    const periodMs = this.period * 86_400_000;
    if (!(Math.abs(time - this.sampledAt) < periodMs / 400)) {
      this.raw = [];
      for (let k = 0; k <= SAMPLES; k++) {
        const t = time - periodMs + (k / SAMPLES) * periodMs;
        this.raw.push(relativePosition(this.body.orbit, t, this.parent.rotation));
      }
      this.sampledAt = time;
      this.layoutKey = '';
    }
    const key = `${layout.helioQ}|${layout.moonQ}|${layout.planetBoost}|${layout.sunBoost}`;
    if (key === this.layoutKey) return;
    this.layoutKey = key;
    const pos = this.line.geometry.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k <= SAMPLES; k++) {
      const p = toScene(displayOffset(this.raw[k]!, this.parent, layout));
      pos.setXYZ(k, p[0], p[1], p[2]);
    }
    pos.needsUpdate = true;
  }

  style(color: THREE.ColorRepresentation, opacity: number) {
    const u = this.line.material.uniforms;
    (u.uColor!.value as THREE.Color).set(color);
    u.uOpacity!.value = opacity;
  }
}
