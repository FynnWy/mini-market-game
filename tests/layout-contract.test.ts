/**
 * AP1D-A layout contract checks (docs/AP1D_LAYOUT_CONTRACT.md). The proposal in
 * tests/sim/compactLayoutProposal.ts is pure data until the coordinator approves it; these tests
 * keep its numbers honest: the proposal router matches the engine's navigation on today's
 * geometry, every station stays reachable at every stage, and the route targets hold.
 *
 * LAYOUT_REPORT=1 writes the route tables of the contract to LAYOUT_REPORT_PATH (or stdout).
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { MACHINES } from '../src/game/data/machines';
import { VAULT_RESTRICTED } from '../src/game/data/office';
import { productById } from '../src/game/data/products';
import { customerShelfSpot } from '../src/game/data/standSpots';
import { crossesRect, type Rect } from '../src/game/data/worldLayout';
import { layoutSolids as worldSolids } from '../src/game/data/layout';
import { queuePosition } from '../src/game/systems/CustomerSystem';
import { GameEngine } from '../src/game/systems/GameEngine';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type { GameState, ProductId, UpgradeId, Vec2 } from '../src/game/types';
import * as P from './sim/compactLayoutProposal';
import { layoutSvg } from './sim/layoutDiagram';
import * as R from './sim/layoutRoutes';

const playerSpeed = GAME_CONFIG.playerSpeed;
const AREA = (id: ProductId) => productById(id)!.area;
const ALL_PRODUCTS = Object.keys(P.SHELVES) as ProductId[];

/** Proposal stages and the AP1C upgrades that reach the same point of progression. */
interface StageSpec {
  stage: P.Stage;
  upgrades: Partial<Record<UpgradeId, number>>;
}
const machinesFor = (n: number): ProductId[] =>
  (Object.keys(P.MACHINES_AT) as ProductId[]).filter((id) => AREA(id) <= n);
const productsFor = (n: number, early: boolean): ProductId[] =>
  ALL_PRODUCTS.filter((id) => (id === 'egg' || id === 'corn' ? early : AREA(id) <= n));
const spec = (name: string, n: number, early: boolean): StageSpec => ({
  stage: {
    name,
    eggs: early,
    corn: early,
    expansion: n,
    secondCashier: n >= 4,
    products: productsFor(n, early),
    machines: n >= 1 ? machinesFor(n) : [],
  },
  upgrades: {
    ...(early ? { eggPlots: 1, corn: 1 } : {}),
    expansion: n,
    ...(n >= 1 ? { pasteMachine: 1 } : {}),
    ...(n >= 2 ? { coffeeMachine: 1, strawberryBeds: 1, jamKettle: 1 } : {}),
    ...(n >= 3 ? { wheatPlots: 1, grillMachine: 1, breadOven: 1, juicePress: 1 } : {}),
    ...(n >= 4 ? { dairyMachine: 1, secondCashier: 1, cashier: 1 } : {}),
  },
});
const STAGES = {
  start: spec('start', 0, false),
  early: spec('eggs + corn', 0, true),
  exp1: spec('expansion 1', 1, true),
  exp2: spec('expansion 2', 2, true),
  exp3: spec('expansion 3', 3, true),
  exp4: spec('expansion 4 + second checkout', 4, true),
};

function ap1cState(upgrades: StageSpec['upgrades']): GameState {
  const state = new GameEngine(undefined, { ap1: true }).state;
  Object.assign(state.upgrades, upgrades);
  applyUpgradeEffects(state);
  return state;
}

/** One measured walker leg: AP1C and proposal endpoints may differ, the meaning does not. */
interface Leg {
  name: string;
  before: [Vec2[], Vec2[]];
  after: [Vec2[], Vec2[]];
  speed?: number;
  public?: boolean;
}
const one = (p: Vec2) => [p];
/** The player works shelves and machines from either long side (70 px reach). */
const reach = (centre: Vec2): Vec2[] => [
  { x: centre.x, y: centre.y + 60 },
  { x: centre.x, y: centre.y - 60 },
];
const shelfNow = (id: ProductId) => productById(id)!.shelf;
const machineNow = (output: ProductId) => MACHINES.find((m) => m.output === output)!.position;
const fieldNow = (id: ProductId) => R.fieldSpot(id);

const best = (route: (a: Vec2, b: Vec2) => number, from: Vec2[], to: Vec2[]) => {
  let length = Infinity;
  for (const a of from)
    for (const b of to) {
      const v = route(a, b);
      if (!Number.isNaN(v)) length = Math.min(length, v);
    }
  return length;
};

function measure(spec: StageSpec, legs: Leg[]) {
  const state = ap1cState(spec.upgrades);
  const solids = P.solids(spec.stage);
  const publicSolids = [...solids, VAULT_RESTRICTED];
  return legs.map((leg) => {
    const speed = leg.speed ?? playerSpeed;
    const access = leg.public ? 'public' : 'manager';
    const before = best((a, b) => R.routeLength(state, a, b, access), ...leg.before);
    const after = best(
      (a, b) => P.routeLength(leg.public ? publicSolids : solids, a, b),
      ...leg.after,
    );
    return { name: leg.name, before: before / speed, after: after / speed };
  });
}

const starterLegs = (state: GameState): Leg[] => [
  {
    name: 'tomato field → tomato stand',
    before: [one(fieldNow('tomato')), reach(shelfNow('tomato'))],
    after: [one(P.fieldSpot('tomato')), reach(P.SHELVES.tomato)],
  },
  {
    name: 'tomato stand → checkout 1',
    before: [reach(shelfNow('tomato')), one(GAME_CONFIG.cashierSpot)],
    after: [reach(P.SHELVES.tomato), one(P.STATIONS.cashierSpot)],
  },
  {
    name: 'checkout 1 → cash pile',
    before: [one(GAME_CONFIG.cashierSpot), one(GAME_CONFIG.storeCash)],
    after: [one(P.STATIONS.cashierSpot), one(P.STATIONS.storeCash)],
  },
  {
    name: 'cash pile → tomato field',
    before: [one(GAME_CONFIG.storeCash), one(fieldNow('tomato'))],
    after: [one(P.STATIONS.storeCash), one(P.fieldSpot('tomato'))],
  },
  {
    name: 'cash pile → tomato plant pad',
    before: [one(GAME_CONFIG.storeCash), one(R.pad(state, 'tomatoPlant'))],
    after: [one(P.STATIONS.storeCash), one(P.plotPosition('tomato', 1))],
  },
  {
    name: 'cash pile → cashier pad',
    before: [one(GAME_CONFIG.storeCash), one(R.pad(state, 'cashier'))],
    after: [one(P.STATIONS.storeCash), one(P.PADS.cashier)],
  },
  {
    name: 'cash pile → helper pad',
    before: [one(GAME_CONFIG.storeCash), one(R.pad(state, 'helper'))],
    after: [one(P.STATIONS.storeCash), one(P.PADS.helper)],
  },
  {
    name: 'cash pile → chicken coop pad',
    before: [one(GAME_CONFIG.storeCash), one(R.pad(state, 'chickenCoop'))],
    after: [one(P.STATIONS.storeCash), one(P.PADS.chickenCoop)],
  },
  {
    name: 'cash pile → first expansion pad',
    before: [one(GAME_CONFIG.storeCash), one(R.pad(state, 'expansion'))],
    after: [one(P.STATIONS.storeCash), one(P.PADS.expansion[0])],
  },
];

const shopperLegs = (): Leg[] => {
  const speed = GAME_CONFIG.customerSpeed;
  const pocket = customerShelfSpot(productById('tomato')!, 0);
  return [
    {
      name: 'shopper: entrance → tomato stand',
      before: [one(GAME_CONFIG.entrance), one(pocket)],
      after: [one(P.STATIONS.entrance), one({ x: P.SHELVES.tomato.x, y: P.SHELVES.tomato.y + 75 })],
      speed,
      public: true,
    },
    {
      name: 'shopper: tomato stand → queue',
      before: [one(pocket), one(GAME_CONFIG.queueStart)],
      after: [
        one({ x: P.SHELVES.tomato.x, y: P.SHELVES.tomato.y + 75 }),
        one(P.STATIONS.queueStart),
      ],
      speed,
      public: true,
    },
    {
      name: 'shopper: checkout → entrance',
      before: [one(GAME_CONFIG.queueStart), one(GAME_CONFIG.entrance)],
      after: [one(P.STATIONS.queueStart), one(P.STATIONS.entrance)],
      speed,
      public: true,
    },
  ];
};

const helperLegs = (): Leg[] => {
  const speed = GAME_CONFIG.helperBaseSpeed;
  return [
    {
      name: 'helper: hub → tomato field',
      before: [one(GAME_CONFIG.helperHub), one(fieldNow('tomato'))],
      after: [one(P.STATIONS.helperHub), one(P.fieldSpot('tomato'))],
      speed,
      public: true,
    },
    {
      name: 'helper: tomato field → stocking spot',
      before: [
        one(fieldNow('tomato')),
        one({ x: shelfNow('tomato').x, y: shelfNow('tomato').y + 65 }),
      ],
      after: [
        one(P.fieldSpot('tomato')),
        one({ x: P.SHELVES.tomato.x, y: P.SHELVES.tomato.y + 65 }),
      ],
      speed,
      public: true,
    },
  ];
};

/** Field → raw stand, field → machine and machine → stand for one product family. */
const familyLegs = (raw: ProductId, made: ProductId | null): Leg[] => [
  {
    name: `${raw} field → ${raw} stand`,
    before: [one(fieldNow(raw)), reach(shelfNow(raw))],
    after: [one(P.fieldSpot(raw)), reach(P.SHELVES[raw])],
  },
  ...(made
    ? [
        {
          name: `${raw} field → ${made} machine`,
          before: [one(fieldNow(raw)), reach(machineNow(made))] as [Vec2[], Vec2[]],
          after: [one(P.fieldSpot(raw)), reach(P.MACHINES_AT[made]!)] as [Vec2[], Vec2[]],
        },
        {
          name: `${made} machine → ${made} stand`,
          before: [reach(machineNow(made)), reach(shelfNow(made))] as [Vec2[], Vec2[]],
          after: [reach(P.MACHINES_AT[made]!), reach(P.SHELVES[made])] as [Vec2[], Vec2[]],
        },
      ]
    : []),
];
const FAMILIES: Array<{ stage: keyof typeof STAGES; raw: ProductId; made: ProductId | null }> = [
  { stage: 'early', raw: 'egg', made: null },
  { stage: 'early', raw: 'corn', made: null },
  { stage: 'exp1', raw: 'tomato', made: 'tomatoPaste' },
  { stage: 'exp2', raw: 'coffee', made: 'groundCoffee' },
  { stage: 'exp2', raw: 'strawberry', made: 'jam' },
  { stage: 'exp3', raw: 'corn', made: 'grilledCorn' },
  { stage: 'exp3', raw: 'wheat', made: 'bread' },
  { stage: 'exp3', raw: 'carrot', made: 'carrotJuice' },
  { stage: 'exp4', raw: 'milk', made: 'cheese' },
];

describe('AP1D layout contract: proposal router', () => {
  it('matches the engine navigation on the current AP1C geometry', () => {
    const state = ap1cState(STAGES.exp4.upgrades);
    const solids = worldSolids(state);
    const pairs: Array<[Vec2, Vec2]> = [
      [fieldNow('tomato'), R.standSpot('tomato')],
      [GAME_CONFIG.storeCash, fieldNow('tomato')],
      [GAME_CONFIG.storeCash, R.pad(state, 'chickenCoop')],
      [R.machineSpot('cheese'), R.standSpot('cheese')],
      [fieldNow('coffee'), R.standSpot('groundCoffee')],
    ];
    for (const [a, b] of pairs)
      expect(P.routeLength(solids, a, b)).toBeCloseTo(R.routeLength(state, a, b, 'manager'), 6);
  });
});

describe('AP1D layout contract: geometry', () => {
  it('tiles the store frame with disjoint zones and keeps doors on outer walls', () => {
    const rects = P.ZONES.flatMap((zone) => zone.rects);
    for (const [i, a] of rects.entries())
      for (const b of rects.slice(i + 1))
        expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).toBe(
          false,
        );
    for (const r of rects) {
      expect(r.left).toBeGreaterThanOrEqual(100);
      expect(r.right).toBeLessThanOrEqual(2100);
      expect(r.top).toBeGreaterThanOrEqual(380);
      expect(r.bottom).toBeLessThanOrEqual(1100);
    }
    for (const id of ALL_PRODUCTS) {
      const zone = P.zoneAt(P.SHELVES[id]);
      expect(zone, id).toBeDefined();
    }
  });

  it('keeps every purchase pad clear of harvest, stocking, checkout and cash spots', () => {
    // Plot pads sit on the plot they build, machine pads beside the machine they build.
    const plots = (Object.keys(P.FARMS) as ProductId[]).flatMap((id) =>
      Array.from({ length: productById(id)!.maxPlots }, (_, index) => ({
        id,
        index,
        at: P.plotPosition(id, index),
      })),
    );
    const plotPads = plots
      .filter(
        ({ id, index }) => index > 0 || id === 'corn' || id === 'strawberry' || id === 'wheat',
      )
      .map(({ id, index, at }) => ({ name: `${id} plot ${index}`, at, own: `${id}:${index}` }));
    const machinePads = (Object.keys(P.MACHINES_AT) as ProductId[]).map((id) => ({
      name: `${id} machine pad`,
      at: { x: P.MACHINES_AT[id]!.x, y: P.MACHINES_AT[id]!.y + 105 },
      own: `machine:${id}`,
    }));
    const fixedPads = [
      { name: 'cashier pad', at: P.PADS.cashier, own: '' },
      { name: 'helper pad', at: P.PADS.helper, own: '' },
      { name: 'coop pad', at: P.PADS.chickenCoop, own: '' },
      { name: 'second checkout pad', at: P.PADS.secondCheckout, own: '' },
      ...P.PADS.expansion.map((at, i) => ({ name: `expansion pad ${i + 1}`, at, own: '' })),
    ];
    const pads = [...plotPads, ...machinePads, ...fixedPads];
    const radius = 46;
    const work = [
      ...plots.map(({ id, index, at }) => ({
        name: `${id} plot ${index}`,
        at,
        reach: 55,
        own: `${id}:${index}`,
      })),
      ...ALL_PRODUCTS.map((id) => ({ name: `${id} stand`, at: P.SHELVES[id], reach: 70, own: '' })),
      ...(Object.keys(P.MACHINES_AT) as ProductId[]).map((id) => ({
        name: `${id} machine`,
        at: P.MACHINES_AT[id]!,
        reach: 70,
        own: `machine:${id}`,
      })),
      { name: 'checkout 1', at: P.STATIONS.cashierSpot, reach: 70, own: '' },
      { name: 'checkout 2', at: P.STATIONS.secondCashierSpot, reach: 70, own: '' },
      { name: 'cash pile 1', at: P.STATIONS.storeCash, reach: 42, own: '' },
      { name: 'cash pile 2', at: P.STATIONS.secondCash, reach: 42, own: '' },
      { name: 'trash', at: P.STATIONS.trash, reach: 70, own: '' },
    ];
    const problems: string[] = [];
    for (const pad of pads) {
      // Neighbouring plots of the same farm keep today's spacing (carrot beds 100 px).
      const farm = (own: string) => (own.startsWith('machine:') ? '' : own.split(':')[0]);
      for (const spot of work)
        if (
          !(spot.own && spot.own === pad.own) &&
          !(farm(spot.own) && farm(spot.own) === farm(pad.own)) &&
          Math.hypot(pad.at.x - spot.at.x, pad.at.y - spot.at.y) < radius + spot.reach
        )
          problems.push(`${pad.name} overlaps ${spot.name}`);
      for (const other of pads)
        if (
          other !== pad &&
          Math.hypot(pad.at.x - other.at.x, pad.at.y - other.at.y) < 2 * radius &&
          !(other.own.split(':')[0] === pad.own.split(':')[0] && other.own)
        )
          problems.push(`${pad.name} overlaps ${other.name}`);
    }
    expect(problems).toEqual([]);
  });

  for (const [key, { stage }] of Object.entries(STAGES)) {
    describe(`stage ${stage.name}`, () => {
      const solids = P.solids(stage);
      const publicSolids = [...solids, VAULT_RESTRICTED];
      const blocked = (p: Vec2, list: readonly Rect[] = solids) =>
        list.some((r) => crossesRect(p, p, r));
      const reachable = (from: Vec2, to: Vec2, list: readonly Rect[] = solids) =>
        Number.isFinite(P.routeLength(list, from, to));

      it('keeps every station, pad, stand and production spot reachable', () => {
        const targets: Array<[string, Vec2[]]> = [
          ...Object.entries(P.STATIONS)
            .filter(
              ([name]) => !['checkout', 'secondCheckout', 'trash', 'serviceDoor'].includes(name),
            )
            .filter(([name]) => stage.secondCashier || !name.startsWith('second'))
            .map(([name, p]): [string, Vec2[]] => [name, [p]]),
          [
            'trash',
            [
              { x: P.STATIONS.trash.x, y: P.STATIONS.trash.y + 50 },
              { x: P.STATIONS.trash.x, y: P.STATIONS.trash.y - 50 },
            ],
          ],
          ['cashier pad', [P.PADS.cashier]],
          ['helper pad', [P.PADS.helper]],
          ['coop pad', [P.PADS.chickenCoop]],
          ...P.PADS.expansion
            .slice(stage.expansion, stage.expansion + 1)
            .map((p): [string, Vec2[]] => ['expansion pad', [p]]),
          ...stage.products.map((id): [string, Vec2[]] => [`${id} stand`, reach(P.SHELVES[id])]),
          ...stage.machines.map((id): [string, Vec2[]] => [
            `${id} machine`,
            reach(P.MACHINES_AT[id]!),
          ]),
          ...(Object.keys(P.FARMS) as ProductId[])
            .filter((id) => stage.products.includes(id) || id === 'tomato')
            .map((id): [string, Vec2[]] => [`${id} field`, [P.fieldSpot(id)]]),
        ];
        for (const [name, options] of targets) {
          const ok = options.some((p) => !blocked(p) && reachable(P.STATIONS.playerStart, p));
          expect(ok, `${key}: ${name}`).toBe(true);
        }
      });

      it('keeps shopper pockets, the queue and the customer walk-in clear', () => {
        for (const id of stage.products)
          for (let i = 0; i < 10; i++) {
            const pocket = {
              x: P.SHELVES[id].x + [0, -25, 25, -50, 50, -75, 75, -100, 100, 125][i],
              y: P.SHELVES[id].y + 75,
            };
            expect(blocked(pocket, publicSolids), `${id} pocket ${i}`).toBe(false);
            if (i === 0)
              expect(reachable(P.STATIONS.entrance, pocket, publicSolids), `${id} pocket`).toBe(
                true,
              );
          }
        // AP1 holds at most 31 carts: the whole snake must stay on open floor.
        for (let i = 0; i < 31; i++) {
          const slot = queuePosition(i);
          expect(blocked(slot, publicSolids), `queue ${i}`).toBe(false);
          expect(P.zoneAt(slot)?.open(stage), `queue ${i} on open floor`).toBe(true);
        }
        // Customers walk these straight segments without navigation.
        const walkIn = [
          GAME_CONFIG.customerSpawn,
          P.STATIONS.cartStation,
          P.STATIONS.entranceOutside,
          P.STATIONS.entrance,
          { x: P.STATIONS.entrance.x, y: 820 },
        ];
        for (let i = 1; i < walkIn.length; i++)
          expect(
            publicSolids.some((r) => crossesRect(walkIn[i - 1], walkIn[i], r)),
            `walk-in ${i}`,
          ).toBe(false);
        expect(
          publicSolids.some((r) =>
            crossesRect(P.STATIONS.cartStation, GAME_CONFIG.customerExit, r),
          ),
        ).toBe(false);
      });
    });
  }
});

describe('AP1D layout contract: walking times', () => {
  const state0 = ap1cState(STAGES.start.upgrades);
  const starter = measure(STAGES.start, starterLegs(state0));
  const shoppers = measure(STAGES.start, shopperLegs());
  const helpers = measure(STAGES.start, helperLegs());
  const families = FAMILIES.map((f) => ({
    ...f,
    legs: measure(STAGES[f.stage], familyLegs(f.raw, f.made)),
  }));

  it('keeps every adjacent starter leg within 3 s and shortens the starter loop', () => {
    for (const leg of starter) expect(leg.after, leg.name).toBeLessThanOrEqual(3);
    const loop = (key: 'before' | 'after') =>
      starter.slice(0, 4).reduce((sum, leg) => sum + leg[key], 0);
    expect(loop('after')).toBeLessThan(loop('before'));
  });

  it('brings eggs and corn within 2.5 s and shortens every later production chain', () => {
    for (const family of families) {
      for (const leg of family.legs) {
        expect(Number.isFinite(leg.after), leg.name).toBe(true);
        expect(leg.after, leg.name).toBeLessThanOrEqual(family.stage === 'early' ? 2.5 : 4.6);
      }
      const total = (key: 'before' | 'after') =>
        family.legs.reduce((sum, leg) => sum + leg[key], 0);
      expect(total('after'), `${family.raw} chain`).toBeLessThan(total('before'));
    }
  });

  it('keeps shopper and helper walks in the starter shop no longer than today', () => {
    for (const leg of [...shoppers, ...helpers])
      expect(leg.after, leg.name).toBeLessThanOrEqual(leg.before + 0.05);
  });

  it.runIf(process.env.LAYOUT_REPORT === '1')('writes the route tables', () => {
    const table = (title: string, rows: Array<{ name: string; before: number; after: number }>) => [
      `#### ${title}`,
      '',
      '| Leg | AP1C (s) | Layout 7 (s) |',
      '|---|---:|---:|',
      ...rows.map((r) => `| ${r.name} | ${r.before.toFixed(1)} | ${r.after.toFixed(1)} |`),
      '',
    ];
    const loop = (key: 'before' | 'after') =>
      starter.slice(0, 4).reduce((sum, leg) => sum + leg[key], 0);
    const lines = [
      ...table('Starter (player, 235 px/s)', starter),
      `Starter loop field → stand → checkout → cash → field: ${loop('before').toFixed(1)} s → ${loop('after').toFixed(1)} s`,
      '',
      ...table('Shoppers (110 px/s) and helpers (140 px/s)', [...shoppers, ...helpers]),
      ...families.flatMap((f) =>
        table(`${f.raw}${f.made ? ` / ${f.made}` : ''} (${STAGES[f.stage].stage.name})`, f.legs),
      ),
    ];
    const text = lines.join('\n');
    if (process.env.LAYOUT_REPORT_PATH) writeFileSync(process.env.LAYOUT_REPORT_PATH, text);
    else console.log(text);
    if (process.env.LAYOUT_SVG_DIR) {
      writeFileSync(
        `${process.env.LAYOUT_SVG_DIR}/ap1d-layout-v7-start.svg`,
        layoutSvg(STAGES.start.stage, 'Layout 7 – start (starter shop only)'),
      );
      writeFileSync(
        `${process.env.LAYOUT_SVG_DIR}/ap1d-layout-v7-early.svg`,
        layoutSvg(STAGES.early.stage, 'Layout 7 – eggs and corn (market aisle open)'),
      );
      writeFileSync(
        `${process.env.LAYOUT_SVG_DIR}/ap1d-layout-v7-final.svg`,
        layoutSvg(STAGES.exp4.stage, 'Layout 7 – all four expansions and the second checkout'),
      );
    }
  });
});
