/**
 * AP4E customer patience (docs/AP4EF_PLAYTEST_POLISH.md BAL-01) on the real engine: a stand
 * budget and a checkout budget per visit, no patience while walking, served, scanned or paying,
 * a real walkout that returns the goods, releases the stand slot and line place, books nothing
 * and keeps the bay until departure, waits that survive save and load, and the read-only view
 * with its warning. Flight Edition, AP1 and AP2 keep the single 120 s budget.
 */
import { describe, expect, it } from 'vitest';
import { AP4_ECONOMY } from '../src/game/data/ap4Economy';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { shopperSpot } from '../src/game/data/layout';
import { PRODUCTS, emptyItems } from '../src/game/data/products';
import { GameEngine } from '../src/game/systems/GameEngine';
import { CUSTOMER_PATIENCE_MS } from '../src/game/systems/PatienceSystem';
import { createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import type { CustomerData, GameEvent, GameState, ProductId } from '../src/game/types';

const { standMs, checkoutMs, warningShare } = AP4_ECONOMY.patience;
const away = { ...GAME_CONFIG.cashierSpot, y: GAME_CONFIG.cashierSpot.y + 200 };

function ap4Market(): GameEngine {
  const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
  engine.state.player = { ...away };
  engine.drainEvents();
  return engine;
}

function atStand(state: GameState, id: number, need = 2, product: ProductId = 'tomato') {
  const customer: CustomerData = {
    id,
    ...shopperSpot(state, product, id - 1),
    state: 'WAITING_FOR_PRODUCT',
    targetProduct: product,
    targetQuantity: need,
    basketCapacity: Math.max(2, need),
    basket: emptyItems(),
    color: 0xffffff,
    waitTime: 0,
    path: [],
  };
  return customer;
}

function inLine(id: number, overrides: Partial<CustomerData> = {}): CustomerData {
  return {
    id,
    ...GAME_CONFIG.queueStart,
    state: 'QUEUEING',
    targetProduct: 'tomato',
    targetQuantity: 2,
    basket: { ...emptyItems(), tomato: 2 },
    color: 0xffffff,
    waitTime: 0,
    path: [],
    queueOrder: id,
    ...overrides,
  };
}

const step = (engine: GameEngine, ms: number) => {
  for (let t = 0; t < ms; t += 50) engine.patience.update(50);
};
const walkouts = (events: GameEvent[]) => events.filter((event) => event.walkout);

/** Every good of each product somewhere in an AP4 market. */
function goods(state: GameState): Record<ProductId, number> {
  const total = { ...emptyItems() };
  for (const { id } of PRODUCTS)
    total[id] =
      (state.supply?.stock[id] ?? 0) +
      state.shelves[id] +
      state.returnedStock[id] +
      state.inventory[id] +
      state.workers.reduce((sum, worker) => sum + worker.basket[id], 0) +
      state.customers.reduce((sum, customer) => sum + customer.basket[id], 0);
  return total;
}

describe('AP4E patience budgets', () => {
  it('candidate budgets: 45 s at the stand, 60 s at checkout, warning at a third', () => {
    expect(standMs).toBe(45_000);
    expect(checkoutMs).toBe(60_000);
    expect(warningShare).toBeCloseTo(1 / 3, 12);
    expect(standMs).toBeLessThan(CUSTOMER_PATIENCE_MS);
  });

  it('an empty stand: the shopper walks out after the stand budget, cause stock', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.shelves.tomato = 0;
    state.customers = [atStand(state, 1)];
    step(engine, standMs - 50);
    expect(state.customers[0].state).toBe('WAITING_FOR_PRODUCT');
    expect(state.totalWalkouts).toBe(0);
    step(engine, 50);
    expect(state.customers[0]).toMatchObject({ state: 'LEAVING', unhappy: true });
    expect(state.totalWalkouts).toBe(1);
    expect(walkouts(engine.drainEvents())).toEqual([
      expect.objectContaining({
        type: 'notice',
        walkout: { customerId: 1, phase: 'stand', cause: 'stock', waitedMs: standMs },
      }),
    ]);
    expect(state.customers[0].path.length).toBeGreaterThan(0);
  });

  it('a stocked stand without a free seller: cause seller', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.shelves.tomato = 10;
    state.customers = [atStand(state, 1)];
    expect(engine.getPatienceView()!.customers[0]).toMatchObject({
      phase: 'stand',
      waiting: true,
      cause: 'seller',
    });
    step(engine, standMs);
    expect(walkouts(engine.drainEvents())[0].walkout).toMatchObject({
      phase: 'stand',
      cause: 'seller',
    });
  });

  it('being served at a stand uses no patience; waiting behind a served shopper does', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.shelves.tomato = 40;
    state.ap2!.departments.tomato.staff = 1;
    state.customers = [atStand(state, 1, 12), atStand(state, 2, 2)];
    for (let t = 0; t < 4_000; t += 50) {
      engine.departments.update(50);
      engine.patience.update(50);
    }
    expect(state.customers[0].waited?.stand ?? 0).toBe(0);
    expect(state.customers[1].waited?.stand).toBeCloseTo(4_000, 6);
    const view = engine.getPatienceView()!.customers;
    expect(view[0]).toMatchObject({ waiting: false, cause: null, phase: 'stand' });
    expect(view[1]).toMatchObject({ waiting: true, cause: 'seller' });
  });

  it('walking and paying use no patience', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.shelves.tomato = 0;
    const walking = { ...atStand(state, 1), path: [{ x: 100, y: 100 }] };
    const toShelf = { ...atStand(state, 2), state: 'MOVING_TO_SHELF' as const, path: [away] };
    const toCheckout = inLine(3, { state: 'MOVING_TO_CHECKOUT', path: [away] });
    const stepping = inLine(4, { path: [away] });
    const paying = inLine(5, { state: 'PAYING' });
    const lanePaying = inLine(6, { state: 'SECOND_PAYING', lane: 2 });
    state.customers = [walking, toShelf, toCheckout, stepping, paying, lanePaying];
    step(engine, 2 * checkoutMs);
    for (const customer of state.customers) {
      expect(customer.state).not.toBe('LEAVING');
      expect(customer.waited ?? { stand: 0, checkout: 0 }).toEqual({ stand: 0, checkout: 0 });
    }
    expect(engine.getPatienceView()!.customers.every((entry) => !entry.waiting)).toBe(true);
    expect(state.totalWalkouts).toBe(0);
  });

  it('a line without a working lane: checkout budget, goods back to the stand, nothing booked', () => {
    const engine = ap4Market();
    const { state } = engine;
    expect(state.cashier).toBe(false);
    state.shelves.tomato = 3;
    const before = goods({ ...state, customers: [inLine(900)] });
    state.customers = [inLine(900)];
    for (let t = 0; t < checkoutMs; t += 50) engine.update(50, { x: 0, y: 0 });
    const customer = state.customers.find((entry) => entry.id === 900)!;
    expect(customer).toMatchObject({ state: 'LEAVING', unhappy: true, basket: emptyItems() });
    expect(customer.lane).toBeUndefined();
    const events = walkouts(engine.drainEvents()).filter(
      (event) => event.walkout!.customerId === 900,
    );
    expect(events[0].walkout).toEqual({
      customerId: 900,
      phase: 'checkout',
      cause: 'checkout',
      waitedMs: checkoutMs,
    });
    expect(state.shelves.tomato + state.returnedStock.tomato).toBe(5);
    expect(state.money).toBe(0);
    expect(state.totalServed).toBe(0);
    expect(state.totalEarned).toBe(0);
    expect(Object.values(state.cashStacks).every((stack) => stack.amount === 0)).toBe(true);
    // Shoppers that arrived meanwhile only add their own goods (none yet).
    const after = goods(state);
    expect(after.tomato).toBe(before.tomato);
  });

  it('a shopper whose order is scanned uses no checkout patience', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.cashier = true;
    state.upgrades.cashier = 1;
    state.customers = [
      inLine(1, { basket: { ...emptyItems(), tomato: 12 }, basketCapacity: 12 }),
      inLine(2, { ...GAME_CONFIG.queueStart, y: GAME_CONFIG.queueStart.y + 40 }),
    ];
    for (let t = 0; t < 1_000; t += 50) {
      engine.checkout.update(50);
      engine.patience.update(50);
    }
    expect(engine.checkout.scanned()).toEqual(new Set([1]));
    expect(state.customers[0].waited?.checkout ?? 0).toBe(0);
    expect(state.customers[1].waited?.checkout).toBeGreaterThan(0);
  });

  it('each budget adds up over its phase: a second stand does not refill it', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.shelves.tomato = 0;
    const customer = atStand(state, 1);
    customer.waited = { stand: standMs - 1_000, checkout: 0 };
    state.customers = [customer];
    step(engine, 1_000);
    expect(customer.state).toBe('LEAVING');
    // The checkout budget is separate: a shopper that used its stand budget still queues.
    const queued = inLine(2, { waited: { stand: standMs - 50, checkout: 0 } });
    state.customers = [queued];
    step(engine, 2_000);
    expect(queued.state).toBe('QUEUEING');
    expect(queued.waited).toEqual({ stand: standMs - 50, checkout: 2_000 });
  });

  it('a fully served shopper waiting to join a line uses the checkout budget', () => {
    const engine = ap4Market();
    const { state } = engine;
    const done = { ...atStand(state, 1, 2), basket: { ...emptyItems(), tomato: 2 } };
    state.customers = [done];
    step(engine, 1_000);
    expect(done.waited).toEqual({ stand: 0, checkout: 1_000 });
    expect(engine.getPatienceView()!.customers[0]).toMatchObject({
      phase: 'checkout',
      cause: 'checkout',
    });
  });
});

describe('AP4E walkout cleanup', () => {
  it('releases the stand slot and keeps the bay until the shopper has left', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.shelves.tomato = 0;
    state.ap2!.departments.tomato.staff = 1;
    const customer = { ...atStand(state, 1), bay: 0 };
    customer.waited = { stand: standMs - 100, checkout: 0 };
    state.customers = [customer];
    engine.departments.update(50);
    expect(state.ap2!.departments.tomato.services.tomato).toEqual([
      expect.objectContaining({ customerId: 1 }),
    ]);
    engine.update(50, { x: 0, y: 0 });
    engine.update(50, { x: 0, y: 0 });
    expect(customer.state).toBe('LEAVING');
    engine.update(50, { x: 0, y: 0 });
    expect(state.ap2!.departments.tomato.services.tomato ?? []).toEqual([]);
    // Still in the market with its bay until its route out ends.
    expect(state.customers).toContain(customer);
    expect(customer.bay).toBe(0);
    for (let t = 0; t < 120_000 && state.customers.includes(customer); t += 50)
      engine.update(50, { x: 0, y: 0 });
    expect(state.customers).not.toContain(customer);
    const departures = engine
      .getParkingView()!
      .transitions.filter((entry) => entry.kind === 'depart' && entry.visitId === 1);
    expect(departures).toEqual([expect.objectContaining({ bay: 0 })]);
    expect(state.totalWalkouts).toBe(1);
  });

  it('a walkout from a lane leaves the lane and the next shopper moves up', () => {
    const engine = ap4Market();
    const { state } = engine;
    const leaving = inLine(1, { state: 'SECOND_QUEUEING', lane: 2 });
    leaving.waited = { stand: 0, checkout: checkoutMs - 50 };
    state.customers = [leaving];
    step(engine, 50);
    expect(leaving.state).toBe('LEAVING');
    expect(leaving.lane).toBeUndefined();
    expect(state.returnedStock.tomato + state.shelves.tomato).toBe(2);
  });
});

describe('AP4E patience in saves', () => {
  it('waits survive save and load, clamped to the budgets', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.shelves.tomato = 0;
    state.customers = [
      { ...atStand(state, 1), waited: { stand: 12_345, checkout: 678 } },
      inLine(2, { waited: { stand: 999_999, checkout: -5 } }),
    ];
    const loaded = validateSave(JSON.parse(JSON.stringify(engine.snapshot())), 'ap4')!;
    expect(loaded.customers[0].waited).toEqual({ stand: 12_345, checkout: 678 });
    expect(loaded.customers[1].waited).toEqual({ stand: standMs, checkout: 0 });
    const restored = new GameEngine(loaded, { economy: 'ap4' });
    restored.state.player = { ...away };
    for (let t = 0; t < standMs - 12_345 - 50; t += 50) restored.patience.update(50);
    expect(restored.state.customers[0].state).toBe('WAITING_FOR_PRODUCT');
    restored.patience.update(50);
    expect(restored.state.customers[0].state).toBe('LEAVING');
  });

  it('an AP4 save from before AP4E starts with fresh budgets', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.customers = [inLine(1, { patienceElapsed: 100_000, checkoutWaitElapsed: 100_000 })];
    const loaded = validateSave(JSON.parse(JSON.stringify(engine.snapshot())), 'ap4')!;
    expect(loaded.customers[0].waited).toBeUndefined();
    const restored = new GameEngine(loaded, { economy: 'ap4' });
    restored.patience.update(50);
    expect(restored.state.customers[0]).toMatchObject({
      state: 'QUEUEING',
      waited: { stand: 0, checkout: 50 },
    });
  });
});

describe('AP4E patience view', () => {
  it('reports each shopper with its budget, use and a warning in the last third', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.shelves.tomato = 0;
    state.customers = [atStand(state, 1)];
    step(engine, 29_000);
    expect(engine.getPatienceView()).toEqual({
      standLimitMs: standMs,
      checkoutLimitMs: checkoutMs,
      warningShare,
      customers: [
        {
          customerId: 1,
          phase: 'stand',
          waiting: true,
          cause: 'stock',
          waitedMs: 29_000,
          limitMs: standMs,
          remaining: (standMs - 29_000) / standMs,
          warning: false,
        },
      ],
    });
    step(engine, 1_000);
    expect(engine.getPatienceView()!.customers[0]).toMatchObject({ warning: true });
    // Served shoppers show no warning, whatever is left.
    state.shelves.tomato = 10;
    state.ap2!.departments.tomato.staff = 1;
    engine.departments.update(50);
    expect(engine.getPatienceView()!.customers[0]).toMatchObject({
      waiting: false,
      warning: false,
      waitedMs: 30_000,
    });
  });

  it('leaving shoppers are not listed; the view changes nothing', () => {
    const engine = ap4Market();
    const { state } = engine;
    state.customers = [inLine(1, { state: 'LEAVING', path: [away] }), inLine(2)];
    const before = JSON.stringify(engine.snapshot());
    expect(engine.getPatienceView()!.customers.map((entry) => entry.customerId)).toEqual([2]);
    expect(JSON.stringify(engine.snapshot())).toBe(before);
  });
});

describe('patience outside AP4 is unchanged', () => {
  it.each([
    ['Flight Edition', () => new GameEngine()],
    ['AP1', () => new GameEngine(createInitialState(), { ap1: true })],
    ['AP2', () => new GameEngine(createInitialState('ap2'), { economy: 'ap2' })],
  ])('%s: one 120 s budget, no AP4 waits, no view', (_, make) => {
    const engine = make();
    engine.state.customers = [inLine(1)];
    engine.patience.update(CUSTOMER_PATIENCE_MS - 50);
    expect(engine.state.customers[0]).toMatchObject({
      state: 'QUEUEING',
      patienceElapsed: CUSTOMER_PATIENCE_MS - 50,
    });
    expect(engine.state.customers[0].waited).toBeUndefined();
    expect(engine.getPatienceView()).toBeNull();
    engine.patience.update(50);
    expect(engine.state.customers[0].state).toBe('LEAVING');
    expect(engine.drainEvents().some((event) => event.walkout)).toBe(false);
  });
});
