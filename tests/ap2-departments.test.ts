/**
 * AP2 department economy on the real engine (docs/AP2A_DEPARTMENT_ECONOMY.md): service,
 * sellers per stand, the player at one stand, atomic bulk purchases and their events, the
 * one price path, Premium brand, the accountant, save version 3, goals, the income meter and
 * compatibility with Flight Edition, AP1 and the AP1 UI view contract.
 */
import { describe, expect, it } from 'vitest';
import {
  AP2_BUSINESS_MILESTONES,
  BUSINESS_MILESTONES,
  businessMilestones,
  nextBusinessGoal,
} from '../src/game/data/career';
import {
  AP2_CURVES,
  DEPARTMENTS,
  ECONOMY_REVISION,
  ap2BookedSales,
  ap2Price,
  departmentOfProduct,
  extraStock,
  departmentItemMs,
  levelCost,
  maxSpeed,
  maxStaff,
  qualityFactor,
} from '../src/game/data/departmentEconomy';
import { DEPARTMENT_CONFIG, type DepartmentView } from '../src/game/data/departments';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { queueSlot, shopperSpot, standSpot } from '../src/game/data/layout';
import { accountantCapacity } from '../src/game/data/office';
import { PRODUCTS, emptyItems, productById } from '../src/game/data/products';
import { salePrice, upgradeAvailable } from '../src/game/data/upgrades';
import { staffedStand } from '../src/game/systems/CustomerSystem';
import { GameEngine } from '../src/game/systems/GameEngine';
import { INCOME_WINDOW_MS } from '../src/game/systems/IncomeMeter';
import { SaveSystem, createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type {
  CustomerData,
  GameEvent,
  GameState,
  ProductId,
  SaveRepository,
} from '../src/game/types';

const away = { ...GAME_CONFIG.cashierSpot };

function memoryStore(initial?: string): SaveRepository & { values: Map<string, string> } {
  const values = new Map<string, string>();
  if (initial !== undefined) values.set('save', initial);
  return {
    values,
    read: () => values.get('save') ?? null,
    write: (value) => void values.set('save', value),
    clear: () => void values.delete('save'),
    backup: (value) => void values.set('backup', value),
    readBackup: () => values.get('backup') ?? null,
    backupRecovery: (value) => void values.set('recovery', value),
    readRecovery: () => values.get('recovery') ?? null,
  };
}

/** An AP2 market with the tomato, egg and corn stands open and the player away from them. */
function market() {
  const engine = new GameEngine(createInitialState('ap2'), { economy: 'ap2' });
  const { state } = engine;
  state.upgrades.eggPlots = 1;
  state.upgrades.corn = 1;
  applyUpgradeEffects(state);
  state.player = { ...away };
  for (const product of state.unlockedProducts) state.shelves[product] = 12;
  return { engine, state };
}

function shopper(
  state: GameState,
  id: number,
  product: ProductId,
  index: number,
  need = 2,
): CustomerData {
  return {
    id,
    ...shopperSpot(state, product, index),
    state: 'WAITING_FOR_PRODUCT',
    targetProduct: product,
    targetQuantity: need,
    basketCapacity: Math.max(2, need),
    basket: emptyItems(),
    color: 0xffffff,
    waitTime: 0,
    path: [],
  };
}

const serve = (engine: GameEngine, ms: number) => {
  for (let t = 0; t < ms; t += 50) engine.departments.update(50);
};
const view = (engine: GameEngine, id: string): DepartmentView =>
  engine.getDepartmentViews().find((entry) => entry.id === id)!;
const sum = (
  id: 'tomato' | 'egg' | 'corn',
  kind: 'quality' | 'staff' | 'speed',
  from: number,
  n: number,
) =>
  Array.from({ length: n }, (_, i) =>
    levelCost(
      DEPARTMENTS.find((d) => d.id === id)!,
      kind,
      from + i,
    ),
  ).reduce((a, b) => a + b, 0);
const departmentEvents = (engine: GameEngine): GameEvent[] =>
  engine.drainEvents().filter((event) => event.department || event.departmentMilestone);

describe('AP2 economy gate and compatibility', () => {
  it('runs only on an AP2 market, and an AP2 market runs only on it', () => {
    expect(() => new GameEngine(createInitialState(), { economy: 'ap2' })).toThrow();
    expect(() => new GameEngine(createInitialState('ap2'))).toThrow();
    expect(() => new GameEngine(createInitialState('ap2'), { ap1: true, layout: 7 })).toThrow();
    const engine = new GameEngine(createInitialState('ap2'), { economy: 'ap2', layout: 6 });
    expect(engine.state.features).toEqual({ ap1: true, economy: 'ap2' });
    expect(engine.state.layoutVersion).toBe(7);
    expect(engine.state).toMatchObject({ version: 3, economy: 'ap2' });
    expect(engine.state.economyRevision).toBe(ECONOMY_REVISION);
  });

  it('leaves Flight Edition and AP1 markets without any AP2 field or rule', () => {
    for (const options of [{}, { ap1: true }, { ap1: true, layout: 7 as const }]) {
      const engine = new GameEngine(createInitialState(), options);
      const saved = JSON.parse(JSON.stringify(engine.snapshot())) as Record<string, unknown>;
      expect(saved.version).toBe(2);
      for (const key of ['ap2', 'economy', 'economyRevision'])
        expect(saved).not.toHaveProperty(key);
      engine.state.upgrades.eggPlots = 1;
      applyUpgradeEffects(engine.state);
      expect(staffedStand(engine.state, 'egg')).toBe(false);
      expect(staffedStand(engine.state, 'tomato')).toBe(options !== undefined && 'ap1' in options);
      engine.state.upgrades.brand = 3;
      expect(salePrice(engine.state, productById('egg')!)).toBe(Math.round(7 * 1.5 ** 3));
    }
  });

  it('keeps the AP1 view contract (v1 fields) and adds the v2 fields', () => {
    const engine = new GameEngine(createInitialState(), { ap1: true });
    const ap1 = engine.getDepartmentViews()[0];
    expect(ap1).toMatchObject({
      id: 'tomato',
      economy: 'ap1',
      productId: 'tomato',
      qualityLevel: 1,
      staffCount: 0,
      totalSellers: 0,
      speedLevel: 1,
      developmentStage: 1,
      nextStageQuality: 10,
      salePrice: 5,
      serviceDurationMs: DEPARTMENT_CONFIG.tomato.serviceMs,
      serviceModel: 'perShopper',
      itemServiceMs: null,
      maxStaff: 2,
    });
    expect(ap1.stands).toHaveLength(1);
    expect(ap1.stands[0]).toMatchObject({ productId: 'tomato', sellers: 0 });
    const quality = ap1.upgrades.find((u) => u.kind === 'quality')!;
    expect(quality.bulk['1']).toEqual({ levels: 1, cost: quality.cost, available: false });
    expect(quality.bulk['10'].levels).toBe(0);
    expect(quality.bulk.max.levels).toBe(0);
    engine.state.money = 1e6;
    expect(engine.purchaseDepartmentUpgrade('tomato', 'quality', 10)).toEqual({
      ok: false,
      reason: 'Bulk purchases belong to the department economy',
    });
    expect(engine.state.money).toBe(1e6);
    expect(engine.purchaseDepartmentUpgrade('tomato', 'quality')).toEqual({ ok: true });
  });

  it('gives AP2 views the v1 fields with their v1 meaning', () => {
    const { engine, state } = market();
    const views = engine.getDepartmentViews();
    expect(views.map((v) => v.id)).toEqual(['tomato', 'egg', 'corn']);
    // AP1 UI consumers read views[0]: still the tomato stand.
    const tomato = views[0];
    expect(tomato).toMatchObject({
      economy: 'ap2',
      productId: 'tomato',
      position: { x: 1200, y: 900 },
      servicePosition: standSpot(state, 'tomato'),
      salePrice: 5,
      // One seller's time for a shopper, as in v1: here the two-item reference shopper.
      serviceDurationMs: 2 * departmentItemMs('tomato', 1),
      serviceModel: 'perItem',
      itemServiceMs: AP2_CURVES.service.tomato.itemMs,
      personalItemMs: AP2_CURVES.personalItemMs,
      maxStaff: 2,
      stock: 12,
      stockCapacity: state.shelfCapacities.tomato,
    });
    expect(views[1]).toMatchObject({ id: 'egg', staffCount: 1, totalSellers: 1 });
  });
});

describe('AP2 service', () => {
  it("serves per item at the department's own pace: eggs 3.2 s, corn 3.5 s per item", () => {
    const { engine, state } = market();
    const egg = departmentItemMs('egg', 1) * 2;
    const corn = departmentItemMs('corn', 1) * 4;
    expect([egg, corn]).toEqual([6400, 14000]);
    state.customers = [shopper(state, 1, 'egg', 0, 2), shopper(state, 2, 'corn', 0, 4)];
    serve(engine, egg - 50);
    expect(state.customers[0].basket.egg).toBe(0);
    serve(engine, 50);
    expect(state.customers[0].basket.egg).toBe(2);
    expect(state.customers[1].basket.corn).toBe(0);
    serve(engine, corn - egg - 50);
    expect(state.customers[1].basket.corn).toBe(0);
    serve(engine, 50);
    expect(state.customers[1].basket.corn).toBe(4);
    expect(state.shelves.egg).toBe(10);
    expect(state.shelves.corn).toBe(8);
  });

  it('lets the player serve alone before the first hire and help on the first slot afterwards', () => {
    const { engine, state } = market();
    const personal = AP2_CURVES.personalItemMs * 2;
    state.customers = [shopper(state, 1, 'tomato', 0), shopper(state, 2, 'tomato', 1)];
    serve(engine, 20_000);
    expect(state.customers[0].basket.tomato).toBe(0);
    state.player = standSpot(state, 'tomato');
    serve(engine, personal);
    expect(state.customers[0].basket.tomato).toBe(2);
    expect(view(engine, 'tomato').stands[0].playerServing).toBe(true);
    state.ap2!.departments.tomato.staff = 1;
    const helped = 1 / (1 / (departmentItemMs('tomato', 1) * 2) + 1 / personal);
    serve(engine, Math.ceil(helped / 50) * 50 - 50);
    expect(state.customers[1].basket.tomato).toBe(0);
    serve(engine, 50);
    expect(state.customers[1].basket.tomato).toBe(2);
  });

  it('gives every stand its own sellers, each slot one shopper and each shopper one slot', () => {
    const { engine, state } = market();
    state.ap2!.departments.egg.staff = 2;
    state.customers = [
      ...[1, 2, 3, 4].map((id, i) => shopper(state, id, 'egg', i)),
      ...[5, 6].map((id, i) => shopper(state, id, 'corn', i)),
    ];
    serve(engine, 50);
    const { egg, corn } = state.ap2!.departments;
    expect(egg.services.egg!.map((s) => s.customerId)).toEqual([1, 2]);
    expect(corn.services.corn!.map((s) => s.customerId)).toEqual([5]);
    const slots = Object.values(state.ap2!.departments).flatMap((d) =>
      Object.values(d.services).flatMap((s) => s ?? []),
    );
    expect(new Set(slots.map((s) => s.customerId)).size).toBe(slots.length);
    expect(view(engine, 'egg').stands[0]).toMatchObject({
      sellers: 2,
      activeServices: 2,
      waitingCustomers: 2,
    });
    serve(engine, 7000);
    expect(state.customers.filter((c) => c.basket.egg === 2).map((c) => c.id)).toEqual([1, 2]);
    expect(egg.services.egg!.map((s) => s.customerId)).toEqual([3, 4]);
  });

  it('lets the player serve or help at one stand at a time', () => {
    const { engine, state } = market();
    state.customers = DEPARTMENTS.flatMap((d, i) => [shopper(state, i + 1, d.products[0], 0)]);
    let served = 0;
    for (let x = 200; x <= 2000; x += 20)
      for (let y = 400; y <= 1000; y += 20) {
        state.player = { x, y };
        const serving = engine
          .getDepartmentViews()
          .flatMap((v) => v.stands)
          .filter((stand) => stand.playerServing);
        expect(serving.length).toBeLessThanOrEqual(1);
        const stand = engine.departments.playerStand();
        expect(serving[0]?.productId ?? null).toBe(stand);
        if (stand) served++;
      }
    expect(served).toBeGreaterThan(0);
  });

  it('moves stock into a basket once, books no money and waits without stock', () => {
    const { engine, state } = market();
    state.ap2!.departments.egg.staff = 2;
    state.shelves.egg = 3;
    state.customers = [shopper(state, 1, 'egg', 0), shopper(state, 2, 'egg', 1)];
    serve(engine, 7000);
    expect(state.customers[0].basket.egg).toBe(2);
    expect(state.customers[1].basket.egg).toBe(1);
    expect(state.shelves.egg).toBe(0);
    expect(state.money).toBe(0);
    expect(state.totalEarned).toBe(0);
    // The shopper still needs one: a new service waits for stock and loses nothing.
    serve(engine, 10_000);
    expect(state.customers[1].basket.egg).toBe(1);
    expect(view(engine, 'egg')).toMatchObject({ waitingCustomers: 1, activeServices: 0 });
    state.shelves.egg = 5;
    serve(engine, departmentItemMs('egg', 1));
    expect(state.customers[1].basket.egg).toBe(2);
    expect(state.shelves.egg).toBe(4);
  });

  it('makes department stands staffed and leaves no self-service there', () => {
    const { engine, state } = market();
    for (const product of PRODUCTS)
      expect(staffedStand(state, product.id)).toBe(Boolean(departmentOfProduct(product.id)));
    state.customers = [shopper(state, 1, 'egg', 0)];
    state.ap2!.departments.egg.staff = 0;
    for (let t = 0; t < 5000; t += 50) engine.customers.update(50);
    expect(state.customers[0].basket.egg).toBe(0);
    expect(state.shelves.egg).toBe(12);
  });
});

describe('AP2 rollout 2: every product in its production family', () => {
  /** A market with every product unlocked: all eight departments and all 15 stands open. */
  function fullMarket() {
    const { engine, state } = market();
    for (const id of Object.keys(state.upgrades) as (keyof GameState['upgrades'])[])
      if (id !== 'brand') state.upgrades[id] = Math.max(state.upgrades[id], 1);
    state.upgrades.expansion = 4;
    applyUpgradeEffects(state);
    for (const product of state.unlockedProducts) state.shelves[product] = 12;
    state.player = { ...away };
    return { engine, state };
  }

  it('staffs all 15 existing stands and opens all eight departments', () => {
    const { engine, state } = fullMarket();
    expect(state.unlockedProducts).toHaveLength(PRODUCTS.length);
    for (const product of PRODUCTS) expect(staffedStand(state, product.id)).toBe(true);
    const views = engine.getDepartmentViews();
    expect(views.map((v) => v.id)).toEqual(DEPARTMENTS.map((d) => d.id));
    expect(views.flatMap((v) => v.stands.map((stand) => stand.productId)).sort()).toEqual(
      PRODUCTS.map((p) => p.id).sort(),
    );
    for (const v of views) expect(v.staffCount).toBe(v.id === 'tomato' ? 0 : 1);
  });

  it('puts the department sellers at each of its stands', () => {
    const { engine, state } = fullMarket();
    state.customers = [
      shopper(state, 1, 'corn', 0, 2),
      shopper(state, 2, 'grilledCorn', 0, 2),
      shopper(state, 3, 'grilledCorn', 1, 2),
    ];
    serve(engine, 50);
    expect(view(engine, 'corn')).toMatchObject({
      staffCount: 1,
      totalSellers: 2,
      activeServices: 2,
      waitingCustomers: 1,
    });
    serve(engine, 7000 - 50);
    expect(state.customers.map((c) => c.basket[c.targetProduct])).toEqual([2, 2, 0]);
  });

  it('prices and enlarges every stand of a family with its quality', () => {
    const { engine, state } = fullMarket();
    const capacity = state.shelfCapacities.jam;
    state.money = 1e12;
    engine.purchaseDepartmentUpgrade('berry', 'quality', 10);
    expect(salePrice(state, productById('jam')!)).toBe(ap2Price('jam', 11));
    expect(salePrice(state, productById('strawberry')!)).toBe(ap2Price('strawberry', 11));
    expect(state.shelfCapacities.jam).toBe(capacity + extraStock(11));
    expect(state.shelfCapacities.strawberry).toBe(state.shelfCapacities.jam);
    // Costs follow the primary product's base price.
    expect(
      levelCost(
        DEPARTMENTS.find((d) => d.id === 'berry')!,
        'quality',
        1,
      ),
    ).toBe(Math.ceil(6 * productById('strawberry')!.sellingPrice));
  });
});

describe('AP2 purchases', () => {
  it('debits the exact x10 sum in one step and reports one purchase and one milestone event', () => {
    const { engine, state } = market();
    state.ap2!.departments.tomato.quality = 5;
    const cost = sum('tomato', 'quality', 5, 10);
    state.money = cost;
    const capacity = state.shelfCapacities.tomato;
    expect(view(engine, 'tomato').upgrades[0].bulk['10']).toEqual({
      levels: 10,
      cost,
      available: true,
    });
    engine.drainEvents();
    expect(engine.purchaseDepartmentUpgrade('tomato', 'quality', 10)).toEqual({
      ok: true,
      levels: 10,
      cost,
      milestones: [10],
    });
    expect(state.money).toBe(0);
    expect(state.ap2!.departments.tomato.quality).toBe(15);
    expect(state.shelfCapacities.tomato).toBe(capacity + extraStock(15));
    expect(state.shelves.tomato).toBe(12);
    const events = departmentEvents(engine);
    expect(events).toHaveLength(2);
    expect(events[0].department).toEqual({
      id: 'tomato',
      kind: 'quality',
      oldStage: 1,
      newStage: 2,
      mode: 10,
      levels: 10,
      fromLevel: 5,
      toLevel: 15,
      cost,
    });
    expect(events[0].departmentMilestone).toBeUndefined();
    expect(events[1].departmentMilestone).toEqual({
      id: 'tomato',
      oldStage: 1,
      newStage: 2,
      milestones: [10],
    });
    expect(events[1].department).toBeUndefined();
    // A purchase without a milestone emits exactly one event.
    state.money = 1e9;
    engine.purchaseDepartmentUpgrade('tomato', 'speed');
    expect(departmentEvents(engine)).toHaveLength(1);
  });

  it('refuses an x1 or x10 it cannot fully pay and changes nothing', () => {
    const { engine, state } = market();
    const cost = sum('egg', 'quality', 1, 10);
    state.money = cost - 1;
    const before = JSON.stringify(state.ap2);
    engine.drainEvents();
    expect(engine.purchaseDepartmentUpgrade('egg', 'quality', 10)).toEqual({
      ok: false,
      reason: 'Need $1 more',
    });
    expect(state.money).toBe(cost - 1);
    expect(JSON.stringify(state.ap2)).toBe(before);
    const events = engine.drainEvents();
    expect(events.map((e) => e.type)).toEqual(['notice']);
  });

  it('plans MAX again from the money at the moment of purchase', () => {
    const { engine, state } = market();
    state.money = 50_000;
    const shown = view(engine, 'corn').upgrades[0].bulk.max;
    expect(shown.available).toBe(true);
    // Money spent elsewhere after the view was drawn: MAX buys only what is left.
    state.money = sum('corn', 'quality', 1, 3) + 5;
    const result = engine.purchaseDepartmentUpgrade('corn', 'quality', 'max');
    expect(result).toEqual({
      ok: true,
      levels: 3,
      cost: sum('corn', 'quality', 1, 3),
      milestones: [],
    });
    expect(state.money).toBe(5);
    expect(shown.levels).toBeGreaterThan(3);
  });

  it('stops at seller places and open speed levels, and a milestone opens more', () => {
    const { engine, state } = market();
    state.money = 1e12;
    expect(engine.purchaseDepartmentUpgrade('egg', 'staff', 10)).toMatchObject({
      ok: true,
      levels: maxStaff(1) - 1,
    });
    expect(engine.purchaseDepartmentUpgrade('egg', 'staff')).toEqual({
      ok: false,
      reason: 'Reach quality 25 to hire more sellers',
    });
    expect(engine.purchaseDepartmentUpgrade('egg', 'speed', 'max')).toMatchObject({
      ok: true,
      levels: maxSpeed(1) - 1,
    });
    expect(view(engine, 'egg').upgrades[2]).toMatchObject({
      level: maxSpeed(1),
      maxLevel: maxSpeed(1),
      cost: null,
      available: false,
      reason: 'Reach quality 10 for faster service',
    });
    // AP3C: the third seller place opens at quality 25 (stage 3), not with stage 2.
    engine.purchaseDepartmentUpgrade('egg', 'quality', 10);
    expect(view(engine, 'egg')).toMatchObject({ maxStaff: 2, developmentStage: 2 });
    state.ap2!.departments.egg.quality = 25;
    expect(view(engine, 'egg')).toMatchObject({ maxStaff: 3, developmentStage: 3 });
    expect(engine.purchaseDepartmentUpgrade('egg', 'staff', 'max')).toMatchObject({ levels: 1 });
    expect(state.ap2!.departments.egg.staff).toBe(3);
  });

  it('refuses unknown departments, closed departments and unknown amounts', () => {
    const engine = new GameEngine(createInitialState('ap2'), { economy: 'ap2' });
    engine.state.money = 1e9;
    expect(engine.purchaseDepartmentUpgrade('egg', 'quality')).toEqual({
      ok: false,
      reason: 'Open the department first',
    });
    expect(engine.purchaseDepartmentUpgrade('dairy', 'quality')).toEqual({
      ok: false,
      reason: 'Open the department first',
    });
    expect(engine.purchaseDepartmentUpgrade('market' as 'egg', 'quality')).toEqual({
      ok: false,
      reason: 'Unknown department',
    });
    expect(engine.purchaseDepartmentUpgrade('tomato', 'quality', 5 as 10)).toEqual({
      ok: false,
      reason: 'Unknown purchase amount',
    });
    expect(engine.state.money).toBe(1e9);
  });

  it('opens a department with its first stand and its starting sellers, once', () => {
    const state = createInitialState('ap2');
    new GameEngine(state, { economy: 'ap2' });
    expect(state.ap2!.departments.egg.staff).toBe(0);
    state.upgrades.eggPlots = 1;
    applyUpgradeEffects(state);
    expect(state.ap2!.departments.egg.staff).toBe(1);
    expect(state.ap2!.departments.tomato.staff).toBe(0);
    state.ap2!.departments.egg.staff = 2;
    applyUpgradeEffects(state);
    expect(state.ap2!.departments.egg.staff).toBe(2);
  });
});

describe('AP2 prices, Premium brand and the accountant', () => {
  it('sells at department prices through the one checkout path, without Premium brand', () => {
    const { engine, state } = market();
    state.ap2!.departments.egg.quality = 30;
    state.upgrades.brand = 9;
    const price = salePrice(state, productById('egg')!);
    expect(price).toBe(ap2Price('egg', 30));
    state.upgrades.cashier = 1;
    state.cashier = true;
    state.customers = [
      {
        ...shopper(state, 1, 'egg', 0),
        ...queueSlot(state, 0),
        state: 'QUEUEING',
        basket: { ...emptyItems(), egg: 2 },
        queueOrder: 1,
      },
    ];
    for (let t = 0; t < 20_000 && !state.totalServed; t += 50) engine.update(50);
    expect(state.totalServed).toBe(1);
    // The player stands at checkout 1: the personal-service tip comes on top.
    const tip = Math.ceil(2 * price * 0.5);
    expect(state.totalEarned).toBe(2 * price + tip);
    expect(engine.getIncomeRate()).toMatchObject({
      perMinute: 2 * price + tip,
      tipsPerMinute: tip,
      ordersPerMinute: 1,
    });
  });

  it('does not offer Premium brand in an AP2 market', () => {
    const { engine, state } = market();
    state.upgrades.expansion = 1;
    state.money = 1e9;
    state.xp = 1e9;
    expect(upgradeAvailable(state, 'brand')).toBe(false);
    engine.drainEvents();
    expect(engine.purchaseUpgrade('brand')).toBe(false);
    expect(state.upgrades.brand).toBe(0);
    expect(state.money).toBe(1e9);
    expect(engine.drainEvents()[0].text).toContain('Premium brand is retired');
    const flight = createInitialState();
    flight.upgrades.expansion = 1;
    flight.xp = 1e9;
    expect(upgradeAvailable(flight, 'brand')).toBe(true);
  });

  it('grows the accountant trip with the best department and never shrinks it', () => {
    const state = createInitialState('ap2');
    new GameEngine(state, { economy: 'ap2' });
    state.upgrades.accountant = 3;
    expect(accountantCapacity(state)).toBe(300);
    state.ap2!.departments.tomato.quality = 40;
    const trip = accountantCapacity(state);
    expect(trip).toBe(Math.floor(300 * qualityFactor(40)));
    state.upgrades.eggPlots = 1;
    state.upgrades.corn = 1;
    applyUpgradeEffects(state);
    expect(accountantCapacity(state)).toBe(trip);
    state.upgrades.brand = 20;
    expect(accountantCapacity(state)).toBe(trip);
  });

  it('keeps a carried bag above the current trip size through save and load', () => {
    const { engine, state } = market();
    state.upgrades.accountant = 1;
    state.office.accountant.carrying = 50_000;
    state.office.accountant.phase = 'TO_VAULT';
    expect(accountantCapacity(state)).toBeLessThan(50_000);
    const store = memoryStore();
    new SaveSystem(store, 'ap2').save(engine.snapshot());
    const loaded = new SaveSystem(store, 'ap2').load();
    expect(loaded.office.accountant.carrying).toBe(50_000);
  });
});

describe('AP2 saves (version 3)', () => {
  it('keep department levels, valid in-flight services and enlarged stands', () => {
    const { engine, state } = market();
    Object.assign(state.ap2!.departments.egg, { quality: 60, staff: 3, speed: 15 });
    applyUpgradeEffects(state);
    state.shelves.egg = state.shelfCapacities.egg;
    state.money = 1234;
    state.customers = [shopper(state, 1, 'egg', 0, 2), shopper(state, 2, 'corn', 0, 2)];
    serve(engine, 1000);
    state.customers.push(shopper(state, 3, 'egg', 1, 2));
    const store = memoryStore();
    const system = new SaveSystem(store, 'ap2');
    expect(system.save(engine.snapshot())).toBe(true);
    const raw = JSON.parse(store.values.get('save')!) as Record<string, unknown>;
    expect(raw).toMatchObject({ version: 3, economy: 'ap2', economyRevision: ECONOMY_REVISION });
    const loaded = new SaveSystem(store, 'ap2').load();
    const again = new GameEngine(loaded, { economy: 'ap2' });
    expect(again.state.ap2!.departments.egg).toMatchObject({ quality: 60, staff: 3, speed: 15 });
    expect(again.state.shelves.egg).toBe(state.shelfCapacities.egg);
    expect(again.state.shelfCapacities.egg).toBe(state.shelfCapacities.egg);
    expect(again.state.money).toBe(1234);
    expect(again.state.ap2!.departments.egg.services.egg).toEqual(
      state.ap2!.departments.egg.services.egg,
    );
    expect(again.state.ap2!.departments.corn.services.corn![0].progress).toBeCloseTo(
      1000 / (departmentItemMs('corn', 1) * 2),
      6,
    );
  });

  it('clamp edited levels to the current curves and drop invalid services', () => {
    const state = createInitialState('ap2');
    new GameEngine(state, { economy: 'ap2' });
    state.upgrades.eggPlots = 1;
    applyUpgradeEffects(state);
    const raw = JSON.parse(JSON.stringify(state)) as GameState;
    Object.assign(raw.ap2!.departments.egg, {
      quality: 900,
      staff: 40,
      speed: 999,
      services: { egg: [{ customerId: 77, progress: 0.5, items: 2 }] },
    });
    Object.assign(raw.ap2!.departments.tomato, { quality: -4, staff: 'x', speed: null });
    const loaded = validateSave(raw, 'ap2')!;
    expect(loaded.ap2!.departments.egg).toMatchObject({
      quality: AP2_CURVES.maxQuality,
      // Sellers hired under the rule before AP3C stay: up to six, never more.
      staff: AP2_CURVES.legacyMaxStaff,
      speed: maxSpeed(AP2_CURVES.maxQuality),
      services: {},
    });
    expect(loaded.ap2!.departments.tomato).toMatchObject({ quality: 1, staff: 0, speed: 1 });
  });

  it('refuse each other between Flight/AP1 and AP2 builds without touching the original', () => {
    const flightText = JSON.stringify(
      new GameEngine(createInitialState(), { ap1: true }).snapshot(),
    );
    const ap2Text = JSON.stringify(market().engine.snapshot());
    // A Flight/AP1 build finds an AP2 save.
    const flightStore = memoryStore(ap2Text);
    const flight = new SaveSystem(flightStore);
    const fresh = flight.load();
    expect(flight.status).toBe('invalid');
    expect(fresh.version).toBe(2);
    expect(fresh.ap2).toBeUndefined();
    expect(flight.save(fresh)).toBe(false);
    expect(flightStore.values.get('save')).toBe(ap2Text);
    expect(() => flight.previewImport(ap2Text)).toThrow('This backup version is not supported');
    // The AP2 build finds a Flight/AP1 save.
    const ap2Store = memoryStore(flightText);
    const ap2 = new SaveSystem(ap2Store, 'ap2');
    const start = ap2.load();
    expect(ap2.status).toBe('invalid');
    expect(start).toMatchObject({ version: 3, economy: 'ap2' });
    expect(ap2.save(start)).toBe(false);
    expect(ap2Store.values.get('save')).toBe(flightText);
    expect(() => ap2.previewImport(flightText)).toThrow(
      'This backup is from a market without departments',
    );
    expect(ap2.restore(flightText)).toBe(false);
    expect(ap2Store.values.get('save')).toBe(flightText);
    // A save from a later curve revision is not loaded either.
    const later = JSON.parse(ap2Text) as Record<string, unknown>;
    later.economyRevision = ECONOMY_REVISION + 1;
    expect(validateSave(later, 'ap2')).toBeNull();
    expect(validateSave(JSON.parse(ap2Text), 'flight')).toBeNull();
    expect(validateSave(JSON.parse(flightText), 'ap2')).toBeNull();
  });

  it('start a missing AP2 save as a fresh AP2 market and import AP2 backups', () => {
    const store = memoryStore();
    const system = new SaveSystem(store, 'ap2');
    const state = system.load();
    expect(state).toMatchObject({ version: 3, economy: 'ap2' });
    const engine = new GameEngine(state, { economy: 'ap2' });
    engine.state.ap2!.departments.tomato.quality = 12;
    const backup = system.export(engine.snapshot());
    expect(system.previewImport(backup).ap2!.departments.tomato.quality).toBe(12);
  });
});

describe('AP2 goals', () => {
  it('replace the Premium brand goals; Flight Edition and AP1 keep theirs', () => {
    const ap2Ids = AP2_BUSINESS_MILESTONES.map((m) => m.id);
    expect(ap2Ids.some((id) => id.startsWith('brand-'))).toBe(false);
    expect(new Set(ap2Ids).size).toBe(ap2Ids.length);
    expect(BUSINESS_MILESTONES.filter((m) => m.id.startsWith('brand-'))).toHaveLength(5);
    expect(businessMilestones(createInitialState())).toBe(BUSINESS_MILESTONES);
    expect(businessMilestones(createInitialState('ap2'))).toBe(AP2_BUSINESS_MILESTONES);
    for (const m of AP2_BUSINESS_MILESTONES) {
      expect(Number.isSafeInteger(m.rewardMoney)).toBe(true);
      expect(m.progress(createInitialState())).toBe(
        m.id.startsWith('ap2-') ? 0 : m.progress(createInitialState()),
      );
    }
  });

  it('can be claimed once in an AP2 market and not in a Flight market', () => {
    const { engine, state } = market();
    state.ap2!.departments.corn.quality = 10;
    const goal = AP2_BUSINESS_MILESTONES.find((m) => m.id === 'ap2-quality-10')!;
    expect(engine.career.claimMilestone('ap2-quality-10')).toBe(true);
    expect(state.money).toBe(goal.rewardMoney);
    expect(engine.career.claimMilestone('ap2-quality-10')).toBe(false);
    const flight = new GameEngine();
    expect(flight.career.claimMilestone('ap2-quality-10')).toBe(false);
  });

  it('count booked sales for sales goals, never goal rewards (D11 feedback check)', () => {
    const { engine, state } = market();
    const million = AP2_BUSINESS_MILESTONES.find((m) => m.id === 'ap2-earned-1000000')!;
    state.ap2!.departments.tomato.quality = 100;
    expect(engine.economy.deposit('store', 999_000)).toBe(true);
    expect(engine.career.claimMilestone('ap2-quality-100')).toBe(true);
    expect(engine.career.claimMilestone('ap2-quality-10')).toBe(true);
    // Rewards are money and count as earned, but not as sales.
    expect(state.totalEarned).toBeGreaterThan(1_000_000);
    expect(ap2BookedSales(state)).toBe(999_000);
    expect(million.progress(state)).toBeLessThan(1);
    expect(engine.career.claimMilestone(million.id)).toBe(false);
    expect(engine.economy.deposit('store', 1000)).toBe(true);
    expect(million.progress(state)).toBe(1);
    // Claiming the sales goal pays its reward and leaves the sales where they were.
    expect(engine.career.claimMilestone(million.id)).toBe(true);
    expect(ap2BookedSales(state)).toBe(1_000_000);
    // Every reward is a fixed amount: it does not grow with the market that reaches it.
    const reward = million.rewardMoney;
    state.ap2!.bookedSales *= 1000;
    expect(million.rewardMoney).toBe(reward);
  });

  it('point the goal card at a department stand, never at Premium brand', () => {
    const { state } = market();
    state.totalServed = 400;
    Object.assign(state.upgrades, {
      tomatoPlots: 1,
      cashier: 1,
      helpers: 1,
      expansion: 1,
      pasteMachine: 1,
    });
    applyUpgradeEffects(state);
    state.career.claimed = AP2_BUSINESS_MILESTONES.map((m) => m.id);
    const goal = nextBusinessGoal(state);
    expect(goal.upgrade).not.toBe('brand');
    expect(goal.title).toMatch(/^Develop the /);
    expect(DEPARTMENTS.map((d) => standSpot(state, d.products[0]))).toContainEqual(goal.target);
  });
});

describe('AP2 booked sales (B1: Ap2State.bookedSales)', () => {
  it('rise exactly once for a paid order, by its basket and tip', () => {
    const { engine, state } = market();
    const price = salePrice(state, productById('egg')!);
    state.upgrades.cashier = 1;
    state.cashier = true;
    state.customers = [
      {
        ...shopper(state, 1, 'egg', 0),
        ...queueSlot(state, 0),
        state: 'QUEUEING',
        basket: { ...emptyItems(), egg: 2 },
        queueOrder: 1,
      },
    ];
    for (let t = 0; t < 20_000 && !state.totalServed; t += 50) engine.update(50);
    expect(state.totalServed).toBe(1);
    const paid = 2 * price + Math.ceil(2 * price * 0.5);
    expect(state.ap2!.bookedSales).toBe(paid);
    // The shopper leaves; nothing books the same order again.
    for (let t = 0; t < 10_000; t += 50) engine.update(50);
    expect(state.totalServed).toBe(1);
    expect(state.ap2!.bookedSales).toBe(paid);
    expect(state.totalEarned).toBe(paid);
  });

  it('count checkout 2 and the drive-through, and nothing for a refused booking', () => {
    const { engine, state } = market();
    // Closed cash points and invalid amounts book nothing.
    expect(engine.economy.deposit('second', 100)).toBe(false);
    expect(engine.economy.deposit('drive', 100)).toBe(false);
    expect(engine.economy.deposit('store', 0)).toBe(false);
    expect(engine.economy.deposit('store', 1.5)).toBe(false);
    expect(state.ap2!.bookedSales).toBe(0);
    state.upgrades.secondCashier = 1;
    state.upgrades.driveThrough = 1;
    expect(engine.economy.deposit('store', 30, 10)).toBe(true);
    expect(engine.economy.deposit('second', 100, 20)).toBe(true);
    expect(engine.economy.deposit('drive', 50)).toBe(true);
    expect(state.ap2!.bookedSales).toBe(180);
    expect(state.totalEarned).toBe(180);
    // A booking past the safe-integer limit is refused whole: no cash, no total, no sales.
    state.ap2!.bookedSales = Number.MAX_SAFE_INTEGER - 100;
    expect(engine.economy.deposit('store', 101)).toBe(false);
    expect(state.ap2!.bookedSales).toBe(Number.MAX_SAFE_INTEGER - 100);
    expect(state.cashStacks.store.amount).toBe(30);
    expect(state.totalEarned).toBe(180);
    expect(engine.economy.deposit('store', 100)).toBe(true);
    expect(state.ap2!.bookedSales).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('ignore chapter, department and contract rewards, cash pickups and other money', () => {
    const { engine, state } = market();
    const reward = (id: string) => AP2_BUSINESS_MILESTONES.find((m) => m.id === id)!.rewardMoney;
    expect(engine.economy.deposit('store', 300)).toBe(true);
    // Chapter goals every market shares.
    state.totalServed = 10;
    expect(engine.career.claimMilestone('first-sale')).toBe(true);
    expect(engine.career.claimMilestone('ten-orders')).toBe(true);
    expect(state.ap2!.bookedSales).toBe(300);
    // A department goal.
    state.ap2!.departments.corn.quality = 10;
    expect(engine.career.claimMilestone('ap2-quality-10')).toBe(true);
    expect(state.ap2!.bookedSales).toBe(300);
    // A contract.
    expect(engine.career.acceptContract('variety')).toBe(true);
    const contract = state.career.contract!;
    for (const p of PRODUCTS)
      state.career.sold[p.id] = contract.baseline[p.id] + contract.goals[p.id];
    expect(engine.career.claimContract()).toBe(true);
    expect(contract.rewardMoney).toBeGreaterThan(0);
    expect(state.ap2!.bookedSales).toBe(300);
    // Cash pickups, the vault, recovered money and spending.
    expect(engine.economy.collect('store')).toBe(300);
    state.office.vault = 500;
    expect(engine.economy.collectVault()).toBe(500);
    expect(engine.economy.recover(70)).toBe(true);
    expect(engine.economy.spend(100)).toBe(true);
    expect(state.ap2!.bookedSales).toBe(300);
    expect(ap2BookedSales(state)).toBe(300);
    expect(state.totalEarned).toBe(
      300 +
        reward('first-sale') +
        reward('ten-orders') +
        reward('ap2-quality-10') +
        contract.rewardMoney,
    );
    // Flight Edition and AP1 markets have no counter.
    const flight = new GameEngine();
    expect(flight.economy.deposit('store', 40)).toBe(true);
    expect(flight.state.ap2).toBeUndefined();
    expect(ap2BookedSales(flight.state)).toBe(0);
  });

  it('keep the counter through save, load and backup import', () => {
    const { engine } = market();
    expect(engine.economy.deposit('store', 4_321, 21)).toBe(true);
    const store = memoryStore();
    const system = new SaveSystem(store, 'ap2');
    expect(system.save(engine.snapshot())).toBe(true);
    const raw = JSON.parse(store.values.get('save')!) as GameState;
    expect(raw.ap2!.bookedSales).toBe(4_321);
    const again = new GameEngine(new SaveSystem(store, 'ap2').load(), { economy: 'ap2' });
    expect(again.state.ap2!.bookedSales).toBe(4_321);
    expect(again.economy.deposit('store', 9)).toBe(true);
    expect(again.state.ap2!.bookedSales).toBe(4_330);
    const backup = system.export(again.snapshot());
    expect(system.previewImport(backup).ap2!.bookedSales).toBe(4_330);
    const other = memoryStore();
    const importer = new SaveSystem(other, 'ap2');
    expect(importer.restore(backup)).toBe(true);
    expect(new SaveSystem(other, 'ap2').load().ap2!.bookedSales).toBe(4_330);
  });

  it('start an AP2 test save from before the counter at 0 and change no balance', () => {
    const { engine, state } = market();
    const million = AP2_BUSINESS_MILESTONES.find((m) => m.id === 'ap2-earned-1000000')!;
    expect(engine.economy.deposit('store', 2_000)).toBe(true);
    state.ap2!.departments.corn.quality = 10;
    expect(engine.career.claimMilestone('ap2-quality-10')).toBe(true);
    state.money = 1_234;
    const raw = JSON.parse(JSON.stringify(engine.snapshot())) as {
      ap2: Record<string, unknown>;
    };
    delete raw.ap2.bookedSales;
    const loaded = validateSave(raw, 'ap2')!;
    expect(loaded.ap2!.bookedSales).toBe(0);
    expect(million.progress(loaded)).toBe(0);
    expect(loaded.money).toBe(1_234);
    expect(loaded.totalEarned).toBe(state.totalEarned);
    expect(loaded.cashStacks.store.amount).toBe(2_000);
    expect(loaded.career.claimed).toContain('ap2-quality-10');
    // An edited counter never exceeds everything earned and is never negative or fractional.
    for (const [value, expected] of [
      [1e15, state.totalEarned],
      [-5, 0],
      ['x', 0],
      [12.7, 12],
    ] as const) {
      raw.ap2.bookedSales = value;
      expect(validateSave(raw, 'ap2')!.ap2!.bookedSales).toBe(expected);
    }
  });

  it('let SaveSystem.save refuse a market of the other economy before writing anything', () => {
    const ap2State = market().engine.snapshot();
    const flightState = new GameEngine(createInitialState(), { ap1: true }).snapshot();
    for (const [economy, own, foreign] of [
      ['flight', flightState, ap2State],
      ['ap2', ap2State, flightState],
    ] as const) {
      const store = memoryStore();
      const system = economy === 'ap2' ? new SaveSystem(store, 'ap2') : new SaveSystem(store);
      expect(system.save(foreign)).toBe(false);
      expect(system.status).toBe('invalid');
      expect(store.values.size).toBe(0);
      expect(system.save(own)).toBe(true);
      expect(system.save(own)).toBe(true);
      const written = new Map(store.values);
      expect(system.save(foreign)).toBe(false);
      expect(store.values).toEqual(written);
    }
    // A Flight market with an empty `ap2` key is still a Flight market; an AP2 market without
    // its departments is not an AP2 market.
    expect(new SaveSystem(memoryStore()).save({ ...flightState, ap2: undefined })).toBe(true);
    expect(new SaveSystem(memoryStore(), 'ap2').save({ ...ap2State, ap2: undefined })).toBe(false);
    const mixed = JSON.parse(JSON.stringify(flightState)) as Record<string, unknown>;
    mixed.ap2 = JSON.parse(JSON.stringify(ap2State.ap2)) as unknown;
    expect(validateSave(mixed, 'flight')).toBeNull();
    expect(new SaveSystem(memoryStore()).save(mixed as unknown as GameState)).toBe(false);
  });
});

describe('Income per minute (D9 data basis)', () => {
  it('counts booked sales and tips of the last 60 s of game time, not rewards', () => {
    const { engine, state } = market();
    const start = engine.getIncomeRate();
    expect(start).toMatchObject({ perMinute: 0, measuredMs: 0, windowMs: INCOME_WINDOW_MS });
    state.elapsed += 10_000;
    engine.economy.deposit('store', 120, 40);
    engine.economy.earn(5_000);
    state.elapsed += 20_000;
    engine.economy.deposit('store', 30);
    expect(engine.getIncomeRate()).toEqual({
      perMinute: 150,
      tipsPerMinute: 40,
      ordersPerMinute: 2,
      measuredMs: 30_000,
      windowMs: INCOME_WINDOW_MS,
    });
    state.elapsed += 40_000;
    expect(engine.getIncomeRate()).toMatchObject({ perMinute: 30, measuredMs: 60_000 });
    state.elapsed += 20_000;
    expect(engine.getIncomeRate().perMinute).toBe(0);
  });
});
