/**
 * AP4G-A economy probes (isolated measurement tool, tests only). A probe samples one engine run:
 * shoppers in the market and in the hall, bays, arrivals and drive-pasts by reason, paid orders,
 * items and revenue per order, checkout lines, walkouts and staff use. Variants change the
 * exported curve objects (and, for the shopper limit per stand, one engine instance) for one run
 * and restore them afterwards. Nothing in src/ is changed.
 */
import { AP4_ECONOMY, type WaitCause } from '../../src/game/data/ap4Economy';
import { AP3C_CURVES, type MissReason } from '../../src/game/data/demandEconomy';
import { PRODUCTS } from '../../src/game/data/products';
import type { ProductDefinition } from '../../src/game/types';
import { UPGRADES, cartCapacity } from '../../src/game/data/upgrades';
import { isInQueue, orderedQueue } from '../../src/game/systems/CustomerSystem';
import type { GameEngine } from '../../src/game/systems/GameEngine';
import type { GameEvent, GameState, UpgradeId } from '../../src/game/types';
import { playAp2Market, type Ap2BotReport } from '../sim/ap2/ap2Bot';

const sold = (state: GameState) =>
  PRODUCTS.reduce((sum, product) => sum + state.career.sold[product.id], 0);

export interface Window {
  orders: number;
  items: number;
  revenue: number;
  tips: number;
  arrived: number;
  missed: Record<MissReason, number>;
  walkouts: Record<WaitCause, number>;
  samples: number;
  visitors: number;
  inHall: number;
  atStands: number;
  inLines: number;
  bays: number;
  snakeMax: number;
  limiting: Record<string, number>;
  /** Samples with a shopper waiting at an empty stand; staffed-lane samples and scanning ones. */
  waitEmpty: number;
  laneSamples: number;
  laneScanning: number;
}
const emptyWindow = (): Window => ({
  orders: 0,
  items: 0,
  revenue: 0,
  tips: 0,
  arrived: 0,
  missed: { parking: 0, stands: 0 },
  walkouts: { stock: 0, seller: 0, checkout: 0 },
  samples: 0,
  visitors: 0,
  inHall: 0,
  atStands: 0,
  inLines: 0,
  bays: 0,
  snakeMax: 0,
  limiting: {},
  waitEmpty: 0,
  laneSamples: 0,
  laneScanning: 0,
});

/** Per-step probe; `windowMs` splits the run (0: one window). */
export class DensityProbe {
  readonly windows: Window[] = [];
  private readonly startedAt: number;
  private last: { served: number; sold: number; arrived: number };
  private seenMisses = new Set<number>();
  laneSamples = 0;
  laneScanning = 0;
  sellerSamples = 0;
  sellerBusy = 0;
  workerSamples = 0;
  workerBusy = 0;
  waitEmpty = 0;
  sampleCount = 0;

  constructor(
    readonly engine: GameEngine,
    private readonly windowMs = 0,
  ) {
    const state = engine.state;
    this.startedAt = state.elapsed;
    this.last = {
      served: state.totalServed,
      sold: sold(state),
      arrived: state.ap2!.demand.arrived,
    };
    const income = engine.economy.income;
    const record = income.record.bind(income);
    income.record = (at: number, amount: number, tip: number) => {
      const window = this.current();
      window.revenue += amount - tip;
      window.tips += tip;
      record(at, amount, tip);
    };
  }

  private current(): Window {
    const elapsed = this.engine.state.elapsed - this.startedAt;
    const index = this.windowMs ? Math.floor(Math.max(0, elapsed - 1) / this.windowMs) : 0;
    while (this.windows.length <= index) this.windows.push(emptyWindow());
    return this.windows[index];
  }

  step(events: readonly GameEvent[]): void {
    const state = this.engine.state;
    const window = this.current();
    for (const event of events) if (event.walkout) window.walkouts[event.walkout.cause]++;
    const served = state.totalServed;
    const items = sold(state);
    const arrived = state.ap2!.demand.arrived;
    window.orders += served - this.last.served;
    window.items += items - this.last.sold;
    window.arrived += arrived - this.last.arrived;
    this.last = { served, sold: items, arrived };
    const elapsed = state.elapsed - this.startedAt;
    if (elapsed % 1000 !== 0) return;
    this.sampleCount++;
    window.samples++;
    window.visitors += state.customers.length;
    window.inHall += state.customers.filter((c) => c.y < 1100).length;
    window.atStands += state.customers.filter((c) =>
      ['MOVING_TO_SHELF', 'WAITING_FOR_PRODUCT'].includes(c.state),
    ).length;
    window.inLines += state.customers.filter((c) => isInQueue(c) || c.lane !== undefined).length;
    window.bays += cartCapacity(state);
    window.snakeMax = Math.max(window.snakeMax, orderedQueue(state).length);
    if (elapsed % 5000 === 0)
      for (const miss of this.engine.getParkingView()?.missed ?? [])
        if (!this.seenMisses.has(miss.missId)) {
          this.seenMisses.add(miss.missId);
          window.missed[miss.reason]++;
        }
    const limit = this.engine.getDemandView()?.limitingStage ?? 'none';
    window.limiting[limit] = (window.limiting[limit] ?? 0) + 1;
    for (const lane of this.engine.getCheckoutLaneViews()) {
      if (!lane.staffed) continue;
      this.laneSamples++;
      window.laneSamples++;
      if (lane.servingCustomerId !== null) {
        this.laneScanning++;
        window.laneScanning++;
      }
    }
    for (const view of this.engine.getDepartmentViews())
      for (const stand of view.stands) {
        this.sellerSamples += stand.sellers;
        this.sellerBusy += Math.min(stand.sellers, stand.activeSellers);
      }
    for (const worker of state.workers) {
      this.workerSamples++;
      if (worker.task !== 'idle') this.workerBusy++;
    }
    if (
      state.unlockedProducts.some(
        (id) =>
          state.shelves[id] === 0 &&
          state.customers.some((c) => c.state === 'WAITING_FOR_PRODUCT' && c.targetProduct === id),
      )
    ) {
      this.waitEmpty++;
      window.waitEmpty++;
    }
  }

  total(from = 0, to = this.windows.length): Window & { minutes: number } {
    const sum = emptyWindow();
    for (const window of this.windows.slice(from, to)) {
      for (const key of [
        'orders',
        'items',
        'revenue',
        'tips',
        'arrived',
        'samples',
        'waitEmpty',
        'laneSamples',
        'laneScanning',
      ] as const)
        sum[key] += window[key];
      for (const key of ['visitors', 'inHall', 'atStands', 'inLines', 'bays'] as const)
        sum[key] += window[key];
      sum.missed.parking += window.missed.parking;
      sum.missed.stands += window.missed.stands;
      for (const cause of ['stock', 'seller', 'checkout'] as const)
        sum.walkouts[cause] += window.walkouts[cause];
      sum.snakeMax = Math.max(sum.snakeMax, window.snakeMax);
      for (const [stage, count] of Object.entries(window.limiting))
        sum.limiting[stage] = (sum.limiting[stage] ?? 0) + count;
    }
    return { ...sum, minutes: sum.samples / 60 };
  }
}

export function summarize(probe: DensityProbe, from = 0, to?: number) {
  const t = probe.total(from, to);
  const minutes = Math.max(t.minutes, 1 / 60);
  const per = (value: number) => value / minutes;
  const avg = (value: number) => (t.samples ? value / t.samples : 0);
  const limiting = Object.entries(t.limiting)
    .sort((a, b) => b[1] - a[1])
    .map(([stage, count]) => `${stage} ${Math.round((count / Math.max(1, t.samples)) * 100)} %`)
    .slice(0, 3)
    .join(', ');
  return {
    minutes,
    ordersPerMin: per(t.orders),
    itemsPerOrder: t.orders ? t.items / t.orders : 0,
    revenuePerMin: per(t.revenue),
    tipsPerMin: per(t.tips),
    revenuePerOrder: t.orders ? t.revenue / t.orders : 0,
    arrivedPerMin: per(t.arrived),
    missedParkingPerMin: per(t.missed.parking),
    missedStandsPerMin: per(t.missed.stands),
    walkouts: t.walkouts,
    walkoutsPerMin: per(t.walkouts.stock + t.walkouts.seller + t.walkouts.checkout),
    visitors: avg(t.visitors),
    inHall: avg(t.inHall),
    atStands: avg(t.atStands),
    inLines: avg(t.inLines),
    bays: avg(t.bays),
    snakeMax: t.snakeMax,
    limiting,
    /** Mean seconds in a checkout line and in the market per paid order (Little's law). */
    lineSeconds: t.orders ? (avg(t.inLines) / per(t.orders)) * 60 : 0,
    visitSeconds: t.orders ? (avg(t.visitors) / per(t.orders)) * 60 : 0,
    windowScanning: t.laneSamples ? t.laneScanning / t.laneSamples : Number.NaN,
    windowWaitEmpty: t.samples ? t.waitEmpty / t.samples : 0,
    laneScanning: probe.laneSamples ? probe.laneScanning / probe.laneSamples : 0,
    sellerBusy: probe.sellerSamples ? probe.sellerBusy / probe.sellerSamples : 0,
    workerBusy: probe.workerSamples ? probe.workerBusy / probe.workerSamples : 0,
    waitEmpty: probe.sampleCount ? probe.waitEmpty / probe.sampleCount : 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Variants.

type Mutable<T> = T extends number
  ? number
  : T extends ReadonlyArray<unknown>
    ? T
    : T extends object
      ? { -readonly [K in keyof T]: Mutable<T[K]> }
      : T;
const curves = AP3C_CURVES as unknown as Mutable<typeof AP3C_CURVES>;
const economy = AP4_ECONOMY as unknown as Mutable<typeof AP4_ECONOMY>;

export interface DensityVariant {
  name: string;
  /** Shoppers who may head for one stand at once (engine: 3). */
  perStand?: number;
  basket?: Partial<Mutable<typeof AP3C_CURVES.basket>>;
  bays?: Partial<Mutable<typeof AP3C_CURVES.bays>>;
  demandBase?: number;
  checkout?: Partial<Mutable<typeof AP3C_CURVES.checkout>>;
  /**
   * Base sale prices × this factor (price correction). In the engine, department upgrade costs
   * (quality, sellers, speed) follow the primary product's base price, so they rise with it;
   * capacity, expansion and AP4 staff prices do not.
   */
  priceFactor?: number;
  /** Staged introduction: from a store expansion level on, these values replace the run's. */
  stages?: Array<{ expansion: number } & DensityStage>;
}
export type DensityStage = Pick<DensityVariant, 'basket' | 'bays' | 'demandBase' | 'checkout'>;

/** Applies the last stage whose expansion level the store has reached (stages only add). */
export function applyStage(variant: DensityVariant, expansion: number): void {
  for (const stage of variant.stages ?? []) {
    if (stage.expansion > expansion) continue;
    Object.assign(curves.basket, stage.basket ?? {});
    Object.assign(curves.bays, stage.bays ?? {});
    if (stage.demandBase !== undefined) curves.demand.base = stage.demandBase;
    Object.assign(curves.checkout, stage.checkout ?? {});
  }
}

export interface GateVariant {
  name: string;
  /** Upgrade definition fields to override for the run (playerLevels, ordersRequired, cost). */
  upgrades?: Partial<
    Record<
      UpgradeId,
      {
        playerLevels?: Record<number, number>;
        ordersRequired?: Record<number, number>;
        requires?: Partial<Record<UpgradeId, number>>;
        cost?: number;
      }
    >
  >;
  staff?: Partial<Mutable<typeof AP4_ECONOMY.staff>>;
  stockWorkers?: Partial<Mutable<typeof AP4_ECONOMY.stockWorkers>>;
  laneMinutes?: number;
  capacityMinutes?: number;
  /**
   * Office purchase proxy: the accountant stays locked until the bot has paid this many income
   * minutes (AP3C income scale at its player level) once the gate (player level, expansion) is
   * open. There is no office upgrade in the engine: this only charges its candidate price.
   */
  officeProxy?: { minutes: number; level: number; expansion: number };
}

function snapshot<T extends object>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Runs `body` with the variant's curve values, then restores every changed value. */
export function withVariant<T>(variant: DensityVariant & GateVariant, body: () => T): T {
  const saved = {
    basket: snapshot(curves.basket),
    bays: snapshot(curves.bays),
    demand: snapshot(curves.demand),
    checkout: snapshot(curves.checkout),
    capacity: snapshot(curves.capacityPrice),
    staff: snapshot(economy.staff),
    stockWorkers: snapshot(economy.stockWorkers),
    prices: PRODUCTS.map((product) => product.sellingPrice),
    upgrades: new Map(
      Object.keys(variant.upgrades ?? {}).map((id) => {
        const upgrade = UPGRADES.find((entry) => entry.id === id)!;
        return [
          upgrade,
          {
            playerLevels: upgrade.playerLevels,
            ordersRequired: upgrade.ordersRequired,
            requires: upgrade.requires,
            cost: upgrade.cost,
          },
        ];
      }),
    ),
  };
  Object.assign(curves.basket, variant.basket ?? {});
  Object.assign(curves.bays, variant.bays ?? {});
  if (variant.demandBase !== undefined) curves.demand.base = variant.demandBase;
  Object.assign(curves.checkout, variant.checkout ?? {});
  Object.assign(economy.staff, variant.staff ?? {});
  Object.assign(economy.stockWorkers, variant.stockWorkers ?? {});
  if (variant.laneMinutes !== undefined) curves.capacityPrice.laneMinutes = variant.laneMinutes;
  if (variant.capacityMinutes !== undefined) curves.capacityPrice.minutes = variant.capacityMinutes;
  if (variant.priceFactor !== undefined)
    for (const product of PRODUCTS)
      (product as Mutable<ProductDefinition>).sellingPrice = Math.round(
        product.sellingPrice * variant.priceFactor,
      );
  for (const [id, change] of Object.entries(variant.upgrades ?? {})) {
    const upgrade = UPGRADES.find((entry) => entry.id === id)! as unknown as Record<
      string,
      unknown
    >;
    for (const [key, value] of Object.entries(change!)) upgrade[key] = value;
  }
  try {
    return body();
  } finally {
    Object.assign(curves.basket, saved.basket);
    Object.assign(curves.bays, saved.bays);
    Object.assign(curves.demand, saved.demand);
    Object.assign(curves.checkout, saved.checkout);
    Object.assign(curves.capacityPrice, saved.capacity);
    Object.assign(economy.staff, saved.staff);
    Object.assign(economy.stockWorkers, saved.stockWorkers);
    PRODUCTS.forEach((product, index) => {
      (product as Mutable<ProductDefinition>).sellingPrice = saved.prices[index];
    });
    for (const [upgrade, fields] of saved.upgrades)
      Object.assign(upgrade as unknown as Record<string, unknown>, fields);
  }
}

/**
 * The shopper limit per stand is a constant of CustomerSystem (3). For a variant, this one engine
 * counts shoppers at a stand as `3 / limit` of their number where the limit is checked (arrival,
 * second stand, another stand when one is empty), so `count < 3` holds exactly while
 * `count < limit`. Queue order and pockets keep the real count.
 */
export function patchPerStand(engine: GameEngine, limit: number): void {
  if (limit === 3) return;
  const system = engine.customers as unknown as Record<string, (...args: unknown[]) => unknown>;
  let counting = 0;
  const wrap = (name: string, flag: number) => {
    const original = system[name].bind(system);
    system[name] = (...args: unknown[]) => {
      const previous = counting;
      counting = flag;
      try {
        return original(...args);
      } finally {
        counting = previous;
      }
    };
  };
  wrap('arriveAp2', 1);
  wrap('finishShoppingAp2', 1);
  wrap('outOfStock', 1);
  wrap('routeToShelf', 0);
  const shoppersFor = system.shoppersFor.bind(system) as (id: unknown) => unknown[];
  system.shoppersFor = (id: unknown) => {
    const list = shoppersFor(id);
    return counting ? list.slice(0, Math.floor((list.length * 3) / limit)) : list;
  };
}

export function play(
  engine: GameEngine,
  durationMs: number,
  options: {
    invest?: boolean;
    mode?: 'active' | 'automation' | 'help' | 'till';
    warmupMs?: number;
    windowMs?: number;
  },
): { probe: DensityProbe; report: Ap2BotReport } {
  if (options.warmupMs)
    playAp2Market({ engine, durationMs: options.warmupMs, invest: false, mode: options.mode });
  const probe = new DensityProbe(engine, options.windowMs ?? 0);
  const report = playAp2Market({
    engine,
    durationMs,
    invest: options.invest ?? true,
    mode: options.mode ?? 'active',
    onStep: (_, events) => probe.step(events),
  });
  return { probe, report };
}

/** Purchases per window and the longest stretch without one, from `from`. */
export function purchaseRhythm(
  report: Ap2BotReport,
  from: number,
  until: number,
  windowMs: number,
) {
  const times = report.purchases.map((purchase) => purchase.at).filter((at) => at >= from);
  let longest = 0;
  let previous = from;
  for (const at of [...times, until]) {
    longest = Math.max(longest, at - previous);
    previous = at;
  }
  const windows: number[] = [];
  for (let start = 0; start < until; start += windowMs)
    windows.push(
      report.purchases.filter((purchase) => purchase.at >= start && purchase.at < start + windowMs)
        .length,
    );
  return { count: report.purchases.length, longest, windows };
}
