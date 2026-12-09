/**
 * AP4B routes on the engine's own navigation (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §9, criteria
 * 3, 4 and 7): the start loop, the pallet → stand legs, the navigation graph's size and the
 * office walks of layout 8 against layout 7. AP4A measured these on the candidate plan; here
 * they are measured on `walkRoute` with the production solids. `AP4B_ROUTES=<file>` writes the
 * measured values.
 */
import { writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { AP4_PICKS } from '../src/game/data/ap4Layout';
import { CASH_POINTS, cashPointOpen, cashPosition } from '../src/game/data/cashPoints';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { layoutSolids, standSpot, type WalkAudience } from '../src/game/data/layout';
import { officeAt, vaultRestrictedAt } from '../src/game/data/office';
import { PRODUCTS } from '../src/game/data/products';
import { crossesRect } from '../src/game/data/worldLayout';
import { GameEngine } from '../src/game/systems/GameEngine';
import { walkRoute } from '../src/game/systems/Navigation';
import { createInitialState } from '../src/game/systems/SaveSystem';
import type { GameState, ProductId, UpgradeId, Vec2 } from '../src/game/types';
import type { VaultAccess } from '../src/game/data/office';

const length = (state: GameState, from: Vec2, to: Vec2, access: VaultAccess): number => {
  const path = walkRoute(state, from, to, access);
  expect(path.length, `route ${JSON.stringify(from)} → ${JSON.stringify(to)}`).toBeGreaterThan(0);
  return path.reduce(
    (sum, point, index) =>
      sum +
      Math.hypot(point.x - (path[index - 1] ?? from).x, point.y - (path[index - 1] ?? from).y),
    0,
  );
};
const seconds = (units: number) => units / GAME_CONFIG.playerSpeed;
const f = (value: number) => value.toFixed(2);
const notes: string[] = [];
afterAll(() => {
  if (process.env.AP4B_ROUTES) writeFileSync(process.env.AP4B_ROUTES, notes.join('\n') + '\n');
});

/** The node count of the engine's visibility graph (the rule of Navigation.graph). */
function graphNodes(state: GameState, audience: WalkAudience, authorized: boolean): number {
  const solids = [
    ...layoutSolids(state, audience),
    ...(authorized ? [] : [vaultRestrictedAt(state)]),
  ];
  const { bounds } = GAME_CONFIG;
  return solids
    .flatMap((r) => [
      { x: r.left - 10, y: r.top - 10 },
      { x: r.right + 10, y: r.top - 10 },
      { x: r.left - 10, y: r.bottom + 10 },
      { x: r.right + 10, y: r.bottom + 10 },
    ])
    .filter(
      (p) =>
        p.x >= bounds.left &&
        p.x <= bounds.right &&
        p.y >= bounds.top &&
        p.y <= bounds.bottom &&
        !solids.some((r) => crossesRect(p, p, r)),
    ).length;
}

const FULL_BUILD: UpgradeId[] = [
  'eggPlots',
  'cashier',
  'helpers',
  'expansion',
  'corn',
  'expansion',
  'strawberryBeds',
  'jamKettle',
  'expansion',
  'wheatPlots',
  'breadOven',
  'grillMachine',
  'juicePress',
  'pasteMachine',
  'coffeeMachine',
  'expansion',
  'dairyMachine',
  'secondCashier',
  'driveThrough',
];
/** A market of either economy with every stand, lane and the drive-through open. */
function fullBuild(economy: 'ap2' | 'ap4'): GameState {
  const engine = new GameEngine(createInitialState(economy), { economy });
  Object.assign(engine.state, { money: 1e12, xp: 1e9, totalServed: 100_000 });
  for (const id of FULL_BUILD) expect(engine.purchaseUpgrade(id), id).toBe(true);
  for (let lane = 0; lane < 2; lane++) expect(engine.purchaseCheckoutLane().ok).toBe(true);
  expect(engine.state.layoutVersion).toBe(economy === 'ap4' ? 8 : 7);
  return engine.state;
}

describe('AP4B routes (criteria 3, 4 and 7)', () => {
  it('start loop: tomato pallet → stand → lane-1 cashier → pallet within 6.2 s', () => {
    const state = createInitialState('ap4');
    const pick = AP4_PICKS.tomato;
    const stand = standSpot(state, 'tomato');
    const cashier = GAME_CONFIG.cashierSpot;
    const legs = [
      length(state, pick, stand, 'manager'),
      length(state, stand, cashier, 'manager'),
      length(state, cashier, pick, 'manager'),
    ].map(seconds);
    const loop = legs.reduce((a, b) => a + b, 0);
    notes.push(`Start loop: ${legs.map(f).join(' + ')} = ${f(loop)} s`);
    expect(loop).toBeLessThanOrEqual(6.2);
  });

  it('pallet → stand: start products ≤ 3 s, every product ≤ 5 s, mean ≤ 2.5 s', () => {
    const state = fullBuild('ap4');
    const legs = Object.fromEntries(
      PRODUCTS.map(({ id }) => [
        id,
        seconds(length(state, AP4_PICKS[id], standSpot(state, id, 65), 'staff')),
      ]),
    ) as Record<ProductId, number>;
    for (const id of ['tomato', 'tomatoPaste', 'egg', 'corn'] as const)
      expect(legs[id], id).toBeLessThanOrEqual(3);
    for (const { id } of PRODUCTS) expect(legs[id], id).toBeLessThanOrEqual(5);
    const values = Object.values(legs);
    notes.push(
      `Pallet → stand (s): ${PRODUCTS.map(({ id }) => `${id} ${f(legs[id])}`).join(', ')}; ` +
        `mean ${f(values.reduce((a, b) => a + b, 0) / values.length)}`,
    );
    expect(values.reduce((a, b) => a + b, 0) / values.length).toBeLessThanOrEqual(2.5);
  });

  it('navigation graph: at most 1.2× the nodes of layout 7, for shoppers and for staff', () => {
    const l7 = fullBuild('ap2');
    const l8 = fullBuild('ap4');
    const base = graphNodes(l7, 'staff', false);
    notes.push(
      `Graph nodes: layout 7 ${base}; layout 8 shoppers ${graphNodes(l8, 'customers', false)}, ` +
        `staff ${graphNodes(l8, 'staff', false)}, vault staff ${graphNodes(l8, 'staff', true)}`,
    );
    for (const audience of ['customers', 'staff'] as const)
      for (const authorized of [false, true])
        expect(
          graphNodes(l8, audience, authorized),
          `${audience} ${authorized}`,
        ).toBeLessThanOrEqual(1.2 * base);
  });

  it('office walks keep their length; cash runs to the shifted office stay within 5 %', () => {
    const l7 = fullBuild('ap2');
    const l8 = fullBuild('ap4');
    const walks = (state: GameState) => {
      const office = officeAt(state);
      return {
        office: length(state, office.accountantSeat, office.vaultCollect, 'accountant'),
        cash: CASH_POINTS.filter(({ id }) => cashPointOpen(state, id)).map(({ id }) =>
          length(state, cashPosition(id), office.accountantSeat, 'accountant'),
        ),
      };
    };
    const [before, after] = [walks(l7), walks(l8)];
    notes.push(
      `Accountant seat → vault: ${f(seconds(before.office))} → ${f(seconds(after.office))} s; ` +
        `cash point → seat: ${before.cash.map((v, i) => `${f(seconds(v))} → ${f(seconds(after.cash[i]))}`).join(', ')} s`,
    );
    expect(after.office).toBeCloseTo(before.office, 0);
    expect(after.cash.length).toBe(before.cash.length);
    after.cash.forEach((units, index) =>
      expect(units / before.cash[index], CASH_POINTS[index].id).toBeLessThanOrEqual(1.05),
    );
  });
});
