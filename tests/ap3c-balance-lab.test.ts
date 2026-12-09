/**
 * AP3C balancing lab (docs/AP3C_GROWING_DEMAND.md §14): frozen markets from an early, a middle
 * and a late phase of the AP2 bot run, continued for a few minutes without purchases while one
 * factor changes at a time (lanes, sellers per stand, speed, the player's help). Opt-in:
 *
 *   AP3C_LAB=<report.md> [AP3C_LAB_CACHE=<dir>] npx vitest run tests/ap3c-balance-lab.test.ts
 *
 * `AP3C_LAB_CACHE` keeps the frozen markets as save files, so later lab runs skip the bot run
 * (delete them after a curve change). Every market is loaded through `validateSave`, as a
 * player's save would be.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AP2_CURVES,
  DEPARTMENTS,
  ap2BookedSales,
  ap2Price,
  departmentItemMs,
  levelCost,
  maxSpeed,
  maxStaff,
  stageOf,
} from '../src/game/data/departmentEconomy';
import { AP3C_CURVES, extraLaneCost, type DemandStage } from '../src/game/data/demandEconomy';
import type { DepartmentId } from '../src/game/data/departments';
import { cartCapacity, upgradeCost } from '../src/game/data/upgrades';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import type { CustomerState, GameState } from '../src/game/types';
import { playAp2Market } from './sim/ap2/ap2Bot';

const OUT = process.env.AP3C_LAB;
/** `AP3C_LAB_EARLY=<file>`: active and automation markets side by side up to one hour (A11). */
const EARLY = process.env.AP3C_LAB_EARLY;
/**
 * `AP3C_LAB_SET='{"basket.firstStandBase":1}'`: curve values changed in this process only, to
 * compare candidates before one is written into the curves.
 */
const SET = JSON.parse(process.env.AP3C_LAB_SET ?? '{}') as Record<string, number>;
for (const [path, value] of Object.entries(SET)) {
  const keys = path.split('.');
  const root = keys[0] === 'service' || keys[0] === 'hireCost' ? AP2_CURVES : AP3C_CURVES;
  let target = root as unknown as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) target = target[key] as Record<string, unknown>;
  if (!(keys[keys.length - 1] in target)) throw new Error(`unknown curve value ${path}`);
  target[keys[keys.length - 1]] = value;
}
const CACHE = process.env.AP3C_LAB_CACHE;
const PHASES = (process.env.AP3C_LAB_PHASES ?? '20,60,240')
  .split(',')
  .map((value) => Number(value));
const WARM_MS = 60_000;
const MEASURE_MS = Number(process.env.AP3C_LAB_MINUTES ?? '4') * 60_000;
const MINUTE = 60_000;

type Mode = 'automation' | 'help' | 'active';

/** One change to a frozen market. Mutates the raw save before it is loaded. */
interface Variant {
  label: string;
  mode: Mode;
  setup?: (raw: GameState) => void;
  /** Price of the change bought from the frozen market; undefined for no purchase. */
  cost?: (raw: GameState) => number;
}

interface Result {
  label: string;
  mode: Mode;
  orders: number;
  items: number;
  basket: number;
  tips: number;
  walkouts: number;
  /** Seconds per finished visit. */
  visit: Record<'walk' | 'standWait' | 'standService' | 'queue' | 'pay' | 'total', number>;
  /** Bays in use, by phase, share of the bays bought. */
  bays: Record<'arriving' | 'shopping' | 'checkout' | 'leaving' | 'total', number>;
  missed: number;
  lanes: { open: number; busy: number; idleWithLine: number; inLine: number };
  sellers: { total: number; busy: number };
  departments: Array<{
    id: DepartmentId;
    sellers: number;
    busy: number;
    waiting: number;
    items: number;
    revenue: number;
  }>;
  limits: Partial<Record<DemandStage | 'none', number>>;
}

const WALK: ReadonlySet<CustomerState> = new Set([
  'ENTERING',
  'MOVING_TO_SHELF',
  'MOVING_TO_CHECKOUT',
  'MOVING_TO_SECOND_CHECKOUT',
  'LEAVING',
]);

function load(raw: GameState, variant: Variant): GameEngine {
  const save = JSON.parse(JSON.stringify(raw)) as GameState;
  variant.setup?.(save);
  const state = validateSave(save, 'ap2');
  if (!state) throw new Error(`save rejected: ${variant.label}`);
  return new GameEngine(state, { economy: 'ap2' });
}

function measure(raw: GameState, variant: Variant): Result {
  const engine = load(raw, variant);
  const { state } = engine;
  // Warm up: the changed market settles (lines move, sellers pick up shoppers).
  playAp2Market({ engine, durationMs: WARM_MS, mode: variant.mode, invest: false });
  const start = {
    served: state.totalServed,
    earned: state.totalEarned,
    walkouts: state.totalWalkouts,
    sold: { ...state.career.sold },
    missed: state.ap2!.demand.missed,
    arrived: state.ap2!.demand.arrived,
    elapsed: state.elapsed,
  };
  const visits = new Map<number, Result['visit']>();
  const done: Array<Result['visit']> = [];
  const bays = { arriving: 0, shopping: 0, checkout: 0, leaving: 0, total: 0 };
  const lanes = { open: 0, busy: 0, idleWithLine: 0, inLine: 0 };
  const departments = new Map<DepartmentId, { sellers: number; busy: number; waiting: number }>();
  const limits: Result['limits'] = {};
  let samples = 0;
  let tips = 0;
  let nextMinute = state.elapsed + MINUTE;
  let nextSample = state.elapsed;
  playAp2Market({
    engine,
    durationMs: MEASURE_MS,
    mode: variant.mode,
    invest: false,
    onStep: () => {
      const served = engine.departments.servedShoppers();
      const line = engine.checkout.shoppersInLine();
      const present = new Set<number>();
      for (const customer of state.customers) {
        present.add(customer.id);
        const visit = visits.get(customer.id) ?? {
          walk: 0,
          standWait: 0,
          standService: 0,
          queue: 0,
          pay: 0,
          total: 0,
        };
        const s = customer.state;
        // Walking in a line that moves on counts as line time, not as walking.
        const stepping =
          (s === 'MOVING_TO_CHECKOUT' || s === 'MOVING_TO_SECOND_CHECKOUT') &&
          line.has(customer.id);
        const key: keyof Result['visit'] = stepping
          ? 'queue'
          : WALK.has(s)
            ? 'walk'
            : s === 'WAITING_FOR_PRODUCT'
              ? served.has(customer.id)
                ? 'standService'
                : 'standWait'
              : s === 'QUEUEING' || s === 'SECOND_QUEUEING'
                ? 'queue'
                : 'pay';
        visit[key] += 0.05;
        visit.total += 0.05;
        visits.set(customer.id, visit);
      }
      for (const [id, visit] of visits)
        if (!present.has(id)) {
          if (visit.pay > 0) done.push(visit);
          visits.delete(id);
        }
      if (state.elapsed >= nextMinute) {
        nextMinute += MINUTE;
        tips += engine.getIncomeRate().tipsPerMinute;
      }
      if (state.elapsed < nextSample) return;
      nextSample += 250;
      samples += 1;
      const capacity = Math.max(1, cartCapacity(state));
      for (const customer of state.customers) {
        const s = customer.state;
        const phase =
          s === 'ENTERING'
            ? 'arriving'
            : s === 'LEAVING'
              ? 'leaving'
              : s === 'MOVING_TO_SHELF' || s === 'WAITING_FOR_PRODUCT'
                ? 'shopping'
                : 'checkout';
        bays[phase] += 1 / capacity;
      }
      bays.total += state.customers.length / capacity;
      const laneViews = engine.getCheckoutLaneViews();
      lanes.open += laneViews.length;
      lanes.busy += laneViews.filter((lane) => lane.servingCustomerId !== null).length;
      // Idle while shoppers of the market are in a line: a lane between orders or waiting for
      // its next shopper to step up.
      const anyLine = laneViews.some((lane) => lane.inLine > 0);
      lanes.idleWithLine += anyLine
        ? laneViews.filter((lane) => lane.servingCustomerId === null).length
        : 0;
      lanes.inLine += laneViews.reduce((sum, lane) => sum + lane.inLine, 0);
      for (const view of engine.getDepartmentViews()) {
        const entry = departments.get(view.id) ?? { sellers: 0, busy: 0, waiting: 0 };
        for (const stand of view.stands) {
          entry.sellers += stand.sellers;
          entry.busy += stand.activeSellers;
          entry.waiting += stand.waitingCustomers;
        }
        departments.set(view.id, entry);
      }
      const limit = engine.getDemandView()?.limitingStage ?? 'none';
      limits[limit] = (limits[limit] ?? 0) + 1;
    },
  });
  const minutes = (state.elapsed - start.elapsed) / MINUTE;
  const sold = (id: string) =>
    state.career.sold[id as keyof typeof state.career.sold] -
    start.sold[id as keyof typeof start.sold];
  const visitMean = (key: keyof Result['visit']) =>
    done.reduce((sum, visit) => sum + visit[key], 0) / Math.max(1, done.length);
  const departmentRows = DEPARTMENTS.filter((definition) => departments.has(definition.id)).map(
    (definition) => {
      const entry = departments.get(definition.id)!;
      const quality = state.ap2!.departments[definition.id].quality;
      const items = definition.products.reduce((sum, product) => sum + sold(product), 0);
      const revenue = definition.products.reduce(
        (sum, product) => sum + sold(product) * ap2Price(product, quality),
        0,
      );
      return {
        id: definition.id,
        sellers: entry.sellers / samples,
        busy: entry.busy / Math.max(1e-9, entry.sellers),
        waiting: entry.waiting / samples,
        items: items / minutes,
        revenue: revenue / minutes,
      };
    },
  );
  const allSellers = [...departments.values()].reduce((sum, entry) => sum + entry.sellers, 0);
  const allBusy = [...departments.values()].reduce((sum, entry) => sum + entry.busy, 0);
  const arrived = state.ap2!.demand.arrived - start.arrived;
  const missed = state.ap2!.demand.missed - start.missed;
  const income = state.totalEarned - start.earned;
  return {
    label: variant.label,
    mode: variant.mode,
    orders: (state.totalServed - start.served) / minutes,
    items: departmentRows.reduce((sum, row) => sum + row.items, 0),
    basket: (income - tips) / minutes,
    tips: tips / minutes,
    walkouts: state.totalWalkouts - start.walkouts,
    visit: {
      walk: visitMean('walk'),
      standWait: visitMean('standWait'),
      standService: visitMean('standService'),
      queue: visitMean('queue'),
      pay: visitMean('pay'),
      total: visitMean('total'),
    },
    bays: {
      arriving: bays.arriving / samples,
      shopping: bays.shopping / samples,
      checkout: bays.checkout / samples,
      leaving: bays.leaving / samples,
      total: bays.total / samples,
    },
    missed: missed / Math.max(1, arrived + missed),
    lanes: {
      open: lanes.open / samples,
      busy: lanes.busy / Math.max(1, lanes.open),
      idleWithLine: lanes.idleWithLine / Math.max(1, lanes.open),
      inLine: lanes.inLine / samples,
    },
    sellers: { total: allSellers / samples, busy: allBusy / Math.max(1e-9, allSellers) },
    departments: departmentRows,
    limits: Object.fromEntries(
      Object.entries(limits).map(([key, count]) => [key, count / samples]),
    ),
  };
}

/** The frozen markets: one AP2 bot run (active, goal rewards claimed), saved at each phase. */
function frozenMarkets(): Record<number, GameState> {
  const cached: Record<number, GameState> = {};
  if (CACHE)
    for (const minute of PHASES) {
      const file = join(CACHE, `ap2-${minute}.json`);
      if (existsSync(file)) cached[minute] = JSON.parse(readFileSync(file, 'utf8')) as GameState;
    }
  if (PHASES.every((minute) => cached[minute])) return cached;
  const engine = new GameEngine(createInitialState('ap2'), { economy: 'ap2' });
  let previous = 0;
  const markets: Record<number, GameState> = {};
  for (const minute of [...PHASES].sort((a, b) => a - b)) {
    playAp2Market({ engine, durationMs: (minute - previous) * MINUTE });
    markets[minute] = JSON.parse(JSON.stringify(engine.state)) as GameState;
    previous = minute;
    if (CACHE) {
      mkdirSync(CACHE, { recursive: true });
      writeFileSync(join(CACHE, `ap2-${minute}.json`), JSON.stringify(markets[minute]));
    }
  }
  return markets;
}

// --- Variants --------------------------------------------------------------------------------

const laneCost = (raw: GameState, count: number): number => {
  const open = (raw.upgrades.secondCashier ? 2 : 1) + raw.ap2!.checkoutLanes;
  let cost = 0;
  for (let lane = open + 1; lane <= count; lane++)
    cost += lane === 2 ? upgradeCost(raw, 'secondCashier') : extraLaneCost(lane - 3);
  return cost;
};
const sellerCost = (raw: GameState, count: number): number =>
  DEPARTMENTS.reduce((sum, definition) => {
    const department = raw.ap2!.departments[definition.id];
    if (department.staff === 0) return sum;
    let cost = 0;
    for (let level = department.staff; level < count; level++)
      cost += levelCost(definition, 'staff', level);
    return sum + cost;
  }, 0);

const lanes =
  (count: 1 | 2 | 3 | 4): Variant['setup'] =>
  (raw) => {
    raw.upgrades.secondCashier = count >= 2 ? 1 : 0;
    raw.ap2!.checkoutLanes = Math.max(0, count - 2);
  };
/** Sellers per stand in every open department (above the gate only for the lab). */
const sellers =
  (count: number): Variant['setup'] =>
  (raw) => {
    for (const definition of DEPARTMENTS) {
      const department = raw.ap2!.departments[definition.id];
      if (department.staff > 0) department.staff = count;
    }
  };

function variantsFor(raw: GameState): Variant[] {
  const extra = raw.ap2!.checkoutLanes;
  const open = (raw.upgrades.secondCashier ? 2 : 1) + extra;
  const list: Variant[] = [
    { label: 'as frozen, staff only', mode: 'automation' },
    { label: 'as frozen, player helps', mode: 'help' },
    { label: 'as frozen, active player', mode: 'active' },
  ];
  const laneCounts = raw.upgrades.expansion >= 4 ? ([2, 3, 4] as const) : ([1, 2] as const);
  for (const count of laneCounts)
    if (count !== open)
      list.push({
        label: `${count} lanes, staff only`,
        mode: 'automation',
        setup: lanes(count),
        cost: (save) => laneCost(save, count),
      });
  // The same market with slow scanning (cashier level 1): lanes become the bottleneck, and
  // only then do lanes 3 and 4 add orders.
  if (raw.upgrades.expansion >= 4)
    for (const count of [2, 3, 4] as const)
      list.push({
        label: `${count} lanes, slow scanning, staff only`,
        mode: 'automation',
        setup: (save) => {
          lanes(count)!(save);
          save.upgrades.cashier = 1;
        },
      });
  for (const count of [1, 2, 3, 4])
    list.push({
      label: `${count} sellers per stand`,
      mode: 'automation',
      setup: sellers(count),
      cost: (save) => sellerCost(save, count),
    });
  return list;
}

// --- Report -----------------------------------------------------------------------------------

const pct = (value: number) => `${Math.round(value * 100)} %`;
const num = (value: number, digits = 1) => value.toFixed(digits);
const money = (value: number) =>
  value >= 1e9
    ? `$${(value / 1e9).toFixed(2)}B`
    : value >= 1e6
      ? `$${(value / 1e6).toFixed(2)}M`
      : value >= 1e3
        ? `$${(value / 1e3).toFixed(1)}K`
        : `$${Math.round(value)}`;
const row = (cells: Array<string | number>) => `| ${cells.join(' | ')} |`;
const table = (head: string[], rows: Array<Array<string | number>>) => [
  row(head),
  row(head.map((_, i) => (i === 0 ? '---' : '---:'))),
  ...rows.map(row),
];

/** Per department at its own levels: price, seconds per item, items and revenue per seller. */
function departmentTable(raw: GameState): string[] {
  return table(
    [
      'Department',
      'Quality (stage)',
      'Sellers',
      'Speed',
      'Primary price',
      's per item',
      'Items/min per seller',
      'Revenue/min per seller',
    ],
    DEPARTMENTS.filter((definition) => raw.unlockedProducts.includes(definition.products[0])).map(
      (definition) => {
        const levels = raw.ap2!.departments[definition.id];
        const itemMs = departmentItemMs(definition.id, levels.speed);
        const price = ap2Price(definition.products[0], levels.quality);
        return [
          definition.id,
          `${levels.quality} (${stageOf(levels.quality)})`,
          `${levels.staff} / ${maxStaff(levels.quality)}`,
          levels.speed,
          money(price),
          num(itemMs / 1000, 2),
          num(60_000 / itemMs),
          money((price * 60_000) / itemMs),
        ];
      },
    ),
  );
}

/**
 * Departments side by side at equal levels: quality q with every speed level open at q
 * (`maxSpeed`), one seller. Primary product (secondary stands share the department's pace).
 */
function equalLevelsTable(): string[] {
  const levels = [1, 25, 100, 300, 500];
  return table(
    [
      'Department',
      ...levels.map((q) => `q${q}, speed ${maxSpeed(q)}: price · s/item · items/min · $/min`),
    ],
    DEPARTMENTS.map((definition) => [
      definition.id,
      ...levels.map((q) => {
        const itemMs = departmentItemMs(definition.id, maxSpeed(q));
        const price = ap2Price(definition.products[0], q);
        return `${money(price)} · ${num(itemMs / 1000, 2)} · ${num(60_000 / itemMs, 0)} · ${money((price * 60_000) / itemMs)}`;
      }),
    ]),
  );
}

function report(minute: number, raw: GameState, results: Result[], variants: Variant[]): string[] {
  const base = results[0];
  const marginal = results
    .map((result, i) => ({ result, variant: variants[i] }))
    .filter(({ variant }) => variant.cost)
    .map(({ result, variant }) => {
      const cost = variant.cost!(raw);
      const gain = result.basket - base.basket;
      return [
        result.label,
        `${result.orders - base.orders >= 0 ? '+' : ''}${num(result.orders - base.orders)}`,
        `${gain >= 0 ? '+' : '−'}${money(Math.abs(gain))}`,
        cost > 0 ? money(cost) : '–',
        cost > 0 && gain > 0 ? `${num(cost / gain)} min` : '–',
        cost > 0 ? `${num(cost / Math.max(1, base.basket), 2)} min` : '–',
      ];
    });
  const lines = [
    `## Frozen market at minute ${minute}`,
    '',
    `Store: checkout ${raw.upgrades.cashier}${raw.upgrades.secondCashier ? ' + 2nd' : ''}, extra lanes ${raw.ap2!.checkoutLanes}, carts ${raw.upgrades.carts} (bays ${cartCapacity(raw)}), marketing ${raw.upgrades.customers}, expansion ${raw.upgrades.expansion}.`,
    '',
    ...departmentTable(raw),
    '',
    ...table(
      [
        'Variant',
        'Orders/min',
        'Items/min',
        'Basket/min',
        'Tips/min',
        'Visit s (walk · stand wait · served · line · pay)',
        'Bays used (arriving · shopping · checkout · leaving)',
        'Missed',
        'Lanes open · busy · idle with line · shoppers in line',
        'Sellers · busy',
        'Limit',
        'Walkouts',
      ],
      results.map((r) => [
        r.label,
        num(r.orders),
        num(r.items, 0),
        money(r.basket),
        money(r.tips),
        `${num(r.visit.total)} (${num(r.visit.walk)} · ${num(r.visit.standWait)} · ${num(r.visit.standService)} · ${num(r.visit.queue)} · ${num(r.visit.pay)})`,
        `${pct(r.bays.total)} (${pct(r.bays.arriving)} · ${pct(r.bays.shopping)} · ${pct(r.bays.checkout)} · ${pct(r.bays.leaving)})`,
        pct(r.missed),
        `${num(r.lanes.open)} · ${pct(r.lanes.busy)} · ${pct(r.lanes.idleWithLine)} · ${num(r.lanes.inLine)}`,
        `${num(r.sellers.total, 0)} · ${pct(r.sellers.busy)}`,
        Object.entries(r.limits)
          .sort((a, b) => b[1] - a[1])
          .filter(([, share]) => share >= 0.05)
          .map(([stage, share]) => `${stage} ${pct(share)}`)
          .join(', '),
        r.walkouts,
      ]),
    ),
    '',
    'Marginal value against "as frozen, staff only": orders and basket value per minute, the price of the change bought from this market, its payback and its price in minutes of the market\'s basket income.',
    '',
    ...table(
      ['Variant', 'Δ orders/min', 'Δ basket/min', 'Price', 'Payback', 'Price ÷ income/min'],
      marginal,
    ),
    '',
    'Per department (staff only, as frozen):',
    '',
    ...table(
      [
        'Department',
        'Sellers',
        'Busy',
        'Waiting',
        'Items/min',
        'Revenue/min',
        'Revenue/min per seller',
      ],
      results[0].departments.map((d) => [
        d.id,
        num(d.sellers),
        pct(d.busy),
        num(d.waiting),
        num(d.items),
        money(d.revenue),
        money(d.revenue / Math.max(1, d.sellers)),
      ]),
    ),
    '',
  ];
  return lines;
}

describe.skipIf(!OUT)('AP3C balancing lab (opt-in)', () => {
  it('measures frozen markets with one factor changed at a time', () => {
    const markets = frozenMarkets();
    const lines = [
      '# AP3C balancing lab: frozen markets',
      '',
      '## Departments at equal levels (one seller, primary product)',
      '',
      ...equalLevelsTable(),
      '',
      `Each variant: the frozen market loaded as a save, ${WARM_MS / 1000} s to settle, then ${MEASURE_MS / MINUTE} min measured without purchases. "Staff only": the player does nothing; "player helps": at the till or the longest stand line; "active player": supply and help. Max sellers per stand from curves: ${AP2_CURVES.maxStaff}.`,
      '',
    ];
    for (const minute of PHASES) {
      const raw = markets[minute];
      const variants = variantsFor(raw);
      const results = variants.map((variant) => measure(raw, variant));
      lines.push(...report(minute, raw, results, variants));
      writeFileSync(OUT!, lines.join('\n'));
    }
    expect(lines.length).toBeGreaterThan(10);
  }, 3_600_000);
});

describe.skipIf(!EARLY)('AP3C early automation (opt-in)', () => {
  it('plays an active and an automated market side by side for an hour', () => {
    const checkpoints = [5, 10, 15, 20, 30, 45, 60];
    const play = (mode: 'active' | 'automation') => {
      const engine = new GameEngine(createInitialState('ap2'), { economy: 'ap2' });
      const { state } = engine;
      const rows: Array<{
        minute: number;
        sales: number;
        orders: number;
        stands: number;
        store: string;
      }> = [];
      let previous = 0;
      let served = 0;
      const history: Array<{ at: number; sales: number }> = [];
      for (const minute of checkpoints) {
        let standLimited = 0;
        let samples = 0;
        playAp2Market({
          engine,
          durationMs: (minute - previous) * MINUTE,
          mode,
          onStep: () => {
            if (state.elapsed % 1000 !== 0) return;
            samples += 1;
            if (engine.getDemandView()?.limitingStage === 'stands') standLimited += 1;
            if (state.elapsed % 5000 === 0)
              history.push({ at: state.elapsed, sales: ap2BookedSales(state) });
          },
        });
        rows.push({
          minute,
          sales: ap2BookedSales(state),
          orders: (state.totalServed - served) / (minute - previous),
          stands: standLimited / Math.max(1, samples),
          store: DEPARTMENTS.filter((d) => state.unlockedProducts.includes(d.products[0]))
            .map((d) => {
              const levels = state.ap2!.departments[d.id];
              return `${d.id} ${levels.quality}/${levels.staff}/${levels.speed}`;
            })
            .join(', '),
        });
        served = state.totalServed;
        previous = minute;
      }
      return Object.assign(rows, { history });
    };
    const active = play('active');
    const automation = play('automation');
    // Time lag: when the active market had booked what the automated one booked by minute m.
    const lag = (minute: number) => {
      const sales = automation[checkpoints.indexOf(minute)].sales;
      const reached = active.history.find((entry) => entry.sales >= sales);
      return reached ? minute - reached.at / MINUTE : NaN;
    };
    const lines = [
      `# AP3C early automation: ${JSON.stringify(SET)}`,
      '',
      ...table(
        [
          'Minute',
          'Sales active',
          'Sales automation',
          'Ratio',
          'Orders/min active · automation',
          'Stands limit active · automation',
          'Automation behind by',
        ],
        active.map((row, i) => [
          row.minute,
          money(row.sales),
          money(automation[i].sales),
          pct(automation[i].sales / Math.max(1, row.sales)),
          `${num(row.orders)} · ${num(automation[i].orders)}`,
          `${pct(row.stands)} · ${pct(automation[i].stands)}`,
          `${num(lag(row.minute))} min`,
        ]),
      ),
      '',
      ...active.map(
        (row, i) =>
          `- ${row.minute} min, quality/sellers/speed: active ${row.store}; automation ${automation[i].store}`,
      ),
      '',
    ];
    writeFileSync(EARLY!, lines.join('\n'));
    expect(active.length).toBe(checkpoints.length);
  }, 1_800_000);
});
