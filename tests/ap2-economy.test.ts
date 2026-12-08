/**
 * AP2 department economy (docs/AP2A_DEPARTMENT_ECONOMY.md): the registry, the curves and the
 * exact x1/x10/MAX purchase sums of src/game/data/departmentEconomy.ts. Pure functions; the
 * engine behaviour is in ap2-departments.test.ts, the simulation in ap2-economy-sim.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { PRODUCTS, productById } from '../src/game/data/products';
import { createInitialState } from '../src/game/systems/SaveSystem';
import type { DepartmentUpgrade } from '../src/game/data/departments';
import {
  AP2_CURVES,
  DEPARTMENTS,
  DEPARTMENT_STANDS,
  ap2Price,
  ap2SalePrice,
  bulkAvailable,
  departmentOfProduct,
  extraStock,
  levelCost,
  maxSpeed,
  departmentItemMs,
  keptStaff,
  maxStaff,
  milestonesCrossed,
  nextMilestone,
  planBulk,
  stageOf,
  upgradeGate,
  type DepartmentLevels,
} from '../src/game/data/departmentEconomy';

const KINDS: readonly DepartmentUpgrade[] = ['quality', 'staff', 'speed'];
const tomato = DEPARTMENTS[0];
const top: DepartmentLevels = { quality: AP2_CURVES.maxQuality, staff: 0, speed: 1 };

describe('AP2 departments', () => {
  it('group existing products into production families, without new products', () => {
    const grouped = DEPARTMENTS.flatMap((definition) => definition.products);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect(grouped).toEqual([...DEPARTMENT_STANDS]);
    // Rollout 2: all 15 existing products, each in exactly one of eight families.
    expect([...grouped].sort()).toEqual(PRODUCTS.map((product) => product.id).sort());
    expect(DEPARTMENTS).toHaveLength(8);
    for (const product of grouped)
      expect(departmentOfProduct(product)!.products).toContain(product);
    // The primary product is a farm product; only the tomato stand starts without sellers.
    for (const definition of DEPARTMENTS) {
      expect(productById(definition.products[0])!.kind).toBe('farm');
      expect(definition.startingStaff).toBe(definition.id === 'tomato' ? 0 : 1);
    }
  });
});

describe('AP2 curves', () => {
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
    expect(milestonesCrossed(7, 26)).toEqual([10, 25]);
    expect(milestonesCrossed(10, 24)).toEqual([]);
    for (const milestone of AP2_CURVES.milestones) {
      // Price: the jump at a milestone is about double the level before, plus one level.
      const before = ap2Price('tomato', milestone - 1);
      const after = ap2Price('tomato', milestone);
      expect(after / before).toBeGreaterThan(2);
      expect(after / before).toBeLessThan(2.2);
    }
    // AP3C: two seller places, a third at quality 25 and a fourth at 100; sellers hired under
    // the rule before (stage + 1, at most 6) are kept.
    expect([1, 10, 25, 50, 75, 100, 500].map(maxStaff)).toEqual([2, 2, 3, 3, 3, 4, 4]);
    expect([1, 10, 25, 50, 75, 100, 500].map(keptStaff)).toEqual([2, 3, 4, 5, 6, 6, 6]);
    expect([1, 10, 25, 100, 500].map(maxSpeed)).toEqual([8, 12, 16, 28, 60]);
    expect([1, 10, 50, 150, 500].map(extraStock)).toEqual([0, 4, 12, 24, 24]);
    // Sellers get faster per item, never below their department's floor.
    for (const { id } of DEPARTMENTS) {
      expect(departmentItemMs(id, 1)).toBe(AP2_CURVES.service[id].itemMs);
      expect(departmentItemMs(id, 60)).toBe(AP2_CURVES.service[id].minItemMs);
      expect(departmentItemMs(id, 28)).toBeLessThan(departmentItemMs(id, 27));
    }
    // AP3C: tomatoes are the fastest department at every speed level, later departments slower.
    for (const speed of [1, 10, 28, 40, 60]) {
      const times = DEPARTMENTS.map(({ id }) => departmentItemMs(id, speed));
      expect(Math.min(...times)).toBe(departmentItemMs('tomato', speed));
      expect(times).toEqual([...times].sort((a, b) => a - b));
    }
    // No early stand got slower than the single curve before AP3C (3.5 s per item at speed 1).
    for (const id of ['tomato', 'egg', 'corn'] as const)
      expect(departmentItemMs(id, 1)).toBeLessThanOrEqual(3500);
  });

  it('price every level in safe whole dollars, growing with the level', () => {
    for (const definition of DEPARTMENTS)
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
    for (const definition of DEPARTMENTS)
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

describe('AP2 bulk purchases (x1, x10, MAX)', () => {
  const levels: DepartmentLevels = { quality: 7, staff: 1, speed: 3 };
  const sum = (kind: DepartmentUpgrade, from: number, count: number) =>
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

describe('AP2 price path', () => {
  it('prices department stands by quality and ignores Premium brand', () => {
    const flight = createInitialState();
    expect(ap2SalePrice(flight, 'tomato')).toBeUndefined();
    const state = createInitialState('ap2');
    state.ap2!.departments.tomato.quality = 25;
    state.upgrades.brand = 12;
    expect(ap2SalePrice(state, 'tomato')).toBe(ap2Price('tomato', 25));
    for (const product of PRODUCTS)
      if (!departmentOfProduct(product.id))
        expect(ap2SalePrice(state, product.id)).toBe(product.sellingPrice);
  });
});
