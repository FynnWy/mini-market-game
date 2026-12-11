/**
 * AP4G-C3 (docs/AP4G_PRODUCT_QUALITY.md §4, docs/AP4GC_SAVES.md): the AP4 save moves from
 * layout 8 to layout 9 once, after validation and a byte-exact backup; it can be rolled back to
 * layout 8 with a once-only refund of the office paid; the original can be restored on explicit
 * confirmation. Storage failures and failed validation write nothing.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { cashLedger } from '../src/game/data/cashLedger';
import { cashPosition } from '../src/game/data/cashPoints';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { AP4G_LAYOUT, SUPERMARKET_LAYOUT } from '../src/game/data/layout';
import { officePrice, xpForLevel } from '../src/game/data/upgrades';
import type { VaultAccess } from '../src/game/data/office';
import { importAp2Market } from '../src/game/systems/Ap4Import';
import { GameEngine } from '../src/game/systems/GameEngine';
import {
  PRE_LAYOUT9_META_SUFFIX,
  PRE_LAYOUT9_SUFFIX,
  layout8RollbackProblems,
  layout9GrantEligible,
  layout9MigrationProblems,
  migrateToLayout9,
  preLayout9Storage,
  readPreLayout9Meta,
  rollbackToLayout8,
  stateDifferences,
  textHash,
} from '../src/game/systems/Layout9Migration';
import { canStand, walkRoute } from '../src/game/systems/Navigation';
import {
  AP4_SAVE_KEY,
  SaveSystem,
  createInitialState,
  validateSave,
} from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type { GameState, SaveRepository, Vec2 } from '../src/game/types';

// Several checks play markets on the real engine for a minute or two of game time.
vi.setConfig({ testTimeout: 120_000 });

const KEY = AP4_SAVE_KEY;
const FLIGHT_KEY = GAME_CONFIG.saveKey;
const OTHER_KEYS = [
  FLIGHT_KEY,
  `${FLIGHT_KEY}.backup`,
  `${FLIGHT_KEY}.ap1`,
  `${FLIGHT_KEY}.ap2`,
  `${FLIGHT_KEY}.ap2.backup`,
  `${FLIGHT_KEY}.ap2.recovery`,
];
const UNSAVED =
  'Storage is unavailable. Your current game is still open; download a backup before closing it.';

/** A Web Storage stand-in; `failSet` and `alterGet` simulate a failing or corrupting store. */
class FakeStorage {
  readonly map = new Map<string, string>();
  failSet: (key: string) => boolean = () => false;
  alterGet: (key: string, value: string) => string = (_key, value) => value;
  getItem(key: string): string | null {
    const value = this.map.get(key);
    return value === undefined ? null : this.alterGet(key, value);
  }
  setItem(key: string, value: string): void {
    if (this.failSet(key)) throw new Error(`QuotaExceededError: ${key}`);
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  snapshot(): Map<string, string> {
    return new Map(this.map);
  }
}

/** The AP4 repository as main.ts builds it, plus the pre-layout-9 copy (or without it). */
function repository(store: FakeStorage, withCopy = true): SaveRepository {
  return {
    read: () => store.getItem(KEY),
    write: (value) => store.setItem(KEY, value),
    clear: () => store.removeItem(KEY),
    backup: (value) => store.setItem(`${KEY}.backup`, value),
    readBackup: () => store.getItem(`${KEY}.backup`),
    backupRecovery: (value) => store.setItem(`${KEY}.recovery`, value),
    readRecovery: () => store.getItem(`${KEY}.recovery`),
    writeImportSource: (text) => store.setItem(`${KEY}.import-source`, text),
    readImportSource: () => store.getItem(`${KEY}.import-source`),
    ...(withCopy ? preLayout9Storage(store, KEY) : {}),
  };
}

/** A store holding `ap4` under the AP4 key and other editions' saves beside it. */
function storeWith(ap4: string | null): FakeStorage {
  const store = new FakeStorage();
  OTHER_KEYS.forEach((key, index) => store.setItem(key, `{"other":${index},"text":"${key}"}`));
  if (ap4 !== null) store.setItem(KEY, ap4);
  return store;
}
const otherKeys = (store: FakeStorage) => OTHER_KEYS.map((key) => store.map.get(key));
const layout9 = (store: FakeStorage, withCopy = true) =>
  new SaveSystem(repository(store, withCopy), 'ap4', { layout: AP4G_LAYOUT });
const layout8 = (store: FakeStorage) => new SaveSystem(repository(store), 'ap4');

const fixture = (name: string) =>
  importAp2Market(JSON.parse(readFileSync(`tests/fixtures/ap4a/${name}.json`, 'utf8')))!;
/** An AP3C fixture imported into AP4 and played on layout 8 for `ms`. */
function played(name: string, ms: number, each: (engine: GameEngine) => void = () => {}) {
  const engine = new GameEngine(fixture(name), { economy: 'ap4' });
  for (let t = 0; t < ms; t += 100) {
    each(engine);
    engine.update(100);
  }
  return engine.state;
}
const loaded8 = (text: string) => validateSave(JSON.parse(text), 'ap4')!;

/** A layout-8 market with money in every holder: piles, bag, vault, a fleeing thief. */
function holderMarket(): string {
  const state = played('ap3c-20', 120_000);
  state.cashStacks.store.amount = 4_321;
  state.office.vault = 6_789;
  state.office.accountant.carrying = 999;
  state.office.accountant.phase = 'TO_VAULT';
  const pile = cashPosition('store');
  state.security.thief = {
    x: pile.x + 30,
    y: pile.y + 40,
    phase: 'FLEEING',
    target: 'store',
    stolen: 250,
    elapsed: 0,
    path: [],
  };
  state.security.lost = 1_234;
  state.security.recovered = 567;
  return JSON.stringify(state);
}

/** A layout-8 market whose checkout line is full (nobody is served for two minutes). */
function queueMarket(): string {
  const engine = new GameEngine(fixture('ap3c-60'), { economy: 'ap4' });
  engine.checkout.update = () => {};
  for (let t = 0; t < 120_000; t += 100) engine.update(100);
  return JSON.stringify(engine.state);
}

/** A layout-8 market with a thief escorted by the police. */
function policeMarket(): string {
  const state = played('ap3c-20', 30_000);
  const pile = cashPosition('store');
  state.security.thief = {
    x: pile.x + 20,
    y: pile.y + 60,
    phase: 'ESCORTED',
    target: 'store',
    stolen: 0,
    elapsed: 0,
    path: [],
  };
  state.security.police = { x: pile.x + 45, y: pile.y + 60, path: [] };
  return JSON.stringify(state);
}

/** A new layout-8 market at expansion 3 and level 15, able to buy the office, no accountant. */
function officeReadyMarket(): string {
  const state = createInitialState('ap4');
  state.upgrades.expansion = 3;
  state.xp = xpForLevel(15);
  state.money = 1_000_000;
  state.totalServed = 1_000;
  applyUpgradeEffects(state);
  return JSON.stringify(state);
}

const holders = (state: GameState) => {
  const ledger = cashLedger(state);
  return { ...ledger, piles: { ...ledger.piles } };
};

describe('AP4G-C3 migration 8 → 9 on load', () => {
  it('validates, copies the original byte-exact once, then opens the market on layout 9', () => {
    const original = holderMarket();
    const store = storeWith(original);
    const others = otherKeys(store);
    const before = loaded8(original);
    const saves = layout9(store);
    const state = saves.load();

    expect(saves.status).toBe('loaded');
    expect(saves.lastError).toBeNull();
    expect(saves.migration).toEqual({
      status: 'migrated',
      annex: 'grant',
      backup: 'written',
      problems: [],
    });
    expect(state.layoutVersion).toBe(AP4G_LAYOUT);
    // The copy and its metadata, verified against the text.
    const copy = store.map.get(`${KEY}${PRE_LAYOUT9_SUFFIX}`)!;
    expect(copy).toBe(original);
    const meta = readPreLayout9Meta(store.map.get(`${KEY}${PRE_LAYOUT9_META_SUFFIX}`))!;
    expect(meta).toMatchObject({
      format: 'KurdMart-pre-layout9',
      fromLayout: 8,
      toLayout: 9,
      length: original.length,
      hash: textHash(original),
      elapsed: before.elapsed,
      money: before.money,
    });
    // The main save is not touched by the load; the first save writes layout 9.
    expect(store.map.get(KEY)).toBe(original);
    // Every holder, amount and total as loaded on layout 8.
    expect(holders(state)).toEqual(holders(before));
    expect(state.security.thief).toMatchObject({ phase: 'FLEEING', target: 'store', stolen: 250 });
    expect(state.office.accountant).toMatchObject({ carrying: 999, phase: 'TO_VAULT' });
    expect(state.security).toMatchObject({ lost: 1_234, recovered: 567 });
    expect(state.officeAnnex).toEqual({ source: 'grant', paid: 0, at: Math.floor(before.elapsed) });
    expect(layout9MigrationProblems(before, state)).toEqual([]);
    expect(stateDifferences(before, state)).toEqual([]);

    expect(saves.save(state)).toBe(true);
    const written = JSON.parse(store.map.get(KEY)!) as GameState;
    expect(written.layoutVersion).toBe(AP4G_LAYOUT);
    expect(written.officeAnnex).toEqual(state.officeAnnex);
    expect(store.map.get(`${KEY}${PRE_LAYOUT9_SUFFIX}`)).toBe(original);
    expect(otherKeys(store)).toEqual(others);
  });

  it('is idempotent: later loads and autosaves never migrate or copy again', () => {
    const original = holderMarket();
    const store = storeWith(original);
    const first = layout9(store);
    const engine = new GameEngine(first.load(), { economy: 'ap4', layout: AP4G_LAYOUT });
    const meta = store.map.get(`${KEY}${PRE_LAYOUT9_META_SUFFIX}`);
    for (let round = 0; round < 3; round++) {
      for (let t = 0; t < 5_000; t += 100) engine.update(100);
      expect(first.save(engine.state)).toBe(true);
    }
    const again = layout9(store);
    const state = again.load();
    expect(again.migration).toBeNull();
    expect(again.status).toBe('loaded');
    expect(holders(state)).toEqual(holders(engine.state));
    expect(state.officeAnnex).toEqual(engine.state.officeAnnex);
    expect(again.save(state)).toBe(true);
    expect(store.map.get(`${KEY}${PRE_LAYOUT9_SUFFIX}`)).toBe(original);
    expect(store.map.get(`${KEY}${PRE_LAYOUT9_META_SUFFIX}`)).toBe(meta);
    // Migrating a layout-9 market is refused, not repeated.
    expect(() => migrateToLayout9(state)).toThrow();
  });

  it('grants the annex free only to eligible markets and keeps a purchased one', () => {
    const fresh = createInitialState('ap4');
    expect(layout9GrantEligible(fresh)).toBe(false);
    expect(migrateToLayout9(fresh).officeAnnex).toBeUndefined();
    const vault = structuredClone(fresh);
    vault.office.vault = 1;
    expect(migrateToLayout9(vault).officeAnnex).toMatchObject({ source: 'grant', paid: 0 });
    const accountant = structuredClone(fresh);
    accountant.upgrades.accountant = 1;
    expect(migrateToLayout9(accountant).officeAnnex).toMatchObject({ source: 'grant', paid: 0 });
    const bag = structuredClone(accountant);
    bag.office.accountant.carrying = 5;
    expect(layout9GrantEligible(bag)).toBe(true);
    // No charge: the balance is the same.
    expect(migrateToLayout9(vault).money).toBe(vault.money);

    // A market that bought its office on layout 9 keeps source and paid through save and load.
    const store = storeWith(officeReadyMarket());
    const saves = layout9(store);
    const engine = new GameEngine(saves.load(), { economy: 'ap4', layout: AP4G_LAYOUT });
    expect(saves.migration).toMatchObject({ status: 'migrated', annex: 'none' });
    const price = officePrice(engine.state);
    expect(engine.purchaseOffice().ok).toBe(true);
    expect(saves.save(engine.state)).toBe(true);
    const reloaded = layout9(store).load();
    expect(reloaded.officeAnnex).toEqual({
      source: 'purchase',
      paid: price,
      at: engine.state.officeAnnex!.at,
    });
  });

  it('keeps every holder through layout-9 save and reload, including bag and thief', () => {
    const store = storeWith(holderMarket());
    const saves = layout9(store);
    const state = saves.load();
    const expected = holders(state);
    expect(expected.bag).toBe(999);
    expect(expected.thief).toBe(250);
    expect(saves.save(state)).toBe(true);
    const reloaded = layout9(store).load();
    expect(holders(reloaded)).toEqual(expected);
    expect(reloaded.security).toMatchObject({ lost: 1_234, recovered: 567 });
    expect(reloaded.security.thief).toMatchObject({ phase: 'FLEEING', stolen: 250 });
  });

  it('repairs positions safely: actors stand and route on layout 9 (full line, thief, police)', () => {
    const access = (state: GameState, point: Vec2, kind: VaultAccess) =>
      canStand(state, point, kind) &&
      (walkRoute(state, point, GAME_CONFIG.playerStart, kind).length > 0 ||
        (point.x === GAME_CONFIG.playerStart.x && point.y === GAME_CONFIG.playerStart.y));
    for (const text of [queueMarket(), holderMarket(), policeMarket()]) {
      const before = loaded8(text);
      const store = storeWith(text);
      const saves = layout9(store);
      const state = saves.load();
      expect(saves.migration?.status).toBe('migrated');
      expect(state.customers.map(({ id }) => id)).toEqual(before.customers.map(({ id }) => id));
      const inside = state.customers.filter(
        ({ state: phase }) => !['ENTERING', 'LEAVING'].includes(phase),
      );
      const stuck = [
        ...(access(state, state.player, 'manager') ? [] : ['player']),
        ...state.workers.filter((w) => !access(state, w, 'staff')).map((w) => `worker ${w.id}`),
        ...inside.filter((c) => !access(state, c, 'public')).map((c) => `shopper ${c.id}`),
        ...(state.security.thief && !access(state, state.security.thief, 'public')
          ? ['thief']
          : []),
        ...(state.security.police && !access(state, state.security.police, 'public')
          ? ['police']
          : []),
        ...(state.upgrades.accountant && !access(state, state.office.accountant, 'accountant')
          ? ['accountant']
          : []),
      ];
      expect(stuck).toEqual([]);
      // The line keeps its order and size.
      const line = (s: GameState) =>
        s.customers
          .filter((c) => ['QUEUEING', 'PAYING', 'MOVING_TO_CHECKOUT'].includes(c.state))
          .map((c) => c.id);
      expect(line(state)).toEqual(line(before));
      // The market runs on: money moves only between holders.
      const engine = new GameEngine(state, { economy: 'ap4', layout: AP4G_LAYOUT });
      const invariant = () =>
        cashLedger(engine.state).total - engine.state.totalEarned + engine.state.security.lost;
      const base = invariant();
      for (let t = 0; t < 60_000; t += 100) engine.update(100);
      expect(invariant()).toBe(base);
    }
    // The full line really was full.
    const queued = loaded8(queueMarket()).customers.filter((c) => c.state === 'QUEUEING');
    expect(queued.length).toBeGreaterThanOrEqual(8);
    const escorted = layout9(storeWith(policeMarket())).load().security;
    expect(escorted.thief?.phase).toBe('ESCORTED');
    expect(escorted.police).not.toBeNull();
  });
});

describe('AP4G-C3 migration: fail closed', () => {
  it('blocks a migration that fails validation: nothing written, export offered', () => {
    const original = holderMarket();
    const store = storeWith(original);
    const snapshot = store.snapshot();
    const saves = new SaveSystem(repository(store), 'ap4', {
      layout: AP4G_LAYOUT,
      migrate: (state) => {
        const moved = migrateToLayout9(state);
        moved.money += 1;
        return moved;
      },
    });
    const state = saves.load();
    expect(saves.migration?.status).toBe('blocked');
    expect(saves.migration?.backup).toBe('not-attempted');
    expect(saves.migration?.problems.join('\n')).toContain('ledger wallet');
    expect(saves.status).toBe('unavailable');
    expect(saves.lastError).toBe(UNSAVED);
    expect(saves.save(state)).toBe(false);
    expect(store.snapshot()).toEqual(snapshot);
    expect(saves.export(state)).toContain('KurdMart-backup');
  });

  it('blocks when the copy cannot be written or read back, and retries cleanly later', () => {
    const original = holderMarket();
    const cases: [string, (store: FakeStorage) => void, boolean][] = [
      ['no copy storage', () => {}, false],
      ['copy write fails', (s) => (s.failSet = (key) => key.endsWith(PRE_LAYOUT9_SUFFIX)), true],
      [
        'metadata write fails',
        (s) => (s.failSet = (key) => key.endsWith(PRE_LAYOUT9_META_SUFFIX)),
        true,
      ],
      [
        'copy reads back altered',
        (s) =>
          (s.alterGet = (key, value) =>
            key.endsWith(PRE_LAYOUT9_SUFFIX) ? value.slice(0, -1) : value),
        true,
      ],
    ];
    for (const [name, breakIt, withCopy] of cases) {
      const store = storeWith(original);
      breakIt(store);
      const saves = layout9(store, withCopy);
      const state = saves.load();
      expect(saves.migration, name).toMatchObject({ status: 'blocked', backup: 'failed' });
      expect(saves.status, name).toBe('unavailable');
      expect(saves.lastError, name).toBe(UNSAVED);
      expect(saves.save(state), name).toBe(false);
      expect(store.map.get(KEY), name).toBe(original);
      expect(store.map.has(`${KEY}.backup`), name).toBe(false);
      // With working storage, the next load migrates; the copy is the original.
      store.failSet = () => false;
      store.alterGet = (_key, value) => value;
      const retry = layout9(store);
      retry.load();
      expect(retry.migration?.status, name).toBe('migrated');
      expect(store.map.get(`${KEY}${PRE_LAYOUT9_SUFFIX}`), name).toBe(original);
    }
  });

  it('keeps a damaged copy and refuses to migrate over another text', () => {
    const original = holderMarket();
    const store = storeWith(original);
    store.setItem(`${KEY}${PRE_LAYOUT9_SUFFIX}`, 'something else');
    const saves = layout9(store);
    saves.load();
    expect(saves.migration).toMatchObject({ status: 'blocked', backup: 'failed' });
    expect(store.map.get(`${KEY}${PRE_LAYOUT9_SUFFIX}`)).toBe('something else');
    expect(store.map.get(KEY)).toBe(original);
  });

  it('the layout-8 build refuses a layout-9 save and never writes over it', () => {
    const store = storeWith(holderMarket());
    const saves9 = layout9(store);
    expect(saves9.save(saves9.load())).toBe(true);
    const stored = store.map.get(KEY)!;
    const old = layout8(store);
    const opened = old.load();
    expect(old.status).toBe('invalid');
    expect(opened.layoutVersion).toBe(SUPERMARKET_LAYOUT);
    expect(old.save(opened)).toBe(false);
    expect(old.save(JSON.parse(stored) as GameState)).toBe(false);
    expect(store.map.get(KEY)).toBe(stored);
    // An unknown layout is refused the same way by a layout-9 build.
    const future = JSON.stringify({ ...(JSON.parse(stored) as object), layoutVersion: 10 });
    store.setItem(KEY, future);
    const newer = layout9(store);
    expect(newer.save(newer.load())).toBe(false);
    expect(newer.status).toBe('invalid');
    expect(store.map.get(KEY)).toBe(future);
  });

  it('leaves other editions alone and converts AP2 only on an explicit import, onto layout 9', () => {
    const ap2 = readFileSync('tests/fixtures/ap4a/ap3c-20.json', 'utf8');
    const store = storeWith(null);
    store.setItem(`${FLIGHT_KEY}.ap2`, ap2);
    const others = otherKeys(store);
    const saves = layout9(store);
    const opened = saves.load();
    expect(saves.status).toBe('idle');
    expect(opened.layoutVersion).toBe(AP4G_LAYOUT);
    expect(opened.supply?.conversion).toBeUndefined();
    expect(store.map.has(KEY)).toBe(false);
    const imported = saves.importFrom({ read: () => store.getItem(`${FLIGHT_KEY}.ap2`) })!;
    expect(imported.layoutVersion).toBe(AP4G_LAYOUT);
    expect(imported.supply?.conversion?.source).toBe('ap2');
    expect((JSON.parse(store.map.get(KEY)!) as GameState).layoutVersion).toBe(AP4G_LAYOUT);
    expect(otherKeys(store)).toEqual(others);
    // A layout-8 AP4 backup restored in a layout-9 build lands on layout 9.
    const preview = saves.previewImport(holderMarket());
    expect(preview.layoutVersion).toBe(AP4G_LAYOUT);
    expect(holders(preview)).toEqual(holders(loaded8(holderMarket())));
  });

  it('copies a never-opened layout-8 original before an import replaces it', () => {
    const original = holderMarket();
    const store = storeWith(original);
    const saves = layout9(store);
    const ap2 = readFileSync('tests/fixtures/ap4a/ap3c-20.json', 'utf8');
    expect(saves.importFrom({ read: () => ap2 })).not.toBeNull();
    expect(store.map.get(`${KEY}${PRE_LAYOUT9_SUFFIX}`)).toBe(original);
    expect(store.map.get(`${KEY}.recovery`)).toBe(original);
    // Without copy storage the import is refused and nothing changes.
    const plain = storeWith(original);
    const refused = layout9(plain, false);
    expect(refused.importFrom({ read: () => ap2 })).toBeNull();
    expect(plain.map.get(KEY)).toBe(original);
  });
});

describe('AP4G-C3 rollback 9 → 8 and restore', () => {
  it('refunds a purchased office once; repeated rollback, reload or re-migration add nothing', () => {
    const store = storeWith(officeReadyMarket());
    const saves = layout9(store);
    const engine = new GameEngine(saves.load(), { economy: 'ap4', layout: AP4G_LAYOUT });
    const price = officePrice(engine.state);
    expect(engine.purchaseOffice().ok).toBe(true);
    expect(engine.purchaseUpgrade('accountant')).toBe(true);
    expect(saves.save(engine.state)).toBe(true);
    const stored9 = store.map.get(KEY)!;
    const before = validateSave(JSON.parse(stored9), 'ap4', AP4G_LAYOUT)!;

    const result = saves.rollbackLayout9();
    expect(result).toEqual({ ok: true, refund: price });
    const rolled = loaded8(store.map.get(KEY)!);
    expect(rolled.layoutVersion).toBe(SUPERMARKET_LAYOUT);
    expect(rolled.officeAnnex).toBeUndefined();
    expect(rolled.money).toBe(before.money + price);
    expect(rolled.upgrades).toEqual(before.upgrades);
    expect(layout8RollbackProblems(before, rolled, price)).toEqual([]);
    expect(store.map.get(`${KEY}.recovery`)).toBe(stored9);
    // This session's layout-9 game cannot save over the rollback.
    expect(saves.save(engine.state)).toBe(false);
    const rolledText = store.map.get(KEY)!;

    // Again, and from a fresh start: nothing on layout 9 is left to refund.
    expect(saves.rollbackLayout9()).toMatchObject({ ok: false, refund: 0, reason: 'not-layout9' });
    expect(layout9(store).rollbackLayout9()).toMatchObject({ ok: false, refund: 0 });
    expect(store.map.get(KEY)).toBe(rolledText);

    // The layout-8 build plays on from it; its saves keep the refunded balance.
    const old = layout8(store);
    const reopened = old.load();
    expect(old.status).toBe('loaded');
    expect(reopened.money).toBe(before.money + price);
    expect(old.save(reopened)).toBe(true);

    // Updating again: the market has an accountant, so the annex is granted free. No charge,
    // no refund on the next rollback; the first original stays the copy.
    const copy = store.map.get(`${KEY}${PRE_LAYOUT9_SUFFIX}`);
    const again = layout9(store);
    const remigrated = again.load();
    expect(again.migration).toMatchObject({ status: 'migrated', annex: 'grant', backup: 'kept' });
    expect(remigrated.money).toBe(before.money + price);
    expect(store.map.get(`${KEY}${PRE_LAYOUT9_SUFFIX}`)).toBe(copy);
    expect(store.map.get(`${KEY}.recovery`)).toBe(store.map.get(KEY));
    expect(again.save(remigrated)).toBe(true);
    expect(again.rollbackLayout9()).toEqual({ ok: true, refund: 0 });
    expect(loaded8(store.map.get(KEY)!).money).toBe(before.money + price);
  });

  it('refunds nothing for a granted office and keeps every holder', () => {
    const store = storeWith(holderMarket());
    const saves = layout9(store);
    const state = saves.load();
    expect(saves.save(state)).toBe(true);
    expect(saves.rollbackLayout9()).toEqual({ ok: true, refund: 0 });
    const rolled = loaded8(store.map.get(KEY)!);
    expect(holders(rolled)).toEqual(holders(state));
    expect(rolled.security).toMatchObject({ lost: 1_234, recovered: 567 });
    expect(stateDifferences(state, rolled)).toEqual([]);
  });

  it('writes only layout-8 fields that the layout-8 build reads back unchanged', () => {
    const original = holderMarket();
    const store = storeWith(original);
    const saves = layout9(store);
    expect(saves.save(saves.load())).toBe(true);
    expect(saves.rollbackLayout9().ok).toBe(true);
    const rolled = JSON.parse(store.map.get(KEY)!) as Record<string, unknown>;
    const known = new Set([
      ...Object.keys(JSON.parse(original) as object),
      ...Object.keys(createInitialState('ap4')),
    ]);
    expect(Object.keys(rolled).filter((key) => !known.has(key))).toEqual([]);
    expect(rolled.layoutVersion).toBe(SUPERMARKET_LAYOUT);
    const reread = loaded8(JSON.stringify(rolled));
    expect(JSON.stringify(reread)).toBe(JSON.stringify(rolled));
  });

  it('refuses a rollback that would not keep the market whole', () => {
    const store = storeWith(officeReadyMarket());
    const saves = layout9(store);
    const engine = new GameEngine(saves.load(), { economy: 'ap4', layout: AP4G_LAYOUT });
    expect(engine.purchaseOffice().ok).toBe(true);
    expect(saves.save(engine.state)).toBe(true);
    const state = validateSave(JSON.parse(store.map.get(KEY)!), 'ap4', AP4G_LAYOUT)!;
    const rolled = rollbackToLayout8(state);
    expect(layout8RollbackProblems(state, rolled.state, rolled.refund)).toEqual([]);
    // A second refund, a lost bag or a changed total is caught.
    const twice = structuredClone(rolled.state);
    twice.money += rolled.refund;
    expect(layout8RollbackProblems(state, twice, rolled.refund).join()).toContain('ledger wallet');
    const bag = structuredClone(rolled.state);
    bag.office.accountant.carrying += 1;
    expect(layout8RollbackProblems(state, bag, rolled.refund).join()).toContain('ledger bag');
    // Storage without a recovery copy: nothing is written.
    const stored = store.map.get(KEY)!;
    const bare = new SaveSystem(
      { read: () => store.getItem(KEY), write: (v) => store.setItem(KEY, v), clear: () => {} },
      'ap4',
    );
    expect(bare.rollbackLayout9()).toMatchObject({ ok: false, reason: 'storage' });
    expect(store.map.get(KEY)).toBe(stored);
  });

  it('restores the byte-exact original only on confirmation, keeping the replaced market', () => {
    const original = holderMarket();
    const store = storeWith(original);
    const saves = layout9(store);
    const engine = new GameEngine(saves.load(), { economy: 'ap4', layout: AP4G_LAYOUT });
    for (let t = 0; t < 10_000; t += 100) engine.update(100);
    expect(saves.save(engine.state)).toBe(true);
    const current = store.map.get(KEY)!;
    const others = otherKeys(store);

    const info = saves.preLayout9Backup()!;
    expect(info.intact).toBe(true);
    expect(info.meta?.elapsed).toBe(loaded8(original).elapsed);
    expect(info.meta!.elapsed).toBeLessThan(engine.state.elapsed);

    expect(saves.restorePreLayout9(false)).toEqual({ ok: false, reason: 'unconfirmed' });
    expect(store.map.get(KEY)).toBe(current);
    expect(saves.restorePreLayout9(true)).toEqual({ ok: true });
    expect(store.map.get(KEY)).toBe(original);
    expect(store.map.get(`${KEY}.recovery`)).toBe(current);
    expect(store.map.get(`${KEY}${PRE_LAYOUT9_SUFFIX}`)).toBe(original);
    expect(saves.save(engine.state)).toBe(false);
    expect(otherKeys(store)).toEqual(others);

    // A damaged or missing copy restores nothing.
    store.setItem(`${KEY}${PRE_LAYOUT9_SUFFIX}`, `${original} `);
    store.setItem(KEY, current);
    expect(layout9(store).restorePreLayout9(true)).toEqual({ ok: false, reason: 'damaged' });
    expect(store.map.get(KEY)).toBe(current);
    const empty = storeWith(current);
    expect(layout9(empty).restorePreLayout9(true)).toEqual({ ok: false, reason: 'missing' });
    expect(empty.map.get(KEY)).toBe(current);
  });
});

describe('AP4G-C3 equality checks', () => {
  it('reports any change beyond the annex and position repair', () => {
    const before = loaded8(holderMarket());
    const after = migrateToLayout9(before);
    expect(layout9MigrationProblems(before, after)).toEqual([]);
    const cases: [string, (state: GameState) => void][] = [
      ['money', (s) => (s.money += 1)],
      ['bag', (s) => (s.office.accountant.carrying -= 1)],
      ['thief', (s) => (s.security.thief!.stolen = 0)],
      ['security.lost', (s) => (s.security.lost += 1)],
      ['xp', (s) => (s.xp += 1)],
      ['upgrades', (s) => (s.upgrades.helpers += 1)],
      ['career', (s) => (s.career.contractsCompleted += 1)],
      ['workers', (s) => (s.workers[0].basket.tomato += 1)],
      ['supply', (s) => (s.supply!.stock.tomato += 1)],
      ['customers', (s) => s.customers.pop()],
      ['officeAnnex', (s) => (s.officeAnnex = { source: 'purchase', paid: 5, at: 0 })],
    ];
    for (const [name, change] of cases) {
      const broken = structuredClone(after);
      change(broken);
      expect(layout9MigrationProblems(before, broken).length, name).toBeGreaterThan(0);
    }
  });
});
