/**
 * AP4E economy (docs/AP4EF_PLAYTEST_POLISH.md BAL-02, BAL-03, BAL-05): AP4 staff prices, the
 * stock-worker cap with kept larger teams, and the engine's authoritative upgrade preview with
 * quotes that are checked again at purchase. Flight Edition and AP2 prices stay unchanged.
 */
import { describe, expect, it } from 'vitest';
import { AP4_ECONOMY } from '../src/game/data/ap4Economy';
import {
  AP2_PRICING,
  AP4_PRICING,
  DEPARTMENTS,
  departmentDefinition,
  levelCost,
} from '../src/game/data/departmentEconomy';
import type { DepartmentOfferPreview, DepartmentUpgrade } from '../src/game/data/departments';
import { productById } from '../src/game/data/products';
import { salePrice, upgradeCost, upgradeLimit } from '../src/game/data/upgrades';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import type { UpgradeId } from '../src/game/types';

const ap4Engine = (money = 0): GameEngine => {
  const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
  engine.state.money = money;
  engine.drainEvents();
  return engine;
};
const ap2Engine = (money = 0): GameEngine => {
  const engine = new GameEngine(createInitialState('ap2'), { economy: 'ap2' });
  engine.state.money = money;
  engine.drainEvents();
  return engine;
};
const priceAt = (economy: 'flight' | 'ap2' | 'ap4', id: UpgradeId, level: number) => {
  const state = createInitialState(economy);
  state.upgrades[id] = level;
  return upgradeCost(state, id);
};
const upgradeView = (engine: GameEngine, kind: DepartmentUpgrade, id = 'tomato') =>
  engine
    .getDepartmentViews()
    .find((view) => view.id === id)!
    .upgrades.find((upgrade) => upgrade.kind === kind)!;

describe('AP4E staff prices (BAL-02)', () => {
  it('AP4 sellers cost twice the AP2 price at every place; quality and speed keep theirs', () => {
    expect(AP4_PRICING.hireFactor).toBe(2 * AP2_PRICING.hireFactor);
    const tomato = departmentDefinition('tomato');
    expect([0, 1, 2, 3].map((n) => levelCost(tomato, 'staff', n, AP4_PRICING))).toEqual([
      120, 600, 14_400, 312_000,
    ]);
    expect([0, 1, 2, 3].map((n) => levelCost(tomato, 'staff', n))).toEqual([
      60, 300, 7_200, 156_000,
    ]);
    for (const definition of DEPARTMENTS)
      for (const kind of ['quality', 'speed'] as const)
        for (const level of [1, 9, 10, 24, 99])
          expect(levelCost(definition, kind, level, AP4_PRICING)).toBe(
            levelCost(definition, kind, level, AP2_PRICING),
          );
  });

  it('the AP4 department view and purchase use AP4 seller prices; AP2 keeps $60', () => {
    const ap4 = ap4Engine(119);
    expect(upgradeView(ap4, 'staff')).toMatchObject({ cost: 120, available: false });
    expect(ap4.purchaseDepartmentUpgrade('tomato', 'staff')).toEqual({
      ok: false,
      reason: 'Need $1 more',
    });
    ap4.state.money = 120;
    expect(ap4.purchaseDepartmentUpgrade('tomato', 'staff')).toMatchObject({ ok: true, cost: 120 });
    expect(ap4.state.money).toBe(0);
    expect(upgradeView(ap4, 'staff').cost).toBe(600);
    expect(upgradeView(ap4, 'quality').cost).toBe(30);
    expect(upgradeView(ap4, 'speed').cost).toBe(45);

    const ap2 = ap2Engine(60);
    expect(upgradeView(ap2, 'staff').cost).toBe(60);
    expect(ap2.purchaseDepartmentUpgrade('tomato', 'staff')).toMatchObject({ ok: true, cost: 60 });
  });

  it('the first AP4 cashier costs $350; later cashier levels and other economies keep theirs', () => {
    expect(priceAt('ap4', 'cashier', 0)).toBe(AP4_ECONOMY.staff.cashierHire);
    expect(priceAt('ap4', 'cashier', 0)).toBe(350);
    for (const level of [1, 2, 4, 5, 7])
      expect(priceAt('ap4', 'cashier', level)).toBe(priceAt('ap2', 'cashier', level));
    expect(priceAt('ap2', 'cashier', 0)).toBe(150);
    expect(priceAt('flight', 'cashier', 0)).toBe(150);
  });

  it('AP4 stock workers: $450, then 1.9 times dearer, later ones at half a minute of income', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((level) => priceAt('ap4', 'helpers', level))).toEqual([
      450, 855, 1_800, 23_108, 128_098, 575_636, 1_548_779, 2_960_214,
    ]);
    // The income part follows store capacity: worker 5 opens at player level 20, like cashier
    // level 6, and costs the same.
    expect(priceAt('ap4', 'helpers', 4)).toBe(priceAt('ap4', 'cashier', 5));
    expect([0, 1, 2, 3].map((level) => priceAt('ap2', 'helpers', level))).toEqual([
      160, 288, 519, 934,
    ]);
    expect(priceAt('flight', 'helpers', 0)).toBe(160);
  });

  it('carry, worker speed, bays, marketing and delivery keep their AP2 prices in AP4', () => {
    const kept: UpgradeId[] = ['helperCapacity', 'helperSpeed', 'carts', 'customers'];
    for (const id of kept)
      for (const level of [0, 1, 3, 6])
        expect(priceAt('ap4', id, level), `${id} ${level}`).toBe(priceAt('ap2', id, level));
    for (const level of [0, 1, 3]) {
      const flight = createInitialState('ap4');
      flight.upgrades.machineSpeed = level;
      const ap2 = createInitialState('ap2');
      ap2.upgrades.machineSpeed = level;
      expect(upgradeCost(flight, 'machineSpeed')).toBe(upgradeCost(ap2, 'machineSpeed'));
    }
  });

  it('a loaded AP4 save keeps its levels, sellers and exact balance', () => {
    const engine = ap4Engine(1e9);
    engine.state.xp = 1e9;
    for (const kind of ['staff', 'staff', 'quality', 'speed'] as const)
      expect(engine.purchaseDepartmentUpgrade('tomato', kind).ok).toBe(true);
    for (const id of ['cashier', 'helpers', 'helpers', 'helperCapacity'] as UpgradeId[])
      expect(engine.purchaseUpgrade(id), id).toBe(true);
    engine.state.money = 123_456;
    const loaded = validateSave(JSON.parse(JSON.stringify(engine.snapshot())), 'ap4')!;
    expect(loaded.money).toBe(123_456);
    expect(loaded.ap2!.departments.tomato).toMatchObject({ staff: 2, quality: 2, speed: 2 });
    expect(loaded.upgrades).toMatchObject({ cashier: 1, helpers: 2, helperCapacity: 1 });
  });
});

describe('AP4E stock-worker cap (BAL-03)', () => {
  it('an AP4 market hires at most 8 stock workers; AP2 keeps 20', () => {
    const state = createInitialState('ap4');
    expect(upgradeLimit(state, 'helpers')).toBe(AP4_ECONOMY.stockWorkers.cap);
    expect(AP4_ECONOMY.stockWorkers.cap).toBe(8);
    expect(upgradeLimit(createInitialState('ap2'), 'helpers')).toBe(20);
  });

  it('a save with more stock workers keeps them all but hires no more', () => {
    const state = createInitialState('ap4');
    state.upgrades.helpers = 17;
    const loaded = validateSave(JSON.parse(JSON.stringify(state)), 'ap4')!;
    expect(loaded.upgrades.helpers).toBe(17);
    expect(upgradeLimit(loaded, 'helpers')).toBe(17);
    const engine = new GameEngine(loaded, { economy: 'ap4' });
    Object.assign(engine.state, { money: 1e12, xp: 1e9 });
    expect(engine.state.workers).toHaveLength(17);
    expect(engine.purchaseUpgrade('helpers')).toBe(false);
    expect(engine.state.upgrades.helpers).toBe(17);
    expect(engine.state.money).toBe(1e12);
  });
});

describe('AP4E upgrade preview (BAL-05)', () => {
  const preview = (engine: GameEngine, kind: DepartmentUpgrade, mode: 1 | 10 | 'max') =>
    engine.previewDepartmentUpgrade('tomato', kind, mode)!;

  it('x10 quality: exact cost, levels, milestone, prices, stand space and limits', () => {
    const engine = ap4Engine(1e6);
    const offer = preview(engine, 'quality', 10);
    const tomato = departmentDefinition('tomato');
    const cost = Array.from({ length: 10 }, (_, n) => levelCost(tomato, 'quality', n + 1)).reduce(
      (sum, value) => sum + value,
    );
    expect(offer).toMatchObject({
      id: 'tomato',
      kind: 'quality',
      mode: 10,
      levels: 10,
      cost,
      available: true,
      blocked: null,
      quote: { id: 'tomato', kind: 'quality', fromLevel: 1, levels: 10, cost },
      level: { from: 1, to: 11 },
      limit: { from: 500, to: 500 },
      endsAtLimit: false,
      stage: { from: 1, to: 2 },
      milestones: [10],
      nextMilestone: { from: 10, to: 25 },
      itemServiceMs: { from: 2600, to: 2600 },
      sellers: { from: 0, to: 0 },
      sellerPlaces: { from: 2, to: 2 },
      speedLevels: { from: 8, to: 12 },
      extraStock: { from: 0, to: 4 },
    });
    expect(offer.reason).toBeUndefined();
    expect(offer.products.map(({ productId, open }) => [productId, open])).toEqual([
      ['tomato', true],
      ['tomatoPaste', false],
    ]);
    expect(offer.products[0].price.from).toBe(salePrice(engine.state, productById('tomato')!));

    // Buying the quote gives exactly what the preview showed.
    const money = engine.state.money;
    expect(engine.purchaseDepartmentUpgrade('tomato', 'quality', 10, offer.quote!)).toEqual({
      ok: true,
      levels: 10,
      cost,
      milestones: [10],
    });
    expect(engine.state.money).toBe(money - cost);
    const view = engine.getDepartmentViews()[0];
    expect(view.qualityLevel).toBe(offer.level.to);
    expect(view.developmentStage).toBe(offer.stage.to);
    expect(view.salePrice).toBe(offer.products[0].price.to);
    expect(view.stockCapacity - engine.state.shelfCapacities.tomato).toBe(0);
    expect(upgradeView(engine, 'speed').maxLevel).toBe(offer.speedLevels.to);
    expect(salePrice(engine.state, productById('tomatoPaste')!)).toBe(offer.products[1].price.to);
  });

  it('every button of every upgrade previews exactly what the purchase then does', () => {
    for (const kind of ['quality', 'staff', 'speed'] as const)
      for (const mode of [1, 10, 'max'] as const) {
        const engine = ap4Engine(5_000);
        engine.state.ap2!.departments.tomato.quality = 24;
        const offer = preview(engine, kind, mode);
        const before = engine.state.money;
        const result = engine.purchaseDepartmentUpgrade('tomato', kind, mode);
        expect(result.ok, `${kind} ${mode}`).toBe(offer.available);
        if (!result.ok) {
          expect(result.reason).toBe(offer.reason);
          continue;
        }
        expect(result).toMatchObject({ levels: offer.levels, cost: offer.cost });
        expect(engine.state.money).toBe(before - offer.cost);
        const view = engine.getDepartmentViews()[0];
        const department = engine.state.ap2!.departments.tomato;
        expect(department[kind]).toBe(offer.level.to);
        expect(view.itemServiceMs).toBe(offer.itemServiceMs.to);
        expect(view.staffCount).toBe(offer.sellers.to);
        expect(view.maxStaff).toBe(offer.sellerPlaces.to);
        expect(view.salePrice).toBe(offer.products[0].price.to);
        expect(upgradeView(engine, kind).maxLevel).toBe(offer.limit.to);
        expect(result.ok && result.milestones).toEqual(offer.milestones);
      }
  });

  it('crossing quality 25 opens a seller place in the preview', () => {
    const engine = ap4Engine(1e9);
    engine.state.ap2!.departments.tomato.quality = 20;
    const offer = preview(engine, 'quality', 10);
    expect(offer).toMatchObject({
      level: { from: 20, to: 30 },
      milestones: [25],
      sellerPlaces: { from: 2, to: 3 },
      speedLevels: { from: 12, to: 16 },
    });
  });

  it('MAX buys what the money covers; with too little money it shows the next level and the shortfall', () => {
    const engine = ap4Engine(100);
    const max = preview(engine, 'quality', 'max');
    // 30 + 37 = 67, the third level (44) would pass $100.
    expect(max).toMatchObject({ levels: 2, cost: 67, available: true, level: { from: 1, to: 3 } });
    engine.state.money = 10;
    const short = preview(engine, 'quality', 'max');
    expect(short).toMatchObject({
      levels: 1,
      cost: 30,
      available: false,
      blocked: { reason: 'money', shortfall: 20 },
      reason: 'Need $20 more',
      level: { from: 1, to: 2 },
    });
    expect(engine.purchaseDepartmentUpgrade('tomato', 'quality', 'max')).toEqual({
      ok: false,
      reason: 'Need $20 more',
    });
  });

  it('a quote for MAX buys exactly its levels even when more money arrives', () => {
    const engine = ap4Engine(100);
    const offer = preview(engine, 'quality', 'max');
    engine.state.money = 10_000;
    expect(engine.purchaseDepartmentUpgrade('tomato', 'quality', 'max', offer.quote!)).toEqual({
      ok: true,
      levels: 2,
      cost: 67,
      milestones: [],
    });
    expect(engine.state.money).toBe(10_000 - 67);
    expect(engine.state.ap2!.departments.tomato.quality).toBe(3);
  });

  it('a stale quote is refused without spending anything', () => {
    const engine = ap4Engine(1_000);
    const offer = preview(engine, 'quality', 10);
    expect(engine.purchaseDepartmentUpgrade('tomato', 'quality', 1).ok).toBe(true);
    const money = engine.state.money;
    engine.drainEvents();
    expect(engine.purchaseDepartmentUpgrade('tomato', 'quality', 10, offer.quote!)).toEqual({
      ok: false,
      reason: 'The offer changed',
    });
    expect(engine.state.money).toBe(money);
    expect(engine.state.ap2!.departments.tomato.quality).toBe(2);
    expect(engine.drainEvents()).toEqual([
      expect.objectContaining({ type: 'notice', text: 'The offer changed' }),
    ]);
    // A quote for another upgrade or with an edited cost is refused too.
    const fresh = preview(engine, 'speed', 1).quote!;
    expect(engine.purchaseDepartmentUpgrade('tomato', 'quality', 1, fresh).ok).toBe(false);
    expect(
      engine.purchaseDepartmentUpgrade('tomato', 'speed', 1, { ...fresh, cost: fresh.cost - 1 }),
    ).toEqual({ ok: false, reason: 'The offer changed' });
    expect(engine.state.money).toBe(money);
  });

  it('a quote that the money no longer covers is refused with the shortfall', () => {
    const engine = ap4Engine(200);
    const offer = preview(engine, 'staff', 1);
    expect(offer).toMatchObject({ cost: 120, available: true });
    engine.state.money = 100;
    expect(engine.purchaseDepartmentUpgrade('tomato', 'staff', 1, offer.quote!)).toEqual({
      ok: false,
      reason: 'Need $20 more',
    });
  });

  it('a full seller team previews the limit and the quality that opens the next place', () => {
    const engine = ap4Engine(1e9);
    engine.state.ap2!.departments.tomato.staff = 2;
    const offer: DepartmentOfferPreview = preview(engine, 'staff', 'max');
    expect(offer).toMatchObject({
      levels: 0,
      cost: 0,
      available: false,
      blocked: { reason: 'limit', unlockQuality: 25 },
      reason: 'Reach quality 25 to hire more sellers',
      quote: null,
      level: { from: 2, to: 2 },
      endsAtLimit: true,
    });
    expect(preview(engine, 'speed', 1).blocked).toBeNull();
    engine.state.ap2!.departments.tomato.speed = 8;
    expect(preview(engine, 'speed', 10)).toMatchObject({
      blocked: { reason: 'limit', unlockQuality: 10 },
      reason: 'Reach quality 10 for faster service',
    });
  });

  it('x10 that reaches the seller limit first buys fewer levels and says so', () => {
    const engine = ap4Engine(1e9);
    const offer = preview(engine, 'staff', 10);
    expect(offer).toMatchObject({
      levels: 2,
      cost: 120 + 600,
      endsAtLimit: true,
      sellers: { from: 0, to: 2 },
    });
  });

  it('a closed department and markets without departments have no offer to buy', () => {
    const engine = ap4Engine(1e9);
    expect(engine.previewDepartmentUpgrade('egg', 'quality', 1)).toMatchObject({
      levels: 0,
      available: false,
      blocked: { reason: 'closed' },
      reason: 'Open the department first',
      quote: null,
    });
    const flight = new GameEngine(createInitialState());
    expect(flight.previewDepartmentUpgrade('tomato', 'quality', 1)).toBeNull();
    const ap1 = new GameEngine(createInitialState(), { ap1: true });
    expect(ap1.previewDepartmentUpgrade('tomato', 'quality', 1)).toBeNull();
    expect(
      ap1.purchaseDepartmentUpgrade('tomato', 'quality', 1, {
        id: 'tomato',
        kind: 'quality',
        fromLevel: 1,
        levels: 1,
        cost: 1,
      }),
    ).toEqual({ ok: false, reason: 'The offer changed' });
  });

  it('a preview changes nothing', () => {
    const engine = ap4Engine(5_000);
    const before = JSON.stringify(engine.snapshot());
    for (const kind of ['quality', 'staff', 'speed'] as const)
      for (const mode of [1, 10, 'max'] as const) preview(engine, kind, mode);
    expect(JSON.stringify(engine.snapshot())).toBe(before);
    expect(engine.drainEvents()).toEqual([]);
  });
});
