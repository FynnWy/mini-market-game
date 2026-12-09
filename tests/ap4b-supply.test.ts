/**
 * AP4B central supply and logistics workers (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §4–§5, §9
 * criterion 6) on the real engine: delivery by gap, the player's pick and return without any
 * back-and-forth, worker reservations, conservation of goods and no idle goods or deadlock.
 */
import { describe, expect, it } from 'vitest';
import { AP4_PICKS, AP4_RETURN_POINT } from '../src/game/data/ap4Layout';
import { PRODUCTS, emptyItems } from '../src/game/data/products';
import { deliveryRate, palletCapacity } from '../src/game/data/supplyEconomy';
import { GameEngine } from '../src/game/systems/GameEngine';
import { itemCount } from '../src/game/systems/InventorySystem';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { palletReserved } from '../src/game/systems/SupplySystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type { GameState, ProductId, UpgradeId } from '../src/game/types';
import { playAp2Market } from './sim/ap2/ap2Bot';

const still = { x: 0, y: 0 };
const ap4Engine = (upgrades: UpgradeId[] = []): GameEngine => {
  const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
  Object.assign(engine.state, { money: 1e12, xp: 1e9, totalServed: 100_000 });
  for (const id of upgrades) expect(engine.purchaseUpgrade(id), id).toBe(true);
  engine.state.money = 0;
  engine.drainEvents();
  return engine;
};
const tick = (engine: GameEngine, ms: number, input = still) => {
  for (let t = 0; t < ms; t += 50) engine.update(50, input);
};

/** Every good of each product somewhere in the market. */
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

describe('AP4B delivery', () => {
  it('starts with a full tomato pallet; a full pallet takes no delivery', () => {
    const engine = ap4Engine();
    const { state } = engine;
    expect(state.supply!.stock.tomato).toBe(palletCapacity(state, 'tomato'));
    expect(palletCapacity(state, 'tomato')).toBe(2 * state.shelfCapacities.tomato);
    tick(engine, 10_000);
    expect(state.supply!.stock.tomato).toBe(24);
    expect(state.supply!.delivered).toBe(0);
  });

  it('delivers R = 24 × listed × (1 + 0.1 × machineSpeed) per minute, shared by gap', () => {
    const engine = ap4Engine(['eggPlots']);
    const { state } = engine;
    expect(deliveryRate(state)).toBe(48);
    state.upgrades.machineSpeed = 5;
    expect(deliveryRate(state)).toBe(72);
    state.upgrades.machineSpeed = 0;
    // Gaps 20 (tomato) and 10 (egg): 15 s at 48/min bring 12 items, shared 8 : 4.
    state.supply!.stock.tomato = 4;
    state.supply!.stock.egg = palletCapacity(state, 'egg') - 10;
    const before = { ...state.supply!.stock };
    engine.supply.update(15_000);
    expect(state.supply!.stock.tomato - before.tomato).toBe(8);
    expect(state.supply!.stock.egg - before.egg).toBe(4);
    expect(state.supply!.delivered).toBe(12);
    // Unlisted products get nothing.
    expect(state.supply!.stock.corn).toBe(0);
  });

  it('keeps stock above capacity and pauses refill there; the share goes to the others', () => {
    const engine = ap4Engine(['eggPlots']);
    const { state } = engine;
    state.supply!.stock.tomato = 40;
    state.supply!.stock.egg = 0;
    engine.supply.update(30_000);
    expect(state.supply!.stock.tomato).toBe(40);
    expect(state.supply!.refill.tomato).toBe(0);
    expect(state.supply!.stock.egg).toBe(24);
  });

  it('runs on game time only: no update, no delivery', () => {
    const engine = ap4Engine();
    engine.state.supply!.stock.tomato = 0;
    expect(engine.state.supply!.stock.tomato).toBe(0);
    engine.update(0);
    engine.update(Number.NaN);
    expect(engine.state.supply!.delivered).toBe(0);
  });
});

describe('AP4B player pick and return', () => {
  it('standing still at a pallet place picks; walking past never does', () => {
    const engine = ap4Engine();
    const { state } = engine;
    const pick = AP4_PICKS.tomato;
    // Across the place to the room's east wall, without stopping.
    state.player = { x: pick.x - 80, y: pick.y };
    tick(engine, 1_000, { x: 1, y: 0 });
    expect(state.player.x).toBeGreaterThan(pick.x + 20);
    expect(itemCount(state.inventory)).toBe(0);
    state.player = { ...pick };
    tick(engine, 150);
    expect(itemCount(state.inventory)).toBe(0);
    tick(engine, 100);
    expect(state.inventory.tomato).toBe(state.inventoryCapacity);
    const events = engine.drainEvents().filter((event) => event.handoff?.kind === 'pick');
    expect(events).toHaveLength(1);
    expect(events[0].handoff).toMatchObject({ actor: 'player', action: 'take', amount: 8 });
  });

  it('only the nearest open place counts, and never goods a worker has planned', () => {
    const engine = ap4Engine(['expansion', 'pasteMachine']);
    const { state } = engine;
    // Between tomato (1280) and paste places, nearer tomato.
    state.supply!.stock.tomatoPaste = 10;
    state.player = { x: AP4_PICKS.tomato.x - 20, y: AP4_PICKS.tomato.y };
    tick(engine, 400);
    expect(state.inventory.tomato).toBe(8);
    expect(state.inventory.tomatoPaste).toBe(0);
    // A planned pick holds 20 of the 24 tomatoes: the player gets the other 4 only.
    const fresh = ap4Engine(['helpers']);
    const worker = fresh.state.workers[0];
    Object.assign(worker, { task: 'pick', product: 'tomato', amount: 20 });
    worker.path = [{ x: worker.x, y: worker.y }];
    fresh.state.player = { ...AP4_PICKS.tomato };
    fresh.update(50);
    fresh.update(50);
    fresh.update(50);
    fresh.update(50);
    expect(fresh.state.inventory.tomato).toBeLessThanOrEqual(4);
  });

  it('a full basket at a pallet changes nothing, however long the player stays', () => {
    const engine = ap4Engine();
    const { state } = engine;
    state.player = { ...AP4_PICKS.tomato };
    tick(engine, 500);
    const stock = state.supply!.stock.tomato;
    expect(state.inventory.tomato).toBe(8);
    tick(engine, 10_000);
    expect(state.inventory.tomato).toBe(8);
    expect(state.supply!.stock.tomato).toBeGreaterThanOrEqual(stock);
    expect(engine.drainEvents().filter((event) => event.handoff?.kind === 'return')).toEqual([]);
  });

  it('the return point gives everything back once per visit, then nothing re-picks it', () => {
    const engine = ap4Engine();
    const { state } = engine;
    state.player = { ...AP4_PICKS.tomato };
    tick(engine, 500);
    expect(state.inventory.tomato).toBe(8);
    const stockAfterPick = state.supply!.stock.tomato;
    state.player = { ...AP4_RETURN_POINT };
    tick(engine, 950);
    expect(state.inventory.tomato).toBe(8);
    tick(engine, 100);
    expect(state.inventory.tomato).toBe(0);
    expect(state.supply!.stock.tomato).toBeGreaterThanOrEqual(stockAfterPick + 8);
    // Staying on the point: no pick (the areas are apart), no second return.
    const stock = state.supply!.stock.tomato;
    tick(engine, 10_000);
    expect(itemCount(state.inventory)).toBe(0);
    expect(state.supply!.stock.tomato).toBe(stock);
    const events = engine.drainEvents();
    expect(events.filter((event) => event.handoff?.kind === 'return')).toHaveLength(1);
    expect(events.filter((event) => event.handoff?.kind === 'pick')).toHaveLength(1);
  });

  it('a return may overfill the pallet: nothing is cut and refill pauses', () => {
    const engine = ap4Engine();
    const { state } = engine;
    state.inventory.tomato = 8;
    state.player = { ...AP4_RETURN_POINT };
    tick(engine, 1_100);
    expect(state.supply!.stock.tomato).toBe(32);
    expect(engine.getPalletViews()[0]).toMatchObject({ stock: 32, capacity: 24, refilling: false });
  });
});

describe('AP4B logistics workers', () => {
  it('pick → stock, with pallet and stand reservations that never exceed stock', () => {
    const engine = ap4Engine(['helpers']);
    const { state } = engine;
    const tasks = new Set<string>();
    for (let t = 0; t < 30_000; t += 50) {
      engine.update(50);
      for (const worker of state.workers) tasks.add(worker.task);
      for (const id of state.unlockedProducts)
        expect(palletReserved(state, id)).toBeLessThanOrEqual(state.supply!.stock[id]);
    }
    expect(tasks).toContain('pick');
    expect(tasks).toContain('stock');
    expect(state.shelves.tomato).toBe(state.shelfCapacities.tomato);
    const kinds = engine.drainEvents().map((event) => event.handoff?.kind);
    expect(kinds).toContain('pick');
    expect(kinds).toContain('stock');
  });

  it('a stand filled meanwhile sends the leftovers back as a return', () => {
    const engine = ap4Engine(['helpers']);
    const { state } = engine;
    let returned = 0;
    for (let t = 0; t < 20_000 && !returned; t += 50) {
      engine.update(50);
      const worker = state.workers[0];
      // As soon as a worker carries goods, the player fills the stand to the top.
      if (worker.task === 'stock') state.shelves.tomato = state.shelfCapacities.tomato;
      returned += engine
        .drainEvents()
        .filter((event) => event.handoff?.kind === 'return' && event.handoff.actor === worker.id)
        .reduce((sum, event) => sum + (event.handoff!.amount ?? 0), 0);
    }
    expect(returned).toBeGreaterThan(0);
    expect(itemCount(state.workers[0].basket)).toBe(0);
  });

  for (const workers of [1, 4, 20])
    it(`30 minutes with ${workers} worker(s): goods conserved, no idle goods, no deadlock`, () => {
      const engine = ap4Engine([
        'cashier',
        'eggPlots',
        'expansion',
        'corn',
        'pasteMachine',
        'secondCashier',
      ]);
      const { state } = engine;
      state.upgrades.helpers = workers;
      applyUpgradeEffects(state);
      expect(state.workers).toHaveLength(workers);
      const start = goods(state);
      const sold0 = { ...state.career.sold };
      const idleWithGoods = new Map<number, number>();
      let longestIdleGoods = 0;
      const soldAt: number[] = [];
      playAp2Market({
        engine,
        durationMs: 30 * 60_000,
        invest: false,
        mode: 'help',
        onStep: (current) => {
          for (const worker of current.state.workers) {
            const holding = worker.task === 'idle' && itemCount(worker.basket) > 0;
            const since = holding ? (idleWithGoods.get(worker.id) ?? 0) + 50 : 0;
            idleWithGoods.set(worker.id, since);
            longestIdleGoods = Math.max(longestIdleGoods, since);
          }
          if (current.state.elapsed % 300_000 === 0)
            soldAt.push(PRODUCTS.reduce((sum, { id }) => sum + current.state.career.sold[id], 0));
        },
      });
      const end = goods(state);
      for (const { id } of PRODUCTS)
        expect(start[id] + engine.supply.deliveredThisSession[id], id).toBe(
          end[id] + state.career.sold[id] - sold0[id],
        );
      expect(longestIdleGoods).toBeLessThanOrEqual(10_000);
      // Sales go on in every 5-minute window: nothing locks up.
      for (let window = 1; window < soldAt.length; window++)
        expect(soldAt[window]).toBeGreaterThan(soldAt[window - 1]);
    }, 120_000);
});
