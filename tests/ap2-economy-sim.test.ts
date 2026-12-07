/**
 * AP2A proposal on the real engine (layout 7, AP1 gate on). The sale price and the accountant's
 * trip are mocked with the proposal's functions; everything else is the shipped engine plus the
 * test-only department adapter in tests/sim/ap2/market.ts. Without AP2 state the mocks fall
 * back to the shipped functions, so the AP1 baseline runs unchanged in the same file.
 *
 * `AP2_SIM=docs/ap2a-simulation-report.md npx vitest run tests/ap2-economy-sim.test.ts` writes
 * the report quoted in docs/AP2A_DEPARTMENT_ECONOMY.md (about 20 minutes; format it with
 * Prettier afterwards). The runs are deterministic.
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/game/data/upgrades', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/game/data/upgrades')>();
  const { ap2SalePrice } = await import('./sim/ap2/state');
  return {
    ...original,
    salePrice: (...args: Parameters<typeof original.salePrice>) =>
      ap2SalePrice(...args) ?? original.salePrice(...args),
  };
});
vi.mock('../src/game/data/office', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/game/data/office')>();
  const { ap2AccountantCapacity } = await import('./sim/ap2/state');
  return {
    ...original,
    accountantCapacity: (...args: Parameters<typeof original.accountantCapacity>) =>
      ap2AccountantCapacity(...args) ?? original.accountantCapacity(...args),
  };
});

import { productById, PRODUCTS } from '../src/game/data/products';
import { playerLevel, salePrice } from '../src/game/data/upgrades';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';
import type { GameState, ProductId } from '../src/game/types';
import { playAp2Market, type Ap2Purchase } from './sim/ap2/ap2Bot';
import {
  AP2_CURVES,
  AP2_DEPARTMENTS,
  ap2Price,
  levelCost,
  stageOf,
  type Ap2DepartmentId,
} from './sim/ap2/economy';
import { installAp2 } from './sim/ap2/market';
import { Ap2Collector, type WindowSummary } from './sim/ap2/metrics';
import { standProducts, type Ap2GameState } from './sim/ap2/state';
import { playMarket } from './sim/marketBot';

const REPORT = process.env.AP2_SIM;
const LAYOUT = 7 as const;

const newAp2Market = (rollout: 1 | 2) => {
  const engine = new GameEngine(createInitialState(), { ap1: true, layout: LAYOUT });
  return { engine, departments: installAp2(engine, rollout) };
};

describe('AP2A proposal on the real engine (layout 7)', () => {
  it('plays a new market with staffed stands and quality prices, without Premium brand', () => {
    const { engine, departments } = newAp2Market(1);
    const state = engine.state as Ap2GameState;
    const report = playAp2Market({ engine, departments, durationMs: 8 * 60_000 });
    const ap2 = state.ap2!;
    expect(state.totalServed).toBeGreaterThan(60);
    expect(state.totalWalkouts).toBe(0);
    expect(state.upgrades.brand).toBe(0);
    // The egg department opened with its seller and sold through service, not self-service.
    expect(ap2.departments.egg.open).toBe(true);
    expect(ap2.departments.egg.staff).toBeGreaterThanOrEqual(1);
    expect(state.career.sold.egg).toBeGreaterThan(0);
    expect(report.purchases.some((purchase) => purchase.id === 'tomato:quality')).toBe(true);
    // One price path: checkout, drive-through and contracts read the department's quality.
    for (const id of ['tomato', 'egg', 'corn'] as const)
      expect(salePrice(state, productById(id)!)).toBe(ap2Price(id, ap2.departments[id].quality));
    expect(salePrice(state, productById('tomatoPaste')!)).toBe(15);
    // Stand space grows with the stage on top of the shelf rows.
    expect(state.shelfCapacities.tomato).toBeGreaterThanOrEqual(12);
  });

  it.runIf(Boolean(REPORT))('writes the AP2A simulation report', () => writeReport(), 3_600_000);
});

// ---------------------------------------------------------------------------------------------
// Report

const money = (n: number) =>
  n >= 1e12
    ? `$${(n / 1e12).toFixed(2)}T`
    : n >= 1e9
      ? `$${(n / 1e9).toFixed(2)}B`
      : n >= 1e6
        ? `$${(n / 1e6).toFixed(2)}M`
        : n >= 1e4
          ? `$${(n / 1e3).toFixed(1)}K`
          : `$${Math.round(n).toLocaleString('en-US')}`;
const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)} %`);
const clock = (ms: number | undefined) => {
  if (ms === undefined) return '–';
  const minutes = Math.floor(ms / 60_000);
  return minutes >= 60
    ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')} h`
    : `${minutes}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, '0')}`;
};
const table = (head: string[], rows: string[][]) =>
  [
    `| ${head.join(' | ')} |`,
    `| ${head.map((_, i) => (i ? '---:' : '---')).join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');

interface Checkpoint {
  minute: number;
  window: WindowSummary;
  earned: number;
  served: number;
  money: number;
  /** Cash the accountant has carried to the office and the player has not collected yet. */
  vault: number;
  level: number;
  departments: Array<{ id: Ap2DepartmentId; quality: number; staff: number; speed: number }>;
  store: string;
  purchases: number;
  levels: number;
  maxPrice: number;
  maxNextCost: number;
  /** Seconds between consecutive purchases in the window: median and longest. */
  gap: { median: number; longest: number };
  /** Share of the items' value sold since the last checkpoint that came from department stands. */
  departmentShare: number;
}

interface Run {
  name: string;
  checkpoints: Checkpoint[];
  purchases: Ap2Purchase[];
  stages: Partial<Record<Ap2DepartmentId, Record<number, number>>>;
  snapshots: Record<number, GameState>;
  peakMoney: number;
}

function runScenario(
  name: string,
  rollout: 1 | 2,
  mode: 'active' | 'automation',
  minutes: readonly number[],
  snapshotAt: readonly number[] = [],
): Run {
  const { engine, departments } = newAp2Market(rollout);
  const state = engine.state as Ap2GameState;
  const collector = new Ap2Collector(engine, departments);
  let peakMoney = 0;
  const onStep = () => {
    collector.onStep();
    peakMoney = Math.max(peakMoney, state.money, state.office.vault);
  };
  const run: Run = {
    name,
    checkpoints: [],
    purchases: [],
    stages: {},
    snapshots: {},
    peakMoney: 0,
  };
  let previous = 0;
  let soldBefore = { ...state.career.sold };
  for (const minute of minutes) {
    const report = playAp2Market({
      engine,
      departments,
      durationMs: (minute - previous) * 60_000,
      mode,
      onStep,
    });
    run.purchases.push(...report.purchases);
    for (const purchase of report.purchases)
      if (purchase.stage) {
        const id = purchase.id.split(':')[0] as Ap2DepartmentId;
        const stages = (run.stages[id] ??= {});
        for (let stage = purchase.stage.from + 1; stage <= purchase.stage.to; stage++)
          stages[stage] ??= purchase.at;
      }
    const from = Math.max(previous, minute - 5);
    const inWindow = run.purchases.filter(
      (purchase) => purchase.at >= from * 60_000 && purchase.at < minute * 60_000,
    );
    const times = inWindow.map((purchase) => purchase.at / 1000);
    const gaps = times.slice(1).map((time, i) => time - times[i]);
    gaps.push(minute * 60 - (times[times.length - 1] ?? from * 60));
    gaps.sort((a, b) => a - b);
    const open = AP2_DEPARTMENTS.filter((definition) => state.ap2!.departments[definition.id].open);
    // Value at today's prices of what was sold since the last checkpoint.
    const value = (products: readonly ProductId[]) =>
      products.reduce(
        (sum, id) =>
          sum + (state.career.sold[id] - soldBefore[id]) * salePrice(state, productById(id)!),
        0,
      );
    const departmentValue = value(standProducts(state.ap2!));
    const allValue = value(PRODUCTS.map((product) => product.id));
    soldBefore = { ...state.career.sold };
    run.checkpoints.push({
      minute,
      window: collector.window(from, minute),
      earned: state.totalEarned,
      served: state.totalServed,
      money: state.money,
      vault: state.office.vault,
      level: playerLevel(state.xp),
      departments: open.map((definition) => ({
        id: definition.id,
        ...state.ap2!.departments[definition.id],
      })),
      store: `checkout ${state.upgrades.cashier}${state.upgrades.secondCashier ? ' + 2nd' : ''}, helpers ${state.upgrades.helpers}, carts ${state.upgrades.carts}, marketing ${state.upgrades.customers}, expansion ${state.upgrades.expansion}`,
      purchases: inWindow.length,
      levels: inWindow.reduce((sum, purchase) => sum + purchase.levels, 0),
      maxPrice: Math.max(...PRODUCTS.map((product) => salePrice(state, product))),
      maxNextCost: Math.max(
        ...open.flatMap((definition) =>
          (['quality', 'staff', 'speed'] as const).map(
            (kind) => departments.plan(definition.id, kind, 1).cost,
          ),
        ),
      ),
      gap: { median: gaps[Math.floor(gaps.length / 2)] ?? 0, longest: gaps[gaps.length - 1] ?? 0 },
      departmentShare: allValue ? departmentValue / allValue : 0,
    });
    if (snapshotAt.includes(minute)) run.snapshots[minute] = structuredClone(engine.state);
    previous = minute;
  }
  run.peakMoney = peakMoney;
  return run;
}

/**
 * Continue a frozen market for five minutes without purchases or cash pickups: staff only, the
 * player helping at the till or the busiest stand, the player staying at checkout 1 (tip), or
 * the full active player (supply and help).
 */
function branch(
  frozen: GameState,
  rollout: 1 | 2,
  mode: 'active' | 'automation' | 'help' | 'till',
) {
  const engine = new GameEngine(structuredClone(frozen), { ap1: true, layout: LAYOUT });
  const departments = installAp2(engine, rollout);
  const start = { earned: engine.state.totalEarned, served: engine.state.totalServed };
  playAp2Market({ engine, departments, durationMs: 5 * 60_000, mode, invest: false });
  return {
    income: engine.state.totalEarned - start.earned,
    orders: engine.state.totalServed - start.served,
    walkouts: engine.state.totalWalkouts - frozen.totalWalkouts,
  };
}

function writeReport(): void {
  const early = [5, 10, 20, 30, 60] as const;
  const hours = [...early, 120, 240, 480] as const;
  const runs = {
    r1Active: runScenario('Rollout 1, active', 1, 'active', [...early, 120, 240]),
    r1Auto: runScenario(
      'Rollout 1, automation',
      1,
      'automation',
      [...early, 120, 240],
      [20, 60, 240],
    ),
    r2Active: runScenario('Rollout 2, active', 2, 'active', hours),
    r2Auto: runScenario('Rollout 2, automation', 2, 'automation', hours, [20, 60, 240, 480]),
  };
  const lines: string[] = ['# AP2A simulation report', ''];
  lines.push(
    'Real engine, layout 7, AP1 gate on, 50 ms steps. Proposal curves from tests/sim/ap2/economy.ts.',
    'Windows are the last five minutes before each checkpoint (or since the previous one).',
    '',
  );

  const describeRun = (run: Run) => {
    lines.push(`## ${run.name}`, '');
    lines.push(
      table(
        [
          'Minute',
          'Earned',
          'Income/min',
          'Orders/min',
          'Purchases (levels)',
          'Gap median / max',
          'Can invest',
          'Till 1 / 2 busy',
          'Sellers busy',
          'Waiting at stands',
          'Empty stand',
          'Carts full',
          'Player helping',
          'Walkouts',
        ],
        run.checkpoints.map((c) => [
          String(c.minute),
          money(c.earned),
          money(c.window.incomePerMin),
          c.window.ordersPerMin.toFixed(1),
          `${c.purchases} (${c.levels})`,
          `${Math.round(c.gap.median)} / ${Math.round(c.gap.longest)} s`,
          pct(c.window.canInvest),
          `${pct(c.window.tillBusy)} / ${pct(c.window.till2Busy)}`,
          pct(c.window.sellerBusy),
          c.window.waitingAvg.toFixed(1),
          pct(c.window.shortage),
          pct(c.window.cartsFull),
          pct(c.window.helping),
          String(c.window.walkouts),
        ]),
      ),
      '',
    );
    lines.push(
      table(
        [
          'Minute',
          'Departments: quality (stage) / sellers / speed',
          'Store',
          'Level',
          'Top price',
          'Dearest next level',
          'Department share of sales',
          'Cash / office vault',
        ],
        run.checkpoints.map((c) => [
          String(c.minute),
          c.departments
            .map((d) => `${d.id} ${d.quality} (${stageOf(d.quality)}) / ${d.staff} / ${d.speed}`)
            .join(', '),
          c.store,
          String(c.level),
          money(c.maxPrice),
          money(c.maxNextCost),
          pct(c.departmentShare),
          `${money(c.money)} / ${money(c.vault)}`,
        ]),
      ),
      '',
    );
  };
  for (const run of Object.values(runs)) describeRun(run);

  lines.push('## Stage reached (first time)', '');
  const stageRows: string[][] = [];
  for (const run of [runs.r1Active, runs.r1Auto, runs.r2Active, runs.r2Auto])
    for (const definition of AP2_DEPARTMENTS) {
      const stages = run.stages[definition.id];
      if (!stages) continue;
      stageRows.push([
        run.name,
        definition.id,
        ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map((stage) => clock(stages[stage])),
      ]);
    }
  lines.push(
    table(
      ['Run', 'Department', ...[10, 25, 50, 75, 100, 150, 200, 250, 300].map((q) => `q${q}`)],
      stageRows,
    ),
    '',
  );

  lines.push('## Active help: one frozen market, next five minutes, no purchases', '');
  const branchRows: string[][] = [];
  const gain = (value: number, base: number) =>
    `${Math.round((value / Math.max(1, base) - 1) * 100)} %`;
  for (const [run, rollout] of [
    [runs.r1Auto, 1],
    [runs.r2Auto, 2],
  ] as const)
    for (const [minute, frozen] of Object.entries(run.snapshots)) {
      const idle = branch(frozen, rollout, 'automation');
      const help = branch(frozen, rollout, 'help');
      const till = branch(frozen, rollout, 'till');
      const active = branch(frozen, rollout, 'active');
      branchRows.push([
        `rollout ${rollout}, minute ${minute}`,
        `${idle.orders} · ${money(idle.income)} · ${idle.walkouts}`,
        `${help.orders} · ${money(help.income)} · ${help.walkouts}`,
        gain(help.income, idle.income),
        `${till.orders} · ${money(till.income)} · ${till.walkouts}`,
        gain(till.income, idle.income),
        `${active.orders} · ${money(active.income)} · ${active.walkouts}`,
        gain(active.income, idle.income),
      ]);
    }
  lines.push(
    table(
      [
        'Frozen market',
        'Staff only: orders · income · walkouts',
        'Player helps at till or stand',
        'Gain',
        'Player stays at checkout 1',
        'Gain',
        'Active player (supply and help)',
        'Gain',
      ],
      branchRows,
    ),
    '',
  );

  lines.push('## AP1 baseline (Premium brand, same layout, tests/sim/marketBot.ts)', '');
  const baseline = new GameEngine(createInitialState(), { ap1: true, layout: LAYOUT });
  const baseRows: string[][] = [];
  let before = 0;
  let lastEarned = 0;
  for (const minute of early) {
    // playMarket runs until this game time (an end time, not a duration).
    const report = playMarket({
      durationMs: minute * 60_000,
      engine: baseline,
      bottlenecks: true,
    });
    const state = baseline.state;
    baseRows.push([
      String(minute),
      money(state.totalEarned),
      money((state.totalEarned - lastEarned) / (minute - before)),
      String(state.totalServed),
      String(report.purchases.length),
      String(state.upgrades.brand),
    ]);
    lastEarned = state.totalEarned;
    before = minute;
  }
  lines.push(
    table(
      ['Minute', 'Earned', 'Income/min (since last)', 'Orders', 'Purchases', 'Brand level'],
      baseRows,
    ),
    '',
  );

  lines.push('## Money safety', '');
  const safety: string[][] = Object.values(runs).map((run) => {
    const last = run.checkpoints[run.checkpoints.length - 1];
    return [
      run.name,
      `${last.minute} min`,
      money(last.earned),
      money(run.peakMoney),
      money(last.maxPrice),
      money(last.maxNextCost),
    ];
  });
  lines.push(
    table(
      ['Run', 'At', 'Earned', 'Peak cash or vault', 'Top item price', 'Dearest next level'],
      safety,
    ),
    '',
  );
  const capBasket = Math.max(...PRODUCTS.map((p) => ap2Price(p.id, AP2_CURVES.maxQuality))) * 6;
  const capLevel = Math.max(
    ...AP2_DEPARTMENTS.map((definition) =>
      levelCost(definition, 'quality', AP2_CURVES.maxQuality - 1),
    ),
  );
  lines.push(
    `At the quality cap (${AP2_CURVES.maxQuality}) the dearest item is ${money(capBasket / 6)}, a full six-item basket ${money(capBasket)} (with tip ${money(capBasket * 1.5)}), and the last quality level ${money(capLevel)}. The ledger limit is ${money(Number.MAX_SAFE_INTEGER)}.`,
    '',
  );
  writeFileSync(REPORT!, lines.join('\n'));
  expect(lines.length).toBeGreaterThan(20);
}
