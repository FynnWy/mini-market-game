/**
 * AP1D-A layout 7 (compact growth), measured on the real engine. Replaces the proposal checks of
 * step 1: every position comes from src/game/data/layout.ts, every route from Navigation.
 *
 * B1: all 50 checkout slots (GAME_CONFIG.customerMax) in every building state, plus max-load runs.
 * B2: purchase orders the existing upgrade rules allow, with every active pad reachable.
 * B3: routes between the real interaction points, and the starter loop walked by the engine.
 * Saves: one-time 6 ↔ 7 migration, mid-service and mid-delivery, no phantom purchases.
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { departmentServicePosition } from '../src/game/data/departments';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import {
  COMPACT_LAYOUT,
  COMPACT_SHELVES,
  COMPACT_ZONES,
  FLIGHT_LAYOUT,
  farmSpot,
  geometryKey,
  helperHubPosition,
  layoutSolids,
  machineLoadingSpot,
  machinePosition,
  machineSpot,
  plotAt,
  queueApproach,
  queueSlot,
  shelfPosition,
  shopperSpot,
  standBuilt,
  standSpot,
  trashPosition,
  zoneAt,
  zoneOpen,
  type LayoutVersion,
} from '../src/game/data/layout';
import { MACHINES } from '../src/game/data/machines';
import { OFFICE } from '../src/game/data/office';
import { PRODUCTS, emptyItems, plotCount } from '../src/game/data/products';
import { ACCOUNTANT_PAD, PURCHASE_PAD, purchasePadViews } from '../src/game/data/purchasePads';
import { cartCapacity, upgradeById } from '../src/game/data/upgrades';
import { orderedQueue } from '../src/game/systems/CustomerSystem';
import { itemCount } from '../src/game/systems/InventorySystem';
import { GameEngine } from '../src/game/systems/GameEngine';
import { canStand, clearWalk, walkRoute } from '../src/game/systems/Navigation';
import { SaveSystem, createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type {
  CustomerData,
  GameState,
  SaveRepository,
  MachineId,
  ProductId,
  UpgradeId,
  Vec2,
} from '../src/game/types';
import { layoutSvg } from './sim/layoutDiagram';

type Upgrades = Partial<Record<UpgradeId, number>>;
type Access = 'public' | 'manager';
const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const SHOPPER_SPACING = 26;

/** A real AP1 engine on the given layout, with these upgrades owned. */
function market(upgrades: Upgrades = {}, layout: LayoutVersion = COMPACT_LAYOUT): GameEngine {
  const state = createInitialState();
  Object.assign(state.upgrades, upgrades);
  applyUpgradeEffects(state);
  const engine = new GameEngine(state, { ap1: true, layout });
  engine.securityProtected = true;
  return engine;
}

/** Length of the engine's route, or Infinity if there is none. */
function routeLength(state: GameState, from: Vec2, to: Vec2, access: Access): number {
  if (!canStand(state, to, access)) return Infinity;
  if (clearWalk(state, from, to, access)) return distance(from, to);
  const route = walkRoute(state, from, to, access);
  if (!route.length) return Infinity;
  let length = 0;
  let at = from;
  for (const point of route) {
    length += distance(at, point);
    at = point;
  }
  return length;
}
const reachable = (state: GameState, from: Vec2, to: Vec2, access: Access) =>
  Number.isFinite(routeLength(state, from, to, access));

function segmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

// ---------------------------------------------------------------------------------------------
// Building states and purchase orders (B2).

const ALL_MACHINES: Upgrades = {
  pasteMachine: 1,
  coffeeMachine: 1,
  strawberryBeds: 1,
  jamKettle: 1,
  wheatPlots: 1,
  breadOven: 1,
  juicePress: 1,
  grillMachine: 1,
  dairyMachine: 1,
};
/** Representative states, from the starter shop to the full market. */
const STATES: Array<[string, Upgrades]> = [
  ['start', {}],
  ['coop', { eggPlots: 1 }],
  ['corn without coop', { corn: 1 }],
  ['eggs + corn', { eggPlots: 2, corn: 1, cornPlots: 1, cashier: 1, helpers: 1 }],
  ['second checkout, no expansion', { cashier: 1, secondCashier: 1 }],
  ['expansion 1, no coop', { expansion: 1 }],
  ['expansion 1', { eggPlots: 1, corn: 1, expansion: 1, pasteMachine: 1 }],
  ['expansion 2, skipped extras', { expansion: 2 }],
  [
    'expansion 2',
    { eggPlots: 1, expansion: 2, pasteMachine: 1, coffeeMachine: 1, strawberryBeds: 1 },
  ],
  ['expansion 3, no coop or corn', { expansion: 3, wheatPlots: 1, juicePress: 1 }],
  ['expansion 3', { eggPlots: 1, corn: 1, expansion: 3, ...ALL_MACHINES, dairyMachine: 0 }],
  ['expansion 4, no coop or corn', { expansion: 4, dairyMachine: 1 }],
  [
    'full market',
    {
      eggPlots: 5,
      corn: 1,
      cornPlots: 4,
      tomatoPlots: 4,
      coffeePlots: 4,
      carrotPlots: 7,
      cowPlots: 4,
      expansion: 4,
      ...ALL_MACHINES,
      strawberryBeds: 3,
      wheatPlots: 3,
      cashier: 1,
      secondCashier: 1,
      driveThrough: 1,
      helpers: 20,
    },
  ],
];

/** Purchase sequences the existing rules allow, each bought through the engine. */
const ORDERS: Array<[string, UpgradeId[]]> = [
  ['expansions without the chicken coop', ['expansion', 'expansion', 'expansion', 'expansion']],
  [
    'second checkout before the production wing',
    ['cashier', 'secondCashier', 'eggPlots', 'expansion', 'pasteMachine'],
  ],
  ['corn from Manage without the coop', ['corn', 'cornPlots', 'expansion', 'expansion']],
  [
    'late machines after every expansion',
    [
      'expansion',
      'expansion',
      'expansion',
      'expansion',
      'dairyMachine',
      'juicePress',
      'wheatPlots',
      'breadOven',
      'corn',
      'grillMachine',
      'strawberryBeds',
      'jamKettle',
      'coffeeMachine',
      'pasteMachine',
    ],
  ],
  [
    'typical order',
    [
      'tomatoPlots',
      'eggPlots',
      'cashier',
      'helpers',
      'expansion',
      'pasteMachine',
      'corn',
      'expansion',
      'coffeeMachine',
      'strawberryBeds',
      'jamKettle',
      'coffeePlots',
      'expansion',
      'wheatPlots',
      'breadOven',
      'carrotPlots',
      'juicePress',
      'grillMachine',
      'expansion',
      'cowPlots',
      'dairyMachine',
      'driveThrough',
      'driveRunner',
      'driveCashier',
      'secondCashier',
    ],
  ],
];

/** Buy through the engine with every non-layout gate met: no new prerequisite may block it. */
function buy(engine: GameEngine, id: UpgradeId): void {
  const { state } = engine;
  state.money = 1e15;
  state.xp = 1e9;
  state.totalServed = Math.max(state.totalServed, 10_000);
  expect(engine.purchaseUpgrade(id), `buy ${id}`).toBe(true);
}

/** Interaction spots a purchase pad must not cover (pad radius 46). */
function workSpots(
  state: GameState,
): Array<{ name: string; at: Vec2; reach: number; farm?: ProductId }> {
  const spots: Array<{ name: string; at: Vec2; reach: number; farm?: ProductId }> = [];
  for (const product of PRODUCTS) {
    if (standBuilt(state, product))
      spots.push({ name: `${product.id} stand`, at: shelfPosition(state, product), reach: 70 });
    for (let i = 0; i < plotCount(state, product.id); i++)
      spots.push({
        name: `${product.id} plot ${i}`,
        at: plotAt(state, product.id, i),
        reach: 55,
        farm: product.id,
      });
  }
  for (const machine of MACHINES)
    if (state.upgrades[machine.upgrade])
      spots.push({
        name: `${machine.id} machine`,
        at: machineLoadingSpot(state, machine),
        reach: 70,
      });
  spots.push(
    { name: 'checkout 1', at: GAME_CONFIG.cashierSpot, reach: 70 },
    { name: 'cash 1', at: GAME_CONFIG.storeCash, reach: 42 },
    { name: 'trash', at: trashPosition(state), reach: 70 },
  );
  if (state.upgrades.secondCashier)
    spots.push(
      { name: 'checkout 2', at: GAME_CONFIG.secondCashierSpot, reach: 70 },
      { name: 'cash 2', at: GAME_CONFIG.secondCash, reach: 42 },
    );
  return spots;
}

/** Everything the player, helpers and shoppers must reach in this state; returns problems. */
function worldProblems(state: GameState): string[] {
  const problems: string[] = [];
  const start = GAME_CONFIG.playerStart;
  const hub = helperHubPosition(state);
  const inside = { x: GAME_CONFIG.entrance.x, y: 820 };
  const need = (ok: boolean, text: string) => ok || problems.push(text);
  for (const product of PRODUCTS) {
    if (state.unlockedProducts.includes(product.id))
      need(standBuilt(state, product), `${product.id} unlocked without its stand`);
    if (standBuilt(state, product)) {
      need(reachable(state, start, standSpot(state, product), 'manager'), `${product.id} stand`);
      need(
        reachable(state, hub, standSpot(state, product, 65), 'public'),
        `${product.id} stocking`,
      );
      for (let i = 0; i < 6; i++)
        need(
          reachable(state, inside, shopperSpot(state, product, i), 'public'),
          `${product.id} pocket ${i}`,
        );
    }
    const plots = plotCount(state, product.id);
    for (let i = 0; i < plots; i++) {
      need(
        reachable(state, hub, plotAt(state, product.id, i), 'public'),
        `${product.id} plot ${i}`,
      );
      need(
        reachable(state, start, farmSpot(state, product.id, i), 'manager'),
        `${product.id} field ${i}`,
      );
    }
  }
  for (const machine of MACHINES)
    if (state.upgrades[machine.upgrade]) {
      need(
        reachable(state, hub, machineLoadingSpot(state, machine), 'public'),
        `${machine.id} loading`,
      );
      need(
        reachable(state, start, machineSpot(state, machine), 'manager'),
        `${machine.id} machine`,
      );
    }
  const trash = trashPosition(state);
  need(reachable(state, start, { x: trash.x, y: trash.y + 50 }, 'manager'), 'trash');
  need(reachable(state, start, hub, 'manager'), 'helper hub');
  for (const worker of state.workers) need(canStand(state, worker), `helper ${worker.id} start`);
  for (const [name, at] of [
    ['checkout 1', GAME_CONFIG.cashierSpot],
    ['cash 1', GAME_CONFIG.storeCash],
    ['vault', OFFICE.vaultCollect],
    ...(state.upgrades.secondCashier
      ? [
          ['checkout 2', GAME_CONFIG.secondCashierSpot],
          ['cash 2', GAME_CONFIG.secondCash],
        ]
      : []),
    ...(state.upgrades.driveThrough ? [['drive-through', GAME_CONFIG.driveThroughPlayerSpot]] : []),
  ] as Array<[string, Vec2]>)
    need(reachable(state, start, at, 'manager'), name);
  // Shoppers walk these straight segments without navigation.
  const walkIn = [
    GAME_CONFIG.customerSpawn,
    GAME_CONFIG.cartStation,
    GAME_CONFIG.entranceOutside,
    GAME_CONFIG.entrance,
    inside,
  ];
  for (let i = 1; i < walkIn.length; i++)
    need(clearWalk(state, walkIn[i - 1], walkIn[i]), `walk-in segment ${i}`);
  need(clearWalk(state, GAME_CONFIG.cartStation, GAME_CONFIG.customerExit), 'walk-out');
  // Every active pad is visible, standable, reachable and clear of work spots and other pads.
  const pads = purchasePadViews(state);
  const spots = workSpots(state);
  for (const pad of pads) {
    need(reachable(state, start, pad.position, 'manager'), `pad ${pad.id} reachable`);
    const farm = PRODUCTS.find(
      (p) => p.plotUpgrade === pad.upgrade || p.unlockUpgrade === pad.upgrade,
    );
    for (const spot of spots)
      if (
        !(farm && spot.farm === farm.id) &&
        distance(pad.position, spot.at) < PURCHASE_PAD.radius + spot.reach
      )
        problems.push(`pad ${pad.id} covers ${spot.name}`);
    for (const other of pads)
      if (other !== pad && distance(pad.position, other.position) < 2 * PURCHASE_PAD.radius)
        problems.push(`pad ${pad.id} overlaps pad ${other.id}`);
  }
  return [...new Set(problems)];
}

/** B1: the 50 slots, their order and every approach lane in this state; returns problems. */
function queueProblems(state: GameState): string[] {
  const problems: string[] = [];
  const slots = Array.from({ length: GAME_CONFIG.customerMax }, (_, i) => queueSlot(state, i));
  const keepOut: Array<[string, Vec2]> = [['tomato service point', departmentServicePosition()]];
  const origins: Array<[string, Vec2]> = [];
  for (const product of PRODUCTS)
    if (standBuilt(state, product)) {
      keepOut.push([`${product.id} stocking`, standSpot(state, product, 65)]);
      keepOut.push([`${product.id} stand spot`, standSpot(state, product)]);
      for (let i = 0; i < 6; i++)
        keepOut.push([`${product.id} pocket ${i}`, shopperSpot(state, product, i)]);
      origins.push(
        [product.id, shopperSpot(state, product, 0)],
        [`${product.id} pocket 5`, shopperSpot(state, product, 5)],
      );
    }
  slots.forEach((slot, i) => {
    if (!canStand(state, slot)) problems.push(`slot ${i} blocked`);
    if (compactLayoutState(state) && zoneAt(slot)?.id !== 'shop')
      problems.push(`slot ${i} outside the starter shop`);
    for (const [name, at] of keepOut)
      if (distance(slot, at) < 30) problems.push(`slot ${i} on ${name}`);
    if (segmentDistance(slot, GAME_CONFIG.entrance, { x: GAME_CONFIG.entrance.x, y: 820 }) < 30)
      problems.push(`slot ${i} on the walk-in`);
    for (let j = 0; j < i; j++)
      if (distance(slot, slots[j]) < 38) problems.push(`slots ${j} and ${i} closer than 38`);
    if (i > 0 && !clearWalk(state, slots[i - 1], slot))
      problems.push(`slots ${i - 1}→${i} blocked`);
  });
  // A shopper joining slot i passes only free slots (j > i) on its lanes.
  for (const [name, origin] of origins)
    for (let i = 0; i < slots.length; i++) {
      const [first, ...lanes] = queueApproach(state, origin, i);
      if (!reachable(state, origin, first, 'public'))
        problems.push(`${name} → slot ${i}: no route`);
      const legs = [first, ...lanes];
      for (let k = 1; k < legs.length; k++) {
        if (!clearWalk(state, legs[k - 1], legs[k]))
          problems.push(`${name} → slot ${i}: lane ${k} blocked`);
        for (let j = 0; j < i; j++)
          if (segmentDistance(slots[j], legs[k - 1], legs[k]) < SHOPPER_SPACING)
            problems.push(`${name} → slot ${i}: lane ${k} passes slot ${j}`);
      }
    }
  return [...new Set(problems)];
}
const compactLayoutState = (state: GameState) => state.layoutVersion === COMPACT_LAYOUT;

describe('AP1D layout 7: source of truth', () => {
  it('tiles the 2000 × 720 store with six disjoint zones that hold every stand', () => {
    const rects = COMPACT_ZONES.flatMap((zone) => zone.rects);
    for (const [i, a] of rects.entries())
      for (const b of rects.slice(i + 1))
        expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).toBe(
          false,
        );
    const area = rects.reduce((sum, r) => sum + (r.right - r.left) * (r.bottom - r.top), 0);
    expect(area).toBe(2000 * 720);
    for (const id of Object.keys(COMPACT_SHELVES) as ProductId[])
      expect(zoneAt(COMPACT_SHELVES[id]), id).toBeDefined();
  });

  it('keeps the tomato stand, its service point, checkouts, cash and entrance where they were', () => {
    const flight = createInitialState();
    const compact = market().state;
    expect(compact.layoutVersion).toBe(COMPACT_LAYOUT);
    expect(shelfPosition(compact, 'tomato')).toEqual(shelfPosition(flight, 'tomato'));
    expect(standSpot(compact, 'tomato')).toEqual(departmentServicePosition());
    expect(queueSlot(compact, 0)).toEqual(GAME_CONFIG.queueStart);
  });

  it('runs layout 7 only for an AP1 engine that asks for it explicitly (B4)', () => {
    const layoutOf = (options?: ConstructorParameters<typeof GameEngine>[1]) =>
      new GameEngine(createInitialState(), options).state.layoutVersion;
    expect(layoutOf()).toBe(FLIGHT_LAYOUT);
    expect(layoutOf({ layout: 7 })).toBe(FLIGHT_LAYOUT);
    // The renderer still draws layout 6, so AP1 defaults to it.
    expect(layoutOf({ ap1: true })).toBe(FLIGHT_LAYOUT);
    expect(layoutOf({ ap1: true, layout: 6 })).toBe(FLIGHT_LAYOUT);
    expect(layoutOf({ ap1: true, layout: 7 })).toBe(COMPACT_LAYOUT);
  });

  it('gives every geometry its own navigation key, across layouts and engines', () => {
    const seen = new Map<string, string>();
    for (const layout of [6, 7] as const)
      for (const [name, upgrades] of STATES) {
        const state = market(upgrades, layout).state;
        const key = geometryKey(state);
        const solids = JSON.stringify(layoutSolids(state));
        if (seen.has(key)) expect(seen.get(key), `${layout} ${name}`).toBe(solids);
        seen.set(key, solids);
      }
    // A Flight and an AP1 engine in one process: a layout-7 wall is not a layout-6 wall.
    const flight = new GameEngine(createInitialState()).state;
    const compact = market().state;
    const westWall = { x: 1000, y: 900 };
    expect(canStand(flight, westWall)).toBe(true);
    expect(canStand(compact, westWall)).toBe(false);
    expect(canStand(flight, westWall)).toBe(true);
    // The egg stand blocks walking from the moment it is bought, in both layouts.
    for (const engine of [new GameEngine(createInitialState()), market()]) {
      const egg = shelfPosition(engine.state, 'egg');
      expect(canStand(engine.state, egg)).toBe(true);
      buy(engine, 'eggPlots');
      expect(canStand(engine.state, egg)).toBe(false);
    }
  });
});

describe('AP1D layout 7: B2 building states and purchase orders', () => {
  for (const [name, upgrades] of STATES)
    it(`${name}: stands, plots, machines, stations and pads are reachable`, () => {
      const { state } = market(upgrades);
      expect(worldProblems(state)).toEqual([]);
    });

  for (const [name, order] of ORDERS)
    it(`${name}: every purchase works and leaves a reachable market`, () => {
      const engine = market();
      expect(worldProblems(engine.state)).toEqual([]);
      for (const id of order) {
        const before = engine.state.upgrades[id];
        buy(engine, id);
        expect(engine.state.upgrades[id]).toBe(before + 1);
        expect(worldProblems(engine.state), `after ${id}`).toEqual([]);
        expect(canStand(engine.state, engine.state.player, 'manager'), `player after ${id}`).toBe(
          true,
        );
      }
    });

  it('opens zones only with existing purchases', () => {
    const { state } = market();
    expect(COMPACT_ZONES.filter((z) => z.open(state)).map((z) => z.id)).toEqual(['shop']);
    expect(zoneOpen(market({ eggPlots: 1 }).state, 'market')).toBe(true);
    expect(zoneOpen(market({ corn: 1 }).state, 'market')).toBe(true);
    expect(zoneOpen(market({ cashier: 1, secondCashier: 1 }).state, 'production')).toBe(true);
    expect(standBuilt(market({ expansion: 1 }).state, 'corn')).toBe(false);
    expect(standBuilt(market({ corn: 1 }).state, 'corn')).toBe(true);
    // No upgrade gained a prerequisite (the full map is bought in ORDERS through the engine).
    expect(upgradeById('expansion').requires).toBeUndefined();
  });
});

describe('AP1D layout 7: B1 checkout queue for 50 customers', () => {
  it('holds GAME_CONFIG.customerMax shoppers: AP1 reaches 50 carts at every expansion', () => {
    for (let expansion = 0; expansion <= 4; expansion++)
      expect(cartCapacity(market({ expansion, carts: 47 }).state)).toBe(GAME_CONFIG.customerMax);
    expect(GAME_CONFIG.customerMax).toBe(50);
  });

  for (const [name, upgrades] of STATES)
    it(`${name}: 50 slots in the starter shop, lanes past free slots only`, () => {
      expect(queueProblems(market(upgrades).state)).toEqual([]);
    });

  const LOADS: Array<[string, Upgrades]> = [
    ['starter shop', {}],
    ['eggs + corn', { eggPlots: 1, corn: 1 }],
    ['production wing', { eggPlots: 1, corn: 1, expansion: 1, pasteMachine: 1 }],
    [
      'full market',
      {
        eggPlots: 1,
        corn: 1,
        expansion: 4,
        ...ALL_MACHINES,
      },
    ],
  ];
  for (const [name, upgrades] of LOADS)
    it(`${name}: 50 shoppers from every stand take all 50 slots, then all pay`, () => {
      const engine = market({ ...upgrades, carts: 47 });
      const { state } = engine;
      state.player = { x: 1100, y: 1300 };
      const stands = PRODUCTS.filter(
        (p) => state.unlockedProducts.includes(p.id) && standBuilt(state, p),
      );
      const perStand = new Map<ProductId, number>();
      for (let i = 0; i < GAME_CONFIG.customerMax; i++) {
        const product = stands[i % stands.length];
        const index = perStand.get(product.id) ?? 0;
        perStand.set(product.id, index + 1);
        const basket = emptyItems();
        basket[product.id] = 1;
        const customer: CustomerData = {
          id: i + 1,
          ...shopperSpot(state, product, index),
          state: 'WAITING_FOR_PRODUCT',
          targetProduct: product.id,
          targetQuantity: 1,
          basketCapacity: 1,
          basket,
          color: 0,
          waitTime: 0,
          path: [],
        };
        state.customers.push(customer);
      }
      // Nobody serves for a minute: the snake fills completely.
      const run = new GameEngine(state, { ap1: true, layout: COMPACT_LAYOUT });
      run.securityProtected = true;
      const misplaced: string[] = [];
      for (let t = 0; t < 60_000; t += 50) {
        run.update(50);
        for (const c of state.customers)
          if (!canStand(state, c)) misplaced.push(`${c.id} blocked at ${t}`);
      }
      expect(misplaced).toEqual([]);
      const queue = orderedQueue(state);
      expect(queue).toHaveLength(GAME_CONFIG.customerMax);
      queue.forEach((customer, i) => {
        expect(customer.state, `slot ${i}`).toBe('QUEUEING');
        expect(distance(customer, queueSlot(state, i)), `slot ${i}`).toBeLessThan(3);
        expect(zoneAt(customer)?.id, `slot ${i}`).toBe('shop');
      });
      // A fast cashier then serves everyone; nobody gives up.
      state.upgrades.cashier = 25;
      applyUpgradeEffects(state);
      const served = state.totalServed;
      for (let t = 0; t < 120_000 && state.totalServed - served < 50; t += 50) run.update(50);
      expect(state.totalServed - served).toBe(GAME_CONFIG.customerMax);
      expect(state.totalWalkouts).toBe(0);
    }, 60_000);

  it('runs six minutes at 50 carts with a slow till without stranding anyone', () => {
    const engine = market({
      eggPlots: 2,
      corn: 1,
      carts: 47,
      customers: 13,
      cashier: 1,
      helpers: 3,
    });
    const { state } = engine;
    state.departments.tomato.staff = 2;
    for (const p of PRODUCTS)
      if (state.unlockedProducts.includes(p.id)) state.shelves[p.id] = state.shelfCapacities[p.id];
    state.player = { x: 1100, y: 1300 };
    const still = new Map<number, { at: Vec2; since: number }>();
    let longestStill = 0;
    let queueMax = 0;
    const servedByMinute: number[] = [];
    for (let t = 0; t < 6 * 60_000; t += 50) {
      engine.update(50);
      const queue = orderedQueue(state);
      queueMax = Math.max(queueMax, queue.length);
      for (const c of state.customers) {
        expect(canStand(state, c), `customer ${c.id}`).toBe(true);
        if (c.state !== 'MOVING_TO_CHECKOUT') {
          still.delete(c.id);
          continue;
        }
        const last = still.get(c.id);
        if (!last || distance(last.at, c) > 1)
          still.set(c.id, { at: { x: c.x, y: c.y }, since: t });
        else longestStill = Math.max(longestStill, t - last.since);
      }
      for (const c of queue)
        if (c.state !== 'MOVING_TO_CHECKOUT') expect(zoneAt(c)?.id, `queued ${c.id}`).toBe('shop');
      if ((t + 50) % 60_000 === 0) servedByMinute.push(state.totalServed);
    }
    expect(queueMax).toBeGreaterThanOrEqual(40);
    // Walking shoppers may pause for each other, never stall in a lane.
    expect(longestStill).toBeLessThan(15_000);
    for (let m = 1; m < servedByMinute.length; m++)
      expect(servedByMinute[m] - servedByMinute[m - 1], `minute ${m + 1}`).toBeGreaterThan(5);
  }, 120_000);
});

// ---------------------------------------------------------------------------------------------
// B3: routes between real interaction points.

/** A route between interaction points; several candidates mean "whichever is nearer". */
interface Leg {
  name: string;
  from: (s: GameState) => Vec2 | Vec2[];
  to: (s: GameState) => Vec2 | Vec2[];
  speed: number;
  access: Access;
}
/**
 * The player works a stand or machine from anywhere within GAME_CONFIG.interactionRadius (70 px)
 * of its centre, so either long side (50 px out) is a real interaction point. Helpers use fixed
 * points instead (stocking spot, loading spot), and so do these legs for them.
 */
const bothSides = (centre: Vec2, front: Vec2): Vec2[] => [
  front,
  { x: 2 * centre.x - front.x, y: 2 * centre.y - front.y },
];
const standSides = (s: GameState, id: ProductId) =>
  bothSides(shelfPosition(s, id), standSpot(s, id));
const machineSides = (s: GameState, id: MachineId) =>
  bothSides(machinePosition(s, id), machineSpot(s, id));
const PLAYER = GAME_CONFIG.playerSpeed;
const HELPER = GAME_CONFIG.helperBaseSpeed;
const SHOPPER = GAME_CONFIG.customerSpeed;
const fixed = (p: Vec2) => () => p;
const pad = (id: string) => (s: GameState) =>
  purchasePadViews(s).find((v) => v.id === id)!.position;
/** The starter loop: harvest point, tomato service point (also where the stand is stocked), till, cash. */
const LOOP: Array<[string, (s: GameState) => Vec2]> = [
  ['tomato field', (s) => farmSpot(s, 'tomato', 0)],
  ['tomato service point', () => departmentServicePosition()],
  ['checkout 1', fixed(GAME_CONFIG.cashierSpot)],
  ['cash 1', fixed(GAME_CONFIG.storeCash)],
];
const STARTER_PADS: Leg[] = ['tomatoPlant', 'cashier', 'helper', 'chickenCoop', 'expansion'].map(
  (id) => ({
    name: `cash 1 → ${id} pad`,
    from: fixed(GAME_CONFIG.storeCash),
    to: pad(id),
    speed: PLAYER,
    access: 'manager',
  }),
);
const STARTER_WORKERS: Leg[] = [
  {
    name: 'shopper: entrance → tomato pocket',
    from: fixed(GAME_CONFIG.entrance),
    to: (s) => shopperSpot(s, 'tomato', 0),
    speed: SHOPPER,
    access: 'public',
  },
  {
    name: 'shopper: tomato pocket → checkout',
    from: (s) => shopperSpot(s, 'tomato', 0),
    to: fixed(GAME_CONFIG.queueStart),
    speed: SHOPPER,
    access: 'public',
  },
  {
    name: 'shopper: checkout → entrance',
    from: fixed(GAME_CONFIG.queueStart),
    to: fixed(GAME_CONFIG.entrance),
    speed: SHOPPER,
    access: 'public',
  },
  {
    name: 'helper: hub → tomato plot',
    from: (s) => helperHubPosition(s),
    to: (s) => plotAt(s, 'tomato', 0),
    speed: HELPER,
    access: 'public',
  },
  {
    name: 'helper: tomato plot → stocking spot',
    from: (s) => plotAt(s, 'tomato', 0),
    to: (s) => standSpot(s, 'tomato', 65),
    speed: HELPER,
    access: 'public',
  },
];
/** Player and helper legs of one product family, at the points each really uses. */
function familyLegs(raw: ProductId, machine: MachineId | null): Leg[] {
  const output = machine ? MACHINES.find((m) => m.id === machine)!.output : null;
  const legs: Leg[] = [
    {
      name: `${raw} field → ${raw} stand`,
      from: (s) => farmSpot(s, raw, 0),
      to: (s) => standSides(s, raw),
      speed: PLAYER,
      access: 'manager',
    },
    {
      name: `helper: ${raw} plot → ${raw} stocking`,
      from: (s) => plotAt(s, raw, 0),
      to: (s) => standSpot(s, raw, 65),
      speed: HELPER,
      access: 'public',
    },
  ];
  if (machine && output)
    legs.push(
      {
        name: `${raw} field → ${machine} machine`,
        from: (s) => farmSpot(s, raw, 0),
        to: (s) => machineSides(s, machine),
        speed: PLAYER,
        access: 'manager',
      },
      {
        name: `${machine} machine → ${output} stand`,
        from: (s) => machineSides(s, machine),
        to: (s) => standSides(s, output),
        speed: PLAYER,
        access: 'manager',
      },
      {
        name: `helper: ${raw} plot → ${machine} loading`,
        from: (s) => plotAt(s, raw, 0),
        to: (s) => machineLoadingSpot(s, machine),
        speed: HELPER,
        access: 'public',
      },
      {
        name: `helper: ${machine} loading → ${output} stocking`,
        from: (s) => machineLoadingSpot(s, machine),
        to: (s) => standSpot(s, output, 65),
        speed: HELPER,
        access: 'public',
      },
    );
  return legs;
}
/** What the typical order owns at expansion n: the machines each expansion brings (contract §7). */
const machinesAt = (n: number): Upgrades => ({
  ...(n >= 1 ? { pasteMachine: 1 } : {}),
  ...(n >= 2 ? { coffeeMachine: 1, strawberryBeds: 1, jamKettle: 1 } : {}),
  ...(n >= 3 ? { wheatPlots: 1, grillMachine: 1, breadOven: 1, juicePress: 1 } : {}),
  ...(n >= 4 ? { dairyMachine: 1, cashier: 1, secondCashier: 1 } : {}),
});
const MARKET: Upgrades = { eggPlots: 1, corn: 1 };
const stageAt = (n: number): Upgrades => ({ ...MARKET, expansion: n, ...machinesAt(n) });
/** Each family at the expansion where it opens, after the coop and corn, as the contract measured. */
const FAMILIES: Array<{ opens: number; raw: ProductId; machine: MachineId | null }> = [
  { opens: 0, raw: 'egg', machine: null },
  { opens: 0, raw: 'corn', machine: null },
  { opens: 1, raw: 'tomato', machine: 'paste' },
  { opens: 2, raw: 'coffee', machine: 'coffee' },
  { opens: 2, raw: 'strawberry', machine: 'kettle' },
  { opens: 3, raw: 'corn', machine: 'grill' },
  { opens: 3, raw: 'wheat', machine: 'oven' },
  { opens: 3, raw: 'carrot', machine: 'press' },
  { opens: 4, raw: 'milk', machine: 'dairy' },
];
const familyName = (f: (typeof FAMILIES)[number]) =>
  `${f.raw}${f.machine ? ` / ${f.machine}` : ''}`;

function measure(legs: Leg[], upgrades: Upgrades) {
  const before = market(upgrades, FLIGHT_LAYOUT).state;
  const after = market(upgrades, COMPACT_LAYOUT).state;
  const seconds = (state: GameState, leg: Leg) => {
    const list = (p: Vec2 | Vec2[]) => (Array.isArray(p) ? p : [p]);
    let best = Infinity;
    for (const from of list(leg.from(state)))
      if (canStand(state, from, leg.access))
        for (const to of list(leg.to(state)))
          best = Math.min(best, routeLength(state, from, to, leg.access));
    return best / leg.speed;
  };
  return legs.map((leg) => ({
    name: leg.name,
    before: seconds(before, leg),
    after: seconds(after, leg),
  }));
}
/** Office and drive-through walks (unchanged stations, but the store around them changes). */
const OTHER_LEGS: Leg[] = [
  ['accountant pad → cash 1', ACCOUNTANT_PAD, GAME_CONFIG.storeCash],
  ['cash 1 → drive cash', GAME_CONFIG.storeCash, GAME_CONFIG.driveCash],
  ['cash 1 → cash 2', GAME_CONFIG.storeCash, GAME_CONFIG.secondCash],
].map(([name, from, to]) => ({
  name: name as string,
  from: fixed(from as Vec2),
  to: fixed(to as Vec2),
  speed: PLAYER,
  access: 'manager' as const,
}));
const loopLegs: Leg[] = LOOP.map(([name, from], i) => ({
  name: `${name} → ${LOOP[(i + 1) % LOOP.length][0]}`,
  from,
  to: LOOP[(i + 1) % LOOP.length][1],
  speed: PLAYER,
  access: 'manager',
}));

/** Walk the closed loop with the real engine: movement, collision and substeps included. */
function walkLoop(layout: LayoutVersion): number[] {
  const engine = market({}, layout);
  const { state } = engine;
  state.player = { ...LOOP[0][1](state) };
  const times: number[] = [];
  for (let i = 1; i <= LOOP.length; i++) {
    const target = LOOP[i % LOOP.length][1](state);
    let route = walkRoute(state, state.player, target, 'manager');
    let elapsed = 0;
    while (distance(state.player, target) > 2 && elapsed < 20_000) {
      while (route.length > 1 && distance(state.player, route[0]) < 2) route.shift();
      const next = route[0] ?? target;
      const step = (PLAYER * state.walkSpeed * 50) / 1000;
      const dx = next.x - state.player.x;
      const dy = next.y - state.player.y;
      const length = Math.hypot(dx, dy);
      const scale = length > step ? 1 / length : 1 / step;
      const before = { ...state.player };
      engine.update(50, { x: dx * scale, y: dy * scale });
      elapsed += 50;
      if (distance(before, state.player) < 0.01)
        route = walkRoute(state, state.player, target, 'manager');
    }
    times.push(elapsed / 1000);
  }
  return times;
}

describe('AP1D layout 7: B3 routes between real interaction points', () => {
  const loop = measure(loopLegs, {});
  const pads = measure(STARTER_PADS, {});
  const workers = measure(STARTER_WORKERS, {});
  const families = FAMILIES.map((f) => ({
    ...f,
    legs: measure(familyLegs(f.raw, f.machine), stageAt(f.opens)),
  }));
  const walked = { before: walkLoop(FLIGHT_LAYOUT), after: walkLoop(COMPACT_LAYOUT) };

  it('keeps every starter leg within 3 s and shortens the connected starter loop', () => {
    for (const leg of [...loop, ...pads]) expect(leg.after, leg.name).toBeLessThanOrEqual(3);
    const total = (key: 'before' | 'after') => loop.reduce((sum, leg) => sum + leg[key], 0);
    expect(total('after')).toBeLessThan(total('before'));
    // The engine walks the same closed loop (player movement with collision, 50 ms steps).
    const sum = (times: number[]) => times.reduce((a, b) => a + b, 0);
    expect(sum(walked.after)).toBeLessThan(sum(walked.before));
    expect(Math.abs(sum(walked.after) - total('after'))).toBeLessThan(0.5);
  });

  it('keeps shopper and helper walks in the starter shop no longer than on the AP1C map', () => {
    for (const leg of workers) expect(leg.after, leg.name).toBeLessThanOrEqual(leg.before + 0.05);
  });

  it('brings eggs and corn within 2.5 s and shortens every later production chain', () => {
    for (const family of families) {
      for (const leg of family.legs) {
        expect(Number.isFinite(leg.after), leg.name).toBe(true);
        if (!leg.name.startsWith('helper'))
          expect(leg.after, leg.name).toBeLessThanOrEqual(family.opens === 0 ? 2.5 : 4.6);
      }
      for (const who of ['player', 'helper'] as const) {
        const mine = family.legs.filter(
          (leg) => leg.name.startsWith('helper') === (who === 'helper'),
        );
        const total = (key: 'before' | 'after') => mine.reduce((sum, leg) => sum + leg[key], 0);
        expect(total('after'), `${family.raw} ${who} chain`).toBeLessThan(total('before'));
      }
    }
  });

  it.runIf(process.env.LAYOUT_REPORT === '1')(
    'writes the route tables and plans',
    () => {
      const table = (
        title: string,
        rows: Array<{ name: string; before: number; after: number }>,
      ) => [
        `#### ${title}`,
        '',
        '| Leg | AP1C (s) | Layout 7 (s) |',
        '|---|---:|---:|',
        ...rows.map((r) => `| ${r.name} | ${r.before.toFixed(1)} | ${r.after.toFixed(1)} |`),
        '',
      ];
      const total = (rows: typeof loop, key: 'before' | 'after') =>
        rows.reduce((sum, leg) => sum + leg[key], 0).toFixed(1);
      const sum = (times: number[]) => times.reduce((a, b) => a + b, 0).toFixed(1);
      const lines = [
        ...table('Starter loop (player, 235 px/s)', loop),
        `Loop by route length: ${total(loop, 'before')} s → ${total(loop, 'after')} s. Walked by the engine: ${sum(walked.before)} s → ${sum(walked.after)} s.`,
        '',
        ...table('Starter pads (player)', pads),
        ...table('Shoppers (110 px/s) and helpers (140 px/s) in the starter shop', workers),
        ...table('Other routes at the start', measure(OTHER_LEGS.slice(0, 2), {})),
        ...table(
          'Other routes, full market with drive-through',
          measure(OTHER_LEGS, { ...stageAt(4), driveThrough: 1 }),
        ),
        ...families.flatMap((f) =>
          table(`${familyName(f)} (opens at expansion ${f.opens})`, f.legs),
        ),
        // Later stages: more machines outdoors, and orders that never bought the coop or corn
        // (the market aisle stays lawn, so garden and dairy walks use the garden door).
        ...families
          .filter((f) => f.opens > 0 && f.opens < 4)
          .flatMap((f) =>
            table(
              `${familyName(f)}, full market`,
              measure(familyLegs(f.raw, f.machine), stageAt(4)),
            ),
          ),
        ...families
          .filter((f) => f.opens >= 3 && f.raw !== 'corn')
          .flatMap((f) =>
            table(
              `${familyName(f)}, coop and corn never bought`,
              measure(familyLegs(f.raw, f.machine), {
                expansion: f.opens,
                ...machinesAt(f.opens),
                grillMachine: 0,
              }),
            ),
          ),
      ];
      const text = lines.join('\n');
      if (process.env.LAYOUT_REPORT_PATH) writeFileSync(process.env.LAYOUT_REPORT_PATH, text);
      if (process.env.LAYOUT_SVG_DIR) {
        const plans: Array<[string, string, Upgrades]> = [
          ['start', 'Layout 7 – start (starter shop only)', {}],
          ['early', 'Layout 7 – eggs and corn (market aisle open)', { eggPlots: 1, corn: 1 }],
          [
            'final',
            'Layout 7 – all four expansions and the second checkout',
            { eggPlots: 1, corn: 1, expansion: 4, ...ALL_MACHINES, cashier: 1, secondCashier: 1 },
          ],
        ];
        for (const [file, title, upgrades] of plans)
          writeFileSync(
            `${process.env.LAYOUT_SVG_DIR}/ap1d-layout-v7-${file}.svg`,
            layoutSvg(market(upgrades).state, title),
          );
      }
    },
    120_000,
  );
});

// ---------------------------------------------------------------------------------------------
// Saves: one-time migration and transitions.

/** A busy AP1C (layout 6) market: every kind of ongoing service and delivery at once. */
function busyAp1cMarket(): GameEngine {
  const engine = market(
    {
      eggPlots: 2,
      corn: 1,
      expansion: 2,
      pasteMachine: 1,
      coffeeMachine: 1,
      cashier: 1,
      secondCashier: 1,
      helpers: 3,
      carts: 30,
      customers: 6,
      driveThrough: 1,
      driveRunner: 1,
      accountant: 1,
    },
    FLIGHT_LAYOUT,
  );
  const { state } = engine;
  state.departments.tomato.staff = 1;
  for (const p of PRODUCTS)
    if (state.unlockedProducts.includes(p.id)) state.shelves[p.id] = state.shelfCapacities[p.id];
  // Play until queues, shoppers, helpers and the drive-through are all busy.
  for (let t = 0; t < 4 * 60_000; t += 50) engine.update(50);
  return engine;
}

describe('AP1D layout 7: saves and transitions', () => {
  it('moves an AP1C save to layout 7 once, keeping the economy and every ongoing service', () => {
    const old = busyAp1cMarket();
    const saved = old.snapshot();
    expect(saved.layoutVersion).toBe(6);
    // Make sure the save really is mid-everything.
    const queue = orderedQueue(saved);
    expect(queue.length).toBeGreaterThan(0);
    expect(saved.workers.some((w) => w.task !== 'idle')).toBe(true);
    const raw = JSON.parse(JSON.stringify(saved)) as unknown;
    const loaded = validateSave(raw)!;
    expect(loaded.layoutVersion).toBe(6);
    const engine = new GameEngine(loaded, { ap1: true, layout: COMPACT_LAYOUT });
    engine.securityProtected = true;
    const { state } = engine;
    expect(state.layoutVersion).toBe(7);
    // Economy, goods and progress are untouched.
    for (const key of [
      'money',
      'xp',
      'totalServed',
      'totalEarned',
      'totalWalkouts',
      'upgrades',
      'inventory',
      'shelves',
      'farms',
      'machines',
      'cashStacks',
      'checkoutProgress',
      'secondCheckoutProgress',
      'driveThroughOrders',
      'driveThroughHandoffProgress',
      'driveThroughCheckoutProgress',
      'departments',
      'career',
    ] as const)
      expect(state[key], key).toEqual(loaded[key]);
    for (const worker of state.workers) {
      const before = loaded.workers.find((w) => w.id === worker.id)!;
      expect(worker.basket, `helper ${worker.id} goods`).toEqual(before.basket);
      expect(canStand(state, worker), `helper ${worker.id}`).toBe(true);
    }
    // Same shoppers, same baskets and states; a paying shopper keeps paying.
    expect(state.customers.map((c) => [c.id, c.state, c.basket])).toEqual(
      loaded.customers.map((c) => [
        c.id,
        c.state === 'MOVING_TO_SHELF' || c.state === 'WAITING_FOR_PRODUCT' ? c.state : c.state,
        c.basket,
      ]),
    );
    for (const c of state.customers) {
      expect(canStand(state, c), `customer ${c.id}`).toBe(true);
      if (c.state === 'PAYING') expect(c).toMatchObject({ ...GAME_CONFIG.queueStart });
    }
    orderedQueue(state).forEach((c, i) => {
      if (c.state === 'QUEUEING')
        expect(distance(c, queueSlot(state, i)), `slot ${i}`).toBeLessThan(3);
    });
    // Waiters at a moved stand stand at its new pocket.
    for (const c of state.customers.filter((c) => c.state === 'WAITING_FOR_PRODUCT'))
      expect(distance(c, shelfPosition(state, c.targetProduct)), `waiter ${c.id}`).toBeLessThan(
        140,
      );
    // The save now stays on layout 7: no second migration.
    const again = validateSave(JSON.parse(JSON.stringify(engine.snapshot())))!;
    expect(again.layoutVersion).toBe(7);
    expect(again.player).toEqual(state.player);
    expect(again.customers.map((c) => [c.x, c.y])).toEqual(state.customers.map((c) => [c.x, c.y]));
    // Play on: nothing is bought by itself, everyone keeps moving and paying.
    const upgrades = { ...state.upgrades };
    const served = state.totalServed;
    const events: string[] = [];
    for (let t = 0; t < 90_000; t += 50) {
      engine.update(50);
      events.push(...engine.drainEvents().map((e) => e.type));
      for (const c of state.customers) expect(canStand(state, c), `customer ${c.id}`).toBe(true);
    }
    expect(state.upgrades).toEqual(upgrades);
    expect(events).not.toContain('upgrade');
    expect(state.totalServed).toBeGreaterThan(served + 10);
  }, 120_000);

  it('moves layout 7 back to layout 6 for default AP1 engines and Flight imports, losslessly', () => {
    const engine = market({ eggPlots: 1, corn: 1, expansion: 1, pasteMachine: 1, helpers: 2 });
    for (let t = 0; t < 60_000; t += 50) engine.update(50);
    const saved = engine.snapshot();
    for (const options of [{ ap1: true }, { ap1: true, layout: 6 as const }, {}]) {
      const state = validateSave(JSON.parse(JSON.stringify(saved)))!;
      const back = new GameEngine(state, options).state;
      expect(back.layoutVersion).toBe(6);
      for (const key of ['money', 'upgrades', 'inventory', 'shelves', 'farms', 'machines'] as const)
        expect(back[key], key).toEqual(saved[key]);
      for (const c of back.customers) expect(canStand(back, c)).toBe(true);
      for (const w of back.workers) expect(canStand(back, w)).toBe(true);
    }
  });

  it('starts new and legacy AP1 markets on layout 7 when the engine asks for it', () => {
    const legacy = { ...createInitialState(), layoutVersion: 5 } as unknown;
    const state = validateSave(JSON.parse(JSON.stringify(legacy)))!;
    expect(state.layoutVersion).toBe(6);
    expect(state.upgrades.eggPlots).toBe(1);
    const engine = new GameEngine(state, { ap1: true, layout: COMPACT_LAYOUT });
    expect(engine.state.layoutVersion).toBe(7);
    expect(canStand(engine.state, engine.state.player, 'manager')).toBe(true);
    expect(JSON.parse(JSON.stringify(engine.snapshot())).layoutVersion).toBe(7);
  });

  it('steps the player aside when a new zone wall appears under them', () => {
    const engine = market();
    const { state } = engine;
    // On the market lawn, exactly where the market aisle's south wall will stand.
    state.player = { x: 800, y: 1100 };
    expect(canStand(state, state.player, 'manager')).toBe(true);
    buy(engine, 'eggPlots');
    expect(canStand(state, state.player, 'manager')).toBe(true);
    expect(distance(state.player, { x: 800, y: 1100 })).toBeLessThanOrEqual(20);
    expect(reachable(state, state.player, GAME_CONFIG.playerStart, 'manager')).toBe(true);
  });

  it('keeps helpers and shoppers walking when the first and later zones open', () => {
    const engine = market({ cashier: 1, helpers: 3, carts: 20 });
    const { state } = engine;
    state.departments.tomato.staff = 1;
    for (const id of [
      'eggPlots',
      'corn',
      'expansion',
      'pasteMachine',
      'expansion',
      'expansion',
    ] as const) {
      for (let t = 0; t < 30_000; t += 50) engine.update(50);
      buy(engine, id);
      for (const actor of [...state.customers, ...state.workers]) {
        expect(canStand(state, actor), `after ${id}`).toBe(true);
        let from: Vec2 = actor;
        for (const point of actor.path) {
          expect(clearWalk(state, from, point), `path after ${id}`).toBe(true);
          from = point;
        }
      }
    }
  }, 60_000);
});

// ---------------------------------------------------------------------------------------------
// The real save and load chain: SaveSystem → GameEngine, as src/main.ts wires it.

type EngineOptions = NonNullable<ConstructorParameters<typeof GameEngine>[1]>;
/** localStorage stand-in with the same keys main.ts uses. */
function memoryStore(): SaveRepository & { values: Map<string, string> } {
  const values = new Map<string, string>();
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
/** One page load: `new GameEngine(save.load(), options)`, the only construction in main.ts. */
function boot(store: SaveRepository, options: EngineOptions) {
  const save = new SaveSystem(store);
  const engine = new GameEngine(save.load(), options);
  engine.securityProtected = true;
  return { save, engine };
}
const places = (state: GameState) => ({
  player: { ...state.player },
  customers: state.customers.map((c) => [c.id, c.state, Math.round(c.x), Math.round(c.y)]),
  workers: state.workers.map((w) => [w.id, w.task, w.product, Math.round(w.x), Math.round(w.y)]),
});
/** Goods and progress a layout change must never touch. */
const GOODS = [
  'money',
  'xp',
  'totalServed',
  'totalEarned',
  'totalWalkouts',
  'upgrades',
  'inventory',
  'shelves',
  'farms',
  'machines',
  'cashStacks',
  'checkoutProgress',
  'driveThroughOrders',
  'departments',
  'career',
] as const;
/** Goods are kept exactly; walking paths may be planned anew. */
function expectSameGoods(actual: GameState, expected: GameState): void {
  for (const key of GOODS) expect(actual[key], key).toEqual(expected[key]);
  const office = (s: GameState) => ({
    vault: s.office.vault,
    carrying: s.office.accountant.carrying,
    phase: s.office.accountant.phase,
    target: s.office.accountant.target,
  });
  expect(office(actual), 'office').toEqual(office(expected));
}
/** Where a helper's job takes place, as WorkerSystem walks to it. */
function jobSpot(state: GameState, worker: GameState['workers'][number]): Vec2 | null {
  if (worker.task === 'idle' || !worker.product) return null;
  if (worker.task === 'harvest') return plotAt(state, worker.product, worker.plotIndex ?? 0);
  if (worker.task === 'stock') return standSpot(state, worker.product, 65);
  return worker.machine ? machineLoadingSpot(state, worker.machine) : null;
}

describe('AP1D layouts: the save and load chain of main.ts', () => {
  it('keeps existing Flight and AP1 saves on layout 6, unchanged, in default engines (B4)', () => {
    for (const options of [{}, { ap1: true }] as EngineOptions[]) {
      const store = memoryStore();
      const first = boot(store, options);
      Object.assign(first.engine.state.upgrades, { eggPlots: 1, cashier: 1, helpers: 2, carts: 6 });
      applyUpgradeEffects(first.engine.state);
      if (options.ap1) first.engine.state.departments.tomato.staff = 1;
      for (let t = 0; t < 90_000; t += 50) first.engine.update(50);
      expect(first.save.save(first.engine.snapshot())).toBe(true);
      const stored = store.read()!;
      expect(JSON.parse(stored).layoutVersion).toBe(6);
      const loaded = validateSave(JSON.parse(stored))!;
      // Reload: same layout, nobody moved, nothing converted.
      const second = boot(store, options);
      expect(second.save.status).toBe('loaded');
      expect(second.engine.state.layoutVersion).toBe(6);
      expect(places(second.engine.state)).toEqual(places(loaded));
      expectSameGoods(second.engine.state, loaded);
      // The next autosave loads to the same state again (the chain is stable).
      expect(second.save.save(second.engine.snapshot())).toBe(true);
      expect(validateSave(JSON.parse(store.read()!))).toEqual(loaded);
    }
  });

  it('moves an AP1C save to layout 7 once when the engine opts in: goods kept, helper jobs planned anew', () => {
    const store = memoryStore();
    expect(new SaveSystem(store).save(busyAp1cMarket().snapshot())).toBe(true);
    const saved = validateSave(JSON.parse(store.read()!))!;
    expect(saved.layoutVersion).toBe(6);
    const { save, engine } = boot(store, { ap1: true, layout: COMPACT_LAYOUT });
    const { state } = engine;
    expect(state.layoutVersion).toBe(7);
    // Kept exactly: money, goods, progress, services and orders.
    expectSameGoods(state, saved);
    expect(state.customers.map((c) => [c.id, c.state, c.basket])).toEqual(
      saved.customers.map((c) => [c.id, c.state, c.basket]),
    );
    // Helpers keep every carried item. Jobs are not part of a save: validateSave restarts every
    // helper idle (as for layout 6), and WorkerSystem plans new jobs on the new map.
    expect(saved.workers.length).toBeGreaterThan(0);
    for (const worker of state.workers) {
      const before = saved.workers.find((w) => w.id === worker.id)!;
      expect(worker.basket, `helper ${worker.id} goods`).toEqual(before.basket);
      expect(worker.task, `helper ${worker.id} job`).toBe('idle');
      expect(canStand(state, worker), `helper ${worker.id}`).toBe(true);
    }
    expect(saved.workers.some((w) => itemCount(w.basket) > 0)).toBe(true);
    const working = new GameEngine(structuredClone(state), { ap1: true, layout: COMPACT_LAYOUT });
    working.securityProtected = true;
    for (let t = 0; t < 5_000; t += 50) working.update(50);
    const jobs = working.state.workers.filter((w) => w.task !== 'idle');
    expect(jobs.length).toBeGreaterThan(0);
    for (const worker of jobs) {
      const spot = jobSpot(working.state, worker);
      if (spot) expect(worker.target, `helper ${worker.id} new job`).toEqual(spot);
    }
    // Autosave, then a page reload with the same options: no second conversion.
    expect(save.save(engine.snapshot())).toBe(true);
    expect(JSON.parse(store.read()!).layoutVersion).toBe(7);
    const reloaded = boot(store, { ap1: true, layout: COMPACT_LAYOUT });
    expect(reloaded.engine.state.layoutVersion).toBe(7);
    expect(places(reloaded.engine.state)).toEqual(places(state));
    // Play on after the reload: nothing bought by itself, orders keep being paid.
    const upgrades = { ...reloaded.engine.state.upgrades };
    const served = reloaded.engine.state.totalServed;
    for (let t = 0; t < 60_000; t += 50) {
      reloaded.engine.update(50);
      const events = reloaded.engine.drainEvents();
      expect(events.some((e) => e.type === 'upgrade' || e.padPurchase)).toBe(false);
    }
    expect(reloaded.engine.state.upgrades).toEqual(upgrades);
    expect(reloaded.engine.state.totalServed).toBeGreaterThan(served + 5);
    // A default AP1 engine (layout 7 not enabled) takes the save back to layout 6, losslessly.
    expect(reloaded.save.save(reloaded.engine.snapshot())).toBe(true);
    const lastSave = validateSave(JSON.parse(store.read()!))!;
    const back = boot(store, { ap1: true }).engine.state;
    expect(back.layoutVersion).toBe(6);
    expectSameGoods(back, lastSave);
    for (const actor of [back.player, ...back.customers, ...back.workers])
      expect(canStand(back, actor, 'manager')).toBe(true);
  }, 120_000);

  it('uses the engine option for imports, restores and resets as well', () => {
    const source = boot(memoryStore(), { ap1: true, layout: COMPACT_LAYOUT });
    for (let t = 0; t < 30_000; t += 50) source.engine.update(50);
    const backup = source.save.export(source.engine.snapshot());
    // Another market imports the backup: restore writes the validated save, then main.ts reloads.
    const store = memoryStore();
    const target = boot(store, { ap1: true });
    expect(target.save.save(target.engine.snapshot())).toBe(true);
    const ownSave = store.read();
    expect(target.save.previewImport(backup).layoutVersion).toBe(7);
    expect(target.save.restore(backup)).toBe(true);
    expect(target.save.previousBackup()).toBe(ownSave);
    for (const [options, layout] of [
      [{ ap1: true, layout: COMPACT_LAYOUT }, 7],
      [{ ap1: true }, 6],
      [{}, 6],
    ] as Array<[EngineOptions, number]>) {
      const { engine } = boot(store, options);
      expect(engine.state.layoutVersion).toBe(layout);
      expect(engine.state.money).toBe(source.engine.state.money);
      expect(engine.state.upgrades).toEqual(source.engine.state.upgrades);
    }
    // Reset (and restart): a fresh market on the engine's layout.
    expect(target.save.reset()).toBe(true);
    expect(boot(store, { ap1: true, layout: COMPACT_LAYOUT }).engine.state.layoutVersion).toBe(7);
    expect(boot(store, { ap1: true }).engine.state.layoutVersion).toBe(6);
    expect(boot(store, { ap1: true }).save.status).toBe('idle');
  });
});
