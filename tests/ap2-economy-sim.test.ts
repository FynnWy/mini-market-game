/**
 * AP2 department economy on the production engine (layout 7): `createInitialState('ap2')` and
 * `GameEngine` option `economy: 'ap2'`. No mocked price or accountant function and no swapped
 * engine system: prices, service, purchases, goals and saves are the shipped code. The bot
 * (tests/sim/ap2/ap2Bot.ts) reads only the engine's department contract.
 *
 * `AP2_SIM=docs/ap2a-simulation-report.md npx vitest run tests/ap2-economy-sim.test.ts` writes
 * the report quoted in docs/AP2A_DEPARTMENT_ECONOMY.md (about half an hour; format it with
 * Prettier afterwards). `AP2_SIM_CALIBRATE=1` prints only the goal calibration table of a run
 * without department rewards (`=claimed`: with them; `AP2_SIM_REWARD_SCALE` scales the rewards
 * for that experiment only, never in the report). The runs
 * are deterministic.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AP2_BUSINESS_MILESTONES } from '../src/game/data/career';
import {
  AP2_CURVES,
  DEPARTMENTS,
  ECONOMY_REVISION,
  ap2BookedSales,
  ap2Price,
  levelCost,
  stageOf,
} from '../src/game/data/departmentEconomy';
import type { DepartmentId } from '../src/game/data/departments';
import { AP2_MILESTONES } from '../src/game/data/laterGoals';
import { PRODUCTS, productById } from '../src/game/data/products';
import { playerLevel, salePrice } from '../src/game/data/upgrades';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';
import type { GameState } from '../src/game/types';
import { playAp2Market, type Ap2Purchase } from './sim/ap2/ap2Bot';
import { Ap2Collector, type WindowSummary } from './sim/ap2/metrics';
import { playMarket } from './sim/marketBot';

const REPORT = process.env.AP2_SIM;
/** `AP2_SIM_LOG=<file>`: calibration output is also appended to this file. */
const log = (text: string) => {
  console.log(text);
  if (process.env.AP2_SIM_LOG) appendFileSync(process.env.AP2_SIM_LOG, `${text}\n`);
};
/** Goal calibration: '1' runs without department rewards, 'claimed' with them. */
const CALIBRATE = process.env.AP2_SIM_CALIBRATE;
/** Calibration experiments only: scales every AP2 goal reward in this process. */
const REWARD_SCALE = Number(process.env.AP2_SIM_REWARD_SCALE ?? '1');

const newMarket = () => new GameEngine(createInitialState('ap2'), { economy: 'ap2' });

describe('AP2 economy on the production engine (layout 7)', () => {
  it('plays a new market with staffed stands and quality prices, without Premium brand', () => {
    const engine = newMarket();
    const { state } = engine;
    const report = playAp2Market({ engine, durationMs: 8 * 60_000 });
    const ap2 = state.ap2!;
    expect(state.layoutVersion).toBe(7);
    expect(state.totalServed).toBeGreaterThan(60);
    expect(state.totalWalkouts).toBe(0);
    expect(state.upgrades.brand).toBe(0);
    // The egg department opened with its seller and sold through service, not self-service.
    expect(state.unlockedProducts).toContain('egg');
    expect(ap2.departments.egg.staff).toBeGreaterThanOrEqual(1);
    expect(state.career.sold.egg).toBeGreaterThan(0);
    expect(report.purchases.some((purchase) => purchase.id === 'tomato:quality')).toBe(true);
    // One price path: checkout, drive-through and contracts read the department's quality.
    for (const definition of DEPARTMENTS)
      for (const product of definition.products)
        expect(salePrice(state, productById(product)!)).toBe(
          ap2Price(product, ap2.departments[definition.id].quality),
        );
    expect(Number.isSafeInteger(state.money)).toBe(true);
    expect(Number.isSafeInteger(state.totalEarned)).toBe(true);
  });

  it.runIf(Boolean(REPORT) || CALIBRATE)(
    'writes the AP2 simulation report',
    () => writeReport(),
    7_200_000,
  );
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
const signedClock = (ms: number) => (ms < 0 ? `−${clock(-ms)}` : clock(ms));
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
  /** Booked sales only (`Ap2State.bookedSales`). */
  sales: number;
  /** Everything else earned: goal and contract rewards. */
  rewards: number;
  served: number;
  money: number;
  /** Cash the accountant has carried to the office and the player has not collected yet. */
  vault: number;
  level: number;
  departments: Array<{ id: DepartmentId; quality: number; staff: number; speed: number }>;
  store: string;
  purchases: number;
  levels: number;
  maxPrice: number;
  maxNextCost: number;
  /** Seconds between consecutive purchases in the window: median and longest. */
  gap: { median: number; longest: number };
}

/** AP3C columns of a checkpoint: throughput, demand, lanes and the limiting stage. */
const LIMIT_NAMES = ['demand', 'parking', 'supply', 'stands', 'checkout', 'none'] as const;
const limitCell = (window: WindowSummary) =>
  LIMIT_NAMES.filter((stage) => (window.limits[stage] ?? 0) >= 0.05)
    .sort((a, b) => (window.limits[b] ?? 0) - (window.limits[a] ?? 0))
    .map((stage) => `${stage} ${pct(window.limits[stage] ?? 0)}`)
    .join(', ');
const capacityCells = (c: Checkpoint) => [
  `${c.window.ordersPerMin.toFixed(1)} orders/min`,
  `${c.window.itemsPerMin.toFixed(0)} items/min (${c.window.itemsPerOrder.toFixed(1)}/order)`,
  `D ${c.window.demandPerMin.toFixed(0)}, cars ${c.window.carsPerMin.toFixed(0)}, missed ${pct(c.window.missedShare)}, free bays ${pct(c.window.freeBays)}`,
  `lanes ${c.window.lanes.toFixed(1)} busy ${pct(c.window.lanesBusy)} idle/queue ${pct(c.window.lanesIdleWithQueue)}`,
  `sellers busy ${pct(c.window.sellerBusy)}`,
  `limit: ${limitCell(c.window)}`,
  `walkouts ${c.window.walkouts}`,
];

interface GoalReach {
  at: number;
  /** Booked revenue in the 60 s before (income meter). */
  incomePerMin: number;
}

interface Run {
  name: string;
  checkpoints: Checkpoint[];
  purchases: Ap2Purchase[];
  stages: Partial<Record<DepartmentId, Record<number, number>>>;
  snapshots: Record<number, GameState>;
  peakMoney: number;
  /** First time each goal's progress reached 1, with the income then. */
  goals: Record<string, GoalReach>;
  /** Sales thresholds: first time booked sales reached them. */
  salesAt: Record<number, number>;
  /** Income per minute (income meter) every ten seconds, for capacity prices (A12). */
  income: Array<{ at: number; perMinute: number }>;
}

const SALES_THRESHOLDS = [1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10] as const;
/** `AP2_SIM_QUICK=1`: a ten-minute dry run of the whole report, to check its code paths. */
const QUICK = process.env.AP2_SIM_QUICK === '1';
/** `AP2_SIM_UNTIL=<minutes>`: calibration runs stop at this checkpoint (short comparisons). */
const UNTIL = Number(process.env.AP2_SIM_UNTIL ?? Infinity);
const CHECKPOINTS: readonly number[] = (
  QUICK ? [5, 10] : [5, 10, 20, 30, 60, 120, 240, 480]
).filter((minute) => minute <= UNTIL);
const SNAPSHOTS: readonly number[] = QUICK ? [10] : [20, 60, 240, 480];
const BASELINE: readonly number[] = QUICK ? [5, 10] : [5, 10, 20, 30, 60];

function runScenario(
  name: string,
  options: { mode: 'active' | 'automation'; claimGoals: boolean },
  minutes: readonly number[],
  snapshotAt: readonly number[] = [],
): Run {
  const engine = newMarket();
  const { state } = engine;
  const collector = new Ap2Collector(engine);
  let peakMoney = 0;
  const run: Run = {
    name,
    checkpoints: [],
    purchases: [],
    stages: {},
    snapshots: {},
    peakMoney: 0,
    goals: {},
    salesAt: {},
    income: [],
  };
  let nextProbe = 0;
  const onStep = () => {
    collector.onStep();
    peakMoney = Math.max(peakMoney, state.money, state.office.vault);
    if (state.elapsed < nextProbe) return;
    nextProbe = state.elapsed + 1000;
    if (state.elapsed % 10_000 < 1000)
      run.income.push({ at: state.elapsed, perMinute: engine.getIncomeRate().perMinute });
    const sales = ap2BookedSales(state);
    for (const threshold of SALES_THRESHOLDS)
      if (sales >= threshold) run.salesAt[threshold] ??= state.elapsed;
    for (const goal of AP2_BUSINESS_MILESTONES)
      if (!run.goals[goal.id] && goal.progress(state) >= 1)
        run.goals[goal.id] = {
          at: state.elapsed,
          incomePerMin: engine.getIncomeRate().perMinute,
        };
  };
  let previous = 0;
  for (const minute of minutes) {
    const report = playAp2Market({
      engine,
      durationMs: (minute - previous) * 60_000,
      mode: options.mode,
      claimGoals: options.claimGoals,
      onStep: () => {
        onStep();
      },
    });
    run.purchases.push(...report.purchases);
    for (const purchase of report.purchases)
      if (purchase.stage) {
        const id = purchase.id.split(':')[0] as DepartmentId;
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
    const views = engine.getDepartmentViews();
    run.checkpoints.push({
      minute,
      window: collector.window(from, minute),
      earned: state.totalEarned,
      sales: ap2BookedSales(state),
      rewards: state.totalEarned - ap2BookedSales(state),
      served: state.totalServed,
      money: state.money,
      vault: state.office.vault,
      level: playerLevel(state.xp),
      departments: views.map((view) => ({
        id: view.id,
        quality: view.qualityLevel,
        staff: view.staffCount,
        speed: view.speedLevel,
      })),
      store: `checkout ${state.upgrades.cashier}${state.upgrades.secondCashier ? ' + 2nd' : ''}, helpers ${state.upgrades.helpers}, carts ${state.upgrades.carts}, marketing ${state.upgrades.customers}, expansion ${state.upgrades.expansion}, extra lanes ${state.ap2?.checkoutLanes ?? 0}`,
      purchases: inWindow.length,
      levels: inWindow.reduce((sum, purchase) => sum + purchase.levels, 0),
      maxPrice: Math.max(...PRODUCTS.map((product) => salePrice(state, product))),
      maxNextCost: Math.max(
        0,
        ...views.flatMap((view) => view.upgrades.map((upgrade) => upgrade.cost ?? 0)),
      ),
      gap: { median: gaps[Math.floor(gaps.length / 2)] ?? 0, longest: gaps[gaps.length - 1] ?? 0 },
    });
    if (snapshotAt.includes(minute)) run.snapshots[minute] = structuredClone(engine.state);
    previous = minute;
  }
  run.peakMoney = peakMoney;
  return run;
}

/**
 * Continue a frozen market for five minutes without purchases or cash pickups: staff only, the
 * player helping at the till or the busiest stand, the player staying at checkout 1, or the
 * full active player (supply and help). Revenue is split into basket value and tips with the
 * income meter, read at every full minute.
 */
function branch(frozen: GameState, mode: 'active' | 'automation' | 'help' | 'till') {
  const engine = new GameEngine(structuredClone(frozen), { economy: 'ap2' });
  const { state } = engine;
  const start = { earned: state.totalEarned, served: state.totalServed };
  let tips = 0;
  let next = state.elapsed + 60_000;
  playAp2Market({
    engine,
    durationMs: 5 * 60_000,
    mode,
    invest: false,
    onStep: () => {
      if (state.elapsed < next) return;
      next += 60_000;
      tips += engine.getIncomeRate().tipsPerMinute;
    },
  });
  const income = state.totalEarned - start.earned;
  return {
    income,
    tips,
    basket: income - tips,
    orders: state.totalServed - start.served,
    walkouts: state.totalWalkouts - frozen.totalWalkouts,
  };
}

/** AP3C store capacity (§5): every level bought, its price and the income when bought. */
const CAPACITY: ReadonlySet<string> = new Set([
  'carts',
  'customers',
  'cashier',
  'secondCashier',
  'checkoutLane',
]);
function capacityTable(run: Run): string {
  const incomeAt = (at: number) =>
    [...run.income].reverse().find((entry) => entry.at <= at)?.perMinute ?? 0;
  return table(
    ['Purchase', 'Level', 'Bought', 'Price', 'Income/min then', 'Price ÷ income/min'],
    run.purchases
      .filter((purchase) => CAPACITY.has(purchase.id))
      .map((purchase) => {
        const income = incomeAt(purchase.at);
        return [
          purchase.id,
          String(purchase.level),
          clock(purchase.at),
          money(purchase.cost),
          money(income),
          income ? `${(purchase.cost / income).toFixed(2)} min` : '–',
        ];
      }),
  );
}

function goalTable(run: Run, claimed?: Run): string {
  return table(
    [
      'Goal',
      'Reached (no department rewards)',
      'Income/min then',
      'Reward',
      'Reward ÷ income/min',
      ...(claimed
        ? ['Reached (rewards claimed)', 'Earlier by', 'Reward ÷ income/min when claimed']
        : []),
    ],
    AP2_MILESTONES.map((goal) => {
      const reach = run.goals[goal.id];
      const early = claimed?.goals[goal.id];
      return [
        goal.id,
        clock(reach?.at),
        reach ? money(reach.incomePerMin) : '–',
        money(goal.rewardMoney),
        reach && reach.incomePerMin
          ? `${(goal.rewardMoney / reach.incomePerMin).toFixed(1)} min`
          : '–',
        ...(claimed
          ? [
              clock(early?.at),
              reach && early
                ? `${pct(1 - early.at / reach.at)} (${signedClock(reach.at - early.at)})`
                : '–',
              early && early.incomePerMin
                ? `${(goal.rewardMoney / early.incomePerMin).toFixed(1)} min`
                : '–',
            ]
          : []),
      ];
    }),
  );
}

function writeReport(): void {
  if (CALIBRATE) {
    const claimGoals = CALIBRATE === 'claimed';
    if (claimGoals && REWARD_SCALE !== 1)
      for (const goal of AP2_MILESTONES)
        goal.rewardMoney = Math.round(goal.rewardMoney * REWARD_SCALE);
    const plain = runScenario(
      claimGoals ? 'Active, goal rewards claimed' : 'Active, no department goal rewards',
      { mode: 'active', claimGoals },
      CHECKPOINTS,
    );
    log(goalTable(plain));
    log(capacityTable(plain));
    // Pacing corridor (§8): first department at q100 (stage 6) and q300 (stage 10).
    const first = (stage: number) =>
      Math.min(...Object.values(plain.stages).map((stages) => stages?.[stage] ?? Infinity));
    log(`q100 first at ${clock(first(6))}, q300 first at ${clock(first(10))}`);
    log(
      SALES_THRESHOLDS.map(
        (threshold) => `sales ${money(threshold)} at ${clock(plain.salesAt[threshold])}`,
      ).join('\n'),
    );
    log(
      plain.checkpoints
        .map(
          (c) =>
            `${c.minute} min: sales ${money(c.sales)}, rewards ${money(c.rewards)}, ${money(c.window.incomePerMin)}/min, ${capacityCells(c).join(' · ')}, ${c.store}, level ${c.level}, ${c.departments
              .map((d) => `${d.id} ${d.quality}/${d.staff}/${d.speed}`)
              .join(' ')}`,
        )
        .join('\n'),
    );
    return;
  }
  const runs = {
    active: runScenario(
      'Active, goal rewards claimed',
      { mode: 'active', claimGoals: true },
      CHECKPOINTS,
    ),
    plain: runScenario(
      'Active, no department goal rewards',
      { mode: 'active', claimGoals: false },
      CHECKPOINTS,
    ),
    auto: runScenario(
      'Automation, goal rewards claimed',
      { mode: 'automation', claimGoals: true },
      CHECKPOINTS,
      SNAPSHOTS,
    ),
  };
  const lines: string[] = [
    `# AP2 simulation report (production code, economy revision ${ECONOMY_REVISION})`,
    '',
  ];
  lines.push(
    'Production engine, layout 7, `economy: "ap2"`, rollout 2 (8 departments, 15 stands), 50 ms steps.',
    'No mocks: prices, service, purchases (x1) and goal rewards are the shipped code.',
    'Windows are the last five minutes before each checkpoint (or since the previous one).',
    '',
  );

  const describeRun = (run: Run) => {
    lines.push(`## ${run.name}`, '');
    lines.push(
      table(
        [
          'Minute',
          'Sales',
          'Rewards',
          'Income/min',
          'Tip share',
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
          money(c.sales),
          money(c.rewards),
          money(c.window.incomePerMin),
          pct(c.window.tipShare),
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
          'Departments: quality (stage) / sellers per stand / speed',
          'Store',
          'Level',
          'Top price',
          'Dearest next level',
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
          `${money(c.money)} / ${money(c.vault)}`,
        ]),
      ),
      '',
    );
  };
  for (const run of Object.values(runs)) describeRun(run);

  lines.push('## AP3C demand and capacity (docs/AP3C_GROWING_DEMAND.md §9)', '');
  for (const run of Object.values(runs))
    lines.push(
      `### ${run.name}`,
      '',
      table(
        [
          'Minute',
          'Orders/min',
          'Items/min',
          'Items/order',
          'Demand D',
          'Cars/min',
          'Missed',
          'Free bays',
          'Lanes open',
          'Lanes busy',
          'Lane idle, line waiting',
          'Bays held: arriving · shopping · checkout · leaving',
          'Limiting stage (share of seconds)',
        ],
        run.checkpoints.map((c) => [
          String(c.minute),
          c.window.ordersPerMin.toFixed(1),
          c.window.itemsPerMin.toFixed(0),
          c.window.itemsPerOrder.toFixed(1),
          c.window.demandPerMin.toFixed(0),
          c.window.carsPerMin.toFixed(0),
          pct(c.window.missedShare),
          pct(c.window.freeBays),
          c.window.lanes.toFixed(1),
          pct(c.window.lanesBusy),
          pct(c.window.lanesIdleWithQueue),
          (['arriving', 'shopping', 'checkout', 'leaving'] as const)
            .map((phase) => pct(c.window.bayPhases[phase]))
            .join(' · '),
          limitCell(c.window),
        ]),
      ),
      '',
      'Sellers per department (all its stands, mean) and the share of them serving; "all" is every seller in the market.',
      '',
      table(
        ['Minute', 'All', ...DEPARTMENTS.map((definition) => definition.id)],
        run.checkpoints.map((c) => [
          String(c.minute),
          `${(c.window.sellersMean ?? 0).toFixed(0)} · ${pct(c.window.sellerBusy)}`,
          ...DEPARTMENTS.map((definition) => {
            const entry = c.window.departmentBusy[definition.id];
            return entry ? `${entry.sellers.toFixed(0)} · ${pct(entry.busy)}` : '–';
          }),
        ]),
      ),
      '',
    );
  lines.push('### Store capacity purchases (active run, rewards claimed)', '');
  lines.push(capacityTable(runs.active), '');

  lines.push('## Goal rewards (D11): with and without claiming the department goals', '');
  lines.push(goalTable(runs.plain, runs.active), '');
  lines.push(
    table(
      ['Booked sales reached', 'Rewards claimed', 'No department rewards', 'Time saved'],
      SALES_THRESHOLDS.map((threshold) => {
        const a = runs.active.salesAt[threshold];
        const b = runs.plain.salesAt[threshold];
        return [
          money(threshold),
          clock(a),
          clock(b),
          a !== undefined && b !== undefined ? pct(1 - a / b) : '–',
        ];
      }),
    ),
    '',
  );
  lines.push(
    table(
      [
        'Minute',
        'Sales, rewards claimed',
        'Sales, no department rewards',
        'Ratio',
        'Rewards ÷ sales',
      ],
      runs.active.checkpoints.map((c, i) => {
        const p = runs.plain.checkpoints[i];
        return [
          String(c.minute),
          money(c.sales),
          money(p.sales),
          (c.sales / Math.max(1, p.sales)).toFixed(2),
          pct(c.rewards / Math.max(1, c.sales)),
        ];
      }),
    ),
    '',
  );

  lines.push('## Stage reached (first time)', '');
  const stageRows: string[][] = [];
  for (const run of Object.values(runs))
    for (const definition of DEPARTMENTS) {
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

  lines.push('## Active work: one frozen market, next five minutes, no purchases', '');
  const branchRows: string[][] = [];
  const gain = (value: number, base: number) =>
    `${Math.round((value / Math.max(1, base) - 1) * 100)} %`;
  for (const [minute, frozen] of Object.entries(runs.auto.snapshots)) {
    const idle = branch(frozen, 'automation');
    const cells = (result: ReturnType<typeof branch>) => [
      `${result.orders} · ${money(result.basket)} + ${money(result.tips)} · ${result.walkouts}`,
      gain(result.basket, idle.basket),
      gain(result.income, idle.income),
    ];
    branchRows.push([
      `minute ${minute}`,
      `${idle.orders} · ${money(idle.basket)} + ${money(idle.tips)} · ${idle.walkouts}`,
      ...cells(branch(frozen, 'help')),
      ...cells(branch(frozen, 'till')),
      ...cells(branch(frozen, 'active')),
    ]);
  }
  lines.push(
    table(
      [
        'Frozen market (automation run)',
        'Staff only: orders · basket + tips · walkouts',
        'Player helps at till or stand',
        'Throughput gain',
        'Revenue gain',
        'Player stays at checkout 1',
        'Throughput gain',
        'Revenue gain',
        'Active player (supply and help)',
        'Throughput gain',
        'Revenue gain',
      ],
      branchRows,
    ),
    '',
  );
  lines.push(
    'Throughput gain compares basket value (orders × prices, no tips); revenue gain adds the personal-service tip.',
    '',
  );

  lines.push('## AP1 baseline (Premium brand, same layout, tests/sim/marketBot.ts)', '');
  const baseline = new GameEngine(createInitialState(), { ap1: true, layout: 7 });
  const baseRows: string[][] = [];
  let before = 0;
  let lastEarned = 0;
  for (const minute of BASELINE) {
    // playMarket runs until this game time (an end time, not a duration).
    const report = playMarket({ durationMs: minute * 60_000, engine: baseline, bottlenecks: true });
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
  lines.push(
    table(
      ['Run', 'At', 'Earned', 'Peak cash or vault', 'Top item price', 'Dearest next level'],
      Object.values(runs).map((run) => {
        const last = run.checkpoints[run.checkpoints.length - 1];
        return [
          run.name,
          `${last.minute} min`,
          money(last.earned),
          money(run.peakMoney),
          money(last.maxPrice),
          money(last.maxNextCost),
        ];
      }),
    ),
    '',
  );
  const capBasket = Math.max(...PRODUCTS.map((p) => ap2Price(p.id, AP2_CURVES.maxQuality))) * 6;
  const capLevel = Math.max(
    ...DEPARTMENTS.map((definition) => levelCost(definition, 'quality', AP2_CURVES.maxQuality - 1)),
  );
  lines.push(
    `At the quality cap (${AP2_CURVES.maxQuality}) the dearest item is ${money(capBasket / 6)}, a full six-item basket ${money(capBasket)} (with tip ${money(capBasket * 1.5)}), and the last quality level ${money(capLevel)}. The ledger limit is ${money(Number.MAX_SAFE_INTEGER)}.`,
    '',
  );
  writeFileSync(REPORT!, lines.join('\n'));
  expect(lines.length).toBeGreaterThan(20);
}
