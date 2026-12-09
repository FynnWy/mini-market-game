import { GAME_CONFIG } from '../data/gameConfig';
import {
  AP3C_CURVES,
  demandPerMinute,
  type DemandStage,
  type DemandView,
} from '../data/demandEconomy';
import { CHECKOUT_LANES } from '../data/layout';
import { cartCapacity } from '../data/upgrades';
import type { GameState } from '../types';
import type { CheckoutSystem } from './CheckoutSystem';
import type { CustomerSystem } from './CustomerSystem';
import type { DepartmentSystem } from './DepartmentSystem';

interface Sample {
  at: number;
  visitors: number;
  /** Bays held: every shopper on the lot, arriving and leaving ones included. */
  held: number;
  bays: number;
  lanes: number;
  lanesBusy: number;
  laneWaiting: number;
  standWaiting: number;
  sellers: number;
  sellersWorking: number;
  supplyWaiting: number;
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

/**
 * AP2 (AP3C §4.8): samples the visitor chain twice a second and reports, over the last minute,
 * how many shoppers wait at each stage and how busy its servers are. It only reports; nothing
 * in the game depends on it. Not saved: a loaded market starts a fresh window.
 */
export class DemandMonitor {
  private readonly samples: Sample[] = [];
  private elapsed = 0;

  constructor(
    private readonly state: GameState,
    private readonly customers: CustomerSystem,
    private readonly departments: DepartmentSystem,
    private readonly checkout: CheckoutSystem,
  ) {}

  update(deltaMs: number): void {
    if (!this.state.ap2) return;
    this.elapsed += deltaMs;
    if (this.elapsed < AP3C_CURVES.bottleneck.sampleMs) return;
    this.elapsed %= AP3C_CURVES.bottleneck.sampleMs;
    const lanes = this.checkout.laneViews();
    const stands = this.departments.standLoad();
    this.samples.push({
      at: this.state.elapsed,
      visitors: this.state.customers.filter(
        (customer) => customer.state !== 'ENTERING' && customer.state !== 'LEAVING',
      ).length,
      held: this.state.customers.length,
      bays: cartCapacity(this.state),
      lanes: lanes.length,
      // A lane is busy while it scans or while shoppers of its line step up to it.
      lanesBusy: lanes.filter((lane) => lane.servingCustomerId !== null || lane.inLine > 0).length,
      laneWaiting: lanes.reduce((sum, lane) => sum + lane.inLine, 0),
      standWaiting: stands.waiting,
      sellers: stands.sellers,
      sellersWorking: stands.working,
      supplyWaiting: stands.short,
    });
    const since = this.state.elapsed - AP3C_CURVES.windowMs;
    while (this.samples.length && this.samples[0].at <= since) this.samples.shift();
  }

  view(): DemandView | null {
    const market = this.state.ap2;
    if (!market) return null;
    const curve = AP3C_CURVES.bottleneck;
    const recent = this.customers.recentDemand();
    const sum = (key: keyof Sample) => this.samples.reduce((total, entry) => total + entry[key], 0);
    const visitors = sum('visitors');
    const perMinute = (count: number) =>
      recent.measuredMs >= 1000 ? (count * 60_000) / recent.measuredMs : 0;
    const checkout = {
      waiting: ratio(sum('laneWaiting'), visitors),
      busy: ratio(sum('lanesBusy'), sum('lanes')),
    };
    const stands = {
      waiting: ratio(sum('standWaiting'), visitors),
      busy: ratio(sum('sellersWorking'), sum('sellers')),
    };
    const supply = { waiting: ratio(sum('supplyWaiting'), visitors) };
    const parking = { missed: ratio(recent.missed, recent.arrived + recent.missed) };
    const demand = { freeBays: this.samples.length ? 1 - ratio(sum('held'), sum('bays')) : 0 };
    const saturated: Record<DemandStage, boolean> = {
      checkout: checkout.waiting >= curve.waiting && checkout.busy >= curve.busy,
      stands: stands.waiting >= curve.waiting && stands.busy >= curve.busy,
      supply: supply.waiting >= curve.supplyWaiting,
      parking: parking.missed >= curve.missed,
      demand: demand.freeBays >= curve.freeBays,
    };
    const order: DemandStage[] = ['checkout', 'stands', 'supply', 'parking', 'demand'];
    return {
      demandPerMinute: demandPerMinute(this.state) * (this.state.rush.remainingMs ? 2 : 1),
      arrivalsPerMinute: perMinute(recent.arrived),
      missedPerMinute: perMinute(recent.missed),
      missedPerMinuteBy: {
        parking: perMinute(recent.missedBy.parking),
        stands: perMinute(recent.missedBy.stands),
      },
      measuredMs: recent.measuredMs,
      totals: { ...market.demand },
      bays: {
        used: this.state.customers.length,
        total: cartCapacity(this.state),
        max: GAME_CONFIG.customerMax,
      },
      lanes: { open: this.checkout.laneViews().length, max: CHECKOUT_LANES.length },
      limitingStage: order.find((stage) => saturated[stage]) ?? null,
      stages: {
        checkout: { ...checkout, saturated: saturated.checkout },
        stands: { ...stands, saturated: saturated.stands },
        supply: { ...supply, saturated: saturated.supply },
        parking: { ...parking, saturated: saturated.parking },
        demand: { ...demand, saturated: saturated.demand },
      },
    };
  }
}
