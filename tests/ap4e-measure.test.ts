/**
 * AP4E measurements (docs/AP4EF_PLAYTEST_POLISH.md BAL-03, BAL-04) on the production engine,
 * short and deterministic, no long campaign:
 *
 * - new market: the bot plays a new AP4 market for 60 minutes, active and automated, with the
 *   AP4D values (before) and the AP4E candidates (after): first sale and hires, purchases over
 *   time, the player's work and idle time, walkouts by cause, supply gaps, staff utilization,
 *   revenue and tips;
 * - patience: budget variants in a normal and a stressed prepared market;
 * - stock workers: 4 to 17 workers and their carry and speed levels in the 4-h market;
 * - late markets: the AP3C fixtures imported into AP4, frozen, before and after.
 *
 * `AP4E_MEASURE=docs/ap4e-measurements.md npx vitest run tests/ap4e-measure.test.ts` writes the
 * report (several minutes); format it with Prettier afterwards. The economy variants are set
 * on `AP4_ECONOMY` for each run and restored afterwards; nothing else is changed.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AP4_ECONOMY, type WaitCause } from '../src/game/data/ap4Economy';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { PRODUCTS } from '../src/game/data/products';
import { importAp2Market } from '../src/game/systems/Ap4Import';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';
import type { GameEvent, GameState, ProductId } from '../src/game/types';
import { playAp2Market, type Ap2BotReport } from './sim/ap2/ap2Bot';

const REPORT = process.env.AP4E_MEASURE;
const lines: string[] = [];
const out = (text = '') => {
  lines.push(text);
  if (REPORT) writeFileSync(REPORT, lines.join('\n') + '\n');
};
const fixture = (name: string) =>
  JSON.parse(readFileSync(`tests/fixtures/ap4a/${name}.json`, 'utf8')) as unknown;
const pct = (value: number) => `${(value * 100).toFixed(0)} %`;
const f1 = (value: number) => value.toFixed(1);
const mmss = (ms: number | null | undefined) => {
  if (ms === null || ms === undefined) return '—';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
const money = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;

interface Variant {
  name: string;
  hireFactor: number;
  cashierHire: number;
  worker: { first: number; growth: number; incomeMinutes: number; cap: number };
  patience: { standMs: number; checkoutMs: number };
}
const CANDIDATE: Variant = {
  name: 'AP4E candidates',
  hireFactor: AP4_ECONOMY.staff.hireFactor,
  cashierHire: AP4_ECONOMY.staff.cashierHire,
  worker: { ...AP4_ECONOMY.stockWorkers },
  patience: { standMs: AP4_ECONOMY.patience.standMs, checkoutMs: AP4_ECONOMY.patience.checkoutMs },
};
/**
 * The AP4D values of main: AP2 prices (worker prices of 0 and a cashier hire of 0 leave the AP2
 * price in place), 20 workers, 120 s patience. Main has one 120-s budget for the whole visit;
 * 120 s per phase is the closest setting of the new rule.
 */
const BEFORE: Variant = {
  name: 'AP4D (before)',
  hireFactor: 12,
  cashierHire: 0,
  worker: { first: 0, growth: 1, incomeMinutes: 0, cap: 20 },
  patience: { standMs: 120_000, checkoutMs: 120_000 },
};

function withVariant<T>(variant: Variant, body: () => T): T {
  const economy = AP4_ECONOMY as unknown as {
    staff: { hireFactor: number; cashierHire: number };
    stockWorkers: Variant['worker'];
    patience: Variant['patience'];
  };
  const apply = (value: Variant) => {
    economy.staff.hireFactor = value.hireFactor;
    economy.staff.cashierHire = value.cashierHire;
    Object.assign(economy.stockWorkers, value.worker);
    economy.patience.standMs = value.patience.standMs;
    economy.patience.checkoutMs = value.patience.checkoutMs;
  };
  apply(variant);
  try {
    return body();
  } finally {
    apply(CANDIDATE);
  }
}

const sold = (state: GameState) =>
  PRODUCTS.reduce((sum, product) => sum + state.career.sold[product.id], 0);

/** Per-step probe of one run. */
class Probe {
  readonly startedAt: number;
  readonly start: { served: number; sold: number; earned: number; walkouts: number };
  firstOrder: number | null = null;
  walkouts: Record<WaitCause, number> = { stock: 0, seller: 0, checkout: 0 };
  revenue = 0;
  tips = 0;
  /** Player time by activity, ms. */
  activity = { serve: 0, till: 0, walk: 0, idle: 0 };
  private lastPlayer: { x: number; y: number };
  samples = 0;
  sellerBusy = 0;
  sellerSamples = 0;
  laneScanning = 0;
  laneSamples = 0;
  workerBusy = 0;
  workerSamples = 0;
  waitAny = 0;
  readonly gaps = new Map<ProductId, { pallet: number; wait: number; listed: number }>();
  readonly marks = new Map<number, { money: number; earned: number; tips: number; sold: number }>();

  constructor(readonly engine: GameEngine) {
    const state = engine.state;
    this.startedAt = state.elapsed;
    this.start = {
      served: state.totalServed,
      sold: sold(state),
      earned: state.totalEarned,
      walkouts: state.totalWalkouts,
    };
    this.lastPlayer = { ...state.player };
    // Revenue and tips exactly as the ledger books them (IncomeMeter.record).
    const income = engine.economy.income;
    const record = income.record.bind(income);
    income.record = (at: number, amount: number, tip: number) => {
      this.revenue += amount - tip;
      this.tips += tip;
      record(at, amount, tip);
    };
  }

  step(events: readonly GameEvent[], stepMs: number): void {
    const { engine } = this;
    const state = engine.state;
    if (this.firstOrder === null && state.totalServed > this.start.served)
      this.firstOrder = state.elapsed - this.startedAt;
    for (const event of events) if (event.walkout) this.walkouts[event.walkout.cause]++;
    // The player's time: serving at a stand, at the till with an order scanned, walking, idle.
    const moved = state.player.x !== this.lastPlayer.x || state.player.y !== this.lastPlayer.y;
    this.lastPlayer = { ...state.player };
    const serving = engine
      .getDepartmentViews()
      .some((view) => view.stands.some((stand) => stand.slots.some((slot) => slot.player)));
    const atTill =
      Math.hypot(
        state.player.x - GAME_CONFIG.cashierSpot.x,
        state.player.y - GAME_CONFIG.cashierSpot.y,
      ) <= GAME_CONFIG.interactionRadius && state.checkoutProgress > 0;
    if (serving) this.activity.serve += stepMs;
    else if (atTill) this.activity.till += stepMs;
    else if (moved) this.activity.walk += stepMs;
    else this.activity.idle += stepMs;
    const elapsed = state.elapsed - this.startedAt;
    if (elapsed % 1000 !== 0) return;
    this.samples++;
    for (const view of engine.getDepartmentViews())
      for (const stand of view.stands) {
        this.sellerSamples += stand.sellers;
        this.sellerBusy += Math.min(stand.sellers, stand.activeSellers);
      }
    for (const lane of engine.getCheckoutLaneViews()) {
      if (!lane.staffed) continue;
      this.laneSamples++;
      if (lane.servingCustomerId !== null) this.laneScanning++;
    }
    for (const worker of state.workers) {
      this.workerSamples++;
      if (worker.task !== 'idle') this.workerBusy++;
    }
    const waiting = (id: ProductId) =>
      state.shelves[id] === 0 &&
      state.customers.some(
        (customer) => customer.state === 'WAITING_FOR_PRODUCT' && customer.targetProduct === id,
      );
    if (state.unlockedProducts.some(waiting)) this.waitAny++;
    for (const id of state.unlockedProducts) {
      const gap = this.gaps.get(id) ?? { pallet: 0, wait: 0, listed: 0 };
      gap.listed++;
      if (state.supply && state.supply.stock[id] === 0) gap.pallet++;
      if (waiting(id)) gap.wait++;
      this.gaps.set(id, gap);
    }
    if (elapsed % 300_000 === 0)
      this.marks.set(elapsed / 60_000, {
        money: state.money,
        earned: state.totalEarned - this.start.earned,
        tips: this.tips,
        sold: sold(state) - this.start.sold,
      });
  }

  summary() {
    const state = this.engine.state;
    const minutes = (state.elapsed - this.startedAt) / 60_000;
    const total = Object.values(this.activity).reduce((sum, value) => sum + value, 0) || 1;
    return {
      minutes,
      ordersPerMin: (state.totalServed - this.start.served) / minutes,
      soldPerMin: (sold(state) - this.start.sold) / minutes,
      revenuePerMin: this.revenue / minutes,
      tipsPerMin: this.tips / minutes,
      walkouts: { ...this.walkouts },
      walkoutsPerMin: (state.totalWalkouts - this.start.walkouts) / minutes,
      activity: {
        serve: this.activity.serve / total,
        till: this.activity.till / total,
        walk: this.activity.walk / total,
        idle: this.activity.idle / total,
      },
      sellerBusy: this.sellerSamples ? this.sellerBusy / this.sellerSamples : 0,
      laneScanning: this.laneSamples ? this.laneScanning / this.laneSamples : 0,
      workerBusy: this.workerSamples ? this.workerBusy / this.workerSamples : 0,
      waitShare: this.samples ? this.waitAny / this.samples : 0,
      gaps: [...this.gaps.entries()].map(([id, gap]) => ({
        id,
        pallet: gap.pallet / gap.listed,
        wait: gap.wait / gap.listed,
      })),
    };
  }
}

const gapText = (gaps: Array<{ id: ProductId; pallet: number; wait: number }>) =>
  gaps
    .filter((gap) => gap.wait >= 0.01)
    .sort((a, b) => b.wait - a.wait)
    .slice(0, 4)
    .map((gap) => `${gap.id} ${pct(gap.wait)}`)
    .join(', ') || '—';
const causes = (walkouts: Record<WaitCause, number>) =>
  `${walkouts.stock} / ${walkouts.seller} / ${walkouts.checkout}`;

function play(
  engine: GameEngine,
  durationMs: number,
  options: {
    invest?: boolean;
    mode?: 'active' | 'automation' | 'help' | 'till';
    warmupMs?: number;
  },
): { probe: Probe; report: Ap2BotReport } {
  if (options.warmupMs)
    playAp2Market({ engine, durationMs: options.warmupMs, invest: false, mode: options.mode });
  const probe = new Probe(engine);
  const report = playAp2Market({
    engine,
    durationMs,
    invest: options.invest ?? true,
    mode: options.mode ?? 'active',
    onStep: (_, events) => probe.step(events, 50),
  });
  return { probe, report };
}

/** Purchases per 5-minute window and the longest stretch without one, from the first sale. */
function purchaseRhythm(report: Ap2BotReport, from: number, until: number) {
  const times = report.purchases.map((purchase) => purchase.at).filter((at) => at >= from);
  let longest = 0;
  let previous = from;
  for (const at of [...times, until]) {
    longest = Math.max(longest, at - previous);
    previous = at;
  }
  const windows: number[] = [];
  for (let start = 0; start < until; start += 300_000)
    windows.push(
      report.purchases.filter((purchase) => purchase.at >= start && purchase.at < start + 300_000)
        .length,
    );
  return { count: report.purchases.length, longest, windows };
}

describe.skipIf(!REPORT)('AP4E measurements (opt-in)', () => {
  it('new market: active and automated, before and after, 60 minutes', () => {
    out('# AP4E measurements');
    out();
    out(
      'Generated by `tests/ap4e-measure.test.ts` on the production engine (`AP4E_MEASURE=<file> npx vitest run tests/ap4e-measure.test.ts`). All runs are deterministic. The bot (tests/sim/ap2/ap2Bot.ts) is not a human player: its timings show where an average player waits, not how the game feels.',
    );
    out();
    out('## New market, 60 minutes (BAL-04)');
    out();
    out(
      '`active`: the bot supplies, serves and helps all the time. `automation`: hands off once the cashier, a stock worker and every stand are staffed (it then only collects cash and buys). Both buy openers, goal upgrades and bottlenecks; quality levels by return per dollar.',
    );
    out();
    const rows: Array<{
      variant: Variant;
      mode: 'active' | 'automation';
      probe: Probe;
      report: Ap2BotReport;
      summary: ReturnType<Probe['summary']>;
    }> = [];
    for (const variant of [BEFORE, CANDIDATE])
      for (const mode of ['active', 'automation'] as const)
        withVariant(variant, () => {
          const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
          const { probe, report } = play(engine, 60 * 60_000, { mode });
          rows.push({ variant, mode, probe, report, summary: probe.summary() });
        });
    const label = (row: (typeof rows)[number]) => `${row.variant.name}, ${row.mode}`;
    out(`| Measure | ${rows.map(label).join(' | ')} |`);
    out(`| --- | ${rows.map(() => '---:').join(' | ')} |`);
    const line = (name: string, cell: (row: (typeof rows)[number]) => string) =>
      out(`| ${name} | ${rows.map(cell).join(' | ')} |`);
    line('First paid order (m:ss)', (row) => mmss(row.probe.firstOrder));
    line('First seller (tomato)', (row) => mmss(row.report.timeline['tomato:staff:1']));
    line('Second tomato seller', (row) => mmss(row.report.timeline['tomato:staff:2']));
    line('First cashier', (row) => mmss(row.report.timeline['cashier:1']));
    line('First stock worker', (row) => mmss(row.report.timeline['helpers:1']));
    line('Second stock worker', (row) => mmss(row.report.timeline['helpers:2']));
    line('Stock workers at 60 min', (row) => `${row.probe.engine.state.upgrades.helpers}`);
    line('Products listed at 60 min', (row) => `${row.probe.engine.state.unlockedProducts.length}`);
    line('Purchases (all)', (row) => `${row.report.purchases.length}`);
    line('Purchases per 5 min, 0–30 min', (row) =>
      purchaseRhythm(row.report, row.probe.firstOrder ?? 0, 60 * 60_000)
        .windows.slice(0, 6)
        .join(' '),
    );
    line('Purchases per 5 min, 30–60 min', (row) =>
      purchaseRhythm(row.report, row.probe.firstOrder ?? 0, 60 * 60_000)
        .windows.slice(6)
        .join(' '),
    );
    line('Longest stretch without a purchase', (row) =>
      mmss(purchaseRhythm(row.report, row.probe.firstOrder ?? 0, 60 * 60_000).longest),
    );
    for (const minute of [30, 60]) {
      line(`Revenue by ${minute} min (without tips)`, (row) => {
        const mark = row.probe.marks.get(minute)!;
        return money(mark.earned - mark.tips);
      });
      line(`Tips by ${minute} min`, (row) => money(row.probe.marks.get(minute)!.tips));
      line(`Items sold by ${minute} min`, (row) => `${row.probe.marks.get(minute)!.sold}`);
    }
    line('Paid orders per minute', (row) => f1(row.summary.ordersPerMin));
    line('Player: serving at a stand', (row) => pct(row.summary.activity.serve));
    line('Player: at the till, scanning', (row) => pct(row.summary.activity.till));
    line('Player: walking (supply, cash, routes)', (row) => pct(row.summary.activity.walk));
    line('Player: standing idle', (row) => pct(row.summary.activity.idle));
    line('Walkouts (stock / seller / checkout)', (row) => causes(row.summary.walkouts));
    line('Time a shopper waits at an empty stand', (row) => pct(row.summary.waitShare));
    line('Sellers busy', (row) => pct(row.summary.sellerBusy));
    line('Staffed lanes scanning', (row) => pct(row.summary.laneScanning));
    line('Stock workers busy', (row) => pct(row.summary.workerBusy));
    line('Stands most often empty with a shopper waiting', (row) => gapText(row.summary.gaps));
    out();
    expect(rows.every((row) => row.probe.firstOrder !== null)).toBe(true);
  }, 3_600_000);

  it('patience budgets: a normal and three stressed prepared markets', () => {
    out('## Patience budgets (BAL-01)');
    out();
    out(
      'The 1-h AP3C market imported into AP4 (6 workers, cashier level 6, two lanes), frozen (no purchases), 1 minute to settle and 5 minutes measured. Normal: the bot helps at the till and the busiest stand. Supply: 1 worker with carry level 0, the bot at the till. Checkout: one lane with cashier level 1, the bot away. Sellers: one seller per stand, the bot at the till.',
    );
    out();
    out(
      '| Budgets stand / checkout | Market | Orders/min | Walkouts/min | Walkouts (stock / seller / checkout) | Wait at empty stand |',
    );
    out('| --- | --- | ---: | ---: | --- | ---: |');
    const budgets: Array<[number, number]> = [
      [120_000, 120_000],
      [60_000, 75_000],
      [45_000, 60_000],
      [30_000, 45_000],
    ];
    const markets = ['normal', 'supply', 'checkout', 'sellers'] as const;
    for (const market of markets)
      for (const [standMs, checkoutMs] of budgets) {
        const variant = { ...CANDIDATE, patience: { standMs, checkoutMs } };
        const summary = withVariant(variant, () => {
          const state = importAp2Market(fixture('ap3c-60'))!;
          if (market === 'supply') {
            Object.assign(state.upgrades, { helpers: 1, helperCapacity: 0 });
            state.workers = state.workers.slice(0, 1);
          }
          if (market === 'checkout')
            Object.assign(state.upgrades, { cashier: 1, secondCashier: 0 });
          if (market === 'sellers')
            for (const department of Object.values(state.ap2!.departments))
              department.staff = Math.min(1, department.staff);
          const engine = new GameEngine(state, { economy: 'ap4' });
          const mode = market === 'normal' ? 'help' : market === 'checkout' ? 'automation' : 'till';
          return play(engine, 5 * 60_000, {
            invest: false,
            mode,
            warmupMs: 60_000,
          }).probe.summary();
        });
        out(
          `| ${standMs / 1000} s / ${checkoutMs / 1000} s | ${market} | ${f1(summary.ordersPerMin)} | ${f1(summary.walkoutsPerMin)} | ${causes(summary.walkouts)} | ${pct(summary.waitShare)} |`,
        );
      }
    out();
  }, 1_800_000);

  it('stock workers: count, carry and speed in the 4-h market', () => {
    out('## Stock workers (BAL-03)');
    out();
    out(
      'The 4-h AP3C market imported into AP4 (17 workers, carry 29, speed 29, delivery level 20), frozen, the bot helping at the till and the busiest stand. 1 minute to settle, 4 minutes measured. Fewer workers: the first n of the market. Carry level 4 is 6 items per trip (level 29: 31); speed level 4 is the early-market speed.',
    );
    out();
    out(
      '| Workers | Carry level | Speed level | Sold/min | Orders/min | Wait at empty stand | Workers busy | Stands most often empty |',
    );
    out('| ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
    // Full levels (the market as it is), fewer workers; then low carry and speed levels, where
    // workers limit supply; then carry and speed alone at 4 workers.
    const cases: Array<[number, number, number]> = [
      [17, 29, 29],
      [10, 29, 29],
      [8, 29, 29],
      [6, 29, 29],
      [4, 29, 29],
      [10, 4, 4],
      [8, 4, 4],
      [6, 4, 4],
      [4, 4, 4],
      [2, 4, 4],
      [4, 14, 4],
      [4, 4, 14],
      [4, 14, 14],
    ];
    for (const [count, carry, speed] of cases) {
      const state = importAp2Market(fixture('ap3c-240'))!;
      Object.assign(state.upgrades, { helpers: count, helperCapacity: carry, helperSpeed: speed });
      state.workers = state.workers.slice(0, count);
      for (const worker of state.workers) for (const { id } of PRODUCTS) worker.basket[id] = 0;
      const engine = new GameEngine(state, { economy: 'ap4' });
      const summary = play(engine, 4 * 60_000, {
        invest: false,
        mode: 'help',
        warmupMs: 60_000,
      }).probe.summary();
      out(
        `| ${count} | ${carry} | ${speed} | ${f1(summary.soldPerMin)} | ${f1(summary.ordersPerMin)} | ${pct(summary.waitShare)} | ${pct(summary.workerBusy)} | ${gapText(summary.gaps)} |`,
      );
    }
    out();
  }, 1_800_000);

  it('late markets: the AP3C fixtures in AP4, before and after', () => {
    out('## Prepared markets, before and after (BAL-04)');
    out();
    out(
      'Each AP3C fixture imported into AP4. Frozen: no purchases, the bot helps at the till and the busiest stand; Investing: the active bot buys as usual. 1 minute to settle, 5 minutes measured.',
    );
    out();
    out(
      '| Market | Values | Play | Orders/min | Revenue/min | Tips/min | Walkouts (stock / seller / checkout) | Sellers busy | Lanes scanning | Workers busy | Wait at empty stand |',
    );
    out('| --- | --- | --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |');
    for (const name of ['ap3c-20', 'ap3c-60', 'ap3c-240'])
      for (const variant of [BEFORE, CANDIDATE])
        for (const invest of [false, true]) {
          const summary = withVariant(variant, () => {
            const engine = new GameEngine(importAp2Market(fixture(name))!, { economy: 'ap4' });
            return play(engine, 5 * 60_000, {
              invest,
              mode: invest ? 'active' : 'help',
              warmupMs: 60_000,
            }).probe.summary();
          });
          out(
            `| ${name.replace('ap3c-', '')} min | ${variant.name} | ${invest ? 'investing' : 'frozen'} | ${f1(summary.ordersPerMin)} | ${money(summary.revenuePerMin)} | ${money(summary.tipsPerMin)} | ${causes(summary.walkouts)} | ${pct(summary.sellerBusy)} | ${pct(summary.laneScanning)} | ${pct(summary.workerBusy)} | ${pct(summary.waitShare)} |`,
          );
        }
    out();
  }, 1_800_000);
});
