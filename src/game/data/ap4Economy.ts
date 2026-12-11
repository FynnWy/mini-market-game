/**
 * AP4E balancing (docs/AP4EF_PLAYTEST_POLISH.md, BAL-01 to BAL-03). These values apply to AP4
 * markets only (`state.supply`). Flight Edition, AP1 and AP2 keep their own rules. The numbers
 * are candidates from the AP4E measurements (docs/ap4e-measurements.md), not release values.
 *
 * This module imports only types, so the price paths (upgrades.ts, departmentEconomy.ts,
 * demandEconomy.ts) can read it without an import cycle.
 */
import type { GameState } from '../types';

export const AP4_ECONOMY = {
  /**
   * BAL-01: how long a shopper waits before walking out. There are two budgets per visit, one
   * per phase. Each budget adds up every wait in its phase, so moving to a second stand does
   * not refill it.
   * - Stand phase: standing at a stand and still needing goods, while no seller or player
   *   serves it (an empty stand, or every seller busy).
   * - Checkout phase: standing in a line, while no lane scans the shopper's order.
   * Walking, being served at a stand, being scanned and paying never use patience.
   */
  patience: {
    standMs: 45_000,
    checkoutMs: 60_000,
    /** A shopper with at most this share of a budget left shows a warning (PatienceView). */
    warningShare: 1 / 3,
  },
  /**
   * BAL-02: staff prices. Hiring costs more; quality, speed and small capacity levels keep
   * their AP2 prices.
   * - `hireFactor`: the department seller price factor (AP2: 12). Every place keeps its step
   *   (AP2_CURVES.hireCost.steps).
   * - `cashierHire`: the price of the first cashier (cashier level 1). Later cashier levels
   *   are speed levels and keep their price.
   */
  staff: {
    hireFactor: 24,
    cashierHire: 350,
  },
  /**
   * BAL-02/03: stock workers (the `helpers` upgrade).
   * - Prices: worker n costs `first × growth^(n−1)`, at least `incomeMinutes` of the income
   *   scale at its player level (like store capacity, AP3C_CURVES.capacityPrice), and never
   *   less than its AP2 price.
   * - `cap`: the most workers an AP4 market can hire. A save that already has more keeps them,
   *   but cannot hire beyond them.
   */
  stockWorkers: {
    first: 450,
    growth: 1.9,
    incomeMinutes: 0.5,
    cap: 8,
  },
} as const;

/**
 * AP4G-C2: the S7 economy (docs/AP4G_PRODUCT_QUALITY.md §2–3, measured in
 * docs/AP4GA_LAYOUT_ECONOMY.md §5.3–5.4 as `S7`). It applies to AP4 markets on layout 9 only
 * (`s7Market`): layout 9 stays opt-in until the joint integration, so a live AP4 market on
 * layout 8 keeps the AP4E values above. Flight Edition, AP1 and AP2 never reach it.
 *
 * Every value is the measured S7 value; where the contract's prose names an example that the
 * measurement priced differently, the measured value wins (contract §2) and docs/AP4GC_ECONOMY.md
 * names the difference.
 */
export const AP4G_S7 = {
  /** The layout version that carries S7 (layout9.ts `LAYOUT9`; a test pins them equal). */
  layoutVersion: 9,
  /**
   * Base sale prices × 1.1, rounded to whole dollars, as S7 measured them: the base price itself
   * changes, so every price that follows it (quality, sellers, speed, the sale price at every
   * quality) follows the new base. No extra multiplier on top.
   */
  priceFactor: 1.1,
  /**
   * Shoppers who may head for one stand at once (AP4E: AP1's 6); layout 9 has five pockets. The
   * A2 measurement of S7 allowed up to ten by mistake (docs/AP4GC_ECONOMY.md §5).
   */
  perStand: 5,
  /**
   * Staged values by store expansion: the last stage the market has reached applies. Before
   * expansion 1 the AP3C values hold (bays 8 + 3 per expansion, baskets 2 + expansions up to 8,
   * second stand 2, payment 1.5 s, assisted payment 0.6 s, 20 arrivals/min).
   */
  stages: [
    {
      expansion: 1,
      basket: { firstStandBase: 1, firstStandMax: 4, secondItems: 1 },
      bays: { start: 12, perExpansion: 4 },
      checkout: { orderMs: 1000, assistOrderMs: 400 },
      demandBase: 25,
    },
    { expansion: 2, demandBase: 30 },
  ],
  /** BAL-02 doubled: seller hire factor 48 (AP4E 24); the first cashier $800 (AP4E $350). */
  staff: { hireFactor: 48, cashierHire: 800 },
  /**
   * The first stock worker $450 (coordinator decision on PR #43; S7 measured $900): growth 1.9,
   * the income floor and the cap of 8 stay. Worker n costs max(⌈450 × 1.9^(n−1)⌉, the income
   * floor at its player level): $450 and $855 follow the curve, worker 3 the income floor
   * ($1,800 at level 10, curve $1,625) and so every later one; workers 4–8 cost what they did
   * with $900. The layout-9 prices therefore equal AP4E's (docs/AP4GC_ECONOMY.md §2).
   */
  stockWorkers: { first: 450 },
  /**
   * Checkout 2 needs expansion 4, player level 25 and the first cashier, and costs 3 income
   * minutes at level 25 (AP4E: level 20, 1.5 minutes). Lanes 3 and 4 keep their prices.
   */
  secondCheckout: { expansion: 4, playerLevel: 25, laneMinutes: 3 },
  /**
   * The office annex: one purchase from expansion 3 and player level 15, priced at 2.5 income
   * minutes at the buyer's player level (AP3C income scale).
   */
  office: { expansion: 3, playerLevel: 15, incomeMinutes: 2.5 },
  /**
   * The accountant needs the office. Level n costs at least `(1 + perLevel × (n − 1))` income
   * minutes at the buyer's player level, and never less than its existing price.
   */
  accountant: { firstMinutes: 1, perLevel: 0.25 },
} as const;

/** The S7 economy applies: an AP4 market (`supply`) on layout 9. */
export type S7State = Partial<Pick<GameState, 'supply' | 'layoutVersion'>>;
export const s7Market = (state: S7State): boolean =>
  state.supply !== undefined && state.layoutVersion === AP4G_S7.layoutVersion;

/** The staged S7 values a market has reached: later stages add to earlier ones. */
export interface S7Stage {
  basket?: { firstStandBase: number; firstStandMax: number; secondItems: number };
  bays?: { start: number; perExpansion: number };
  checkout?: { orderMs: number; assistOrderMs: number };
  demandBase?: number;
}
export function s7Stage(state: S7State & Pick<GameState, 'upgrades'>): S7Stage | null {
  if (!s7Market(state)) return null;
  const reached: S7Stage = {};
  for (const { expansion, ...values } of AP4G_S7.stages)
    if (state.upgrades.expansion >= expansion) Object.assign(reached, values);
  return reached;
}

/**
 * BAL-01: the budget a shopper uses. 'stand' while it still needs goods, 'checkout' once it has
 * them (waiting to join a line, or standing in one).
 */
export type PatiencePhase = 'stand' | 'checkout';
/**
 * Why a shopper waits, and so why it would walk out: 'stock' (its stand is empty), 'seller'
 * (the stand has goods, but no seller or player is free for it) or 'checkout' (no lane scans its
 * order: the line is long, the lane is unstaffed or its cash pile is full).
 */
export type WaitCause = 'stock' | 'seller' | 'checkout';

/** BAL-01: one shopper's patience, for a small cue in the world (read-only). */
export interface CustomerPatienceView {
  /** The shopper's id: its visit id (`ParkingView`) and its id in the state. */
  customerId: number;
  /** The budget that applies now (also while walking, served or paying). */
  phase: PatiencePhase;
  /** It uses patience right now: it stands and waits, unserved. */
  waiting: boolean;
  /** Why it waits; null while it does not. */
  cause: WaitCause | null;
  /** Patience used of this phase's budget this visit, in ms. */
  waitedMs: number;
  /** This phase's budget, in ms. */
  limitMs: number;
  /** Share of this phase's budget left, 0–1. */
  remaining: number;
  /** It waits now with at most `warningShare` of the budget left: a cue may show. */
  warning: boolean;
}

/** BAL-01: every shopper's patience in an AP4 market (`GameEngine.getPatienceView`). */
export interface PatienceView {
  standLimitMs: number;
  checkoutLimitMs: number;
  warningShare: number;
  /** Every shopper in the market that is not leaving, in state order. */
  customers: readonly CustomerPatienceView[];
}
