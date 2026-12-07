import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from '../src/i18n';
import { nextBusinessGoal } from '../src/game/data/career';
import { CASH_POINTS } from '../src/game/data/cashPoints';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { plotCount, plotPosition } from '../src/game/data/products';
import {
  COFFEE_GATE,
  COOP_GATE,
  LOCKED_AREAS,
  PURCHASE_PAD,
  PURCHASE_PADS,
  lockedAreaSign,
  purchasePadPosition,
  purchasePadStatus,
  purchasePadViews,
  type PurchasePadId,
} from '../src/game/data/purchasePads';
import { upgradeCost, xpForLevel } from '../src/game/data/upgrades';
import { GameEngine } from '../src/game/systems/GameEngine';
import { canStand } from '../src/game/systems/Navigation';
import { createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type { GameEvent, GameState } from '../src/game/types';

function market(setup: (state: GameState) => void = () => {}): GameEngine {
  const state = createInitialState();
  setup(state);
  applyUpgradeEffects(state);
  const engine = new GameEngine(state);
  // Pads are first seen with the player at the entrance, as in a fresh market.
  engine.update(50);
  engine.drainEvents();
  return engine;
}

const padAt = (engine: GameEngine, id: PurchasePadId) => purchasePadPosition(engine.state, id);
const view = (engine: GameEngine, id: PurchasePadId) =>
  engine.pads.views().find((entry) => entry.id === id);

function stepOn(engine: GameEngine, id: PurchasePadId): void {
  engine.state.player = { ...padAt(engine, id) };
}
function stepOff(engine: GameEngine): void {
  engine.state.player = { ...GAME_CONFIG.playerStart };
  engine.update(50);
}
const EARLY_PADS: PurchasePadId[] = [
  'tomatoPlant',
  'chickenCoop',
  'cashier',
  'helper',
  'expansion',
];
const notices = (events: GameEvent[]) => events.filter((event) => event.type === 'notice');
const upgrades = (events: GameEvent[]) => events.filter((event) => event.type === 'upgrade');

describe('purchase pads', () => {
  it('buy the next tomato plant after a short visible hold on the pad', () => {
    const engine = market((state) => (state.money = 40));
    const pad = padAt(engine, 'tomatoPlant');
    expect(pad).toEqual(plotPosition('tomato', 1));
    expect(view(engine, 'tomatoPlant')).toMatchObject({ cost: 40, status: 'ready', hold: 0 });
    stepOn(engine, 'tomatoPlant');
    engine.update(450);
    expect(view(engine, 'tomatoPlant')!.hold).toBeCloseTo(0.5, 1);
    expect(engine.state.upgrades.tomatoPlots).toBe(0);
    engine.update(500);
    expect(engine.state.upgrades.tomatoPlots).toBe(1);
    expect(engine.state.money).toBe(0);
    const [event] = upgrades(engine.drainEvents());
    expect(event).toMatchObject({
      text: 'Tomato plants · level 1',
      padPurchase: { amount: 40 },
      ...pad,
    });
    // The plant now grows on the pad's spot; the pad moves on to the next free plot.
    expect(plotCount(engine.state, 'tomato')).toBe(2);
    expect(padAt(engine, 'tomatoPlant')).toEqual(plotPosition('tomato', 2));
  });

  it('never buy while the player only walks across a pad', () => {
    const engine = market((state) => (state.money = 1000));
    const pad = padAt(engine, 'tomatoPlant');
    engine.state.player = { x: pad.x - PURCHASE_PAD.leaveRadius, y: pad.y };
    engine.update(50);
    // Walking speed crosses the pad well inside the purchase hold.
    for (let ms = 0; ms < 700; ms += 50) engine.update(50, { x: 1, y: 0 });
    expect(engine.state.player.x).toBeGreaterThan(pad.x + PURCHASE_PAD.radius);
    expect(engine.state.upgrades.tomatoPlots).toBe(0);
    expect(engine.state.money).toBe(1000);
  });

  it('buy only once per entry, however long the player stands on the pad', () => {
    const engine = market((state) => {
      state.money = 100000;
      state.xp = xpForLevel(20);
    });
    stepOn(engine, 'tomatoPlant');
    engine.update(8000);
    expect(engine.state.upgrades.tomatoPlots).toBe(1);
    // Every further plant needs a new, deliberate step onto the moved pad.
    stepOn(engine, 'tomatoPlant');
    engine.update(8000);
    expect(engine.state.upgrades.tomatoPlots).toBe(2);

    stepOn(engine, 'cashier');
    engine.update(8000);
    expect(engine.state.upgrades.cashier).toBe(1);
    // The pad stays put for faster service; standing on it never buys the next level.
    expect(view(engine, 'cashier')).toMatchObject({ level: 1, status: 'ready' });
    engine.update(8000);
    expect(engine.state.upgrades.cashier).toBe(1);
    stepOff(engine);
    stepOn(engine, 'cashier');
    engine.update(1000);
    expect(engine.state.upgrades.cashier).toBe(2);
    // It sells the original service levels; the advanced tiers stay in Manage.
    engine.state.upgrades.cashier = 8;
    engine.state.xp = xpForLevel(32);
    expect(view(engine, 'cashier')).toBeUndefined();
    expect(engine.purchaseUpgrade('cashier')).toBe(true);
    expect(engine.state.upgrades.cashier).toBe(9);
  });

  it('explain a short wallet once per entry and never charge it', () => {
    const engine = market((state) => (state.money = 10));
    expect(view(engine, 'tomatoPlant')).toMatchObject({ status: 'saving', savings: 0.25 });
    stepOn(engine, 'tomatoPlant');
    engine.update(4000);
    const pad = padAt(engine, 'tomatoPlant');
    const events = engine.drainEvents();
    expect(notices(events)).toEqual([{ type: 'notice', text: 'Need $30 more', ...pad }]);
    expect(events.some((event) => event.padPurchase)).toBe(false);
    expect(engine.state.upgrades.tomatoPlots).toBe(0);
    expect(engine.state.money).toBe(10);
    // Money arriving while the player waits does not buy behind their back.
    engine.state.money = 40;
    engine.update(4000);
    expect(engine.state.upgrades.tomatoPlots).toBe(0);
    expect(engine.drainEvents()).not.toContainEqual(expect.objectContaining({ type: 'notice' }));
    stepOff(engine);
    stepOn(engine, 'tomatoPlant');
    engine.update(1000);
    expect(engine.state.upgrades.tomatoPlots).toBe(1);
    expect(engine.state.money).toBe(0);
  });

  it('cancel the purchase when the player steps off during the hold', () => {
    const engine = market((state) => (state.money = 1000));
    stepOn(engine, 'helper');
    engine.update(600);
    const pad = padAt(engine, 'helper');
    // Still close, but off the pad: the hold restarts on the next step onto it.
    engine.state.player = { x: pad.x + PURCHASE_PAD.radius + 10, y: pad.y };
    engine.update(50);
    expect(view(engine, 'helper')!.hold).toBe(0);
    stepOn(engine, 'helper');
    engine.update(600);
    expect(engine.state.upgrades.helpers).toBe(0);
    engine.update(350);
    expect(engine.state.upgrades.helpers).toBe(1);
    expect(engine.state.workers).toHaveLength(1);
    // The next helper waits for player level 5 on the same pad.
    expect(view(engine, 'helper')).toMatchObject({ level: 1, requirement: 'Level 5' });
  });

  it('keep level and order gates of the supermarket expansion', () => {
    const engine = market((state) => (state.money = 10000));
    expect(view(engine, 'expansion')).toMatchObject({
      title: 'Production department',
      cost: 250,
      status: 'locked',
      requirement: 'Level 3',
    });
    stepOn(engine, 'expansion');
    engine.update(2000);
    expect(notices(engine.drainEvents()).map((event) => event.text)).toEqual([
      'Reach player level 3 to unlock this upgrade',
    ]);
    stepOff(engine);
    engine.state.xp = xpForLevel(3);
    engine.state.totalServed = 12;
    expect(view(engine, 'expansion')!.requirement).toBe('12/20 orders');
    stepOn(engine, 'expansion');
    engine.update(2000);
    expect(notices(engine.drainEvents()).map((event) => event.text)).toEqual([
      'Complete 20 paid orders before opening this service',
    ]);
    expect(engine.state.upgrades.expansion).toBe(0);
    stepOff(engine);
    engine.state.totalServed = 20;
    expect(view(engine, 'expansion')).toMatchObject({ status: 'ready', requirement: null });
    expect(LOCKED_AREAS.find((area) => area.id === 'production')!.open(engine.state)).toBe(false);
    stepOn(engine, 'expansion');
    engine.update(1000);
    expect(engine.state.upgrades.expansion).toBe(1);
    expect(engine.state.money).toBe(10000 - 250);
    expect(LOCKED_AREAS.find((area) => area.id === 'production')!.open(engine.state)).toBe(true);
    // The pad moves on to the next area and its own gates.
    expect(view(engine, 'expansion')).toMatchObject({
      title: 'Coffee corner',
      position: COFFEE_GATE,
      requirement: 'Level 6',
    });
  });

  it('open the chicken coop at its gate, then sell nests inside the yard', () => {
    const engine = market((state) => {
      state.money = 10000;
      state.xp = xpForLevel(20);
    });
    expect(padAt(engine, 'chickenCoop')).toEqual(COOP_GATE);
    expect(view(engine, 'chickenCoop')!.title).toBe('Chicken coop');
    expect(engine.state.unlockedProducts).not.toContain('egg');
    stepOn(engine, 'chickenCoop');
    engine.update(1000);
    expect(engine.state.upgrades.eggPlots).toBe(1);
    expect(engine.state.unlockedProducts).toContain('egg');
    expect(LOCKED_AREAS.find((area) => area.id === 'eggYard')!.open(engine.state)).toBe(true);
    expect(view(engine, 'chickenCoop')).toMatchObject({
      title: 'Chicken nest',
      position: plotPosition('egg', 1),
      cost: upgradeCost(engine.state, 'eggPlots'),
    });
  });

  it('survive save and restart without buying under a standing player', () => {
    const engine = market((state) => (state.money = 1000));
    stepOn(engine, 'cashier');
    engine.update(600);
    const restored = new GameEngine(validateSave(JSON.parse(JSON.stringify(engine.snapshot())))!);
    expect(restored.state.player).toEqual(padAt(restored, 'cashier'));
    // The hold is transient: a reload while standing on the pad starts nothing.
    restored.update(5000);
    expect(restored.state.upgrades.cashier).toBe(0);
    expect(restored.state.money).toBe(1000);
    stepOff(restored);
    stepOn(restored, 'cashier');
    restored.update(1000);
    expect(restored.state.upgrades.cashier).toBe(1);
    expect(restored.state.cashier).toBe(true);
    const again = new GameEngine(validateSave(JSON.parse(JSON.stringify(restored.snapshot())))!);
    expect(again.state.upgrades.cashier).toBe(1);
    expect(again.state.money).toBe(1000 - 150);
    expect(again.pads.views().find((entry) => entry.id === 'cashier')).toMatchObject({
      level: 1,
      cost: upgradeCost(again.state, 'cashier'),
    });
  });

  it('retire a pad when Manage buys the same upgrade', () => {
    const engine = market((state) => {
      state.money = 1000;
      state.upgrades.eggPlots = 1;
    });
    const farm = padAt(engine, 'cornFarm');
    expect(engine.purchaseUpgrade('corn')).toBe(true);
    expect(view(engine, 'cornFarm')).toBeUndefined();
    engine.state.player = { ...farm };
    engine.update(3000);
    expect(engine.state.upgrades.corn).toBe(1);
    expect(engine.state.upgrades.cornPlots).toBe(0);
    expect(engine.drainEvents()).not.toContainEqual(expect.objectContaining({ type: 'notice' }));
  });

  it('sit on open ground near the start, clear of serving and cash collection', () => {
    // Later pads have their own layout test in purchase-pads-3b.test.ts.
    for (const expansion of [0]) {
      const state = createInitialState();
      state.upgrades.expansion = expansion;
      state.upgrades.eggPlots = 0;
      applyUpgradeEffects(state);
      for (const pad of PURCHASE_PADS.filter((entry) => EARLY_PADS.includes(entry.id))) {
        const at = pad.position(state);
        expect(canStand(state, at, 'manager'), pad.id).toBe(true);
        const start = GAME_CONFIG.playerStart;
        expect(Math.hypot(at.x - start.x, at.y - start.y), pad.id).toBeLessThan(750);
        for (const point of [GAME_CONFIG.cashierSpot, ...CASH_POINTS.map((p) => p.position)])
          expect(Math.hypot(at.x - point.x, at.y - point.y), pad.id).toBeGreaterThan(
            PURCHASE_PAD.leaveRadius + GAME_CONFIG.cashCollectRadius,
          );
      }
    }
    // Every early pad starts visible in a new market; the back office sells its two hires.
    expect(purchasePadViews(createInitialState()).map((pad) => pad.id)).toEqual([
      ...EARLY_PADS,
      'marketing',
      'accountant',
    ]);
  });
});

describe('purchase pad copy', () => {
  afterEach(() => setLanguage('en'));

  it('translates every pad sign, notice and goal hint in Sorani and Arabic', () => {
    const copy = new Set<string>();
    const collect = (state: GameState, holding = false) => {
      for (const view of purchasePadViews(state)) {
        const shown = { ...view, hold: holding ? 0.5 : 0 };
        copy.add(view.title.toUpperCase());
        copy.add(purchasePadStatus(shown, state.money).toUpperCase());
        copy.add(lockedAreaSign(view).toUpperCase());
      }
      const goal = nextBusinessGoal(state);
      copy.add(goal.title);
      copy.add(goal.detail);
    };
    const states: Array<(state: GameState) => void> = [
      (state) => (state.money = 10),
      (state) => (state.money = 10000),
      (state) => {
        state.money = 10000;
        state.totalServed = 12;
        state.xp = xpForLevel(3);
        state.upgrades.tomatoPlots = 1;
        state.upgrades.cashier = 1;
        state.upgrades.eggPlots = 1;
        state.upgrades.helpers = 1;
      },
      (state) => {
        state.totalServed = 5;
        state.upgrades.tomatoPlots = 1;
      },
      (state) => {
        state.totalServed = 12;
        state.upgrades.tomatoPlots = 1;
      },
      (state) => {
        state.totalServed = 12;
        state.upgrades.tomatoPlots = 1;
        state.upgrades.cashier = 1;
      },
      (state) => {
        state.totalServed = 12;
        state.upgrades.tomatoPlots = 1;
        state.upgrades.cashier = 1;
        state.upgrades.eggPlots = 1;
      },
    ];
    for (const setup of states)
      for (const holding of [false, true]) {
        const state = createInitialState();
        setup(state);
        applyUpgradeEffects(state);
        collect(state, holding);
      }
    // Gate and wallet notices come from the upgrade system at the pad.
    const engine = market((state) => (state.money = 5));
    for (const id of ['expansion', 'tomatoPlant'] as const) {
      stepOn(engine, id);
      engine.update(100);
      stepOff(engine);
    }
    engine.state.xp = xpForLevel(3);
    stepOn(engine, 'expansion');
    engine.update(100);
    for (const event of engine.drainEvents()) copy.add(event.text);
    expect(copy.size).toBeGreaterThan(20);
    for (const language of ['ckb', 'ar'] as const) {
      setLanguage(language);
      const untranslated = [...copy].filter((text) => /[A-Za-z]{2,}/.test(t(text)));
      expect(untranslated, language).toEqual([]);
    }
  });
});
