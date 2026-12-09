import { PRODUCTS, emptyItems } from '../data/products';
import type { CustomerData, GameEvent, GameState } from '../types';
import { InventorySystem } from './InventorySystem';
import { leaveRoute } from './Navigation';

export const CUSTOMER_PATIENCE_MS = 120000;
export const patienceRemaining = (customer: CustomerData): number =>
  Math.max(0, 1 - (customer.patienceElapsed ?? 0) / CUSTOMER_PATIENCE_MS);

/**
 * Walking and actual payment never consume patience, nor (AP2) being served at a stand.
 * Abandoned goods aren't destroyed.
 */
export class PatienceSystem {
  /**
   * `servedAtStands`: AP2 (AP3C §4.4) shoppers a seller or the player is serving at a stand
   * right now. They are being served, like a paying shopper, and do not lose patience; waiting
   * for a free seller or for stock still does.
   */
  constructor(
    private readonly state: GameState,
    private readonly inventory: InventorySystem,
    private readonly emit: (event: GameEvent) => void = () => {},
    private readonly servedAtStands: () => ReadonlySet<number> = () => new Set(),
  ) {}

  update(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    const served = this.servedAtStands();
    for (const customer of this.state.customers) {
      if (['QUEUEING', 'SECOND_QUEUEING'].includes(customer.state))
        customer.checkoutWaitElapsed = Math.min(
          CUSTOMER_PATIENCE_MS,
          (customer.checkoutWaitElapsed ?? 0) + deltaMs,
        );
      if (!['WAITING_FOR_PRODUCT', 'QUEUEING', 'SECOND_QUEUEING'].includes(customer.state))
        continue;
      if (served.has(customer.id)) continue;
      customer.patienceElapsed = Math.min(
        CUSTOMER_PATIENCE_MS,
        (customer.patienceElapsed ?? 0) + deltaMs,
      );
      if (customer.patienceElapsed < CUSTOMER_PATIENCE_MS) continue;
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
        text: 'A customer left unhappy. Restock shelves and keep checkout moving.',
        x: customer.x,
        y: customer.y,
      });
    }
    // If a shelf filled while someone queued, keep the excess safely until space opens.
    for (const { id } of PRODUCTS)
      if (this.state.returnedStock[id])
        this.inventory.stockFrom(id, this.state.returnedStock, this.state.returnedStock[id]);
  }
}
