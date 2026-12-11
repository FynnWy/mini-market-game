import { CASH_POINTS } from './cashPoints';
import type { CashPointId, GameState } from '../types';

/**
 * AP4G-C2 (contract §3): where every dollar of a market is right now. Each amount has exactly
 * one holder: the player's balance, a checkout's cash pile, the accountant's bag, the vault, or
 * a thief who is still running with it. Money moves between holders only by a collection (pile
 * or vault → balance), the accountant (pile → bag → vault), a theft (pile → thief) and its end
 * (thief → balance on recovery, `security.lost` on escape). Sales add to a pile, purchases take
 * from the balance; nothing else creates or removes money, and nothing reaches the balance on
 * its own.
 */
export interface CashLedgerView {
  /** Spendable: `state.money`. */
  wallet: number;
  /** Booked sales waiting at each checkout (all three ids; closed points hold 0). */
  piles: Record<CashPointId, number>;
  /** The accountant's bag on its way to the vault. */
  bag: number;
  /** Deposited by the accountant; the player collects it at the vault. */
  vault: number;
  /** Taken from a pile by the thief in the market now. */
  thief: number;
  /** The sum of every holder. */
  total: number;
}

export function cashLedger(state: GameState): CashLedgerView {
  const piles = Object.fromEntries(
    CASH_POINTS.map(({ id }) => [id, state.cashStacks[id].amount]),
  ) as Record<CashPointId, number>;
  const bag = state.office.accountant.carrying;
  const vault = state.office.vault;
  const thief = state.security.thief?.stolen ?? 0;
  const total =
    state.money +
    Object.values(piles).reduce((sum, amount) => sum + amount, 0) +
    bag +
    vault +
    thief;
  return { wallet: state.money, piles, bag, vault, thief, total };
}
