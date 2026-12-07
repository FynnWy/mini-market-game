/**
 * Per-second probe for AP2A runs: income, orders, checkout and stand utilisation, shortages,
 * full cart racks, affordable upgrades and where the player works. Windows summarise it.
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
import { AP2_DEPARTMENTS } from './economy';
import type { Ap2DepartmentSystem } from './market';
import type { Ap2GameState } from './state';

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
}

const near = (a: Vec2, b: Vec2) =>
  Math.hypot(a.x - b.x, a.y - b.y) <= GAME_CONFIG.interactionRadius;

export class Ap2Collector {
  readonly samples: Sample[] = [];
  private nextAt: number;

  constructor(
    private readonly engine: GameEngine,
    private readonly departments: Ap2DepartmentSystem,
  ) {
    this.nextAt = engine.state.elapsed;
  }

  onStep = (): void => {
    const state = this.engine.state as Ap2GameState;
    if (state.elapsed < this.nextAt) return;
    this.nextAt = state.elapsed + 1000;
    const stands = this.departments.standViews();
    const ap2 = state.ap2!;
    let affordable = UPGRADES.filter(
      (upgrade) =>
        upgrade.id !== 'brand' &&
        upgrade.id !== 'sprint' &&
        state.upgrades[upgrade.id] < upgrade.maxLevel &&
        upgradeAvailable(state, upgrade.id) &&
        upgradeCost(state, upgrade.id) <= state.money,
    ).length;
    for (const definition of AP2_DEPARTMENTS)
      if (ap2.departments[definition.id].open)
        for (const kind of ['quality', 'staff', 'speed'] as const) {
          const plan = this.departments.plan(definition.id, kind, 1);
          if (plan.levels && plan.cost <= state.money) affordable++;
        }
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
      sellersBusy: stands.reduce((sum, stand) => sum + Math.min(stand.active, stand.staff), 0),
      sellers: stands.reduce((sum, stand) => sum + stand.staff, 0),
      waiting: stands.reduce((sum, stand) => sum + stand.waiting, 0),
      shortage: state.customers.some(
        (customer) =>
          customer.state === 'WAITING_FOR_PRODUCT' && state.shelves[customer.targetProduct] === 0,
      ),
      cartsFull: state.customers.length >= cartCapacity(state),
      affordable,
      helping:
        near(state.player, GAME_CONFIG.cashierSpot) ||
        stands.some((stand) => near(state.player, this.departments.servicePosition(stand.product))),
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
    };
  }
}
