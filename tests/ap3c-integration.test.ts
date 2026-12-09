/**
 * AP3C-C integration interfaces on the real engine (docs/AP3C_GROWING_DEMAND.md §15): one visit
 * id for car and shopper, arrival and departure transitions, drive-pasts with their reason, the
 * item being scanned, and the shared layout data for lane offers and the deck ramp. All of it is
 * read-only and AP2-only; none of it makes the engine wait for a car.
 */
import { describe, expect, it } from 'vitest';
import {
  AP3C_CURVES,
  extraLaneCost,
  scanItemIndex,
  scanOrder,
  type MissedVisit,
  type ParkingTransition,
} from '../src/game/data/demandEconomy';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import {
  CHECKOUT_LANES,
  PARKING_BAYS,
  PARKING_LOT,
  openCheckoutLanes,
  parkingBay,
} from '../src/game/data/layout';
import { emptyItems } from '../src/game/data/products';
import { cartCapacity, cashierSpeedMultiplier, xpForLevel } from '../src/game/data/upgrades';
import {
  BAY_TURNOVER_MS,
  PARKING_LOG_MS,
  shoppersPerStand,
} from '../src/game/systems/CustomerSystem';
import { GameEngine } from '../src/game/systems/GameEngine';
import { canStand } from '../src/game/systems/Navigation';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type { CheckoutScanItem } from '../src/game/systems/CheckoutSystem';
import type { CustomerData, GameState, ProductId } from '../src/game/types';
import { lanes as fixtureLanes, lot as fixtureLot } from '../e2e/fixtures/ap3c/scenario';

/** An AP2 market with the tomato, egg and corn stands, stocked, and the player away. */
function market(options: { lanes?: boolean } = {}) {
  const engine = new GameEngine(createInitialState('ap2'), { economy: 'ap2' });
  const { state } = engine;
  state.upgrades.eggPlots = 1;
  state.upgrades.corn = 1;
  if (options.lanes) {
    state.upgrades.expansion = 4;
    state.upgrades.cashier = Math.max(1, state.upgrades.cashier);
    state.upgrades.secondCashier = 1;
  }
  applyUpgradeEffects(state);
  state.player = { ...GAME_CONFIG.cashierSpot };
  for (const product of state.unlockedProducts) state.shelves[product] = 40;
  return { engine, state };
}

const play = (engine: GameEngine, ms: number, each?: () => void) => {
  for (let t = 0; t < ms; t += 50) {
    engine.update(50);
    each?.();
  }
};

/** Every transition and drive-past the view reported, read each step before it ages out. */
function recorder(engine: GameEngine) {
  const transitions = new Map<string, ParkingTransition>();
  const missed = new Map<number, MissedVisit>();
  const read = () => {
    const view = engine.getParkingView()!;
    for (const entry of view.transitions) {
      const key = `${entry.kind}:${entry.visitId}`;
      const seen = transitions.get(key);
      if (seen) expect(seen).toEqual(entry);
      transitions.set(key, entry);
    }
    for (const entry of view.missed) missed.set(entry.missId, entry);
  };
  return { transitions, missed, read };
}

function waitingShopper(id: number, product: ProductId, bay: number) {
  const customer: CustomerData = {
    id,
    x: GAME_CONFIG.entrance.x,
    y: 820,
    state: 'WAITING_FOR_PRODUCT',
    targetProduct: product,
    targetQuantity: 2,
    basketCapacity: 2,
    bay,
    basket: emptyItems(),
    color: 0xffffff,
    waitTime: 0,
    path: [],
  };
  return customer;
}

describe('AP3C-C visits: one id for car and shopper', () => {
  it('reports each arrival and departure once, on the same bay, at the promenade points', () => {
    const { engine, state } = market();
    state.upgrades.carts = 40;
    const log = recorder(engine);
    let firstArrival: { visitId: number; at: number } | undefined;
    play(engine, 6 * 60_000, () => {
      log.read();
      const arrive = [...log.transitions.values()].find((entry) => entry.kind === 'arrive');
      if (arrive && !firstArrival) {
        firstArrival = arrive;
        // No wait for the car: the shopper is in the market from the arrival step on.
        const customer = state.customers.find((entry) => entry.id === arrive.visitId)!;
        expect(customer.bay).toBe(arrive.bay);
        expect(arrive.at).toBe(state.elapsed);
        expect(engine.getParkingView()!.visits).toContainEqual({
          visitId: arrive.visitId,
          bay: arrive.bay,
          phase: 'arriving',
        });
      }
    });
    const entries = [...log.transitions.values()];
    const arrivals = entries.filter((entry) => entry.kind === 'arrive');
    const departures = entries.filter((entry) => entry.kind === 'depart');
    expect(arrivals.length).toBe(state.ap2!.demand.arrived);
    expect(departures.length).toBeGreaterThan(5);
    for (const arrive of arrivals) expect(arrive.point).toEqual(GAME_CONFIG.customerSpawn);
    for (const depart of departures) {
      const arrive = log.transitions.get(`arrive:${depart.visitId}`)!;
      expect(depart.bay).toBe(arrive.bay);
      expect(depart.at).toBeGreaterThan(arrive.at);
      expect(depart.point).toEqual(GAME_CONFIG.customerExit);
      expect(state.customers.some((customer) => customer.id === depart.visitId)).toBe(false);
    }
    // Every visit on the lot is a shopper in the market, and no bay holds two visits.
    const view = engine.getParkingView()!;
    expect(view.visits.map((visit) => visit.visitId).sort((a, b) => a - b)).toEqual(
      state.customers.map((customer) => customer.id).sort((a, b) => a - b),
    );
    expect(new Set(view.visits.map((visit) => visit.bay)).size).toBe(view.visits.length);
    expect(view.openBays).toBe(cartCapacity(state));
    // The log keeps the last PARKING_LOG_MS only.
    for (const entry of [...view.transitions, ...view.missed])
      expect(entry.at).toBeGreaterThan(state.elapsed - PARKING_LOG_MS);
  });

  it('keeps visit ids and bays through save and load, without replaying transitions', () => {
    const { engine, state } = market();
    state.upgrades.carts = 40;
    play(engine, 90_000);
    const before = engine.getParkingView()!.visits;
    expect(before.length).toBeGreaterThan(0);
    const loaded = new GameEngine(JSON.parse(JSON.stringify(engine.snapshot())) as GameState, {
      economy: 'ap2',
    });
    const after = loaded.getParkingView()!;
    expect(after.visits).toEqual(before);
    expect(after.transitions).toEqual([]);
    expect(after.missed).toEqual([]);
    // New visits get ids above every visit on the lot (docs §15.1).
    const highest = Math.max(...before.map((visit) => visit.visitId));
    play(loaded, 30_000);
    const arrivals = loaded
      .getParkingView()!
      .transitions.filter((entry) => entry.kind === 'arrive');
    expect(arrivals.length).toBeGreaterThan(0);
    for (const arrive of arrivals) expect(arrive.visitId).toBeGreaterThan(highest);
  });

  it('takes a bay freed in the last seconds only when no other bay is free', () => {
    const { engine, state } = market();
    state.upgrades.carts = 0;
    const open = cartCapacity(state);
    const customers = engine.customers as unknown as {
      freeBay(): number;
      bayFreedAt: Map<number, number>;
    };
    state.elapsed = 100_000;
    state.customers = [0, 1].map((bay) => waitingShopper(100 + bay, 'tomato', bay));
    expect(customers.freeBay()).toBe(2);
    customers.bayFreedAt.set(2, state.elapsed - 1000);
    expect(customers.freeBay()).toBe(3);
    customers.bayFreedAt.set(2, state.elapsed - BAY_TURNOVER_MS);
    expect(customers.freeBay()).toBe(2);
    customers.bayFreedAt.set(2, state.elapsed - 1000);
    state.customers = Array.from({ length: open }, (_, bay) => bay)
      .filter((bay) => bay !== 2)
      .map((bay) => waitingShopper(100 + bay, 'tomato', bay));
    expect(customers.freeBay()).toBe(2);
  });
});

describe('AP3C-C drive-pasts and their reason', () => {
  /** Shoppers stay where they are; only new cars arrive or drive past. */
  function frozen(engine: GameEngine) {
    const customers = engine.customers as unknown as { moveCustomers: () => void };
    customers.moveCustomers = () => {};
    return (ms: number, each: () => void) => {
      for (let t = 0; t < ms; t += 50) {
        engine.customers.update(50);
        each();
      }
    };
  }

  it('names a full lot as parking', () => {
    const { engine, state } = market();
    state.upgrades.carts = 0;
    state.customers = Array.from({ length: cartCapacity(state) }, (_, bay) =>
      waitingShopper(100 + bay, (['tomato', 'egg', 'corn'] as const)[bay % 3], bay),
    );
    const log = recorder(engine);
    const before = state.ap2!.demand.missed;
    frozen(engine)(30_000, log.read);
    const misses = [...log.missed.values()];
    expect(misses.length).toBe(state.ap2!.demand.missed - before);
    expect(misses.length).toBeGreaterThan(0);
    expect(misses.every((miss) => miss.reason === 'parking')).toBe(true);
    // Each drive-past is numbered by the market's total, one after the other.
    expect(misses.map((miss) => miss.missId)).toEqual(misses.map((_, index) => before + index + 1));
    const view = engine.getDemandView()!;
    expect(view.missedPerMinuteBy.stands).toBe(0);
    expect(view.missedPerMinuteBy.parking).toBeCloseTo(view.missedPerMinute, 6);
  });

  it('names full stands with free bays as stands', () => {
    const { engine, state } = market();
    state.upgrades.carts = 40;
    const limit = shoppersPerStand(state);
    state.customers = state.unlockedProducts.flatMap((product, stand) =>
      Array.from({ length: limit }, (_, index) =>
        waitingShopper(100 + stand * 10 + index, product, stand * limit + index),
      ),
    );
    expect(state.customers.length).toBeLessThan(cartCapacity(state));
    const log = recorder(engine);
    frozen(engine)(30_000, log.read);
    const misses = [...log.missed.values()];
    expect(misses.length).toBeGreaterThan(0);
    expect(misses.every((miss) => miss.reason === 'stands')).toBe(true);
    const view = engine.getDemandView()!;
    expect(view.missedPerMinuteBy.parking).toBe(0);
    expect(view.missedPerMinuteBy.stands).toBeCloseTo(view.missedPerMinute, 6);
  });
});

describe('AP3C-C checkout: the item being scanned', () => {
  it('splits an order into its items in product order, then the payment', () => {
    const basket = emptyItems();
    basket.corn = 1;
    basket.tomato = 2;
    const order = scanOrder(basket);
    expect(order).toHaveLength(3);
    expect([...order].sort()).toEqual(['corn', 'tomato', 'tomato']);
    expect(order.indexOf('tomato')).toBeLessThan(order.indexOf('corn'));
    const { orderMs, itemMs } = AP3C_CURVES.checkout;
    const itemShare = (3 * itemMs) / (orderMs + 3 * itemMs);
    expect(scanItemIndex(3, 0)).toBe(0);
    expect(scanItemIndex(3, itemShare / 3 - 1e-9)).toBe(0);
    expect(scanItemIndex(3, itemShare / 3 + 1e-9)).toBe(1);
    expect(scanItemIndex(3, itemShare - 1e-9)).toBe(2);
    expect(scanItemIndex(3, itemShare)).toBeNull();
    expect(scanItemIndex(0, 0)).toBeNull();
  });

  it('names each item of the order on the lane view while it scans, with its start time', () => {
    const { engine, state } = market({ lanes: true });
    const lane = CHECKOUT_LANES[1];
    const customer: CustomerData = {
      id: 500,
      ...lane.pay,
      state: 'SECOND_QUEUEING',
      lane: 2,
      targetProduct: 'corn',
      targetQuantity: 1,
      basketCapacity: 6,
      basket: { ...emptyItems(), tomato: 2, corn: 1 },
      color: 0xffffff,
      waitTime: 0,
      path: [],
    };
    state.customers = [customer];
    const order = scanOrder(customer.basket);
    const seen: CheckoutScanItem[] = [];
    let paying = 0;
    for (let t = 0; t < 20_000 && customer.state !== 'LEAVING'; t += 50) {
      state.elapsed += 50;
      engine.checkout.update(50);
      const view = engine.getCheckoutLaneViews().find((entry) => entry.id === 2)!;
      if ((customer.state as string) === 'LEAVING') break;
      if (view.item === null) {
        if (seen.length) paying++;
        continue;
      }
      expect(view.servingCustomerId).toBe(500);
      expect(view.item.product).toBe(order[view.item.index]);
      expect(view.item.count).toBe(3);
      if (seen[seen.length - 1]?.index !== view.item.index) seen.push(view.item);
    }
    expect(customer.state).toBe('LEAVING');
    expect(seen.map((item) => item.index)).toEqual([0, 1, 2]);
    expect(seen.map((item) => item.product)).toEqual(order);
    // Items take equal parts of the item time; the order time is paid after them.
    const perItem = AP3C_CURVES.checkout.itemMs / cashierSpeedMultiplier(state.upgrades.cashier);
    for (let index = 1; index < seen.length; index++) {
      const gap = seen[index].startedAt - seen[index - 1].startedAt;
      expect(Math.abs(gap - perItem)).toBeLessThanOrEqual(50); // one engine step
    }
    expect(paying).toBeGreaterThan(0);
    expect(engine.getCheckoutLaneViews().find((entry) => entry.id === 2)!.item).toBeNull();
  });
});

describe('AP3C-C shared layout data', () => {
  it('offers lanes 3 and 4 at their own spots, on open floor clear of every open line', () => {
    const { engine, state } = market({ lanes: true });
    state.xp = xpForLevel(AP3C_CURVES.checkout.extraLaneLevel[1]);
    for (const id of [3, 4] as const) {
      const offer = engine.getCheckoutLaneOffer()!;
      expect(offer.lane).toBe(id);
      expect(offer.position).toEqual(CHECKOUT_LANES[id - 1].offer);
      expect(canStand(state, offer.position)).toBe(true);
      for (const lane of openCheckoutLanes(state))
        for (const spot of [lane.counter, lane.cashier, lane.pay, ...lane.next])
          expect(Math.hypot(spot.x - offer.position.x, spot.y - offer.position.y)).toBeGreaterThan(
            100,
          );
      state.money = extraLaneCost(id - 3);
      expect(engine.purchaseCheckoutLane()).toMatchObject({ ok: true, lane: id });
    }
    expect(engine.getCheckoutLaneOffer()).toBeNull();
  });

  it('puts the deck ramp on the aisle axis, from the access road to the deck edge', () => {
    const { deckRamp, aisle, area, access } = PARKING_LOT;
    expect(deckRamp.entrance.x).toBe(aisle.x);
    expect(deckRamp.deck).toEqual({ x: aisle.x, y: area.bottom });
    expect(deckRamp.entrance.y).toBeGreaterThan(area.bottom);
    expect(deckRamp.entrance.y).toBeLessThan(access.y);
    // The deck's last bay ends at the ramp's top.
    const last = parkingBay(PARKING_BAYS - 1);
    expect(last.level).toBe(1);
    expect(last.y + PARKING_LOT.bay.width / 2).toBeLessThanOrEqual(deckRamp.deck.y);
  });

  it('matches the values the presentation fixture was reviewed with', () => {
    expect(fixtureLot.area).toEqual(PARKING_LOT.area);
    expect(fixtureLot.aisle).toEqual(PARKING_LOT.aisle);
    expect(fixtureLot.bay).toEqual(PARKING_LOT.bay);
    expect(fixtureLot.footpath).toEqual(PARKING_LOT.footpath);
    expect(fixtureLot.access).toEqual(PARKING_LOT.access);
    expect(fixtureLot.deckRamp).toEqual(PARKING_LOT.deckRamp);
    for (const bay of fixtureLot.bays) expect(parkingBay(bay.index)).toEqual(bay);
    for (const lane of fixtureLanes) {
      const spots = CHECKOUT_LANES[lane.id - 1];
      expect({ counter: lane.counter, cashier: lane.cashier, pay: lane.pay }).toEqual({
        counter: spots.counter,
        cashier: spots.cashier,
        pay: spots.pay,
      });
      expect(lane.cashPoint).toBe(spots.cash);
    }
  });
});

describe('AP3C-C views stay AP2-only', () => {
  it('has no parking view and no scan items outside AP2', () => {
    for (const options of [{}, { ap1: true }, { ap1: true, layout: 7 as const }]) {
      const engine = new GameEngine(createInitialState(), options);
      play(engine, 20_000);
      expect(engine.getParkingView()).toBeNull();
      expect(engine.getCheckoutLaneViews()).toEqual([]);
    }
  });
});
