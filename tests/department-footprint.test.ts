import { Box3, Group, type InstancedMesh } from 'three';
import { expect, it } from 'vitest';
import { DEPARTMENTS } from '../src/game/data/departmentEconomy';
import { layoutSolids, shelfPosition, standSpot } from '../src/game/data/layout';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { canStand, clearWalk } from '../src/game/systems/Navigation';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import { DepartmentStageDisplay } from '../src/game/rendering/world/DepartmentStageDisplay';
import {
  referenceProduceSpots,
  referenceStand,
} from '../src/game/rendering/world/DepartmentReferenceArt';
import { StockPile } from '../src/game/rendering/world/StockPile';
import type { GameState } from '../src/game/types';

function openMarket(): GameState {
  const state = createInitialState('ap2');
  state.layoutVersion = 7;
  for (const id of Object.keys(state.upgrades) as (keyof GameState['upgrades'])[])
    if (id !== 'brand') state.upgrades[id] = 1;
  state.upgrades.expansion = 4;
  applyUpgradeEffects(state);
  return state;
}

it('keeps AP2 furniture inside the existing solid of every stand throughout the upgrades', () => {
  const state = openMarket();
  const solids = layoutSolids(state);
  for (const family of DEPARTMENTS)
    for (const product of family.products) {
      const centre = shelfPosition(state, product);
      const solid = solids.find(
        ({ left, top, right, bottom }) =>
          (left + right) / 2 === centre.x && (top + bottom) / 2 === centre.y,
      )!;
      expect(solid, product).toBeDefined();
      const root = new Group();
      const display = new DepartmentStageDisplay(root, family.id, product);
      const stock = new StockPile(root, product, 'showcase', 0, 0, 0, referenceStand(product));
      for (const lowPower of [false, true])
        for (let stage = 1; stage <= 14; stage++) {
          display.update(stage, { sellers: 6, activeServices: 4 }, 0, {
            lowPower,
            reducedMotion: true,
          });
          stock.update(40, 0, lowPower, true, { stage, capacity: 40 });
          const box = new Box3().setFromObject(display.furniture);
          box.union(new Box3().setFromObject(stock.root));
          expect(centre.x + box.min.x * 100, product + ' left').toBeGreaterThanOrEqual(solid.left);
          expect(centre.x + box.max.x * 100, product + ' right').toBeLessThanOrEqual(solid.right);
          expect(centre.y + box.min.z * 100, product + ' back').toBeGreaterThanOrEqual(solid.top);
          expect(centre.y + box.max.z * 100, product + ' front').toBeLessThanOrEqual(solid.bottom);
        }
      stock.dispose();
      display.dispose();
    }
});

it('fits the reference stands and loaded baskets and keeps both approaches available', () => {
  const state = openMarket();
  const solids = layoutSolids(state);
  for (const product of ['bread', 'tomato'] as const) {
    const centre = shelfPosition(state, product);
    const solid = solids.find(
      ({ left, top, right, bottom }) =>
        (left + right) / 2 === centre.x && (top + bottom) / 2 === centre.y,
    )!;
    const root = new Group();
    const reference = referenceStand(product)!;
    const stock = new StockPile(root, product, 'showcase', 0, 0, 0, reference);
    const display = new DepartmentStageDisplay(root, reference, product);
    const heights: number[] = [];
    display.update(1, { sellers: 1, activeServices: 0 }, 0, {
      lowPower: false,
      reducedMotion: true,
    });
    const starter = display.furniture.geometry.getAttribute('position').count;
    display.update(2, { sellers: 1, activeServices: 0 }, 0, {
      lowPower: false,
      reducedMotion: true,
    });
    expect(display.furniture.geometry.getAttribute('position').count).toBeGreaterThan(starter);
    for (const stage of [1, 7, 14]) {
      display.update(stage, { sellers: 6, activeServices: 4 }, 0, {
        lowPower: false,
        reducedMotion: true,
      });
      const furniture = new Box3().setFromObject(display.furniture);
      expect(display.furniture.geometry.getAttribute('position').count).toBeLessThan(30_000);
      heights.push(furniture.max.y);
      expect(referenceProduceSpots(reference, stage)).toHaveLength(8);
      for (const lowPower of [false, true]) {
        stock.update(40, 0, lowPower, true, { stage, capacity: 40 });
        expect((stock.root.children[0] as InstancedMesh).count).toBe(lowPower ? 5 : 8);
        const box = new Box3().setFromObject(stock.root);
        expect(centre.x + box.min.x * 100).toBeGreaterThanOrEqual(solid.left);
        expect(centre.x + box.max.x * 100).toBeLessThanOrEqual(solid.right);
        expect(centre.y + box.min.z * 100).toBeGreaterThanOrEqual(solid.top);
        expect(centre.y + box.max.z * 100).toBeLessThanOrEqual(solid.bottom);
      }
    }
    expect(heights[1] - heights[0]).toBeGreaterThan(0.3);
    expect(heights[2] - heights[1]).toBeGreaterThan(0.28);
    // Customers and helpers share the public navigation solids. The player has manager access.
    for (const access of ['public', 'manager'] as const) {
      expect(canStand(state, standSpot(state, product), access)).toBe(true);
      expect(
        clearWalk(state, standSpot(state, product), { x: centre.x, y: solid.top - 10 }, access),
      ).toBe(false);
      expect(
        clearWalk(
          state,
          { x: solid.left - 10, y: centre.y },
          { x: solid.right + 10, y: centre.y },
          access,
        ),
      ).toBe(false);
    }
    stock.dispose();
    display.dispose();
  }
});
