const COUNT_MS = 300;

export class CashBalance {
  private readonly pending: { amount: number; landsAt: number }[] = [];
  private inFlight = 0;
  private from = 0;
  private target = 0;
  private started = 0;

  defer(amount: number, landsAt: number): void {
    this.pending.push({ amount, landsAt });
    this.inFlight += amount;
  }

  update(balance: number, time: number): { shown: number; arrived: number } {
    let arrived = 0;
    while (this.pending.length && this.pending[0].landsAt <= time) {
      const amount = this.pending.shift()!.amount;
      this.inFlight -= amount;
      arrived += amount;
    }
    const target = Math.max(0, balance - this.inFlight);
    if (target !== this.target) {
      const shown = this.at(time);
      // Spending and other immediate ledger entries remain current.
      this.from = arrived && target > shown ? shown : target;
      this.target = target;
      this.started = time;
    }
    return { shown: this.at(time), arrived };
  }

  private at(time: number): number {
    const progress = Math.min(1, Math.max(0, (time - this.started) / COUNT_MS));
    return Math.round(this.from + (this.target - this.from) * (1 - (1 - progress) ** 3));
  }
}
