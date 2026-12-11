import { AP4G_S7, s7Market } from '../data/ap4Economy';
import { GAME_CONFIG } from '../data/gameConfig';
import { AP1_ENGAGEMENT, DEPARTMENT_CONFIG, ap1Enabled } from '../data/departments';
import { ap2StaffedStand } from '../data/departmentEconomy';
import { emptyItems, productById } from '../data/products';
import { cartCapacity } from '../data/upgrades';
import {
  AP3C_CURVES,
  demandPerMinute,
  firstStandItems,
  preferenceWeight,
  secondStandChance,
  secondStandItems,
  shopperFraction,
  weightedChoice,
  type MissReason,
  type MissedVisit,
  type ParkingTransition,
  type ParkingView,
} from '../data/demandEconomy';
import { REGULARS } from '../data/career';
import { ap4ArrivalPath, ap4Bay } from '../data/ap4Layout';
import { LAYOUT9_POCKETS_PER_STAND } from '../data/layout9';
import {
  PARKING_BAYS,
  ap4gLayout,
  supermarketLayout,
  flightQueueSlot,
  openCheckoutLanes,
  queueApproach,
  queueSlot,
  shopperSpot,
} from '../data/layout';
import type { CustomerData, GameState, ProductId, Vec2 } from '../types';
import { InventorySystem, itemCount } from './InventorySystem';
import { canStand, clearWalk, walkRoute, vaultAccessAllows } from './Navigation';

const COLORS = [0x739ebd, 0xe58b71, 0xa78bb7, 0xe7bd67, 0x78a68f, 0xd599ae];
export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
/** How long a queued shopper waits behind a refused step before squeezing past. */
export const QUEUE_SQUEEZE_MS = 2000;
/** AP3C-C: how long the parking view keeps arrivals, departures and drive-pasts (game time). */
export const PARKING_LOG_MS = 10_000;
/**
 * AP3C-C: a bay freed this recently is taken again only when no other open bay is free, so a
 * departing car can clear it. Which bay a visitor takes changes nothing else in the engine.
 */
export const BAY_TURNOVER_MS = 8_000;
export const isInQueue = (customer: CustomerData): boolean =>
  ['MOVING_TO_CHECKOUT', 'QUEUEING', 'PAYING'].includes(customer.state);
export const orderedQueue = (state: GameState): CustomerData[] =>
  state.customers.filter(isInQueue).sort((a, b) => (a.queueOrder ?? a.id) - (b.queueOrder ?? b.id));
/** The lane (2–4) a shopper in a SECOND_* state belongs to; saves from before AP3C mean lane 2. */
export const laneOf = (customer: CustomerData): number => customer.lane ?? 2;
const inLane = (customer: CustomerData): boolean =>
  ['MOVING_TO_SECOND_CHECKOUT', 'SECOND_QUEUEING', 'SECOND_PAYING'].includes(customer.state);
/** Shoppers walking to, waiting at or paying at lane `id` (2–4), in queue order. */
export const laneShoppers = (state: GameState, id: number): CustomerData[] =>
  state.customers
    .filter((customer) => inLane(customer) && laneOf(customer) === id)
    .sort((a, b) => (a.queueOrder ?? a.id) - (b.queueOrder ?? b.id));
export const remainingCustomerNeed = (customer: CustomerData): number =>
  Math.max(
    0,
    Math.min(
      (customer.basketCapacity ?? 2) - itemCount(customer.basket),
      customer.targetQuantity - customer.basket[customer.targetProduct],
    ),
  );
/** Base arrival interval before marketing and rush hours; AP1 brings shoppers twice as often. */
export const baseSpawnInterval = (state: GameState): number =>
  ap1Enabled(state) ? AP1_ENGAGEMENT.spawnIntervalMs : GAME_CONFIG.customerSpawnInterval;
/**
 * Shoppers who may head for one stand at the same time. Layout 9 has five pockets per section
 * (layout9ShopperSpot): never more. AP4G-C2: an S7 market (AP4 on layout 9) sends five.
 */
export const shoppersPerStand = (state: GameState): number => {
  const limit = s7Market(state)
    ? AP4G_S7.perStand
    : ap1Enabled(state)
      ? AP1_ENGAGEMENT.shoppersPerStand
      : 3;
  return ap4gLayout(state) ? Math.min(LAYOUT9_POCKETS_PER_STAND, limit) : limit;
};
/**
 * Staffed stands hand out the goods; shoppers no longer self-serve there. AP2: every stand of a
 * department (departmentEconomy.ts). AP1: the tomato stand.
 */
export const staffedStand = (state: GameState, id: ProductId): boolean =>
  state.ap2
    ? ap2StaffedStand(state, id)
    : ap1Enabled(state) && id === DEPARTMENT_CONFIG.tomato.productId;
/** Layout-6 (Flight Edition) queue slot. The engine uses queueSlot(state, index) from layout.ts. */
export function queuePosition(index: number): Vec2 {
  return flightQueueSlot(index);
}

function move(state: GameState, customer: CustomerData, deltaMs: number): void {
  // Arrival and departure routes include a long exterior approach. Moving a
  // little faster there keeps store throughput unchanged while the shopper is
  // still visibly walking; all in-store movement stays at the normal speed.
  const exteriorMultiplier = ['ENTERING', 'LEAVING'].includes(customer.state)
    ? GAME_CONFIG.customerExteriorSpeedMultiplier
    : 1;
  let remaining = (GAME_CONFIG.customerSpeed * exteriorMultiplier * deltaMs) / 1000;
  while (customer.path.length && remaining > 0) {
    const target = customer.path[0];
    if (!vaultAccessAllows(customer, target, 'public', state)) break;
    const length = distance(customer, target);
    if (length <= remaining) {
      customer.x = target.x;
      customer.y = target.y;
      customer.path.shift();
      remaining -= length;
    } else {
      customer.x += ((target.x - customer.x) / length) * remaining;
      customer.y += ((target.y - customer.y) / length) * remaining;
      remaining = 0;
    }
  }
}

/** Length of a shopper's remaining route. */
const routeLength = (customer: CustomerData): number => {
  let from: Vec2 = customer;
  let length = 0;
  for (const point of customer.path) {
    length += distance(from, point);
    from = point;
  }
  return length;
};

function distanceToSegment(point: Vec2, start: Vec2, end: Vec2): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const fraction = lengthSquared
    ? Math.max(
        0,
        Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
      )
    : 0;
  return Math.hypot(point.x - start.x - dx * fraction, point.y - start.y - dy * fraction);
}

function distanceToApproach(point: Vec2, customer: CustomerData): number {
  let start: Vec2 = customer;
  let remaining = 70;
  let closest = Infinity;
  for (const waypoint of customer.path) {
    const length = distance(start, waypoint);
    const fraction = length ? Math.min(1, remaining / length) : 1;
    const end = {
      x: start.x + (waypoint.x - start.x) * fraction,
      y: start.y + (waypoint.y - start.y) * fraction,
    };
    closest = Math.min(closest, distanceToSegment(point, start, end));
    remaining -= length;
    if (remaining <= 0) break;
    start = waypoint;
  }
  return closest;
}

/** Shoppers follow explicit aisle routes, then occupy stable, ordered queue slots. */
export class CustomerSystem {
  private spawnElapsed: number;
  private nextId: number;
  private nextQueueOrder: number;
  private readonly queueIndices = new Map<number, number>();
  private readonly yielding = new Map<number, { earlierId: number; anchor: Vec2 }>();
  private readonly blockedElapsed = new Map<number, number>();
  /** Continuous time a queued shopper's step was refused by another shopper. */
  private readonly stuckElapsed = new Map<number, number>();
  /** AP2 (AP3C): arrivals and drive-pasts of the last minute, for the demand view. */
  private readonly recentArrivals: number[] = [];
  private readonly recentMisses: { at: number; reason: MissReason }[] = [];
  /** AP3C-C: the parking view's recent arrivals, departures and drive-pasts (session only). */
  private readonly transitions: ParkingTransition[] = [];
  private readonly misses: MissedVisit[] = [];
  /** AP3C-C: game time each bay was last freed (session only). */
  private readonly bayFreedAt = new Map<number, number>();
  /** Game time this system started measuring; a loaded save starts a fresh window. */
  private readonly windowStart: number;

  constructor(
    private readonly state: GameState,
    private readonly inventory: InventorySystem,
  ) {
    this.windowStart = state.elapsed;
    const interval = baseSpawnInterval(state);
    this.spawnElapsed = state.elapsed === 0 ? interval - 2000 : state.elapsed % interval;
    this.nextId = Math.max(
      state.totalServed + state.totalWalkouts + 1,
      ...state.customers.map((customer) => customer.id + 1),
    );
    this.nextQueueOrder = Math.max(
      1,
      ...state.customers.map((customer) => (customer.queueOrder ?? customer.id) + 1),
    );
    orderedQueue(state).forEach((customer, index) => this.queueIndices.set(customer.id, index));
  }

  private shoppersFor(id: ProductId): CustomerData[] {
    return this.state.customers
      .filter(
        (customer) =>
          customer.targetProduct === id &&
          ['ENTERING', 'MOVING_TO_SHELF', 'WAITING_FOR_PRODUCT'].includes(customer.state),
      )
      .sort((a, b) => a.id - b.id);
  }

  private shelfPosition(customer: CustomerData): Vec2 {
    const product = productById(customer.targetProduct)!;
    const index = Math.max(
      0,
      this.shoppersFor(product.id).findIndex((entry) => entry.id === customer.id),
    );
    return shopperSpot(this.state, product, index);
  }

  private routeToShelf(customer: CustomerData): void {
    const target = this.shelfPosition(customer);
    customer.state = 'MOVING_TO_SHELF';
    customer.path = walkRoute(this.state, customer, target);
  }

  /** Arrivals and drive-pasts within the demand window (game time), oldest dropped. */
  recentDemand(): {
    arrived: number;
    missed: number;
    missedBy: Record<MissReason, number>;
    measuredMs: number;
  } {
    const since = this.state.elapsed - AP3C_CURVES.windowMs;
    while (this.recentArrivals.length && this.recentArrivals[0] <= since)
      this.recentArrivals.shift();
    while (this.recentMisses.length && this.recentMisses[0].at <= since) this.recentMisses.shift();
    const missedBy = (reason: MissReason) =>
      this.recentMisses.filter((miss) => miss.reason === reason).length;
    return {
      arrived: this.recentArrivals.length,
      missed: this.recentMisses.length,
      missedBy: { parking: missedBy('parking'), stands: missedBy('stands') },
      measuredMs: Math.min(AP3C_CURVES.windowMs, this.state.elapsed - this.windowStart),
    };
  }

  /** AP3C-C: the lot, its visits and the last seconds' arrivals, departures and drive-pasts. */
  parkingView(): ParkingView {
    this.pruneParkingLog();
    return {
      openBays: Math.min(PARKING_BAYS, cartCapacity(this.state)),
      visits: this.state.customers
        .filter((customer) => customer.bay !== undefined)
        .map((customer) => ({
          visitId: customer.id,
          bay: customer.bay!,
          phase:
            customer.state === 'ENTERING'
              ? ('arriving' as const)
              : customer.state === 'LEAVING'
                ? ('leaving' as const)
                : ('shopping' as const),
        }))
        .sort((a, b) => a.bay - b.bay),
      transitions: this.transitions.map((entry) => ({ ...entry, point: { ...entry.point } })),
      missed: this.misses.map((entry) => ({ ...entry })),
    };
  }

  private pruneParkingLog(): void {
    const since = this.state.elapsed - PARKING_LOG_MS;
    for (const log of [this.transitions, this.misses] as { at: number }[][])
      while (log.length && (log[0].at <= since || log.length > 256)) log.shift();
  }

  /**
   * AP3C-C: the open bay a new visitor takes: the lowest free one not freed in the last
   * `BAY_TURNOVER_MS`, else the lowest free one.
   */
  private freeBay(): number {
    const used = new Set(this.state.customers.map((customer) => customer.bay));
    const open = Math.min(PARKING_BAYS, cartCapacity(this.state));
    let lowest: number | undefined;
    for (let bay = 0; bay < open; bay++) {
      if (used.has(bay)) continue;
      lowest ??= bay;
      const freed = this.bayFreedAt.get(bay);
      if (freed === undefined || this.state.elapsed - freed >= BAY_TURNOVER_MS) return bay;
    }
    if (lowest !== undefined) return lowest;
    let bay = 0;
    while (used.has(bay)) bay++;
    return bay;
  }

  /**
   * AP2 (AP3C §4.2–§4.4): a car arrives. With a free bay and a stand with room, its visitor
   * takes the bay and a cart and heads for a stand chosen by preference; otherwise the car
   * drives past, counted as missed demand. Nothing is booked for a car that drives past.
   */
  private arriveAp2(): void {
    const market = this.state.ap2!;
    const limit = shoppersPerStand(this.state);
    const choices = this.state.unlockedProducts.filter((id) => this.shoppersFor(id).length < limit);
    if (this.state.customers.length >= cartCapacity(this.state) || !choices.length) {
      const reason: MissReason =
        this.state.customers.length >= cartCapacity(this.state) ? 'parking' : 'stands';
      market.demand.missed = Math.min(Number.MAX_SAFE_INTEGER, market.demand.missed + 1);
      this.recentMisses.push({ at: this.state.elapsed, reason });
      this.misses.push({ missId: market.demand.missed, at: this.state.elapsed, reason });
      this.pruneParkingLog();
      return;
    }
    market.demand.arrived = Math.min(Number.MAX_SAFE_INTEGER, market.demand.arrived + 1);
    this.recentArrivals.push(this.state.elapsed);
    const id = this.nextId++;
    const regulars = REGULARS.filter((entry) => choices.includes(entry.product));
    const regular =
      this.state.totalServed >= 10 && id % 8 === 0 && regulars.length
        ? regulars[Math.floor(id / 8) % regulars.length]
        : undefined;
    const available = choices.filter((product) => this.state.shelves[product] > 0);
    const targets = available.length && id % 4 !== 0 ? available : choices;
    const targetProduct =
      regular?.product ??
      weightedChoice(targets, (product) => preferenceWeight(this.state, product), id)!;
    const bay = this.freeBay();
    // Layouts 8 and 9: the shopper gets out at its bay's curb in the front lot and walks in by
    // the cart corral; layout 7: at the promenade point by the west lot.
    const supermarket = supermarketLayout(this.state);
    const appear = supermarket ? { ...ap4Bay(bay).curb } : { ...GAME_CONFIG.customerSpawn };
    this.transitions.push({
      kind: 'arrive',
      visitId: id,
      bay,
      at: this.state.elapsed,
      point: { ...appear },
    });
    this.pruneParkingLog();
    this.state.customers.push({
      id,
      ...appear,
      state: 'ENTERING',
      targetProduct,
      targetQuantity: 1 + ((id - 1) % firstStandItems(this.state, targetProduct)),
      basketCapacity: AP3C_CURVES.basket.maxItems,
      ...(regular ? { regularId: regular.id } : {}),
      bay,
      basket: emptyItems(),
      color: regular?.color ?? COLORS[(id - 1) % COLORS.length],
      waitTime: 0,
      path: supermarket
        ? ap4ArrivalPath(bay, this.state)
        : [
            { ...GAME_CONFIG.cartStation },
            { ...GAME_CONFIG.entranceOutside },
            { ...GAME_CONFIG.entrance },
            { x: GAME_CONFIG.entrance.x, y: 820 },
          ],
    });
  }

  private spawn(): void {
    if (this.state.customers.length >= cartCapacity(this.state)) return;
    const limit = shoppersPerStand(this.state);
    const choices = this.state.unlockedProducts.filter((id) => this.shoppersFor(id).length < limit);
    if (!choices.length) return;
    const id = this.nextId++;
    const regulars = REGULARS.filter((entry) => choices.includes(entry.product));
    const regular =
      this.state.totalServed >= 10 && id % 8 === 0 && regulars.length
        ? regulars[Math.floor(id / 8) % regulars.length]
        : undefined;
    const available = choices.filter((product) => this.state.shelves[product] > 0);
    const targets = available.length && id % 4 !== 0 ? available : choices;
    const basketCapacity = Math.min(6, 2 + this.state.upgrades.expansion);
    const customer: CustomerData = {
      id,
      ...GAME_CONFIG.customerSpawn,
      state: 'ENTERING',
      targetProduct: regular?.product ?? targets[(id - 1) % targets.length],
      targetQuantity: 1 + ((id - 1) % basketCapacity),
      basketCapacity,
      ...(regular ? { regularId: regular.id } : {}),
      basket: emptyItems(),
      color: regular?.color ?? COLORS[(id - 1) % COLORS.length],
      waitTime: 0,
      path: [
        { ...GAME_CONFIG.cartStation },
        { ...GAME_CONFIG.entranceOutside },
        { ...GAME_CONFIG.entrance },
        { x: GAME_CONFIG.entrance.x, y: 820 },
      ],
    };
    this.state.customers.push(customer);
  }

  /**
   * AP2 (AP3C): a shopper who is done shopping joins the shortest line: a lane of its own
   * (lanes 2–4) with a free spot and fewer shoppers than the snake, otherwise the snake.
   */
  private joinLane(customer: CustomerData): boolean {
    const snake = orderedQueue(this.state).length;
    const best = openCheckoutLanes(this.state)
      .slice(1)
      .map((lane) => ({ lane, count: laneShoppers(this.state, lane.id).length }))
      .filter((entry) => entry.count <= entry.lane.next.length && entry.count < snake)
      .sort((a, b) => a.count - b.count || a.lane.id - b.lane.id)[0];
    if (!best) return false;
    const target = best.count === 0 ? best.lane.pay : best.lane.next[best.count - 1];
    customer.state = 'MOVING_TO_SECOND_CHECKOUT';
    customer.lane = best.lane.id;
    customer.checkoutWaitElapsed = 0;
    customer.queueOrder = this.nextQueueOrder++;
    const route = walkRoute(this.state, customer, target);
    customer.path = route.length ? route : [{ ...target }];
    customer.waitTime = 0;
    return true;
  }

  private joinCheckout(customer: CustomerData): void {
    if (this.state.ap2 && this.joinLane(customer)) return;
    // A shopping route can cross the payment lane. Wait for a gap before
    // joining it; queue collision checks only run on subsequent frames.
    if (orderedQueue(this.state).some((other) => distance(customer, other) < 26)) return;
    customer.state = 'MOVING_TO_CHECKOUT';
    customer.checkoutWaitElapsed = 0;
    customer.queueOrder = this.nextQueueOrder++;
    const queue = orderedQueue(this.state);
    const index = queue.findIndex((entry) => entry.id === customer.id);
    this.queueIndices.set(customer.id, index);
    // A route to the first waypoint, then straight lanes beside the snake that pass only
    // free slots (layout.ts queueApproach; tests keep every lane clear of furniture).
    const [first, ...lanes] = queueApproach(this.state, customer, index);
    customer.path = [...walkRoute(this.state, customer, first), ...lanes];
    customer.waitTime = 0;
  }

  private shop(customer: CustomerData, deltaMs: number): void {
    const shoppers = this.shoppersFor(customer.targetProduct);
    const target = this.shelfPosition(customer);
    if (distance(customer, target) > 1) {
      customer.path = [target];
      move(this.state, customer, deltaMs);
      return;
    }
    if (staffedStand(this.state, customer.targetProduct)) {
      // DepartmentSystem serves the stand in this same order and fills the basket once.
      if (remainingCustomerNeed(customer) === 0) {
        this.finishShopping(customer);
        return;
      }
      if (shoppers[0]?.id === customer.id && this.state.shelves[customer.targetProduct] <= 0)
        this.outOfStock(customer, remainingCustomerNeed(customer));
      return;
    }
    // Only the shopper at the front can take stock; the others advance behind it.
    if (shoppers[0]?.id !== customer.id) return;
    const requested = remainingCustomerNeed(customer);
    if (!requested) {
      this.joinCheckout(customer);
      return;
    }
    const taken = this.inventory.takeFromShelf(customer.targetProduct, requested);
    if (!taken) {
      this.outOfStock(customer, requested);
      return;
    }
    customer.basket[customer.targetProduct] += taken;
    if (remainingCustomerNeed(customer) > 0) return;
    this.finishShopping(customer);
  }

  /** After a while without stock, try another stand or pay for what is already in the basket. */
  private outOfStock(customer: CustomerData, requested: number): void {
    const alternative = this.state.unlockedProducts.find(
      (id) =>
        id !== customer.targetProduct &&
        this.state.shelves[id] > 0 &&
        this.shoppersFor(id).length < shoppersPerStand(this.state),
    );
    if (customer.waitTime > 6000 && alternative) {
      customer.targetProduct = alternative;
      customer.targetQuantity = requested;
      customer.waitTime = 0;
      this.routeToShelf(customer);
    } else if (customer.waitTime > 6000 && itemCount(customer.basket) > 0)
      this.joinCheckout(customer);
  }

  /**
   * AP2 (AP3C §4.4): after the first stand, a shopper visits one more stand with a chance that
   * grows with the store's development, chosen by preference; then it pays.
   */
  private finishShoppingAp2(customer: CustomerData): void {
    const items = itemCount(customer.basket);
    const room = (customer.basketCapacity ?? AP3C_CURVES.basket.maxItems) - items;
    const candidates = this.state.unlockedProducts.filter(
      (id) =>
        id !== customer.targetProduct &&
        !customer.basket[id] &&
        this.state.shelves[id] > 0 &&
        this.shoppersFor(id).length < shoppersPerStand(this.state),
    );
    // One second stand at most: its quantity closes the basket.
    const once = Object.values(customer.basket).filter((count) => count > 0).length < 2;
    if (
      once &&
      room > 0 &&
      candidates.length &&
      shopperFraction(customer.id, 0.5) < secondStandChance(this.state)
    ) {
      const second = weightedChoice(
        candidates,
        (product) => preferenceWeight(this.state, product),
        customer.id,
        0.25,
      )!;
      customer.targetProduct = second;
      // Up to the stand's second-visit size (AP3C §4.4), at least half of it, spread evenly
      // over shoppers.
      const most = secondStandItems(this.state, second);
      const least = Math.ceil(most / 2);
      customer.targetQuantity = Math.min(
        room,
        least + Math.floor(shopperFraction(customer.id, 0.75) * (most - least + 1)),
      );
      customer.basketCapacity = items + customer.targetQuantity;
      customer.waitTime = 0;
      this.routeToShelf(customer);
    } else this.joinCheckout(customer);
  }

  /** A full basket for this stand: visit one more stand now and then, otherwise pay. */
  private finishShopping(customer: CustomerData): void {
    if (this.state.ap2) {
      this.finishShoppingAp2(customer);
      return;
    }
    const second = this.state.unlockedProducts.find(
      (id) =>
        id !== customer.targetProduct &&
        !customer.basket[id] &&
        this.state.shelves[id] > 0 &&
        this.shoppersFor(id).length < shoppersPerStand(this.state),
    );
    if (
      customer.id % 3 === 0 &&
      itemCount(customer.basket) < (customer.basketCapacity ?? 2) &&
      second
    ) {
      customer.targetProduct = second;
      customer.targetQuantity = Math.min(
        2,
        (customer.basketCapacity ?? 2) - itemCount(customer.basket),
      );
      customer.waitTime = 0;
      this.routeToShelf(customer);
    } else this.joinCheckout(customer);
  }

  private yieldToEarlier(
    customer: CustomerData,
    index: number,
    queue: CustomerData[],
    deltaMs: number,
  ): boolean {
    const reservation = this.yielding.get(customer.id);
    const reservedEarlier =
      reservation && queue.slice(0, index).find((other) => other.id === reservation.earlierId);
    let reservationActive = Boolean(
      reservation &&
      reservedEarlier?.path[0] &&
      distance(reservation.anchor, reservedEarlier) < 70 &&
      distanceToApproach(reservation.anchor, reservedEarlier) < 30,
    );
    if (!reservationActive) this.yielding.delete(customer.id);
    const approaching = queue.slice(0, index).find((other) => {
      return (
        other.path.length &&
        distance(customer, other) < 60 &&
        distanceToApproach(customer, other) < 28
      );
    });
    const earlier =
      reservationActive &&
      reservedEarlier &&
      (!approaching || queue.indexOf(reservedEarlier) < queue.indexOf(approaching))
        ? reservedEarlier
        : approaching;
    // A reservation for a later shopper cannot take priority over the queue head.
    reservationActive = reservationActive && earlier?.id === reservedEarlier?.id;
    if (!reservationActive) this.yielding.delete(customer.id);
    if (!earlier) return false;
    const step = (GAME_CONFIG.customerSpeed * deltaMs) / 1000;
    const direction = index < 5 ? 1 : -1;
    // Reserve the passing space until the older shopper clears the original
    // crossing point; returning to the slot immediately would cause oscillation.
    if (reservationActive && distanceToApproach(customer, earlier) >= 28) return true;
    const candidates = [
      { x: direction, y: 0 },
      { x: customer.x - earlier.x, y: customer.y - earlier.y },
      { x: direction, y: 1 },
      { x: direction, y: -1 },
      { x: -direction, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    let best: Vec2 | undefined;
    // A counter can prevent a direct sideways step. Allow progress along its
    // edge, too, until there is room to clear the older shopper's route.
    let clearance = distanceToApproach(customer, earlier) + distance(customer, earlier) * 0.05;
    for (const vector of candidates) {
      const length = Math.hypot(vector.x, vector.y) || 1;
      const point = {
        x: customer.x + (vector.x / length) * step,
        y: customer.y + (vector.y / length) * step,
      };
      const candidateClearance =
        distanceToApproach(point, earlier) + distance(point, earlier) * 0.05;
      if (
        candidateClearance <= clearance ||
        !canStand(this.state, point) ||
        !clearWalk(this.state, customer, point) ||
        queue.some((other) => other.id !== customer.id && distance(point, other) < 26)
      )
        continue;
      best = point;
      clearance = candidateClearance;
    }
    if (!best) return false;
    if (!reservationActive)
      this.yielding.set(customer.id, {
        earlierId: earlier.id,
        anchor: { x: customer.x, y: customer.y },
      });
    customer.x = best.x;
    customer.y = best.y;
    // Keep the assigned slot as the destination, so the shopper returns after the earlier one passes.
    if (!customer.path.length) customer.path = [queueSlot(this.state, index)];
    customer.state = 'MOVING_TO_CHECKOUT';
    return true;
  }

  /** Find a physical route around a stationary crowd when local yielding has no exit. */
  private routeAroundCrowd(customer: CustomerData, target: Vec2, queue: CustomerData[]): boolean {
    const obstacles = queue.filter((other) => other.id !== customer.id);
    const clear = (start: Vec2, end: Vec2): boolean =>
      obstacles.every((other) => distanceToSegment(other, start, end) >= 26) &&
      clearWalk(this.state, start, end);
    if (!clear(target, target)) return false;
    const nodes: Vec2[] = [{ x: customer.x, y: customer.y }, target];
    const right = GAME_CONFIG.areaBounds[this.state.upgrades.expansion];
    // Eight points on a 30-unit circle leave every connecting chord outside the
    // 26-unit collision radius. Intersecting circles discard their inner points.
    for (const obstacle of obstacles) {
      for (let direction = 0; direction < 8; direction += 1) {
        const angle = (direction * Math.PI) / 4;
        const point = {
          x: obstacle.x + Math.cos(angle) * 30,
          y: obstacle.y + Math.sin(angle) * 30,
        };
        if (
          point.x < GAME_CONFIG.bounds.left ||
          point.x > right ||
          point.y < GAME_CONFIG.bounds.top ||
          point.y > GAME_CONFIG.bounds.bottom ||
          !clear(point, point)
        )
          continue;
        nodes.push(point);
      }
    }
    const costs = nodes.map(() => Infinity);
    const previous = nodes.map(() => -1);
    const visited = new Set<number>();
    costs[0] = 0;
    while (visited.size < nodes.length) {
      let next = -1;
      for (let index = 0; index < nodes.length; index += 1)
        if (
          !visited.has(index) &&
          Number.isFinite(costs[index]) &&
          (next < 0 || costs[index] < costs[next])
        )
          next = index;
      if (next < 0) return false;
      if (next === 1) {
        const route: Vec2[] = [];
        for (let index = 1; index !== 0; index = previous[index])
          route.unshift({ ...nodes[index] });
        customer.path = route;
        return true;
      }
      visited.add(next);
      for (let index = 0; index < nodes.length; index += 1) {
        if (visited.has(index)) continue;
        const cost = costs[next] + distance(nodes[next], nodes[index]);
        if (cost >= costs[index] || !clear(nodes[next], nodes[index])) continue;
        costs[index] = cost;
        previous[index] = next;
      }
    }
    return false;
  }

  /**
   * AP2 (AP3C): a shopper still far from the snake's head never holds up the next one who
   * already stands at it. The two swap places in line; the far one walks to the second slot.
   * Without this, a shopper who joined a long snake and is still on its way would become the
   * head after a fast run of sales and keep every lane waiting.
   */
  private letFrontPass(queue: CustomerData[]): void {
    const [first, second] = queue;
    if (!first || !second) return;
    // Remaining walk to the head: the first one's route ends there, the second's one slot back.
    const ahead =
      routeLength(first) +
      distance(first.path[first.path.length - 1] ?? first, GAME_CONFIG.queueStart);
    const behind = routeLength(second) + GAME_CONFIG.queueSpacing;
    if (ahead <= behind + AP3C_CURVES.checkout.passMargin) return;
    const order = first.queueOrder ?? first.id;
    first.queueOrder = second.queueOrder ?? second.id;
    second.queueOrder = order;
    const route = walkRoute(this.state, first, queueSlot(this.state, 1));
    first.path = route.length ? route : [queueSlot(this.state, 1)];
    first.state = 'MOVING_TO_CHECKOUT';
    this.queueIndices.set(first.id, 1);
  }

  /** AP2 (AP3C): cars arrive on the demand clock; a full lot sends them past, never queues them. */
  private arrivals(deltaMs: number): void {
    const interval = 60_000 / demandPerMinute(this.state) / (this.state.rush.remainingMs ? 2 : 1);
    this.spawnElapsed += deltaMs;
    // A long step may bring more than one car; each one is counted.
    for (let guard = 0; this.spawnElapsed >= interval && guard < 8; guard++) {
      this.spawnElapsed -= interval;
      this.arriveAp2();
    }
    if (this.spawnElapsed >= interval) this.spawnElapsed %= interval;
  }

  update(deltaMs: number): void {
    if (this.state.ap2) this.arrivals(deltaMs);
    else this.spawnArrivals(deltaMs);
    this.moveCustomers(deltaMs);
  }

  private spawnArrivals(deltaMs: number): void {
    const interval =
      baseSpawnInterval(this.state) /
      (1 + this.state.upgrades.customers * 0.2) /
      (this.state.rush.remainingMs ? 2 : 1);
    this.spawnElapsed += deltaMs;
    if (this.spawnElapsed >= interval) {
      if (this.state.customers.length < cartCapacity(this.state)) {
        this.spawnElapsed %= interval;
        this.spawn();
      } else this.spawnElapsed = interval;
    }
  }

  private moveCustomers(deltaMs: number): void {
    if (this.state.ap2) this.letFrontPass(orderedQueue(this.state));
    const queue = orderedQueue(this.state);
    for (const customer of [
      ...queue,
      ...this.state.customers.filter((entry) => !isInQueue(entry)),
    ]) {
      customer.waitTime += deltaMs;
      if (customer.state === 'MOVING_TO_SECOND_CHECKOUT') {
        move(this.state, customer, deltaMs);
        if (!customer.path.length) customer.state = 'SECOND_QUEUEING';
        continue;
      }
      if (customer.state === 'SECOND_QUEUEING' || customer.state === 'SECOND_PAYING') continue;
      if (isInQueue(customer)) {
        const index = queue.findIndex((entry) => entry.id === customer.id);
        const target = queueSlot(this.state, index);
        const previous = this.queueIndices.get(customer.id);
        if (previous !== index) {
          // Append each vacated slot instead of rewriting the previous endpoint.
          // In particular, the left-to-right bend must survive several rapid sales.
          if (previous !== undefined && previous > index) {
            for (let slot = previous - 1; slot >= index; slot -= 1)
              customer.path.push(queueSlot(this.state, slot));
          } else customer.path = [target];
          this.queueIndices.set(customer.id, index);
          customer.state = 'MOVING_TO_CHECKOUT';
        }
        if (!customer.path.length && distance(customer, target) > 1) customer.path = [target];
        if (this.yieldToEarlier(customer, index, queue, deltaMs)) continue;
        // A yielding shopper may now be on the far side of a counter corner.
        // Rejoin the queue around the furniture, not diagonally through it.
        if (customer.path[0] && !clearWalk(this.state, customer, customer.path[0])) {
          const detour = walkRoute(this.state, customer, customer.path[0]);
          if (!detour.length) continue;
          customer.path = [...detour, ...customer.path.slice(1)];
        }
        const before = {
          x: customer.x,
          y: customer.y,
          path: customer.path.map((point) => ({ ...point })),
        };
        move(this.state, customer, deltaMs);
        const obstruction = queue.find(
          (other) =>
            other.id !== customer.id &&
            distance(customer, other) < 26 &&
            distance(customer, other) < distance(before, other),
        );
        // Three shoppers can lock each other at the queue head: each step is refused and no
        // yield point is free. After a moment the blocked shopper squeezes past instead.
        const stuck = obstruction ? (this.stuckElapsed.get(customer.id) ?? 0) + deltaMs : 0;
        this.stuckElapsed.set(customer.id, stuck);
        if (obstruction && stuck < QUEUE_SQUEEZE_MS) {
          customer.x = before.x;
          customer.y = before.y;
          customer.path = before.path;
          if (index === 0) {
            const blocked = (this.blockedElapsed.get(customer.id) ?? 0) + deltaMs;
            this.blockedElapsed.set(customer.id, blocked);
            if (blocked >= 250) {
              this.routeAroundCrowd(customer, target, queue);
              this.blockedElapsed.set(customer.id, 0);
            }
          }
          if (
            (obstruction.queueOrder ?? obstruction.id) < (customer.queueOrder ?? customer.id) &&
            customer.state === 'MOVING_TO_CHECKOUT'
          ) {
            // Yield a little at merging aisles, so crossing paths cannot deadlock.
            const separation = distance(customer, obstruction) || 1;
            const step = (GAME_CONFIG.customerSpeed * deltaMs) / 1000;
            const yieldPoint = {
              x: customer.x + ((customer.x - obstruction.x) / separation) * step,
              y: customer.y + ((customer.y - obstruction.y) / separation) * step,
            };
            if (
              canStand(this.state, yieldPoint) &&
              clearWalk(this.state, customer, yieldPoint) &&
              queue.every((other) => other.id === customer.id || distance(yieldPoint, other) >= 26)
            ) {
              customer.x = yieldPoint.x;
              customer.y = yieldPoint.y;
            }
          }
        } else this.blockedElapsed.delete(customer.id);
        if (!customer.path.length && customer.state !== 'PAYING') customer.state = 'QUEUEING';
        if (index === 0 && customer.state === 'QUEUEING')
          this.state.tutorialStep = Math.max(this.state.tutorialStep, 4);
        continue;
      }
      if (customer.state === 'WAITING_FOR_PRODUCT') {
        this.shop(customer, deltaMs);
        continue;
      }
      if (customer.state === 'MOVING_TO_SHELF' && !customer.path.length)
        this.routeToShelf(customer);
      move(this.state, customer, deltaMs);
      if (customer.path.length) continue;
      if (customer.state === 'ENTERING') this.routeToShelf(customer);
      else if (customer.state === 'MOVING_TO_SHELF') {
        customer.state = 'WAITING_FOR_PRODUCT';
        customer.waitTime = 0;
      } else if (customer.state === 'LEAVING') {
        this.state.customers.splice(this.state.customers.indexOf(customer), 1);
        if (customer.bay !== undefined && this.state.ap2) {
          this.bayFreedAt.set(customer.bay, this.state.elapsed);
          this.transitions.push({
            kind: 'depart',
            visitId: customer.id,
            bay: customer.bay,
            at: this.state.elapsed,
            point: { x: customer.x, y: customer.y },
          });
          this.pruneParkingLog();
        }
        this.queueIndices.delete(customer.id);
        this.yielding.delete(customer.id);
        this.blockedElapsed.delete(customer.id);
        this.stuckElapsed.delete(customer.id);
      }
    }
  }
}
