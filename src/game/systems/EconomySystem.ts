import { cashPointOpen } from '../data/cashPoints';
import type { CashPointId, GameState } from '../types';
import { IncomeMeter } from './IncomeMeter';

/** All currency changes pass through this integer-only ledger. */
export class EconomySystem {
  /** Read-only income per minute of booked sales (IncomeMeter.ts); never saved. */
  readonly income: IncomeMeter;

  constructor(private readonly state: GameState) {
    this.income = new IncomeMeter(state.elapsed);
  }

  canAfford(amount: number): boolean {
    return Number.isSafeInteger(amount) && amount >= 0 && this.state.money >= amount;
  }

  spend(amount: number): boolean {
    if (!this.canAfford(amount)) return false;
    this.state.money -= amount;
    return true;
  }

  earn(amount: number): boolean {
    if (!Number.isSafeInteger(amount) || amount <= 0) return false;
    if (
      !Number.isSafeInteger(this.state.money + amount) ||
      !Number.isSafeInteger(this.state.totalEarned + amount)
    )
      return false;
    this.state.money += amount;
    this.state.totalEarned += amount;
    return true;
  }

  canDeposit(id: CashPointId, amount: number): boolean {
    return (
      cashPointOpen(this.state, id) &&
      Number.isSafeInteger(amount) &&
      amount > 0 &&
      Number.isSafeInteger(this.state.cashStacks[id].amount + amount) &&
      Number.isSafeInteger(this.state.totalEarned + amount) &&
      (!this.state.ap2 || Number.isSafeInteger(this.state.ap2.bookedSales + amount))
    );
  }

  /**
   * A sale is revenue, but becomes spendable only when the player collects it. `tip` is the
   * part of `amount` that is a personal-service tip; it only feeds the income meter. This is
   * the only place an AP2 market's booked sales (`Ap2State.bookedSales`) rise: once per
   * successful booking, never for a refused one.
   */
  deposit(id: CashPointId, amount: number, tip = 0): boolean {
    if (!this.canDeposit(id, amount)) return false;
    const stack = this.state.cashStacks[id];
    if (stack.amount === 0) stack.unattendedMs = 0;
    stack.amount += amount;
    this.state.totalEarned += amount;
    if (this.state.ap2) this.state.ap2.bookedSales += amount;
    this.income.record(this.state.elapsed, amount, Math.max(0, Math.min(amount, tip)));
    return true;
  }

  collect(id: CashPointId): number {
    const stack = this.state.cashStacks[id];
    if (!stack.amount || !Number.isSafeInteger(this.state.money + stack.amount)) return 0;
    const amount = stack.amount;
    this.state.money += amount;
    stack.amount = 0;
    stack.unattendedMs = 0;
    return amount;
  }

  collectVault(): number {
    const amount = this.state.office.vault;
    if (!amount || !Number.isSafeInteger(this.state.money + amount)) return 0;
    this.state.money += amount;
    this.state.office.vault = 0;
    return amount;
  }

  recover(amount: number): boolean {
    if (
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      !Number.isSafeInteger(this.state.money + amount)
    )
      return false;
    this.state.money += amount;
    return true;
  }
}
