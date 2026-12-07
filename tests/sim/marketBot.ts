/**
 * Headless market bot for balance estimates. It plays the real engine without rendering:
 * harvest → stock → serve → collect, the vault when the accountant fills it, and buys
 * upgrades by a simple, honest priority. It is not optimal; it shows where an average
 * player waits and how far a market gets in a given time.
 */
import { BUSINESS_MILESTONES, nextBusinessGoal } from '../../src/game/data/career';
import { CASH_POINTS, cashPointOpen } from '../../src/game/data/cashPoints';
import { GAME_CONFIG } from '../../src/game/data/gameConfig';
import { MACHINES } from '../../src/game/data/machines';
import { OFFICE } from '../../src/game/data/office';
import { PRODUCTS, plotCount } from '../../src/game/data/products';
import { farmSpot, machineSpot, standSpot, trashPosition } from '../../src/game/data/layout';
import {
  UPGRADES,
  cartCapacity,
  playerLevel,
  upgradeAvailable,
  upgradeById,
  upgradeCost,
} from '../../src/game/data/upgrades';
import { GameEngine } from '../../src/game/systems/GameEngine';
import { orderedQueue } from '../../src/game/systems/CustomerSystem';
import { itemCount } from '../../src/game/systems/InventorySystem';
import { walkRoute } from '../../src/game/systems/Navigation';
import { createInitialState } from '../../src/game/systems/SaveSystem';
import type { GameState, PlayerInput, UpgradeId, Vec2 } from '../../src/game/types';
import { departmentServicePosition, type DepartmentUpgrade } from '../../src/game/data/departments';

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Upgrades that do not add income; an average player buys them later or never. */
const SKIP: ReadonlySet<UpgradeId> = new Set(['sprint']);
/** First levels that open new products, areas, checkouts or staff come first. */
const OPENERS: ReadonlySet<UpgradeId> = new Set([
  'expansion',
  'cashier',
  'helpers',
  'eggPlots',
  'corn',
  'strawberryBeds',
  'wheatPlots',
  'secondCashier',
  'driveThrough',
  'driveRunner',
  'driveCashier',
  ...MACHINES.map((machine) => machine.upgrade),
]);

export interface Purchase {
  at: number;
  id: UpgradeId | `tomato:${DepartmentUpgrade}`;
  level: number;
  cost: number;
}

export interface SimulationReport {
  engine: GameEngine;
  purchases: Purchase[];
  /** First time (ms) each named milestone was reached. */
  timeline: Record<string, number>;
  /** Stretches (ms) with money to spend but every useful upgrade gated or maxed. */
  gated: Array<{ from: number; to: number; waitingFor: string }>;
  samples: Array<{
    at: number;
    level: number;
    money: number;
    earned: number;
    served: number;
    brand: number;
    expansion: number;
  }>;
}

export interface SimulationOptions {
  durationMs: number;
  /** Real engine steps; 50 ms matches the game. */
  stepMs?: number;
  state?: GameState;
  /** Also run contracts and rush hours, the optional XP sources of an active player. */
  engaged?: boolean;
  /** Called once per game second with the bot's current target, for debugging runs. */
  onSecond?: (state: GameState, target: Vec2) => void;
  /** Called after every engine step, e.g. by the engagement metrics collector. */
  onStep?: (engine: GameEngine) => void;
  /**
   * active (default): harvest, stock and serve whenever useful.
   * automation: work by hand only until the first cashier and helper are hired, then only
   * collect cash and invest, like a player who lets the staff run the market.
   */
  mode?: 'active' | 'automation';
  /** Also invest in the upgrades that relieve the bottleneck seen over the last minute. */
  bottlenecks?: boolean;
  /** false: never buy or claim anything, for controlled comparisons from one saved state. */
  invest?: boolean;
  /** Engine to play; defaults to a new engine for `state`. */
  engine?: GameEngine;
}

export function playMarket({
  durationMs,
  stepMs = 50,
  state: initial,
  engaged = false,
  onSecond,
  onStep,
  mode = 'active',
  bottlenecks = false,
  invest = true,
  engine: given,
}: SimulationOptions): SimulationReport {
  const engine = given ?? new GameEngine(initial ?? createInitialState());
  const state = engine.state;
  const purchases: Purchase[] = [];
  const timeline: Record<string, number> = {};
  const gated: SimulationReport['gated'] = [];
  const samples: SimulationReport['samples'] = [];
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
      // Route planning dominates the run time; routes stay valid until a purchase builds.
      replanIn = 60;
    }
    replanIn--;
    while (route.length > 1 && distance(player, route[0]) < 2) route.shift();
    const next = route[0] ?? target;
    const dx = next.x - player.x;
    const dy = next.y - player.y;
    const step = (GAME_CONFIG.playerSpeed * state.walkSpeed * stepMs) / 1000;
    const length = Math.hypot(dx, dy);
    const scale = length > step ? 1 / length : 1 / step;
    return { x: dx * scale, y: dy * scale };
  };

  // What the bot is saving for; cash is worth fetching once it covers a good part of it.
  let goalCost = 0;
  let harvesting = false;
  let vaultTrip = false;
  // Piles pay out once per entry and re-arm 25 units outside the pickup circle, as in
  // CashCollectionSystem; after a pickup the bot walks on before coming back.
  const collectable = (id: (typeof CASH_POINTS)[number]['id']) =>
    cashPointOpen(state, id) &&
    (state.cashStacks[id].collectionArmed ||
      distance(state.player, CASH_POINTS.find((point) => point.id === id)!.position) >
        GAME_CONFIG.cashCollectRadius + 25);
  const ap1 = state.features?.ap1 === true;
  const department = state.departments.tomato;
  const staffed = () =>
    state.cashier && state.upgrades.helpers > 0 && (!ap1 || department.staff > 0);
  // AP1: shoppers at the tomato stand that still need service.
  const standLoad = () =>
    ap1
      ? state.customers.filter(
          (customer) =>
            customer.targetProduct === 'tomato' && customer.state === 'WAITING_FOR_PRODUCT',
        ).length
      : 0;
  const tillLoad = () =>
    orderedQueue(state).filter((customer) => ['QUEUEING', 'PAYING'].includes(customer.state))
      .length;
  let helpingStand = false;
  const decide = (): Vec2 => {
    const handsOn = mode === 'active' || !staffed();
    const front = orderedQueue(state)[0];
    if (handsOn && !state.cashier && front && ['QUEUEING', 'PAYING'].includes(front.state))
      return GAME_CONFIG.cashierSpot;
    // Before the first seller the player hands out tomatoes personally.
    if (handsOn && ap1 && !department.staff && standLoad() > 0 && state.shelves.tomato > 0)
      return departmentServicePosition();
    // An active AP1 player keeps the stands stocked and otherwise helps at the busier
    // staffed station: the till or the tomato stand.
    if (mode === 'active' && ap1 && (state.cashier || department.staff)) {
      // Supply work only pays when there are goods to fetch for a low stand.
      const fetchable = (id: (typeof PRODUCTS)[number]['id']) =>
        state.farms[id].plots.some((plot) => plot.ready > 0) ||
        MACHINES.some((machine) => machine.output === id && state.machines[machine.id].output > 0);
      const shortage = state.customers.some(
        (customer) =>
          customer.state === 'WAITING_FOR_PRODUCT' &&
          state.shelves[customer.targetProduct] === 0 &&
          fetchable(customer.targetProduct),
      );
      // The department stand needs tomatoes; the other stands only matter when someone waits.
      const low = state.shelves.tomato < state.shelfCapacities.tomato * 0.35 && fetchable('tomato');
      const stockable = PRODUCTS.some(
        (p) => state.inventory[p.id] > 0 && state.shelves[p.id] < state.shelfCapacities[p.id],
      );
      // Cash only when it adds up to a real step towards the next purchase.
      const bigPile = CASH_POINTS.find(
        (point) =>
          collectable(point.id) &&
          state.cashStacks[point.id].amount >= Math.max(30, goalCost * 0.25),
      );
      if (bigPile) return bigPile.position;
      if (!shortage && !low && !stockable) {
        harvesting = false;
        const till = state.cashier ? tillLoad() : -1;
        const stand = department.staff ? standLoad() : -1;
        // Prefer the current spot unless the other line is clearly longer.
        helpingStand = stand > till + (helpingStand ? -1 : 1) || till < 0;
        return helpingStand ? departmentServicePosition() : GAME_CONFIG.cashierSpot;
      }
    }
    const pile = Math.max(10, goalCost * 0.1);
    for (const point of CASH_POINTS)
      if (collectable(point.id) && state.cashStacks[point.id].amount >= pile) return point.position;
    // The accountant carries register cash to the vault; fetch it when it matters.
    if (state.office.vault >= Math.max(200, goalCost * 0.5)) vaultTrip = true;
    if (vaultTrip) {
      // The vault pays once per visit, like the piles: after a pickup the bot walks on even
      // if the accountant has already deposited more.
      if (state.office.vault === 0 || !state.office.collectionArmed) vaultTrip = false;
      else return OFFICE.vaultCollect;
    }
    if (!handsOn) {
      for (const point of CASH_POINTS)
        if (collectable(point.id) && state.cashStacks[point.id].amount > 0) return point.position;
      return GAME_CONFIG.playerStart;
    }
    const needs = (id: (typeof PRODUCTS)[number]['id']) =>
      state.shelfCapacities[id] - state.shelves[id] - state.inventory[id];
    const carried = PRODUCTS.find(
      (p) => state.inventory[p.id] > 0 && state.shelves[p.id] < state.shelfCapacities[p.id],
    );
    const roomLeft = itemCount(state.inventory) < state.inventoryCapacity;
    const crop = PRODUCTS.filter(
      (p) =>
        p.kind === 'farm' &&
        plotCount(state, p.id) > 0 &&
        state.farms[p.id].plots.some((plot) => plot.ready > 0) &&
        needs(p.id) > 0,
    ).sort((a, b) => b.sellingPrice - a.sellingPrice)[0];
    const output = MACHINES.find(
      (m) =>
        state.upgrades[m.upgrade] > 0 &&
        state.upgrades.expansion >= m.area &&
        state.machines[m.id].output > 0 &&
        needs(m.output) > 0,
    );
    // Walking through crops fills the basket; with nothing stockable, empty it at the bin.
    if (!carried && !roomLeft) return trashPosition(state);
    if (!carried) harvesting = true;
    if ((!crop && !output) || !roomLeft) harvesting = false;
    if (harvesting && output) return machineSpot(state, output);
    if (harvesting && crop) {
      const plot = state.farms[crop.id].plots.findIndex((entry) => entry.ready > 0);
      return farmSpot(state, crop.id, plot);
    }
    if (carried) return standSpot(state, carried);
    for (const point of CASH_POINTS)
      if (collectable(point.id) && state.cashStacks[point.id].amount > 0) return point.position;
    if (ap1 && department.staff && standLoad() > tillLoad()) return departmentServicePosition();
    return GAME_CONFIG.cashierSpot;
  };

  let gatedSince: number | null = null;
  let waitingFor = '';
  // What the player sees over the last minute: a busy till, empty stands, a crowded stand,
  // full cart rack. A sensible player invests where the line is.
  const seen: Array<{ till: boolean; short: boolean; stand: number; carts: boolean }> = [];
  const bottleneckUpgrades = (): ReadonlySet<Purchase['id']> => {
    const front = orderedQueue(state)[0];
    seen.push({
      till: front?.state === 'PAYING',
      short: state.customers.some(
        (customer) =>
          customer.state === 'WAITING_FOR_PRODUCT' && state.shelves[customer.targetProduct] === 0,
      ),
      stand: engine.getDepartmentViews()[0]?.waitingCustomers ?? 0,
      carts: state.customers.length >= cartCapacity(state),
    });
    if (seen.length > 60) seen.shift();
    const share = (pick: (entry: (typeof seen)[number]) => number | boolean) =>
      seen.reduce((sum, entry) => sum + Number(pick(entry)), 0) / seen.length;
    const wanted = new Set<Purchase['id']>();
    if (share((entry) => entry.till) >= 0.8)
      for (const id of ['cashier', 'secondCashier'] as const) wanted.add(id);
    if (share((entry) => entry.short) >= 0.4) {
      for (const id of ['helpers', 'helperCapacity', 'helperSpeed'] as const) wanted.add(id);
      // Empty stands with nothing ready on the farm need more production, not more carriers.
      for (const customer of state.customers) {
        const product = PRODUCTS.find((entry) => entry.id === customer.targetProduct)!;
        if (
          customer.state === 'WAITING_FOR_PRODUCT' &&
          state.shelves[product.id] === 0 &&
          product.plotUpgrade &&
          !state.farms[product.id].plots.some((plot) => plot.ready > 0)
        )
          wanted.add(product.plotUpgrade);
      }
    } else if (share((entry) => entry.stand) >= 2)
      for (const id of ['tomato:staff', 'tomato:speed'] as const) wanted.add(id);
    if (share((entry) => entry.carts) >= 0.9 && share((entry) => entry.till) < 0.6)
      for (const id of ['carts', 'customers'] as const) wanted.add(id);
    return wanted;
  };
  const shop = () => {
    if (!invest) return;
    const wanted = bottleneckUpgrades();
    for (const milestone of BUSINESS_MILESTONES) engine.career.claimMilestone(milestone.id);
    if (engaged) {
      // An engaged player keeps a contract running and starts the hardest rush it can open.
      if (state.career.contract) engine.career.claimContract();
      else engine.career.acceptContract('variety');
      for (const tier of ['festival', 'busy', 'gentle'] as const)
        if (engine.rush.start(tier)) break;
    }
    const open: Array<{ id: Purchase['id']; cost: number }> = UPGRADES.filter(
      (upgrade) =>
        !SKIP.has(upgrade.id) &&
        state.upgrades[upgrade.id] < upgrade.maxLevel &&
        upgradeAvailable(state, upgrade.id),
    ).map((upgrade) => ({ id: upgrade.id, cost: upgradeCost(state, upgrade.id) }));
    for (const view of engine.getDepartmentViews()[0]?.upgrades ?? [])
      if (view.cost !== null && (view.available || view.reason?.startsWith('Need')))
        open.push({ id: `tomato:${view.kind}`, cost: view.cost });
    // Like a player following the goal card: the next goal, new areas, products, staff and
    // Premium brand come first; cheap levels fill the time while saving for them.
    const goal = nextBusinessGoal(state).upgrade;
    // AP1: the first seller and the first cashier free the player's hands in a busy market;
    // hire them before anything else. Flight Edition runs keep their established order.
    const firstHire = (ap1 ? open : [])
      .filter(
        (entry) =>
          (entry.id === 'tomato:staff' && department.staff === 0) ||
          (entry.id === 'cashier' && state.upgrades.cashier === 0),
      )
      .sort((a, b) => a.cost - b.cost)[0];
    const main =
      firstHire ??
      open
        .filter(
          (entry) =>
            entry.id === goal ||
            entry.id === 'brand' ||
            (bottlenecks && wanted.has(entry.id)) ||
            (entry.id === 'tomato:staff' && department.staff === 0) ||
            (OPENERS.has(entry.id as UpgradeId) &&
              (state.upgrades[entry.id as UpgradeId] === 0 || entry.id === 'expansion')),
        )
        .sort((a, b) => a.cost - b.cost)[0];
    const side = open.filter((entry) => entry !== main).sort((a, b) => a.cost - b.cost)[0];
    const choice = main && side && side.cost <= main.cost * 0.25 ? side : (main ?? side);
    goalCost = main?.cost ?? choice?.cost ?? 0;
    if (!choice) {
      // Everything useful is gated: note what the next unlock waits for.
      if (gatedSince === null) {
        gatedSince = state.elapsed;
        waitingFor = nextGate(state);
      }
      return;
    }
    if (gatedSince !== null) {
      if (state.elapsed - gatedSince >= 30_000)
        gated.push({ from: gatedSince, to: state.elapsed, waitingFor });
      gatedSince = null;
    }
    if (state.money < choice.cost) return;
    if (choice.id.startsWith('tomato:')) {
      const kind = choice.id.slice(7) as DepartmentUpgrade;
      if (engine.purchaseDepartmentUpgrade('tomato', kind).ok) {
        purchases.push({
          at: state.elapsed,
          id: choice.id,
          level: department[kind],
          cost: choice.cost,
        });
        mark(`${choice.id}:${department[kind]}`);
      }
      return;
    }
    const id = choice.id as UpgradeId;
    const level = state.upgrades[id];
    if (engine.purchaseUpgrade(id)) {
      replanIn = 0;
      purchases.push({ at: state.elapsed, id, level: level + 1, cost: choice.cost });
      mark(`${id}:${level + 1}`);
    }
  };

  let target = decide();
  let sampleAt = 0;
  while (state.elapsed < durationMs) {
    if (state.elapsed % 250 === 0) target = decide();
    if (state.elapsed % 1000 === 0) {
      shop();
      onSecond?.(state, target);
    }
    engine.update(stepMs, steer(target));
    engine.drainEvents();
    onStep?.(engine);
    if (state.totalEarned > 0) mark('firstRevenue');
    for (const tier of [1e3, 1e6, 1e9, 1e12]) if (state.totalEarned >= tier) mark(`earned:${tier}`);
    mark(`level:${playerLevel(state.xp)}`);
    if (state.elapsed >= sampleAt) {
      sampleAt += 60_000;
      samples.push({
        at: state.elapsed,
        level: playerLevel(state.xp),
        money: state.money,
        earned: state.totalEarned,
        served: state.totalServed,
        brand: state.upgrades.brand,
        expansion: state.upgrades.expansion,
      });
    }
  }
  if (gatedSince !== null && state.elapsed - gatedSince >= 30_000)
    gated.push({ from: gatedSince, to: state.elapsed, waitingFor });
  return { engine, purchases, timeline, gated, samples };
}

/** The nearest gate among upgrades not yet maxed, for the gap report. */
function nextGate(state: GameState): string {
  const level = playerLevel(state.xp);
  const gates = UPGRADES.filter(
    (upgrade) => !SKIP.has(upgrade.id) && state.upgrades[upgrade.id] < upgrade.maxLevel,
  ).map((upgrade) => {
    const next = state.upgrades[upgrade.id] + 1;
    const needLevel = upgrade.playerLevels?.[next] ?? 1;
    const needOrders = upgrade.ordersRequired?.[next] ?? 0;
    return { id: upgrade.id, needLevel, needOrders };
  });
  const byLevel = gates
    .filter((gate) => gate.needLevel > level)
    .sort((a, b) => a.needLevel - b.needLevel)[0];
  const byOrders = gates
    .filter((gate) => gate.needOrders > state.totalServed)
    .sort((a, b) => a.needOrders - b.needOrders)[0];
  return [
    byLevel && `${upgradeById(byLevel.id).name} at level ${byLevel.needLevel}`,
    byOrders && `${upgradeById(byOrders.id).name} at ${byOrders.needOrders} orders`,
  ]
    .filter(Boolean)
    .join(' / ');
}
