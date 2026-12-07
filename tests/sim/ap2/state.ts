/**
 * AP2A proposal state and its two engine hooks: the sale price and the accountant's trip.
 * This module imports no engine system, so tests can mock salePrice and accountantCapacity
 * with these functions without a module cycle.
 */
import type { GameState, ProductDefinition, ProductId } from '../../../src/game/types';
import {
  AP2_DEPARTMENTS,
  ROLLOUT_1_PRODUCTS,
  ap2Price,
  qualityFactor,
  type Ap2DepartmentDefinition,
  type Ap2DepartmentId,
  type Ap2DepartmentLevels,
} from './economy';

/** One service slot, as AP1's DepartmentService, plus the items it hands over. */
export interface Ap2Service {
  customerId: number;
  progress: number;
  /** Items the shopper still needed when the service started; sets its duration. */
  items: number;
}

export interface Ap2DepartmentState extends Ap2DepartmentLevels {
  open: boolean;
  services: Partial<Record<ProductId, Ap2Service[]>>;
}

export interface Ap2State {
  /** 1: tomato, egg and corn stands are departments. 2: every product, by family. */
  rollout: 1 | 2;
  departments: Record<Ap2DepartmentId, Ap2DepartmentState>;
}

export type Ap2GameState = GameState & { ap2?: Ap2State };

export const createAp2State = (rollout: 1 | 2): Ap2State => ({
  rollout,
  departments: Object.fromEntries(
    AP2_DEPARTMENTS.map((definition) => [
      definition.id,
      { quality: 1, staff: 0, speed: 1, open: false, services: {} },
    ]),
  ) as Record<Ap2DepartmentId, Ap2DepartmentState>,
});

/** Department stands of the market's rollout. */
export function standProducts(ap2: Ap2State): ProductId[] {
  return ap2.rollout === 1
    ? [...ROLLOUT_1_PRODUCTS]
    : AP2_DEPARTMENTS.flatMap((definition) => definition.products);
}

export function departmentForStand(
  ap2: Ap2State,
  product: ProductId,
): Ap2DepartmentDefinition | undefined {
  if (!standProducts(ap2).includes(product)) return undefined;
  return AP2_DEPARTMENTS.find((definition) => definition.products.includes(product));
}

/**
 * The AP2 sale price, or undefined outside AP2. Department stands sell at their quality price;
 * other products keep their base price. Premium brand never applies in AP2.
 */
export function ap2SalePrice(state: GameState, product: ProductDefinition): number | undefined {
  const ap2 = (state as Ap2GameState).ap2;
  if (!ap2) return undefined;
  const definition = departmentForStand(ap2, product.id);
  return definition
    ? ap2Price(product.id, ap2.departments[definition.id].quality)
    : product.sellingPrice;
}

/** Mean price factor of the open departments: the accountant's trip grows with prices. */
export function ap2AccountantCapacity(state: GameState): number | undefined {
  const ap2 = (state as Ap2GameState).ap2;
  if (!ap2) return undefined;
  const open = AP2_DEPARTMENTS.filter((definition) => ap2.departments[definition.id].open);
  const index = open.length
    ? open.reduce(
        (sum, definition) => sum + qualityFactor(ap2.departments[definition.id].quality),
        0,
      ) / open.length
    : 1;
  return Math.min(
    Number.MAX_SAFE_INTEGER,
    Math.floor(state.upgrades.accountant * 100 * Math.max(1, index)),
  );
}
