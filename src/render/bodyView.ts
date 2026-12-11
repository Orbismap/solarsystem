import * as THREE from 'three';
import type { Body } from '../data/bodies';
import { cross, toScene, type V3 } from '../sim/math';
import type { BodyState } from '../sim/system';
import { atmosphereMaterial, glowTexture, ringGeometry, ringMaterial, sunMaterial } from './effects';
import type { Placed } from './layout';
import { MAX_OCCLUDERS, patchMaterial, shadingUniforms, type ShadingUniforms } from './shading';
import { loadTexture, type Tier } from './textures';

const SPHERE = new THREE.SphereGeometry(1, 192, 96);
const SPHERE_LO = new THREE.SphereGeometry(1, 64, 32);
/** Bodies with real topography: enough vertices for Olympus Mons, Hellas or the Moon's basins to show at the limb. */
const SPHERE_RELIEF = new THREE.SphereGeometry(1, 512, 256);

const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const v3 = (v: V3, out = new THREE.Vector3()) => out.set(v[0], v[1], v[2]);

/**
 * Everything drawn for one body: the group sits at the body's display position (relative to the floating origin),
 * `spin` turns with the body, `surface` carries the material. Atmosphere, clouds and rings hang off these.
 */
export class BodyView {
  readonly group = new THREE.Group();
  readonly spin = new THREE.Group();
  readonly surface: THREE.Mesh;
  readonly uniforms: ShadingUniforms = shadingUniforms();
  private clouds?: THREE.Mesh;
  private atmosphere?: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private ring?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private corona?: THREE.Sprite;
  private halo?: THREE.Sprite;
  readonly light?: THREE.PointLight;
  private tier: Tier = '2k';
  private upgrading = false;
  /** Display radius in scene units, set each frame. */
  radius = 1;

  constructor(readonly body: Body) {
    this.group.name = body.id;
    this.group.add(this.spin);
    const look = body.look;

    if (body.kind === 'star') {
      const mat = sunMaterial(new THREE.Texture());
      this.surface = new THREE.Mesh(SPHERE, mat);
      void loadTexture('sun', '2k').then((t) => (mat.uniforms.uTex!.value = t));
      this.light = new THREE.PointLight(0xfff4e8, Math.PI * 1.15, 0, 0);
      this.group.add(this.light);
      this.corona = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture([[0, 'rgba(255,236,200,0.7)'], [0.2, 'rgba(255,200,120,0.4)'], [0.32, 'rgba(255,150,60,0.12)'], [0.6, 'rgba(255,120,40,0.03)'], [1, 'rgba(0,0,0,0)']]),
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
        }),
      );
      this.halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture([[0, 'rgba(255,250,235,1)'], [0.05, 'rgba(255,230,180,0.8)'], [0.2, 'rgba(255,190,110,0.12)'], [1, 'rgba(0,0,0,0)']]),
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
          transparent: true,
        }),
      );
      this.halo.renderOrder = 10;
      this.group.add(this.corona, this.halo);
    } else {
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
      const procedural = look.kind === 'procedural';
      const night = look.kind === 'texture' && !!look.night;
      const spec = look.kind === 'texture' && !!look.specular;
      patchMaterial(mat, this.uniforms, { night, procedural, specularRoughness: spec });
      this.surface = new THREE.Mesh(body.relief ? SPHERE_RELIEF : body.radius > 200 ? SPHERE : SPHERE_LO, mat);
      if (body.relief) void this.loadRelief('2k');
      if (look.kind === 'procedural') {
        this.uniforms.uTint0.value.set(look.tint[0]).convertSRGBToLinear();
        this.uniforms.uTint1.value.set(look.tint[1]).convertSRGBToLinear();
        this.uniforms.uProc.value.set(look.detail ? (look.detailMix ?? 0.5) : 0, look.noise ?? 1.8, look.seed ?? 0, look.twoTone ?? 0);
        if (look.detail) {
          void loadTexture(look.detail, '2k', false).then((t) => {
            mat.map = t;
            mat.needsUpdate = true;
          });
        }
      }
      if (look.kind === 'texture' && look.clouds) {
        const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, depthWrite: false, roughness: 1, metalness: 0 });
        patchMaterial(cm, this.uniforms);
        this.clouds = new THREE.Mesh(SPHERE, cm);
        this.clouds.scale.setScalar(1.006);
        this.spin.add(this.clouds);
      }
      void this.loadTier('2k');
    }
    this.surface.name = body.id;
    this.surface.userData.bodyId = body.id;
    this.spin.add(this.surface);
    this.updateLowest();
    if (body.shape) {
      // body axes: x = prime meridian (a), y = pole (c), z = 90° longitude (b)
      const [a, b, c] = body.shape;
      this.surface.scale.set(a / body.radius, c / body.radius, b / body.radius);
    } else if (body.flattening) this.surface.scale.set(1, 1 - body.flattening, 1);

    if (body.atmosphere) {
      this.atmosphere = new THREE.Mesh(SPHERE_LO, atmosphereMaterial(body.atmosphere));
      this.atmosphere.scale.setScalar(1 + body.atmosphere.height);
      this.atmosphere.renderOrder = 2;
      this.group.add(this.atmosphere);
    }
    if (body.ring) {
      const r = body.ring;
      const geo = ringGeometry(r.inner / body.radius, r.outer / body.radius);
      this.ring = new THREE.Mesh(geo, ringMaterial(new THREE.Texture()));
      this.ring.renderOrder = 1;
      this.spin.add(this.ring);
      void loadTexture(r.texture, '2k').then((t) => {
        t.wrapS = THREE.ClampToEdgeWrapping;
        this.ring!.material.uniforms.uTex!.value = t;
        this.uniforms.uRingTex.value = t;
      });
      this.uniforms.uRingOn.value = 1;
    }
  }

  /** Loads the textures of a tier and swaps them in once all are ready. */
  async loadTier(tier: Tier) {
    const look = this.body.look;
    if (look.kind !== 'texture') return;
    if (tier === '8k' && !look.hi) return;
    const want = (n?: string, color = true) => (n ? loadTexture(n, tier, color) : Promise.resolve(undefined));
    const [map, night, clouds, normal, spec] = await Promise.all([want(look.map), want(look.night), want(look.clouds, false), want(look.normal, false), want(look.specular, false)]);
    if (this.body.kind === 'star') {
      ((this.surface.material as THREE.ShaderMaterial).uniforms.uTex!.value as THREE.Texture | null) = map ?? null;
      return;
    }
    const mat = this.surface.material as THREE.MeshStandardMaterial;
    mat.map = map ?? null;
    if (night) {
      mat.emissiveMap = night;
      mat.emissive.set(0xffd9a8);
      mat.emissiveIntensity = 1.6;
      this.uniforms.uNight.value = 1;
    }
    if (normal) {
      mat.normalMap = normal;
      mat.normalScale.set(0.9, 0.9);
    }
    if (spec) mat.roughnessMap = spec;
    mat.needsUpdate = true;
    if (clouds && this.clouds) {
      const cm = this.clouds.material as THREE.MeshStandardMaterial;
      cm.alphaMap = clouds;
      cm.needsUpdate = true;
    }
    this.tier = tier;
  }

  /** Real topography: the height map lifts the vertices, the normal map shades craters and ridges. */
  private async loadRelief(tier: Tier) {
    const mat = this.surface.material as THREE.MeshStandardMaterial;
    const [height, normal] = await Promise.all([tier === '2k' ? loadTexture(`${this.body.id}_height`, '2k', false) : Promise.resolve(undefined), loadTexture(`${this.body.id}_normal`, tier, false)]);
    if (height) {
      height.minFilter = THREE.LinearFilter;
      height.generateMipmaps = false;
      mat.displacementMap = height;
    }
    mat.normalMap = normal;
    this.applyRelief();
    mat.needsUpdate = true;
    this.reliefTier = tier;
  }

  private reliefTier?: Tier;
  private reliefScale = 1;
  /** Lowest point of the drawn surface as a fraction of `radius`. */
  private lowest = 1;

  private updateLowest() {
    const b = this.body;
    const shape = b.shape ? Math.min(...b.shape) / b.radius : 1 - (b.flattening ?? 0);
    this.lowest = shape + (b.relief ? Math.min(0, b.relief.min / b.radius) * this.reliefScale : 0);
  }

  /** Exaggerates heights (1 = true scale). Slopes grow more gently so the lighting stays believable. */
  setReliefScale(k: number) {
    this.reliefScale = k;
    this.applyRelief();
  }

  private applyRelief() {
    this.updateLowest();
    const relief = this.body.relief;
    if (!relief) return;
    const mat = this.surface.material as THREE.MeshStandardMaterial;
    const k = this.reliefScale;
    mat.displacementScale = ((relief.max - relief.min) / this.body.radius) * k;
    mat.displacementBias = (relief.min / this.body.radius) * k;
    const n = Math.sqrt(k) / relief.slope;
    mat.normalScale.set(n, n);
  }

  /** Swaps in the 8k textures once (focus body on capable devices). */
  upgrade() {
    if (this.body.relief && this.reliefTier === '2k') {
      this.reliefTier = '8k';
      void this.loadRelief('8k');
    }
    if (this.tier === '8k' || this.upgrading) return;
    const look = this.body.look;
    if (look.kind !== 'texture' || !look.hi) return;
    this.upgrading = true;
    if (this.body.kind === 'star') {
      void loadTexture('sun', '8k').then((t) => ((this.surface.material as THREE.ShaderMaterial).uniforms.uTex!.value = t));
      this.tier = '8k';
      return;
    }
    void this.loadTier('8k');
    if (this.body.ring) void loadTexture(this.body.ring.texture, '8k').then((t) => {
      t.wrapS = THREE.ClampToEdgeWrapping;
      this.ring!.material.uniforms.uTex!.value = t;
      this.uniforms.uRingTex.value = t;
    });
  }

  /**
   * Per-frame update. `origin` is the floating origin (display units, ecliptic); `sun` and `occluders` are in scene
   * coordinates relative to it.
   */
  update(state: BodyState, placed: Placed, origin: V3, sunScene: THREE.Vector3, sunRadius: number, occluders: THREE.Vector4[], cameraDist: number, time: number, pxPerUnit: number) {
    const p = toScene([placed.pos[0] - origin[0], placed.pos[1] - origin[1], placed.pos[2] - origin[2]]);
    this.group.position.set(p[0], p[1], p[2]);
    this.radius = placed.radius;
    this.spin.scale.setScalar(placed.radius);

    // body axes: x = prime meridian, y = pole, z = meridian × pole (so −z is longitude 90° E)
    v3(toScene(state.meridian), _x);
    v3(toScene(state.pole), _y);
    v3(toScene(cross(state.meridian, state.pole)), _z);
    _m.makeBasis(_x, _y, _z);
    this.spin.quaternion.setFromRotationMatrix(_m);

    if (this.clouds) this.clouds.rotation.y = (time / 86_400_000) * 0.35;

    const u = this.uniforms;
    u.uSun.value.copy(sunScene);
    u.uSunR.value = sunRadius;
    const n = Math.min(occluders.length, MAX_OCCLUDERS);
    for (let k = 0; k < n; k++) u.uOcc.value[k]!.copy(occluders[k]!);
    u.uOccN.value = n;
    if (this.ring) {
      u.uRingC.value.copy(this.group.position);
      u.uRingN.value.copy(_y);
      u.uRingIn.value = (this.body.ring!.inner * placed.radius) / this.body.radius;
      u.uRingOut.value = (this.body.ring!.outer * placed.radius) / this.body.radius;
      const rm = this.ring.material.uniforms;
      rm.uSun!.value.copy(sunScene);
      rm.uNormal!.value.copy(_y);
      rm.uPlanet!.value.set(p[0], p[1], p[2], placed.radius);
    }
    if (this.atmosphere) {
      const am = this.atmosphere.material.uniforms;
      am.uCenter!.value.copy(this.group.position);
      // the glow starts at the lowest ground, below the mean sphere on flattened or (exaggerated) deep terrain
      am.uR!.value = placed.radius * this.lowest;
      am.uRa!.value = placed.radius * (1 + this.body.atmosphere!.height);
      am.uSun!.value.copy(sunScene);
      this.atmosphere.scale.setScalar(placed.radius * (1 + this.body.atmosphere!.height));
      // from inside the shell only its back faces are visible
      this.atmosphere.material.side = cameraDist < placed.radius * (1 + this.body.atmosphere!.height) ? THREE.BackSide : THREE.FrontSide;
    }
    if (this.body.kind === 'star') {
      (this.surface.material as THREE.ShaderMaterial).uniforms.uTime!.value = (performance.now() / 1000) % 10_000;
      this.corona!.scale.setScalar(placed.radius * 5);
      // a starlike point that keeps the Sun visible from the outer planets; fades out up close
      const apparent = placed.radius * pxPerUnit;
      const haloPx = 90;
      this.halo!.scale.setScalar(Math.max(placed.radius * 3, haloPx / Math.max(pxPerUnit, 1e-12)));
      (this.halo!.material as THREE.SpriteMaterial).opacity = THREE.MathUtils.clamp(1.3 - apparent / 40, 0, 1);
    }
  }

  setVisible(v: boolean) {
    this.group.visible = v;
  }
}

