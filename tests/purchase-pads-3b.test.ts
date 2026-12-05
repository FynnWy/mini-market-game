import { describe, expect, it } from 'vitest';
import { cashPointOpen, CASH_POINTS } from '../src/game/data/cashPoints';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { MACHINES } from '../src/game/data/machines';
import { PRODUCTS, plotCount, plotPosition, shelfBuilt } from '../src/game/data/products';
import {
  DRIVE_CASHIER_PAD,
  DRIVE_PAD,
  EXPANSION_AREAS,
  PURCHASE_PAD,
  purchasePadViews,
  type PurchasePadId,
} from '../src/game/data/purchasePads';
import {
  farmStandSpot,
  machineStandSpot,
  shelfStandSpot,
  STAND_SPOT_RADIUS,
} from '../src/game/data/standSpots';
import { upgradeCost, xpForLevel } from '../src/game/data/upgrades';
import { GameEngine } from '../src/game/systems/GameEngine';
import { canStand } from '../src/game/systems/Navigation';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type { GameState, UpgradeId, Vec2 } from '../src/game/types';

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Markets along the progression, from a new market to the dairy meadow. */
const STAGES: Array<Partial<Record<UpgradeId, number>>> = [
  {},
  { tomatoPlots: 1, eggPlots: 1, cashier: 1, helpers: 1 },
  { tomatoPlots: 2, eggPlots: 2, cashier: 2, helpers: 1, expansion: 1, pasteMachine: 1 },
  { eggPlots: 2, cashier: 3, helpers: 2, expansion: 2, corn: 1, strawberryBeds: 1 },
  { eggPlots: 3, cashier: 4, helpers: 3, expansion: 3, corn: 1, wheatPlots: 1, driveThrough: 1 },
  {
    eggPlots: 5,
    cashier: 8,
    helpers: 3,
    expansion: 4,
    corn: 1,
    cornPlots: 4,
    strawberryBeds: 2,
    wheatPlots: 1,
    carrotPlots: 3,
    coffeePlots: 1,
    secondCashier: 1,
    driveThrough: 1,
    driveRunner: 1,
  },
];

function stage(upgrades: Partial<Record<UpgradeId, number>>, level = 40): GameState {
  const state = createInitialState();
  Object.assign(state.upgrades, upgrades);
  state.xp = xpForLevel(level);
  state.totalServed = 1000;
  applyUpgradeEffects(state);
  return state;
}

function engineAt(state: GameState): GameEngine {
  const engine = new GameEngine(state);
  engine.update(50);
  engine.drainEvents();
  return engine;
}

/** Spots where the player serves, collects or works a station in this market. */
function workSpots(state: GameState): Array<[string, Vec2, number]> {
  const spots: Array<[string, Vec2, number]> = [];
  const service = PURCHASE_PAD.leaveRadius + GAME_CONFIG.cashCollectRadius;
  spots.push(['checkout 1', GAME_CONFIG.cashierSpot, service]);
  if (state.upgrades.secondCashier)
    spots.push(['checkout 2', GAME_CONFIG.secondCashierSpot, service]);
  if (state.upgrades.driveThrough)
    spots.push(['drive-through', GAME_CONFIG.driveThroughPlayerSpot, service]);
  for (const point of CASH_POINTS)
    if (cashPointOpen(state, point.id)) spots.push([`cash ${point.id}`, point.position, service]);
  const station = PURCHASE_PAD.radius + STAND_SPOT_RADIUS;
  for (const product of PRODUCTS) {
    for (let plot = 0; plot < plotCount(state, product.id); plot += 1)
      spots.push([`${product.id} plot ${plot}`, farmStandSpot(product.id, plot), station]);
    if (shelfBuilt(state, product))
      spots.push([`${product.id} shelf`, shelfStandSpot(product), station]);
  }
  for (const machine of MACHINES)
    if (state.upgrades[machine.upgrade])
      spots.push([`${machine.id} machine`, machineStandSpot(machine), station]);
  return spots;
}

describe('Phase 3B purchase pads', () => {
  it('stand on open ground, apart from each other and from every working spot', () => {
    for (const [index, upgrades] of STAGES.entries()) {
      const state = stage(upgrades);
      const views = purchasePadViews(state);
      expect(views.length, `stage ${index}`).toBeGreaterThan(2);
      for (const view of views) {
        const name = `stage ${index} ${view.id}`;
        expect(canStand(state, view.position, 'manager'), name).toBe(true);
        for (const other of views)
          if (other !== view)
            expect(
              distance(view.position, other.position),
              `${name} ↔ ${other.id}`,
            ).toBeGreaterThan(PURCHASE_PAD.radius + PURCHASE_PAD.leaveRadius);
        for (const [spot, at, clearance] of workSpots(state))
          expect(distance(view.position, at), `${name} ↔ ${spot}`).toBeGreaterThan(clearance);
      }
    }
  });

  it('sell every later upgrade at the Manage price, once, without trapping the player', () => {
    const sold = new Set<PurchasePadId>();
    for (const upgrades of STAGES) {
      for (const view of purchasePadViews(stage(upgrades))) {
        const engine = engineAt(stage(upgrades));
        const { state } = engine;
        state.money = 1e12;
        const before = state.upgrades[view.upgrade];
        const cost = upgradeCost(state, view.upgrade);
        expect(view.cost, view.id).toBe(cost);
        state.player = { ...view.position };
        engine.update(1000);
        expect(state.upgrades[view.upgrade], view.id).toBe(before + 1);
        expect(state.money, view.id).toBe(1e12 - cost);
        expect(engine.drainEvents(), view.id).toContainEqual(
          expect.objectContaining({ type: 'upgrade', ...view.position }),
        );
        // New buildings never appear on top of the player.
        expect(canStand(state, state.player, 'manager'), view.id).toBe(true);
        // Staying put never buys a second level.
        engine.update(5000);
        expect(state.upgrades[view.upgrade], view.id).toBe(before + 1);
        sold.add(view.id);
      }
    }
    expect([...sold].sort()).toEqual(
      [
        'tomatoPlant',
        'chickenCoop',
        'cashier',
        'helper',
        'expansion',
        'cornFarm',
        'cornPlot',
        'coffeePlant',
        'strawberryBed',
        'carrotBed',
        'wheatField',
        'dairyCow',
        'pasteMachine',
        'coffeeMachine',
        'grillMachine',
        'jamKettle',
        'breadOven',
        'juicePress',
        'dairyMachine',
        'secondCheckout',
        'driveThrough',
        'driveRunner',
        'driveCashier',
        'marketing',
        'accountant',
      ].sort(),
    );
  });

  it('walk the expansion pad through all four areas, each behind its own gates', () => {
    const engine = engineAt(stage({}, 1));
    const { state } = engine;
    state.money = 1e9;
    const expected = [
      ['Production department', 'Level 3'],
      ['Coffee corner', 'Level 6'],
      ['Carrot garden', 'Level 9'],
      ['Dairy meadow', 'Level 12'],
    ];
    for (const [level, [title, gate]] of expected.entries()) {
      const pad = () => engine.pads.views().find((entry) => entry.id === 'expansion');
      expect(pad(), title).toMatchObject({
        title,
        position: EXPANSION_AREAS[level].position,
        requirement: gate,
      });
      state.xp = xpForLevel(3 * (level + 1));
      state.player = { ...GAME_CONFIG.playerStart };
      engine.update(50);
      state.player = { ...pad()!.position };
      engine.update(1000);
      expect(state.upgrades.expansion).toBe(level + 1);
    }
    expect(engine.pads.views().find((entry) => entry.id === 'expansion')).toBeUndefined();
  });

  it('open the drive-through, then offer its runner on the same spot only after a new step', () => {
    const engine = engineAt(stage({ expansion: 1 }));
    const { state } = engine;
    state.money = 1e9;
    state.player = { ...DRIVE_PAD };
    engine.update(1000);
    expect(state.upgrades.driveThrough).toBe(1);
    const runner = engine.pads.views().find((entry) => entry.id === 'driveRunner');
    expect(runner).toMatchObject({ position: DRIVE_PAD, status: 'ready' });
    expect(engine.pads.views().find((entry) => entry.id === 'driveCashier')!.position).toEqual(
      DRIVE_CASHIER_PAD,
    );
    engine.update(5000);
    expect(state.upgrades.driveRunner).toBe(0);
    state.player = { ...GAME_CONFIG.driveThroughPlayerSpot };
    engine.update(50);
    state.player = { ...DRIVE_PAD };
    engine.update(1000);
    expect(state.upgrades.driveRunner).toBe(1);
  });

  it('keep farm pads on the next free plot of each farm', () => {
    const state = stage(STAGES[5]);
    for (const [id, product] of [
      ['cornPlot', 'corn'],
      ['coffeePlant', 'coffee'],
      ['strawberryBed', 'strawberry'],
      ['carrotBed', 'carrot'],
      ['dairyCow', 'milk'],
    ] as const) {
      const view = purchasePadViews(state).find((entry) => entry.id === id);
      if (!view) continue;
      expect(view.position, id).toEqual(plotPosition(product, plotCount(state, product)));
    }
    // A maxed farm retires its pad.
    expect(purchasePadViews(state).map((entry) => entry.id)).not.toContain('cornPlot');
  });
});
