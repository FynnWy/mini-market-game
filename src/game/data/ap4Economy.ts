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
   * - Prices: worker n costs `first × growth^(n−1)`, and never less than its AP2 price.
   * - `cap`: the most workers an AP4 market can hire. A save that already has more keeps them,
   *   but cannot hire beyond them.
   */
  stockWorkers: {
    first: 450,
    growth: 1.9,
    cap: 8,
  },
} as const;
