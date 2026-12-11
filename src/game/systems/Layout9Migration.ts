/**
 * AP4G-C3 (docs/AP4G_PRODUCT_QUALITY.md §4, docs/AP4GC_SAVES.md): moving an AP4 market from
 * layout 8 to layout 9 and back. Pure functions on validated states; SaveSystem does the
 * storage side (backup, verification, writes) and calls these.
 *
 * - `migrateToLayout9` grants the office annex to an eligible market and repairs positions.
 * - `rollbackToLayout8` refunds what the annex cost, once, and repairs positions.
 * - `layout9MigrationProblems` / `layout8RollbackProblems` compare a state before and after:
 *   every balance, holder, good, level, career and security total must be equal; only the
 *   annex, the refund, positions, routes and the allowed queue/stand repairs may differ.
 */
import { cashLedger, type CashLedgerView } from '../data/cashLedger';
import { AP4G_LAYOUT, SUPERMARKET_LAYOUT, layoutVersionOf } from '../data/layout';
import type { CustomerState, GameState } from '../types';
import { relayout } from './migrateLayout';

/** Storage suffixes beside the AP4 key: the pre-migration original and its metadata. */
export const PRE_LAYOUT9_SUFFIX = '.pre-layout9';
export const PRE_LAYOUT9_META_SUFFIX = '.pre-layout9.meta';

/** The metadata stored beside the byte-exact original (`<key>.pre-layout9.meta`). */
export interface PreLayout9Meta {
  format: 'KurdMart-pre-layout9';
  formatVersion: 1;
  fromLayout: 8;
  toLayout: 9;
  /** UTF-16 length and FNV-1a hash of the original text, to verify it byte-exact. */
  length: number;
  hash: string;
  /** When the copy was made (ISO time) and what it holds, for the restore warning. */
  createdAt: string;
  elapsed: number;
  money: number;
}

/** FNV-1a (32-bit) over the UTF-16 code units, as 8 hex digits. */
export function textHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function preLayout9Meta(
  text: string,
  state: Pick<GameState, 'elapsed' | 'money'>,
  now = new Date(),
): PreLayout9Meta {
  return {
    format: 'KurdMart-pre-layout9',
    formatVersion: 1,
    fromLayout: 8,
    toLayout: 9,
    length: text.length,
    hash: textHash(text),
    createdAt: now.toISOString(),
    elapsed: state.elapsed,
    money: state.money,
  };
}

/** The stored metadata, or null if it is missing or not a whole record. */
export function readPreLayout9Meta(text: string | null | undefined): PreLayout9Meta | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as Record<string, unknown>;
    if (
      raw.format !== 'KurdMart-pre-layout9' ||
      raw.formatVersion !== 1 ||
      raw.fromLayout !== 8 ||
      raw.toLayout !== 9 ||
      !Number.isSafeInteger(raw.length) ||
      typeof raw.hash !== 'string' ||
      typeof raw.createdAt !== 'string' ||
      typeof raw.elapsed !== 'number' ||
      typeof raw.money !== 'number'
    )
      return null;
    return raw as unknown as PreLayout9Meta;
  } catch {
    return null;
  }
}

/** Does `text` match its metadata exactly (length and hash)? */
export const preLayout9Intact = (text: string | null | undefined, meta: PreLayout9Meta | null) =>
  typeof text === 'string' &&
  meta !== null &&
  text.length === meta.length &&
  textHash(text) === meta.hash;

/**
 * Contract §4: an existing market owns the annex free when it already has an accountant, money
 * in the vault or money in the accountant's bag (on layout 8 the office came with the market).
 */
export const layout9GrantEligible = (state: GameState): boolean =>
  state.upgrades.accountant > 0 || state.office.vault > 0 || state.office.accountant.carrying > 0;

/**
 * A layout-8 AP4 market moved onto layout 9, as a new state (the input stays as it is). An
 * eligible market without an annex receives it as a grant (`paid` 0, no charge); a purchased
 * annex keeps `source` and `paid`. Actors keep their phases, targets and goods; only positions
 * and routes are repaired (relayout), and money never moves.
 */
export function migrateToLayout9(source: GameState): GameState {
  if (layoutVersionOf(source) !== SUPERMARKET_LAYOUT || !source.supply)
    throw new Error('Only an AP4 market on layout 8 moves to layout 9.');
  const state = structuredClone(source);
  if (!state.officeAnnex && layout9GrantEligible(state))
    state.officeAnnex = { source: 'grant', paid: 0, at: Math.floor(state.elapsed) };
  relayout(state, AP4G_LAYOUT);
  return state;
}

/** A layout-9 market moved back onto layout 8, and the refund paid into its balance. */
export interface Layout8Rollback {
  state: GameState;
  /** The amount the annex cost (`officeAnnex.paid` for a purchase), 0 for a grant or none. */
  refund: number;
}

/**
 * Contract §4: a layout-9 market moved back onto layout 8 (where the office comes with the
 * market). A purchased annex is refunded into the balance with exactly what was paid; a
 * granted one refunds nothing. The annex record is removed, so a second rollback of the result
 * is impossible (it is no longer on layout 9) and can never refund again.
 */
export function rollbackToLayout8(source: GameState): Layout8Rollback {
  if (layoutVersionOf(source) !== AP4G_LAYOUT || !source.supply)
    throw new Error('Only an AP4 market on layout 9 moves back to layout 8.');
  const state = structuredClone(source);
  const annex = state.officeAnnex;
  const refund = annex?.source === 'purchase' ? annex.paid : 0;
  if (!Number.isSafeInteger(state.money + refund))
    throw new Error('The refund does not fit the balance.');
  delete state.officeAnnex;
  relayout(state, SUPERMARKET_LAYOUT);
  state.money += refund;
  return { state, refund };
}

// ---------------------------------------------------------------------------------------------
// Equality checks

type Path = readonly (string | number)[];

/** Fields that only say where an actor stands or walks: position repair may change them. */
const MOVABLE = new Set(['x', 'y', 'path']);
const IGNORED_ROOT = new Set(['layoutVersion', 'officeAnnex']);

function ignored(path: Path): boolean {
  const [root, second, third] = path;
  if (path.length === 1) return IGNORED_ROOT.has(String(root));
  if (path.length === 2) return root === 'player' && MOVABLE.has(String(second));
  if (path.length !== 3) return false;
  const field = String(third);
  // Workers: where they stand, their route and the place of their job (its timer restarts
  // when the job moved). Task, product, goods and priority must stay.
  if (root === 'workers')
    return MOVABLE.has(field) || field === 'target' || field === 'actionElapsed';
  // Shoppers: position and route; the state is compared on its own (customerRepairs).
  if (root === 'customers') return MOVABLE.has(field) || field === 'state';
  if (root === 'security' && (second === 'thief' || second === 'police')) return MOVABLE.has(field);
  if (root === 'office' && second === 'accountant') return MOVABLE.has(field);
  return false;
}

function differences(a: unknown, b: unknown, path: Path, out: string[]): void {
  if (out.length >= 50 || ignored(path)) return;
  if (Object.is(a, b)) return;
  const label = path.join('.') || '(root)';
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') {
    out.push(`${label}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
    return;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    out.push(`${label}: array/object mismatch`);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) {
    out.push(`${label}: length ${a.length} → ${b.length}`);
    return;
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    const step = Array.isArray(a) ? Number(key) : key;
    // An absent optional field equals `undefined` (JSON drops both).
    if (left[key] === undefined && right[key] === undefined) continue;
    differences(left[key], right[key], [...path, step], out);
  }
}

/**
 * Every difference between two states outside position repair, as `path: before → after`
 * (at most 50). Layout version and the annex are left to the callers' explicit checks.
 */
export function stateDifferences(before: GameState, after: GameState): string[] {
  const out: string[] = [];
  differences(
    JSON.parse(JSON.stringify(before)) as unknown,
    JSON.parse(JSON.stringify(after)) as unknown,
    [],
    out,
  );
  return out;
}

/**
 * The shopper repairs relayout may make: one whose stand moved waits at its new pocket, one
 * whose queue slot moved takes the same place in the new line. Everything else keeps its state.
 */
const REPAIRS: Partial<Record<CustomerState, CustomerState[]>> = {
  MOVING_TO_SHELF: ['WAITING_FOR_PRODUCT'],
  MOVING_TO_CHECKOUT: ['QUEUEING'],
};

function customerRepairs(before: GameState, after: GameState): string[] {
  const out: string[] = [];
  before.customers.forEach((customer, index) => {
    const moved = after.customers[index];
    if (!moved || moved.id !== customer.id) {
      out.push(`customers.${index}: shopper ${customer.id} missing`);
      return;
    }
    if (moved.state !== customer.state && !REPAIRS[customer.state]?.includes(moved.state))
      out.push(`customers.${index}.state: ${customer.state} → ${moved.state}`);
  });
  return out;
}

function ledgerDifferences(
  before: CashLedgerView,
  after: CashLedgerView,
  refund: number,
): string[] {
  const out: string[] = [];
  const holders: [string, number, number][] = [
    ['wallet', before.wallet + refund, after.wallet],
    ...Object.keys(before.piles).map((id): [string, number, number] => [
      `pile ${id}`,
      before.piles[id as keyof CashLedgerView['piles']],
      after.piles[id as keyof CashLedgerView['piles']],
    ]),
    ['bag', before.bag, after.bag],
    ['vault', before.vault, after.vault],
    ['thief', before.thief, after.thief],
    ['total', before.total + refund, after.total],
  ];
  for (const [holder, expected, actual] of holders)
    if (expected !== actual) out.push(`ledger ${holder}: expected ${expected}, found ${actual}`);
  return out;
}

const finitePositions = (state: GameState): string[] => {
  const actors: [string, { x: number; y: number } | null | undefined][] = [
    ['player', state.player],
    ...state.workers.map((worker): [string, typeof worker] => [`worker ${worker.id}`, worker]),
    ...state.customers.map((customer): [string, typeof customer] => [
      `shopper ${customer.id}`,
      customer,
    ]),
    ['thief', state.security.thief],
    ['police', state.security.police],
    ['accountant', state.office.accountant],
  ];
  return actors
    .filter(([, actor]) => actor && !(Number.isFinite(actor.x) && Number.isFinite(actor.y)))
    .map(([name]) => `${name}: position not finite`);
};

/**
 * Contract §4: what changed from a layout-8 market (as loaded) to its layout-9 migration beyond
 * the allowed office entitlement and position repair. Empty means the migration may be kept.
 */
export function layout9MigrationProblems(before: GameState, after: GameState): string[] {
  const problems: string[] = [];
  if (layoutVersionOf(before) !== SUPERMARKET_LAYOUT) problems.push('source is not on layout 8');
  if (layoutVersionOf(after) !== AP4G_LAYOUT) problems.push('result is not on layout 9');
  const expected = before.officeAnnex
    ? before.officeAnnex
    : layout9GrantEligible(before)
      ? { source: 'grant', paid: 0, at: Math.floor(before.elapsed) }
      : undefined;
  if (JSON.stringify(after.officeAnnex) !== JSON.stringify(expected))
    problems.push(
      `officeAnnex: expected ${JSON.stringify(expected)}, found ${JSON.stringify(after.officeAnnex)}`,
    );
  problems.push(...ledgerDifferences(cashLedger(before), cashLedger(after), 0));
  problems.push(...customerRepairs(before, after));
  problems.push(...stateDifferences(before, after));
  problems.push(...finitePositions(after));
  return problems;
}

/**
 * Contract §4: what changed from a layout-9 market to its layout-8 rollback beyond the refund
 * of a purchased annex (into the balance, exactly once), the removed annex record and position
 * repair. Empty means the rollback may be kept.
 */
export function layout8RollbackProblems(
  before: GameState,
  after: GameState,
  refund: number,
): string[] {
  const problems: string[] = [];
  if (layoutVersionOf(before) !== AP4G_LAYOUT) problems.push('source is not on layout 9');
  if (layoutVersionOf(after) !== SUPERMARKET_LAYOUT) problems.push('result is not on layout 8');
  const expected = before.officeAnnex?.source === 'purchase' ? before.officeAnnex.paid : 0;
  if (refund !== expected) problems.push(`refund: expected ${expected}, found ${refund}`);
  if (after.officeAnnex !== undefined) problems.push('officeAnnex: still present');
  problems.push(...ledgerDifferences(cashLedger(before), cashLedger(after), refund));
  problems.push(...customerRepairs(before, after));
  const shifted = { ...structuredClone(after), money: after.money - refund };
  problems.push(...stateDifferences(before, shifted));
  problems.push(...finitePositions(after));
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Storage

/** The repository methods for the original and its metadata (SaveRepository, all optional). */
export interface PreLayout9Storage {
  readPreLayout9(): string | null;
  writePreLayout9(value: string): void;
  readPreLayout9Meta(): string | null;
  writePreLayout9Meta(value: string): void;
}

/**
 * The pre-layout-9 copy in a Web Storage–like store beside `key` (for the integration's
 * localStorage repository): `<key>.pre-layout9` and `<key>.pre-layout9.meta`. Nothing else
 * of the store is read or written.
 */
export function preLayout9Storage(
  store: Pick<Storage, 'getItem' | 'setItem'>,
  key: string,
): PreLayout9Storage {
  return {
    readPreLayout9: () => store.getItem(`${key}${PRE_LAYOUT9_SUFFIX}`),
    writePreLayout9: (value) => store.setItem(`${key}${PRE_LAYOUT9_SUFFIX}`, value),
    readPreLayout9Meta: () => store.getItem(`${key}${PRE_LAYOUT9_META_SUFFIX}`),
    writePreLayout9Meta: (value) => store.setItem(`${key}${PRE_LAYOUT9_META_SUFFIX}`, value),
  };
}
