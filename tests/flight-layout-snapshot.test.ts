/**
 * Flight Edition stays on layout 6, unchanged by the shared layout module (AP1D-A, MAP-01).
 * tests/fixtures/flight-layout-v6.json was recorded with this same probe on commit cafa412,
 * before the module existed: walkable grids, route lengths, purchase pads, goal and guidance
 * targets in seven building states, and all 50 queue slots.
 *
 * The states run back to back on purpose: the navigation cache must tell them apart by
 * itself (the recording forced a fresh graph between states).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import snapshot from './fixtures/flight-layout-v6.json';
import { nextBusinessGoal } from '../src/game/data/career';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { MACHINES } from '../src/game/data/machines';
import { PRODUCTS, plotPosition } from '../src/game/data/products';
import { purchasePadViews } from '../src/game/data/purchasePads';
import { guidanceTarget } from '../src/game/systems/BusinessInsights';
import { queuePosition } from '../src/game/systems/CustomerSystem';
import { GameEngine } from '../src/game/systems/GameEngine';
import { canStand, walkRoute } from '../src/game/systems/Navigation';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import { queueSlot } from '../src/game/data/layout';
import type { UpgradeId } from '../src/game/types';

const STATES: Array<Partial<Record<UpgradeId, number>>> = [
  {},
  { eggPlots: 1 },
  { eggPlots: 2, corn: 1, cashier: 1, helpers: 1 },
  { eggPlots: 1, expansion: 1, pasteMachine: 1 },
  {
    eggPlots: 1,
    corn: 1,
    expansion: 2,
    pasteMachine: 1,
    coffeeMachine: 1,
    strawberryBeds: 1,
    jamKettle: 1,
    cashier: 20,
    secondCashier: 1,
  },
  {
    eggPlots: 1,
    corn: 1,
    expansion: 3,
    wheatPlots: 1,
    breadOven: 1,
    juicePress: 1,
    grillMachine: 1,
    driveThrough: 1,
  },
  {
    eggPlots: 5,
    corn: 1,
    expansion: 4,
    pasteMachine: 1,
    coffeeMachine: 1,
    strawberryBeds: 1,
    jamKettle: 1,
    wheatPlots: 1,
    breadOven: 1,
    juicePress: 1,
    grillMachine: 1,
    dairyMachine: 1,
    cashier: 20,
    secondCashier: 1,
    driveThrough: 1,
    helpers: 3,
  },
];
const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
const recorded = snapshot as unknown as Record<string, Record<string, unknown>>;

describe('Flight Edition layout 6 (snapshot from before AP1D)', () => {
  STATES.forEach((upgrades, n) => {
    it(`building state ${n}: walls, stands, routes, pads and targets are unchanged`, () => {
      const state = createInitialState();
      Object.assign(state.upgrades, upgrades);
      applyUpgradeEffects(state);
      new GameEngine(state);
      expect(state.layoutVersion).toBe(6);
      const grid: number[] = [];
      for (let x = GAME_CONFIG.bounds.left; x <= GAME_CONFIG.bounds.right; x += 10)
        for (let y = GAME_CONFIG.bounds.top; y <= GAME_CONFIG.bounds.bottom; y += 10)
          grid.push(
            canStand(state, { x, y }) ? 1 : 0,
            canStand(state, { x, y }, 'manager') ? 1 : 0,
          );
      const points = [
        GAME_CONFIG.playerStart,
        GAME_CONFIG.cashierSpot,
        GAME_CONFIG.storeCash,
        GAME_CONFIG.entrance,
        ...PRODUCTS.map((p) => ({ x: p.shelf.x, y: p.shelf.y + 50 })),
        ...PRODUCTS.filter((p) => p.kind === 'farm').map((p) => plotPosition(p.id, 0)),
        ...MACHINES.map((m) => ({ x: m.position.x, y: m.position.y + 65 })),
        GAME_CONFIG.helperHub,
        GAME_CONFIG.trash,
      ];
      const legs: number[] = [];
      for (const a of points)
        for (const b of points) {
          let length = 0;
          let at = a;
          for (const p of walkRoute(state, a, b)) {
            length += Math.hypot(p.x - at.x, p.y - at.y);
            at = p;
          }
          legs.push(Math.round(length * 10) / 10);
        }
      const expected = recorded[`state${n}`];
      expect(hash(grid)).toBe(expected.grid);
      expect(hash(legs)).toBe(expected.legs);
      expect(purchasePadViews(state).map((v) => `${v.id}@${v.position.x},${v.position.y}`)).toEqual(
        expected.pads,
      );
      expect(nextBusinessGoal(state).target ?? null).toEqual(expected.goal);
      expect(guidanceTarget(state)).toEqual(expected.guide);
    });
  });

  it('keeps all 50 queue slots', () => {
    const state = createInitialState();
    const slots = Array.from({ length: 50 }, (_, i) => queueSlot(state, i));
    expect(slots).toEqual(recorded.queue);
    expect(Array.from({ length: 50 }, (_, i) => queuePosition(i))).toEqual(recorded.queue);
  });
});
