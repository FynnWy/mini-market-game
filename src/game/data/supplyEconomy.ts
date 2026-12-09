/**
 * AP4 central supply (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §4 and §6; D3 and D4 approved as
 * provisional balancing values). Data and pure functions; SupplySystem runs them.
 *
 * - Every listed product has one pallet in the receiving room, delivered finished.
 * - Capacity: twice the product's stand capacity, so `shelf` and department stages grow both.
 * - Delivery: one shared stream of 24 items per minute per listed product, +10 % per
 *   `machineSpeed` level, shared among the pallets below capacity by their gap.
 */
import type { GameState, ProductId, SupplyState, UpgradeDefinition, UpgradeId } from '../types';
import { ap4UpgradeLimit } from './ap4Layout';
import { PRODUCTS, emptyItems } from './products';

export const SUPPLY_CURVES = {
  /** Items per minute per listed product at `machineSpeed` 0. */
  perProductPerMinute: 24,
  /** Extra delivery per `machineSpeed` level. */
  perSpeedLevel: 0.1,
  /** Pallet capacity in stand capacities. */
  palletStands: 2,
  /** Window of the delivery and sales rates in the views (game time). */
  windowMs: 60_000,
} as const;

/** Empty pallets, no delivery progress. */
export function createSupplyState(): SupplyState {
  return {
    stock: emptyItems(),
    refill: Object.fromEntries(PRODUCTS.map(({ id }) => [id, 0])) as Record<ProductId, number>,
    delivered: 0,
  };
}

/** Is this an AP4 market (save version 4, central supply)? */
export const ap4Market = (state: Pick<GameState, 'supply'>): boolean => state.supply !== undefined;

export const palletCapacity = (state: Pick<GameState, 'shelfCapacities'>, id: ProductId): number =>
  SUPPLY_CURVES.palletStands * state.shelfCapacities[id];

/** Items per minute delivered over all pallets while any of them has room. */
export const deliveryRate = (state: Pick<GameState, 'unlockedProducts' | 'upgrades'>): number =>
  SUPPLY_CURVES.perProductPerMinute *
  state.unlockedProducts.length *
  (1 + SUPPLY_CURVES.perSpeedLevel * state.upgrades.machineSpeed);

/**
 * Highest level of an upgrade an AP4 market can own: 1 for the ids that list a product, 0 for
 * retired plot ids, null when the AP2 rule applies (upgrades.ts upgradeLimit).
 */
export const ap4Limit = (state: Pick<GameState, 'supply'>, id: UpgradeId): number | null =>
  ap4Market(state) ? ap4UpgradeLimit(id) : null;

/**
 * Where an upgrade belongs in an AP4 market's Manage (contract §6.3; the presentation is
 * AP4C's): the listing ids in `farms` (shown as Products), `machineSpeed` (delivery rate) in
 * `store`, retired plot ids nowhere (null). Other ids keep their category.
 */
export function ap4UpgradeCategory(
  upgrade: Pick<UpgradeDefinition, 'id' | 'category'>,
): UpgradeDefinition['category'] | null {
  const limit = ap4UpgradeLimit(upgrade.id);
  if (limit === 0) return null;
  if (limit === 1) return 'farms';
  if (upgrade.id === 'machineSpeed') return 'store';
  return upgrade.category;
}
