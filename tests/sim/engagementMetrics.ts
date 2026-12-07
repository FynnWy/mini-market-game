/**
 * Per-minute engagement metrics for headless runs (AP1 ENG-04). The collector only observes
 * engine state after each real engine step; it never changes the simulation.
 */
import { GAME_CONFIG } from '../../src/game/data/gameConfig';
import { MACHINES } from '../../src/game/data/machines';
import { PRODUCTS } from '../../src/game/data/products';
import {
  cartCapacity,
  upgradeAvailable,
  upgradeCost,
  UPGRADES,
} from '../../src/game/data/upgrades';
import { orderedQueue, remainingCustomerNeed } from '../../src/game/systems/CustomerSystem';
import type { GameEngine } from '../../src/game/systems/GameEngine';
import type { GameState, ProductId } from '../../src/game/types';

export interface MinuteMetrics {
  minute: number;
  arrivals: number;
  completions: number;
  walkouts: number;
  income: number;
  /** Average customers holding a cart / carts owned. */
  cartsAvg: number;
  carts: number;
  queueAvg: number;
  queueMax: number;
  /** Shoppers waiting at a stand (all stands), average and maximum. */
  standWaitAvg: number;
  standWaitMax: number;
  /** Share of time checkout 1 is taking payment / has nobody ready to pay / has a payer but nobody serving. */
  checkoutBusy: number;
  checkoutStarved: number;
  checkoutUnstaffed: number;
  /** Share of time the department stand serves / is idle / has waiting shoppers it cannot serve. */
  standBusy: number;
  standStarved: number;
  standBlocked: number;
  /** Share of time a shopper waits at a stand whose shelf is empty. */
  shortage: number;
  /** Share of time with hands-on work that raises throughput (supply, unstaffed or assisted service). */
  handsOnWork: number;
  /** Share of time with neither hands-on work nor an affordable, available investment. */
  nothingToDo: number;
  /** Available upgrades affordable at the end of the minute (wallet only). */
  affordable: number;
  /** Share of time the player stands at checkout 1 / at the department service spot. */
  playerAtTill: number;
  playerAtStand: number;
}

export interface EngagementSummary {
  minutes: MinuteMetrics[];
  /** Longest stretch (ms) with neither hands-on work nor an affordable investment. */
  longestIdleMs: number;
  totalIdleMs: number;
}

type DepartmentProbe = (engine: GameEngine) => {
  busy: boolean;
  waiting: number;
  blocked: boolean;
  assistable: boolean;
} | null;

/**
 * Hands-on supply work that raises throughput: a stand holds less than the shoppers heading
 * for it still need, and there are goods to fetch. A half-empty shelf nobody is waiting for
 * does not count.
 */
function supplyWork(state: GameState): boolean {
  return state.unlockedProducts.some((id: ProductId) => {
    const demand = state.customers
      .filter(
        (customer) =>
          customer.targetProduct === id &&
          ['ENTERING', 'MOVING_TO_SHELF', 'WAITING_FOR_PRODUCT'].includes(customer.state),
      )
      .reduce((sum, customer) => sum + remainingCustomerNeed(customer), 0);
    if (state.shelves[id] >= demand) return false;
    if (state.inventory[id] > 0) return true;
    const product = PRODUCTS.find((entry) => entry.id === id)!;
    if (product.kind === 'farm') return state.farms[id].plots.some((plot) => plot.ready > 0);
    return MACHINES.some(
      (machine) => machine.output === id && state.machines[machine.id].output > 0,
    );
  });
}

export const affordableUpgrades = (state: GameState): number =>
  UPGRADES.filter(
    (upgrade) =>
      upgrade.id !== 'sprint' &&
      state.upgrades[upgrade.id] < upgrade.maxLevel &&
      upgradeAvailable(state, upgrade.id) &&
      upgradeCost(state, upgrade.id) <= state.money,
  ).length;

export class EngagementCollector {
  private readonly minutes: MinuteMetrics[] = [];
  private seen = new Set<number>();
  private current!: MinuteMetrics & { samples: number };
  private served = 0;
  private walkouts = 0;
  private earned = 0;
  private idleSince: number | null = null;
  private longestIdleMs = 0;
  private totalIdleMs = 0;
  /** Engine time at the start, so a run from a saved market counts its own minutes. */
  private readonly origin: number;

  constructor(
    private readonly engine: GameEngine,
    /** Extra investments (e.g. department upgrades) affordable now. */
    private readonly extraAffordable: (engine: GameEngine) => number = () => 0,
    private readonly department: DepartmentProbe = () => null,
    /** Whether helping a staffed checkout raises throughput (AP1 assistance). */
    private readonly checkoutAssist = false,
  ) {
    const { state } = engine;
    this.origin = state.elapsed;
    this.served = state.totalServed;
    this.walkouts = state.totalWalkouts;
    this.earned = state.totalEarned;
    for (const customer of state.customers) this.seen.add(customer.id);
    this.start(0);
  }

  private start(minute: number): void {
    this.current = {
      minute,
      arrivals: 0,
      completions: 0,
      walkouts: 0,
      income: 0,
      cartsAvg: 0,
      carts: 0,
      queueAvg: 0,
      queueMax: 0,
      standWaitAvg: 0,
      standWaitMax: 0,
      checkoutBusy: 0,
      checkoutStarved: 0,
      checkoutUnstaffed: 0,
      standBusy: 0,
      standStarved: 0,
      standBlocked: 0,
      shortage: 0,
      handsOnWork: 0,
      nothingToDo: 0,
      affordable: 0,
      playerAtTill: 0,
      playerAtStand: 0,
      samples: 0,
    };
  }

  observe(): void {
    const { engine } = this;
    const { state } = engine;
    const m = this.current;
    m.samples++;
    for (const customer of state.customers)
      if (!this.seen.has(customer.id)) {
        this.seen.add(customer.id);
        m.arrivals++;
      }
    m.cartsAvg += state.customers.length;
    m.carts = cartCapacity(state);
    const queue = orderedQueue(state);
    m.queueAvg += queue.length;
    m.queueMax = Math.max(m.queueMax, queue.length);
    const waiting = state.customers.filter((customer) => customer.state === 'WAITING_FOR_PRODUCT');
    m.standWaitAvg += waiting.length;
    m.standWaitMax = Math.max(m.standWaitMax, waiting.length);
    if (waiting.some((customer) => state.shelves[customer.targetProduct] === 0)) m.shortage++;
    const head = queue[0];
    const headReady =
      head &&
      ['QUEUEING', 'PAYING'].includes(head.state) &&
      Math.hypot(head.x - GAME_CONFIG.queueStart.x, head.y - GAME_CONFIG.queueStart.y) < 3;
    const playerAtTill =
      Math.hypot(
        state.player.x - GAME_CONFIG.cashierSpot.x,
        state.player.y - GAME_CONFIG.cashierSpot.y,
      ) <= GAME_CONFIG.interactionRadius;
    if (playerAtTill) m.playerAtTill++;
    const view = engine.getDepartmentViews()[0];
    if (
      view &&
      Math.hypot(
        state.player.x - view.servicePosition.x,
        state.player.y - view.servicePosition.y,
      ) <= GAME_CONFIG.interactionRadius
    )
      m.playerAtStand++;
    if (!headReady) m.checkoutStarved++;
    else if (head.state === 'PAYING') m.checkoutBusy++;
    else if (!state.cashier && !playerAtTill) m.checkoutUnstaffed++;
    const stand = this.department(engine);
    if (stand) {
      if (stand.busy) m.standBusy++;
      else if (stand.waiting === 0) m.standStarved++;
      if (stand.blocked) m.standBlocked++;
    }
    // Helping a staffed till only raises throughput when someone else is already waiting.
    const checkoutWork = Boolean(
      headReady && (!state.cashier || (this.checkoutAssist && queue.length >= 2)),
    );
    const work =
      supplyWork(state) || checkoutWork || Boolean(stand && (stand.blocked || stand.assistable));
    if (work) m.handsOnWork++;
    const canInvest = affordableUpgrades(state) + this.extraAffordable(engine) > 0;
    const idle = !work && !canInvest;
    if (idle) {
      m.nothingToDo++;
      this.idleSince ??= state.elapsed;
    } else if (this.idleSince !== null) {
      this.closeIdle(state.elapsed);
    }
    if (state.elapsed - this.origin >= (m.minute + 1) * 60_000) this.closeMinute();
  }

  private closeIdle(at: number): void {
    if (this.idleSince === null) return;
    const length = at - this.idleSince;
    this.longestIdleMs = Math.max(this.longestIdleMs, length);
    this.totalIdleMs += length;
    this.idleSince = null;
  }

  private closeMinute(): void {
    const { state } = this.engine;
    const m = this.current;
    const n = Math.max(1, m.samples);
    m.completions = state.totalServed - this.served;
    m.walkouts = state.totalWalkouts - this.walkouts;
    m.income = state.totalEarned - this.earned;
    this.served = state.totalServed;
    this.walkouts = state.totalWalkouts;
    this.earned = state.totalEarned;
    for (const key of [
      'cartsAvg',
      'queueAvg',
      'standWaitAvg',
      'checkoutBusy',
      'checkoutStarved',
      'checkoutUnstaffed',
      'standBusy',
      'standStarved',
      'standBlocked',
      'shortage',
      'handsOnWork',
      'nothingToDo',
      'playerAtTill',
      'playerAtStand',
    ] as const)
      m[key] /= n;
    m.affordable = affordableUpgrades(state) + this.extraAffordable(this.engine);
    const { samples: _samples, ...metrics } = m;
    void _samples;
    this.minutes.push(metrics);
    this.start(m.minute + 1);
  }

  finish(): EngagementSummary {
    this.closeIdle(this.engine.state.elapsed);
    return {
      minutes: this.minutes,
      longestIdleMs: this.longestIdleMs,
      totalIdleMs: this.totalIdleMs,
    };
  }
}

const pct = (value: number) => `${Math.round(value * 100)}%`.padStart(4);
const num = (value: number, digits = 1) => value.toFixed(digits).padStart(5);

/** A compact per-minute table for reports. */
export function formatMinutes(summary: EngagementSummary, withStand = false): string {
  const header = [
    'min',
    'arr',
    'done',
    'walk',
    'income',
    'carts',
    'queue(avg/max)',
    'standQ',
    'till busy/idle/unst',
    ...(withStand ? ['stand busy/idle/blocked'] : []),
    'short',
    'work',
    'idle',
    'afford',
    'at till/stand',
  ].join(' | ');
  const rows = summary.minutes.map((m) =>
    [
      String(m.minute + 1).padStart(3),
      String(m.arrivals).padStart(3),
      String(m.completions).padStart(4),
      String(m.walkouts).padStart(4),
      String(m.income).padStart(6),
      `${num(m.cartsAvg)}/${m.carts}`,
      `${num(m.queueAvg)}/${m.queueMax}`,
      `${num(m.standWaitAvg)}/${m.standWaitMax}`,
      `${pct(m.checkoutBusy)}/${pct(m.checkoutStarved)}/${pct(m.checkoutUnstaffed)}`,
      ...(withStand ? [`${pct(m.standBusy)}/${pct(m.standStarved)}/${pct(m.standBlocked)}`] : []),
      pct(m.shortage),
      pct(m.handsOnWork),
      pct(m.nothingToDo),
      String(m.affordable).padStart(3),
      `${pct(m.playerAtTill)}/${pct(m.playerAtStand)}`,
    ].join(' | '),
  );
  return [header, ...rows].join('\n');
}

/** Department probe for AP1 runs. */
export const tomatoStandProbe: DepartmentProbe = (engine) => {
  const view = engine.getDepartmentViews()[0];
  if (!view) return null;
  // Every shopper with remaining demand is either served right now or waiting.
  const demand = view.waitingCustomers + view.activeServices;
  return {
    busy: view.activeServices > 0,
    waiting: demand,
    blocked: demand > 0 && view.activeServices === 0,
    assistable: view.staffCount > 0 && view.waitingCustomers > 0,
  };
};

/** Affordable department upgrades for AP1 runs. */
export const departmentAffordable = (engine: GameEngine): number =>
  engine.getDepartmentViews()[0]?.upgrades.filter((upgrade) => upgrade.available).length ?? 0;
