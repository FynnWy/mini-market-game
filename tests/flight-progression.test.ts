import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { PRODUCTS, plotCount, plotPosition, productById } from '../src/game/data/products';
import { farmStandSpot, shelfStandSpot } from '../src/game/data/standSpots';
import { BUSINESS_MILESTONES } from '../src/game/data/career';
import {
  UPGRADES,
  priceMultiplier,
  salePrice,
  upgradeAvailable,
  upgradeCost,
} from '../src/game/data/upgrades';
import { formatLedger, formatMoney, moneyBundles, moneyTier } from '../src/game/data/currency';
import { GameEngine } from '../src/game/systems/GameEngine';
import { orderedQueue } from '../src/game/systems/CustomerSystem';
import { walkRoute } from '../src/game/systems/Navigation';
import { createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import { itemCount } from '../src/game/systems/InventorySystem';
import type { GameState, PlayerInput, UpgradeId, Vec2 } from '../src/game/types';

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Walking length of the manager's real route between two stations. */
function routeLength(state: GameState, from: Vec2, to: Vec2): number {
  let length = 0;
  let previous = from;
  for (const point of walkRoute(state, from, to, 'manager')) {
    length += distance(previous, point);
    previous = point;
  }
  return length;
}
const walkSeconds = (state: GameState, from: Vec2, to: Vec2) =>
  routeLength(state, from, to) / GAME_CONFIG.playerSpeed;

/**
 * A simple, honest player: harvest → stock → serve → collect, buying from a short
 * priority list. It is not optimal; it measures whether a new market hits the
 * flight-edition pacing targets without any fixture money.
 */
const PLAN: Array<[UpgradeId, number]> = [
  ['tomatoPlots', 1],
  ['carts', 1],
  ['cashier', 1],
  ['eggPlots', 1],
  ['helpers', 1],
  ['carts', 2],
  ['expansion', 1],
  ['pasteMachine', 1],
  ['brand', 1],
  ['customers', 1],
  ['carts', 4],
];

function playNewMarket(durationMs: number) {
  const engine = new GameEngine(createInitialState());
  const state = engine.state;
  const timeline: Record<string, number> = {};
  const mark = (key: string) => (timeline[key] ??= state.elapsed);
  let route: Vec2[] = [];
  let routeTarget: Vec2 | null = null;
  let replanIn = 0;

  const steer = (target: Vec2): PlayerInput => {
    const player = state.player;
    if (distance(player, target) < 2) return { x: 0, y: 0 };
    if (!routeTarget || distance(routeTarget, target) > 1 || replanIn <= 0 || !route.length) {
      route = walkRoute(state, player, target, 'manager');
      routeTarget = { ...target };
      replanIn = 10;
    }
    replanIn--;
    while (route.length > 1 && distance(player, route[0]) < 2) route.shift();
    const next = route[0] ?? target;
    const dx = next.x - player.x;
    const dy = next.y - player.y;
    // Inputs below 1 move proportionally, so the manager stops exactly on a waypoint.
    const step = (GAME_CONFIG.playerSpeed * state.walkSpeed * 50) / 1000;
    const length = Math.hypot(dx, dy);
    const scale = length > step ? 1 / length : 1 / step;
    return { x: dx * scale, y: dy * scale };
  };

  let harvesting = false;
  const decide = (): Vec2 => {
    const front = orderedQueue(state)[0];
    if (!state.cashier && front && ['QUEUEING', 'PAYING'].includes(front.state))
      return GAME_CONFIG.cashierSpot;
    // Like the on-screen guide: bank the register pile after serving.
    if (state.cashStacks.store.amount >= 10) return GAME_CONFIG.storeCash;
    const needs = (id: (typeof PRODUCTS)[number]['id']) =>
      state.shelfCapacities[id] - state.shelves[id] - state.inventory[id];
    const crop = PRODUCTS.find(
      (p) =>
        p.kind === 'farm' &&
        plotCount(state, p.id) > 0 &&
        state.farms[p.id].plots.some((plot) => plot.ready > 0) &&
        needs(p.id) > 0,
    );
    const carried = PRODUCTS.find(
      (p) => state.inventory[p.id] > 0 && state.shelves[p.id] < state.shelfCapacities[p.id],
    );
    const roomLeft = itemCount(state.inventory) < state.inventoryCapacity;
    // Fill the basket in one visit, then make one stocking trip.
    if (!carried) harvesting = true;
    if (!crop || !roomLeft) harvesting = false;
    if (harvesting && crop) {
      const plot = state.farms[crop.id].plots.findIndex((entry) => entry.ready > 0);
      return farmStandSpot(crop.id, plot);
    }
    if (carried) return shelfStandSpot(carried);
    if (state.cashStacks.store.amount > 0) return GAME_CONFIG.storeCash;
    return GAME_CONFIG.cashierSpot;
  };

  const shop = () => {
    for (const milestone of BUSINESS_MILESTONES) engine.career.claimMilestone(milestone.id);
    for (const [id, level] of PLAN) {
      if (state.upgrades[id] >= level) continue;
      if (!upgradeAvailable(state, id)) continue;
      if (state.money < upgradeCost(state, id)) return;
      if (engine.purchaseUpgrade(id)) mark(`buy:${id}:${state.upgrades[id]}`);
      return;
    }
  };

  let target = decide();
  while (state.elapsed < durationMs) {
    if (state.elapsed % 250 === 0) target = decide();
    if (state.elapsed % 1000 === 0) shop();
    engine.update(50, steer(target));
    engine.drainEvents();
    if (state.totalEarned > 0) mark('firstRevenue');
    if (state.money > 0) mark('firstCashInWallet');
    if (Object.keys(timeline).some((key) => key.startsWith('buy:'))) mark('firstUpgrade');
    if (state.upgrades.cashier || state.upgrades.helpers) mark('firstEmployee');
    if (state.upgrades.eggPlots) mark('eggCoop');
    if (state.upgrades.expansion) mark('firstExpansion');
  }
  return { engine, timeline };
}

describe('flight edition: compact start (R1)', () => {
  it('starts with one production, one stand and one checkout, close together', () => {
    const state = createInitialState();
    expect(state.unlockedProducts).toEqual(['tomato']);
    expect(plotCount(state, 'tomato')).toBe(1);
    expect(plotCount(state, 'egg')).toBe(0);
    const tomato = productById('tomato')!;
    const legs: Array<[string, Vec2, Vec2]> = [
      ['start → farm', GAME_CONFIG.playerStart, farmStandSpot('tomato', 0)],
      ['farm → stand', farmStandSpot('tomato', 0), shelfStandSpot(tomato)],
      ['stand → checkout', shelfStandSpot(tomato), GAME_CONFIG.cashierSpot],
      ['checkout → cash', GAME_CONFIG.cashierSpot, GAME_CONFIG.storeCash],
      ['cash → farm', GAME_CONFIG.storeCash, farmStandSpot('tomato', 0)],
    ];
    for (const [name, from, to] of legs) {
      const seconds = walkSeconds(state, from, to);
      expect(seconds, name).toBeGreaterThan(0);
      expect(seconds, name).toBeLessThanOrEqual(4);
    }
  });

  it('opens the egg stand as the first purchase, beside the entrance', () => {
    const engine = new GameEngine();
    engine.state.money = upgradeCost(engine.state, 'eggPlots');
    expect(engine.purchaseUpgrade('eggPlots')).toBe(true);
    expect(engine.state.unlockedProducts).toContain('egg');
    expect(plotCount(engine.state, 'egg')).toBe(1);
    const egg = productById('egg')!;
    expect(
      walkSeconds(engine.state, shelfStandSpot(egg), shelfStandSpot(productById('tomato')!)),
    ).toBeLessThanOrEqual(2.5);
  });

  it('keeps every nest a legacy market owned when it migrates to the flight layout', () => {
    const state = createInitialState();
    state.upgrades.eggPlots = 2; // Old meaning: the free nest plus two purchases.
    state.inventory.egg = 3;
    const legacy = JSON.parse(JSON.stringify({ ...state, layoutVersion: 5 }));
    legacy.unlockedProducts = ['tomato', 'egg'];
    const restored = validateSave(legacy)!;
    expect(restored.upgrades.eggPlots).toBe(3);
    expect(plotCount(restored, 'egg')).toBe(3);
    expect(restored.inventory.egg).toBe(3);
    expect(restored.layoutVersion).toBe(6);
    // A current save is never granted the free nest again.
    expect(validateSave(JSON.parse(JSON.stringify(restored)))!.upgrades.eggPlots).toBe(3);
    expect(validateSave(JSON.parse(JSON.stringify(createInitialState())))!.upgrades.eggPlots).toBe(
      0,
    );
  });
});

describe('flight edition: pacing (R2)', () => {
  it('reaches first sale, upgrade, employee and expansion on the target schedule', () => {
    const { engine, timeline } = playNewMarket(12 * 60_000);
    const seconds = Object.fromEntries(
      Object.entries(timeline).map(([key, ms]) => [key, Math.round(ms / 1000)]),
    );
    // Useful when rebalancing: `npx vitest run tests/flight-progression.test.ts`.
    console.info('Flight-edition bot timeline (s):', seconds);
    expect(timeline.firstRevenue).toBeLessThanOrEqual(30_000);
    expect(timeline.firstUpgrade).toBeLessThanOrEqual(120_000);
    expect(timeline.firstEmployee).toBeGreaterThanOrEqual(90_000);
    expect(timeline.firstEmployee).toBeLessThanOrEqual(300_000);
    expect(timeline.firstExpansion).toBeLessThanOrEqual(600_000);
    expect(engine.state.totalServed).toBeGreaterThan(40);
  }, 60_000);
});

describe('flight edition: long-term economy (R3)', () => {
  it('scales sale prices from dollars to billions with Premium brand', () => {
    const state = createInitialState();
    const tomato = productById('tomato')!;
    expect(salePrice(state, tomato)).toBe(5);
    state.upgrades.brand = 1;
    expect(salePrice(state, tomato)).toBe(8);
    state.upgrades.brand = 50;
    expect(salePrice(state, tomato)).toBeGreaterThan(1e9);
    expect(priceMultiplier(50)).toBeGreaterThan(1e8);
  });

  it('keeps every upgrade price and a max-level basket within exact integer money', () => {
    const state = createInitialState();
    for (const upgrade of UPGRADES) {
      state.upgrades[upgrade.id] = upgrade.maxLevel - 1;
      expect(Number.isSafeInteger(upgradeCost(state, upgrade.id)), upgrade.id).toBe(true);
    }
    state.upgrades.brand = 50;
    const richest = Math.max(...PRODUCTS.map((p) => salePrice(state, p)));
    // Six items plus the personal tip, many thousands of times over, stays exact.
    expect(Number.isSafeInteger(richest * 6 * 1.5 * 10_000)).toBe(true);
    state.upgrades.brand = 49;
    expect(upgradeCost(state, 'brand')).toBeGreaterThan(1e12); // The last level costs trillions.
  });

  it('keeps Premium brand behind the first expansion and pays for itself quickly', () => {
    const engine = new GameEngine();
    engine.state.money = 10_000;
    expect(engine.purchaseUpgrade('brand')).toBe(false);
    engine.state.upgrades.expansion = 1;
    expect(engine.purchaseUpgrade('brand')).toBe(true);
    expect(engine.state.upgrades.brand).toBe(1);
  });

  it('describes money in K / M / B / T tiers for the shared currency visuals', () => {
    expect(formatMoney(950)).toBe('$950');
    expect(formatMoney(12_500)).toBe('$12.5K');
    expect(formatMoney(100_000)).toBe('$100K');
    expect(formatMoney(3_400_000)).toBe('$3.4M');
    expect(formatMoney(1_050_000_000)).toBe('$1.05B');
    expect(formatMoney(7_000_000_000_000)).toBe('$7T');
    expect(formatLedger(999_999)).toBe('$999,999');
    expect(formatLedger(2_500_000)).toBe('$2.5M');
    expect(moneyTier(5).id).toBe('base');
    expect(moneyTier(2_000).bundle).toBe('green');
    expect(moneyTier(2e6).bundle).toBe('blue');
    expect(moneyTier(2e9).bundle).toBe('purple');
    expect(moneyTier(2e12).bundle).toBe('gold');
    expect(moneyBundles(2_350_000)).toEqual([
      { tier: 'M', count: 2 },
      { tier: 'K', count: 350 },
    ]);
  });
});

it('places no starter-area harvest circle on a customer or stand footprint', () => {
  const state = createInitialState();
  const tomato = productById('tomato')!;
  for (let i = 0; i < tomato.maxPlots; i++) {
    const plot = plotPosition('tomato', i);
    expect(distance(plot, tomato.shelf)).toBeGreaterThan(200);
    expect(distance(plot, GAME_CONFIG.helperHub)).toBeGreaterThan(100);
  }
  expect(
    walkRoute(state, GAME_CONFIG.playerStart, farmStandSpot('tomato', 0)).length,
  ).toBeGreaterThan(0);
});
