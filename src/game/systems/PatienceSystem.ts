import {
  AP4_ECONOMY,
  type CustomerPatienceView,
  type PatiencePhase,
  type PatienceView,
  type WaitCause,
} from '../data/ap4Economy';
import { PRODUCTS, emptyItems } from '../data/products';
import type { CustomerData, CustomerState, GameEvent, GameState } from '../types';
import { remainingCustomerNeed } from './CustomerSystem';
import { InventorySystem } from './InventorySystem';
import { leaveRoute } from './Navigation';

export const CUSTOMER_PATIENCE_MS = 120000;
export const patienceRemaining = (customer: CustomerData): number =>
  Math.max(0, 1 - (customer.patienceElapsed ?? 0) / CUSTOMER_PATIENCE_MS);

const LINE_STATES: readonly CustomerState[] = ['QUEUEING', 'SECOND_QUEUEING'];
const WALKOUT_NOTICE = 'A customer left unhappy. Restock shelves and keep checkout moving.';

/** AP4E: an AP4 phase's budget in ms. */
export const patienceLimit = (phase: PatiencePhase): number =>
  phase === 'stand' ? AP4_ECONOMY.patience.standMs : AP4_ECONOMY.patience.checkoutMs;

/**
 * AP4E BAL-01: why a shopper of an AP4 market uses patience now, or null while it does not.
 * - At a stand: it stands there (not walking), still needs goods and no seller or player serves
 *   it now: 'stock' when the stand is empty, else 'seller'.
 * - With its goods: it waits to join a line, or stands in a line (lanes and snake) while no lane
 *   scans its order: 'checkout'. Stepping up in a moving line is walking.
 * Walking, being served at a stand, being scanned and paying never use patience.
 */
export function waitCause(
  state: GameState,
  customer: CustomerData,
  servedAtStands: ReadonlySet<number>,
  scanned: ReadonlySet<number>,
): WaitCause | null {
  if (LINE_STATES.includes(customer.state))
    return customer.path.length || scanned.has(customer.id) ? null : 'checkout';
  if (customer.state !== 'WAITING_FOR_PRODUCT' || customer.path.length) return null;
  if (remainingCustomerNeed(customer) === 0) return 'checkout';
  if (servedAtStands.has(customer.id)) return null;
  return state.shelves[customer.targetProduct] <= 0 ? 'stock' : 'seller';
}

/** AP4E: the budget a shopper of an AP4 market is in, waiting or not. */
const phaseOf = (customer: CustomerData): PatiencePhase =>
  customer.state === 'ENTERING' ||
  customer.state === 'MOVING_TO_SHELF' ||
  (customer.state === 'WAITING_FOR_PRODUCT' && remainingCustomerNeed(customer) > 0)
    ? 'stand'
    : 'checkout';

/**
 * Walking and actual payment never consume patience, nor (AP2) being served at a stand.
 * Abandoned goods aren't destroyed.
 *
 * AP4 markets (AP4E BAL-01) use two budgets per visit instead of one: `AP4_ECONOMY.patience`
 * `standMs` while the shopper waits for goods or a seller, `checkoutMs` while it waits to be
 * scanned. Each budget adds up every wait of its phase during the visit (`CustomerData.waited`,
 * saved). A shopper whose budget runs out walks out: its goods go back to the stands (kept until
 * there is room), its stand slot and line place are released, nothing is booked, and it keeps
 * its parking bay until it has left the market.
 */
export class PatienceSystem {
  /**
   * `servedAtStands`: AP2 (AP3C §4.4) shoppers a seller or the player is serving at a stand
   * right now. They are being served, like a paying shopper, and do not lose patience; waiting
   * for a free seller or for stock still does. `scanned` (AP4): shoppers whose order a checkout
   * lane scans right now.
   */
  constructor(
    private readonly state: GameState,
    private readonly inventory: InventorySystem,
    private readonly emit: (event: GameEvent) => void = () => {},
    private readonly servedAtStands: () => ReadonlySet<number> = () => new Set(),
    private readonly scanned: () => ReadonlySet<number> = () => new Set(),
  ) {}

  update(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    if (this.state.supply) this.updateAp4(deltaMs);
    else this.updateCumulative(deltaMs);
    // If a shelf filled while someone queued, keep the excess safely until space opens.
    for (const { id } of PRODUCTS)
      if (this.state.returnedStock[id])
        this.inventory.stockFrom(id, this.state.returnedStock, this.state.returnedStock[id]);
  }

  /** Flight Edition, AP1 and AP2: one budget of `CUSTOMER_PATIENCE_MS` per visit. */
  private updateCumulative(deltaMs: number): void {
    const served = this.servedAtStands();
    for (const customer of this.state.customers) {
      this.lineWait(customer, deltaMs);
      if (!['WAITING_FOR_PRODUCT', 'QUEUEING', 'SECOND_QUEUEING'].includes(customer.state))
        continue;
      if (served.has(customer.id)) continue;
      customer.patienceElapsed = Math.min(
        CUSTOMER_PATIENCE_MS,
        (customer.patienceElapsed ?? 0) + deltaMs,
      );
      if (customer.patienceElapsed < CUSTOMER_PATIENCE_MS) continue;
      this.walkOut(customer);
    }
  }

  private updateAp4(deltaMs: number): void {
    const served = this.servedAtStands();
    const scanned = this.scanned();
    for (const customer of this.state.customers) {
      this.lineWait(customer, deltaMs);
      const cause = waitCause(this.state, customer, served, scanned);
      if (!cause) continue;
      const phase: PatiencePhase = cause === 'checkout' ? 'checkout' : 'stand';
      const limit = patienceLimit(phase);
      const waited = (customer.waited ??= { stand: 0, checkout: 0 });
      waited[phase] = Math.min(limit, waited[phase] + deltaMs);
      if (waited[phase] < limit) continue;
      delete customer.lane;
      this.walkOut(customer, { customerId: customer.id, phase, cause, waitedMs: waited[phase] });
    }
  }

  /** Stationary checkout waiting, for the queue reaction (CustomerReactions) and line views. */
  private lineWait(customer: CustomerData, deltaMs: number): void {
    if (LINE_STATES.includes(customer.state))
      customer.checkoutWaitElapsed = Math.min(
        CUSTOMER_PATIENCE_MS,
        (customer.checkoutWaitElapsed ?? 0) + deltaMs,
      );
  }

  private walkOut(customer: CustomerData, walkout?: GameEvent['walkout']): void {
    for (const { id } of PRODUCTS) this.state.returnedStock[id] += customer.basket[id];
    customer.basket = emptyItems();
    customer.unhappy = true;
    customer.state = 'LEAVING';
    // Leave via the front aisle, doorway and cart return; never disappear in-store. Layout 8:
    // without paying, out through the entrance.
    customer.path = leaveRoute(this.state, customer, null);
    this.state.totalWalkouts++;
    this.emit({
      type: 'notice',
      text: WALKOUT_NOTICE,
      x: customer.x,
      y: customer.y,
      ...(walkout ? { walkout } : {}),
    });
  }

  /**
   * AP4E BAL-01: every shopper's patience for a small cue in the world; null outside AP4
   * markets. Read-only.
   */
  view(): PatienceView | null {
    if (!this.state.supply) return null;
    const served = this.servedAtStands();
    const scanned = this.scanned();
    const { warningShare } = AP4_ECONOMY.patience;
    const customers = this.state.customers
      .filter((customer) => customer.state !== 'LEAVING')
      .map((customer): CustomerPatienceView => {
        const cause = waitCause(this.state, customer, served, scanned);
        const phase: PatiencePhase = cause
          ? cause === 'checkout'
            ? 'checkout'
            : 'stand'
          : phaseOf(customer);
        const limitMs = patienceLimit(phase);
        const waitedMs = Math.min(limitMs, customer.waited?.[phase] ?? 0);
        const remainingMs = limitMs - waitedMs;
        return {
          customerId: customer.id,
          phase,
          waiting: cause !== null,
          cause,
          waitedMs,
          limitMs,
          remaining: remainingMs / limitMs,
          warning: cause !== null && remainingMs <= Math.round(limitMs * warningShare),
        };
      });
    return {
      standLimitMs: AP4_ECONOMY.patience.standMs,
      checkoutLimitMs: AP4_ECONOMY.patience.checkoutMs,
      warningShare,
      customers,
    };
  }
}
