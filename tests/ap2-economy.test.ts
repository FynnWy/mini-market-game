/**
 * AP2A proposal (docs/AP2A_DEPARTMENT_ECONOMY.md): the department curves and the exact
 * x1/x10/MAX purchase sums. Pure functions; the engine runs are in ap2-economy-sim.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { PRODUCTS, productById } from '../src/game/data/products';
import { createInitialState } from '../src/game/systems/SaveSystem';
import {
  AP2_CURVES,
  AP2_DEPARTMENTS,
  ROLLOUT_1_PRODUCTS,
  ap2Price,
  bulkAvailable,
  departmentOf,
  extraStock,
  itemServiceMs,
  levelCost,
  maxSpeed,
  maxStaff,
  nextMilestone,
  planBulk,
  stageOf,
  upgradeGate,
  type Ap2DepartmentLevels,
  type Ap2Upgrade,
} from './sim/ap2/economy';
import { ap2SalePrice, createAp2State, type Ap2GameState } from './sim/ap2/state';

const KINDS: readonly Ap2Upgrade[] = ['quality', 'staff', 'speed'];
const tomato = AP2_DEPARTMENTS[0];
const top: Ap2DepartmentLevels = { quality: AP2_CURVES.maxQuality, staff: 0, speed: 1 };

describe('AP2A departments', () => {
  it('group every existing product into one department, without new products', () => {
    const grouped = AP2_DEPARTMENTS.flatMap((definition) => definition.products);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual(PRODUCTS.map((product) => product.id).sort());
    expect(
      AP2_DEPARTMENTS.filter((definition) => definition.rollout === 1).map((d) => d.id),
    ).toEqual(['tomato', 'egg', 'corn']);
    expect(ROLLOUT_1_PRODUCTS.map((id) => departmentOf(id)!.id)).toEqual(['tomato', 'egg', 'corn']);
    // The primary product opens the department; only the tomato stand starts without sellers.
    for (const definition of AP2_DEPARTMENTS) {
      expect(productById(definition.products[0])!.kind).toBe('farm');
      expect(definition.startingStaff).toBe(definition.id === 'tomato' ? 0 : 1);
    }
  });
});

describe('AP2A curves', () => {
  it('start at the base price and raise every product by at least $1 on every level', () => {
    for (const product of PRODUCTS) {
      expect(ap2Price(product.id, 1)).toBe(product.sellingPrice);
      for (let quality = 1; quality < AP2_CURVES.maxQuality; quality++) {
        const step = ap2Price(product.id, quality + 1) - ap2Price(product.id, quality);
        expect(step).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('develop the department at each milestone: price ×2, seller places, speed levels, stand space', () => {
    expect(AP2_CURVES.milestones.length).toBe(13);
    expect(stageOf(1)).toBe(1);
    expect(stageOf(9)).toBe(1);
    expect(stageOf(10)).toBe(2);
    expect(stageOf(500)).toBe(14);
    expect(nextMilestone(1)).toBe(10);
    expect(nextMilestone(100)).toBe(150);
    expect(nextMilestone(500)).toBeNull();
    for (const milestone of AP2_CURVES.milestones) {
      // Price: the jump at a milestone is about double the level before, plus one level.
      const before = ap2Price('tomato', milestone - 1);
      const after = ap2Price('tomato', milestone);
      expect(after / before).toBeGreaterThan(2);
      expect(after / before).toBeLessThan(2.2);
    }
    expect([1, 10, 25, 50, 75, 100, 500].map(maxStaff)).toEqual([2, 3, 4, 5, 6, 6, 6]);
    expect([1, 10, 25, 100, 500].map(maxSpeed)).toEqual([8, 12, 16, 28, 60]);
    expect([1, 10, 50, 150, 500].map(extraStock)).toEqual([0, 4, 12, 24, 24]);
    // Sellers get faster per item, never below the floor.
    expect(itemServiceMs(1)).toBe(3500);
    expect(itemServiceMs(60)).toBeGreaterThanOrEqual(AP2_CURVES.minItemServiceMs);
    expect(itemServiceMs(28)).toBeLessThan(itemServiceMs(27));
  });

  it('price every level in safe whole dollars, growing with the level', () => {
    for (const definition of AP2_DEPARTMENTS)
      for (const kind of KINDS) {
        const last = kind === 'quality' ? AP2_CURVES.maxQuality : upgradeGate(top, kind);
        let previous = 0;
        for (let level = kind === 'staff' ? 0 : 1; level < last; level++) {
          const cost = levelCost(definition, kind, level);
          expect(Number.isSafeInteger(cost)).toBe(true);
          expect(cost).toBeGreaterThan(previous);
          previous = cost;
        }
      }
    // The first purchases match the AP1 tomato stand: quality $30, first seller $60, speed $45.
    expect(levelCost(tomato, 'quality', 1)).toBe(30);
    expect(levelCost(tomato, 'staff', 0)).toBe(60);
    expect(levelCost(tomato, 'speed', 1)).toBe(45);
  });

  it('keep the most valuable basket and every purchase far below the safe-integer limit', () => {
    const basket = Math.max(...PRODUCTS.map((p) => ap2Price(p.id, AP2_CURVES.maxQuality))) * 6;
    expect(basket * 1.5).toBeLessThan(Number.MAX_SAFE_INTEGER / 1e6);
    for (const definition of AP2_DEPARTMENTS)
      for (const kind of KINDS) {
        const plan = planBulk(
          definition,
          { quality: kind === 'quality' ? 1 : AP2_CURVES.maxQuality, staff: 0, speed: 1 },
          kind,
          'max',
          Number.MAX_SAFE_INTEGER,
        );
        expect(plan.gated).toBe(true);
        expect(plan.cost).toBeLessThan(Number.MAX_SAFE_INTEGER / 1e3);
      }
  });
});

describe('AP2A bulk purchases (x1, x10, MAX)', () => {
  const levels: Ap2DepartmentLevels = { quality: 7, staff: 1, speed: 3 };
  const sum = (kind: Ap2Upgrade, from: number, count: number) =>
    Array.from({ length: count }, (_, i) => levelCost(tomato, kind, from + i)).reduce(
      (a, b) => a + b,
      0,
    );

  it('sums exactly the levels bought, crossing milestones', () => {
    expect(planBulk(tomato, levels, 'quality', 1, 0)).toEqual({
      levels: 1,
      cost: levelCost(tomato, 'quality', 7),
      gated: false,
    });
    // x10 from quality 7 crosses the milestone at 10; the milestone is not a gate.
    const ten = planBulk(tomato, levels, 'quality', 10, 0);
    expect(ten).toEqual({ levels: 10, cost: sum('quality', 7, 10), gated: false });
    expect(bulkAvailable(ten, ten.cost)).toBe(true);
    expect(bulkAvailable(ten, ten.cost - 1)).toBe(false);
  });

  it('buys as many levels as the money covers with MAX, never more', () => {
    for (const money of [0, 1, 99, 1_000, 25_000, 1e9]) {
      const plan = planBulk(tomato, levels, 'quality', 'max', money);
      expect(plan.cost).toBeLessThanOrEqual(money);
      expect(plan.cost).toBe(sum('quality', 7, plan.levels));
      if (!plan.gated)
        expect(plan.cost + levelCost(tomato, 'quality', 7 + plan.levels)).toBeGreaterThan(money);
    }
    const exact = sum('quality', 7, 4);
    expect(planBulk(tomato, levels, 'quality', 'max', exact).levels).toBe(4);
    expect(planBulk(tomato, levels, 'quality', 'max', exact - 1).levels).toBe(3);
    expect(planBulk(tomato, levels, 'quality', 'max', 0).levels).toBe(0);
  });

  it('stops at gates: seller places, open speed levels and the quality cap', () => {
    // Stage 1 (quality 7): two seller places and eight speed levels.
    const staff = planBulk(tomato, levels, 'staff', 10, 1e12);
    expect(staff).toEqual({ levels: 1, cost: levelCost(tomato, 'staff', 1), gated: true });
    const speed = planBulk(tomato, levels, 'speed', 'max', 1e12);
    expect(speed).toEqual({ levels: 5, cost: sum('speed', 3, 5), gated: true });
    const cap = planBulk(tomato, { ...levels, quality: 495 }, 'quality', 10, 0);
    expect(cap.levels).toBe(5);
    expect(cap.gated).toBe(true);
    expect(planBulk(tomato, { ...levels, quality: 500 }, 'quality', 1, 1e15)).toEqual({
      levels: 0,
      cost: 0,
      gated: true,
    });
  });
});

describe('AP2A price path', () => {
  it('prices department stands by quality and ignores Premium brand', () => {
    const state = createInitialState() as Ap2GameState;
    expect(ap2SalePrice(state, productById('tomato')!)).toBeUndefined();
    state.ap2 = createAp2State(1);
    state.ap2.departments.tomato.quality = 25;
    state.upgrades.brand = 12;
    expect(ap2SalePrice(state, productById('tomato')!)).toBe(ap2Price('tomato', 25));
    // Rollout 1: the tomato can is not a department stand yet and keeps its base price.
    expect(ap2SalePrice(state, productById('tomatoPaste')!)).toBe(15);
    state.ap2.rollout = 2;
    expect(ap2SalePrice(state, productById('tomatoPaste')!)).toBe(ap2Price('tomatoPaste', 25));
  });
});
