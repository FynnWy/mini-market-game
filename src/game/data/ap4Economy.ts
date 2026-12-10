/**
 * AP4E balancing (docs/AP4EF_PLAYTEST_POLISH.md, BAL-01 to BAL-03). These values apply to AP4
 * markets only (`state.supply`). Flight Edition, AP1 and AP2 keep their own rules. The numbers
 * are candidates from the AP4E measurements (docs/ap4e-measurements.md), not release values.
 *
 * This module imports nothing, so the price paths (upgrades.ts, departmentEconomy.ts) can read
 * it without an import cycle.
 */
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
