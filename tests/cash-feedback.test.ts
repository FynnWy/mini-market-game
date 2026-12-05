import { describe, expect, it } from 'vitest';
import { MONEY_TIERS } from '../src/game/data/currency';
import { cashModelCount, noteHeight } from '../src/game/rendering/world/CashVisuals';
import { CashBalance } from '../src/game/ui/CashBalance';

describe('cash presentation', () => {
  it('grows monotonically with the amount while bounding the model count', () => {
    for (const [limit, unit] of [
      [6, 25],
      [48, 50],
    ]) {
      const counts = [
        0,
        1,
        25,
        50,
        200,
        999,
        1000,
        2500,
        1e6,
        1e9,
        1e12,
        Number.MAX_SAFE_INTEGER,
      ].map((amount) => cashModelCount(amount, limit, unit));
      expect(counts[0]).toBe(0);
      expect(counts[1]).toBe(1);
      expect(counts).toEqual([...counts].sort((a, b) => a - b));
      expect(Math.max(...counts)).toBe(limit);
    }
    expect(noteHeight(MONEY_TIERS[0])).toBeLessThan(noteHeight(MONEY_TIERS[1]) / 2);
  });

  it('keeps the collected amount off the HUD until arrival, then converges to the ledger', () => {
    const balance = new CashBalance();
    expect(balance.update(150, 0).shown).toBe(150);
    balance.defer(2200, 480);
    expect(balance.update(2350, 479)).toEqual({ shown: 150, arrived: false });
    expect(balance.update(2350, 480)).toEqual({ shown: 150, arrived: true });
    expect(balance.update(2350, 590).shown).toBeGreaterThan(150);
    expect(balance.update(2350, 590).shown).toBeLessThan(2350);
    expect(balance.update(2350, 780)).toEqual({ shown: 2350, arrived: false });
  });

  it('handles overlapping pickups and spending without displaying negative amounts', () => {
    const balance = new CashBalance();
    balance.update(100, 0);
    balance.defer(1000, 480);
    balance.defer(500, 520);
    expect(balance.update(400, 250).shown).toBe(0); // Some collected cash was already spent.
    expect(balance.update(400, 480)).toEqual({ shown: 0, arrived: true });
    expect(balance.update(400, 520)).toEqual({ shown: 0, arrived: true });
    expect(balance.update(400, 820).shown).toBe(400);
    expect(balance.update(75, 821).shown).toBe(75);
  });
});
