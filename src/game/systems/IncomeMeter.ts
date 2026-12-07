/**
 * Data basis for the compact income-per-minute indicator (decision D9, shown in AP2B).
 *
 * Definition:
 * - Counted: every paid order the moment its revenue is booked to a cash point: checkout 1,
 *   checkout 2 and the drive-through. The amount is the basket value at the sale price plus
 *   the personal-service tip, exactly what `EconomySystem.deposit` books. The tip is also
 *   reported on its own.
 * - Not counted: goal and contract rewards, collecting cash piles or the vault (that money was
 *   counted when it was booked), recovered stolen cash and purchases.
 * - Window: the last 60 s of game time (`GameState.elapsed`). Paused time does not pass.
 * - Start: the window starts empty when the engine starts (new market or loaded save). Until
 *   a minute has passed, `measuredMs` is below 60 000 and the totals cover only that time; they
 *   are not extrapolated.
 * - Nothing here is saved or changes the market.
 */
export interface IncomeRateView {
  /** Revenue booked in the window, tips included. Whole dollars. */
  perMinute: number;
  /** The tip part of `perMinute`. */
  tipsPerMinute: number;
  /** Paid orders booked in the window. */
  ordersPerMinute: number;
  /** Game time the window covers so far, at most `windowMs`. */
  measuredMs: number;
  windowMs: number;
}

export const INCOME_WINDOW_MS = 60_000;

interface Booking {
  at: number;
  amount: number;
  tip: number;
}

export class IncomeMeter {
  private bookings: Booking[] = [];

  constructor(private readonly startedAt: number) {}

  record(at: number, amount: number, tip: number): void {
    this.bookings.push({ at, amount, tip });
    this.prune(at);
  }

  view(now: number): IncomeRateView {
    this.prune(now);
    let perMinute = 0;
    let tipsPerMinute = 0;
    for (const booking of this.bookings) {
      perMinute += booking.amount;
      tipsPerMinute += booking.tip;
    }
    return {
      perMinute,
      tipsPerMinute,
      ordersPerMinute: this.bookings.length,
      measuredMs: Math.max(0, Math.min(INCOME_WINDOW_MS, now - this.startedAt)),
      windowMs: INCOME_WINDOW_MS,
    };
  }

  private prune(now: number): void {
    const from = now - INCOME_WINDOW_MS;
    let stale = 0;
    while (stale < this.bookings.length && this.bookings[stale].at <= from) stale++;
    if (stale) this.bookings.splice(0, stale);
  }
}
