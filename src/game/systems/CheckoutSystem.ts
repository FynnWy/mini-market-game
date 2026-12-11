import { GAME_CONFIG } from '../data/gameConfig';
import { AP1_ENGAGEMENT, ap1Enabled } from '../data/departments';
import { formatMoney } from '../data/currency';
import {
  AP3C_CURVES,
  assistScanMs,
  checkoutCurves,
  extraLaneCost,
  laneScanMs,
  personalScanMs,
  scanItemIndex,
  scanOrder,
} from '../data/demandEconomy';
import {
  CHECKOUT_LANES,
  checkoutLane as checkoutLaneSpots,
  openCheckoutLanes,
  queueSlot,
  type CheckoutLaneId,
  type CheckoutLaneSpots,
} from '../data/layout';
import { PRODUCTS, emptyItems } from '../data/products';
import type { CustomerData, CustomerState, GameEvent, GameState, ProductId } from '../types';
import { distance, laneShoppers, orderedQueue } from './CustomerSystem';
import { EconomySystem } from './EconomySystem';
import {
  cashierSpeedMultiplier,
  checkoutDuration,
  personalServiceTip,
  playerLevel,
  salePrice,
} from '../data/upgrades';
import { awardSaleXp } from './ProgressionSystem';
import { itemCount } from './InventorySystem';
import { leaveRoute, walkRoute } from './Navigation';

const LANE_STATES: readonly CustomerState[] = [
  'MOVING_TO_SECOND_CHECKOUT',
  'SECOND_QUEUEING',
  'SECOND_PAYING',
];
/** A shopper standing in a line (snake or lane), not walking. */
const standing = (customer: CustomerData): boolean =>
  (customer.state === 'QUEUEING' || customer.state === 'SECOND_QUEUEING') && !customer.path.length;
/**
 * How close to its place in line a walking shopper counts as in line. A snake that moves on
 * all the time (fast lanes, a long line) never lets its shoppers stand still: they walk at the
 * line's pace, within a slot or two of their place.
 */
const LINE_REACH = 2.5 * GAME_CONFIG.queueSpacing;
const SNAKE_STATES: readonly CustomerState[] = ['MOVING_TO_CHECKOUT', 'QUEUEING', 'PAYING'];

/** AP2: the next checkout lane for sale (AP3C). */
export interface CheckoutLaneOffer {
  lane: CheckoutLaneId;
  cost: number;
  playerLevel: number;
  available: boolean;
  reason?: string;
  /** AP3C-C: where the lane is offered (layout `CheckoutLaneSpots.offer`). */
  position: { x: number; y: number };
}

/**
 * AP3C-C: the item a lane is scanning (`scanOrder`, `scanItemIndex`). The engine scans an
 * order as one timed task; this names the item that part of the order belongs to.
 */
export interface CheckoutScanItem {
  product: ProductId;
  /** 0-based position in the order, of `count` items. */
  index: number;
  count: number;
  /** Game time (`state.elapsed`, ms) this item's scan began. */
  startedAt: number;
}

/** What one checkout lane is doing now (AP3C view, read-only). */
export interface CheckoutLaneView {
  id: CheckoutLaneId;
  counter: { x: number; y: number };
  cashier: { x: number; y: number };
  pay: { x: number; y: number };
  next: readonly { x: number; y: number }[];
  /** A cashier works here (lane 1: once hired; lanes 2–4 always). */
  staffed: boolean;
  /** The player stands at this lane's register (serving alone or helping). */
  playerServing: boolean;
  /** The shopper being scanned now, if any. */
  servingCustomerId: number | null;
  /** Share of the current order scanned, 0–1. */
  progress: number;
  /** AP3C-C: the item being scanned now; null while idle and while the order is paid. */
  item: CheckoutScanItem | null;
  /** Shoppers who wait for this lane: the snake for lane 1, the lane's own spots otherwise. */
  waiting: number;
  /** Of those, shoppers standing in line now (not walking up, not being scanned). */
  queued: number;
  /**
   * Of `waiting`, shoppers who have joined the line: standing, stepping up after standing (a
   * snake that moves on sets its shoppers walking again), or walking within a slot or two of
   * their place in a line that keeps moving. Only the walk from the shelves to the line is
   * left out. Use it to see whether the lanes hold shoppers up.
   */
  inLine: number;
}

export class CheckoutSystem {
  constructor(
    private readonly state: GameState,
    private readonly economy: EconomySystem,
    private readonly emit: (event: GameEvent) => void = () => {},
  ) {}

  /** Lanes 3 and 4: their progress lives here (lanes 1 and 2 keep theirs in the state). */
  private readonly laneProgress = new Map<number, number>();
  /** The shopper whose order a lane is scanning; progress never passes to another shopper. */
  private readonly laneCustomer = new Map<number, number>();
  /** AP3C-C: when each lane began scanning its current item (transient). */
  private readonly laneItem = new Map<
    number,
    { customerId: number; index: number; startedAt: number }
  >();

  update(deltaMs: number): void {
    if (this.state.ap2) {
      this.updateAp2(deltaMs);
      return;
    }
    this.serve(orderedQueue(this.state)[0], deltaMs, false);
    if (!this.state.upgrades.secondCashier) return;
    const second = this.state.customers.find((customer) =>
      ['MOVING_TO_SECOND_CHECKOUT', 'SECOND_QUEUEING', 'SECOND_PAYING'].includes(customer.state),
    );
    this.serve(second, deltaMs, true);
    if (second) return;
    const queue = orderedQueue(this.state);
    const primaryCanWork =
      this.state.cashier ||
      distance(this.state.player, GAME_CONFIG.cashierSpot) <= GAME_CONFIG.interactionRadius;
    const candidate = queue[primaryCanWork ? 1 : 0];
    if (!candidate || candidate.state !== 'QUEUEING' || candidate.path.length) return;
    candidate.state = 'MOVING_TO_SECOND_CHECKOUT';
    candidate.path = walkRoute(this.state, candidate, GAME_CONFIG.secondQueueStart);
  }

  /**
   * AP1: personal help at a staffed till adds the player's own service rate to the cashier's
   * progress. Progress stays with the till, so arriving or leaving never resets the cashier.
   */
  assistFactor(second: boolean): number {
    const staffed = second || this.state.cashier;
    const spot = second ? GAME_CONFIG.secondCashierSpot : GAME_CONFIG.cashierSpot;
    if (
      !ap1Enabled(this.state) ||
      !staffed ||
      distance(this.state.player, spot) > GAME_CONFIG.interactionRadius
    )
      return 1;
    return 1 + checkoutDuration(this.state) / AP1_ENGAGEMENT.checkoutAssistMs;
  }

  private serve(customer: CustomerData | undefined, deltaMs: number, second: boolean): void {
    const point = second ? GAME_CONFIG.secondQueueStart : GAME_CONFIG.queueStart;
    const counter = second ? GAME_CONFIG.secondCheckout : GAME_CONFIG.checkout;
    const id = second ? 'second' : 'store';
    const progress = second ? 'secondCheckoutProgress' : 'checkoutProgress';
    const queueState = second ? 'SECOND_QUEUEING' : 'QUEUEING';
    const payingState = second ? 'SECOND_PAYING' : 'PAYING';
    const ready =
      customer &&
      [queueState, payingState].includes(customer.state) &&
      distance(customer, point) < 3;
    if (
      !ready ||
      (!second &&
        !this.state.cashier &&
        distance(this.state.player, GAME_CONFIG.cashierSpot) > GAME_CONFIG.interactionRadius)
    ) {
      this.state[progress] = 0;
      if (customer?.state === payingState) customer.state = queueState;
      return;
    }
    const basketValue = PRODUCTS.reduce(
      (sum, product) => sum + customer.basket[product.id] * salePrice(this.state, product),
      0,
    );
    // Active play pays best: serving checkout 1 in person adds a tip to the basket value.
    const servedInPerson =
      !second &&
      distance(this.state.player, GAME_CONFIG.cashierSpot) <= GAME_CONFIG.interactionRadius;
    const tip = servedInPerson ? personalServiceTip(basketValue) : 0;
    const amount = basketValue + tip;
    if (!this.economy.canDeposit(id, amount)) {
      this.state[progress] = 0;
      customer.state = queueState;
      return;
    }
    customer.state = payingState;
    this.state[progress] += deltaMs * this.assistFactor(second);
    if (this.state[progress] < checkoutDuration(this.state)) return;
    const stackBefore = this.state.cashStacks[id].amount;
    if (!this.economy.deposit(id, amount, tip)) return;
    this.state.totalServed += 1;
    if (
      (second || this.state.cashier) &&
      distance(
        this.state.player,
        second ? GAME_CONFIG.secondCashierSpot : GAME_CONFIG.cashierSpot,
      ) > GAME_CONFIG.interactionRadius
    ) {
      this.state.career.cashierAwaySales++;
      if (this.state.career.cashierAwaySales >= 2) this.state.career.cashierStockLesson = false;
      if (this.state.career.cashierAwaySales === 2)
        this.emit({
          type: 'notice',
          text: 'Your cashier served two customers while you were away. Collect the cash at checkout.',
          ...this.state.player,
        });
    }
    awardSaleXp(
      this.state,
      itemCount(customer.basket),
      this.emit,
      customer.basket,
      customer.regularId,
    );
    this.state.tutorialStep = Math.max(this.state.tutorialStep, 5);
    this.state[progress] = 0;
    customer.state = 'LEAVING';
    customer.waitTime = 0;
    customer.basket = emptyItems();
    // The snake pays at lane 1 (layout 8: out through the west exit behind it).
    customer.path = leaveRoute(this.state, customer, 1);
    this.emit({
      type: 'checkout',
      sale: { amount, cashPoint: id, stackBefore },
      text: `+${formatMoney(amount)}`,
      ...counter,
    });
  }

  // --- AP3C (AP2 markets) ------------------------------------------------------------------

  /**
   * AP2 checkout (docs/AP3C_GROWING_DEMAND.md §4.5): lane 1 serves the head of the shared snake;
   * lanes 2–4 each have a paying spot and next-customer spots of their own, filled from the
   * snake while they serve. A cashier scans per item and starts the next basket while its
   * shopper steps up (belt rule); the order completes once the shopper stands at the till.
   */
  private updateAp2(deltaMs: number): void {
    const lanes = openCheckoutLanes(this.state);
    this.serveLane(CHECKOUT_LANES[0], orderedQueue(this.state)[0], deltaMs);
    for (const lane of lanes.slice(1)) {
      const shoppers = laneShoppers(this.state, lane.id);
      this.lineUp(lane, shoppers);
      this.serveLane(lane, shoppers[0], deltaMs);
    }
    this.dispatch(lanes.slice(1));
  }

  /** Lane 1 can work: a cashier is hired or the player stands at its register. */
  private laneOneWorks(): boolean {
    return (
      this.state.cashier ||
      distance(this.state.player, GAME_CONFIG.cashierSpot) <= GAME_CONFIG.interactionRadius
    );
  }

  private progressOf(id: number): number {
    if (id === 1) return this.state.checkoutProgress;
    if (id === 2) return this.state.secondCheckoutProgress;
    return this.laneProgress.get(id) ?? 0;
  }

  private setProgress(id: number, value: number): void {
    if (id === 1) this.state.checkoutProgress = value;
    else if (id === 2) this.state.secondCheckoutProgress = value;
    else this.laneProgress.set(id, value);
  }

  /** Lane spot of the shopper at `rank` (0: paying spot). */
  private static spot(lane: CheckoutLaneSpots, rank: number) {
    return rank === 0 ? lane.pay : lane.next[Math.min(rank - 1, lane.next.length - 1)];
  }

  /** Lane shoppers move up one spot when the shopper ahead has paid. */
  private lineUp(lane: CheckoutLaneSpots, shoppers: readonly CustomerData[]): void {
    shoppers.forEach((customer, rank) => {
      const target = CheckoutSystem.spot(lane, rank);
      const destination = customer.path[customer.path.length - 1] ?? customer;
      if (distance(destination, target) <= 1) return;
      const route = walkRoute(this.state, customer, target);
      customer.path = route.length ? route : [{ ...target }];
      customer.state = 'MOVING_TO_SECOND_CHECKOUT';
    });
  }

  /** Lanes 2–4 take the next shopper from the snake while a spot of theirs is free. */
  private dispatch(lanes: readonly CheckoutLaneSpots[]): void {
    if (!lanes.length) return;
    // Lane 1 keeps the snake's head while it can work; otherwise the head goes to a lane.
    const skip = this.laneOneWorks() ? 1 : 0;
    for (let guard = 0; guard < lanes.length * 3; guard++) {
      const open = lanes
        .map((lane) => ({ lane, count: laneShoppers(this.state, lane.id).length }))
        .filter((entry) => entry.count < 1 + entry.lane.next.length)
        .sort((a, b) => a.count - b.count || a.lane.id - b.lane.id)[0];
      if (!open) return;
      // The next shopper at the front of the snake, standing or still stepping up.
      const candidate = orderedQueue(this.state)[skip];
      if (
        !candidate ||
        !['QUEUEING', 'MOVING_TO_CHECKOUT'].includes(candidate.state) ||
        distance(candidate, GAME_CONFIG.queueStart) > AP3C_CURVES.checkout.dispatchRadius
      )
        return;
      const target = CheckoutSystem.spot(open.lane, open.count);
      candidate.lane = open.lane.id;
      candidate.state = 'MOVING_TO_SECOND_CHECKOUT';
      const route = walkRoute(this.state, candidate, target);
      candidate.path = route.length ? route : [{ ...target }];
    }
  }

  /** How long the lane takes for this order now, in ms (§4.5, §4.6). */
  private orderMs(staffed: boolean, playerHere: boolean, items: number): number {
    const multiplier = cashierSpeedMultiplier(this.state.upgrades.cashier);
    // AP4G-C2: an S7 market pays faster from expansion 1 (checkoutCurves).
    const curves = checkoutCurves(this.state);
    if (!staffed) return personalScanMs(items, multiplier, curves);
    const cashier = laneScanMs(items, multiplier, curves);
    if (!playerHere) return cashier;
    // The player's register works beside the cashier's on the same order.
    return 1 / (1 / cashier + 1 / assistScanMs(items, multiplier, curves));
  }

  private serveLane(
    lane: CheckoutLaneSpots,
    customer: CustomerData | undefined,
    deltaMs: number,
  ): void {
    const first = lane.id === 1;
    const queueState: CustomerState = first ? 'QUEUEING' : 'SECOND_QUEUEING';
    const payingState: CustomerState = first ? 'PAYING' : 'SECOND_PAYING';
    const staffed = first ? this.state.cashier : true;
    const playerHere = distance(this.state.player, lane.cashier) <= GAME_CONFIG.interactionRadius;
    const onBelt =
      customer &&
      (staffed || playerHere) &&
      (first ? SNAKE_STATES : LANE_STATES).includes(customer.state) &&
      distance(customer, lane.pay) <= AP3C_CURVES.checkout.beltRadius;
    if (!onBelt) {
      this.setProgress(lane.id, 0);
      this.laneCustomer.delete(lane.id);
      this.laneItem.delete(lane.id);
      if (customer?.state === payingState) customer.state = queueState;
      return;
    }
    // Progress belongs to one shopper. A restored save adopts its paying shopper's progress.
    const owner = this.laneCustomer.get(lane.id);
    if (owner !== undefined && owner !== customer.id) this.setProgress(lane.id, 0);
    this.laneCustomer.set(lane.id, customer.id);
    const basketValue = PRODUCTS.reduce(
      (sum, product) => sum + customer.basket[product.id] * salePrice(this.state, product),
      0,
    );
    // Active play pays best: serving checkout 1 in person adds a tip to the basket value.
    const tip = first && playerHere ? personalServiceTip(basketValue) : 0;
    const amount = basketValue + tip;
    if (!this.economy.canDeposit(lane.cash, amount)) {
      this.setProgress(lane.id, 0);
      this.laneItem.delete(lane.id);
      if (customer.state === payingState) customer.state = queueState;
      return;
    }
    const ready =
      (customer.state === queueState || customer.state === payingState) &&
      distance(customer, lane.pay) < 3;
    if (ready) customer.state = payingState;
    const reference = checkoutDuration(this.state);
    const ms = this.orderMs(staffed, playerHere, itemCount(customer.basket));
    const progress = Math.min(reference, this.progressOf(lane.id) + (deltaMs * reference) / ms);
    // Whole-step durations should finish on their last step despite float rounding.
    this.setProgress(lane.id, progress > reference - 1e-6 ? reference : progress);
    this.trackItem(lane.id, customer, this.progressOf(lane.id) / reference, !staffed);
    if (!ready || this.progressOf(lane.id) < reference) return;
    const stackBefore = this.state.cashStacks[lane.cash].amount;
    if (!this.economy.deposit(lane.cash, amount, tip)) return;
    this.state.totalServed += 1;
    if (staffed && !playerHere) {
      this.state.career.cashierAwaySales++;
      if (this.state.career.cashierAwaySales >= 2) this.state.career.cashierStockLesson = false;
      if (this.state.career.cashierAwaySales === 2)
        this.emit({
          type: 'notice',
          text: 'Your cashier served two customers while you were away. Collect the cash at checkout.',
          ...this.state.player,
        });
    }
    awardSaleXp(
      this.state,
      itemCount(customer.basket),
      this.emit,
      customer.basket,
      customer.regularId,
    );
    this.state.tutorialStep = Math.max(this.state.tutorialStep, 5);
    this.setProgress(lane.id, 0);
    this.laneCustomer.delete(lane.id);
    this.laneItem.delete(lane.id);
    customer.state = 'LEAVING';
    delete customer.lane;
    customer.waitTime = 0;
    customer.basket = emptyItems();
    customer.path = leaveRoute(this.state, customer, lane.id);
    this.emit({
      type: 'checkout',
      sale: { amount, cashPoint: lane.cash, stackBefore },
      text: `+${formatMoney(amount)}`,
      ...lane.counter,
    });
  }

  /**
   * AP2: the next checkout lane for sale (3, then 4), or null when none is left. Lanes 3 and 4
   * need the second checkout, the last expansion and a player level; the price is fixed.
   */
  laneOffer(): CheckoutLaneOffer | null {
    const market = this.state.ap2;
    const { checkout } = AP3C_CURVES;
    if (!market || market.checkoutLanes >= checkout.maxExtraLanes) return null;
    const index = market.checkoutLanes;
    const cost = extraLaneCost(index);
    const level = checkout.extraLaneLevel[index];
    const shortfall = cost - this.state.money;
    const reason = !this.state.upgrades.secondCashier
      ? 'Open the second checkout first'
      : this.state.upgrades.expansion < checkout.extraLanesAfterExpansion
        ? 'Open every store zone first'
        : playerLevel(this.state.xp) < level
          ? `Reach player level ${level}`
          : shortfall > 0
            ? `Need ${formatMoney(shortfall)} more`
            : undefined;
    const lane = checkoutLaneSpots((3 + index) as CheckoutLaneId);
    return {
      lane: lane.id,
      cost,
      playerLevel: level,
      available: reason === undefined,
      ...(reason ? { reason } : {}),
      position: { ...(lane.offer ?? lane.counter) },
    };
  }

  /** AP2: buys the offered lane; the ledger debits it in one step. */
  buyLane(): { ok: true; lane: CheckoutLaneId; cost: number } | { ok: false; reason: string } {
    const offer = this.laneOffer();
    if (!offer) return { ok: false, reason: 'Every checkout lane is open' };
    if (!offer.available || !this.economy.spend(offer.cost))
      return { ok: false, reason: offer.reason ?? 'Not available' };
    this.state.ap2!.checkoutLanes += 1;
    const lane = checkoutLaneSpots(offer.lane);
    this.emit({ type: 'upgrade', text: `Checkout lane ${offer.lane} open`, ...lane.counter });
    return { ok: true, lane: offer.lane, cost: offer.cost };
  }

  /** AP2: every open lane, lane 1 first (read-only; the renderer draws lanes 3 and 4 from it). */
  laneViews(): CheckoutLaneView[] {
    const reference = checkoutDuration(this.state);
    return openCheckoutLanes(this.state).map((lane) => {
      const first = lane.id === 1;
      const shoppers = first ? orderedQueue(this.state) : laneShoppers(this.state, lane.id);
      const progress = this.progressOf(lane.id);
      const serving = progress > 0 ? (this.laneCustomer.get(lane.id) ?? null) : null;
      return {
        id: lane.id,
        counter: { ...lane.counter },
        cashier: { ...lane.cashier },
        pay: { ...lane.pay },
        next: lane.next.map((spot) => ({ ...spot })),
        staffed: first ? this.state.cashier : true,
        playerServing: distance(this.state.player, lane.cashier) <= GAME_CONFIG.interactionRadius,
        servingCustomerId: serving,
        progress: reference > 0 ? Math.min(1, progress / reference) : 0,
        item:
          reference > 0
            ? this.scanItem(lane.id, serving, progress / reference, first && !this.state.cashier)
            : null,
        waiting: shoppers.filter((customer) => customer.id !== serving).length,
        queued: shoppers.filter((customer) => customer.id !== serving && standing(customer)).length,
        inLine: this.lineOf(lane, shoppers, serving).length,
      };
    });
  }

  /** AP3C-C: records when a lane's scan moves on to the next item of the order. */
  private trackItem(
    lane: CheckoutLaneId,
    customer: CustomerData,
    fraction: number,
    personal: boolean,
  ): void {
    const index = scanItemIndex(
      scanOrder(customer.basket).length,
      fraction,
      personal,
      checkoutCurves(this.state),
    );
    const current = this.laneItem.get(lane);
    if (index === null || (current?.customerId === customer.id && current.index === index)) return;
    this.laneItem.set(lane, { customerId: customer.id, index, startedAt: this.state.elapsed });
  }

  private scanItem(
    lane: CheckoutLaneId,
    serving: number | null,
    fraction: number,
    personal: boolean,
  ): CheckoutScanItem | null {
    const customer =
      serving === null ? undefined : this.state.customers.find((entry) => entry.id === serving);
    if (!customer) return null;
    const order = scanOrder(customer.basket);
    const index = scanItemIndex(order.length, fraction, personal, checkoutCurves(this.state));
    if (index === null) return null;
    const tracked = this.laneItem.get(lane);
    return {
      product: order[index],
      index,
      count: order.length,
      startedAt:
        tracked?.customerId === serving && tracked.index === index
          ? tracked.startedAt
          : this.state.elapsed,
    };
  }

  /**
   * AP4E: shoppers whose order a lane scans now (its progress has started and it is on the
   * belt). They are being served and use no patience. Empty outside AP2 and AP4 markets.
   */
  scanned(): Set<number> {
    const ids = new Set<number>();
    if (!this.state.ap2) return ids;
    for (const lane of openCheckoutLanes(this.state)) {
      const id = this.laneCustomer.get(lane.id);
      if (id !== undefined && this.progressOf(lane.id) > 0) ids.add(id);
    }
    return ids;
  }

  /** Ids of the shoppers in a lane's line now, every lane (see `CheckoutLaneView.inLine`). */
  shoppersInLine(): Set<number> {
    const ids = new Set<number>();
    for (const lane of openCheckoutLanes(this.state)) {
      const shoppers = lane.id === 1 ? orderedQueue(this.state) : laneShoppers(this.state, lane.id);
      const serving =
        this.progressOf(lane.id) > 0 ? (this.laneCustomer.get(lane.id) ?? null) : null;
      for (const customer of this.lineOf(lane, shoppers, serving)) ids.add(customer.id);
    }
    return ids;
  }

  private lineOf(
    lane: CheckoutLaneSpots,
    shoppers: readonly CustomerData[],
    serving: number | null,
  ): CustomerData[] {
    return shoppers.filter(
      (customer, rank) =>
        customer.id !== serving &&
        (standing(customer) ||
          (customer.checkoutWaitElapsed ?? 0) > 0 ||
          distance(
            customer,
            lane.id === 1 ? queueSlot(this.state, rank) : CheckoutSystem.spot(lane, rank),
          ) <= LINE_REACH),
    );
  }
}
