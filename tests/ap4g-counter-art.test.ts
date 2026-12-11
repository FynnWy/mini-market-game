import { describe, expect, it } from 'vitest';
import { AP4_SHELF_HALF } from '../src/game/data/ap4Layout';
import { PRODUCTS } from '../src/game/data/products';
import { ap4CounterArt } from '../src/game/rendering/world/Ap4CounterArt';

describe('AP4G department presentation', () => {
  it.each(PRODUCTS.map(({ id }) => id))(
    '%s furniture fits an engine section in every appearance',
    (id) => {
      // Checks the current AP4 envelope and two differently proportioned section inputs.
      for (const half of [AP4_SHELF_HALF, { x: 67.5, y: 75 }, { x: 70, y: 90 }]) {
        for (const [stage, low] of [
          [1, false],
          [4, false],
          [14, false],
          [14, true],
        ] as const) {
          const { geometry, spots } = ap4CounterArt(id, half, stage, low);
          geometry.computeBoundingBox();
          const bounds = geometry.boundingBox!;
          expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThanOrEqual(half.x / 100);
          expect(Math.max(-bounds.min.z, bounds.max.z)).toBeLessThanOrEqual(half.y / 100);
          expect(spots).toHaveLength(12);
          for (const { x, z } of spots) {
            expect(Math.abs(x)).toBeLessThan(half.x / 100);
            expect(Math.abs(z)).toBeLessThan(half.y / 100);
          }
          geometry.dispose();
        }
      }
    },
  );
});
