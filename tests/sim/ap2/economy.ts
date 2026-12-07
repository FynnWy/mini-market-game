/**
 * AP2A proposal (docs/AP2A_DEPARTMENT_ECONOMY.md): department progression without Premium
 * brand, as plain data and pure functions.
 *
 * Test-side only until the coordinator approves the contract. The implementation moves this
 * module, unchanged in substance, to src/game/data/departments.ts. Every number here is a
 * proposal measured in tests/ap2-economy-sim.test.ts, not a release value.
 */
import { productById } from '../../../src/game/data/products';
import type { ProductId } from '../../../src/game/types';

export type Ap2DepartmentId =
  'tomato' | 'egg' | 'corn' | 'coffee' | 'berry' | 'garden' | 'bakery' | 'dairy';
export type Ap2Upgrade = 'quality' | 'staff' | 'speed';
/** x1, x10 and MAX purchase buttons. */
export type BulkMode = 1 | 10 | 'max';

export interface Ap2DepartmentDefinition {
  id: Ap2DepartmentId;
  name: string;
  /** Stands of the department. The first is the primary product: it opens the department. */
  products: readonly ProductId[];
  /** Sellers that come with the purchase that opens the department. */
  startingStaff: number;
  /** 1: first implementation step (PROG-04). 2: later rollout of the existing products. */
  rollout: 1 | 2;
}

/**
 * One department per production family: the raw product and what is made from it. Tomatoes,
 * eggs and corn stay three departments (decision D2 in the contract). The processed members
 * (tomato can, grilled corn) join their family in rollout 2, with the other families.
 */
export const AP2_DEPARTMENTS: readonly Ap2DepartmentDefinition[] = [
  {
    id: 'tomato',
    name: 'Tomatoes',
    products: ['tomato', 'tomatoPaste'],
    startingStaff: 0,
    rollout: 1,
  },
  { id: 'egg', name: 'Eggs', products: ['egg'], startingStaff: 1, rollout: 1 },
  { id: 'corn', name: 'Corn', products: ['corn', 'grilledCorn'], startingStaff: 1, rollout: 1 },
  {
    id: 'coffee',
    name: 'Coffee',
    products: ['coffee', 'groundCoffee'],
    startingStaff: 1,
    rollout: 2,
  },
  { id: 'berry', name: 'Berries', products: ['strawberry', 'jam'], startingStaff: 1, rollout: 2 },
  {
    id: 'garden',
    name: 'Garden',
    products: ['carrot', 'carrotJuice'],
    startingStaff: 1,
    rollout: 2,
  },
  { id: 'bakery', name: 'Bakery', products: ['wheat', 'bread'], startingStaff: 1, rollout: 2 },
  { id: 'dairy', name: 'Dairy', products: ['milk', 'cheese'], startingStaff: 1, rollout: 2 },
];

/** Products that are department stands in a rollout; rollout 1 is tomato, egg and corn only. */
export const ROLLOUT_1_PRODUCTS: readonly ProductId[] = ['tomato', 'egg', 'corn'];

export const AP2_CURVES = {
  /** Highest quality level in this proposal; more milestones can be appended later. */
  maxQuality: 500,
  /** Quality levels that develop the department (stage 2, 3, …). */
  milestones: [10, 25, 50, 75, 100, 150, 200, 250, 300, 350, 400, 450, 500] as readonly number[],
  /** Each quality level adds this share of the product's base price … */
  pricePerLevel: 0.2,
  /** … and every milestone doubles the department's prices. */
  milestonePriceStep: 2,
  /** Quality level q → q+1 costs factor × current primary price × growth^(q−1). */
  qualityCost: { factor: 6, growth: 1.01 },
  /** Seller n costs factor × primary base price × growth^(n−1). */
  hireCost: { factor: 12, growth: 5 },
  /** Speed level s → s+1 costs factor × primary base price × growth^(s−1). */
  speedCost: { factor: 9, growth: 1.26 },
  /** Seller places: stage + 1, at most this many. */
  maxStaff: 6,
  /** Speed levels open per stage: 8 at stage 1, then 4 more with every milestone. */
  speedLevelsFirstStage: 8,
  speedLevelsPerStage: 4,
  /**
   * One seller's time per item at speed 1: a shopper who wants two items takes 7 s, as the
   * AP1 tomato stand. Bigger baskets take longer. Each speed level is this much faster.
   */
  itemServiceMs: 3500,
  speedStep: 1.045,
  minItemServiceMs: 250,
  /** The player's own time per item, alone or helping a seller (AP1: 1.5 s for two). */
  personalItemMs: 750,
  /** Each stage adds stand space for this many items, up to the maximum. */
  extraStockPerStage: 4,
  maxExtraStock: 24,
} as const;

export interface Ap2DepartmentLevels {
  quality: number;
  /** Paid sellers; the player is not counted. */
  staff: number;
  speed: number;
}

export const departmentDefinition = (id: Ap2DepartmentId): Ap2DepartmentDefinition =>
  AP2_DEPARTMENTS.find((entry) => entry.id === id)!;

export const departmentOf = (product: ProductId): Ap2DepartmentDefinition | undefined =>
  AP2_DEPARTMENTS.find((entry) => entry.products.includes(product));

const basePrice = (product: ProductId): number => productById(product)!.sellingPrice;
const primaryPrice = (definition: Ap2DepartmentDefinition): number =>
  basePrice(definition.products[0]);

/** Stage 1 at quality 1; every milestone reached adds one. */
export const stageOf = (quality: number): number =>
  1 + AP2_CURVES.milestones.filter((milestone) => quality >= milestone).length;

export const nextMilestone = (quality: number): number | null =>
  AP2_CURVES.milestones.find((milestone) => milestone > quality) ?? null;

/** Price factor of a quality level: linear within a stage, doubled by every milestone. */
export const qualityFactor = (quality: number): number =>
  (1 + AP2_CURVES.pricePerLevel * (quality - 1)) *
  AP2_CURVES.milestonePriceStep ** (stageOf(quality) - 1);

/** Sale price of one item: whole dollars, the base price at quality 1. */
export const ap2Price = (product: ProductId, quality: number): number =>
  Math.round(basePrice(product) * qualityFactor(quality));

export const maxStaff = (quality: number): number =>
  Math.min(AP2_CURVES.maxStaff, stageOf(quality) + 1);

export const maxSpeed = (quality: number): number =>
  AP2_CURVES.speedLevelsFirstStage + AP2_CURVES.speedLevelsPerStage * (stageOf(quality) - 1);

export const extraStock = (quality: number): number =>
  Math.min(AP2_CURVES.maxExtraStock, AP2_CURVES.extraStockPerStage * (stageOf(quality) - 1));

/** One seller's time per item at this speed level. */
export const itemServiceMs = (speed: number): number =>
  Math.max(
    AP2_CURVES.minItemServiceMs,
    Math.round(AP2_CURVES.itemServiceMs / AP2_CURVES.speedStep ** Math.max(0, speed - 1)),
  );

/** The level after the last one that can be bought now: quality cap, seller places, speed levels. */
export function upgradeGate(levels: Ap2DepartmentLevels, kind: Ap2Upgrade): number {
  if (kind === 'quality') return AP2_CURVES.maxQuality;
  return kind === 'staff' ? maxStaff(levels.quality) : maxSpeed(levels.quality);
}

/** Cost of the next single level, or null at the gate. Whole dollars, always a safe integer. */
export function levelCost(
  definition: Ap2DepartmentDefinition,
  kind: Ap2Upgrade,
  level: number,
): number {
  const base = primaryPrice(definition);
  const raw =
    kind === 'quality'
      ? AP2_CURVES.qualityCost.factor *
        base *
        qualityFactor(level) *
        AP2_CURVES.qualityCost.growth ** (level - 1)
      : kind === 'staff'
        ? AP2_CURVES.hireCost.factor * base * AP2_CURVES.hireCost.growth ** level
        : AP2_CURVES.speedCost.factor * base * AP2_CURVES.speedCost.growth ** (level - 1);
  return Math.ceil(raw);
}

export interface BulkPlan {
  /** Levels bought by this button; 0 when nothing can be bought. */
  levels: number;
  /** Exact summed cost of those levels. */
  cost: number;
  /** The plan stopped at a gate (cap, seller places or open speed levels). */
  gated: boolean;
}

/**
 * Exact cost of a bulk purchase. x1 and x10 buy that many levels, fewer when a gate comes
 * first; they are offered only when the whole amount is affordable. MAX buys as many levels as
 * the money covers, up to the gate. Milestones are not gates: a purchase may cross them, and
 * the department develops once for every milestone crossed. The sum never leaves the safe
 * integers; the ledger debits it in one step.
 */
export function planBulk(
  definition: Ap2DepartmentDefinition,
  levels: Ap2DepartmentLevels,
  kind: Ap2Upgrade,
  mode: BulkMode,
  money: number,
): BulkPlan {
  const gate = upgradeGate(levels, kind);
  const wanted = mode === 'max' ? Infinity : mode;
  let level = levels[kind];
  let cost = 0;
  let bought = 0;
  while (bought < wanted && level < gate) {
    const next = levelCost(definition, kind, level);
    if (!Number.isSafeInteger(cost + next)) break;
    if (mode === 'max' && cost + next > money) break;
    cost += next;
    level += 1;
    bought += 1;
  }
  return { levels: bought, cost, gated: level >= gate };
}

/** A bulk purchase can be made: at least one level and the whole sum affordable. */
export const bulkAvailable = (plan: BulkPlan, money: number): boolean =>
  plan.levels > 0 && plan.cost <= money;
