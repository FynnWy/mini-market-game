import { describe, expect, it } from 'vitest';
import {
  AP1_ENGAGEMENT,
  DEPARTMENT_CONFIG,
  departmentServicePosition,
  qualityPriceMultiplier,
} from '../src/game/data/departments';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { emptyItems, productById } from '../src/game/data/products';
import { customerShelfSpot } from '../src/game/data/standSpots';
import { cartCapacity, checkoutDuration, salePrice } from '../src/game/data/upgrades';
import { baseSpawnInterval, shoppersPerStand } from '../src/game/systems/CustomerSystem';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import { helperCapacity } from '../src/game/systems/WorkerSystem';
import type { CustomerData, GameState } from '../src/game/types';

const tomato = productById('tomato')!;
const away = { x: 1100, y: 1020 };

function shopper(id: number, index: number, need = 2): CustomerData {
  return {
    id,
    ...customerShelfSpot(tomato, index),
    state: 'WAITING_FOR_PRODUCT',
    targetProduct: 'tomato',
    targetQuantity: need,
    basketCapacity: 2,
    basket: emptyItems(),
    color: 0xffffff,
    waitTime: 0,
    path: [],
  };
}

/** An AP1 engine with shoppers already waiting at the tomato stand and the player away. */
function stand(options: { shoppers?: number; stock?: number; staff?: number } = {}) {
  const engine = new GameEngine(createInitialState(), { ap1: true });
  const { state } = engine;
  state.player = { ...away };
  state.customers = Array.from({ length: options.shoppers ?? 1 }, (_, i) => shopper(i + 1, i));
  state.shelves.tomato = options.stock ?? 12;
  state.departments.tomato.staff = options.staff ?? 0;
  return { engine, state };
}

const serve = (engine: GameEngine, ms: number) => {
  for (let t = 0; t < ms; t += 50) engine.departments.update(50);
};

describe('AP1 department gate', () => {
  it('keeps the Flight Edition untouched while the gate is off', () => {
    const engine = new GameEngine();
    const { state } = engine;
    expect(state.features).toBeUndefined();
    expect(engine.getDepartmentViews()).toEqual([]);
    state.money = 10_000;
    expect(engine.purchaseDepartmentUpgrade('tomato', 'staff')).toEqual({
      ok: false,
      reason: 'The department prototype is off',
    });
    expect(state.money).toBe(10_000);
    expect(cartCapacity(state)).toBe(GAME_CONFIG.customerStartCarts);
    expect(baseSpawnInterval(state)).toBe(GAME_CONFIG.customerSpawnInterval);
    expect(shoppersPerStand(state)).toBe(3);
    expect(helperCapacity(state)).toBe(2);
    expect(salePrice(state, tomato)).toBe(5);
    expect(state.shelfCapacities.tomato).toBe(12);
    // Shoppers still serve themselves at the tomato shelf.
    state.customers = [shopper(1, 0)];
    state.shelves.tomato = 5;
    engine.customers.update(50);
    expect(state.customers[0].basket.tomato).toBe(2);
    expect(state.shelves.tomato).toBe(3);
  });

  it('turns on active demand only for the engine that asked for it', () => {
    const state = createInitialState();
    new GameEngine(state, { ap1: true });
    expect(state.features).toEqual({ ap1: true });
    expect(cartCapacity(state)).toBe(AP1_ENGAGEMENT.startCarts);
    state.upgrades.expansion = 2;
    state.upgrades.carts = 1;
    expect(cartCapacity(state)).toBe(AP1_ENGAGEMENT.startCarts + 2 * 2 + 1);
    expect(baseSpawnInterval(state)).toBe(AP1_ENGAGEMENT.spawnIntervalMs);
    expect(helperCapacity(state)).toBe(2 + AP1_ENGAGEMENT.helperExtraCapacity);
    // A later engine without the option restores Flight Edition behaviour on the same state.
    new GameEngine(state);
    expect(state.features).toBeUndefined();
    expect(cartCapacity(state)).toBe(GAME_CONFIG.customerStartCarts + 1);
  });
});

describe('AP1 tomato stand service', () => {
  it('does not serve without a seller or the player, and never without stock', () => {
    const { engine, state } = stand({ stock: 0 });
    serve(engine, 20_000);
    expect(state.customers[0].basket.tomato).toBe(0);
    expect(state.departments.tomato.services).toEqual([]);
    // Player present but the stand is empty: the slot waits, nothing is lost.
    state.player = departmentServicePosition();
    serve(engine, 5_000);
    expect(state.departments.tomato.services).toEqual([{ customerId: 1, progress: 0 }]);
    expect(engine.getDepartmentViews()[0]).toMatchObject({
      waitingCustomers: 1,
      activeServices: 0,
    });
    state.shelves.tomato = 1;
    serve(engine, DEPARTMENT_CONFIG.tomato.personalServiceMs);
    // Only the actual stock moves, once; the shopper still needs one more.
    expect(state.customers[0].basket.tomato).toBe(1);
    expect(state.shelves.tomato).toBe(0);
    expect(state.money).toBe(0);
    expect(state.totalEarned).toBe(0);
  });

  it('lets the player serve alone before the first hire at personal speed', () => {
    const { engine, state } = stand({ shoppers: 2 });
    state.player = departmentServicePosition();
    serve(engine, DEPARTMENT_CONFIG.tomato.personalServiceMs - 100);
    expect(state.customers[0].basket.tomato).toBe(0);
    serve(engine, 100);
    expect(state.customers[0].basket.tomato).toBe(2);
    expect(state.customers[1].basket.tomato).toBe(0);
    expect(state.shelves.tomato).toBe(10);
    // The player walks off mid-service: progress waits for them instead of resetting.
    serve(engine, 700);
    state.player = { ...away };
    serve(engine, 10_000);
    const paused = state.departments.tomato.services[0];
    expect(paused.customerId).toBe(2);
    expect(paused.progress).toBeCloseTo(700 / DEPARTMENT_CONFIG.tomato.personalServiceMs, 5);
    expect(state.customers[1].basket.tomato).toBe(0);
  });

  it('shows a paused service as waiting and resumes it when the player returns', () => {
    const { engine, state } = stand();
    const personal = DEPARTMENT_CONFIG.tomato.personalServiceMs;
    const view = () => engine.getDepartmentViews()[0];
    state.player = departmentServicePosition();
    serve(engine, 600);
    expect(view()).toMatchObject({ waitingCustomers: 0, activeServices: 1 });
    // The player leaves before the first hire: the slot stays with its progress but stops.
    // The shopper must still read as waiting, not as an empty stand (review finding).
    state.player = { ...away };
    serve(engine, 5_000);
    expect(state.departments.tomato.services).toHaveLength(1);
    expect(state.departments.tomato.services[0].customerId).toBe(1);
    expect(state.departments.tomato.services[0].progress).toBeCloseTo(600 / personal, 6);
    expect(view()).toMatchObject({ waitingCustomers: 1, activeServices: 0 });
    expect(state.customers[0].basket.tomato).toBe(0);
    expect(state.shelves.tomato).toBe(12);
    // Back at the stand, the service resumes from the kept progress, not from zero.
    state.player = departmentServicePosition();
    serve(engine, 50);
    expect(view()).toMatchObject({ waitingCustomers: 0, activeServices: 1 });
    serve(engine, personal - 600 - 100);
    expect(state.customers[0].basket.tomato).toBe(0);
    serve(engine, 50);
    // Stock moves into the basket exactly once; revenue still waits for the checkout.
    expect(state.customers[0].basket.tomato).toBe(2);
    expect(state.shelves.tomato).toBe(10);
    expect(state.departments.tomato.services).toEqual([]);
    expect(state.money).toBe(0);
    // Fully served but still at the stand (here: no gap to the checkout lane yet). That is no
    // stand demand, and further time moves nothing.
    serve(engine, 5_000);
    expect(state.customers[0].state).toBe('WAITING_FOR_PRODUCT');
    expect(view()).toMatchObject({ waitingCustomers: 0, activeServices: 0 });
    expect(state.customers[0].basket.tomato).toBe(2);
    expect(state.shelves.tomato).toBe(10);
  });

  it('shows staffed services without stock as waiting', () => {
    const { engine, state } = stand({ shoppers: 2, staff: 2, stock: 0 });
    serve(engine, 2_000);
    expect(state.departments.tomato.services).toHaveLength(2);
    expect(engine.getDepartmentViews()[0]).toMatchObject({
      stock: 0,
      waitingCustomers: 2,
      activeServices: 0,
    });
  });

  it('keeps a seller working on its own; personal help speeds it up without resetting it', () => {
    const { engine, state } = stand({ staff: 1 });
    const sellerMs = engine.getDepartmentViews()[0].serviceDurationMs;
    expect(sellerMs).toBe(DEPARTMENT_CONFIG.tomato.serviceMs);
    serve(engine, sellerMs / 2);
    const progress = state.departments.tomato.services[0].progress;
    expect(progress).toBeCloseTo(0.5, 2);
    // Arriving adds the personal rate on top of the seller.
    state.player = departmentServicePosition();
    serve(engine, 500);
    const helped = state.departments.tomato.services[0].progress;
    expect(helped - progress).toBeCloseTo(500 / sellerMs + 500 / 1500, 2);
    // Leaving keeps all progress; the seller simply continues.
    state.player = { ...away };
    serve(engine, 50);
    expect(state.departments.tomato.services[0].progress).toBeGreaterThan(helped);
    serve(engine, sellerMs);
    expect(state.customers[0].basket.tomato).toBe(2);
    expect(state.shelves.tomato).toBe(10);
  });

  it('serves shoppers in stable order, one slot each, with concurrent sellers', () => {
    const { engine, state } = stand({ shoppers: 4, staff: 2, stock: 3 });
    serve(engine, 50);
    expect(state.departments.tomato.services.map((service) => service.customerId)).toEqual([1, 2]);
    expect(engine.getDepartmentViews()[0]).toMatchObject({
      waitingCustomers: 2,
      activeServices: 2,
    });
    serve(engine, DEPARTMENT_CONFIG.tomato.serviceMs);
    // Three tomatoes for two baskets of two: the first gets 2, the second the last one.
    expect(state.customers.map((customer) => customer.basket.tomato)).toEqual([2, 1, 0, 0]);
    expect(state.shelves.tomato).toBe(0);
    // Each completed service moves stock once. Shopper 2 got the last tomato and needs a new
    // service for the rest; without stock the slots wait without progress.
    serve(engine, 20_000);
    expect(state.customers.map((customer) => customer.basket.tomato)).toEqual([2, 1, 0, 0]);
    expect(state.departments.tomato.services).toEqual([
      { customerId: 2, progress: 0 },
      { customerId: 3, progress: 0 },
    ]);
    state.shelves.tomato = 3;
    serve(engine, DEPARTMENT_CONFIG.tomato.serviceMs);
    expect(state.customers.map((customer) => customer.basket.tomato)).toEqual([2, 2, 2, 0]);
    const ids = state.departments.tomato.services.map((service) => service.customerId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('releases the slot when a shopper walks out, without moving stock', () => {
    const { engine, state } = stand({ staff: 1 });
    state.customers[0].patienceElapsed = 120_000 - 100;
    serve(engine, 1000);
    expect(state.departments.tomato.services).toHaveLength(1);
    engine.patience.update(200);
    expect(state.customers[0].state).toBe('LEAVING');
    serve(engine, 50);
    expect(state.departments.tomato.services).toEqual([]);
    expect(state.shelves.tomato).toBe(12);
  });

  it('hands served shoppers to checkout, which alone books revenue at the quality price', () => {
    const { engine, state } = stand({ staff: 1 });
    state.departments.tomato.quality = 10;
    const price = salePrice(state, tomato);
    expect(price).toBe(Math.round(5 * qualityPriceMultiplier(10)));
    expect(Number.isSafeInteger(price)).toBe(true);
    state.player = departmentServicePosition();
    let served = 0;
    for (let t = 0; t < 60_000 && !served; t += 50) {
      engine.update(50);
      served = state.totalServed;
      if (state.customers.find((c) => c.id === 1)?.state === 'QUEUEING')
        state.player = { ...GAME_CONFIG.cashierSpot };
    }
    expect(served).toBe(1);
    const sale = state.cashStacks.store.amount;
    // Personal checkout service still adds the existing tip.
    expect(sale).toBe(2 * price + Math.ceil(2 * price * 0.5));
    expect(state.totalEarned).toBe(sale);
  });
});

describe('AP1 department upgrades', () => {
  it('books each purchase once through the ledger and gates sellers by stage', () => {
    const { engine, state } = stand();
    state.money = 1_000_000;
    const before = engine.getDepartmentViews()[0];
    expect(before).toMatchObject({
      qualityLevel: 1,
      staffCount: 0,
      speedLevel: 1,
      developmentStage: 1,
      nextStageQuality: 10,
      maxStaff: 2,
      stockCapacity: 12,
      salePrice: 5,
    });
    const staffCost = before.upgrades.find((upgrade) => upgrade.kind === 'staff')!.cost!;
    expect(engine.purchaseDepartmentUpgrade('tomato', 'staff')).toEqual({ ok: true });
    expect(state.money).toBe(1_000_000 - staffCost);
    expect(engine.purchaseDepartmentUpgrade('tomato', 'staff')).toEqual({ ok: true });
    const capped = engine.purchaseDepartmentUpgrade('tomato', 'staff');
    expect(capped).toEqual({ ok: false, reason: 'Reach quality 10 to hire more sellers' });
    engine.drainEvents();
    for (let level = 1; level < 10; level++)
      expect(engine.purchaseDepartmentUpgrade('tomato', 'quality').ok).toBe(true);
    const events = engine.drainEvents().filter((event) => event.department);
    expect(events.at(-1)).toMatchObject({
      type: 'upgrade',
      department: { id: 'tomato', kind: 'quality', oldStage: 1, newStage: 2 },
    });
    const after = engine.getDepartmentViews()[0];
    expect(after).toMatchObject({ developmentStage: 2, maxStaff: 3, stockCapacity: 16 });
    expect(engine.purchaseDepartmentUpgrade('tomato', 'staff').ok).toBe(true);
    expect(engine.purchaseDepartmentUpgrade('tomato', 'speed').ok).toBe(true);
    expect(engine.getDepartmentViews()[0].serviceDurationMs).toBeLessThan(
      DEPARTMENT_CONFIG.tomato.serviceMs,
    );
    expect(Number.isSafeInteger(state.money)).toBe(true);
  });

  it('refuses unaffordable and maxed upgrades without changing anything', () => {
    const { engine, state } = stand();
    state.money = 10;
    const result = engine.purchaseDepartmentUpgrade('tomato', 'staff');
    expect(result).toEqual({ ok: false, reason: `Need $${60 - 10} more` });
    expect(state.departments.tomato.staff).toBe(0);
    expect(state.money).toBe(10);
    state.departments.tomato.speed = DEPARTMENT_CONFIG.tomato.upgrades.speed.maxLevel;
    state.money = 1e12;
    const speed = engine.getDepartmentViews()[0].upgrades.find((u) => u.kind === 'speed')!;
    expect(speed).toMatchObject({ cost: null, available: false, reason: 'Maximum level' });
    expect(engine.purchaseDepartmentUpgrade('tomato', 'speed').ok).toBe(false);
    expect(state.money).toBe(1e12);
  });
});

describe('AP1 checkout assistance', () => {
  function till(player: boolean) {
    const engine = new GameEngine(createInitialState(), { ap1: true });
    const { state } = engine;
    state.upgrades.cashier = 1;
    state.cashier = true;
    state.player = player ? { ...GAME_CONFIG.cashierSpot } : { ...away };
    state.customers = [
      {
        ...shopper(1, 0),
        ...GAME_CONFIG.queueStart,
        state: 'QUEUEING',
        basket: { ...emptyItems(), tomato: 2 },
        queueOrder: 1,
      },
    ];
    return { engine, state };
  }

  it('makes personal help at a staffed till faster and keeps the cashier progress when leaving', () => {
    const staffed = checkoutDuration(till(false).state);
    const helped = 1 / (1 / staffed + 1 / AP1_ENGAGEMENT.checkoutAssistMs);
    const { engine, state } = till(true);
    for (let t = 0; t < helped - 100; t += 50) engine.checkout.update(50);
    expect(state.totalServed).toBe(0);
    for (let t = 0; t < 200; t += 50) engine.checkout.update(50);
    expect(state.totalServed).toBe(1);
    // The existing tip for personal service stays.
    expect(state.cashStacks.store.amount).toBe(15);
    // Arrive, help, leave: the cashier continues from the shared progress.
    const second = till(true);
    for (let t = 0; t < 400; t += 50) second.engine.checkout.update(50);
    const progress = second.state.checkoutProgress;
    expect(progress).toBeGreaterThan(400);
    second.state.player = { ...away };
    second.engine.checkout.update(50);
    expect(second.state.checkoutProgress).toBe(progress + 50);
  });

  it('gives no speed-up without the gate', () => {
    const engine = new GameEngine();
    engine.state.upgrades.cashier = 1;
    engine.state.cashier = true;
    expect(engine.checkout.assistFactor(false)).toBe(1);
    engine.state.player = { ...GAME_CONFIG.cashierSpot };
    expect(engine.checkout.assistFactor(false)).toBe(1);
  });
});

describe('AP1 saves', () => {
  const roundTrip = (state: GameState) => validateSave(JSON.parse(JSON.stringify(state)))!;

  it('keeps levels and valid in-flight service, and drops invalid service', () => {
    const { engine, state } = stand({ shoppers: 2, staff: 1 });
    state.departments.tomato.quality = 12;
    state.departments.tomato.speed = 3;
    applyUpgradeEffects(state);
    state.shelves.tomato = 15;
    serve(engine, 1000);
    const progress = state.departments.tomato.services[0].progress;
    const restored = roundTrip(state);
    expect(restored.departments.tomato).toMatchObject({ quality: 12, speed: 3, staff: 1 });
    expect(restored.departments.tomato.services).toEqual([{ customerId: 1, progress }]);
    // Stage-2 stock above the base shelf survives the load.
    expect(restored.shelfCapacities.tomato).toBe(16);
    expect(restored.shelves.tomato).toBe(15);
    expect(restored.features).toBeUndefined();
    // A service whose shopper is gone is transient work: it resets, stock and baskets unchanged.
    const raw = JSON.parse(JSON.stringify(state));
    raw.departments.tomato.services = [
      { customerId: 99, progress: 0.5 },
      { customerId: 1, progress: 7 },
      { customerId: 1, progress: 0.2 },
    ];
    const cleaned = validateSave(raw)!;
    expect(cleaned.departments.tomato.services).toEqual([{ customerId: 1, progress: 1 }]);
    expect(cleaned.customers[0].basket.tomato).toBe(0);
  });

  it('gives old saves safe defaults and never buys anything on load', () => {
    const old = JSON.parse(JSON.stringify(createInitialState()));
    delete old.departments;
    old.money = 5000;
    const restored = validateSave(old)!;
    expect(restored.departments.tomato).toEqual({ quality: 1, staff: 0, speed: 1, services: [] });
    expect(restored.money).toBe(5000);
    const engine = new GameEngine(restored, { ap1: true });
    engine.update(1000);
    expect(restored.money).toBe(5000);
    expect(restored.departments.tomato.staff).toBe(0);
    // Invalid levels clamp instead of failing the whole save.
    const bad = JSON.parse(JSON.stringify(createInitialState()));
    bad.departments = { tomato: { quality: 'x', staff: 99, speed: -4 } };
    expect(validateSave(bad)!.departments.tomato).toMatchObject({ quality: 1, staff: 2, speed: 1 });
  });
});
