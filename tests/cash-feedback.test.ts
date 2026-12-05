import { describe, expect, it } from 'vitest';
import { Group, Vector3, type InstancedMesh } from 'three';
import { MONEY_TIERS } from '../src/game/data/currency';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { emptyItems } from '../src/game/data/products';
import { cashModelCount, noteHeight } from '../src/game/rendering/world/CashVisuals';
import { RewardEffects } from '../src/game/rendering/world/RewardEffects';
import { GameEngine } from '../src/game/systems/GameEngine';
import type { CustomerData } from '../src/game/types';
import { CashBalance } from '../src/game/ui/CashBalance';

describe('cash presentation', () => {
  it('emits one sale for each paid basket with the exact tip, even with two active registers', () => {
    const engine = new GameEngine();
    const { state } = engine;
    state.player = { ...GAME_CONFIG.cashierSpot };
    state.cashier = true;
    state.upgrades.secondCashier = 1;
    const customer = (id: number, second = false): CustomerData => ({
      id,
      ...(second ? GAME_CONFIG.secondQueueStart : GAME_CONFIG.queueStart),
      state: second ? 'SECOND_QUEUEING' : 'QUEUEING',
      targetProduct: 'tomato',
      targetQuantity: 2,
      basket: { ...emptyItems(), tomato: 2 },
      color: 0xffffff,
      waitTime: 0,
      path: [],
      queueOrder: id,
    });
    state.customers = [customer(1), customer(2, true)];
    engine.checkout.update(1);
    expect(engine.drainEvents()).toEqual([]);
    engine.checkout.update(5000);
    expect(engine.drainEvents().filter(({ type }) => type === 'checkout')).toEqual([
      {
        type: 'checkout',
        text: '+$15',
        sale: { amount: 15, cashPoint: 'store', stackBefore: 0 },
        ...GAME_CONFIG.checkout,
      },
      {
        type: 'checkout',
        text: '+$10',
        sale: { amount: 10, cashPoint: 'second', stackBefore: 0 },
        ...GAME_CONFIG.secondCheckout,
      },
    ]);
    state.customers.push(customer(3));
    engine.checkout.update(5000);
    expect(engine.drainEvents().filter(({ type }) => type === 'checkout')).toMatchObject([
      { sale: { amount: 15, cashPoint: 'store', stackBefore: 15 } },
    ]);
    engine.checkout.update(5000);
    expect(engine.drainEvents()).toEqual([]);
    expect([
      state.cashStacks.store.amount,
      state.cashStacks.second.amount,
      state.money,
      state.xp,
    ]).toEqual([30, 10, 0, 27]);
  });

  it('reveals pending cash per arrival and clears only the source that was collected', () => {
    const { state } = new GameEngine();
    const root = new Group();
    const effects = new RewardEffects(root);
    const from = new Vector3(1, 1, 1);
    const to = new Vector3(5, 0.2, 5);
    const player = new Vector3(4, 0.55, 4);
    state.cashStacks.store.amount = 27;
    state.cashStacks.second.amount = 11;
    effects.deposit({ cashPoint: 'store', amount: 15, stackBefore: 2 }, from, to, 0, false, false);
    effects.deposit({ cashPoint: 'second', amount: 11, stackBefore: 0 }, from, to, 0, false, false);
    effects.deposit(
      { cashPoint: 'store', amount: 10, stackBefore: 17 },
      from,
      to,
      30,
      false,
      false,
    );
    const flights = root.getObjectByName('cash-in-flight') as InstancedMesh;
    effects.update(10, player, state.cashStacks);
    expect(flights.count).toBe(2);
    expect(effects.pile('store', 27, 10).amount).toBe(2);
    effects.update(340, player, state.cashStacks);
    expect(flights.count).toBeGreaterThan(2);
    expect(flights.count).toBeLessThanOrEqual(8);
    expect(effects.pile('store', 27, 350).amount).toBe(7);
    expect(effects.pile('store', 27, 350).lift).toBeGreaterThan(0);

    state.cashStacks.store.amount = 0;
    effects.clearDeposits('store');
    expect(effects.fly(27, to, 345, false)).toBe(true);
    effects.update(450, player, state.cashStacks);
    expect(effects.pile('store', 0, 450)).toEqual({ amount: 0, lift: 0 });
    expect(effects.pile('second', 11, 450).amount).toBe(11);
    expect(flights.count).toBe(3);
    effects.update(830, player, state.cashStacks);
    expect(flights.count).toBe(0);
  });

  it('shows authoritative amounts immediately on withdrawals, resume and reduced motion', () => {
    const { state } = new GameEngine();
    const effects = new RewardEffects(new Group());
    const position = new Vector3();
    const sale = { cashPoint: 'store' as const, amount: 100, stackBefore: 0 };
    effects.deposit(sale, position, position, 0, true, false);
    state.cashStacks.store.amount = 90; // Cash moved by an automated collector or a thief.
    effects.update(25, position, state.cashStacks);
    expect(effects.pile('store', 90, 25)).toEqual({ amount: 90, lift: 0 });
    effects.deposit({ ...sale, stackBefore: 90 }, position, position, 50, true, false);
    effects.clearDeposits(); // App goes into the background.
    expect(effects.pile('store', 190, 55).amount).toBe(190);
    effects.deposit({ ...sale, stackBefore: 190 }, position, position, 60, true, true);
    expect(effects.pile('store', 290, 60)).toEqual({ amount: 290, lift: 0 });
  });

  it('fits a payment from each checkout in the low-power budget', () => {
    const { state } = new GameEngine();
    const root = new Group();
    const effects = new RewardEffects(root);
    const origin = new Vector3();
    const destinations = { store: 1, second: 3, drive: 5 };
    for (const id of ['store', 'second', 'drive'] as const) {
      state.cashStacks[id].amount = destinations[id] * 10;
      effects.deposit(
        { cashPoint: id, amount: state.cashStacks[id].amount, stackBefore: 0 },
        origin,
        new Vector3(destinations[id], 0, 0),
        0,
        true,
        false,
      );
    }
    effects.update(325, origin, state.cashStacks);
    const mesh = root.getObjectByName('cash-in-flight') as InstancedMesh;
    expect(mesh.count).toBe(6);
    const matrix = mesh.matrix.clone();
    const destinationsReached = Array.from({ length: mesh.count }, (_, index) => {
      mesh.getMatrixAt(index, matrix);
      return Math.round(matrix.elements[12]);
    });
    expect(destinationsReached.sort()).toEqual([1, 1, 3, 3, 5, 5]);
    effects.update(400, origin, state.cashStacks);
    expect(mesh.count).toBe(0);
    expect(effects.pile('store', 10, 400).amount).toBe(10);
    expect(effects.pile('second', 30, 400).amount).toBe(30);
    expect(effects.pile('drive', 50, 400).amount).toBe(50);
  });

  it('grows monotonically with the amount while bounding the model count', () => {
    for (const [limit, unit] of [
      [6, 25],
      [48, 50],
    ]) {
      const counts = [
        0,
        1,
        25,
        50,
        200,
        999,
        1000,
        2500,
        1e6,
        1e9,
        1e12,
        Number.MAX_SAFE_INTEGER,
      ].map((amount) => cashModelCount(amount, limit, unit));
      expect(counts[0]).toBe(0);
      expect(counts[1]).toBe(1);
      expect(counts).toEqual([...counts].sort((a, b) => a - b));
      expect(Math.max(...counts)).toBe(limit);
    }
    expect(noteHeight(MONEY_TIERS[0])).toBeLessThan(noteHeight(MONEY_TIERS[1]) / 2);
  });

  it('keeps the collected amount off the HUD until arrival, then converges to the ledger', () => {
    const balance = new CashBalance();
    expect(balance.update(150, 0).shown).toBe(150);
    balance.defer(2200, 480);
    expect(balance.update(2350, 479)).toEqual({ shown: 150, arrived: 0 });
    expect(balance.update(2350, 480)).toEqual({ shown: 150, arrived: 2200 });
    expect(balance.update(2350, 590).shown).toBeGreaterThan(150);
    expect(balance.update(2350, 590).shown).toBeLessThan(2350);
    expect(balance.update(2350, 780)).toEqual({ shown: 2350, arrived: 0 });
  });

  it('handles overlapping pickups and spending without displaying negative amounts', () => {
    const balance = new CashBalance();
    balance.update(100, 0);
    balance.defer(1000, 480);
    balance.defer(500, 520);
    expect(balance.update(400, 250).shown).toBe(0); // Some collected cash was already spent.
    expect(balance.update(400, 480)).toEqual({ shown: 0, arrived: 1000 });
    expect(balance.update(400, 520)).toEqual({ shown: 0, arrived: 500 });
    expect(balance.update(400, 820).shown).toBe(400);
    expect(balance.update(75, 821).shown).toBe(75);
  });
});
