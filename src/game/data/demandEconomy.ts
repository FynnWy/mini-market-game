/**
 * AP3C growing customer demand (docs/AP3C_GROWING_DEMAND.md), AP2 markets only.
 *
 * - Demand: arrivals per minute grow with store development and marketing (§4.2).
 * - Visitors: every visitor holds one parking bay, and bays are the cart capacity (§4.3). An
 *   arrival that finds no free bay drives past: it is counted as missed demand, nothing is
 *   booked and nobody queues outside.
 * - Stands: shoppers prefer developed departments, and baskets grow with stages (§4.4).
 * - Checkout: scanning time per item, the belt rule, lanes with next-customer spots and up to
 *   four lanes (§4.5); the player's help at a staffed lane (§4.6).
 *
 * Flight Edition and AP1 states have no `ap2` field and never reach these rules. All numbers are
 * playtest values (decision D6), calibrated with tests/ap2-economy-sim.test.ts.
 */
import { DEPARTMENTS, departmentOfProduct, departmentOpen, stageOf } from './departmentEconomy';
import { s7Stage, type S7State } from './ap4Economy';
import { PRODUCTS } from './products';
import type { GameState, ItemCounts, ProductId, Vec2 } from '../types';

export const AP3C_CURVES = {
  demand: {
    /** Arrivals per minute of a new store (above what its first carts can serve). */
    base: 20,
    /** Each marketing level adds this share of the base … */
    perMarketing: 0.06,
    /** … each store expansion this share … */
    perExpansion: 0.08,
    /** … and each department stage above 1 this share (summed over open departments). */
    perStage: 0.004,
  },
  /**
   * Store capacity on the AP2 income scale (§5, decision D4). A level's price is this many
   * minutes of `incomeByLevel` at the player level that unlocks it, and never below its Flight
   * Edition price. Prices are fixed per level: they never read the market's income or balance.
   * `incomeByLevel`: income per minute of the AP2 bot run (rewards claimed) when it reached
   * each player level (tests/ap2-economy-sim.test.ts); interpolated geometrically.
   */
  capacityPrice: {
    minutes: 0.5,
    laneMinutes: 1.5,
    incomeByLevel: [
      [1, 100],
      [4, 200],
      [6, 480],
      [10, 3_600],
      [16, 77_000],
      [27, 2_100_000],
      [44, 19_000_000],
      [80, 180_000_000],
      [130, 1_100_000_000],
    ] as ReadonlyArray<readonly [number, number]>,
  },
  /**
   * Visitor capacity V (§4.3): bays before any cart level, and bays each expansion adds; cart
   * levels add one bay each, up to `GAME_CONFIG.customerMax`.
   */
  bays: { start: 8, perExpansion: 3 },
  /** Arrivals and drive-pasts counted for the demand view (game time). */
  windowMs: 60_000,
  /**
   * Bottleneck indicator (§4.8), measured over `windowMs` every `sampleMs`. A stage is saturated
   * when this share of the visitors in the store waits for it and its servers work at least
   * `busy` of the time; parking when `missed` of the cars drove past; demand when `freeBays`
   * of the bays stayed free.
   */
  bottleneck: {
    sampleMs: 500,
    waiting: 0.15,
    busy: 0.8,
    supplyWaiting: 0.05,
    missed: 0.05,
    freeBays: 0.1,
  },
  checkout: {
    /** A staffed lane at cashier level 1: per order plus per item (4 items: 4.5 s). */
    orderMs: 1500,
    itemMs: 750,
    /** The player alone at an unstaffed lane (4 items: 1.0 s, as before). */
    personalOrderMs: 400,
    personalItemMs: 150,
    /**
     * The player's help at a staffed lane works as a second register on the same order: its
     * time (4 items: 1.5 s, the AP1 assist) is never slower than the lane's cashier.
     */
    assistOrderMs: 600,
    assistItemMs: 225,
    /**
     * Belt rule: the cashier starts the next basket while its shopper is within this distance
     * of the paying spot; the order completes once the shopper stands there.
     */
    beltRadius: 45,
    /**
     * Lanes 2–4 take the snake's next shopper once it is within this distance of the snake's
     * head (four queue slots), standing or still stepping up.
     */
    dispatchRadius: 152,
    /**
     * The snake's head lets the next shopper pass when its own walk to the head is longer than
     * the next one's by more than this.
     */
    passMargin: 40,
    /** Lanes 3 and 4 open after the second checkout and the last expansion. */
    extraLanesAfterExpansion: 4,
    maxExtraLanes: 2,
    /** Lanes 3 and 4: player level; their price follows `capacityPrice` (lane minutes). */
    extraLaneLevel: [40, 60],
  },
  basket: {
    /** Total items in one basket. */
    maxItems: 12,
    /**
     * Items at the first stand: `firstStandBase` + expansions + one per `stagesPerItem` stages,
     * at most …
     */
    firstStandBase: 2,
    firstStandMax: 8,
    stagesPerItem: 4,
    /** Chance of a second stand: base + (mean stage − 1) × perStage, at most max. */
    secondBase: 1 / 3,
    secondPerStage: 1 / 30,
    secondMax: 2 / 3,
    /** Items at the second stand: 2 + one per `stagesPerItem` stages of its department. */
    secondItems: 2,
  },
  /** First-stand weight: 1 + perStage × (stage − 1). */
  preferencePerStage: 0.25,
} as const;

/** Golden-ratio sequence: a deterministic, evenly spread fraction for shopper `id`. */
export const shopperFraction = (id: number, salt = 0): number => {
  const value = (id + salt) * 0.6180339887498949;
  return value - Math.floor(value);
};

/**
 * AP2 income scale (§5): typical income per minute at a player level, geometric between the
 * calibrated levels and continued with the last slope beyond them.
 */
export function incomeScale(playerLevel: number): number {
  const table = AP3C_CURVES.capacityPrice.incomeByLevel;
  const level = Math.max(table[0][0], playerLevel);
  let index = table.findIndex(([at]) => at >= level);
  if (index <= 0) index = index === 0 ? 1 : table.length - 1;
  const [l0, i0] = table[index - 1];
  const [l1, i1] = table[index];
  return i0 * (i1 / i0) ** ((level - l0) / (l1 - l0));
}

/** Price of lane 3 (`index` 0) or lane 4 (`index` 1): lane minutes at its player level. */
export const extraLaneCost = (index: number): number =>
  Math.round(
    AP3C_CURVES.capacityPrice.laneMinutes *
      incomeScale(AP3C_CURVES.checkout.extraLaneLevel[index] ?? 1),
  );

/**
 * The market's curve values: AP3C's, with the S7 stage an AP4 market on layout 9 has reached
 * (ap4Economy.ts `AP4G_S7`). Every other market, and an S7 market before expansion 1, reads
 * AP3C's values unchanged.
 */
type StagedState = S7State & Pick<GameState, 'upgrades'>;
const stageOfMarket = s7Stage;
export const basketCurves = (state: StagedState) => ({
  ...AP3C_CURVES.basket,
  ...stageOfMarket(state)?.basket,
});
export const bayCurves = (state: StagedState) => ({
  ...AP3C_CURVES.bays,
  ...stageOfMarket(state)?.bays,
});
export const checkoutCurves = (state: StagedState) => ({
  ...AP3C_CURVES.checkout,
  ...stageOfMarket(state)?.checkout,
});
export const demandBase = (state: StagedState): number =>
  stageOfMarket(state)?.demandBase ?? AP3C_CURVES.demand.base;
/** The checkout times a lane uses (`laneScanMs`, `personalScanMs`, `assistScanMs`). */
export type CheckoutCurves = ReturnType<typeof checkoutCurves>;

/** Stages of the visitor chain, upstream first (§4.1). */
export type DemandStage = 'demand' | 'parking' | 'supply' | 'stands' | 'checkout';

/**
 * Demand and bottleneck view (AP3C §4.8), read-only and data only: it changes nothing in the
 * game. Rates and shares are measured over the last `measuredMs` of game time (at most one
 * minute; a loaded save starts a fresh window).
 */
export interface DemandView {
  /** Demand D now, arrivals per minute (rush included). */
  demandPerMinute: number;
  /** Cars that parked and cars that drove past, per minute, measured. */
  arrivalsPerMinute: number;
  missedPerMinute: number;
  /**
   * AP3C-C: the drive-pasts split by reason (they add up to `missedPerMinute`). The parking
   * stage below counts both, as in the measured runs.
   */
  missedPerMinuteBy: Record<MissReason, number>;
  measuredMs: number;
  /** Since the market started (saved). */
  totals: { arrived: number; missed: number };
  /** Bays in use (= visitors), bays bought (= carts), and the lot's size. */
  bays: { used: number; total: number; max: number };
  /** Open checkout lanes (1–4) and the most a market can open. */
  lanes: { open: number; max: number };
  /** The most downstream saturated stage, or null while nothing is saturated. */
  limitingStage: DemandStage | null;
  stages: {
    /**
     * Share of visitors in a lane's line (standing or stepping up); lanes busy scanning or with
     * a line stepping up to them (busy lane time / open lane time).
     */
    checkout: { waiting: number; busy: number; saturated: boolean };
    /** Share of visitors waiting behind a served shopper; sellers working at stands with demand. */
    stands: { waiting: number; busy: number; saturated: boolean };
    /** Share of visitors waiting at an empty stand. */
    supply: { waiting: number; saturated: boolean };
    /** Share of arriving cars that drove past. */
    parking: { missed: number; saturated: boolean };
    /** Share of bays that stayed free (arriving and leaving shoppers hold theirs). */
    demand: { freeBays: number; saturated: boolean };
  };
}

/**
 * AP3C-C: why a car drove past. `parking`: every open bay was taken. `stands`: a bay was free,
 * but every open stand already had as many shoppers as it takes (`shoppersPerStand`).
 */
export type MissReason = 'parking' | 'stands';

/**
 * AP3C-C parking view, read-only (GameEngine.getParkingView). A visit is one car and its
 * shopper: `visitId` is the shopper's `CustomerData.id`, unique within a session and kept with
 * the bay in saves. The engine never waits for a car: the shopper appears at `customerSpawn`
 * the moment the car takes its bay, and the bay is free the moment the shopper leaves at
 * `customerExit`.
 */
export interface ParkingView {
  /** Bays bought (carts): bays 0 … openBays − 1; bays 24 and up are on the deck. */
  openBays: number;
  /** Every visit on the lot now, by bay. */
  visits: ParkingVisitView[];
  /** Arrivals and departures of the last `PARKING_LOG_MS` of game time, oldest first. */
  transitions: ParkingTransition[];
  /** Cars that drove past in the same time, oldest first: no bay and no shopper. */
  missed: MissedVisit[];
}

export interface ParkingVisitView {
  visitId: number;
  bay: number;
  /** `arriving`: walking from the lot into the store (ENTERING); `leaving`: walking back. */
  phase: 'arriving' | 'shopping' | 'leaving';
}

export interface ParkingTransition {
  /** `arrive`: the car took the bay and its shopper appeared; `depart`: the shopper left. */
  kind: 'arrive' | 'depart';
  visitId: number;
  bay: number;
  /** Game time (`state.elapsed`, ms). */
  at: number;
  /** Where the shopper appeared (`customerSpawn`) or left the market (`customerExit`). */
  point: Vec2;
}

export interface MissedVisit {
  /** The drive-past's number since the market opened (`DemandView.totals.missed` after it). */
  missId: number;
  at: number;
  reason: MissReason;
}

/** AP3C-C: a basket's items in scanning order: product order, one entry per item. */
export function scanOrder(basket: ItemCounts): ProductId[] {
  return PRODUCTS.flatMap(({ id }) =>
    Array.from({ length: Math.max(0, Math.floor(basket[id] ?? 0)) }, () => id),
  );
}

/**
 * AP3C-C: the item (0-based) a lane is scanning once `fraction` (0–1) of the order is done, or
 * null when only the payment is left. Items come first and take equal shares of the order's
 * item time, then the fixed order time is the payment. Shares follow the lane's own constants:
 * the cashier's, or the player's when they work an unstaffed lane alone.
 */
export function scanItemIndex(
  items: number,
  fraction: number,
  personal = false,
  curves: CheckoutCurves = AP3C_CURVES.checkout,
): number | null {
  if (items < 1 || !(fraction >= 0)) return null;
  const { orderMs, itemMs, personalOrderMs, personalItemMs } = curves;
  const [order, item] = personal ? [personalOrderMs, personalItemMs] : [orderMs, itemMs];
  const itemShare = (item * items) / (order + item * items);
  if (fraction >= itemShare) return null;
  return Math.min(items - 1, Math.floor((fraction / itemShare) * items));
}

/**
 * One of `products`, weighted by `weight`, chosen deterministically by shopper `id`: the same
 * market and shopper always make the same choice.
 */
export function weightedChoice<T>(
  items: readonly T[],
  weight: (item: T) => number,
  id: number,
  salt = 0,
): T | undefined {
  const weights = items.map(weight);
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (!items.length || total <= 0) return items[0];
  let mark = shopperFraction(id, salt) * total;
  for (let index = 0; index < items.length; index++) {
    mark -= weights[index];
    if (mark < 0) return items[index];
  }
  return items[items.length - 1];
}

/** Department stage of a stand's department; 1 for a self-service product. */
export const standStage = (state: Pick<GameState, 'ap2'>, product: ProductId): number => {
  const definition = departmentOfProduct(product);
  return definition && state.ap2 ? stageOf(state.ap2.departments[definition.id].quality) : 1;
};

/** Store development S: stages above 1 summed over open departments. */
export const storeDevelopment = (state: Pick<GameState, 'ap2' | 'unlockedProducts'>): number =>
  state.ap2
    ? DEPARTMENTS.filter((definition) => departmentOpen(state, definition)).reduce(
        (sum, definition) => sum + stageOf(state.ap2!.departments[definition.id].quality) - 1,
        0,
      )
    : 0;

/** Mean stage of the open departments (1 when none is open). */
export const meanStage = (state: Pick<GameState, 'ap2' | 'unlockedProducts'>): number => {
  const open = DEPARTMENTS.filter((definition) => departmentOpen(state, definition)).length;
  return open ? 1 + storeDevelopment(state) / open : 1;
};

/** Demand D: arrivals per minute before rush hours (§4.2). */
export const demandPerMinute = (
  state: Pick<GameState, 'ap2' | 'unlockedProducts' | 'upgrades'> & S7State,
): number => {
  const { demand } = AP3C_CURVES;
  return (
    demandBase(state) *
    (1 + demand.perMarketing * state.upgrades.customers) *
    (1 + demand.perExpansion * state.upgrades.expansion + demand.perStage * storeDevelopment(state))
  );
};

/** First-stand weight of a stand: developed departments draw more shoppers (§4.4). */
export const preferenceWeight = (state: Pick<GameState, 'ap2'>, product: ProductId): number =>
  1 + AP3C_CURVES.preferencePerStage * (standStage(state, product) - 1);

/** Items a shopper takes at the first stand, at most (§4.4). */
export const firstStandItems = (
  state: Pick<GameState, 'ap2' | 'upgrades'> & S7State,
  product: ProductId,
): number => {
  const basket = basketCurves(state);
  return Math.min(
    basket.firstStandMax,
    basket.firstStandBase +
      state.upgrades.expansion +
      Math.floor((standStage(state, product) - 1) / basket.stagesPerItem),
  );
};

/** Items a shopper takes at a second stand (§4.4). */
export const secondStandItems = (
  state: Pick<GameState, 'ap2'> & S7State & Partial<Pick<GameState, 'upgrades'>>,
  product: ProductId,
): number => {
  const basket = state.upgrades
    ? basketCurves({ ...state, upgrades: state.upgrades })
    : AP3C_CURVES.basket;
  return basket.secondItems + Math.floor((standStage(state, product) - 1) / basket.stagesPerItem);
};

/** Chance that a shopper visits a second stand (§4.4). */
export const secondStandChance = (state: Pick<GameState, 'ap2' | 'unlockedProducts'>): number => {
  const { basket } = AP3C_CURVES;
  return Math.min(
    basket.secondMax,
    basket.secondBase + (meanStage(state) - 1) * basket.secondPerStage,
  );
};

/** A staffed lane's time for one order of `items` items at cashier speed `multiplier` (§4.5). */
export const laneScanMs = (
  items: number,
  multiplier: number,
  curves: CheckoutCurves = AP3C_CURVES.checkout,
): number => (curves.orderMs + curves.itemMs * Math.max(1, items)) / multiplier;

/** The player's time alone at an unstaffed lane (§4.5). */
export const personalScanMs = (
  items: number,
  multiplier: number,
  curves: CheckoutCurves = AP3C_CURVES.checkout,
): number => (curves.personalOrderMs + curves.personalItemMs * Math.max(1, items)) / multiplier;

/** The player's register beside a staffed lane's cashier, never slower than the cashier (§4.6). */
export const assistScanMs = (
  items: number,
  multiplier: number,
  curves: CheckoutCurves = AP3C_CURVES.checkout,
): number =>
  Math.min(
    laneScanMs(items, multiplier, curves),
    curves.assistOrderMs + curves.assistItemMs * Math.max(1, items),
  );
