/**
 * AP1 department prototype: one staffed tomato stand, its three local upgrades and the
 * active-demand settings of the AP1 engagement amendment (ENG-01–04).
 *
 * Everything that changes how the market plays is behind one engine feature gate
 * (`GameEngine` option `ap1`, read through `ap1Enabled`). With the gate off the market plays
 * exactly like the Flight Edition. Department levels only rise through gated purchases;
 * a save that bought them keeps their price and stand-size effects (see docs/ap1-department-engine.md).
 *
 * All numbers below are provisional balancing proposals, tuned with the headless engine
 * simulation in tests/engagement-sim.test.ts.
 */
import { GAME_CONFIG } from './gameConfig';
import { productById } from './products';
import { shelfStandSpot } from './standSpots';
import type { BulkKey, BulkMode } from './departmentEconomy';
import type { GameState, ProductId, Vec2 } from '../types';

/**
 * Departments of the AP2 economy (departmentEconomy.ts). AP1 has one: the tomato stand
 * (`Ap1DepartmentId`). The ids are shared, so AP1 consumers keep working on the wider union.
 */
export type DepartmentId =
  'tomato' | 'egg' | 'corn' | 'coffee' | 'berry' | 'garden' | 'bakery' | 'dairy';
export type Ap1DepartmentId = 'tomato';
export type DepartmentUpgrade = 'quality' | 'staff' | 'speed';
/** Which economy produced a view: the AP1 tomato prototype or the AP2 department economy. */
export type DepartmentEconomy = 'ap1' | 'ap2';

/** One bulk button of an upgrade (x1, x10, MAX), planned from the current state. */
export interface BulkPlanView {
  /** Levels the button buys now; 0 when nothing can be bought. */
  levels: number;
  /** Exact summed cost of those levels in whole dollars; 0 when nothing can be bought. */
  cost: number;
  /** At least one level and the whole sum affordable now. */
  available: boolean;
}

export interface DepartmentUpgradeView {
  kind: DepartmentUpgrade;
  level: number;
  /**
   * The level that cannot be passed now. AP1: the upgrade's maximum. AP2: the quality cap, the
   * seller places of the current stage or the speed levels open at the current stage.
   */
  maxLevel: number;
  /** Cost of the next single level (x1); null at `maxLevel`. */
  cost: number | null;
  /** x1 can be bought now: all engine gates including affordability. */
  available: boolean;
  reason?: string;
  /**
   * v2: the x1, x10 and MAX buttons, each planned exactly from the current state. AP1 offers
   * x1 only; its x10 and MAX entries always have zero levels.
   */
  bulk: Readonly<Record<BulkKey, BulkPlanView>>;
}

/** v2: one stand of a department. Sellers work at every stand of their department. */
export interface DepartmentStandView {
  productId: ProductId;
  /** Engine coordinates of the stand (layout-aware in AP2). */
  position: Vec2;
  /** Where the player stands to serve or help at this stand. */
  servicePosition: Vec2;
  salePrice: number;
  stock: number;
  stockCapacity: number;
  /** Paid sellers at this stand: the department's `staffCount`. */
  sellers: number;
  /** The player serves or helps here right now (at most one stand at a time). */
  playerServing: boolean;
  /** As `DepartmentView.waitingCustomers`, for this stand. */
  waitingCustomers: number;
  /** As `DepartmentView.activeServices`, for this stand. */
  activeServices: number;
  /**
   * AP3C: sellers working on a shopper right now (0 … `sellers`). Sellers without a slot, or
   * whose slot waits for stock, are idle. With `sellers`, the renderer can show working and
   * idle sellers; `waitingCustomers > 0` says shoppers wait for a free seller.
   */
  activeSellers: number;
  /** AP3C: service slots in seller order; slot n is worked by seller n while n < `sellers`. */
  slots: readonly StandSlotView[];
}

/**
 * One service slot at a stand (AP3C view, data only). A slot belongs to one shopper; it exists
 * while a seller or the player is assigned to it, and stays while it waits for stock.
 */
export interface StandSlotView {
  customerId: number;
  /** Items this service hands over: the shopper's remaining need when it started. */
  items: number;
  /** Share of the service done, 0–1. */
  progress: number;
  /** 0-based seller working this slot, or null when only the player serves it. */
  seller: number | null;
  /** The player serves this slot (no seller) or helps the seller on it. */
  player: boolean;
  /** Progress advances now: someone works on the slot and the stand has stock. */
  advancing: boolean;
}

/**
 * Department view, contract v2 (docs/AP2A_DEPARTMENT_ECONOMY.md §12). Every v1 field keeps its
 * meaning; for a department with several stands, the v1 stand fields describe the primary
 * stand and `waitingCustomers`/`activeServices` sum over all stands.
 */
export interface DepartmentView {
  id: DepartmentId;
  /** v2 */
  economy: DepartmentEconomy;
  /** Primary product (AP1: always the tomato). */
  productId: ProductId;
  /** Engine coordinates of the primary stand. */
  position: { x: number; y: number };
  /** Where the player stands to serve or help at the primary stand. */
  servicePosition: { x: number; y: number };
  qualityLevel: number;
  /** Paid sellers at each stand of the department (AP1: at the tomato stand). */
  staffCount: number;
  /** v2: paid sellers over all open stands, `staffCount × stands.length`. */
  totalSellers: number;
  speedLevel: number;
  developmentStage: number;
  nextStageQuality: number | null;
  /** Price of one primary item. */
  salePrice: number;
  /**
   * One seller's time for one shopper, as in v1. AP1 serves per shopper (any basket). AP2
   * serves per item, so this is the time for a reference shopper with two items,
   * `2 × itemServiceMs`; a shopper's real service takes `items × itemServiceMs`.
   */
  serviceDurationMs: number;
  /** v2: 'perShopper' (AP1) or 'perItem' (AP2). */
  serviceModel: 'perShopper' | 'perItem';
  /** v2: one seller's time per item (AP2); null in AP1. */
  itemServiceMs: number | null;
  /** v2: the player's own time per item while serving or helping (AP2); null in AP1. */
  personalItemMs: number | null;
  /** Seller places per stand at the current stage. */
  maxStaff: number;
  stock: number;
  stockCapacity: number;
  /**
   * Shoppers at the stand who still need goods and whose service is not advancing right now:
   * no slot yet, a slot the player left before the first hire, or no stock. Shoppers who were
   * fully served and only wait to walk to the checkout are not counted.
   */
  waitingCustomers: number;
  /** Services advancing right now (a seller or the player works on them and there is stock). */
  activeServices: number;
  /** v2: every open stand of the department, primary first. */
  stands: readonly DepartmentStandView[];
  upgrades: readonly DepartmentUpgradeView[];
}

/**
 * Result of a department purchase. A successful AP2 purchase also reports what it bought:
 * the levels, the exact cost debited and the milestones (quality levels) it crossed.
 */
export type DepartmentCommandResult =
  | { ok: true; levels?: number; cost?: number; milestones?: readonly number[] }
  | { ok: false; reason: string };

/** AP4E BAL-05: a value now and after an offer. Equal when the offer does not change it. */
export interface PreviewChange<T> {
  from: T;
  to: T;
}

/**
 * AP4E BAL-05: what a purchase button would buy, for `purchaseDepartmentUpgrade(…, quote)`.
 * Pass it back unchanged; the engine buys exactly these levels at exactly this cost or refuses.
 */
export interface DepartmentOfferQuote {
  id: DepartmentId;
  kind: DepartmentUpgrade;
  /** The upgrade's level when the quote was made. */
  fromLevel: number;
  levels: number;
  cost: number;
}

/**
 * AP4E BAL-05: why an offer cannot be bought now.
 * - `closed`: no stand of the department is open.
 * - `limit`: the upgrade is at the level that cannot be passed now. `unlockQuality` is the
 *   quality that opens more levels, or null when the upgrade is at its maximum.
 * - `money`: the offer costs `shortfall` dollars more than the market has.
 */
export type DepartmentOfferBlock =
  | { reason: 'closed' }
  | { reason: 'limit'; unlockQuality: number | null }
  | { reason: 'money'; shortfall: number };

/** AP4E BAL-05: the sale price of one product of the department, now and after the offer. */
export interface DepartmentProductPreview {
  productId: ProductId;
  /** The product's stand is open. A closed stand opens at the department's quality price. */
  open: boolean;
  /** Price of one item in whole dollars (what a shopper pays, `salePrice`). */
  price: PreviewChange<number>;
}

/**
 * AP4E BAL-05: the authoritative result of one purchase button (x1, x10 or MAX) of a department
 * upgrade, computed by the engine from the current state. The UI shows these values; it never
 * computes prices, levels or effects itself.
 *
 * The offer covers `levels` levels:
 * - x1 and x10: one or ten levels, fewer when `limit` comes first;
 * - MAX: as many levels as the money covers, up to `limit`; when the money covers none, the
 *   next single level (then `available` is false and `blocked` says how much is missing);
 * - 0 when the upgrade is closed or at its limit (`from` equals `to` everywhere).
 */
export interface DepartmentOfferPreview {
  id: DepartmentId;
  kind: DepartmentUpgrade;
  mode: BulkMode;
  levels: number;
  /** Exact summed cost of those levels in whole dollars. */
  cost: number;
  /** The purchase succeeds now: at least one level, every gate open, the cost affordable. */
  available: boolean;
  /** Why the purchase would fail; null when `available`. */
  blocked: DepartmentOfferBlock | null;
  /** The engine's text for `blocked` (the reason the purchase would return). */
  reason?: string;
  /** Pass to `purchaseDepartmentUpgrade` to buy exactly this offer; null when `levels` is 0. */
  quote: DepartmentOfferQuote | null;
  /** Level of the upgrade itself (quality, sellers per stand or speed). */
  level: PreviewChange<number>;
  /**
   * The level of this upgrade that cannot be passed (`DepartmentUpgradeView.maxLevel`). A
   * quality offer that crosses a milestone raises the other limits: see `sellerPlaces` and
   * `speedLevels`.
   */
  limit: PreviewChange<number>;
  /** The offer ends at `limit.to` (x10 or MAX stopped there, not at the money). */
  endsAtLimit: boolean;
  /** Development stage of the department. */
  stage: PreviewChange<number>;
  /** Quality milestones the offer crosses, in order; each develops the department once. */
  milestones: readonly number[];
  /** Quality of the next milestone; null past the last. */
  nextMilestone: PreviewChange<number | null>;
  /** Every product of the department, primary first, with its sale price. */
  products: readonly DepartmentProductPreview[];
  /** One seller's time per item at the department's stands. */
  itemServiceMs: PreviewChange<number>;
  /** Paid sellers per stand. */
  sellers: PreviewChange<number>;
  /** Seller places per stand: how many sellers can be hired (a save may keep more). */
  sellerPlaces: PreviewChange<number>;
  /** Speed levels open (the speed limit). */
  speedLevels: PreviewChange<number>;
  /** Stand space on top of the shelf rows, at every stand of the department. */
  extraStock: PreviewChange<number>;
}

/** One service slot. It belongs to one shopper; a shopper holds at most one slot. */
export interface DepartmentService {
  customerId: number;
  /** 0–1 of one service. Sellers and the player add to the same progress. */
  progress: number;
}

export interface DepartmentState {
  quality: number;
  /** Paid sellers. The player is not counted. */
  staff: number;
  speed: number;
  services: DepartmentService[];
}

/** AP1 department state. AP2 markets keep theirs in `GameState.ap2` (departmentEconomy.ts). */
export type DepartmentsState = Record<Ap1DepartmentId, DepartmentState>;

export interface EngineFeatures {
  /** AP1 department prototype and active demand; on in every AP2 market. */
  ap1: boolean;
  /** AP2 department economy (GameEngine option `economy: 'ap2'`). */
  economy?: 'ap2';
}

export const ap1Enabled = (state: Pick<GameState, 'features'>): boolean =>
  state.features?.ap1 === true;

/** AP1 departments; the AP2 list is `DEPARTMENT_IDS` in departmentEconomy.ts. */
export const AP1_DEPARTMENT_IDS: readonly Ap1DepartmentId[] = ['tomato'];

/** ENG-01/02/03: demand, checkout and assistance with the AP1 gate on. */
export const AP1_ENGAGEMENT = {
  /** Carts at the start (Flight Edition: 3). Customers in transit still hold a cart. */
  startCarts: 8,
  /** Extra carts with each store expansion, so demand grows with the market. */
  cartsPerExpansion: 2,
  /** Base arrival interval (Flight Edition: 5 s); marketing and rush hours still shorten it. */
  spawnIntervalMs: 2500,
  /** Shoppers who may head for one stand at once (Flight Edition: 3). */
  shoppersPerStand: 6,
  /**
   * Personal help at a staffed checkout: the player adds one personal service rate
   * (one shopper per this many ms) to the cashier's progress. Unstaffed checkout is unchanged.
   */
  checkoutAssistMs: 1500,
  /**
   * Extra items per helper trip (Flight Edition: 2 at the start). With twice the shoppers,
   * logistics would otherwise become the only lasting bottleneck.
   */
  helperExtraCapacity: 2,
} as const;

export interface DepartmentStage {
  /** Quality level that reaches this stage. */
  quality: number;
  maxStaff: number;
  /** Extra stand capacity on top of the shelf upgrades. */
  extraStock: number;
  /** Price step for reaching the stage. */
  priceStep: number;
}

export const DEPARTMENT_CONFIG = {
  tomato: {
    productId: 'tomato' as const,
    /** One seller's service time per shopper at speed level 1. */
    serviceMs: 7000,
    /** The player's own service time per shopper, alone or helping a seller. */
    personalServiceMs: 1500,
    /** Each speed level shortens service by this factor. */
    speedFactor: 1.12,
    stages: [
      { quality: 1, maxStaff: 2, extraStock: 0, priceStep: 1 },
      { quality: 10, maxStaff: 3, extraStock: 4, priceStep: 1.5 },
      { quality: 25, maxStaff: 4, extraStock: 8, priceStep: 1.5 },
      { quality: 50, maxStaff: 5, extraStock: 12, priceStep: 1.5 },
    ] as readonly DepartmentStage[],
    /** Each quality level adds this share of the base price, before stage steps. */
    qualityPricePerLevel: 0.1,
    upgrades: {
      quality: { maxLevel: 60, cost: 30, growth: 1.18 },
      staff: { maxLevel: 5, cost: 60, growth: 2.6 },
      speed: { maxLevel: 20, cost: 45, growth: 1.42 },
    } satisfies Record<DepartmentUpgrade, { maxLevel: number; cost: number; growth: number }>,
  },
} as const;

export const createDepartmentState = (): DepartmentState => ({
  quality: 1,
  staff: 0,
  speed: 1,
  services: [],
});

export const createDepartments = (): DepartmentsState => ({ tomato: createDepartmentState() });

/** Level of each upgrade kind; staff counts sellers from 0, quality and speed from 1. */
export const departmentLevel = (department: DepartmentState, kind: DepartmentUpgrade): number =>
  department[kind];

const minimumLevel = (kind: DepartmentUpgrade): number => (kind === 'staff' ? 0 : 1);

export function departmentStage(quality: number): number {
  const stages = DEPARTMENT_CONFIG.tomato.stages;
  let stage = 1;
  stages.forEach((entry, index) => {
    if (quality >= entry.quality) stage = index + 1;
  });
  return stage;
}

const stageInfo = (quality: number): DepartmentStage =>
  DEPARTMENT_CONFIG.tomato.stages[departmentStage(quality) - 1];

export const nextStageQuality = (quality: number): number | null =>
  DEPARTMENT_CONFIG.tomato.stages[departmentStage(quality)]?.quality ?? null;

export const departmentMaxStaff = (quality: number): number => stageInfo(quality).maxStaff;

export const departmentExtraStock = (department: DepartmentState): number =>
  stageInfo(department.quality).extraStock;

/** Price factor of the tomato stand's quality; 1 at quality 1, so default saves are unchanged. */
export function qualityPriceMultiplier(quality: number): number {
  const config = DEPARTMENT_CONFIG.tomato;
  const level = Math.max(1, Math.floor(quality));
  const steps = config.stages
    .slice(0, departmentStage(level))
    .reduce((product, stage) => product * stage.priceStep, 1);
  return (1 + config.qualityPricePerLevel * (level - 1)) * steps;
}

export const departmentServiceMs = (department: DepartmentState): number =>
  Math.round(
    DEPARTMENT_CONFIG.tomato.serviceMs /
      DEPARTMENT_CONFIG.tomato.speedFactor ** Math.max(0, department.speed - 1),
  );

export const departmentUpgradeCost = (
  department: DepartmentState,
  kind: DepartmentUpgrade,
): number | null => {
  const config = DEPARTMENT_CONFIG.tomato.upgrades[kind];
  const level = department[kind];
  if (level >= config.maxLevel) return null;
  return Math.ceil(config.cost * config.growth ** (level - minimumLevel(kind)));
};

/** Engine gates for one upgrade, affordability included. */
export function departmentUpgradeView(
  state: GameState,
  department: DepartmentState,
  kind: DepartmentUpgrade,
): DepartmentUpgradeView {
  const config = DEPARTMENT_CONFIG.tomato.upgrades[kind];
  const level = department[kind];
  const cost = departmentUpgradeCost(department, kind);
  let reason: string | undefined;
  if (cost === null) reason = 'Maximum level';
  else if (kind === 'staff' && level >= departmentMaxStaff(department.quality))
    reason = `Reach quality ${nextStageQuality(department.quality)} to hire more sellers`;
  else if (state.money < cost) reason = `Need $${cost - state.money} more`;
  const available = reason === undefined;
  return {
    kind,
    level,
    maxLevel: config.maxLevel,
    cost,
    available,
    ...(reason ? { reason } : {}),
    // AP1 sells one level at a time; x10 and MAX belong to the AP2 economy.
    bulk: {
      '1': { levels: cost === null ? 0 : 1, cost: cost ?? 0, available },
      '10': { levels: 0, cost: 0, available: false },
      max: { levels: 0, cost: 0, available: false },
    },
  };
}

export const departmentPosition = (): Vec2 => ({ ...productById('tomato')!.shelf });

export const departmentServicePosition = (): Vec2 => shelfStandSpot(productById('tomato')!);

/** The player serves or helps inside this circle around the service position. */
export const DEPARTMENT_SERVICE_RADIUS = GAME_CONFIG.interactionRadius;
