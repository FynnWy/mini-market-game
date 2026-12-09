/**
 * AP4B saves and the explicit AP2 copy import (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §7, §9
 * criterion 8): separate version-4 markets, refused across builds; the import conserves money
 * plus credit, goods, levels, staff, orders, cash and goals, credits retired levels once and
 * labels the credit as reconstructed, and never writes its source.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MACHINES } from '../src/game/data/machines';
import { PRODUCTS } from '../src/game/data/products';
import { palletCapacity } from '../src/game/data/supplyEconomy';
import { importAp2Market, retiredLevelCredits } from '../src/game/systems/Ap4Import';
import { GameEngine } from '../src/game/systems/GameEngine';
import { itemCount } from '../src/game/systems/InventorySystem';
import {
  SaveSystem,
  createInitialState,
  saveMatchesEconomy,
  validateSave,
} from '../src/game/systems/SaveSystem';
import type { GameState, ProductId, SaveRepository } from '../src/game/types';

const FIXTURES = { 'ap3c-20': 2_305, 'ap3c-60': 60_144, 'ap3c-240': 327_339 } as const;
const text = (name: string) => readFileSync(`tests/fixtures/ap4a/${name}.json`, 'utf8');

class MemoryRepository implements SaveRepository {
  value: string | null = null;
  backups: string[] = [];
  recovery: string | null = null;
  importSource: string | null = null;
  read = () => this.value;
  write = (value: string) => void (this.value = value);
  clear = () => void (this.value = null);
  backup = (value: string) => void this.backups.push(value);
  backupRecovery = (value: string) => void (this.recovery = value);
  readRecovery = () => this.recovery;
  writeImportSource = (value: string) => void (this.importSource = value);
  readImportSource = () => this.importSource;
}
/** A source that must never be written. */
const readOnly = (value: string): Pick<SaveRepository, 'read'> & SaveRepository => ({
  read: () => value,
  write: () => {
    throw new Error('source written');
  },
  clear: () => {
    throw new Error('source cleared');
  },
});

/** Goods of each product, wherever they are, in an AP2 market (fields and processors). */
function ap2Goods(state: GameState): Record<ProductId, number> {
  const total = Object.fromEntries(PRODUCTS.map(({ id }) => [id, 0])) as Record<ProductId, number>;
  for (const { id } of PRODUCTS)
    total[id] +=
      state.farms[id].plots.reduce((sum, plot) => sum + plot.ready, 0) +
      state.shelves[id] +
      state.returnedStock[id] +
      state.inventory[id] +
      state.workers.reduce((sum, worker) => sum + worker.basket[id], 0) +
      state.customers.reduce((sum, customer) => sum + customer.basket[id], 0);
  for (const machine of MACHINES) {
    total[machine.input] += state.machines[machine.id].input;
    total[machine.output] +=
      state.machines[machine.id].processing + state.machines[machine.id].output;
  }
  return total;
}
function ap4Goods(state: GameState): Record<ProductId, number> {
  const total = ap2Goods(state);
  for (const { id } of PRODUCTS) total[id] += state.supply!.stock[id];
  return total;
}

describe('AP4B saves', () => {
  it('a new AP4 market: version 4, layout 8, supply, no fields, a full tomato pallet', () => {
    const state = createInitialState('ap4');
    expect(state).toMatchObject({ version: 4, economy: 'ap4', layoutVersion: 8 });
    expect(state.ap2).toBeDefined();
    expect(state.supply!.stock.tomato).toBe(palletCapacity(state, 'tomato'));
    expect(PRODUCTS.every(({ id }) => state.farms[id].plots.every((plot) => !plot.ready))).toBe(
      true,
    );
    expect(state.office.accountant.x).toBeGreaterThan(
      createInitialState('ap2').office.accountant.x,
    );
  });

  it('round-trips through its own SaveSystem; every other build refuses it and vice versa', () => {
    const repo = new MemoryRepository();
    const saves = new SaveSystem(repo, 'ap4');
    const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
    for (let t = 0; t < 20_000; t += 50) engine.update(50);
    engine.state.supply!.stock.tomato = 999; // above capacity: kept
    expect(saves.save(engine.state)).toBe(true);
    const loaded = saves.load();
    expect(loaded.supply!.stock).toEqual(engine.state.supply!.stock);
    expect(loaded.supply!.delivered).toBe(engine.state.supply!.delivered);
    expect(loaded.layoutVersion).toBe(8);
    const raw = JSON.parse(repo.value!) as unknown;
    expect(saveMatchesEconomy(raw, 'ap4')).toBe(true);
    expect(saveMatchesEconomy(raw, 'ap2')).toBe(false);
    expect(saveMatchesEconomy(raw, 'flight')).toBe(false);
    expect(validateSave(raw, 'ap2')).toBeNull();
    expect(validateSave(raw, 'flight')).toBeNull();
    expect(new SaveSystem(new MemoryRepository(), 'ap2').save(loaded)).toBe(false);
    expect(new SaveSystem(new MemoryRepository()).save(loaded)).toBe(false);
    expect(saves.save(createInitialState('ap2'))).toBe(false);
    expect(validateSave(JSON.parse(text('ap3c-60')), 'ap4')).toBeNull();
  });

  it('each engine refuses the other markets', () => {
    expect(() => new GameEngine(createInitialState('ap4'))).toThrow(/AP4 economy engine option/);
    expect(() => new GameEngine(createInitialState('ap4'), { economy: 'ap2' })).toThrow(
      /AP4 economy engine option/,
    );
    expect(() => new GameEngine(createInitialState('ap2'), { economy: 'ap4' })).toThrow(
      /AP4 market/,
    );
    expect(() => new GameEngine(createInitialState(), { economy: 'ap4' })).toThrow(/AP4 market/);
  });
});

describe('AP4B import of an AP2 market', () => {
  for (const [name, credit] of Object.entries(FIXTURES))
    it(`${name}: credit ${credit}, conserved and labelled`, () => {
      const source = text(name);
      const before = validateSave(JSON.parse(source), 'ap2')!;
      const after = importAp2Market(JSON.parse(source))!;
      const conversion = after.supply!.conversion!;
      expect(conversion.credit).toBe(credit);
      expect(conversion.creditBasis).toBe('reconstructed-from-cost-function');
      expect(conversion.source).toBe('ap2');
      expect(conversion.levels.reduce((sum, entry) => sum + entry.amount, 0)).toBe(credit);
      expect(Number.isSafeInteger(after.money)).toBe(true);
      expect(after.money).toBe(before.money + credit);
      // Retired levels gone, everything else as it was.
      for (const entry of conversion.levels) {
        expect(before.upgrades[entry.id]).toBe(entry.from);
        expect(after.upgrades[entry.id]).toBe(entry.to);
      }
      const changed = new Set(conversion.levels.map((entry) => entry.id));
      for (const id of Object.keys(before.upgrades) as Array<keyof typeof before.upgrades>)
        if (!changed.has(id)) expect(after.upgrades[id], id).toBe(before.upgrades[id]);
      // Goods: every item of every product is still there, on a pallet or where it was.
      expect(ap4Goods(after)).toEqual(ap2Goods(before));
      const moved = conversion.goods.reduce((sum, entry) => sum + entry.amount, 0);
      expect(PRODUCTS.reduce((sum, { id }) => sum + after.supply!.stock[id], 0)).toBe(moved);
      for (const machine of MACHINES)
        expect(after.machines[machine.id]).toMatchObject({ input: 0, output: 0, processing: 0 });
      // Staff, baskets, orders, cash, goals, departments and products.
      expect(after.workers.map((worker) => worker.basket)).toEqual(
        before.workers.map((worker) => worker.basket),
      );
      expect(after.workers.every((worker) => worker.task === 'idle')).toBe(true);
      expect(after.unlockedProducts).toEqual(before.unlockedProducts);
      for (const key of ['totalServed', 'totalEarned', 'xp', 'totalWalkouts'] as const)
        expect(after[key]).toBe(before[key]);
      expect(after.cashStacks).toEqual(before.cashStacks);
      expect(after.office.vault).toBe(before.office.vault);
      expect(after.career.claimed).toEqual(before.career.claimed);
      expect(after.ap2!.departments).toEqual(before.ap2!.departments);
      expect(after.ap2!.bookedSales).toBe(before.ap2!.bookedSales);
      expect(after.customers.map((customer) => customer.basket)).toEqual(
        before.customers.map((customer) => customer.basket),
      );
      expect(after).toMatchObject({ version: 4, economy: 'ap4', layoutVersion: 8 });
      // The credit equals the reconstruction on the source and is shown level by level.
      expect(retiredLevelCredits(before)).toEqual(conversion.levels);
      // It loads and runs as an AP4 market, and its save round-trips unchanged.
      const reloaded = validateSave(JSON.parse(JSON.stringify(after)), 'ap4')!;
      expect(reloaded.supply).toEqual(after.supply);
      expect(reloaded.money).toBe(after.money);
      const engine = new GameEngine(after, { economy: 'ap4' });
      for (let t = 0; t < 10_000; t += 50) engine.update(50);
      expect(itemCount(engine.state.inventory)).toBeGreaterThanOrEqual(0);
    });

  it('is idempotent and never writes its source; AP4 markets are not importable', () => {
    const source = text('ap3c-60');
    const repo = new MemoryRepository();
    const saves = new SaveSystem(repo, 'ap4');
    const first = saves.importFrom(readOnly(source))!;
    expect(first.supply!.conversion!.credit).toBe(60_144);
    expect(repo.importSource).toBe(source);
    const second = saves.importFrom(readOnly(source))!;
    // A second import replaces the market: the same money, never a second credit.
    expect(second.money).toBe(first.money);
    expect(JSON.parse(repo.value!)).toEqual(JSON.parse(JSON.stringify(second)));
    expect(repo.recovery).not.toBeNull();
    expect(importAp2Market(JSON.parse(repo.value!))).toBeNull();
    expect(importAp2Market(createInitialState('ap4'))).toBeNull();
    expect(importAp2Market(createInitialState())).toBeNull();
    // Not available outside the AP4 build.
    expect(new SaveSystem(new MemoryRepository(), 'ap2').importFrom(readOnly(source))).toBeNull();
  });

  it('the backup import converts an AP2 backup and keeps it as the import source', () => {
    const repo = new MemoryRepository();
    const saves = new SaveSystem(repo, 'ap4');
    const backup = new SaveSystem(new MemoryRepository(), 'ap2').export(
      validateSave(JSON.parse(text('ap3c-20')), 'ap2')!,
    );
    const preview = saves.previewImport(backup);
    expect(preview.supply!.conversion!.credit).toBe(2_305);
    expect(saves.restore(backup)).toBe(true);
    expect(repo.importSource).toBe(backup);
    // An AP4 backup restores as it is, with no import source written.
    const again = new MemoryRepository();
    const ap4Saves = new SaveSystem(again, 'ap4');
    expect(ap4Saves.restore(ap4Saves.export(preview))).toBe(true);
    expect(again.importSource).toBeNull();
    expect(JSON.parse(again.value!).supply.conversion.credit).toBe(2_305);
    // Flight backups are refused in the AP4 build.
    expect(() => saves.previewImport(JSON.stringify(createInitialState()))).toThrow(
      /without departments/,
    );
  });
});
