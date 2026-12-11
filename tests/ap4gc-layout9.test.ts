/**
 * AP4G-C1 layout 9 (docs/AP4G_PRODUCT_QUALITY.md §1, docs/AP4GC_LAYOUT9.md) on the production
 * geometry: every set of purchases a market can own (so every purchase order, not only the bot
 * path), figure-width reachability for shoppers, staff, the player and the accountant, an
 * occupied snake, purchase pads, grandfathered checkouts and offices, purchase orders and a short
 * run on the engine, the Plan D acceptance measures and the stage fixture for AP4G-D.
 *
 * `AP4GC_REPORT=<file>` writes the measured tables (docs/ap4gc-layout9.md).
 * `UPDATE_LAYOUT9_FIXTURE=1` rewrites tests/fixtures/ap4gc/layout9-stages.json.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { AP4_PICK_RADIUS } from '../src/game/data/ap4Layout';
import { dirname } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ap4UpgradeLimit } from '../src/game/data/ap4Layout';
import {
  CASH_POINTS,
  cashPointOpen,
  cashPosition,
  uncollectedCash,
} from '../src/game/data/cashPoints';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import {
  checkoutCounterRect,
  geometryKey,
  helperHome,
  layoutSolids,
  openCheckoutLanes,
  pickOpen,
  pickPosition,
  playerStockSpot,
  pocketZones,
  queueApproach,
  queueSlot,
  shopperSpot,
  standBuilt,
  standSpot,
  stockReachAnchor,
  trashPosition,
  type WalkAudience,
} from '../src/game/data/layout';
import {
  LAYOUT9_FIGURES,
  LAYOUT9_HELPER_HUB,
  LAYOUT9_INSIDE,
  LAYOUT9_MODULES,
  LAYOUT9_OFFICE_SPOTS,
  LAYOUT9_POCKETS_PER_STAND,
  LAYOUT9_QUEUE,
  layout9Floor,
  layout9Module,
  layout9ModuleOpen,
  layout9OfficeOwned,
  layout9OpenModules,
  layout9PocketLane,
  layout9SectionModule,
  layout9SectionRect,
  layout9SellerSpots,
  layout9StockFacing,
  layout9WallList,
} from '../src/game/data/layout9';
import {
  LAYOUT9_STAGES,
  layout9StageState,
  layout9StageView,
  layout9View,
} from '../src/game/data/layout9View';
import { officeAt, vaultRestrictedAt, type VaultAccess } from '../src/game/data/office';
import { PRODUCTS } from '../src/game/data/products';
import { PURCHASE_PAD, PURCHASE_PADS, purchasePadActive } from '../src/game/data/purchasePads';
import { upgradePrerequisitesMet, xpForLevel } from '../src/game/data/upgrades';
import type { Rect } from '../src/game/data/worldLayout';
import { GameEngine } from '../src/game/systems/GameEngine';
import { canStand, leaveRoute, walkRoute } from '../src/game/systems/Navigation';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type { CustomerData, GameState, ProductId, UpgradeId, Vec2 } from '../src/game/types';
import { PLAN_D, planAudit } from './ap4ga/proposal';
import {
  allPurchaseSets,
  narrowGaps,
  narrowestOn,
  nextPurchases,
  pathLength,
  reachGrid,
  segmentDistance,
  square,
  stateOf,
  type Purchases,
  type Reach,
} from './ap4gc/layout9Checks';

// Whole-state sweeps and engine runs: minutes, not the default seconds.
vi.setConfig({ testTimeout: 600_000 });

const REPORT = process.env.AP4GC_REPORT;
const FIXTURE = 'tests/fixtures/ap4gc/layout9-stages.json';
const lines: string[] = [];
const out = (line = '') => lines.push(line);
/** Findings of the checks, written after the tables. */
const findings: string[] = [];

const overlaps = (a: Rect, b: Rect): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const inRect = (p: Vec2, r: Rect): boolean =>
  p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom;
const onFloor = (p: Vec2, floor: readonly Rect[]): boolean => floor.some((r) => inRect(p, r));
/** Every point of `r` (sampled every 5) lies on `floor`. */
const covered = (r: Rect, floor: readonly Rect[]): boolean => {
  for (let x = r.left + 1; x < r.right; x += 5)
    for (let y = r.top + 1; y < r.bottom; y += 5) if (!onFloor({ x, y }, floor)) return false;
  return onFloor({ x: r.right - 1, y: r.bottom - 1 }, floor);
};
/** Distance from a point to a rectangle (0 inside). */
const rectDistance = (p: Vec2, r: Rect): number =>
  Math.hypot(Math.max(r.left - p.x, 0, p.x - r.right), Math.max(r.top - p.y, 0, p.y - r.bottom));
const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const built = (state: GameState): ProductId[] =>
  PRODUCTS.filter((product) => standBuilt(state, product)).map(({ id }) => id);
const openSlots = (state: GameState): number =>
  layout9ModuleOpen(state, layout9Module('queue'))
    ? GAME_CONFIG.customerMax
    : LAYOUT9_QUEUE.firstBlock;
const slots = (state: GameState, count = openSlots(state)): Vec2[] =>
  Array.from({ length: count }, (_, index) => queueSlot(state, index));
/** Hall and receiving floor; staff and the player also walk the annex once it stands. */
const floorOf = (state: GameState, audience: WalkAudience): Rect[] => [
  ...layout9Floor(state),
  ...(audience === 'staff' && layout9OfficeOwned(state) ? [{ ...LAYOUT9_OFFICE_SPOTS.rect }] : []),
];
const solidsFor = (state: GameState, access: VaultAccess): Rect[] => [
  ...layoutSolids(state, access === 'public' ? 'customers' : 'staff'),
  ...(access === 'public' || access === 'staff' ? [vaultRestrictedAt(state)] : []),
];

/**
 * Pads a market may show in this state. Levelled upgrades (cashier, helpers, marketing,
 * accountant, expansion below 4) count whatever their level; listings while not owned; lane
 * offers while lanes remain; the annex's own pad (AP4G-C2) while the annex is not owned.
 */
function padsShown(state: GameState): Array<{ id: string; at: Vec2 }> {
  const levelled = new Set<UpgradeId>(['cashier', 'helpers', 'customers', 'accountant']);
  const pads = PURCHASE_PADS.filter((pad) => {
    if (ap4UpgradeLimit(pad.upgrade) === 0) return false;
    if (pad.id.startsWith('drive')) return false;
    if (levelled.has(pad.upgrade))
      return upgradePrerequisitesMet(state, pad.upgrade) && (pad.when?.(state) ?? true);
    if (pad.upgrade === 'expansion') return state.upgrades.expansion < 4;
    return purchasePadActive(state, pad);
  }).map((pad) => ({ id: pad.id as string, at: pad.position(state) }));
  const lanes = state.ap2?.checkoutLanes ?? 0;
  if (state.upgrades.secondCashier > 0 && state.upgrades.expansion >= 4 && lanes < 2) {
    const offer = openCheckoutLanes(state).length < 4 ? [3, 4][lanes] : null;
    const lane = offer === 3 ? { x: 1925, y: 1068 } : offer === 4 ? { x: 1605, y: 1068 } : null;
    if (lane) pads.push({ id: `lane${offer}`, at: lane });
  }
  // AP4G-C2 sells the annex from expansion 3 (contract §3).
  if (!layout9OfficeOwned(state) && state.upgrades.expansion >= 3)
    pads.push({ id: 'office', at: { ...LAYOUT9_OFFICE_SPOTS.purchasePad } });
  return pads;
}

// ---------------------------------------------------------------------------------------------

const SETS: Purchases[] = allPurchaseSets();
const STATES: GameState[] = SETS.map(stateOf);
const purchaseKey = (p: Purchases) =>
  [
    p.expansion,
    [...p.listings].sort().join('+'),
    +p.secondCashier,
    +p.office,
    p.lanes,
    +p.longQueue,
  ].join('|');
/** One state per distinct geometry (layout.ts geometryKey plus the annex). */
const BY_GEOMETRY = new Map<string, GameState>();
for (const state of STATES) {
  const key = `${geometryKey(state)}|${layout9OfficeOwned(state) ? 1 : 0}`;
  if (!BY_GEOMETRY.has(key)) BY_GEOMETRY.set(key, state);
}
/**
 * Routing representatives: per open-module set, annex, second checkout and lanes, the state with
 * the most built sections. Every other state of the group builds a subset (checked below), and
 * fewer solids never cut a route, so a route found in the representative exists in all of them.
 */
const skeleton = (state: GameState) =>
  [
    layout9OpenModules(state)
      .map((module) => module.id)
      .join(','),
    layout9OfficeOwned(state) ? 1 : 0,
    state.upgrades.secondCashier,
    openCheckoutLanes(state).length,
  ].join('|');
const GROUPS = new Map<string, GameState[]>();
for (const state of BY_GEOMETRY.values()) {
  const key = skeleton(state);
  GROUPS.set(key, [...(GROUPS.get(key) ?? []), state]);
}
const REPRESENTATIVES = [...GROUPS.values()].map((group) =>
  group.reduce((best, state) => (built(state).length > built(best).length ? state : best)),
);

describe('AP4G-C1 layout 9: every set of purchases', () => {
  it('enumerates every legal purchase state; modules only ever open', () => {
    expect(SETS.length).toBeGreaterThan(5000);
    const index = new Map(SETS.map((p, i) => [purchaseKey(p), i]));
    const opened = STATES.map((state) => new Set(layout9OpenModules(state).map((m) => m.id)));
    let pairs = 0;
    SETS.forEach((p, i) => {
      const next: Purchases[] = [
        ...PURCHASE_LISTINGS.map((id) => ({ ...p, listings: [...p.listings, id] })),
        { ...p, secondCashier: true },
        { ...p, office: true },
        { ...p, lanes: p.lanes + 1 },
        { ...p, expansion: p.expansion + 1, longQueue: false },
      ];
      for (const candidate of next) {
        const j = index.get(purchaseKey(candidate));
        if (j === undefined || j === i) continue;
        pairs++;
        for (const id of opened[i])
          expect(opened[j].has(id), `${purchaseKey(p)} → ${purchaseKey(candidate)}: ${id}`).toBe(
            true,
          );
      }
    });
    expect(pairs).toBeGreaterThan(SETS.length);
    // Each group's states build subsets of its representative's sections.
    for (const group of GROUPS.values()) {
      const most = group.reduce((best, state) =>
        built(state).length > built(best).length ? state : best,
      );
      const all = new Set(built(most));
      for (const state of group)
        for (const id of built(state)) expect(all.has(id), `${skeleton(state)} ${id}`).toBe(true);
    }
  });

  it('a listed product has its counter section, pallet and spots on open floor; nothing overlaps', () => {
    for (const state of BY_GEOMETRY.values()) {
      const label = skeleton(state);
      const floor = layout9Floor(state);
      const hall = layout9OpenModules(state)
        .filter((m) => m.kind === 'hall')
        .flatMap((m) => m.rects);
      const receiving = layout9OpenModules(state)
        .filter((m) => m.kind === 'receiving')
        .flatMap((m) => m.rects);
      const staff = layoutSolids(state, 'staff');
      const customers = solidsFor(state, 'public');
      for (const id of state.unlockedProducts) {
        expect(standBuilt(state, id), `${label}: ${id} built`).toBe(true);
        expect(pickOpen(state, id), `${label}: ${id} pallet open`).toBe(true);
      }
      const sections = built(state);
      for (const id of sections) {
        const section = layout9SectionRect(id);
        expect(covered(section, hall), `${label}: ${id} on hall floor`).toBe(true);
        for (const solid of staff)
          if (solid !== undefined && !sameRect(solid, section))
            expect(
              overlaps(section, solid),
              `${label}: ${id} overlaps ${JSON.stringify(solid)}`,
            ).toBe(false);
        const service = standSpot(state, id);
        const stock = standSpot(state, id, 65);
        for (const spot of [service, stock]) {
          expect(onFloor(spot, hall), `${label}: ${id} spot on floor`).toBe(true);
          expect(
            staff.some((r) => inRect(spot, r)),
            `${label}: ${id} spot free`,
          ).toBe(false);
        }
        for (let pocket = 0; pocket < 10; pocket++) {
          const at = shopperSpot(state, id, pocket);
          expect(onFloor(at, hall), `${label}: ${id} pocket ${pocket} on floor`).toBe(true);
          expect(
            Math.min(...customers.map((r) => rectDistance(at, r))),
            `${label}: ${id} pocket ${pocket} clearance`,
          ).toBeGreaterThanOrEqual(10);
        }
        const pick = pickPosition(state, id);
        expect(onFloor(pick, receiving), `${label}: ${id} pallet in receiving`).toBe(true);
        expect(
          staff.some((r) => inRect(pick, r)),
          `${label}: ${id} pallet free`,
        ).toBe(false);
        expect(
          customers.some((r) => inRect(pick, r)),
          `${label}: shoppers never at ${id} pallet`,
        ).toBe(true);
      }
      // Sections never overlap each other; racks stay inside their strips.
      for (let i = 0; i < sections.length; i++)
        for (let j = i + 1; j < sections.length; j++)
          expect(
            overlaps(layout9SectionRect(sections[i]), layout9SectionRect(sections[j])),
            `${label}: ${sections[i]} × ${sections[j]}`,
          ).toBe(false);
      expect(onFloor(trashPosition(state), receiving.length ? floor : floor)).toBe(true);
      for (let id = 1; id <= 10; id++)
        expect(onFloor(helperHome(state, id), receiving), `${label}: helper home ${id}`).toBe(true);
    }
  });

  it('the snake: 15 slots before the queue hall opens, then all 50, on floor and clear of solids', () => {
    for (const state of BY_GEOMETRY.values()) {
      const label = skeleton(state);
      const hall = layout9OpenModules(state)
        .filter((m) => m.kind === 'hall')
        .flatMap((m) => m.rects);
      const customers = solidsFor(state, 'public');
      const open = slots(state);
      // More bays than the first block holds always opens the queue hall (AP3C bays = carts).
      if (
        Math.min(GAME_CONFIG.customerMax, 8 + 3 * state.upgrades.expansion + state.upgrades.carts) >
        15
      )
        expect(open.length, label).toBe(GAME_CONFIG.customerMax);
      open.forEach((slot, index) => {
        expect(onFloor(slot, hall), `${label}: slot ${index} on floor`).toBe(true);
        expect(
          Math.min(...customers.map((r) => rectDistance(slot, r))),
          `${label}: slot ${index} clearance`,
          // Slots 0–2 stand beside the lane-1 counter's belt, as in layouts 6–8.
        ).toBeGreaterThanOrEqual(index <= 2 ? 20 : 22);
      });
      for (let i = 0; i < open.length; i++)
        for (let j = i + 1; j < open.length; j++)
          expect(distance(open[i], open[j]), `${label}: slots ${i}, ${j}`).toBeGreaterThanOrEqual(
            j === i + 1 ? 37.9 : 49.9,
          );
    }
  });

  it('pads: on open floor, at least 92 apart, clear of the snake, pallets and return point', () => {
    const seen = new Set<string>();
    for (const state of STATES) {
      const pads = padsShown(state);
      const key = `${skeleton(state)}#${pads.map((pad) => `${pad.id}@${pad.at.x},${pad.at.y}`).join(';')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const hall = layout9OpenModules(state)
        .filter((m) => m.kind === 'hall' || m.kind === 'office')
        .flatMap((m) => m.rects);
      const staff = layoutSolids(state, 'staff');
      const snake = slots(state);
      for (const pad of pads) {
        const label = `${skeleton(state)}: ${pad.id} at ${pad.at.x},${pad.at.y}`;
        expect(onFloor(pad.at, hall), `${label} on floor`).toBe(true);
        expect(
          // A figure (±23) on the pad's centre: lane offers keep AP3C's positions, 22 from the
          // front wall.
          Math.min(...staff.map((r) => rectDistance(pad.at, r))),
          `${label} standable`,
        ).toBeGreaterThanOrEqual(22);
        expect(
          Math.min(...snake.map((slot) => distance(slot, pad.at))),
          // A player on the pad stands clear of a full snake: two bodies of 23.
          `${label} off the snake`,
        ).toBeGreaterThanOrEqual(46);
        expect(
          distance(pad.at, trashPosition(state)),
          `${label} off the return point`,
        ).toBeGreaterThan(76);
      }
      for (let i = 0; i < pads.length; i++)
        for (let j = i + 1; j < pads.length; j++)
          expect(
            distance(pads[i].at, pads[j].at),
            `${skeleton(state)}: ${pads[i].id} × ${pads[j].id}`,
          ).toBeGreaterThanOrEqual(92);
    }
  });
});

const PURCHASE_LISTINGS: UpgradeId[] = [
  'eggPlots',
  'corn',
  'strawberryBeds',
  'wheatPlots',
  'pasteMachine',
  'coffeeMachine',
  'grillMachine',
  'jamKettle',
  'breadOven',
  'juicePress',
  'dairyMachine',
];
const sameRect = (a: Rect, b: Rect) =>
  a.left === b.left && a.right === b.right && a.top === b.top && a.bottom === b.bottom;

// ---------------------------------------------------------------------------------------------
// Figure-width reachability.

interface Grids {
  customers: Reach;
  staff: Reach;
  manager: Reach;
  accountant: Reach | null;
}
/**
 * Reach grids. `occupied`: snake slots taken (bodies of 44); `crowd`: further occupied
 * footprints; `half`: the walker's half width (default: a figure of 50).
 */
function grids(
  state: GameState,
  occupied: readonly Vec2[] = [],
  crowd: readonly Rect[] = [],
  half?: number,
): Grids {
  const bodies = [...occupied.map((slot) => square(slot, 22)), ...crowd];
  const customersFloor = floorOf(state, 'customers');
  const staffFloor = floorOf(state, 'staff');
  const owned = layout9OfficeOwned(state);
  return {
    customers: reachGrid(
      customersFloor,
      [...solidsFor(state, 'public'), ...bodies],
      LAYOUT9_INSIDE,
      half,
    ),
    staff: reachGrid(
      staffFloor,
      [...solidsFor(state, 'staff'), ...bodies],
      LAYOUT9_HELPER_HUB,
      half,
    ),
    manager: reachGrid(
      staffFloor,
      [...solidsFor(state, 'manager'), ...bodies],
      // The player's start lies among the egg section's pockets: count from the aisle then.
      crowd.length ? LAYOUT9_INSIDE : GAME_CONFIG.playerStart,
      half,
    ),
    accountant: owned
      ? reachGrid(
          staffFloor,
          [...solidsFor(state, 'accountant'), ...bodies],
          LAYOUT9_OFFICE_SPOTS.accountantSeat,
          half,
        )
      : null,
  };
}

/**
 * Every target of every walker in this state; `full`: the snake is occupied. `reach`: how close
 * the player must come to a pallet place and to a pad's centre (6 and 5 for a 50-wide figure;
 * the wider player picks within the pick radius, AP4_PICK_RADIUS, and buys standing on the inner
 * half of a pad, PURCHASE_PAD.radius).
 */
function checkReach(
  state: GameState,
  g: Grids,
  full: boolean,
  reach: { pick: number; pad: number } = { pick: 6, pad: 5 },
): string[] {
  const problems: string[] = [];
  const need = (ok: boolean, what: string) => {
    if (!ok) problems.push(what);
  };
  const lanes = openCheckoutLanes(state);
  for (const id of built(state)) {
    // A shopper enters its pocket straight from the aisle in front of it (Navigation.walkRoute).
    for (let pocket = 0; pocket < LAYOUT9_POCKETS_PER_STAND; pocket++) {
      const spot = shopperSpot(state, id, pocket);
      need(
        g.customers.reaches({ x: spot.x, y: layout9PocketLane(id) }, 10),
        `shoppers: ${id} pocket ${pocket}`,
      );
    }
    need(g.staff.reaches(standSpot(state, id, 65), 6), `staff: ${id} stock spot`);
    need(g.manager.reaches(standSpot(state, id), 20), `player: ${id} service spot`);
  }
  for (const id of state.unlockedProducts) {
    const pick = pickPosition(state, id);
    need(g.staff.reaches(pick, 6), `staff: ${id} pallet`);
    need(g.manager.reaches(pick, reach.pick), `player: ${id} pallet`);
    need(!g.customers.reaches(pick, 30), `shoppers kept out of ${id} pallet`);
  }
  for (let id = 1; id <= 10; id++)
    need(g.staff.reaches(helperHome(state, id), 6), `staff: home ${id}`);
  need(g.manager.reaches(trashPosition(state), 6), 'player: return point');
  need(g.staff.reaches(trashPosition(state), 6), 'staff: return point');
  for (const lane of lanes) {
    need(g.staff.reaches(lane.cashier, 15), `cashier: lane ${lane.id}`);
    for (const spot of [lane.pay, ...lane.next])
      if (!(full && lane.id === 1))
        need(g.customers.reaches(spot, 4), `shoppers: lane ${lane.id} spot ${spot.x},${spot.y}`);
  }
  if (!full)
    slots(state).forEach((slot, index) =>
      need(g.customers.reaches(slot, 4), `shoppers: slot ${index}`),
    );
  const aprons = [
    { x: 1120, y: 1075 },
    { x: 1300, y: 1075 },
    ...(state.upgrades.secondCashier > 0 ? [{ x: 1840, y: 1075 }] : []),
  ];
  for (const apron of aprons)
    need(g.customers.reaches(apron, 4), `shoppers: leave apron ${apron.x}`);
  for (const pad of padsShown(state))
    need(g.manager.reaches(pad.at, reach.pad), `player: pad ${pad.id}`);
  for (const { id } of CASH_POINTS)
    if (cashPointOpen(state, id)) {
      need(g.manager.reaches(cashPosition(id), 6), `player: cash ${id}`);
      if (g.accountant) need(g.accountant.reaches(cashPosition(id), 6), `accountant: cash ${id}`);
    }
  if (layout9OfficeOwned(state)) {
    const office = officeAt(state);
    need(g.manager.reaches(office.vaultCollect, 6), 'player: vault collection');
    need(g.accountant!.reaches(office.vaultDeposit, 6), 'accountant: vault');
    need(g.accountant!.reaches(office.accountantSeat, 6), 'accountant: seat');
    need(!g.customers.reaches(office.accountantSeat, 30), 'shoppers kept out of the annex');
    need(!g.staff.reaches(office.vaultDeposit, 30), 'stock workers kept out of the vault');
  }
  return problems;
}

describe('AP4G-C1 layout 9: figure-width reachability (50 wide)', () => {
  it(`every walker reaches every spot in all ${REPRESENTATIVES.length} building states`, () => {
    for (const state of REPRESENTATIVES)
      expect(checkReach(state, grids(state), false), skeleton(state)).toEqual([]);
  });
  it('no stranded pads: every pad any purchase state shows is reachable by the player', () => {
    // A group's representative has every solid of its members (they build subsets), so a pad
    // reached there is reached in each member.
    const pads = new Map<string, Map<string, Vec2>>();
    for (const state of STATES) {
      const key = skeleton(state);
      const shown = pads.get(key) ?? new Map<string, Vec2>();
      for (const pad of padsShown(state)) shown.set(`${pad.id} at ${pad.at.x},${pad.at.y}`, pad.at);
      pads.set(key, shown);
    }
    let checked = 0;
    for (const [key, shown] of pads) {
      const representative = REPRESENTATIVES.find((state) => skeleton(state) === key)!;
      const manager = grids(representative).manager;
      const stranded = [...shown]
        .filter(([, at]) => !manager.reaches(at, 5))
        .map(([label]) => label);
      checked += shown.size;
      expect(stranded, key).toEqual([]);
    }
    expect(checked).toBeGreaterThan(100);
  });
  it('pads shown together never overlap; no pad within reach of a service spot or a pocket zone', () => {
    const radius = PURCHASE_PAD.radius;
    const seen = new Set<string>();
    for (const state of STATES) {
      const pads = padsShown(state);
      const services = built(state).map((id) => ({ id, at: standSpot(state, id) }));
      const zones = pocketZones(state);
      for (let a = 0; a < pads.length; a++) {
        for (let b = a + 1; b < pads.length; b++)
          if (distance(pads[a].at, pads[b].at) < 2 * radius) {
            const label = `${pads[a].id} × ${pads[b].id} (${skeleton(state)})`;
            if (!seen.has(label)) seen.add(label);
          }
        for (const service of services)
          if (distance(pads[a].at, service.at) <= radius + 8)
            seen.add(`${pads[a].id} × ${service.id} service spot`);
        for (const zone of zones)
          if (rectDistance(pads[a].at, zone) === 0) seen.add(`${pads[a].id} in a pocket zone`);
      }
    }
    expect([...seen]).toEqual([]);
  });
  it('with all open snake slots occupied, everything but the snake stays reachable', () => {
    for (const state of REPRESENTATIVES)
      expect(checkReach(state, grids(state, slots(state)), true), skeleton(state)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Stand crowds with the measured figures (LAYOUT9_FIGURES, AP4G-D art).

type Facing = 'north' | 'south' | 'east' | 'west';
type Envelope = { half: number; back: number; front: number };
/** A figure's footprint: `half` across its facing, `back` behind its feet, `front` ahead. */
function footprint(at: Vec2, facing: Facing, e: Envelope): Rect {
  switch (facing) {
    case 'north':
      return {
        left: at.x - e.half,
        right: at.x + e.half,
        top: at.y - e.front,
        bottom: at.y + e.back,
      };
    case 'south':
      return {
        left: at.x - e.half,
        right: at.x + e.half,
        top: at.y - e.back,
        bottom: at.y + e.front,
      };
    case 'east':
      return {
        left: at.x - e.back,
        right: at.x + e.front,
        top: at.y - e.half,
        bottom: at.y + e.half,
      };
    case 'west':
      return {
        left: at.x - e.front,
        right: at.x + e.back,
        top: at.y - e.half,
        bottom: at.y + e.half,
      };
  }
}
/**
 * The cart poses proposed to AP4G-D for lines and paying (presentation only, the engine keeps its
 * spots): with every slot and next spot of a full four-lane market occupied, each cart against
 * every other body and cart, the counters and the solids. Measured, not asserted.
 */
function cartPoseProposal(
  state: GameState,
  lanes: ReturnType<typeof openCheckoutLanes>,
  counters: readonly Rect[],
): string {
  const s = LAYOUT9_FIGURES.shopper;
  const c = LAYOUT9_FIGURES.cart;
  const long = c.front + c.back;
  type Dir = Vec2;
  /** f ahead of the feet, l to the figure's left (screen y points south). */
  const box = (at: Vec2, d: Dir, f0: number, f1: number, l0: number, l1: number): Rect => {
    const xs = [f0, f1].flatMap((f) => [l0, l1].map((l) => at.x + d.x * f + d.y * l));
    const ys = [f0, f1].flatMap((f) => [l0, l1].map((l) => at.y + d.y * f - d.x * l));
    return {
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...ys),
      bottom: Math.max(...ys),
    };
  };
  const toward = (from: Vec2, to: Vec2): Dir =>
    Math.abs(to.x - from.x) >= Math.abs(to.y - from.y)
      ? { x: Math.sign(to.x - from.x), y: 0 }
      : { x: 0, y: Math.sign(to.y - from.y) };
  /** Beside the body, parallel to it, on the world side `side` (south or north). */
  const beside = (at: Vec2, d: Dir, south: boolean) => {
    const left = d.x !== 0 ? d.x < 0 === south : false;
    const [l0, l1] = left
      ? [s.half + 0.5, s.half + 0.5 + 2 * c.half]
      : [-s.half - 0.5 - 2 * c.half, -s.half - 0.5];
    return box(at, d, -s.back - 1, -s.back - 1 + long, l0, l1);
  };
  /** Turned across in front of the body, where the cart ahead starts. */
  const across = (at: Vec2, d: Dir) =>
    box(at, d, -c.back, -c.back + 2 * c.half, -long / 2, long / 2);
  const slotsAt = slots(state, GAME_CONFIG.customerMax);
  const figures: Array<{ who: string; zone: string; body: Rect; cart: Rect }> = [];
  const add = (who: string, zone: string, at: Vec2, d: Dir, cart: Rect) =>
    figures.push({ who, zone, body: box(at, d, -s.back, s.front, -s.half, s.half), cart });
  const turns = new Set([5, 10, LAYOUT9_QUEUE.firstBlock]);
  for (const [i, at] of slotsAt.entries()) {
    const d = i === 0 ? toward(at, lanes[0].counter) : toward(at, slotsAt[i - 1]);
    if (i === 0) add('lane 1 pay', 'pay', at, d, beside(at, d, true));
    else if (i < LAYOUT9_QUEUE.firstBlock) add(`slot ${i}`, 'first block', at, d, across(at, d));
    else if (d.x === 0 || turns.has(i)) add(`slot ${i}`, 'hall turns', at, d, across(at, d));
    else add(`slot ${i}`, 'hall rows', at, d, beside(at, d, true));
  }
  for (const lane of lanes.slice(1)) {
    const d = toward(lane.pay, lane.counter);
    add(`lane ${lane.id} pay`, 'pay', lane.pay, d, beside(lane.pay, d, false));
    lane.next.forEach((at, i) => {
      const ahead = toward(at, i === 0 ? lane.pay : lane.next[i - 1]);
      add(`lane ${lane.id} next ${i}`, 'lane lines', at, ahead, across(at, ahead));
    });
  }
  const solids = layoutSolids(state, 'customers');
  const clearance = (a: Rect, b: Rect) =>
    Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom);
  const zones = new Map<string, { least: number; overlap: string[]; touch: string[] }>();
  for (const [i, figure] of figures.entries()) {
    const others = [
      ...figures.flatMap((other, j) => (j === i ? [] : [other.body, other.cart])),
      ...counters,
      ...solids,
    ];
    const least = Math.min(...others.map((other) => clearance(figure.cart, other)));
    const zone = zones.get(figure.zone) ?? { least: Infinity, overlap: [], touch: [] };
    zone.least = Math.min(zone.least, least);
    if (least < 0) zone.overlap.push(`${figure.who} ${least.toFixed(1)}`);
    else if (least < 0.5) zone.touch.push(figure.who);
    zones.set(figure.zone, zone);
  }
  const parts = [...zones].map(
    ([zone, { least, overlap, touch }]) =>
      `${zone}: least ${least.toFixed(1)}${touch.length ? `, ${touch.length} touching (0)` : ''}${overlap.length ? `, overlapping: ${overlap.join(', ')}` : ''}`,
  );
  return `Cart poses proposed to AP4G-D (full four-lane market, every slot occupied; carts against every body, cart, counter and solid): hall rows beside the shopper on the south side, hall turns and lines across in front, paying beside the shopper away from its line. ${parts.join('; ')}.`;
}
/** A shopper and its cart, the cart ahead. */
const shopperFootprint = (at: Vec2, facing: Facing): Rect[] => [
  footprint(at, facing, LAYOUT9_FIGURES.shopper),
  footprint(at, facing, LAYOUT9_FIGURES.cart),
];
/** Strictly apart: at least `gap` between them. */
const apart = (a: Rect, b: Rect, gap = 0.5) =>
  !overlaps(
    { left: a.left - gap, right: a.right + gap, top: a.top - gap, bottom: a.bottom + gap },
    b,
  );
const inside = (inner: Rect, outer: Rect) =>
  inner.left >= outer.left &&
  inner.right <= outer.right &&
  inner.top >= outer.top &&
  inner.bottom <= outer.bottom;
/** Every built section's five waiting shoppers, facing their counter. */
const crowdOf = (state: GameState) =>
  built(state).flatMap((id) =>
    Array.from({ length: LAYOUT9_POCKETS_PER_STAND }, (_, pocket) => ({
      who: `${id} pocket ${pocket}`,
      rects: shopperFootprint(shopperSpot(state, id, pocket), 'north'),
    })),
  );
const crowdRects = (state: GameState) => crowdOf(state).flatMap((entry) => entry.rects);
/** A shopper or staff figure walking past: 31 wide (LAYOUT9_FIGURES) plus 1 each side. */
const NPC_HALF = LAYOUT9_FIGURES.staff.half;

function crowdProblems(state: GameState): string[] {
  const problems: string[] = [];
  const crowd = crowdOf(state);
  for (let a = 0; a < crowd.length; a++)
    for (let b = a + 1; b < crowd.length; b++)
      if (crowd[a].rects.some((ra) => crowd[b].rects.some((rb) => !apart(ra, rb))))
        problems.push(`${crowd[a].who} × ${crowd[b].who}`);
  const customerSolids = layoutSolids(state, 'customers');
  for (const entry of crowd)
    if (entry.rects.some((r) => customerSolids.some((solid) => overlaps(r, solid))))
      problems.push(`${entry.who} × a solid`);
  const staffSolids = layoutSolids(state, 'staff');
  const staff = built(state).flatMap((id) => [
    { who: `${id} player`, rect: footprint(standSpot(state, id), 'north', LAYOUT9_FIGURES.player) },
    {
      who: `${id} stock worker`,
      rect: footprint(standSpot(state, id, 65), layout9StockFacing(id), LAYOUT9_FIGURES.staff),
    },
  ]);
  for (let a = 0; a < staff.length; a++) {
    if (staffSolids.some((solid) => overlaps(staff[a].rect, solid)))
      problems.push(`${staff[a].who} × a solid`);
    for (const entry of crowd)
      if (entry.rects.some((r) => !apart(r, staff[a].rect)))
        problems.push(`${staff[a].who} × ${entry.who}`);
    for (let b = a + 1; b < staff.length; b++)
      if (!apart(staff[a].rect, staff[b].rect)) problems.push(`${staff[a].who} × ${staff[b].who}`);
  }
  for (const id of built(state)) {
    const sellers = layout9SellerSpots(id).map((at) =>
      footprint(at, 'south', LAYOUT9_FIGURES.staff),
    );
    sellers.forEach((rect, a) => {
      if (!inside(rect, layout9SectionRect(id)))
        problems.push(`${id} seller ${a} outside its section`);
      for (let b = a + 1; b < sellers.length; b++)
        if (!apart(rect, sellers[b])) problems.push(`${id} sellers ${a} × ${b}`);
    });
  }
  return problems;
}

describe('AP4G-C1 layout 9: stand crowds with the measured figures', () => {
  it(`five shoppers with carts at every section, the player, a stock worker and four sellers: no two overlap, in all ${BY_GEOMETRY.size} geometries`, () => {
    for (const state of BY_GEOMETRY.values())
      expect(crowdProblems(state), skeleton(state)).toEqual([]);
  });
  it('the player stocks and serves from its service spot, the spot hints send it to', () => {
    const state = REPRESENTATIVES.reduce((best, next) =>
      built(next).length > built(best).length ? next : best,
    );
    for (const { id } of PRODUCTS) {
      const service = standSpot(state, id);
      expect(playerStockSpot(state, id), id).toEqual(service);
      expect(distance(service, stockReachAnchor(state, id)), id).toBeLessThanOrEqual(
        GAME_CONFIG.interactionRadius - 20,
      );
      if (id !== 'egg')
        expect(
          distance(standSpot(state, id, 65), stockReachAnchor(state, id)),
          id,
        ).toBeLessThanOrEqual(GAME_CONFIG.interactionRadius - 15);
    }
  });
  it('with every pocket occupied, shoppers and staff (33 wide) still reach every spot', () => {
    for (const state of REPRESENTATIVES)
      expect(
        checkReach(state, grids(state, [], crowdRects(state), NPC_HALF), false),
        skeleton(state),
      ).toEqual([]);
  });
  it('with every pocket and every snake slot occupied, too', () => {
    for (const state of REPRESENTATIVES)
      expect(
        checkReach(state, grids(state, slots(state), crowdRects(state), NPC_HALF), true),
        skeleton(state),
      ).toEqual([]);
  });
  // AP4G-C1 follow-up: the player's real envelope (LAYOUT9_FIGURES.player, 56 across with arms
  // and tray) is binding against walls, counters and racks: on empty floor it reaches all of its
  // own targets (service spots, pallets within the pick radius, return point, the inner half of
  // every pad, cash, vault) in every building state. The engine has no crowd collision for the
  // player; where full pockets leave less than 56 is measured (docs/AP4GC_LAYOUT9.md §6).
  /** The player's half width less the grid's slack, as HALF_FIGURE for a figure of 50. */
  const PLAYER_HALF = LAYOUT9_FIGURES.player.half - 1.25;
  const playerProblems = (state: GameState, occupied: readonly Vec2[], crowd: readonly Rect[]) =>
    checkReach(state, grids(state, occupied, crowd, PLAYER_HALF), occupied.length > 0, {
      pick: AP4_PICK_RADIUS - 10,
      pad: PURCHASE_PAD.radius / 2,
    }).filter((problem) => problem.startsWith('player:'));
  it(`the player at its real width (56) reaches its targets in all ${REPRESENTATIVES.length} building states`, () => {
    for (const state of REPRESENTATIVES)
      expect(playerProblems(state, [], []), skeleton(state)).toEqual([]);
    if (REPORT) {
      const crowded = new Map<string, number>();
      for (const state of REPRESENTATIVES)
        for (const problem of playerProblems(state, [], crowdRects(state)))
          crowded.set(problem, (crowded.get(problem) ?? 0) + 1);
      findings.push(
        crowded.size
          ? `The player at its real width (56) past five waiting shoppers with carts at every section (no crowd collision in the engine; visual only): ${[...crowded].map(([problem, count]) => `${problem.replace('player: ', '')} (${count} of ${REPRESENTATIVES.length} states)`).join(', ')} need a narrower passage than 56.`
          : `The player at its real width (56) passes five waiting shoppers with carts at every section in all ${REPRESENTATIVES.length} building states.`,
      );
    }
  });
  it('checkouts: the counter envelope holds the AP4G-D belt; lines stand clear of counters and cashiers', () => {
    const state = REPRESENTATIVES.find((entry) => openCheckoutLanes(entry).length === 4)!;
    const lanes = openCheckoutLanes(state);
    expect(lanes).toHaveLength(4);
    const counters = lanes.map((lane) => checkoutCounterRect(state, lane.counter));
    for (const [i, lane] of lanes.entries()) {
      // AP4G-D's counter and belt top: 72.8 × 90, centred on the counter.
      const belt = {
        left: lane.counter.x - 36.4,
        right: lane.counter.x + 36.4,
        top: lane.counter.y - 45,
        bottom: lane.counter.y + 45,
      };
      expect(inside(belt, counters[i]), `lane ${lane.id} envelope`).toBe(true);
      const cashier = footprint(lane.cashier, 'west', LAYOUT9_FIGURES.staff);
      expect(
        counters.every((counter) => apart(cashier, counter, 0)),
        `lane ${lane.id} cashier`,
      ).toBe(true);
    }
    // Shoppers in line face the shopper ahead: the snake's first block runs south to slot 0, the
    // lines of lanes 2–4 north to their paying spot.
    const first = slots(state, 3);
    const lines = [
      ...first.map((at, index) => ({ who: `slot ${index}`, rects: shopperFootprint(at, 'south') })),
      ...lanes.flatMap((lane) =>
        lane.next.map((at, index) => ({
          who: `lane ${lane.id} next ${index}`,
          rects: shopperFootprint(at, 'north'),
        })),
      ),
    ];
    const cashiers = lanes.map((lane) => footprint(lane.cashier, 'west', LAYOUT9_FIGURES.staff));
    for (const { who, rects } of lines)
      for (const rect of rects) {
        expect(
          counters.every((counter) => apart(rect, counter)),
          `${who} × counter`,
        ).toBe(true);
        expect(
          cashiers.every((cashier) => apart(rect, cashier)),
          `${who} × cashier`,
        ).toBe(true);
      }
    // Slots 0–2 beside lane 1's counter: a shopper's half width (15.5) inside the 20 they keep.
    for (const at of first)
      expect(rectDistance(at, counters[0])).toBeGreaterThanOrEqual(
        LAYOUT9_FIGURES.shopper.half + 4,
      );
    if (REPORT) {
      const pay = shopperFootprint(lanes[0].pay, 'east')[1];
      findings.push(
        `Checkout, measured: slots 0–2 keep ${rectDistance(first[0], counters[0]).toFixed(1)} to lane 1's counter (shopper half width ${LAYOUT9_FIGURES.shopper.half}). A paying shopper faces the belt (renderer): its cart reaches ${(pay.right - counters[0].left).toFixed(1)} into the counter. In line, a cart reaches ${LAYOUT9_FIGURES.cart.front} ahead and a body ${LAYOUT9_FIGURES.shopper.back} behind: ${(LAYOUT9_FIGURES.cart.front + LAYOUT9_FIGURES.shopper.back - GAME_CONFIG.queueSpacing).toFixed(1)} more than the line pitch of ${GAME_CONFIG.queueSpacing}.`,
      );
      findings.push(cartPoseProposal(state, lanes, counters));
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Joining an occupied snake on the engine's own routes.

describe('AP4G-C1 layout 9: joining an occupied snake', () => {
  it('a shopper joining slot k passes slots 0…k−1 at a body’s distance (38 on the last step)', () => {
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const state of REPRESENTATIVES) {
      // The snake depends on the queue hall, the back row and the annex; columns do not change it.
      const key = [
        openSlots(state),
        ...['bakery', 'dairy', 'office', 'checkouts'].map((id) =>
          layout9ModuleOpen(state, layout9Module(id as never)) ? 1 : 0,
        ),
        openCheckoutLanes(state).length,
        built(state).length,
      ].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const origins = built(state).flatMap((id) => [3, 4].map((i) => shopperSpot(state, id, i)));
      const routes = new Map<string, Vec2[]>();
      const route = (from: Vec2, to: Vec2) => {
        const id = `${from.x},${from.y}>${to.x},${to.y}`;
        if (!routes.has(id)) routes.set(id, walkRoute(state, from, to));
        return routes.get(id)!;
      };
      const count = openSlots(state);
      for (const origin of origins)
        for (let k = 0; k < count; k++) {
          const [first, ...lanes] = queueApproach(state, origin, k);
          const walk = route(origin, first);
          if (!walk.length) {
            problems.push(`${key}: no route from ${origin.x},${origin.y} to ${first.x},${first.y}`);
            continue;
          }
          const path = [origin, ...walk, ...lanes];
          const occupied = slots(state, k);
          for (let s = 1; s < path.length; s++) {
            const last = s === path.length - 1;
            for (const slot of occupied) {
              const d = segmentDistance(path[s - 1], path[s], slot);
              if (d < (last ? 37.9 : 44))
                problems.push(
                  `${key}: from ${origin.x},${origin.y} to slot ${k}: ${Math.round(d)} from an occupied slot`,
                );
            }
          }
        }
    }
    expect(problems.slice(0, 20)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Purchase orders and a short run on the engine.

/**
 * 'office' and 'heldSecondCashier' are entitlements a market keeps from before the S7 gates
 * (AP4G-C3 carries them over from layout 8): they are set, not bought. Every other step is a
 * real purchase.
 */
type Step = UpgradeId | 'checkoutLane' | 'office' | 'heldSecondCashier';
const LATER: Step[] = [
  'wheatPlots',
  'breadOven',
  'grillMachine',
  'juicePress',
  'pasteMachine',
  'coffeeMachine',
  'expansion',
  'dairyMachine',
];
const ORDERS: Record<string, Step[]> = {
  'bot path': [
    'eggPlots',
    'corn',
    'cashier',
    'expansion',
    'pasteMachine',
    'helpers',
    'expansion',
    'coffeeMachine',
    'strawberryBeds',
    'jamKettle',
    'expansion',
    'juicePress',
    'grillMachine',
    'wheatPlots',
    'breadOven',
    'office',
    'accountant',
    'expansion',
    'dairyMachine',
    'secondCashier',
    'checkoutLane',
    'checkoutLane',
  ],
  'expansions first, no listings': [
    'expansion',
    'expansion',
    'expansion',
    'expansion',
    'cashier',
    'helpers',
    'eggPlots',
    'corn',
    'strawberryBeds',
    ...LATER.filter((step) => step !== 'expansion'),
    'jamKettle',
    'secondCashier',
  ],
  'grandfathered: second checkout and office before any expansion': [
    'cashier',
    'heldSecondCashier',
    'office',
    'accountant',
    'carts',
    'carts',
    'carts',
    'carts',
    'carts',
    'carts',
    'carts',
    'carts',
    'eggPlots',
    'expansion',
    'corn',
    'expansion',
    'strawberryBeds',
    'jamKettle',
    'expansion',
    ...LATER,
    'checkoutLane',
    'checkoutLane',
  ],
  'dairy before the bakery': [
    'cashier',
    'expansion',
    'expansion',
    'expansion',
    'expansion',
    'dairyMachine',
    'wheatPlots',
    'breadOven',
    'eggPlots',
    'corn',
    'grillMachine',
    'strawberryBeds',
    'jamKettle',
    'secondCashier',
  ],
};

function layout9Engine(): GameEngine {
  const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4', layout: 9 });
  // Player level 60: every level gate of these orders is open, and prices that follow the
  // player's level (office, accountant) stay far below the balance.
  Object.assign(engine.state, { money: 1e12, xp: xpForLevel(60), totalServed: 100_000 });
  return engine;
}
function buy(engine: GameEngine, step: Step): void {
  if (step === 'checkoutLane') expect(engine.purchaseCheckoutLane().ok, step).toBe(true);
  else if (step === 'office') {
    // Any expansion: granted the way AP4G-C3 grandfathers an existing office (C2 sells it from
    // expansion 3 and level 15; tests/ap4gc-economy.test.ts buys it).
    engine.state.officeAnnex = { source: 'grant', paid: 0, at: 0 };
    applyUpgradeEffects(engine.state);
    engine.update(0);
  } else if (step === 'heldSecondCashier') {
    engine.state.upgrades.secondCashier = 1;
    applyUpgradeEffects(engine.state);
    engine.update(0);
  } else expect(engine.purchaseUpgrade(step), step).toBe(true);
}
function standsFree(engine: GameEngine, label: string): void {
  const { state } = engine;
  expect(canStand(state, state.player, 'manager'), `${label}: player`).toBe(true);
  for (const worker of state.workers)
    expect(
      canStand(state, worker, 'staff'),
      `${label}: stock worker ${worker.id} at ${Math.round(worker.x)},${Math.round(worker.y)}`,
    ).toBe(true);
  if (state.upgrades.accountant > 0)
    expect(
      canStand(state, state.office.accountant, 'accountant'),
      `${label}: accountant at ${Math.round(state.office.accountant.x)},${Math.round(state.office.accountant.y)}`,
    ).toBe(true);
}

describe('AP4G-C1 layout 9: purchase orders on the engine', () => {
  for (const [name, order] of Object.entries(ORDERS))
    it(name, () => {
      const engine = layout9Engine();
      expect(engine.state.layoutVersion).toBe(9);
      standsFree(engine, `${name} · start`);
      order.forEach((step, index) => {
        buy(engine, step);
        for (let t = 0; t < 2000; t += 100) engine.update(100);
        const label = `${name} · ${index + 1}. ${step}`;
        standsFree(engine, label);
        const view = engine.getLayout9()!;
        expect(view.version, label).toBe(9);
        const problems = checkReach(engine.state, grids(engine.state), false);
        expect(problems, label).toEqual([]);
      });
    });

  it('a five-minute market on layout 9: shoppers buy, queue and pay; nobody stands in a solid', () => {
    const engine = layout9Engine();
    Object.assign(engine.state, { money: 5000 });
    for (const id of ['cashier', 'helpers', 'eggPlots', 'corn', 'expansion'] as UpgradeId[])
      expect(engine.purchaseUpgrade(id), id).toBe(true);
    engine.state.player = { ...standSpot(engine.state, 'tomato') };
    const served = engine.state.totalServed;
    const money = engine.state.money + uncollectedCash(engine.state);
    for (let t = 0; t < 300_000; t += 50) {
      engine.update(50);
      if (t % 5000 === 0) {
        const { state } = engine;
        for (const customer of state.customers)
          if (customer.state !== 'ENTERING' && customer.state !== 'LEAVING')
            expect(
              canStand(state, customer, 'public') ||
                layoutSolids(state, 'customers').every((r) => !inRect(customer, r)),
              `customer ${customer.id} ${customer.state} at ${Math.round(customer.x)},${Math.round(customer.y)}`,
            ).toBe(true);
        standsFree(engine, `t=${t}`);
        for (const value of [state.money, state.player.x, state.player.y])
          expect(Number.isFinite(value)).toBe(true);
      }
    }
    expect(engine.state.totalServed - served).toBeGreaterThan(20);
    // Takings stay physical (piles, vault) until collected.
    expect(engine.state.money + uncollectedCash(engine.state)).toBeGreaterThan(money);
  });

  it('layout 8 stays the AP4 default; only an explicit layout 9 engine has a layout-9 view', () => {
    const ap4 = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
    expect(ap4.state.layoutVersion).toBe(8);
    expect(ap4.getLayout9()).toBeNull();
    expect(ap4.getAp4Layout()).not.toBeNull();
    expect(new GameEngine(createInitialState()).getLayout9()).toBeNull();
    expect(new GameEngine(createInitialState('ap2'), { economy: 'ap2' }).getLayout9()).toBeNull();
    const nine = new GameEngine(createInitialState('ap4'), { economy: 'ap4', layout: 9 });
    expect(nine.getLayout9()).toEqual(
      layout9View(nine.state, Math.min(50, 8 + nine.state.upgrades.carts)),
    );
  });

  it('a leaving shopper walks to its lane’s exit apron and out of its door', () => {
    for (const state of REPRESENTATIVES) {
      for (const lane of openCheckoutLanes(state)) {
        const shopper = { ...lane.pay, bay: 0 } as CustomerData;
        const path = leaveRoute(state, shopper, lane.id);
        expect(path.length, `${skeleton(state)} lane ${lane.id}`).toBeGreaterThan(2);
        const door = lane.id === 2 || lane.id === 3 ? 1840 : 1300;
        expect(
          path.some((p) => Math.abs(p.y - 1100) < 1 && Math.abs(p.x - door) < 1),
          `${skeleton(state)} lane ${lane.id} door`,
        ).toBe(true);
      }
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Plan D acceptance (AP4G §1) along the stages of docs/ap4ga-measurements.md.

const E1 = { eggPlots: 1, corn: 1, cashier: 1, expansion: 1, pasteMachine: 1 };
const E2 = { ...E1, expansion: 2, coffeeMachine: 1, strawberryBeds: 1, jamKettle: 1 };
const E3 = { ...E2, expansion: 3, juicePress: 1, grillMachine: 1 };
const BAKERY = { ...E3, wheatPlots: 1, breadOven: 1 };
const E4 = { ...BAKERY, expansion: 4, dairyMachine: 1 };
const CHECKOUT = { ...E4, secondCashier: 1 };
const STAGES: Array<{
  short: string;
  upgrades: Partial<Record<UpgradeId, number>>;
  office: boolean;
}> = [
  { short: 'Start', upgrades: {}, office: false },
  { short: 'Eggs', upgrades: { eggPlots: 1 }, office: false },
  { short: 'Exp 1', upgrades: E1, office: false },
  { short: 'Exp 2', upgrades: E2, office: false },
  { short: 'Exp 3', upgrades: E3, office: false },
  { short: 'Bakery', upgrades: BAKERY, office: false },
  { short: 'Exp 4', upgrades: E4, office: false },
  { short: '2nd checkout', upgrades: CHECKOUT, office: false },
  { short: 'Office', upgrades: CHECKOUT, office: true },
];
/** Layout-8 mean supply walk by stage (docs/ap4ga-measurements.md, measured on the engine). */
const LAYOUT8_SUPPLY = [467, 559, 606, 480, 478, 476, 527, 527, 527];
const PURCHASE_ORDER: Array<UpgradeId | 'office'> = [
  'eggPlots',
  'corn',
  'cashier',
  'expansion',
  'pasteMachine',
  'expansion',
  'coffeeMachine',
  'strawberryBeds',
  'jamKettle',
  'expansion',
  'juicePress',
  'grillMachine',
  'wheatPlots',
  'breadOven',
  'expansion',
  'dairyMachine',
  'secondCashier',
  'office',
];

function stageState(upgrades: Partial<Record<UpgradeId, number>>, office: boolean): GameState {
  const state = createInitialState('ap4');
  state.layoutVersion = 9;
  Object.assign(state.upgrades, upgrades);
  if (office) state.officeAnnex = { source: 'grant', paid: 0, at: 0 };
  applyUpgradeEffects(state);
  return state;
}
const area = (r: Rect) => (r.right - r.left) * (r.bottom - r.top);
/** Hall and receiving (Plan D's "hall"), and the annex. */
function floorArea(state: GameState) {
  const open = layout9OpenModules(state);
  const hall = open
    .filter((m) => m.kind === 'hall' || m.kind === 'receiving')
    .reduce((sum, m) => sum + m.rects.reduce((s, r) => s + area(r), 0), 0);
  const office = open.some((m) => m.kind === 'office') ? area(LAYOUT9_OFFICE_SPOTS.rect) : 0;
  return { hall, office };
}
const routeOf = (state: GameState, from: Vec2, to: Vec2, access: VaultAccess) => {
  const path = walkRoute(state, from, to, access);
  return { path, length: pathLength(from, path) };
};
/**
 * Smallest depth in front of a built section down to the next solid or snake slot (a body of 20)
 * across its middle 100 (Plan D's "front aisle": the pocket row and a passing figure need 100).
 */
function frontAisle(state: GameState): number {
  const below = [
    ...layoutSolids(state, 'customers'),
    ...slots(state).map((slot) => square(slot, 20)),
  ];
  return Math.min(
    Infinity,
    ...built(state).map((id) => {
      const section = layout9SectionRect(id);
      const middle = (section.left + section.right) / 2;
      const next = below
        .filter((r) => r.top >= section.bottom && r.left < middle + 50 && r.right > middle - 50)
        .reduce((nearest, r) => Math.min(nearest, r.top), Infinity);
      return next - section.bottom;
    }),
  );
}
/** Product places in open hall modules whose product is not listed (prepared empty places). */
const emptyPlaces = (state: GameState): ProductId[] =>
  PRODUCTS.filter(
    ({ id }) => layout9ModuleOpen(state, layout9SectionModule(id)) && !standBuilt(state, id),
  ).map(({ id }) => id);

/** Length along `path` (from `from`) until it first comes within `radius` of `anchor`. */
function lengthUntilWithin(from: Vec2, path: readonly Vec2[], anchor: Vec2, radius: number) {
  let total = 0;
  let at = from;
  if (distance(at, anchor) <= radius) return 0;
  for (const next of path) {
    const dx = next.x - at.x;
    const dy = next.y - at.y;
    const length = Math.hypot(dx, dy);
    // First t in [0, 1] with |at + t·d − anchor| ≤ radius.
    const fx = at.x - anchor.x;
    const fy = at.y - anchor.y;
    const a = dx * dx + dy * dy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - radius * radius;
    const disc = b * b - 4 * a * c;
    if (a > 0 && disc >= 0) {
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t >= 0 && t <= 1) return total + t * length;
    }
    total += length;
    at = next;
  }
  return total;
}

function measure(state: GameState) {
  const sections = built(state);
  const staffGaps = narrowGaps(layoutSolids(state, 'staff'));
  const customerGaps = narrowGaps(layoutSolids(state, 'customers'));
  const narrow: string[] = [];
  const note = (what: string, from: Vec2, path: Vec2[], gaps: ReturnType<typeof narrowGaps>) => {
    const width = narrowestOn([from, ...path], gaps);
    if (width !== null) narrow.push(`${what} (${width})`);
  };
  // Layout 8's staff spot is both the service and the stock spot; layout 9 separates them (five
  // pockets stand between counter and aisle). Supply is measured to the stock spot, where goods
  // are handed over; the player hands over from anywhere within reach of the stock anchor.
  const supply = sections.map((id) => {
    const from = pickPosition(state, id);
    const route = routeOf(state, from, standSpot(state, id, 65), 'staff');
    note(`supply ${id}`, from, route.path, staffGaps);
    return route.length;
  });
  const delivery = sections.map((id) => {
    const from = pickPosition(state, id);
    const route = routeOf(state, from, standSpot(state, id), 'manager');
    return lengthUntilWithin(
      from,
      route.path,
      stockReachAnchor(state, id),
      GAME_CONFIG.interactionRadius,
    );
  });
  const head = queueSlot(state, 0);
  const shopping = sections.map((id) => {
    const pocket = shopperSpot(state, id, 0);
    const a = routeOf(state, LAYOUT9_INSIDE, pocket, 'public');
    const b = routeOf(state, pocket, head, 'public');
    note(`shopping ${id}`, LAYOUT9_INSIDE, a.path, customerGaps);
    note(`to the snake from ${id}`, pocket, b.path, customerGaps);
    return a.length + b.length;
  });
  const tomato = pickPosition(state, 'tomato');
  const loopLegs: Array<[Vec2, Vec2]> = [
    [tomato, standSpot(state, 'tomato')],
    [standSpot(state, 'tomato'), GAME_CONFIG.cashierSpot],
    [GAME_CONFIG.cashierSpot, GAME_CONFIG.storeCash],
    [GAME_CONFIG.storeCash, tomato],
  ];
  const loop = loopLegs.reduce((total, [a, b]) => {
    const route = routeOf(state, a, b, 'manager');
    note('loop', a, route.path, staffGaps);
    return total + route.length;
  }, 0);
  const owned = layout9OfficeOwned(state);
  const collect = officeAt(state).vaultCollect;
  const vaultWalk = owned ? routeOf(state, GAME_CONFIG.storeCash, collect, 'manager') : null;
  if (vaultWalk) note('vault', GAME_CONFIG.storeCash, vaultWalk.path, staffGaps);
  const till = GAME_CONFIG.cashierSpot;
  const round = (points: Vec2[]) =>
    points
      .slice(1)
      .reduce((total, p, i) => total + routeOf(state, points[i], p, 'manager').length, 0);
  const mean = (values: number[]) =>
    values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;
  return {
    sections: sections.length,
    ...floorArea(state),
    supply: mean(supply),
    supplyMax: Math.max(0, ...supply),
    delivery: mean(delivery),
    shopping: mean(shopping),
    loop,
    vaultWalk: vaultWalk?.length ?? null,
    piles: round([till, GAME_CONFIG.storeCash, GAME_CONFIG.secondCash, till]),
    vaultRound: owned ? round([till, collect, till]) : null,
    narrow,
    frontAisle: frontAisle(state),
    emptyPlaces: emptyPlaces(state),
  };
}

describe('AP4G-C1 layout 9: Plan D acceptance', () => {
  const results = STAGES.map((stage) => {
    const state = stageState(stage.upgrades, stage.office);
    const plan = planAudit(PLAN_D, {
      upgrades: stage.upgrades,
      listed: state.unlockedProducts,
      office: stage.office,
    });
    return { stage, state, layout9: measure(state), plan };
  });

  it('stage floor within ±5 % of Plan D; no purchase adds more than 165k', () => {
    for (const { stage, layout9, plan } of results) {
      expect(Math.abs(layout9.hall / plan.hall - 1), `${stage.short} hall`).toBeLessThanOrEqual(
        0.05,
      );
      if (stage.office)
        expect(Math.abs(layout9.office / plan.office - 1), 'office').toBeLessThanOrEqual(0.05);
    }
    let upgrades: Partial<Record<UpgradeId, number>> = {};
    let office = false;
    let before = floorArea(stageState(upgrades, office));
    for (const step of PURCHASE_ORDER) {
      if (step === 'office') office = true;
      else upgrades = { ...upgrades, [step]: (upgrades[step] ?? 0) + 1 };
      const after = floorArea(stageState(upgrades, office));
      const added = after.hall + after.office - before.hall - before.office;
      expect(added, step).toBeLessThanOrEqual(165_000);
      before = after;
    }
  });

  it('every legal next purchase adds at most 165k of floor', () => {
    const index = new Map(SETS.map((p, i) => [purchaseKey(p), i]));
    const floor = STATES.map((state) => {
      const { hall, office } = floorArea(state);
      return hall + office;
    });
    const opened = (a: GameState, b: GameState) => {
      const before = new Set(layout9OpenModules(a).map((module) => module.id));
      return layout9OpenModules(b)
        .map((module) => module.id)
        .filter((id) => !before.has(id))
        .join('+');
    };
    let worst = { added: 0, what: '' };
    let steps = 0;
    const over = new Map<string, { added: number; count: number; example: string }>();
    for (const [i, owned] of SETS.entries())
      for (const { what, next } of nextPurchases(owned)) {
        const j = index.get(purchaseKey(next));
        expect(j, `${purchaseKey(owned)} + ${what} is enumerated`).toBeDefined();
        const added = floor[j!] - floor[i];
        expect(added, `${purchaseKey(owned)} + ${what}`).toBeGreaterThanOrEqual(0);
        steps++;
        if (added > worst.added) worst = { added, what: `${what} at ${purchaseKey(owned)}` };
        if (added > 165_000) {
          const key = `${what} opening ${opened(STATES[i], STATES[j!])}`;
          const entry = over.get(key) ?? { added, count: 0, example: purchaseKey(owned) };
          over.set(key, { ...entry, added: Math.max(entry.added, added), count: entry.count + 1 });
        }
      }
    // AP4G-C1 follow-up: no exceptions. A front product listed alone opens only its column's
    // strip and front module, column 2's back products open column 1's aisle (k1a) with them,
    // and the dairy opens the back aisle without the bakery (docs/AP4GC_LAYOUT9.md §6).
    expect(Object.fromEntries([...over].map(([key, { added }]) => [key, added]))).toEqual({});
    expect(worst.added).toBeLessThanOrEqual(165_000);
    if (REPORT) {
      findings.push(
        `Every legal next purchase from every one of the ${SETS.length} states (${steps} steps): the largest adds ${Math.round(worst.added / 1000)}k (${worst.what}; expansion|listings|second checkout|office|lanes|carts).`,
      );
      for (const [key, { added, count, example }] of over)
        findings.push(
          `Over 165k: ${key}, ${Math.round(added / 1000)}k, ${count} of the ${steps} steps (for example from ${example}). Every other step adds at most 165k.`,
        );
    }
  });
  it('opening loop ≤ 1650, supply walk ≤ 1.2 × layout 8, vault walk ≤ 600, vault round ≤ 1.1 × piles', () => {
    expect(results[0].layout9.loop).toBeLessThanOrEqual(1650);
    results.forEach(({ stage, layout9 }, i) =>
      expect(layout9.supply / LAYOUT8_SUPPLY[i], `${stage.short} supply`).toBeLessThanOrEqual(1.2),
    );
    // The player's carry to the point it can stock from holds the same bound.
    results.forEach(({ stage, layout9 }, i) =>
      expect(layout9.delivery / LAYOUT8_SUPPLY[i], `${stage.short} delivery`).toBeLessThanOrEqual(
        1.2,
      ),
    );
    const office = results.at(-1)!.layout9;
    expect(office.vaultWalk!).toBeLessThanOrEqual(600);
    expect(office.vaultRound! / office.piles).toBeLessThanOrEqual(1.1);
  });

  it('no measured route squeezes through a gap narrower than a figure', () => {
    for (const { stage, layout9 } of results) expect(layout9.narrow, stage.short).toEqual([]);
  });

  it('front aisles of at least 100; no prepared empty product places from expansion 3 on', () => {
    results.forEach(({ stage, layout9 }, i) => {
      expect(layout9.frontAisle, `${stage.short} front aisle`).toBeGreaterThanOrEqual(100);
      if (i >= 4) expect(layout9.emptyPlaces, `${stage.short} empty places`).toEqual([]);
    });
  });

  it.skipIf(!REPORT)('writes the measured tables', () => {
    const k = (value: number) => `${Math.round(value / 1000)}k`;
    out('# AP4G-C1 layout 9 measurements');
    out();
    out(
      'Generated by `tests/ap4gc-layout9.test.ts` (`AP4GC_REPORT=<file> npx vitest run tests/ap4gc-layout9.test.ts`) on the production geometry. Deterministic. Same stages and measures as docs/ap4ga-measurements.md; Plan D from tests/ap4ga/proposal.ts.',
    );
    out();
    out(
      `Purchase states enumerated: ${SETS.length}; distinct geometries: ${BY_GEOMETRY.size}; building states (routing representatives): ${REPRESENTATIVES.length}.`,
    );
    out();
    out(
      '| Stage | Sections | Empty places | Hall (Plan D) | Δ | Annex | Supply to the stock spot, mean / max (layout 8) | ×L8 | Player delivery mean | ×L8 | Shopping (Plan D) | Front aisle | Loop | Vault walk | Vault / piles round |',
    );
    out(
      '| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    );
    results.forEach(({ stage, layout9, plan }, i) =>
      out(
        `| ${stage.short} | ${layout9.sections} | ${layout9.emptyPlaces.join(', ') || '–'} | ${k(layout9.hall)} (${k(plan.hall)}) | ${(100 * (layout9.hall / plan.hall - 1)).toFixed(1)} % | ${layout9.office ? k(layout9.office) : '–'} | ${Math.round(layout9.supply)} / ${Math.round(layout9.supplyMax)} (${LAYOUT8_SUPPLY[i]}) | ${(layout9.supply / LAYOUT8_SUPPLY[i]).toFixed(2)} | ${Math.round(layout9.delivery)} | ${(layout9.delivery / LAYOUT8_SUPPLY[i]).toFixed(2)} | ${Math.round(layout9.shopping)} (${Math.round(plan.shopping)}) | ${layout9.frontAisle} | ${Math.round(layout9.loop)} | ${layout9.vaultWalk === null ? '–' : Math.round(layout9.vaultWalk)} | ${layout9.vaultRound === null ? '–' : `${Math.round(layout9.vaultRound)} / ${Math.round(layout9.piles)} = ${(layout9.vaultRound / layout9.piles).toFixed(2)}×`} |`,
      ),
    );
    out();
    out('Floor added by each purchase (hall, receiving and annex), in the order of the stages:');
    out();
    let upgrades: Partial<Record<UpgradeId, number>> = {};
    let office = false;
    let before = floorArea(stageState(upgrades, office));
    const steps: string[] = [];
    for (const step of PURCHASE_ORDER) {
      if (step === 'office') office = true;
      else upgrades = { ...upgrades, [step]: (upgrades[step] ?? 0) + 1 };
      const after = floorArea(stageState(upgrades, office));
      const added = after.hall + after.office - before.hall - before.office;
      if (added) steps.push(`${step} +${k(added)}`);
      before = after;
    }
    out(steps.join(', '));
    out();
    out('Findings of the checks:');
    out();
    for (const finding of findings) out(`- ${finding}`);
    mkdirSync(dirname(REPORT!), { recursive: true });
    writeFileSync(REPORT!, `${lines.join('\n')}\n`);
  });
});

// ---------------------------------------------------------------------------------------------
// The shared view and its stage fixture.

describe('AP4G-C1 layout 9: shared view for AP4G-D', () => {
  it('stage fixture: tests/fixtures/ap4gc/layout9-stages.json', () => {
    const views = Object.fromEntries(
      LAYOUT9_STAGES.map((stage) => [stage.id, layout9StageView(stage.id)]),
    );
    const json = `${JSON.stringify({ stages: LAYOUT9_STAGES, views }, null, 2)}\n`;
    if (process.env.UPDATE_LAYOUT9_FIXTURE || !existsSync(FIXTURE)) {
      mkdirSync(dirname(FIXTURE), { recursive: true });
      writeFileSync(FIXTURE, json);
    }
    expect(JSON.parse(readFileSync(FIXTURE, 'utf8'))).toEqual(JSON.parse(json));
  });

  it('the view draws only open walls, solids the engine uses and spots it walks to', () => {
    for (const stage of LAYOUT9_STAGES) {
      const state = {
        ...createInitialState('ap4'),
        ...layout9StageState(stage),
        layoutVersion: 9,
      } as GameState;
      const view = layout9StageView(stage.id);
      const walls = [
        ...view.walls.outer,
        ...view.walls.receiving,
        ...view.walls.office,
        ...view.walls.vault,
      ];
      expect(walls).toEqual(layout9WallList(state));
      const solids = layoutSolids(state, 'staff');
      for (const wall of walls) expect(solids).toContainEqual(wall);
      for (const counter of view.counters)
        for (const section of counter.sections) {
          expect(section.built).toBe(standBuilt(state, section.product));
          if (section.built) expect(solids).toContainEqual(section.rect);
          expect(section.serviceSpot).toEqual(standSpot(state, section.product));
          expect(section.pockets[0]).toEqual(shopperSpot(state, section.product, 0));
        }
      expect(view.queue.slots).toHaveLength(50);
      expect(view.queue.open).toBe(openSlots(state));
      expect(view.modules.map((m) => m.id)).toEqual(LAYOUT9_MODULES.map((m) => m.id));
      for (const product of PRODUCTS)
        expect(view.pallets[product.id].pick).toEqual(pickPosition(state, product.id));
      expect(view.office.owned).toBe(layout9OfficeOwned(state));
    }
  });
});
