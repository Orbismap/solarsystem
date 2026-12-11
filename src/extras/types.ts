import type * as THREE from 'three';
import type { V3 } from '../sim/math';

/**
 * An extra is anything drawn on top of the bodies: satellites, spacecraft, mission paths, surface markers.
 * A scene lists the extras it mounts (data/scenes.ts); the engine mounts them, calls update() every frame and
 * disposes them when the scene changes.
 *
 * Anchors make placement easy: `ctx.anchor('earth')` is a group that sits on the Earth and is scaled so that one
 * unit is one true kilometre around it, in ecliptic-J2000 axes mapped to the scene (use `toScene`). Whatever the
 * layout does to sizes and distances, things placed in km around a body stay true to that body.
 */
export interface ExtraContext {
  anchor(bodyId: string): THREE.Group;
  /** Labels drawn like body labels; `pos` returns the position in the anchor's local km (scene axes) or null to hide. */
  label(spec: ExtraLabel): void;
}

export interface ExtraLabel {
  id: string;
  text: string;
  anchor: string;
  color?: string;
  pos(): V3 | null;
  onClick?: () => void;
}

export interface ExtraFrame {
  /** Simulation time, ms. */
  time: number;
  /** Pixels per km at the anchor body, for sizing markers. */
  pxPerKm(bodyId: string): number;
}

export interface Extra {
  id: string;
  name: string;
  mount(ctx: ExtraContext): void | Promise<void>;
  update(frame: ExtraFrame): void;
  dispose(): void;
}

export type ExtraFactory = () => Extra;
