/**
 * Per-second probe for AP2 runs on the production engine: income, orders, checkout and stand
 * utilisation, shortages, full cart racks, affordable upgrades and where the player works.
 * Revenue and tips come from the engine's income meter (IncomeMeter.ts), read at every full
 * minute so the 60 s windows add up exactly. Windows summarise it.
 */
import { GAME_CONFIG } from '../../../src/game/data/gameConfig';
import {
  UPGRADES,
  cartCapacity,
  upgradeAvailable,
  upgradeCost,
} from '../../../src/game/data/upgrades';
import { orderedQueue } from '../../../src/game/systems/CustomerSystem';
import type { GameEngine } from '../../../src/game/systems/GameEngine';
import type { Vec2 } from '../../../src/game/types';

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
}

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
  waitingAvg: number;
  shortage: number;
  cartsFull: number;
  affordableAvg: number;
  /** Share of seconds with at least one affordable upgrade. */
  canInvest: number;
  helping: number;
  /** Share of the window's booked revenue that is personal-service tips. */
  tipShare: number;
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
        state.upgrades[upgrade.id] < upgrade.maxLevel &&
        upgradeAvailable(state, upgrade.id) &&
        upgradeCost(state, upgrade.id) <= state.money,
    ).length;
    for (const view of views)
      for (const upgrade of view.upgrades) if (upgrade.bulk['1'].available) affordable++;
    const income = minuteDue ? this.engine.getIncomeRate() : undefined;
    const front = orderedQueue(state)[0];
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
      sellersBusy: stands.reduce(
        (sum, stand) => sum + Math.min(stand.activeServices, stand.sellers),
        0,
      ),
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
      waitingAvg: share((sample) => sample.waiting),
      shortage: share((sample) => sample.shortage),
      cartsFull: share((sample) => sample.cartsFull),
      affordableAvg: share((sample) => sample.affordable),
      canInvest: share((sample) => sample.affordable > 0),
      helping: share((sample) => sample.helping),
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
