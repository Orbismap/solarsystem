/// <reference types="node" />
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BODIES } from './bodies';

const tex = (tier: string, name: string) => new URL(`../../public/textures/${tier}/${name}.webp`, import.meta.url);

describe('body shapes and relief', () => {
  it('every body with relief has its height and normal maps', () => {
    const withRelief = BODIES.filter((b) => b.relief);
    expect(withRelief.length).toBeGreaterThan(0);
    for (const b of withRelief) {
      expect(existsSync(tex('2k', `${b.id}_height`)), `${b.id}_height`).toBe(true);
      expect(existsSync(tex('2k', `${b.id}_normal`)), `${b.id}_normal 2k`).toBe(true);
      expect(existsSync(tex('8k', `${b.id}_normal`)), `${b.id}_normal 8k`).toBe(true);
    }
  });

  it('relief ranges are plausible: below 3 % of the radius, min below max', () => {
    for (const b of BODIES) {
      if (!b.relief) continue;
      expect(b.relief.min, b.id).toBeLessThan(0);
      expect(b.relief.max, b.id).toBeGreaterThan(0);
      // Phobos is the exception: a small, lumpy body whose craters are deep against its size
      const limit = b.id === 'phobos' ? 0.2 : 0.03;
      expect(Math.max(-b.relief.min, b.relief.max) / b.radius, b.id).toBeLessThan(limit);
    }
  });

  it('triaxial shapes stay close to the radius the layout uses', () => {
    for (const b of BODIES) {
      if (!b.shape) continue;
      const [a, bb, c] = b.shape;
      expect(a, b.id).toBeGreaterThanOrEqual(bb);
      expect(bb, b.id).toBeGreaterThanOrEqual(c);
      const mean = Math.cbrt(a * bb * c);
      expect(Math.abs(mean / b.radius - 1), b.id).toBeLessThan(0.05);
    }
  });
});
