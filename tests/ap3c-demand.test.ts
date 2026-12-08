/**
 * AP3C growing demand on the real engine (docs/AP3C_GROWING_DEMAND.md): demand clock, bays and
 * missed demand, stand preference and basket sizes, per-item scanning and checkout lanes, the
 * stand seller view, the bottleneck view and economy revision 2 saves. AP2 markets only; the
 * last block checks that Flight Edition and AP1 stay untouched.
 */
import { describe, expect, it } from 'vitest';
import {
  AP3C_CURVES,
  assistScanMs,
  demandPerMinute,
  extraLaneCost,
  firstStandItems,
  incomeScale,
  laneScanMs,
  personalScanMs,
  preferenceWeight,
  secondStandChance,
  secondStandItems,
  weightedChoice,
} from '../src/game/data/demandEconomy';
import { ECONOMY_REVISION } from '../src/game/data/departmentEconomy';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import {
  CHECKOUT_LANES,
  PARKING_BAYS,
  openCheckoutLanes,
  parkingBay,
  queueSlot,
  shopperSpot,
} from '../src/game/data/layout';
import { emptyItems } from '../src/game/data/products';
import {
  cartCapacity,
  startCarts,
  requiredPlayerLevel,
  upgradeById,
  upgradeCost,
  upgradeLimit,
  xpForLevel,
} from '../src/game/data/upgrades';
import { CUSTOMER_PATIENCE_MS } from '../src/game/systems/PatienceSystem';
import { GameEngine } from '../src/game/systems/GameEngine';
import { canStand } from '../src/game/systems/Navigation';
import { createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type { CustomerData, GameState, ProductId } from '../src/game/types';

const away = { ...GAME_CONFIG.cashierSpot };

/** An AP2 market with every zone open, the tomato, egg and corn stands and the player away. */
function market(options: { expansion?: number; lanes?: boolean } = {}) {
  const engine = new GameEngine(createInitialState('ap2'), { economy: 'ap2' });
  const { state } = engine;
  state.upgrades.eggPlots = 1;
  state.upgrades.corn = 1;
  state.upgrades.expansion = options.expansion ?? 0;
  if (options.lanes) {
    state.upgrades.expansion = 4;
    state.upgrades.cashier = Math.max(1, state.upgrades.cashier);
    state.upgrades.secondCashier = 1;
  }
  applyUpgradeEffects(state);
  state.player = { ...away };
  for (const product of state.unlockedProducts) state.shelves[product] = 40;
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

const play = (engine: GameEngine, ms: number) => {
  for (let t = 0; t < ms; t += 50) engine.update(50);
};

describe('AP3C demand and bays', () => {
  it('lets cars arrive on the demand clock, each visitor on a bay of its own', () => {
    const { engine, state } = market();
    state.upgrades.carts = 40;
    const minute = 60_000;
    play(engine, minute);
    const expected = demandPerMinute(state);
    const { arrived, missed } = state.ap2!.demand;
    expect(arrived + missed).toBeGreaterThanOrEqual(Math.floor(expected) - 1);
    expect(arrived + missed).toBeLessThanOrEqual(Math.ceil(expected) + 1);
    const bays = state.customers.map((customer) => customer.bay);
    expect(bays.every((bay) => typeof bay === 'number' && bay >= 0 && bay < PARKING_BAYS)).toBe(
      true,
    );
    expect(new Set(bays).size).toBe(bays.length);
  });

  it('counts a car that finds every bay taken as missed demand and books nothing for it', () => {
    const { engine, state } = market();
    state.upgrades.carts = 0;
    const capacity = cartCapacity(state);
    play(engine, 60_000);
    const before = {
      money: state.money,
      earned: state.totalEarned,
      served: state.totalServed,
      xp: state.xp,
    };
    // Freeze everybody in the store; new cars can only drive past.
    for (const customer of state.customers) customer.path = [];
    const engineCustomers = engine.customers as unknown as { moveCustomers: () => void };
    engineCustomers.moveCustomers = () => {};
    const missed = state.ap2!.demand.missed;
    for (let t = 0; t < 30_000; t += 50) engine.customers.update(50);
    expect(state.customers.length).toBeLessThanOrEqual(capacity);
    expect(state.ap2!.demand.missed).toBeGreaterThan(missed);
    expect({
      money: state.money,
      earned: state.totalEarned,
      served: state.totalServed,
      xp: state.xp,
    }).toEqual(before);
  });

  it('grows demand with marketing, expansions and stages, and doubles it in a rush', () => {
    const { state } = market();
    const base = demandPerMinute(state);
    expect(base).toBeCloseTo(AP3C_CURVES.demand.base, 6);
    state.upgrades.customers = 10;
    expect(demandPerMinute(state)).toBeCloseTo(base * (1 + 10 * AP3C_CURVES.demand.perMarketing));
    state.upgrades.customers = 0;
    state.upgrades.expansion = 2;
    expect(demandPerMinute(state)).toBeCloseTo(base * (1 + 2 * AP3C_CURVES.demand.perExpansion));
    state.upgrades.expansion = 0;
    state.ap2!.departments.tomato.quality = 1_000;
    expect(demandPerMinute(state)).toBeGreaterThan(base);
  });

  it('sells cart (bay) levels only up to the 50 bays of the lot', () => {
    const { state } = market({ expansion: 4 });
    const limit = upgradeLimit(state, 'carts');
    expect(startCarts(state) + limit).toBe(GAME_CONFIG.customerMax);
    expect(limit).toBeLessThan(upgradeById('carts').maxLevel);
    expect(PARKING_BAYS).toBe(GAME_CONFIG.customerMax);
    state.upgrades.carts = limit;
    state.money = 1e15;
    state.xp = xpForLevel(99);
    expect(state.upgrades.carts).toBe(limit);
    for (let index = 0; index < PARKING_BAYS; index++) {
      const bay = parkingBay(index);
      expect(bay.index).toBe(index);
    }
  });
});

describe('AP3C store capacity prices (D4)', () => {
  it('price capacity on the AP2 income scale at the unlocking level, never below Flight', () => {
    const { state } = market({ expansion: 4 });
    const flight = createInitialState();
    for (const id of ['carts', 'customers', 'cashier'] as const)
      for (const level of [0, 5, 12, 20, 29]) {
        state.upgrades[id] = level;
        flight.upgrades[id] = level;
        const scale = Math.round(
          AP3C_CURVES.capacityPrice.minutes * incomeScale(requiredPlayerLevel(state, id)),
        );
        expect(upgradeCost(state, id)).toBe(Math.max(upgradeCost(flight, id), scale));
        expect(upgradeCost(state, id)).toBeGreaterThanOrEqual(upgradeCost(flight, id));
      }
    state.upgrades.carts = 20;
    expect(upgradeCost(state, 'carts')).toBeGreaterThan(100 * upgradeCost(flight, 'carts'));
    expect(upgradeCost(state, 'secondCashier')).toBe(
      Math.max(
        upgradeCost(flight, 'secondCashier'),
        Math.round(AP3C_CURVES.capacityPrice.laneMinutes * incomeScale(20)),
      ),
    );
    expect(extraLaneCost(1)).toBeGreaterThan(extraLaneCost(0));
    // Department and other store prices keep their own curves.
    for (const id of ['helpers', 'expansion'] as const)
      expect(upgradeCost(state, id)).toBe(upgradeCost({ ...flight, upgrades: state.upgrades }, id));
  });

  it('interpolates the income scale and continues it past the last calibrated level', () => {
    const table = AP3C_CURVES.capacityPrice.incomeByLevel;
    for (const [level, income] of table) expect(incomeScale(level)).toBeCloseTo(income, 3);
    expect(incomeScale(200)).toBeGreaterThan(table[table.length - 1][1]);
    expect(incomeScale(0)).toBe(table[0][1]);
  });

  it('start AP2 markets with their own bays per expansion', () => {
    const { state } = market({ expansion: 4 });
    expect(startCarts(state)).toBe(AP3C_CURVES.bays.start + 4 * AP3C_CURVES.bays.perExpansion);
  });
});

describe('AP3C stand preference and baskets', () => {
  it('draws first-stand shoppers by stage weight', () => {
    const { state } = market();
    state.ap2!.departments.tomato.quality = 1_000;
    const heavy = preferenceWeight(state, 'tomato');
    expect(heavy).toBeGreaterThan(preferenceWeight(state, 'egg'));
    const products: ProductId[] = ['tomato', 'egg'];
    let tomato = 0;
    for (let id = 1; id <= 2_000; id++)
      if (weightedChoice(products, (p) => preferenceWeight(state, p), id) === 'tomato') tomato++;
    const share = heavy / (heavy + preferenceWeight(state, 'egg'));
    expect(tomato / 2_000).toBeCloseTo(share, 1);
  });

  it('grows items per stand and the second-stand chance with the store, at most 12 items', () => {
    const { state } = market();
    expect(firstStandItems(state, 'tomato')).toBe(2);
    expect(secondStandItems(state, 'tomato')).toBe(2);
    expect(secondStandChance(state)).toBeCloseTo(1 / 3, 6);
    state.upgrades.expansion = 4;
    for (const department of Object.values(state.ap2!.departments)) department.quality = 100_000;
    expect(firstStandItems(state, 'tomato')).toBe(AP3C_CURVES.basket.firstStandMax);
    expect(secondStandChance(state)).toBeCloseTo(AP3C_CURVES.basket.secondMax, 6);
    // The second stand adds up to this many; the basket's 12-item room caps it (CustomerSystem).
    expect(secondStandItems(state, 'tomato')).toBeGreaterThan(AP3C_CURVES.basket.secondItems);
  });

  it('gives new shoppers baskets within the new limits', () => {
    const { engine, state } = market({ expansion: 4 });
    state.upgrades.carts = 34;
    play(engine, 120_000);
    for (const customer of state.customers) {
      expect(customer.basketCapacity).toBeLessThanOrEqual(AP3C_CURVES.basket.maxItems);
      expect(customer.targetQuantity).toBeGreaterThanOrEqual(1);
      expect(customer.targetQuantity).toBeLessThanOrEqual(AP3C_CURVES.basket.firstStandMax);
    }
  });
});

describe('AP3C checkout', () => {
  it('scans per item: four items take exactly the old staffed and personal times', () => {
    expect(laneScanMs(4, 1)).toBe(4500);
    expect(personalScanMs(4, 1)).toBe(1000);
    expect(laneScanMs(10, 1)).toBeGreaterThan(laneScanMs(4, 1));
    expect(assistScanMs(4, 1)).toBeLessThanOrEqual(laneScanMs(4, 1));
    expect(assistScanMs(4, 100)).toBeLessThanOrEqual(laneScanMs(4, 100));
  });

  it('offers lanes 3 and 4 after the second checkout, the last expansion and their level', () => {
    const { engine, state } = market();
    expect(engine.getCheckoutLaneOffer()).toMatchObject({ lane: 3, available: false });
    expect(engine.getCheckoutLaneOffer()!.reason).toBe('Open the second checkout first');
    state.upgrades.secondCashier = 1;
    expect(engine.getCheckoutLaneOffer()!.reason).toBe('Open every store zone first');
    state.upgrades.expansion = 4;
    applyUpgradeEffects(state);
    expect(engine.getCheckoutLaneOffer()!.reason).toMatch(/^Reach player level/);
    state.xp = xpForLevel(AP3C_CURVES.checkout.extraLaneLevel[1]);
    state.money = 0;
    expect(engine.getCheckoutLaneOffer()!.reason).toMatch(/^Need /);
    state.money = extraLaneCost(0);
    expect(engine.purchaseCheckoutLane()).toMatchObject({ ok: true, lane: 3 });
    expect(state.money).toBe(0);
    expect(state.ap2!.checkoutLanes).toBe(1);
    state.money = extraLaneCost(1);
    expect(engine.purchaseCheckoutLane()).toMatchObject({ ok: true, lane: 4 });
    expect(engine.getCheckoutLaneOffer()).toBeNull();
    expect(engine.getCheckoutLaneViews().map((lane) => lane.id)).toEqual([1, 2, 3, 4]);
  });

  it('keeps every lane spot standable with all four lanes open', () => {
    const { state } = market({ lanes: true });
    state.ap2!.checkoutLanes = 2;
    expect(openCheckoutLanes(state)).toHaveLength(CHECKOUT_LANES.length);
    for (const lane of openCheckoutLanes(state))
      for (const spot of [lane.pay, ...lane.next]) expect(canStand(state, spot)).toBe(true);
  });

  it('serves a full store through four lanes without walkouts', () => {
    const { engine, state } = market({ lanes: true });
    state.ap2!.checkoutLanes = 2;
    state.cashier = true;
    state.upgrades.carts = 34;
    state.upgrades.cashier = 10;
    for (const department of Object.values(state.ap2!.departments)) {
      department.quality = 100;
      department.staff = 3;
      department.speed = 10;
    }
    applyUpgradeEffects(state);
    const lanes = new Set<number>();
    for (let t = 0; t < 240_000; t += 50) {
      engine.update(50);
      for (const product of state.unlockedProducts)
        state.shelves[product] = state.shelfCapacities[product];
      for (const lane of engine.getCheckoutLaneViews())
        if (lane.servingCustomerId !== null) lanes.add(lane.id);
      expect(state.customers.length).toBeLessThanOrEqual(cartCapacity(state));
    }
    expect(state.totalServed).toBeGreaterThan(60);
    expect(state.totalWalkouts).toBe(0);
    expect([...lanes].sort()).toEqual([1, 2, 3, 4]);
  });

  it('holds 50 shoppers through a minute without any service, then serves them all (A10)', () => {
    const { engine, state } = market({ lanes: true });
    state.ap2!.checkoutLanes = 2;
    state.cashier = true;
    state.upgrades.carts = 30;
    state.upgrades.customers = 30; // marketing
    state.upgrades.cashier = 5;
    for (const department of Object.values(state.ap2!.departments)) {
      department.quality = 100;
      department.staff = 6;
      department.speed = 40;
    }
    applyUpgradeEffects(state);
    expect(cartCapacity(state)).toBe(GAME_CONFIG.customerMax);
    const checkout = engine.checkout as unknown as { update: (ms: number) => void };
    const serve = checkout.update.bind(checkout);
    const walking = new Set(['ENTERING', 'MOVING_TO_CHECKOUT', 'MOVING_TO_SECOND_CHECKOUT']);
    const still = new Map<number, { x: number; y: number; since: number }>();
    let longestStill = 0;
    let fullest = 0;
    let servedAfterFreeze = 0;
    for (let t = 0; t < 360_000; t += 50) {
      // Minute 2 to 3: no lane serves anybody.
      if (t === 120_000) checkout.update = () => {};
      if (t === 180_000) {
        checkout.update = serve;
        servedAfterFreeze = state.totalServed;
      }
      engine.update(50);
      for (const product of state.unlockedProducts)
        state.shelves[product] = state.shelfCapacities[product];
      fullest = Math.max(fullest, state.customers.length);
      expect(state.customers.length).toBeLessThanOrEqual(GAME_CONFIG.customerMax);
      for (const c of state.customers) {
        expect(canStand(state, c), `customer ${c.id}`).toBe(true);
        if (!walking.has(c.state)) {
          still.delete(c.id);
          continue;
        }
        const last = still.get(c.id);
        if (!last || Math.hypot(last.x - c.x, last.y - c.y) > 1)
          still.set(c.id, { x: c.x, y: c.y, since: t });
        else longestStill = Math.max(longestStill, t - last.since);
      }
    }
    expect(fullest).toBe(GAME_CONFIG.customerMax);
    // Walking shoppers may pause for each other, never stall on the way to a lane.
    expect(longestStill).toBeLessThan(15_000);
    // After the frozen minute the four lanes work the full store off again.
    expect(state.totalServed - servedAfterFreeze).toBeGreaterThan(2 * GAME_CONFIG.customerMax);
  }, 120_000);
});

describe('AP3C stand seller view', () => {
  it('shows sellers, working sellers, their slots and waiting shoppers per stand', () => {
    const { engine, state } = market();
    state.ap2!.departments.egg.staff = 2;
    state.customers = [
      shopper(state, 1, 'egg', 0, 3),
      shopper(state, 2, 'egg', 1, 2),
      shopper(state, 3, 'egg', 2, 2),
    ];
    for (let t = 0; t < 200; t += 50) engine.departments.update(50);
    const stand = engine
      .getDepartmentViews()
      .flatMap((view) => view.stands ?? [])
      .find((entry) => entry.productId === 'egg')!;
    expect(stand.sellers).toBe(2);
    expect(stand.activeSellers).toBe(2);
    expect(stand.waitingCustomers).toBe(1);
    expect(stand.slots.map((slot) => [slot.customerId, slot.seller, slot.items])).toEqual([
      [1, 0, 3],
      [2, 1, 2],
    ]);
    expect(stand.slots.every((slot) => slot.advancing && slot.progress > 0)).toBe(true);
    // Without stock the slots stay, but nobody works.
    state.shelves.egg = 0;
    const empty = engine
      .getDepartmentViews()
      .flatMap((view) => view.stands ?? [])
      .find((entry) => entry.productId === 'egg')!;
    expect(empty.activeSellers).toBe(0);
    expect(empty.slots.every((slot) => !slot.advancing)).toBe(true);
  });

  it('marks the player on slot 0 when serving alone', () => {
    const { engine, state } = market();
    state.ap2!.departments.egg.staff = 0;
    state.customers = [shopper(state, 1, 'egg', 0, 2)];
    state.player = engine.departments.servicePosition('egg');
    for (let t = 0; t < 100; t += 50) engine.departments.update(50);
    const stand = engine
      .getDepartmentViews()
      .flatMap((view) => view.stands ?? [])
      .find((entry) => entry.productId === 'egg')!;
    expect(stand.playerServing).toBe(true);
    expect(stand.activeSellers).toBe(0);
    expect(stand.slots).toEqual([
      expect.objectContaining({ customerId: 1, seller: null, player: true, advancing: true }),
    ]);
  });

  it('pauses patience while a shopper is served at a stand, not while it waits', () => {
    const { engine, state } = market();
    state.ap2!.departments.egg.staff = 1;
    state.customers = [shopper(state, 1, 'egg', 0, 12), shopper(state, 2, 'egg', 1, 2)];
    for (let t = 0; t < 2_000; t += 50) {
      engine.departments.update(50);
      engine.patience.update(50);
    }
    expect(state.customers[0].patienceElapsed ?? 0).toBe(0);
    expect(state.customers[1].patienceElapsed).toBeCloseTo(2_000, 6);
    expect(CUSTOMER_PATIENCE_MS).toBeGreaterThan(2_000);
  });
});

describe('AP3C demand view', () => {
  it('reports demand, bays, lanes and parking as the limit while cars drive past', () => {
    const { engine, state } = market();
    state.upgrades.carts = 0;
    play(engine, 60_000);
    for (const customer of state.customers) customer.path = [];
    const customers = engine.customers as unknown as { moveCustomers: () => void };
    customers.moveCustomers = () => {};
    play(engine, 60_000);
    const view = engine.getDemandView()!;
    expect(view.demandPerMinute).toBeCloseTo(demandPerMinute(state), 6);
    expect(view.bays).toEqual({
      used: state.customers.length,
      total: cartCapacity(state),
      max: PARKING_BAYS,
    });
    expect(view.lanes).toEqual({ open: 1, max: 4 });
    expect(view.missedPerMinute).toBeGreaterThan(0);
    expect(view.stages.parking.saturated).toBe(true);
    expect(view.totals).toEqual(state.ap2!.demand);
    expect(['parking', 'stands', 'supply', 'checkout']).toContain(view.limitingStage);
  });

  it('counts shoppers walking in a moving snake as in line, not those still walking to it', () => {
    const { engine, state } = market();
    state.cashier = true;
    const snake = [0, 1, 2, 3].map((index) => ({
      ...shopper(state, 100 + index, 'tomato', 0),
      // Shoppers 0–2 walk a slot behind their place; shopper 3 comes from its shelf.
      ...(index < 3 ? queueSlot(state, index + 1) : {}),
      state: 'MOVING_TO_CHECKOUT' as const,
      path: [queueSlot(state, index)],
      queueOrder: index,
      // Shoppers 0 and 1 stood in line before it moved on; shopper 2 never stood still.
      checkoutWaitElapsed: index < 2 ? 4000 : 0,
    }));
    state.customers.push(...snake);
    const [lane] = engine.getCheckoutLaneViews();
    expect(lane.waiting).toBe(4);
    expect(lane.queued).toBe(0);
    expect(lane.inLine).toBe(3);
    expect([...engine.checkout.shoppersInLine()].sort()).toEqual([100, 101, 102]);
  });

  it('counts arriving and leaving shoppers as holding their bays', () => {
    const { engine, state } = market();
    const bays = cartCapacity(state);
    for (let index = 0; index < bays; index++)
      state.customers.push({
        ...shopper(state, 200 + index, 'tomato', 0),
        ...parkingBay(index),
        state: index % 2 ? 'ENTERING' : 'LEAVING',
        bay: index,
      });
    const customers = engine.customers as unknown as { moveCustomers: () => void };
    customers.moveCustomers = () => {};
    play(engine, 5_000);
    const view = engine.getDemandView()!;
    expect(view.bays.used).toBe(bays);
    expect(view.stages.demand.freeBays).toBe(0);
    expect(view.stages.demand.saturated).toBe(false);
  });

  it('reports demand as the limit while bays stay free', () => {
    const { engine, state } = market({ expansion: 4 });
    state.upgrades.carts = 34;
    state.cashier = true;
    for (const department of Object.values(state.ap2!.departments)) {
      department.staff = 6;
      department.speed = 30;
      department.quality = 200;
    }
    for (let t = 0; t < 120_000; t += 50) {
      engine.update(50);
      for (const product of state.unlockedProducts)
        state.shelves[product] = state.shelfCapacities[product];
    }
    const view = engine.getDemandView()!;
    expect(view.stages.parking.missed).toBe(0);
    expect(view.stages.demand.freeBays).toBeGreaterThan(AP3C_CURVES.bottleneck.freeBays);
    expect(view.limitingStage === 'demand' || view.limitingStage === 'checkout').toBe(true);
  });
});

describe('AP3C saves (economy revision 2)', () => {
  it('keep bays, lanes 3 and 4, demand totals and big baskets through save and load', () => {
    const { engine, state } = market({ lanes: true });
    state.ap2!.checkoutLanes = 2;
    state.ap2!.demand = { arrived: 1234, missed: 56 };
    const lane3 = CHECKOUT_LANES[2];
    state.customers = [
      {
        ...shopper(state, 1, 'egg', 0, 10),
        basketCapacity: 12,
        bay: 7,
      },
      {
        ...shopper(state, 2, 'tomato', 0, 1),
        ...lane3.pay,
        state: 'SECOND_QUEUEING',
        basket: { ...emptyItems(), tomato: 9 },
        basketCapacity: 9,
        bay: 3,
        lane: 3,
      },
    ];
    const raw = JSON.parse(JSON.stringify(engine.snapshot())) as GameState;
    expect(raw.economyRevision).toBe(ECONOMY_REVISION);
    expect(ECONOMY_REVISION).toBe(2);
    const loaded = validateSave(raw, 'ap2')!;
    expect(loaded.ap2!.checkoutLanes).toBe(2);
    expect(loaded.ap2!.demand).toEqual({ arrived: 1234, missed: 56 });
    expect(loaded.customers[0]).toMatchObject({ bay: 7, basketCapacity: 12, targetQuantity: 10 });
    expect(loaded.customers[1]).toMatchObject({ bay: 3, lane: 3, state: 'SECOND_QUEUEING' });
    expect(loaded.customers[1].basket.tomato).toBe(9);
    const again = new GameEngine(loaded, { economy: 'ap2' });
    play(again, 20_000);
    expect(again.state.totalServed).toBeGreaterThanOrEqual(1);
  });

  it('load a revision-1 save mid-queue: no extra lane, zero totals, bays assigned', () => {
    const { engine, state } = market({ lanes: true });
    state.customers = [shopper(state, 1, 'egg', 0, 2), shopper(state, 2, 'tomato', 0, 2)];
    state.customers[1] = {
      ...state.customers[1],
      ...CHECKOUT_LANES[0].pay,
      state: 'QUEUEING',
      basket: { ...emptyItems(), tomato: 2 },
    };
    const raw = JSON.parse(JSON.stringify(engine.snapshot())) as Record<string, unknown> & {
      ap2: Record<string, unknown>;
      customers: Record<string, unknown>[];
    };
    raw.economyRevision = 1;
    delete raw.ap2.checkoutLanes;
    delete raw.ap2.demand;
    for (const customer of raw.customers) {
      delete customer.bay;
      delete customer.lane;
    }
    const loaded = validateSave(raw, 'ap2')!;
    expect(loaded.economyRevision).toBe(ECONOMY_REVISION);
    expect(loaded.ap2!.checkoutLanes).toBe(0);
    expect(loaded.ap2!.demand).toEqual({ arrived: 0, missed: 0 });
    expect(loaded.customers.map((customer) => customer.bay)).toEqual([0, 1]);
    expect(loaded.customers[1]).toMatchObject({ state: 'QUEUEING' });
    expect(loaded.customers[1].basket.tomato).toBe(2);
  });

  it('move a shopper of a lane that is no longer open back to lane 2, and drop edits', () => {
    const { engine, state } = market({ lanes: true });
    state.customers = [
      {
        ...shopper(state, 1, 'tomato', 0, 1),
        ...CHECKOUT_LANES[3].pay,
        state: 'SECOND_QUEUEING',
        basket: { ...emptyItems(), tomato: 1 },
        lane: 4,
        bay: 999,
      },
    ];
    const raw = JSON.parse(JSON.stringify(engine.snapshot())) as Record<string, unknown> & {
      ap2: Record<string, unknown>;
    };
    raw.ap2.checkoutLanes = 9;
    raw.ap2.demand = { arrived: -4, missed: 'x' };
    const loaded = validateSave(raw, 'ap2')!;
    expect(loaded.ap2!.checkoutLanes).toBe(AP3C_CURVES.checkout.maxExtraLanes);
    expect(loaded.ap2!.demand).toEqual({ arrived: 0, missed: 0 });
    expect(loaded.customers[0].bay).toBe(0);
    // Lanes 3 and 4 are open after the clamp, so lane 4 stays; with none open it falls back.
    expect(loaded.customers[0].lane).toBe(4);
    raw.ap2.checkoutLanes = 0;
    const closed = validateSave(raw, 'ap2')!;
    expect(closed.customers[0].lane).toBeUndefined();
    expect(closed.customers[0].state).toBe('SECOND_QUEUEING');
  });

  it('refuse a save from a later revision', () => {
    const raw = JSON.parse(JSON.stringify(market().engine.snapshot())) as Record<string, unknown>;
    raw.economyRevision = ECONOMY_REVISION + 1;
    expect(validateSave(raw, 'ap2')).toBeNull();
  });

  it('keep sellers hired under the six-place rule, and sell none beyond four (§14)', () => {
    const { engine } = market();
    const raw = JSON.parse(JSON.stringify(engine.snapshot())) as GameState;
    raw.economyRevision = 1;
    // Revision 1: stage + 1 places, at most six.
    Object.assign(raw.ap2!.departments.egg, { quality: 100, staff: 6 });
    Object.assign(raw.ap2!.departments.corn, { quality: 10, staff: 3 });
    Object.assign(raw.ap2!.departments.tomato, { quality: 30, staff: 9 });
    const loaded = validateSave(raw, 'ap2')!;
    expect(loaded.ap2!.departments.egg.staff).toBe(6);
    expect(loaded.ap2!.departments.corn.staff).toBe(3);
    // Never more than the old rule allowed at that quality (stage 3: four).
    expect(loaded.ap2!.departments.tomato.staff).toBe(4);
    const again = new GameEngine(loaded, { economy: 'ap2' });
    again.state.money = 1e12;
    expect(again.purchaseDepartmentUpgrade('egg', 'staff')).toEqual({
      ok: false,
      reason: 'Every seller place is filled',
    });
    // Three kept sellers at quality 10: the next place beyond them opens at quality 100.
    expect(again.purchaseDepartmentUpgrade('corn', 'staff')).toEqual({
      ok: false,
      reason: 'Reach quality 100 to hire more sellers',
    });
    const egg = again.getDepartmentViews().find((view) => view.id === 'egg')!;
    expect(egg).toMatchObject({ staffCount: 6, maxStaff: 6 });
    // All six still serve: six shoppers at the stand are served at once.
    again.state.customers = Array.from({ length: 6 }, (_, i) =>
      shopper(again.state, 100 + i, 'egg', i, 2),
    );
    again.state.shelves.egg = 40;
    play(again, 1000);
    const stand = again.getDepartmentViews().find((view) => view.id === 'egg')!.stands[0];
    expect(stand.sellers).toBe(6);
    expect(stand.activeSellers).toBe(6);
  });
});

describe('AP3C leaves Flight Edition and AP1 untouched', () => {
  it('adds no view, lane, bay or limit outside AP2', () => {
    for (const options of [{}, { ap1: true }, { ap1: true, layout: 7 as const }]) {
      const engine = new GameEngine(createInitialState(), options);
      const { state } = engine;
      expect(engine.getDemandView()).toBeNull();
      expect(engine.getCheckoutLaneViews()).toEqual([]);
      expect(engine.getCheckoutLaneOffer()).toBeNull();
      expect(upgradeLimit(state, 'carts')).toBe(upgradeById('carts').maxLevel);
      state.upgrades.carts = 10;
      play(engine, 30_000);
      for (const customer of state.customers) {
        expect(customer.bay).toBeUndefined();
        expect(customer.lane).toBeUndefined();
        expect(customer.basketCapacity ?? 2).toBeLessThanOrEqual(6);
      }
      const saved = JSON.parse(JSON.stringify(engine.snapshot())) as Record<string, unknown>;
      expect(saved).not.toHaveProperty('ap2');
    }
  });
});
