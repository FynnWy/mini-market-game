/**
 * AP4G-C2 (docs/AP4G_PRODUCT_QUALITY.md §2–3, docs/AP4GC_ECONOMY.md): the S7 economy, the office
 * annex purchase, the accountant behind it and the cash ledger, on the production engine with
 * layout 9 (opt-in). Every check runs a real engine or the real price functions; nothing is
 * patched. The measured comparisons with the bot are in tests/ap4gc-economy-report.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { AP4G_S7, s7Market } from '../src/game/data/ap4Economy';
import { cashLedger } from '../src/game/data/cashLedger';
import { CASH_POINTS, cashPosition } from '../src/game/data/cashPoints';
import { AP1_ENGAGEMENT } from '../src/game/data/departments';
import {
  AP3C_CURVES,
  basketCurves,
  bayCurves,
  checkoutCurves,
  demandBase,
  extraLaneCost,
  firstStandItems,
  incomeScale,
  laneScanMs,
  secondStandItems,
} from '../src/game/data/demandEconomy';
import {
  AP2_CURVES,
  departmentDefinition,
  levelCost,
  qualityFactor,
  S7_PRICING,
} from '../src/game/data/departmentEconomy';
import {
  LAYOUT9,
  LAYOUT9_INSIDE,
  LAYOUT9_OFFICE_SPOTS,
  layout9OfficeOwned,
} from '../src/game/data/layout9';
import { officeAt, officeWallsAt } from '../src/game/data/office';
import { PURCHASE_PAD, purchasePadViews } from '../src/game/data/purchasePads';
import { productById } from '../src/game/data/products';
import {
  officePrice,
  playerLevel,
  requiredPlayerLevel,
  salePrice,
  startCarts,
  upgradeAvailable,
  upgradeById,
  upgradeCost,
  upgradeLimit,
  xpForLevel,
} from '../src/game/data/upgrades';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import { GameEngine } from '../src/game/systems/GameEngine';
import {
  createInitialState,
  restoreOfficeAnnex,
  validateSave,
} from '../src/game/systems/SaveSystem';
import type { CashPointId, GameState, UpgradeId } from '../src/game/types';

const PAD = LAYOUT9_OFFICE_SPOTS.purchasePad;

/** A new AP4 market on layout 9 (S7), or on layout 8 (AP4E values) for comparison. */
function market(layout: 8 | 9 = 9, setup: (state: GameState) => void = () => {}): GameEngine {
  const state = createInitialState('ap4');
  setup(state);
  applyUpgradeEffects(state);
  return new GameEngine(state, { economy: 'ap4', ...(layout === 9 ? { layout: 9 } : {}) });
}
const at = (level: number) => xpForLevel(level);
/** Expansion `n` with every product it lists, as the bot would have it. */
function expanded(n: number, level: number, money = 1e12) {
  return (state: GameState) => {
    state.upgrades.expansion = n;
    state.xp = at(level);
    state.money = money;
    state.totalServed = 10_000;
  };
}
const flightCost = (id: UpgradeId, level: number) => {
  const upgrade = upgradeById(id);
  return Math.ceil(upgrade.cost * upgrade.costGrowth ** level);
};

describe('AP4G-C2 S7: where it applies', () => {
  it('applies to AP4 markets on layout 9 only', () => {
    expect(AP4G_S7.layoutVersion).toBe(LAYOUT9);
    expect(s7Market(market(9).state)).toBe(true);
    expect(s7Market(market(8).state)).toBe(false);
    expect(s7Market(createInitialState('ap2'))).toBe(false);
    expect(s7Market(createInitialState('flight'))).toBe(false);
  });

  it('keeps every AP4E value on layout 8', () => {
    const { state } = market(8, expanded(1, 30));
    expect(upgradeCost(state, 'cashier')).toBe(350);
    expect(salePrice(state, productById('tomato')!)).toBe(5);
    expect(basketCurves(state)).toEqual(AP3C_CURVES.basket);
    expect(startCarts(state)).toBe(8 + 3);
    expect(demandBase(state)).toBe(20);
    expect(firstStandItems(state, 'tomato')).toBe(3);
  });
});

describe('AP4G-C2 S7: staged density', () => {
  it('keeps the AP3C values before expansion 1', () => {
    const { state } = market(9);
    expect(basketCurves(state)).toEqual(AP3C_CURVES.basket);
    expect(bayCurves(state)).toEqual(AP3C_CURVES.bays);
    expect(checkoutCurves(state)).toEqual(AP3C_CURVES.checkout);
    expect(demandBase(state)).toBe(20);
    expect(startCarts(state)).toBe(8);
    expect(firstStandItems(state, 'tomato')).toBe(2);
    expect(secondStandItems(state, 'tomato')).toBe(2);
  });

  it('from expansion 1: smaller baskets, 12 + 4 bays, 1.0 s payment, 25 arrivals', () => {
    const { state } = market(9, expanded(1, 10));
    expect(firstStandItems(state, 'tomato')).toBe(2);
    expect(secondStandItems(state, 'tomato')).toBe(1);
    expect(startCarts(state)).toBe(12 + 4);
    expect(demandBase(state)).toBe(25);
    const curves = checkoutCurves(state);
    expect([curves.orderMs, curves.assistOrderMs]).toEqual([1000, 400]);
    expect(laneScanMs(3, 1, curves)).toBe(1000 + 3 * AP3C_CURVES.checkout.itemMs);
  });

  it('from expansion 2: 30 arrivals; the first stand reaches 4 items at most', () => {
    const two = market(9, expanded(2, 10)).state;
    expect(demandBase(two)).toBe(30);
    expect(startCarts(two)).toBe(12 + 8);
    const four = market(9, expanded(4, 30)).state;
    expect(demandBase(four)).toBe(30);
    expect(firstStandItems(four, 'tomato')).toBe(4);
    // Bays stay capped at 50: the cart levels end where they would pass it.
    expect(startCarts(four) + upgradeLimit(four, 'carts')).toBe(50);
  });

  it('sends five shoppers to a stand', async () => {
    const { shoppersPerStand } = await import('../src/game/systems/CustomerSystem');
    expect(shoppersPerStand(market(9).state)).toBe(5);
    // AP4E (layout 8) sends AP1's six. A2's S-runs patched a limit of 3 to 5 and so measured up
    // to ten (docs/AP4GC_ECONOMY.md §5); layout 9 has five pockets, and S7 sends five.
    expect(shoppersPerStand(market(8).state)).toBe(AP1_ENGAGEMENT.shoppersPerStand);
    expect(AP1_ENGAGEMENT.shoppersPerStand).toBe(6);
  });
});

describe('AP4G-C2 S7: prices', () => {
  it('sells at base prices × 1.1 and prices department levels from that base', () => {
    const s7 = market(9).state;
    const l8 = market(8).state;
    expect(salePrice(s7, productById('tomato')!)).toBe(6);
    expect(salePrice(l8, productById('tomato')!)).toBe(5);
    expect(salePrice(s7, productById('bread')!)).toBe(
      Math.round(productById('bread')!.sellingPrice * 1.1),
    );
    const tomato = departmentDefinition('tomato');
    // Quality follows the new base ($6) with no extra factor.
    expect(levelCost(tomato, 'quality', 1, S7_PRICING)).toBe(
      Math.ceil(AP2_CURVES.qualityCost.factor * 6 * qualityFactor(1)),
    );
    // The first seller: hire factor 48 on the ×1.1 base ($6): $288 (layout 8: 24 × $5 = $120).
    expect(levelCost(tomato, 'staff', 0, S7_PRICING)).toBe(288);
  });

  it('quotes and debits exactly the seller and quality prices it shows', () => {
    const engine = market(9, (state) => (state.money = 10_000));
    for (const kind of ['staff', 'quality'] as const) {
      const preview = engine.previewDepartmentUpgrade('tomato', kind, 1)!;
      const before = engine.state.money;
      const result = engine.purchaseDepartmentUpgrade('tomato', kind, 1, preview.quote!);
      expect(result.ok, kind).toBe(true);
      expect(before - engine.state.money, kind).toBe(preview.cost);
    }
    expect(market(8).previewDepartmentUpgrade('tomato', 'staff', 1)!.cost).toBe(120);
  });

  it('hires the first cashier at $800 without an expansion gate, the first worker at $450', () => {
    const { state } = market(9);
    expect(upgradeCost(state, 'cashier')).toBe(800);
    expect(upgradeAvailable(state, 'cashier')).toBe(true);
    expect(AP4G_S7.stockWorkers.first).toBe(450);
    expect(upgradeCost(state, 'helpers')).toBe(450);
  });

  it('prices every stock worker by the $450 curve or the income floor, as on layout 8', () => {
    // Worker n: max(⌈450 × 1.9^(n−1)⌉, ½ income minute at the player level that unlocks it).
    // The curve binds for workers 1 and 2; from worker 3 the income floor binds, so the change
    // from $900 lowers workers 1–3 only (by $450, $855 and $1,449).
    const workers = Array.from({ length: 8 }, (_, n) => {
      const state = market(9, (s) => {
        expanded(4, 60)(s);
        s.upgrades.helpers = n;
      }).state;
      const curve = Math.ceil(450 * 1.9 ** n);
      const floor = Math.round(0.5 * incomeScale(requiredPlayerLevel(state, 'helpers')));
      const layout8 = market(8, (s) => {
        expanded(4, 60)(s);
        s.upgrades.helpers = n;
      }).state;
      return {
        price: upgradeCost(state, 'helpers'),
        binds: curve >= floor ? 'curve' : 'income',
        formula: Math.max(curve, floor),
        layout8: upgradeCost(layout8, 'helpers'),
        was900: Math.max(Math.ceil(900 * 1.9 ** n), floor),
      };
    });
    expect(workers.map((w) => w.price)).toEqual([
      450, 855, 1800, 23108, 128098, 575636, 1548779, 2960214,
    ]);
    expect(workers.map((w) => w.binds)).toEqual([
      'curve',
      'curve',
      'income',
      'income',
      'income',
      'income',
      'income',
      'income',
    ]);
    for (const w of workers) {
      expect(w.price).toBe(w.formula);
      expect(w.price).toBe(w.layout8);
    }
    expect(workers.map((w) => w.was900 - w.price)).toEqual([450, 855, 1449, 0, 0, 0, 0, 0]);
  });

  it('opens checkout 2 at expansion 4, level 25 and with a cashier, for 3 income minutes', () => {
    const gated = market(9, (state) => {
      expanded(3, 40)(state);
      state.upgrades.cashier = 1;
    }).state;
    expect(upgradeAvailable(gated, 'secondCashier')).toBe(false);
    expect(purchasePadViews(gated).some((pad) => pad.id === 'secondCheckout')).toBe(false);
    const low = market(9, (state) => {
      expanded(4, 24)(state);
      state.upgrades.cashier = 1;
    }).state;
    expect(upgradeAvailable(low, 'secondCashier')).toBe(false);
    expect(purchasePadViews(low).find((pad) => pad.id === 'secondCheckout')?.requirement).toBe(
      'Level 25',
    );
    const engine = market(9, (state) => {
      expanded(4, 25)(state);
      state.upgrades.cashier = 1;
    });
    const price = Math.max(1500, Math.round(3 * incomeScale(25)));
    expect(upgradeCost(engine.state, 'secondCashier')).toBe(price);
    const before = engine.state.money;
    expect(engine.purchaseUpgrade('secondCashier')).toBe(true);
    expect(before - engine.state.money).toBe(price);
    // Lanes 3 and 4 keep their AP3C price (1.5 lane minutes at their level).
    expect(extraLaneCost(0)).toBe(
      Math.round(1.5 * incomeScale(AP3C_CURVES.checkout.extraLaneLevel[0])),
    );
    expect(engine.getCheckoutLaneOffer()?.cost).toBe(extraLaneCost(0));
  });

  it('keeps every owned level: the gates restrict buying only', () => {
    // An AP4 save with checkout 2, the accountant and many carts before any S7 gate.
    const saved = createInitialState('ap4');
    Object.assign(saved.upgrades, { cashier: 1, secondCashier: 1, accountant: 3, carts: 45 });
    applyUpgradeEffects(saved);
    const restored = validateSave(JSON.parse(JSON.stringify(saved)), 'ap4')!;
    const engine = new GameEngine(restored, { economy: 'ap4', layout: 9 });
    const { state } = engine;
    expect([state.upgrades.secondCashier, state.upgrades.accountant, state.upgrades.carts]).toEqual(
      [1, 3, 45],
    );
    // An accountant implies its desk: the market owns the annex and may hire on.
    expect(layout9OfficeOwned(state)).toBe(true);
    state.xp = at(20);
    state.money = 1e12;
    expect(upgradeAvailable(state, 'accountant')).toBe(true);
    expect(upgradeLimit(state, 'carts')).toBe(45);
  });
});

describe('AP4G-C2 office annex', () => {
  it('is for sale only in S7 markets, from expansion 3 and player level 15', () => {
    expect(market(8, expanded(3, 20)).getOfficeOffer()).toBeNull();
    const early = market(9, expanded(2, 20));
    expect(early.getOfficeOffer()).toMatchObject({ visible: false, requirement: 'Locked' });
    const before = early.state.money;
    expect(early.purchaseOffice()).toMatchObject({ ok: false, reason: 'locked' });
    expect(early.state.money).toBe(before);
    const low = market(9, expanded(3, 14));
    expect(low.getOfficeOffer()).toMatchObject({ visible: true, requirement: 'Level 15' });
    expect(low.purchaseOffice()).toMatchObject({ ok: false, reason: 'locked' });
    expect(low.state.officeAnnex).toBeUndefined();
  });

  it('costs 2.5 income minutes at the buyer level: $115,540 at level 15', () => {
    expect(officePrice(market(9, expanded(3, 15)).state)).toBe(115_540);
    for (const level of [15, 18, 25]) {
      const { state } = market(9, expanded(3, level));
      expect(playerLevel(state.xp)).toBe(level);
      expect(officePrice(state)).toBe(Math.round(2.5 * incomeScale(level)));
    }
  });

  it('buys at the quoted price only, debits it once and records it', () => {
    const engine = market(9, expanded(3, 15, 200_000));
    const offer = engine.getOfficeOffer()!;
    expect(offer).toMatchObject({
      visible: true,
      requirement: null,
      status: 'ready',
      price: 115_540,
    });
    expect(engine.purchaseOffice(undefined, offer.price - 1)).toMatchObject({
      ok: false,
      reason: 'changed',
    });
    expect(engine.state.money).toBe(200_000);
    expect(engine.purchaseOffice(undefined, offer.price)).toEqual({ ok: true, cost: 115_540 });
    expect(engine.state.money).toBe(200_000 - 115_540);
    expect(engine.state.officeAnnex).toEqual({
      source: 'purchase',
      paid: 115_540,
      at: engine.state.elapsed,
    });
    expect(engine.getOfficeOffer()).toBeNull();
    expect(engine.purchaseOffice()).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(engine.state.money).toBe(200_000 - 115_540);
    // The annex stands: walls, the vault and the accountant's pad.
    expect(officeWallsAt(engine.state).length).toBeGreaterThan(0);
    expect(engine.getLayout9()!.office.owned).toBe(true);
    expect(purchasePadViews(engine.state).some((pad) => pad.id === 'accountant')).toBe(true);
  });

  it('refuses without the money and debits nothing', () => {
    const engine = market(9, expanded(3, 15, 100_000));
    expect(engine.getOfficeOffer()!.status).toBe('saving');
    expect(engine.purchaseOffice()).toMatchObject({ ok: false, reason: 'money' });
    expect(engine.state.money).toBe(100_000);
    expect(engine.state.officeAnnex).toBeUndefined();
  });

  it('sells on its pad after the hold, once per entry', () => {
    const engine = market(9, expanded(3, 15, 300_000));
    const { state } = engine;
    state.player = { x: PAD.x, y: PAD.y + 3 * PURCHASE_PAD.leaveRadius };
    engine.update(100);
    state.player = { ...PAD };
    for (let t = 0; t < PURCHASE_PAD.holdMs - 100; t += 50) engine.update(50);
    expect(state.officeAnnex).toBeUndefined();
    expect(engine.getOfficeOffer()!.hold).toBeGreaterThan(0.8);
    for (let t = 0; t < 200; t += 50) engine.update(50);
    expect(state.officeAnnex?.paid).toBe(115_540);
    expect(state.money).toBe(300_000 - 115_540);
    const events = engine.drainEvents();
    expect(events.filter((event) => event.type === 'upgrade' && event.padPurchase)).toHaveLength(1);
  });

  it('binds the hold to the price it began with: a level-up mid-hold debits nothing', () => {
    // Just below level 16: a sale's XP during the hold raises the price (contract §5: no debit
    // at an offer that no longer holds).
    const engine = market(9, (state) => {
      expanded(3, 15, 400_000)(state);
      state.xp = xpForLevel(16) - 1;
    });
    const { state } = engine;
    state.customers = [];
    engine.customers.update = () => {};
    state.player = { x: PAD.x, y: PAD.y + 3 * PURCHASE_PAD.leaveRadius };
    engine.update(100);
    state.player = { ...PAD };
    for (let t = 0; t < PURCHASE_PAD.holdMs - 100; t += 50) engine.update(50);
    const shown = engine.getOfficeOffer()!;
    expect(shown.price).toBe(115_540);
    expect(shown.hold).toBeGreaterThan(0.8);
    state.xp = xpForLevel(16);
    const raised = officePrice(state);
    expect(raised).toBeGreaterThan(shown.price);
    for (let t = 0; t < 3_000; t += 50) engine.update(50);
    expect(state.officeAnnex).toBeUndefined();
    expect(state.money).toBe(400_000);
    expect(engine.getOfficeOffer()).toMatchObject({ price: raised, hold: 0 });
    // Stepping off and back on buys at the price now shown, once.
    state.player = { x: PAD.x, y: PAD.y + 3 * PURCHASE_PAD.leaveRadius };
    engine.update(100);
    state.player = { ...PAD };
    for (let t = 0; t < PURCHASE_PAD.holdMs + 200; t += 50) engine.update(50);
    expect(state.officeAnnex).toMatchObject({ source: 'purchase', paid: raised });
    expect(state.money).toBe(400_000 - raised);
  });

  it('a level-up in the frame the hold completes debits nothing either', () => {
    const engine = market(9, (state) => {
      expanded(3, 15, 400_000)(state);
      state.xp = xpForLevel(16) - 1;
    });
    const { state } = engine;
    state.customers = [];
    engine.customers.update = () => {};
    state.player = { x: PAD.x, y: PAD.y + 3 * PURCHASE_PAD.leaveRadius };
    engine.update(100);
    state.player = { ...PAD };
    let t = 0;
    for (; t + 50 < PURCHASE_PAD.holdMs; t += 50) engine.update(50);
    state.xp = xpForLevel(16);
    engine.update(100);
    expect(state.officeAnnex).toBeUndefined();
    expect(state.money).toBe(400_000);
  });

  it('never fires under a player who stands on it when it appears', () => {
    const engine = market(9, expanded(3, 15, 300_000));
    engine.state.player = { ...PAD };
    for (let t = 0; t < 3000; t += 50) engine.update(50);
    expect(engine.state.officeAnnex).toBeUndefined();
  });
});

describe('AP4G-C2 accountant', () => {
  it('needs the office in S7; layout 8 keeps its rules and prices', () => {
    const engine = market(9, expanded(3, 20));
    expect(upgradeAvailable(engine.state, 'accountant')).toBe(false);
    expect(purchasePadViews(engine.state).some((pad) => pad.id === 'accountant')).toBe(false);
    expect(engine.purchaseUpgrade('accountant')).toBe(false);
    const l8 = market(8, expanded(3, 20)).state;
    expect(upgradeAvailable(l8, 'accountant')).toBe(true);
    expect(upgradeCost(l8, 'accountant')).toBe(flightCost('accountant', 0));
  });

  it('costs (1 + 0.25 × (level − 1)) income minutes at the buyer level, as quoted', () => {
    const engine = market(9, expanded(3, 20));
    expect(engine.purchaseOffice().ok).toBe(true);
    for (const target of [1, 2, 3, 6]) {
      const { state } = engine;
      expect(state.upgrades.accountant).toBe(target - 1);
      const expected = Math.max(
        upgradeCost({ ...state, layoutVersion: 8 } as GameState, 'accountant'),
        Math.round((1 + 0.25 * (target - 1)) * incomeScale(20)),
      );
      expect(upgradeCost(state, 'accountant'), `level ${target}`).toBe(expected);
      const before = state.money;
      expect(engine.purchaseUpgrade('accountant')).toBe(true);
      expect(before - state.money, `level ${target}`).toBe(expected);
      if (target === 3) state.upgrades.accountant = 5;
    }
  });
});

describe('AP4G-C2 cash ledger', () => {
  it('moves every dollar from pile to bag to vault to the balance, exactly once', () => {
    const engine = market(9, expanded(3, 20));
    expect(engine.purchaseOffice().ok).toBe(true);
    for (let n = 0; n < 4; n++) expect(engine.purchaseUpgrade('accountant')).toBe(true);
    const { state } = engine;
    state.money = 0;
    // Booked sales through the ledger, as a checkout books them.
    const economy = (engine as unknown as { economy: { deposit(id: 'store', n: number): boolean } })
      .economy;
    expect(economy.deposit('store', 1_234)).toBe(true);
    // Keep shoppers away, so only the accountant moves money.
    state.customers = [];
    const spawn = engine.customers.update.bind(engine.customers);
    engine.customers.update = () => {};
    const start = cashLedger(state);
    const invariant = () => cashLedger(state).total - state.totalEarned + state.security.lost;
    const base = invariant();
    // The player waits by the entrance, away from the piles and the vault.
    state.player = { ...LAYOUT9_INSIDE };
    let sawBag = false;
    for (let t = 0; t < 120_000 && state.office.vault < 1_234; t += 100) {
      engine.update(100);
      sawBag ||= state.office.accountant.carrying > 0;
      expect(invariant()).toBe(base);
    }
    expect(sawBag).toBe(true);
    expect(cashLedger(state)).toMatchObject({ wallet: 0, bag: 0, vault: 1_234, thief: 0 });
    expect(cashLedger(state).piles.store).toBe(0);
    // Nothing reaches the balance on its own: the player collects the vault.
    for (let t = 0; t < 10_000; t += 100) engine.update(100);
    expect(state.money).toBe(0);
    state.player = { ...officeAt(state).vaultCollect };
    engine.update(100);
    expect(state.money).toBe(1_234);
    expect(cashLedger(state)).toMatchObject({
      wallet: 1_234,
      bag: 0,
      vault: 0,
      total: start.total,
    });
    engine.customers.update = spawn;
  });

  it('keeps the annex and every holder through a save', () => {
    const state = createInitialState('ap4');
    Object.assign(state.upgrades, { accountant: 2, expansion: 3 });
    state.officeAnnex = { source: 'purchase', paid: 115_540, at: 61_000 };
    Object.assign(state, { money: 77 });
    state.cashStacks.store.amount = 300;
    state.office.vault = 900;
    const restored = validateSave(JSON.parse(JSON.stringify(state)), 'ap4')!;
    expect(restored.officeAnnex).toEqual(state.officeAnnex);
    expect(cashLedger(restored).total).toBe(cashLedger(state).total);
    expect(restoreOfficeAnnex({ source: 'grant', paid: 0, at: 5 })).toEqual({
      source: 'grant',
      paid: 0,
      at: 5,
    });
    for (const bad of [
      { source: 'grant', paid: 10, at: 0 },
      { source: 'purchase', paid: -1, at: 0 },
      { source: 'purchase', paid: 1.5, at: 0 },
      { source: 'gift', paid: 0, at: 0 },
      null,
    ])
      expect(restoreOfficeAnnex(bad)).toBeUndefined();
  });

  it('never gives another edition an annex', () => {
    for (const economy of ['flight', 'ap2'] as const) {
      const state = createInitialState(economy);
      const raw = {
        ...JSON.parse(JSON.stringify(state)),
        officeAnnex: { source: 'grant', paid: 0, at: 0 },
      };
      const restored = validateSave(raw, economy);
      expect(restored?.officeAnnex, economy).toBeUndefined();
      expect(JSON.stringify(state)).not.toContain('officeAnnex');
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Targeted ledger checks (coordinator, PR #43): real engine systems move the money; the test only
// books sales (as a checkout does), moves the player and reads every holder after every tick.

type Economy = {
  deposit(id: CashPointId, amount: number): boolean;
};
/** An S7 market with both checkouts' piles, the annex and an accountant; no shoppers, no cash. */
function ledgerMarket(accountant = 1): GameEngine {
  const engine = market(9, (state) => {
    expanded(4, 30)(state);
    state.upgrades.cashier = 1;
    state.upgrades.secondCashier = 1;
  });
  expect(engine.purchaseOffice().ok).toBe(true);
  while (engine.state.upgrades.accountant < accountant)
    expect(engine.purchaseUpgrade('accountant')).toBe(true);
  const { state } = engine;
  state.money = 0;
  state.customers = [];
  engine.customers.update = () => {};
  state.player = { ...LAYOUT9_INSIDE };
  return engine;
}
const book = (engine: GameEngine, id: CashPointId, amount: number) =>
  expect((engine as unknown as { economy: Economy }).economy.deposit(id, amount)).toBe(true);
const holders = (state: GameState) => {
  const ledger = cashLedger(state);
  return { ...ledger, piles: { ...ledger.piles } };
};
/**
 * Runs the engine tick by tick and checks after each one that the money moved only between
 * holders: total − earned + lost stays constant, and the balance rises only on a tick where the
 * player stands at a pile or the vault (collection) or catches the thief (recovery).
 */
function run(
  engine: GameEngine,
  ms: number,
  until: () => boolean = () => false,
  each: () => void = () => {},
) {
  const { state } = engine;
  const invariant = () => cashLedger(state).total - state.totalEarned + state.security.lost;
  const base = invariant();
  for (let t = 0; t < ms && !until(); t += 100) {
    const before = holders(state);
    const recovered = state.security.recovered;
    each();
    const atCash = [
      ...CASH_POINTS.map(({ position }) => position),
      officeAt(state).vaultCollect,
    ].some((p) => Math.hypot(state.player.x - p.x, state.player.y - p.y) <= 60);
    engine.update(100);
    expect(invariant()).toBe(base);
    const rise = state.money - before.wallet;
    if (rise > 0)
      expect(
        atCash || state.security.recovered > recovered,
        `balance +${rise} at ${state.elapsed}`,
      ).toBe(true);
  }
}

describe('AP4G-C2 cash ledger: targeted checks', () => {
  it('two piles filled at once, a full bag, vault deposits and the player collecting: exact', () => {
    const engine = ledgerMarket(2);
    const { state } = engine;
    state.security.cooldownMs = 1e9;
    book(engine, 'store', 1_500);
    book(engine, 'second', 900);
    let booked = 2_400;
    // Until the accountant carries a bag; then a sale at each checkout lands while it walks.
    run(engine, 60_000, () => state.office.accountant.carrying > 0);
    const bag = state.office.accountant.carrying;
    expect(bag).toBeGreaterThan(0);
    book(engine, 'store', 70);
    book(engine, 'second', 30);
    booked += 100;
    // The player takes the second pile while the bag is on its way.
    const second = state.cashStacks.second.amount;
    state.player = { ...cashPosition('second') };
    run(engine, 200);
    expect(state.money).toBe(second);
    expect(state.office.accountant.carrying + state.office.vault).toBeGreaterThanOrEqual(bag);
    state.player = { ...LAYOUT9_INSIDE };
    // The accountant brings the store pile to the vault, trip by trip.
    run(engine, 600_000, () => {
      const ledger = cashLedger(state);
      return ledger.piles.store === 0 && ledger.piles.second === 0 && ledger.bag === 0;
    });
    expect(cashLedger(state)).toMatchObject({
      wallet: second,
      bag: 0,
      thief: 0,
      vault: booked - second,
    });
    // The player empties the vault: every booked dollar is in the balance, once.
    state.player = { ...officeAt(state).vaultCollect };
    run(engine, 200);
    expect(cashLedger(state)).toMatchObject({ wallet: booked, bag: 0, vault: 0, total: booked });
  });

  it('a theft from one pile while the bag is carried; catching the thief returns it exactly', () => {
    const engine = ledgerMarket(1);
    const { state } = engine;
    book(engine, 'store', 600);
    book(engine, 'second', 2_000);
    state.cashStacks.second.unattendedMs = 180_000;
    state.security.cooldownMs = 0;
    let bagDuringTheft = false;
    run(
      engine,
      120_000,
      () => (state.security.thief?.stolen ?? 0) > 0,
      () => (bagDuringTheft ||= state.office.accountant.carrying > 0 && !!state.security.thief),
    );
    const thief = state.security.thief!;
    expect(thief.target).toBe('second');
    const stolen = thief.stolen;
    expect(stolen).toBe(Math.min(250, Math.ceil((stolen + state.cashStacks.second.amount) * 0.25)));
    expect(bagDuringTheft).toBe(true);
    expect(cashLedger(state).thief).toBe(stolen);
    // The player catches the thief once it has left the pile (a player at the pile collects it).
    const pile = cashPosition('second');
    run(engine, 5_000, () => Math.hypot(thief.x - pile.x, thief.y - pile.y) > 150);
    expect(thief.phase).toBe('FLEEING');
    const wallet = state.money;
    run(
      engine,
      5_000,
      () => thief.phase === 'CAUGHT',
      () => {
        state.player = { x: thief.x, y: thief.y };
      },
    );
    expect(thief.phase).toBe('CAUGHT');
    expect(state.money - wallet).toBe(stolen);
    expect(state.security).toMatchObject({ recovered: stolen, lost: 0 });
    expect(cashLedger(state).thief).toBe(0);
  });

  it('an escaping thief takes exactly what it stole out of the ledger, into security.lost', () => {
    const engine = ledgerMarket(1);
    const { state } = engine;
    book(engine, 'second', 2_000);
    state.cashStacks.second.unattendedMs = 180_000;
    state.security.cooldownMs = 0;
    run(engine, 120_000, () => (state.security.thief?.stolen ?? 0) > 0);
    const stolen = state.security.thief!.stolen;
    const total = cashLedger(state).total;
    run(engine, 120_000, () => state.security.thief === null);
    expect(state.security).toMatchObject({ lost: stolen, recovered: 0, thief: null });
    expect(cashLedger(state)).toMatchObject({ thief: 0, total: total - stolen });
    expect(state.money).toBe(0);
  });

  it('never credits the balance on its own: piles, bag and vault wait for the player', () => {
    const engine = ledgerMarket(1);
    const { state } = engine;
    state.security.cooldownMs = 1e9;
    book(engine, 'store', 5_000);
    book(engine, 'second', 4_000);
    state.office.vault = 0;
    run(engine, 60_000, () => state.office.vault > 0 && state.office.accountant.carrying > 0);
    expect(cashLedger(state).vault).toBeGreaterThan(0);
    // Five minutes with money in every holder and the player away: the balance stays 0.
    const total = cashLedger(state).total;
    for (let t = 0; t < 300_000; t += 1_000) {
      engine.update(1_000);
      expect(state.money).toBe(0);
    }
    expect(cashLedger(state).total).toBe(total);
    const pickups = engine.drainEvents().filter((event) => event.cashPickup);
    expect(pickups).toEqual([]);
  });
});
