/**
 * AP2 department economy (docs/AP2A_DEPARTMENT_ECONOMY.md). Every product stand belongs to a
 * production family, its department. A department's quality sets the prices of its stands;
 * its sellers and service speed set how fast those stands serve. Premium brand has no effect
 * in an AP2 market.
 *
 * Only an AP2 market holds `state.ap2` (GameEngine option `economy: 'ap2'`, save version 3).
 * Flight Edition and AP1 states never do, and every state hook below answers `undefined` for
 * them, so their rules stay exactly as before. The numbers are the approved playtest values
 * (decisions D3–D8), not release values.
 *
 * This module imports only product data: the price path (upgrades.ts) and the accountant
 * (office.ts) read it without an import cycle.
 */
import { productById } from './products';
import { AP4_ECONOMY, AP4G_S7, s7Market, type S7State } from './ap4Economy';
import type { DepartmentId, DepartmentUpgrade } from './departments';
import type { GameState, ProductId } from '../types';

/** x1, x10 and MAX purchase buttons. */
export type BulkMode = 1 | 10 | 'max';
export const BULK_MODES: readonly BulkMode[] = [1, 10, 'max'];
/** Record key of a bulk mode in views: '1', '10' or 'max'. */
export type BulkKey = `${BulkMode}`;

/**
 * Curve revision stored in AP2 saves (`economyRevision`). Raise it whenever a curve below
 * changes; a save keeps its levels and plays on the curves of the build that loads it.
 */
export const ECONOMY_REVISION = 2;
/**
 * Revision 2 (AP3C, docs/AP3C_GROWING_DEMAND.md): growing demand, parking bays, baskets and
 * preference by stage, per-item scanning, checkout lanes 3 and 4. A revision-1 save loads and
 * plays on these rules; nothing is re-priced or refunded.
 */

export interface DepartmentDefinition {
  id: DepartmentId;
  name: string;
  /**
   * Stands of the department; the first is the primary product, whose base price sets the
   * upgrade costs. The department opens with the first of its stands to open.
   */
  products: readonly ProductId[];
  /** Sellers per stand that come with opening the department. */
  startingStaff: number;
}

/**
 * One department per production family: the farm product (primary, listed first) and what is
 * made from it. Rollout 2 covers all 15 existing products; tomatoes, eggs and corn, rollout 1,
 * stay three departments (decision D2). No product is added.
 */
export const DEPARTMENTS: readonly DepartmentDefinition[] = [
  { id: 'tomato', name: 'Tomatoes', products: ['tomato', 'tomatoPaste'], startingStaff: 0 },
  { id: 'egg', name: 'Eggs', products: ['egg'], startingStaff: 1 },
  { id: 'corn', name: 'Corn', products: ['corn', 'grilledCorn'], startingStaff: 1 },
  { id: 'coffee', name: 'Coffee', products: ['coffee', 'groundCoffee'], startingStaff: 1 },
  { id: 'berry', name: 'Berries', products: ['strawberry', 'jam'], startingStaff: 1 },
  { id: 'garden', name: 'Garden', products: ['carrot', 'carrotJuice'], startingStaff: 1 },
  { id: 'bakery', name: 'Bakery', products: ['wheat', 'bread'], startingStaff: 1 },
  { id: 'dairy', name: 'Dairy', products: ['milk', 'cheese'], startingStaff: 1 },
];

export const DEPARTMENT_IDS: readonly DepartmentId[] = DEPARTMENTS.map(({ id }) => id);

/** Every product stand that belongs to a department, in registry order. */
export const DEPARTMENT_STANDS: readonly ProductId[] = DEPARTMENTS.flatMap(
  ({ products }) => products,
);

export const AP2_CURVES = {
  /** Highest quality level; more milestones can be appended later. */
  maxQuality: 500,
  /** Quality levels that develop the department (stage 2, 3, …). */
  milestones: [10, 25, 50, 75, 100, 150, 200, 250, 300, 350, 400, 450, 500] as readonly number[],
  /** Each quality level adds this share of the product's base price … */
  pricePerLevel: 0.2,
  /** … and every milestone doubles the department's prices. */
  milestonePriceStep: 2,
  /** Quality level q → q+1 costs factor × primary base price × price factor(q) × growth^(q−1). */
  qualityCost: { factor: 6, growth: 1.012 },
  /**
   * Seller n+1 (with n sellers per stand) costs factor × primary base price × steps[n]. Each
   * place costs far more than the last (AP3C, §14): the third and fourth seller are real
   * decisions, not side purchases.
   */
  hireCost: { factor: 12, steps: [1, 5, 120, 2600] as readonly number[] },
  /** Speed level s → s+1 costs factor × primary base price × growth^(s−1). */
  speedCost: { factor: 9, growth: 1.26 },
  /**
   * Seller places per stand (AP3C, §14): two from the start, one more at each of these
   * quality milestones, at most `maxStaff`.
   */
  staffSlots: [25, 100] as readonly number[],
  maxStaff: 4,
  /**
   * Seller places before AP3C (stage + 1, at most 6). Sellers hired under that rule stay: a
   * save keeps up to this many sellers per stand, but none can be hired beyond `maxStaff`.
   */
  legacyMaxStaff: 6,
  /** Speed levels open per stage: 8 at stage 1, then 4 more with every milestone. */
  speedLevelsFirstStage: 8,
  speedLevelsPerStage: 4,
  /**
   * One seller's time per item at speed 1, and the fastest any speed level gets, per department
   * (AP3C, §14). Service is per item: a shopper who wants two eggs takes 6.4 s at speed 1.
   * Cheap early products are quick to hand over, later and dearer ones take longer: tomatoes
   * stay the fastest department at equal speed. The floor keeps a fully developed late stand
   * from combining its high price with an extreme item rate. Tomato, the first stand, is
   * where an automated market waits longest for its second seller (§14.4).
   */
  service: {
    tomato: { itemMs: 2600, minItemMs: 350 },
    egg: { itemMs: 3200, minItemMs: 400 },
    corn: { itemMs: 3500, minItemMs: 450 },
    coffee: { itemMs: 4000, minItemMs: 550 },
    berry: { itemMs: 4000, minItemMs: 550 },
    garden: { itemMs: 4400, minItemMs: 600 },
    bakery: { itemMs: 4800, minItemMs: 650 },
    dairy: { itemMs: 5200, minItemMs: 700 },
  } as Readonly<Record<DepartmentId, { readonly itemMs: number; readonly minItemMs: number }>>,
  /** Each speed level is this much faster, down to the department's floor. */
  speedStep: 1.045,
  /** The player's own time per item, alone or helping a seller (AP1: 1.5 s per two items). */
  personalItemMs: 750,
  /** Items of the reference shopper behind `DepartmentView.serviceDurationMs`. */
  referenceItems: 2,
  /** Each stage adds stand space for this many items, up to the maximum. */
  extraStockPerStage: 4,
  maxExtraStock: 24,
} as const;

export interface DepartmentLevels {
  quality: number;
  /** Paid sellers at each stand of the department; the player is not counted. */
  staff: number;
  speed: number;
}

/**
 * One service slot at one stand. It belongs to one shopper; a shopper holds at most one slot.
 * Sellers and the player add to the same progress (0–1 of the whole service).
 */
export interface StandService {
  customerId: number;
  progress: number;
  /** Items the shopper still needed when the service started; sets its duration. */
  items: number;
}

export interface Ap2DepartmentState extends DepartmentLevels {
  /** In-flight services per stand. */
  services: Partial<Record<ProductId, StandService[]>>;
}

export interface Ap2State {
  departments: Record<DepartmentId, Ap2DepartmentState>;
  /**
   * Booked sales: the revenue of every paid order booked at checkout 1, checkout 2 or the
   * drive-through, tips included (the income meter's definition, IncomeMeter.ts). It rises once
   * per successful booking in `EconomySystem.deposit` and never through goal, chapter or
   * contract rewards, cash pickups or any other money movement. AP2 sales goals read it.
   * Saved; an AP2 test save from before this counter loads with 0 (SaveSystem.ts).
   */
  bookedSales: number;
  /** AP3C: checkout lanes bought beyond the second checkout (lanes 3 and 4), 0–2. Saved. */
  checkoutLanes: number;
  /**
   * AP3C: arrivals since the market opened. `arrived` found a bay and became a visitor;
   * `missed` found none and drove past, booking nothing. Saved; a revision-1 save starts at 0.
   */
  demand: { arrived: number; missed: number };
}

export const createAp2DepartmentState = (): Ap2DepartmentState => ({
  quality: 1,
  staff: 0,
  speed: 1,
  services: {},
});

export const createAp2State = (): Ap2State => ({
  departments: Object.fromEntries(
    DEPARTMENT_IDS.map((id) => [id, createAp2DepartmentState()]),
  ) as Record<DepartmentId, Ap2DepartmentState>,
  bookedSales: 0,
  checkoutLanes: 0,
  demand: { arrived: 0, missed: 0 },
});

export const isDepartmentId = (value: unknown): value is DepartmentId =>
  DEPARTMENT_IDS.includes(value as DepartmentId);

export const departmentDefinition = (id: DepartmentId): DepartmentDefinition =>
  DEPARTMENTS.find((entry) => entry.id === id)!;

/** The department a product stand belongs to; undefined for a self-service product. */
export const departmentOfProduct = (product: ProductId): DepartmentDefinition | undefined =>
  DEPARTMENTS.find((entry) => entry.products.includes(product));

/**
 * A product's base sale price at quality 1. AP4G-C2: an S7 market's base is ×1.1, rounded to
 * whole dollars (`priceFactor`), and every price that follows the base follows it.
 */
const basePrice = (product: ProductId, priceFactor = 1): number => {
  const base = productById(product)!.sellingPrice;
  return priceFactor === 1 ? base : Math.round(base * priceFactor);
};
const primaryPrice = (definition: DepartmentDefinition, priceFactor = 1): number =>
  basePrice(definition.products[0], priceFactor);

/** Lowest level of each upgrade: sellers count from 0, quality and speed from 1. */
export const minimumLevel = (kind: DepartmentUpgrade): number => (kind === 'staff' ? 0 : 1);

/** Stage 1 at quality 1; every milestone reached adds one. */
export const stageOf = (quality: number): number =>
  1 + AP2_CURVES.milestones.filter((milestone) => quality >= milestone).length;

export const nextMilestone = (quality: number): number | null =>
  AP2_CURVES.milestones.find((milestone) => milestone > quality) ?? null;

/** Milestones passed when quality rises from `from` to `to`, in order. */
export const milestonesCrossed = (from: number, to: number): number[] =>
  AP2_CURVES.milestones.filter((milestone) => milestone > from && milestone <= to);

/** Price factor of a quality level: linear within a stage, doubled by every milestone. */
export const qualityFactor = (quality: number): number =>
  (1 + AP2_CURVES.pricePerLevel * (quality - 1)) *
  AP2_CURVES.milestonePriceStep ** (stageOf(quality) - 1);

/** Sale price of one item: whole dollars, the base price at quality 1. */
export const ap2Price = (product: ProductId, quality: number, priceFactor = 1): number =>
  Math.round(basePrice(product, priceFactor) * qualityFactor(quality));

/** Seller places per stand: two, plus one at each staff milestone reached (AP3C, §14). */
export const maxStaff = (quality: number): number =>
  Math.min(
    AP2_CURVES.maxStaff,
    2 + AP2_CURVES.staffSlots.filter((milestone) => quality >= milestone).length,
  );

/**
 * Sellers a save may keep per stand: the places of today's rule, or of the rule before AP3C
 * (stage + 1, at most 6) for sellers hired under it. Loading never removes a hired seller.
 */
export const keptStaff = (quality: number): number =>
  Math.max(maxStaff(quality), Math.min(AP2_CURVES.legacyMaxStaff, stageOf(quality) + 1));

/** Speed levels open at this quality. */
export const maxSpeed = (quality: number): number =>
  AP2_CURVES.speedLevelsFirstStage + AP2_CURVES.speedLevelsPerStage * (stageOf(quality) - 1);

/** Stand space on top of the shelf rows, for every stand of the department. */
export const extraStock = (quality: number): number =>
  Math.min(AP2_CURVES.maxExtraStock, AP2_CURVES.extraStockPerStage * (stageOf(quality) - 1));

/** One seller's time per item at a department's stands at this speed level (AP3C, §14). */
export const departmentItemMs = (department: DepartmentId, speed: number): number => {
  const { itemMs, minItemMs } = AP2_CURVES.service[department];
  return Math.max(minItemMs, Math.round(itemMs / AP2_CURVES.speedStep ** Math.max(0, speed - 1)));
};

/** The level that cannot be passed now: quality cap, seller places or open speed levels. */
export function upgradeGate(levels: DepartmentLevels, kind: DepartmentUpgrade): number {
  if (kind === 'quality') return AP2_CURVES.maxQuality;
  return kind === 'staff' ? maxStaff(levels.quality) : maxSpeed(levels.quality);
}

/** Price step of seller `sellers + 1`; past the table (never sold) it keeps growing. */
const hireStep = (sellers: number): number => {
  const { steps } = AP2_CURVES.hireCost;
  const last = steps.length - 1;
  return sellers <= last ? steps[sellers] : steps[last] * 25 ** (sellers - last);
};

/**
 * The department prices of a market. AP2 and AP4 differ only in the seller price factor
 * (AP4E BAL-02); quality and speed cost the same in both. AP4G-C2: an S7 market hires at 48 and
 * prices every department level from its ×1.1 base (`priceFactor`).
 */
export interface DepartmentPricing {
  hireFactor: number;
  /** Factor on the base sale price (1 outside S7); level costs follow the new base. */
  priceFactor?: number;
}
export const AP2_PRICING: DepartmentPricing = { hireFactor: AP2_CURVES.hireCost.factor };
export const AP4_PRICING: DepartmentPricing = {
  get hireFactor() {
    return AP4_ECONOMY.staff.hireFactor;
  },
};
export const S7_PRICING: DepartmentPricing = {
  hireFactor: AP4G_S7.staff.hireFactor,
  priceFactor: AP4G_S7.priceFactor,
};
/**
 * The department prices of this market: AP4 markets (`state.supply`) hire at AP4 prices, an AP4
 * market on layout 9 at S7's.
 */
export const departmentPricing = (state: Pick<GameState, 'supply'> & S7State): DepartmentPricing =>
  s7Market(state) ? S7_PRICING : state.supply ? AP4_PRICING : AP2_PRICING;
/** The base sale price factor of a market: 1.1 in S7, else 1. */
export const salePriceFactor = (state: S7State): number =>
  s7Market(state) ? AP4G_S7.priceFactor : 1;

/** Cost of the level after `level`. Whole dollars. */
export function levelCost(
  definition: DepartmentDefinition,
  kind: DepartmentUpgrade,
  level: number,
  pricing: DepartmentPricing = AP2_PRICING,
): number {
  const base = primaryPrice(definition, pricing.priceFactor);
  const raw =
    kind === 'quality'
      ? AP2_CURVES.qualityCost.factor *
        base *
        qualityFactor(level) *
        AP2_CURVES.qualityCost.growth ** (level - 1)
      : kind === 'staff'
        ? pricing.hireFactor * base * hireStep(level)
        : AP2_CURVES.speedCost.factor * base * AP2_CURVES.speedCost.growth ** (level - 1);
  return Math.ceil(raw);
}

export interface BulkPlan {
  /** Levels this button buys; 0 when nothing can be bought. */
  levels: number;
  /** Exact summed cost of those levels; 0 when nothing can be bought. */
  cost: number;
  /** The plan ends at the gate (quality cap, seller places or open speed levels). */
  gated: boolean;
}

/**
 * Exact cost of a bulk purchase. x1 and x10 buy that many levels, fewer when the gate comes
 * first; they can be bought only when the whole sum is affordable. MAX buys as many levels as
 * `money` covers, up to the gate. Milestones are not gates: a purchase may cross them, and the
 * department develops once for every milestone crossed. The sum never leaves the safe
 * integers, so the ledger can debit it in one step.
 */
export function planBulk(
  definition: DepartmentDefinition,
  levels: DepartmentLevels,
  kind: DepartmentUpgrade,
  mode: BulkMode,
  money: number,
  pricing: DepartmentPricing = AP2_PRICING,
): BulkPlan {
  return mode === 'max'
    ? plan(definition, levels, kind, Infinity, money, pricing)
    : plan(definition, levels, kind, mode, Infinity, pricing);
}

/**
 * Exact cost of the next `count` levels, fewer when the gate comes first; money aside (AP4E
 * BAL-05: a quote buys exactly the levels it shows).
 */
export const planLevels = (
  definition: DepartmentDefinition,
  levels: DepartmentLevels,
  kind: DepartmentUpgrade,
  count: number,
  pricing: DepartmentPricing = AP2_PRICING,
): BulkPlan => plan(definition, levels, kind, count, Infinity, pricing);

function plan(
  definition: DepartmentDefinition,
  levels: DepartmentLevels,
  kind: DepartmentUpgrade,
  wanted: number,
  budget: number,
  pricing: DepartmentPricing,
): BulkPlan {
  const gate = upgradeGate(levels, kind);
  let level = levels[kind];
  let cost = 0;
  let bought = 0;
  while (bought < wanted && level < gate) {
    const next = levelCost(definition, kind, level, pricing);
    if (!Number.isSafeInteger(cost + next)) break;
    if (cost + next > budget) break;
    cost += next;
    level += 1;
    bought += 1;
  }
  return { levels: bought, cost, gated: level >= gate };
}

/** A plan can be bought: at least one level and the whole sum affordable. */
export const bulkAvailable = (plan: BulkPlan, money: number): boolean =>
  plan.levels > 0 && Number.isSafeInteger(plan.cost) && plan.cost <= money;

// --- State hooks. Each answers undefined outside an AP2 market. -------------------------------

/** AP2 market state, or undefined for Flight Edition and AP1 markets. */
export const ap2Market = (state: Pick<GameState, 'ap2'>): Ap2State | undefined => state.ap2;

/** Booked sales of an AP2 market (`Ap2State.bookedSales`); 0 outside AP2. */
export const ap2BookedSales = (state: Pick<GameState, 'ap2'>): number =>
  state.ap2?.bookedSales ?? 0;

/** A department is open once one of its stands is open. */
export const departmentOpen = (
  state: Pick<GameState, 'unlockedProducts'>,
  definition: DepartmentDefinition,
): boolean => definition.products.some((product) => state.unlockedProducts.includes(product));

/** Sellers bring their stand to life: an AP2 department stand is staffed, not self-service. */
export const ap2StaffedStand = (state: Pick<GameState, 'ap2'>, product: ProductId): boolean =>
  Boolean(state.ap2 && departmentOfProduct(product));

/**
 * AP2 sale price, or undefined outside AP2. Department stands sell at their department's
 * quality price; other products at their base price. Premium brand never applies.
 */
export function ap2SalePrice(
  state: Pick<GameState, 'ap2'> & S7State,
  product: ProductId,
): number | undefined {
  const market = state.ap2;
  if (!market) return undefined;
  const definition = departmentOfProduct(product);
  const factor = salePriceFactor(state);
  return definition
    ? ap2Price(product, market.departments[definition.id].quality, factor)
    : basePrice(product, factor);
}

/** Extra stand space of a product in AP2, or undefined outside AP2. */
export function ap2ExtraStock(
  state: Pick<GameState, 'ap2'>,
  product: ProductId,
): number | undefined {
  const market = state.ap2;
  if (!market) return undefined;
  const definition = departmentOfProduct(product);
  return definition ? extraStock(market.departments[definition.id].quality) : 0;
}

/**
 * Price level for the accountant's trip in AP2, or undefined outside AP2: the highest price
 * factor among open departments, at least 1. Quality never falls and a newly opened
 * department starts at factor 1, so the trip never shrinks when a department opens.
 */
export function ap2AccountantFactor(
  state: Pick<GameState, 'ap2' | 'unlockedProducts'>,
): number | undefined {
  const market = state.ap2;
  if (!market) return undefined;
  return DEPARTMENTS.filter((definition) => departmentOpen(state, definition)).reduce(
    (highest, definition) =>
      Math.max(highest, qualityFactor(market.departments[definition.id].quality)),
    1,
  );
}

/**
 * Opens departments whose first stand opened: each brings its starting sellers. Idempotent;
 * runs with every upgrade effect and on load.
 */
export function syncAp2Departments(state: Pick<GameState, 'ap2' | 'unlockedProducts'>): void {
  const market = state.ap2;
  if (!market) return;
  for (const definition of DEPARTMENTS) {
    if (!departmentOpen(state, definition)) continue;
    const department = market.departments[definition.id];
    department.staff = Math.max(
      department.staff,
      Math.min(definition.startingStaff, maxStaff(department.quality)),
    );
  }
}
