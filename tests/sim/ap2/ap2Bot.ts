/**
 * Headless bot for the AP2 department economy on the production engine (AP4 markets too: there
 * it picks at the pallets instead of harvesting and loading processors, see `supplySpot`). It follows
 * tests/sim/marketBot.ts (harvest → stock → serve → collect → invest, same steering and supply
 * rules) with three differences:
 *
 * - it serves and helps at every department stand, not only the tomato stand;
 * - it never buys Premium brand (AP2 does not offer it); it claims the goals of the market's
 *   own list, or only the shared chapter goals when `claimGoals` is false (decision D11 check);
 * - besides openers, goals and bottlenecks it buys the quality level with the best return:
 *   price gain × items the department sold in the last minute, per dollar.
 *
 * It reads only the engine's public department contract (views and the purchase command). It
 * is not optimal. It shows where an average player waits and how far a market gets.
 */
import { businessMilestones, nextBusinessGoal } from '../../../src/game/data/career';
import { CASH_POINTS, cashPointOpen } from '../../../src/game/data/cashPoints';
import {
  DEPARTMENTS,
  ap2Price,
  stageOf,
  type BulkMode,
} from '../../../src/game/data/departmentEconomy';
import type { DemandStage } from '../../../src/game/data/demandEconomy';
import type { DepartmentId, DepartmentUpgrade } from '../../../src/game/data/departments';
import { GAME_CONFIG } from '../../../src/game/data/gameConfig';
import {
  farmSpot,
  machineSpot,
  pickPosition,
  standSpot,
  trashPosition,
} from '../../../src/game/data/layout';
import { AP2_MILESTONES } from '../../../src/game/data/laterGoals';
import { MACHINES } from '../../../src/game/data/machines';
import { officeAt } from '../../../src/game/data/office';
import { palletReserved } from '../../../src/game/systems/SupplySystem';
import { PRODUCTS, plotCount } from '../../../src/game/data/products';
import {
  UPGRADES,
  cartCapacity,
  playerLevel,
  upgradeAvailable,
  upgradeCost,
  upgradeLimit,
} from '../../../src/game/data/upgrades';
import { orderedQueue } from '../../../src/game/systems/CustomerSystem';
import type { GameEngine } from '../../../src/game/systems/GameEngine';
import { itemCount } from '../../../src/game/systems/InventorySystem';
import { walkRoute } from '../../../src/game/systems/Navigation';
import type { GameEvent, PlayerInput, ProductId, UpgradeId, Vec2 } from '../../../src/game/types';

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Never bought: no income (sprint) or retired in AP2 (Premium brand). */
const SKIP: ReadonlySet<UpgradeId> = new Set(['sprint', 'brand']);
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
const DEPARTMENT_GOALS = new Set(AP2_MILESTONES.map((milestone) => milestone.id));
/** AP3C store capacity: bought at its stage's limit, as an opener or for the goal card. */
const CAPACITY: ReadonlySet<string> = new Set([
  'carts',
  'customers',
  'cashier',
  'secondCashier',
  'checkoutLane',
]);

/** `checkoutLane`: AP3C lanes 3 and 4 (GameEngine.purchaseCheckoutLane). */
export type Ap2PurchaseId = UpgradeId | `${DepartmentId}:${DepartmentUpgrade}` | 'checkoutLane';

export interface Ap2Purchase {
  at: number;
  id: Ap2PurchaseId;
  levels: number;
  level: number;
  cost: number;
  /** Department stages crossed by this purchase. */
  stage?: { from: number; to: number };
}

export interface Ap2BotOptions {
  engine: GameEngine;
  durationMs: number;
  stepMs?: number;
  /**
   * active: supply, serve and help all the time. automation: hands off once staffed.
   * help: once staffed, only helps at the till or the busiest stand (frozen-market comparison).
   * till: once staffed, stays at checkout 1 for the personal tip (frozen-market comparison).
   */
  mode?: 'active' | 'automation' | 'help' | 'till';
  /**
   * false: never buy anything, for frozen-market comparisons. The player then collects no cash
   * either: revenue is booked at the checkout, so collecting would only cost time.
   */
  invest?: boolean;
  /** Bulk button the bot uses for quality: x1, x10 or MAX. */
  qualityBulk?: BulkMode;
  /** false: claim only the shared chapter goals, never the AP2 department goals. */
  claimGoals?: boolean;
  /** Called after every engine step with the step's events. */
  onStep?: (engine: GameEngine, events: readonly GameEvent[]) => void;
}

export interface Ap2BotReport {
  purchases: Ap2Purchase[];
  timeline: Record<string, number>;
  /** Goal rewards claimed: money and the time of each claim. */
  rewards: Array<{ at: number; id: string; money: number }>;
}

export function playAp2Market({
  engine,
  durationMs,
  stepMs = 50,
  mode = 'active',
  invest = true,
  qualityBulk = 1,
  claimGoals = true,
  onStep,
}: Ap2BotOptions): Ap2BotReport {
  const state = engine.state;
  const ap2 = state.ap2!;
  const purchases: Ap2Purchase[] = [];
  const rewards: Ap2BotReport['rewards'] = [];
  const timeline: Record<string, number> = {};
  const mark = (key: string) => (timeline[key] ??= state.elapsed);
  const end = state.elapsed + durationMs;
  let route: Vec2[] = [];
  let routeTarget: Vec2 | null = null;
  let replanIn = 0;

  const steer = (target: Vec2): PlayerInput => {
    const player = state.player;
    if (distance(player, target) < 2) return { x: 0, y: 0 };
    if (!routeTarget || distance(routeTarget, target) > 1 || replanIn <= 0 || !route.length) {
      route = walkRoute(state, player, target, 'manager');
      routeTarget = { ...target };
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

  let goalCost = 0;
  let harvesting = false;
  let vaultTrip = false;
  const collectable = (id: (typeof CASH_POINTS)[number]['id']) =>
    cashPointOpen(state, id) &&
    (state.cashStacks[id].collectionArmed ||
      distance(state.player, CASH_POINTS.find((point) => point.id === id)!.position) >
        GAME_CONFIG.cashCollectRadius + 25);
  const stands = () =>
    engine.getDepartmentViews().flatMap((view) =>
      view.stands.map((stand) => ({
        product: stand.productId,
        department: view.id,
        waiting: stand.waitingCustomers,
        staff: stand.sellers,
      })),
    );
  const servicePosition = (product: ProductId) => engine.departments.servicePosition(product);
  const staffed = () =>
    state.cashier && state.upgrades.helpers > 0 && stands().every((stand) => stand.staff > 0);
  const load = (product: ProductId) =>
    state.customers.filter(
      (customer) => customer.targetProduct === product && customer.state === 'WAITING_FOR_PRODUCT',
    ).length;
  const tillLoad = () =>
    orderedQueue(state).filter((customer) => ['QUEUEING', 'PAYING'].includes(customer.state))
      .length;
  // AP4: goods come from the pallets only.
  const onPallet = (id: ProductId) =>
    state.supply ? state.supply.stock[id] - palletReserved(state, id) : 0;
  const fetchable = (id: ProductId) =>
    state.supply
      ? onPallet(id) > 0
      : state.farms[id].plots.some((plot) => plot.ready > 0) ||
        MACHINES.some((machine) => machine.output === id && state.machines[machine.id].output > 0);
  let helping: ProductId | 'till' = 'till';
  // The accountant carries register cash to the vault; fetch it once it adds up to a real step
  // towards the next purchase. The vault pays once per visit, like the piles.
  const vaultStop = (): Vec2 | null => {
    if (!invest) return null;
    if (state.office.vault >= Math.max(200, goalCost * 0.5)) vaultTrip = true;
    if (vaultTrip && (state.office.vault === 0 || !state.office.collectionArmed)) vaultTrip = false;
    return vaultTrip ? officeAt(state).vaultCollect : null;
  };

  // Help where the line is longest; stay unless the other line is clearly longer.
  const helpSpot = (): Vec2 => {
    const till = state.cashier ? tillLoad() : -1;
    const busiest = stands()
      .filter((stand) => stand.staff > 0)
      .map((stand) => ({ product: stand.product, load: load(stand.product) }))
      .sort((a, b) => b.load - a.load)[0];
    const current = helping === 'till' ? till : load(helping);
    const best = busiest && busiest.load > Math.max(till, current + 1) ? busiest.product : null;
    if (best) helping = best;
    else if (till > current + 1 || helping === 'till') helping = 'till';
    if (helping !== 'till' && !stands().some((stand) => stand.product === helping))
      helping = 'till';
    return helping === 'till' ? GAME_CONFIG.cashierSpot : servicePosition(helping);
  };

  const decide = (): Vec2 => {
    const handsOn = mode === 'active' || !staffed();
    const front = orderedQueue(state)[0];
    if (handsOn && !state.cashier && front && ['QUEUEING', 'PAYING'].includes(front.state))
      return GAME_CONFIG.cashierSpot;
    // A stand without sellers is served by hand (the tomato stand at the start).
    const unstaffed = stands().find(
      (stand) => stand.staff === 0 && load(stand.product) > 0 && state.shelves[stand.product] > 0,
    );
    if (handsOn && unstaffed) return servicePosition(unstaffed.product);
    if (mode === 'help' && staffed()) return helpSpot();
    if (mode === 'till' && staffed()) return GAME_CONFIG.cashierSpot;
    if (mode === 'active' && (state.cashier || stands().some((stand) => stand.staff > 0))) {
      const shortage = state.customers.some(
        (customer) =>
          customer.state === 'WAITING_FOR_PRODUCT' &&
          state.shelves[customer.targetProduct] === 0 &&
          fetchable(customer.targetProduct),
      );
      const low = stands().some(
        (stand) =>
          state.shelves[stand.product] < state.shelfCapacities[stand.product] * 0.35 &&
          fetchable(stand.product),
      );
      const stockable = PRODUCTS.some(
        (p) => state.inventory[p.id] > 0 && state.shelves[p.id] < state.shelfCapacities[p.id],
      );
      const bigPile = CASH_POINTS.find(
        (point) =>
          collectable(point.id) &&
          state.cashStacks[point.id].amount >= Math.max(30, goalCost * 0.25),
      );
      if (invest && bigPile) return bigPile.position;
      // An active player empties the vault too; otherwise most income would sit there idle.
      const vault = vaultStop();
      if (vault) return vault;
      if (!shortage && !low && !stockable) {
        harvesting = false;
        return helpSpot();
      }
    }
    const pile = Math.max(10, goalCost * 0.1);
    for (const point of CASH_POINTS)
      if (invest && collectable(point.id) && state.cashStacks[point.id].amount >= pile)
        return point.position;
    const vault = vaultStop();
    if (vault) return vault;
    if (!handsOn) {
      for (const point of CASH_POINTS)
        if (invest && collectable(point.id) && state.cashStacks[point.id].amount > 0)
          return point.position;
      return GAME_CONFIG.playerStart;
    }
    const needs = (id: ProductId) =>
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
    // AP4: the fullest-needed pallet with goods to take, dearest first.
    const pallet = state.supply
      ? state.unlockedProducts
          .filter((id) => onPallet(id) > 0 && needs(id) > 0)
          .sort(
            (a, b) =>
              PRODUCTS.find((p) => p.id === b)!.sellingPrice -
              PRODUCTS.find((p) => p.id === a)!.sellingPrice,
          )[0]
      : undefined;
    if (!carried && !roomLeft) return trashPosition(state);
    if (!carried) harvesting = true;
    if ((!crop && !output && !pallet) || !roomLeft) harvesting = false;
    // The layout's own pallet place (layout 8 or 9).
    if (harvesting && pallet) return pickPosition(state, pallet);
    if (harvesting && output) return machineSpot(state, output);
    if (harvesting && crop) {
      const plot = state.farms[crop.id].plots.findIndex((entry) => entry.ready > 0);
      return farmSpot(state, crop.id, plot);
    }
    if (carried) return standSpot(state, carried);
    for (const point of CASH_POINTS)
      if (invest && collectable(point.id) && state.cashStacks[point.id].amount > 0)
        return point.position;
    const busiest = stands()
      .filter((stand) => stand.staff > 0)
      .sort((a, b) => load(b.product) - load(a.product))[0];
    if (busiest && load(busiest.product) > tillLoad()) return servicePosition(busiest.product);
    return GAME_CONFIG.cashierSpot;
  };

  // Items each department sold over the last minute, from the career's sold counters.
  const soldHistory: Array<Record<ProductId, number>> = [];
  const soldPerMinute = (product: ProductId): number => {
    const first = soldHistory[0];
    const last = soldHistory[soldHistory.length - 1];
    if (!first || !last) return 0;
    const minutes = Math.max(1, soldHistory.length - 1) / 60;
    return (last[product] - first[product]) / minutes;
  };
  const seen: Array<{
    till: number | boolean;
    scan: number | boolean;
    perLane: number;
    short: boolean;
    stand: Record<string, number>;
    work: Record<string, number>;
    /** Share of the department's sellers serving now. */
    busy: Record<string, number>;
    carts: boolean;
    /** A shopper is in some lane's line (standing or stepping up). */
    line: boolean;
  }> = [];
  const limits: Array<DemandStage | null> = [];
  // A player who adds checkout capacity or a seller looks at the effect before paying for the
  // next: the window above still holds the minute before the purchase.
  const SETTLE_MS = 60_000;
  const CHECKOUT: ReadonlySet<string> = new Set(['cashier', 'secondCashier', 'checkoutLane']);
  const settleKey = (id: string): string | null =>
    CHECKOUT.has(id) ? 'checkout' : id.endsWith(':staff') ? id : null;
  const boughtAt = new Map<string, number>();
  const settling = (id: string): boolean => {
    const key = settleKey(id);
    return key !== null && state.elapsed - (boughtAt.get(key) ?? -Infinity) < SETTLE_MS;
  };
  const bottlenecks = (): Set<Ap2PurchaseId> => {
    const front = orderedQueue(state)[0];
    seen.push({
      // AP3C: share of open lanes at work: scanning, or with a line stepping up to them (the
      // belt rule leaves little time in PAYING).
      till: (() => {
        const lanes = engine.getCheckoutLaneViews();
        return lanes.length
          ? lanes.filter((lane) => lane.servingCustomerId !== null || lane.inLine > 0).length /
              lanes.length
          : front?.state === 'PAYING';
      })(),
      // Share of open lanes scanning now: what a faster cashier shortens.
      scan: (() => {
        const lanes = engine.getCheckoutLaneViews();
        return lanes.length
          ? lanes.filter((lane) => lane.servingCustomerId !== null).length / lanes.length
          : front?.state === 'PAYING';
      })(),
      // Shoppers in line per open lane: what another lane shares out.
      perLane: (() => {
        const lanes = engine.getCheckoutLaneViews();
        return lanes.length ? lanes.reduce((sum, lane) => sum + lane.inLine, 0) / lanes.length : 0;
      })(),
      short: state.customers.some(
        (customer) =>
          customer.state === 'WAITING_FOR_PRODUCT' && state.shelves[customer.targetProduct] === 0,
      ),
      // Sellers serve each stand of a department: the longest line decides.
      stand: stands().reduce<Record<string, number>>((lines, stand) => {
        lines[stand.department] = Math.max(lines[stand.department] ?? 0, stand.waiting);
        return lines;
      }, {}),
      // Shoppers being served now, weighted by the department's time per item: where faster
      // service shortens the most visits.
      work: engine.getDepartmentViews().reduce<Record<string, number>>((work, view) => {
        work[view.id] =
          view.stands.reduce(
            (sum, stand) => sum + stand.activeServices + stand.waitingCustomers,
            0,
          ) * (view.itemServiceMs ?? 0);
        return work;
      }, {}),
      busy: engine.getDepartmentViews().reduce<Record<string, number>>((busy, view) => {
        const sellers = view.stands.reduce((sum, stand) => sum + stand.sellers, 0);
        busy[view.id] = sellers
          ? view.stands.reduce((sum, stand) => sum + stand.activeSellers, 0) / sellers
          : 0;
        return busy;
      }, {}),
      carts: state.customers.length >= cartCapacity(state),
      line: engine.getCheckoutLaneViews().some((lane) => lane.inLine > 0),
    });
    if (seen.length > 60) seen.shift();
    const share = (pick: (entry: (typeof seen)[number]) => number | boolean) =>
      seen.reduce((sum, entry) => sum + Number(pick(entry)), 0) / seen.length;
    const wanted = new Set<Ap2PurchaseId>();
    // Faster scanning only while the lanes scan most of the time and a line waits: a lane that
    // waits for its next shopper to walk up gains nothing from a faster cashier.
    if (share((entry) => entry.scan) >= 0.7 && share((entry) => entry.line) >= 0.5)
      wanted.add('cashier');
    // Another lane only while the lanes are at work nearly all the time and the line holds at
    // least one and a half shoppers per lane: then a neighbour takes real work off them.
    if (share((entry) => entry.till) >= 0.85 && share((entry) => entry.perLane) >= 1.5)
      for (const id of ['secondCashier', 'checkoutLane'] as const) wanted.add(id);
    if (share((entry) => entry.short) >= 0.4) {
      for (const id of ['helpers', 'helperCapacity', 'helperSpeed'] as const) wanted.add(id);
      for (const customer of state.customers) {
        const product = PRODUCTS.find((entry) => entry.id === customer.targetProduct)!;
        if (
          customer.state === 'WAITING_FOR_PRODUCT' &&
          state.shelves[product.id] === 0 &&
          product.plotUpgrade &&
          !state.farms[product.id].plots.some((plot) => plot.ready > 0)
        )
          wanted.add(product.plotUpgrade);
        // AP4: an empty pallet behind an empty stand asks for delivery rate.
        if (
          state.supply &&
          customer.state === 'WAITING_FOR_PRODUCT' &&
          state.shelves[product.id] === 0 &&
          state.supply.stock[product.id] === 0
        )
          wanted.add('machineSpeed');
      }
    }
    // A seller (and speed) where the line is long, or where a line waits while the sellers
    // there are busy nearly all the time: the next seller has work, whatever limits the store.
    for (const definition of DEPARTMENTS) {
      const line = share((entry) => entry.stand[definition.id] ?? 0);
      const busy = share((entry) => entry.busy[definition.id] ?? 0);
      if (line >= 2 || (line >= 1 && busy >= 0.8))
        for (const kind of ['staff', 'speed'] as const) wanted.add(`${definition.id}:${kind}`);
    }
    // AP3C: the engine's bottleneck view names the limiting stage of the last minute.
    const limit = engine.getDemandView()?.limitingStage;
    limits.push(limit ?? null);
    if (limits.length > 60) limits.shift();
    const limited = (stage: DemandStage) =>
      limits.filter((entry) => entry === stage).length / limits.length;
    // A stage that limits a third of the last minute is worth a purchase: early markets switch
    // between stages within seconds.
    if (limited('checkout') >= 0.3)
      for (const id of ['cashier', 'secondCashier', 'checkoutLane'] as const) wanted.add(id);
    // Full bays: more bays (AP3C: marketing only adds cars that drive past then).
    if (limited('parking') >= 0.3 || share((entry) => entry.carts) >= 0.9) wanted.add('carts');
    if (limited('demand') >= 0.3) wanted.add('customers');
    // A full lot of 50 bays cannot grow: only shorter visits add orders (§4.1). Service time
    // is part of every visit, so faster service where shoppers spend the most seller time; a
    // seller only where a line really waits. Lanes and scanning only for a real checkout
    // bottleneck (above), never because the lot is full.
    const lotFull = state.upgrades.carts >= upgradeLimit(state, 'carts');
    if (lotFull && limited('parking') >= 0.3) {
      const slowest = DEPARTMENTS.map((definition) => ({
        id: definition.id,
        work: share((entry) => entry.work[definition.id] ?? 0),
        line: share((entry) => entry.stand[definition.id] ?? 0),
      })).sort((a, b) => b.work - a.work)[0];
      if (slowest && slowest.work > 0) {
        wanted.add(`${slowest.id}:speed`);
        if (slowest.line >= 1) wanted.add(`${slowest.id}:staff`);
      }
    }
    // Stands limit: sellers and speed where the line is longest.
    if (limited('stands') >= 0.3) {
      const longest = DEPARTMENTS.map((definition) => ({
        id: definition.id,
        line: share((entry) => entry.stand[definition.id] ?? 0),
      })).sort((a, b) => b.line - a.line)[0];
      if (longest && longest.line >= 1)
        for (const kind of ['staff', 'speed'] as const) wanted.add(`${longest.id}:${kind}`);
    }
    for (const id of wanted) if (settling(id)) wanted.delete(id);
    return wanted;
  };

  interface Offer {
    id: Ap2PurchaseId;
    cost: number;
    /** Return per dollar for quality levels; undefined for everything else. */
    value?: number;
  }
  const offers = (): Offer[] => {
    const open: Offer[] = UPGRADES.filter(
      (upgrade) =>
        !SKIP.has(upgrade.id) &&
        state.upgrades[upgrade.id] < upgradeLimit(state, upgrade.id) &&
        upgradeAvailable(state, upgrade.id),
    ).map((upgrade) => ({ id: upgrade.id, cost: upgradeCost(state, upgrade.id) }));
    const lane = engine.getCheckoutLaneOffer();
    if (lane?.available) open.push({ id: 'checkoutLane', cost: lane.cost });
    for (const view of engine.getDepartmentViews())
      for (const upgrade of view.upgrades) {
        const plan = upgrade.bulk['1'];
        if (!plan.levels) continue;
        const offer: Offer = { id: `${view.id}:${upgrade.kind}`, cost: plan.cost };
        if (upgrade.kind === 'quality') {
          const gain = view.stands.reduce(
            (sum, { productId }) =>
              sum +
              soldPerMinute(productId) *
                (ap2Price(productId, view.qualityLevel + 1) -
                  ap2Price(productId, view.qualityLevel)),
            0,
          );
          offer.value = Math.max(gain, 0.01) / plan.cost;
        }
        open.push(offer);
      }
    return open;
  };

  const buy = (offer: Offer): boolean => {
    if (offer.id === 'checkoutLane') {
      const result = engine.purchaseCheckoutLane();
      if (!result.ok) return false;
      replanIn = 0;
      purchases.push({
        at: state.elapsed,
        id: offer.id,
        levels: 1,
        level: result.lane,
        cost: result.cost,
      });
      mark(`checkoutLane:${result.lane}`);
      return true;
    }
    if (offer.id.includes(':')) {
      const [id, kind] = offer.id.split(':') as [DepartmentId, DepartmentUpgrade];
      const bulk: BulkMode = kind === 'quality' ? qualityBulk : 1;
      const oldStage = stageOf(ap2.departments[id].quality);
      const result = engine.purchaseDepartmentUpgrade(id, kind, bulk);
      if (!result.ok) return false;
      const newStage = stageOf(ap2.departments[id].quality);
      const level = ap2.departments[id][kind];
      purchases.push({
        at: state.elapsed,
        id: offer.id,
        levels: result.levels ?? 1,
        level,
        cost: result.cost ?? offer.cost,
        ...(newStage !== oldStage ? { stage: { from: oldStage, to: newStage } } : {}),
      });
      mark(`${offer.id}:${level}`);
      if (newStage !== oldStage) mark(`${id}:stage${newStage}`);
      return true;
    }
    const id = offer.id as UpgradeId;
    if (!engine.purchaseUpgrade(id)) return false;
    replanIn = 0;
    purchases.push({
      at: state.elapsed,
      id,
      levels: 1,
      level: state.upgrades[id],
      cost: offer.cost,
    });
    mark(`${id}:${state.upgrades[id]}`);
    return true;
  };

  const invest_ = () => {
    if (!invest) return;
    const wanted = bottlenecks();
    for (const milestone of businessMilestones(state)) {
      if (!claimGoals && DEPARTMENT_GOALS.has(milestone.id)) continue;
      if (engine.career.claimMilestone(milestone.id))
        rewards.push({ at: state.elapsed, id: milestone.id, money: milestone.rewardMoney });
    }
    // Several purchases per second: quality levels are cheap and many.
    for (let round = 0; round < 12; round++) {
      const open = offers();
      const goal = nextBusinessGoal(state).upgrade;
      const firstHire = open
        .filter(
          (entry) =>
            (entry.id === 'cashier' && state.upgrades.cashier === 0) ||
            (entry.id.endsWith(':staff') &&
              ap2.departments[entry.id.split(':')[0] as DepartmentId].staff === 0),
        )
        .sort((a, b) => a.cost - b.cost)[0];
      const quality = open
        .filter((entry) => entry.value !== undefined)
        .sort((a, b) => b.value! - a.value!)[0];
      // Openers, the goal card and the current bottleneck come first; quality levels fill the
      // time while saving for them, like the cheap side purchases of marketBot.
      const main =
        firstHire ??
        open
          .filter(
            (entry) =>
              (entry.id === goal && goal !== 'brand') ||
              (wanted.has(entry.id) && !settling(entry.id)) ||
              (OPENERS.has(entry.id as UpgradeId) &&
                (state.upgrades[entry.id as UpgradeId] === 0 || entry.id === 'expansion')),
          )
          .sort((a, b) => a.cost - b.cost)[0];
      // Sellers and speed only where a line forms, store capacity only at its stage's limit
      // (AP3C bottleneck view): a player does not pay for idle staff, bays or lanes.
      const side = open
        .filter(
          (entry) =>
            entry !== main &&
            entry.value === undefined &&
            ((!entry.id.endsWith(':staff') &&
              !entry.id.endsWith(':speed') &&
              !CAPACITY.has(entry.id)) ||
              (wanted.has(entry.id) && !settling(entry.id))),
        )
        .sort((a, b) => a.cost - b.cost)[0];
      const filler = [quality, side]
        .filter((entry): entry is Offer => entry !== undefined)
        .filter((entry) => !main || entry.cost <= main.cost * 0.25)
        .sort((a, b) => a.cost - b.cost)[0];
      const choice = filler ?? main ?? quality ?? side;
      goalCost = main?.cost ?? choice?.cost ?? 0;
      if (!choice || state.money < choice.cost || !buy(choice)) return;
      const key = settleKey(choice.id);
      if (key !== null) boughtAt.set(key, state.elapsed);
    }
  };

  let target = decide();
  while (state.elapsed < end) {
    if (state.elapsed % 250 === 0) target = decide();
    if (state.elapsed % 1000 === 0) {
      soldHistory.push({ ...state.career.sold });
      if (soldHistory.length > 61) soldHistory.shift();
      invest_();
    }
    engine.update(stepMs, steer(target));
    const events = engine.drainEvents();
    onStep?.(engine, events);
    mark(`level:${playerLevel(state.xp)}`);
  }
  return { purchases, timeline, rewards };
}
