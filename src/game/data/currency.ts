/**
 * Shared money tiers for the flight edition. The ledger stays one exact integer
 * (safe up to ~9 quadrillion); these helpers only describe how to present it.
 * Phase 2 cash-bundle visuals should read colors and bundle counts from here.
 */
export type MoneyTierId = 'base' | 'K' | 'M' | 'B' | 'T';
export interface MoneyTier {
  id: MoneyTierId;
  value: number;
  /** Bundle color for cash visuals: green K, blue M, purple B, gold T. */
  bundle: 'cash' | 'green' | 'blue' | 'purple' | 'gold';
  color: number;
}
export const MONEY_TIERS: readonly MoneyTier[] = [
  { id: 'base', value: 1, bundle: 'cash', color: 0x7fbf6a },
  { id: 'K', value: 1e3, bundle: 'green', color: 0x3fa35b },
  { id: 'M', value: 1e6, bundle: 'blue', color: 0x3f7fd0 },
  { id: 'B', value: 1e9, bundle: 'purple', color: 0x8a55c9 },
  { id: 'T', value: 1e12, bundle: 'gold', color: 0xe0b23a },
];

/** The largest tier whose unit fits into the amount. */
export function moneyTier(amount: number): MoneyTier {
  const value = Math.abs(Number.isFinite(amount) ? amount : 0);
  return [...MONEY_TIERS].reverse().find((tier) => value >= tier.value) ?? MONEY_TIERS[0];
}

/** Short money text: $950, $12.5K, $3.4M, $1.05B, $7T. Exact below 10,000. */
export function formatMoney(amount: number): string {
  const value = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const sign = value < 0 ? '-' : '';
  const absolute = Math.abs(value);
  if (absolute < 10_000) return `${sign}$${absolute.toLocaleString('en-US')}`;
  const tier = moneyTier(absolute);
  const scaled = absolute / tier.value;
  const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
  const fixed = (Math.floor(scaled * 10 ** digits) / 10 ** digits).toFixed(digits);
  const text = fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
  return `${sign}$${text}${tier.id}`;
}

/** Exact amounts stay readable in menus until they reach a million. */
export const formatLedger = (amount: number): string =>
  Math.abs(amount) < 1_000_000 ? `$${amount.toLocaleString()}` : formatMoney(amount);

/**
 * Bundle counts per tier, largest first, for a bounded cash-pile display.
 * Example: 2_350_000 → [{ tier: 'M', count: 2 }, { tier: 'K', count: 350 }].
 */
export function moneyBundles(amount: number): Array<{ tier: MoneyTierId; count: number }> {
  let remaining = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  const result: Array<{ tier: MoneyTierId; count: number }> = [];
  for (const tier of [...MONEY_TIERS].reverse()) {
    const count = Math.floor(remaining / tier.value);
    if (!count) continue;
    result.push({ tier: tier.id, count });
    remaining -= count * tier.value;
  }
  return result;
}
