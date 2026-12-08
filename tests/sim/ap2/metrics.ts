/**
 * Per-second probe for AP2 runs on the production engine: income, orders, checkout and stand
 * utilisation, shortages, full cart racks, affordable upgrades and where the player works.
 * Revenue and tips come from the engine's income meter (IncomeMeter.ts), read at every full
 * minute so the 60 s windows add up exactly. Windows summarise it.
 */
import { GAME_CONFIG } from '../../../src/game/data/gameConfig';
import type { DemandStage } from '../../../src/game/data/demandEconomy';
import {
  UPGRADES,
  cartCapacity,
  upgradeAvailable,
  upgradeCost,
  upgradeLimit,
} from '../../../src/game/data/upgrades';
import { orderedQueue } from '../../../src/game/systems/CustomerSystem';
import type { GameEngine } from '../../../src/game/systems/GameEngine';
import type { CustomerState, Vec2 } from '../../../src/game/types';

interface Sample {
  at: number;
  earned: number;
  served: number;
  walkouts: number;
  money: number;
  till: boolean;
  till2: boolean | null;
  /** Sellers at work / sellers employed, over every department stand. */
  sellersBusy: number;
  sellers: number;
  /** Shoppers waiting for service at department stands. */
  waiting: number;
  /** A shopper waits at an empty stand. */
  shortage: boolean;
  cartsFull: boolean;
  /** Upgrades that are open and affordable right now (department x1 and store). */
  affordable: number;
  /** The player stands at the till or a department stand. */
  helping: boolean;
  /** At full minutes only: revenue and tips booked in the minute before (income meter). */
  minute?: { revenue: number; tips: number };
  /** AP3C: items sold so far (career counters), cars so far, lanes and the limiting stage. */
  items: number;
  arrived: number;
  missed: number;
  demandPerMin: number;
  lanes: number;
  lanesBusy: number;
  /** Open lanes that scan nothing while shoppers wait for them. */
  lanesIdleWithQueue: number;
  bays: number;
  visitors: number;
  /** AP3C §14: visitors by phase; each holds a bay from arrival until it drives off. */
  phases: Record<BayPhase, number>;
  /** AP3C §14: sellers employed and sellers serving, per department (all its stands). */
  departments: Record<string, { sellers: number; busy: number }>;
  limit: DemandStage | null;
}

export type BayPhase = 'arriving' | 'shopping' | 'checkout' | 'leaving';
const PHASE: Record<CustomerState, BayPhase> = {
  ENTERING: 'arriving',
  MOVING_TO_SHELF: 'shopping',
  WAITING_FOR_PRODUCT: 'shopping',
  MOVING_TO_CHECKOUT: 'checkout',
  QUEUEING: 'checkout',
  PAYING: 'checkout',
  MOVING_TO_SECOND_CHECKOUT: 'checkout',
  SECOND_QUEUEING: 'checkout',
  SECOND_PAYING: 'checkout',
  LEAVING: 'leaving',
};

export interface WindowSummary {
  fromMin: number;
  toMin: number;
  earned: number;
  incomePerMin: number;
  orders: number;
  ordersPerMin: number;
  walkouts: number;
  money: number;
  tillBusy: number;
  till2Busy: number | null;
  sellerBusy: number;
  /** Mean sellers employed in the whole market. */
  sellersMean: number;
  waitingAvg: number;
  shortage: number;
  cartsFull: number;
  affordableAvg: number;
  /** Share of seconds with at least one affordable upgrade. */
  canInvest: number;
  helping: number;
  /** Share of the window's booked revenue that is personal-service tips. */
  tipShare: number;
  /** AP3C: items sold per minute and per order. */
  itemsPerMin: number;
  itemsPerOrder: number;
  /** AP3C: demand D (mean), cars per minute that parked or drove past, share that drove past. */
  demandPerMin: number;
  carsPerMin: number;
  missedShare: number;
  /** AP3C: mean share of bays left free. */
  freeBays: number;
  /** AP3C §14: mean share of the bays held by visitors in each phase (arrival to departure). */
  bayPhases: Record<BayPhase, number>;
  /** AP3C §14: per department, mean sellers employed and the share of them serving. */
  departmentBusy: Record<string, { sellers: number; busy: number }>;
  /** AP3C: open lanes (mean), lane time scanning, lane time idle while shoppers wait. */
  lanes: number;
  lanesBusy: number;
  lanesIdleWithQueue: number;
  /** AP3C: share of seconds each stage was the limit (bottleneck view). */
  limits: Partial<Record<DemandStage | 'none', number>>;
}

const near = (a: Vec2, b: Vec2) =>
  Math.hypot(a.x - b.x, a.y - b.y) <= GAME_CONFIG.interactionRadius;

export class Ap2Collector {
  readonly samples: Sample[] = [];
  private nextAt: number;
  /** Next full minute of game time at which the income meter is read. */
  private nextMinute: number;

  constructor(private readonly engine: GameEngine) {
    this.nextAt = engine.state.elapsed;
    this.nextMinute = engine.state.elapsed + 60_000;
  }

  onStep = (): void => {
    const state = this.engine.state;
    // Steps rarely land on a full second's multiple of 60 s, so the minute is read at the first
    // step at or after it; the 60 s windows then follow each other without gaps or overlaps.
    const minuteDue = state.elapsed >= this.nextMinute;
    if (state.elapsed < this.nextAt && !minuteDue) return;
    this.nextAt = state.elapsed + 1000;
    if (minuteDue) this.nextMinute += 60_000;
    const views = this.engine.getDepartmentViews();
    const stands = views.flatMap((view) => view.stands);
    let affordable = UPGRADES.filter(
      (upgrade) =>
        upgrade.id !== 'brand' &&
        upgrade.id !== 'sprint' &&
        state.upgrades[upgrade.id] < upgradeLimit(state, upgrade.id) &&
        upgradeAvailable(state, upgrade.id) &&
        upgradeCost(state, upgrade.id) <= state.money,
    ).length;
    for (const view of views)
      for (const upgrade of view.upgrades) if (upgrade.bulk['1'].available) affordable++;
    const income = minuteDue ? this.engine.getIncomeRate() : undefined;
    const front = orderedQueue(state)[0];
    const lanes = this.engine.getCheckoutLaneViews();
    const demand = this.engine.getDemandView();
    this.samples.push({
      at: state.elapsed,
      earned: state.totalEarned,
      served: state.totalServed,
      walkouts: state.totalWalkouts,
      money: state.money,
      till: front?.state === 'PAYING',
      till2: state.upgrades.secondCashier
        ? state.customers.some((customer) => customer.state === 'SECOND_PAYING')
        : null,
      sellersBusy: stands.reduce((sum, stand) => sum + stand.activeSellers, 0),
      sellers: stands.reduce((sum, stand) => sum + stand.sellers, 0),
      waiting: stands.reduce((sum, stand) => sum + stand.waitingCustomers, 0),
      shortage: state.customers.some(
        (customer) =>
          customer.state === 'WAITING_FOR_PRODUCT' && state.shelves[customer.targetProduct] === 0,
      ),
      cartsFull: state.customers.length >= cartCapacity(state),
      affordable,
      helping:
        near(state.player, GAME_CONFIG.cashierSpot) || stands.some((stand) => stand.playerServing),
      ...(income ? { minute: { revenue: income.perMinute, tips: income.tipsPerMinute } } : {}),
      items: Object.values(state.career.sold).reduce((sum, count) => sum + count, 0),
      arrived: state.ap2?.demand.arrived ?? 0,
      missed: state.ap2?.demand.missed ?? 0,
      demandPerMin: demand?.demandPerMinute ?? 0,
      lanes: lanes.length,
      lanesBusy: lanes.filter((lane) => lane.servingCustomerId !== null).length,
      lanesIdleWithQueue: lanes.filter((lane) => lane.servingCustomerId === null && lane.inLine)
        .length,
      bays: cartCapacity(state),
      visitors: state.customers.length,
      phases: state.customers.reduce<Record<BayPhase, number>>(
        (phases, customer) => {
          phases[PHASE[customer.state]] += 1;
          return phases;
        },
        { arriving: 0, shopping: 0, checkout: 0, leaving: 0 },
      ),
      departments: Object.fromEntries(
        views.map((view) => [
          view.id,
          {
            sellers: view.stands.reduce((sum, stand) => sum + stand.sellers, 0),
            busy: view.stands.reduce((sum, stand) => sum + stand.activeSellers, 0),
          },
        ]),
      ),
      limit: demand?.limitingStage ?? null,
    });
  };

  window(fromMin: number, toMin: number): WindowSummary {
    const from = fromMin * 60_000;
    const to = toMin * 60_000;
    const inside = this.samples.filter((sample) => sample.at >= from && sample.at < to);
    const before = [...this.samples].reverse().find((sample) => sample.at < from);
    const last = inside[inside.length - 1];
    const first = before ?? inside[0];
    const minutes = Math.max(1e-9, (last.at - (before ? before.at : 0)) / 60_000);
    const share = (pick: (sample: Sample) => number | boolean) =>
      inside.reduce((sum, sample) => sum + Number(pick(sample)), 0) / inside.length;
    const till2 = inside.filter((sample) => sample.till2 !== null);
    const sellers = inside.reduce((sum, sample) => sum + sample.sellers, 0);
    const earned = last.earned - (before ? first.earned : 0);
    const orders = last.served - (before ? first.served : 0);
    return {
      fromMin,
      toMin,
      earned,
      incomePerMin: earned / minutes,
      orders,
      ordersPerMin: orders / minutes,
      walkouts: last.walkouts - (before ? first.walkouts : 0),
      money: last.money,
      tillBusy: share((sample) => sample.till),
      till2Busy: till2.length
        ? till2.reduce((sum, sample) => sum + Number(sample.till2), 0) / till2.length
        : null,
      sellerBusy: sellers
        ? inside.reduce((sum, sample) => sum + sample.sellersBusy, 0) / sellers
        : 0,
      sellersMean: sellers / inside.length,
      waitingAvg: share((sample) => sample.waiting),
      shortage: share((sample) => sample.shortage),
      cartsFull: share((sample) => sample.cartsFull),
      affordableAvg: share((sample) => sample.affordable),
      canInvest: share((sample) => sample.affordable > 0),
      helping: share((sample) => sample.helping),
      ...(() => {
        const items = last.items - (before ? first.items : 0);
        const cars = last.arrived + last.missed - (before ? first.arrived + first.missed : 0);
        const missed = last.missed - (before ? first.missed : 0);
        const lanes = inside.reduce((sum, sample) => sum + sample.lanes, 0);
        const bays = inside.reduce((sum, sample) => sum + sample.bays, 0);
        const limits: WindowSummary['limits'] = {};
        for (const sample of inside) {
          const key = sample.limit ?? 'none';
          limits[key] = (limits[key] ?? 0) + 1 / inside.length;
        }
        return {
          itemsPerMin: items / minutes,
          itemsPerOrder: orders ? items / orders : 0,
          demandPerMin: share((sample) => sample.demandPerMin),
          carsPerMin: cars / minutes,
          missedShare: cars ? missed / cars : 0,
          freeBays: bays ? 1 - inside.reduce((sum, sample) => sum + sample.visitors, 0) / bays : 0,
          bayPhases: Object.fromEntries(
            (['arriving', 'shopping', 'checkout', 'leaving'] as const).map((phase) => [
              phase,
              bays ? inside.reduce((sum, sample) => sum + sample.phases[phase], 0) / bays : 0,
            ]),
          ) as Record<BayPhase, number>,
          departmentBusy: (() => {
            const totals: Record<string, { sellers: number; busy: number }> = {};
            for (const sample of inside)
              for (const [id, entry] of Object.entries(sample.departments)) {
                const total = (totals[id] ??= { sellers: 0, busy: 0 });
                total.sellers += entry.sellers;
                total.busy += entry.busy;
              }
            return Object.fromEntries(
              Object.entries(totals).map(([id, total]) => [
                id,
                {
                  sellers: total.sellers / inside.length,
                  busy: total.sellers ? total.busy / total.sellers : 0,
                },
              ]),
            );
          })(),
          lanes: share((sample) => sample.lanes),
          lanesBusy: lanes ? inside.reduce((sum, sample) => sum + sample.lanesBusy, 0) / lanes : 0,
          lanesIdleWithQueue: lanes
            ? inside.reduce((sum, sample) => sum + sample.lanesIdleWithQueue, 0) / lanes
            : 0,
          limits,
        };
      })(),
      tipShare: (() => {
        const minutes = inside.filter((sample) => sample.minute);
        const revenue = minutes.reduce((sum, sample) => sum + sample.minute!.revenue, 0);
        return revenue
          ? minutes.reduce((sum, sample) => sum + sample.minute!.tips, 0) / revenue
          : 0;
      })(),
    };
  }
}
