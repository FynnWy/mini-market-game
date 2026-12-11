import { describe, expect, it } from 'vitest';
import { AP4_SHELF_HALF } from '../src/game/data/ap4Layout';
import { LAYOUT9_STAGES, layout9StageView } from '../src/game/data/layout9View';
import { ap4CheckoutCounter } from '../src/game/rendering/world/Ap4MarketArt';
import { checkoutCartPoses } from '../src/game/rendering/world/CheckoutCartPose';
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

describe('Layout 9 art envelopes', () => {
  it('keeps the production checkout belt inside every authoritative counter', () => {
    const view = layout9StageView('final');
    const belt = ap4CheckoutCounter(0x318e73);
    belt.geometry.computeBoundingBox();
    const bounds = belt.geometry.boundingBox!;
    for (const { counter, counterRect } of view.checkout.lanes) {
      expect(counter.x + bounds.min.x * 100).toBeGreaterThanOrEqual(counterRect.left);
      expect(counter.x + bounds.max.x * 100).toBeLessThanOrEqual(counterRect.right);
      expect(counter.y + bounds.min.z * 100).toBeGreaterThanOrEqual(counterRect.top - 0.001);
      expect(counter.y + bounds.max.z * 100).toBeLessThanOrEqual(counterRect.bottom + 0.001);
    }
    belt.geometry.dispose();
  });

  it('keeps the integrated oven within its bakery section', () => {
    const view = layout9StageView('final');
    const bakery = view.counters.find(({ department }) => department === 'bakery')!;
    const bread = bakery.sections.find(({ product }) => product === 'bread')!;
    const { left, right, top, bottom } = bakery.oven!.rect;
    for (const stage of [1, 4, 14]) {
      const { geometry } = ap4CounterArt('bread', bread.half, stage, false, {
        left: left - bread.at.x,
        right: right - bread.at.x,
        top: top - bread.at.y,
        bottom: bottom - bread.at.y,
      });
      geometry.computeBoundingBox();
      const bounds = geometry.boundingBox!;
      expect(bread.at.x + bounds.min.x * 100).toBeGreaterThanOrEqual(bread.rect.left);
      expect(bread.at.x + bounds.max.x * 100).toBeLessThanOrEqual(bread.rect.right);
      expect(bread.at.y + bounds.min.z * 100).toBeGreaterThanOrEqual(bread.rect.top);
      expect(bread.at.y + bounds.max.z * 100).toBeLessThanOrEqual(bread.rect.bottom);
      geometry.dispose();
    }
  });

  it.each(LAYOUT9_STAGES.map(({ id }) => id))('%s fits every checkout cart', (id) => {
    const view = layout9StageView(id);
    const carts = checkoutCartPoses(view);
    expect(carts.get(1)).toHaveLength(view.queue.open);
    const blocking = [
      ...Object.values(view.walls).flat(),
      ...view.checkout.lanes.filter(({ open }) => open).map(({ counterRect }) => counterRect),
    ];
    for (const lane of view.checkout.lanes.filter(({ open }) => open)) {
      const line = carts.get(lane.id)!;
      expect(line).toHaveLength(lane.id === 1 ? view.queue.open : lane.next.length + 1);
      expect(Math.abs(line[0].pose!.yaw)).toBeCloseTo(Math.PI / 2);
      for (const [rank, cart] of line.entries()) {
        expect(cart.pose, `Lane ${lane.id}, place ${rank + 1}`).toBeDefined();
        const { bounds } = cart;
        expect(bounds).toBeDefined();
        expect(
          blocking.some(
            (rect) =>
              bounds!.left < rect.right &&
              bounds!.right > rect.left &&
              bounds!.top < rect.bottom &&
              bounds!.bottom > rect.top,
          ),
        ).toBe(false);
        blocking.push(bounds!);
      }
    }
  });
});
