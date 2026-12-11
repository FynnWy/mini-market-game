/**
 * AP4G-C2 measurement (docs/AP4G_PRODUCT_QUALITY.md §2): the real S7 economy on layout 9 with a
 * real office purchase, against today's AP4 market on layout 8. Short, deterministic bot runs:
 * a new market, active and automated, for 45 minutes, and the prepared 20- and 60-minute markets
 * frozen for 1 + 4 minutes. Both main columns are the production engine as it is (layout 8 keeps
 * the AP4E values; layout 9 carries S7).
 *
 * The first stock worker costs $450 (coordinator decision on PR #43; S7 measured $900). For
 * comparison, not implemented: the third column and the lever table patch one S7 value for the
 * run and restore it (`patched`): the first stock worker at C2's first $900, and the seller hire
 * factor at AP4E's 24.
 *
 * `AP4GC_ECONOMY=docs/ap4gc-economy.md npx vitest run tests/ap4gc-economy-report.test.ts` writes
 * the report (format it with Prettier afterwards). Without AP4GC_ECONOMY it is skipped.
 *
 * The bot (tests/sim/ap2/ap2Bot.ts) buys through the engine's purchase calls. It knows nothing
 * of the office: as in A2's office proxy (S5), from expansion 3 and level 15 it saves (buys
 * nothing else) until it can pay the annex, then buys it with `purchaseOffice` at the quoted
 * price. It then saves the same way for the first accountant, the hire the office is for, and
 * hires it at its S7 price. Further accountant levels are the bot's own choice.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AP4G_S7 } from '../src/game/data/ap4Economy';
import { S7_PRICING } from '../src/game/data/departmentEconomy';
import { playerLevel, upgradeAvailable, upgradeCost } from '../src/game/data/upgrades';
import { importAp2Market } from '../src/game/systems/Ap4Import';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';
import type { GameState } from '../src/game/types';
import { play, purchaseRhythm, summarize } from './ap4ga/economy';

const REPORT = process.env.AP4GC_ECONOMY;
const lines: string[] = [];
const out = (text = '') => {
  lines.push(text);
  if (REPORT) writeFileSync(REPORT, lines.join('\n') + '\n');
};
const fixture = (name: string) =>
  JSON.parse(readFileSync(`tests/fixtures/ap4a/${name}.json`, 'utf8')) as unknown;
const f1 = (value: number) => value.toFixed(1);
const pct = (value: number) => `${Math.round(value * 100)} %`;
const usd = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;
const mmss = (ms: number | null | undefined) => {
  if (ms === null || ms === undefined) return '—';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

type Layout = 8 | 9;
const LABEL: Record<Layout, string> = { 8: 'Layout 8, AP4E (today)', 9: 'Layout 9, S7 + office' };

/** A diagnostic S7 value for one run: set, run, restore. */
interface Lever {
  firstWorker?: number;
  hireFactor?: number;
}
function patched<T>(lever: Lever, run: () => T): T {
  const workers = AP4G_S7.stockWorkers as { first: number };
  const pricing = S7_PRICING as { hireFactor: number };
  const before = { first: workers.first, hireFactor: pricing.hireFactor };
  workers.first = lever.firstWorker ?? before.first;
  pricing.hireFactor = lever.hireFactor ?? before.hireFactor;
  try {
    return run();
  } finally {
    workers.first = before.first;
    pricing.hireFactor = before.hireFactor;
  }
}
/** The first stock worker at S7's measured $900 (C2's first version), for comparison. */
const WORKER_900: Lever = { firstWorker: 900 };
const engineFor = (state: GameState, layout: Layout) =>
  new GameEngine(state, { economy: 'ap4', ...(layout === 9 ? { layout: 9 } : {}) });

interface Run {
  label: string;
  engine: GameEngine;
  probe: ReturnType<typeof play>['probe'];
  report: ReturnType<typeof play>['report'];
  marks: Record<string, number>;
}

/**
 * A new market played by the bot for `minutes`; layout 9 saves for and buys the office, then
 * the first accountant.
 */
function newMarket(
  layout: Layout,
  mode: 'active' | 'automation',
  minutes: number,
  lever?: { label: string; values: Lever },
): Run {
  if (lever) return patched(lever.values, () => newMarketRun(layout, mode, minutes, lever.label));
  return newMarketRun(layout, mode, minutes, LABEL[layout]);
}
function newMarketRun(
  layout: Layout,
  mode: 'active' | 'automation',
  minutes: number,
  label: string,
): Run {
  const engine = engineFor(createInitialState('ap4'), layout);
  const marks: Record<string, number> = {};
  const hireAccountant = () => {
    const { state } = engine;
    return (
      state.officeAnnex !== undefined &&
      state.upgrades.accountant === 0 &&
      upgradeAvailable(state, 'accountant')
    );
  };
  const saving = () => {
    const offer = engine.getOfficeOffer();
    return Boolean(offer?.visible && offer.requirement === null) || hireAccountant();
  };
  const upgrade = engine.purchaseUpgrade.bind(engine);
  engine.purchaseUpgrade = (...args) => !saving() && upgrade(...args);
  const department = engine.purchaseDepartmentUpgrade.bind(engine);
  engine.purchaseDepartmentUpgrade = (...args) =>
    saving() ? ({ ok: false } as ReturnType<typeof department>) : department(...args);
  const lane = engine.purchaseCheckoutLane.bind(engine);
  engine.purchaseCheckoutLane = () =>
    saving() ? ({ ok: false } as ReturnType<typeof lane>) : lane();
  const update = engine.update.bind(engine);
  let accountants = 0;
  engine.update = (step, input) => {
    update(step, input);
    const { state } = engine;
    const offer = engine.getOfficeOffer();
    if (offer?.visible && offer.requirement === null && marks['office:gate'] === undefined)
      marks['office:gate'] = state.elapsed;
    if (offer?.visible && offer.requirement === null && state.money >= offer.price) {
      const result = engine.purchaseOffice(undefined, offer.price);
      if (result.ok) {
        marks['office:1'] = state.elapsed;
        marks['office:price'] = result.cost;
        marks['office:level'] = playerLevel(state.xp);
      }
    }
    if (hireAccountant() && state.money >= upgradeCost(state, 'accountant')) {
      const cost = upgradeCost(state, 'accountant');
      if (upgrade('accountant')) {
        marks['accountant:1'] = state.elapsed;
        marks['accountant:price'] = cost;
      }
    }
    if (state.upgrades.accountant > accountants) {
      accountants = state.upgrades.accountant;
      if (accountants === 1) marks['accountant:level'] = playerLevel(state.xp);
    }
  };
  const { probe, report } = play(engine, minutes * 60_000, { mode, windowMs: 5 * 60_000 });
  const accountantPrice = report.purchases.find(
    (entry) => entry.id === 'accountant' && entry.level === 1,
  )?.cost;
  if (accountantPrice !== undefined) marks['accountant:price'] ??= accountantPrice;
  return { label: `${label}, ${mode}`, engine, probe, report, marks };
}

const MARKS: Array<[string, string]> = [
  ['First seller (tomato)', 'tomato:staff:1'],
  ['Eggs listed', 'eggPlots:1'],
  ['First cashier', 'cashier:1'],
  ['Expansion 1', 'expansion:1'],
  ['First stock worker', 'helpers:1'],
  ['Expansion 2', 'expansion:2'],
  ['Expansion 3', 'expansion:3'],
  ['Office gate open (expansion 3, level 15)', 'office:gate'],
  ['Office bought', 'office:1'],
  ['Accountant', 'accountant:1'],
  ['Expansion 4', 'expansion:4'],
  ['Second checkout', 'secondCashier:1'],
  ['Player level 10', 'level:10'],
  ['Player level 15', 'level:15'],
  ['Player level 20', 'level:20'],
  ['Player level 25', 'level:25'],
];

function timeline(runs: Run[]) {
  out(`| Event | ${runs.map((run) => run.label).join(' | ')} |`);
  out(`| --- | ${runs.map(() => '---:').join(' | ')} |`);
  for (const [label, key] of MARKS)
    out(
      `| ${label} | ${runs.map((run) => mmss(run.marks[key] ?? run.report.timeline[key])).join(' | ')} |`,
    );
  const cell = (run: Run, key: string, format: (n: number) => string) =>
    run.marks[key] === undefined ? '—' : format(run.marks[key]);
  out(
    `| Office price paid (player level) | ${runs.map((run) => (run.marks['office:price'] === undefined ? '—' : `${usd(run.marks['office:price'])} (${run.marks['office:level']})`)).join(' | ')} |`,
  );
  out(
    `| First accountant price (player level) | ${runs.map((run) => (run.marks['accountant:price'] === undefined ? '—' : `${usd(run.marks['accountant:price'])} (${cell(run, 'accountant:level', String)})`)).join(' | ')} |`,
  );
  out(
    `| Accountant / marketing / cart levels at the end | ${runs.map((run) => `${run.engine.state.upgrades.accountant} / ${run.engine.state.upgrades.customers} / ${run.engine.state.upgrades.carts}`).join(' | ')} |`,
  );
  out(
    `| Stock workers / cashier level at the end | ${runs.map((run) => `${run.engine.state.upgrades.helpers} / ${run.engine.state.upgrades.cashier}`).join(' | ')} |`,
  );
  out(
    `| Player level at the end | ${runs.map((run) => `${playerLevel(run.engine.state.xp)}`).join(' | ')} |`,
  );
}

function progress(runs: Run[], minutes: number) {
  out(`| Measure | ${runs.map((run) => run.label).join(' | ')} |`);
  out(`| --- | ${runs.map(() => '---:').join(' | ')} |`);
  const row = (name: string, cell: (run: Run) => string) =>
    out(`| ${name} | ${runs.map(cell).join(' | ')} |`);
  const s = (run: Run) => summarize(run.probe);
  const rhythm = (run: Run) => purchaseRhythm(run.report, 0, minutes * 60_000, 5 * 60_000);
  row('Revenue (without tips)', (run) => usd(run.probe.total().revenue));
  row('Paid orders/min', (run) => f1(s(run).ordersPerMin));
  row('Revenue per order', (run) => usd(s(run).revenuePerOrder));
  row('Items per order', (run) => s(run).itemsPerOrder.toFixed(2));
  row('Shoppers in the hall (mean)', (run) => f1(s(run).inHall));
  row(
    'Drive-pasts/min (no bay / stands full)',
    (run) => `${f1(s(run).missedParkingPerMin)} / ${f1(s(run).missedStandsPerMin)}`,
  );
  row('Walkouts (stock / seller / checkout)', (run) => {
    const w = s(run).walkouts;
    return `${w.stock} / ${w.seller} / ${w.checkout}`;
  });
  row('Seconds with a shopper at an empty stand', (run) => pct(s(run).waitEmpty));
  row('Staffed lanes scanning', (run) => pct(s(run).laneScanning));
  row(
    'Checkout line wait (s) / snake max',
    (run) => `${f1(s(run).lineSeconds)} / ${s(run).snakeMax}`,
  );
  row(
    'Purchases (all) / longest stretch without one',
    (run) => `${rhythm(run).count} / ${mmss(rhythm(run).longest)}`,
  );
}

function early(runs: Run[]) {
  out(
    '| Run | Minutes | Shoppers in hall | Paid orders/min | Items per order | Revenue/min | Seconds with a shopper at an empty stand | Staffed lanes scanning | Drive-pasts/min (no bay) | Line wait (s) |',
  );
  out('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const run of runs)
    for (const index of [0, 1, 2]) {
      const w = summarize(run.probe, index, index + 1);
      out(
        `| ${run.label} | ${index * 5}–${index * 5 + 5} | ${f1(w.inHall)} | ${f1(w.ordersPerMin)} | ${w.itemsPerOrder.toFixed(2)} | ${usd(w.revenuePerMin)} | ${pct(w.windowWaitEmpty)} | ${Number.isNaN(w.windowScanning) ? '— (no cashier)' : pct(w.windowScanning)} | ${f1(w.missedParkingPerMin)} | ${f1(w.lineSeconds)} |`,
      );
    }
}

describe.skipIf(!REPORT)('AP4G-C2 economy measurement (opt-in)', () => {
  it('new market, active and automated, 45 minutes; prepared markets frozen', () => {
    out('# AP4G-C2 economy measurement');
    out();
    out(
      'Generated by `tests/ap4gc-economy-report.test.ts`: the production engine, layout 8 with the AP4E values (today) against layout 9 with S7 and a real office purchase. Deterministic bot runs; the bot is not a human player.',
    );
    out();
    for (const mode of ['active', 'automation'] as const) {
      const runs = [
        newMarket(8, mode, 45),
        newMarket(9, mode, 45),
        newMarket(9, mode, 45, {
          label: `${LABEL[9]}, first stock worker $900 (C2 first version)`,
          values: WORKER_900,
        }),
      ];
      out(`## New market, ${mode}, 45 minutes`);
      out();
      out('### Timeline (m:ss)');
      out();
      timeline(runs);
      out();
      out('### Progress, 45 minutes');
      out();
      progress(runs, 45);
      out();
      out('### Early phase by 5-minute window');
      out();
      early(runs);
      out();
      expect(runs.every((run) => run.engine.state.totalServed > 0)).toBe(true);
    }
    out('## Early supply on layout 9: the $450 worker against the alternatives (diagnostic)');
    out();
    out(
      'Layout 9 with S7, 20 minutes, one S7 value changed for the run. Purchase times in m:ss; the four 5-minute windows of minutes 0–20.',
    );
    out();
    out(
      '| Mode | S7 value changed | First seller | First cashier | Expansion 1 | First stock worker | Expansion 2 | Expansion 3 | Seconds with a shopper at an empty stand | Paid orders/min | Revenue/min | Earned by 20:00 |',
    );
    out('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    const levers: Array<[string, Lever]> = [
      ['none (S7 as implemented: first stock worker $450)', {}],
      ['first stock worker $900 (C2 first version)', WORKER_900],
      ['seller hire factor 24 (AP4E)', { hireFactor: 24 }],
    ];
    for (const mode of ['active', 'automation'] as const)
      for (const [name, lever] of levers) {
        const run = newMarket(9, mode, 20, { label: name, values: lever });
        const at = (key: string) => mmss(run.report.timeline[key]);
        const windows = [0, 1, 2, 3].map((index) => summarize(run.probe, index, index + 1));
        out(
          `| ${mode} | ${name} | ${at('tomato:staff:1')} | ${at('cashier:1')} | ${at('expansion:1')} | ${at('helpers:1')} | ${at('expansion:2')} | ${at('expansion:3')} | ${windows.map((w) => pct(w.windowWaitEmpty)).join(' / ')} | ${windows.map((w) => f1(w.ordersPerMin)).join(' / ')} | ${windows.map((w) => usd(w.revenuePerMin)).join(' / ')} | ${usd(run.engine.state.totalEarned)} |`,
        );
      }
    out();
    expect(AP4G_S7.stockWorkers.first).toBe(450);
    expect(S7_PRICING.hireFactor).toBe(48);
    out('## Prepared markets, frozen (1 minute to settle, 4 minutes measured)');
    out();
    out(
      'AP3C fixtures imported into AP4 (tests/fixtures/ap4a), then opened on each layout; the bot helps at the till and the busiest stand and buys nothing.',
    );
    out();
    out(
      '| Market | Layout | Shoppers in hall | Bays | Arrivals/min | Drive-pasts/min (no bay / stands full) | Paid orders/min | Items per order | Revenue per order | Revenue/min | Walkouts (stock / seller / checkout) | Seconds with a shopper at an empty stand | Snake max |',
    );
    out(
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    );
    for (const name of ['ap3c-20', 'ap3c-60'])
      for (const layout of [8, 9] as const) {
        const engine = engineFor(importAp2Market(fixture(name))!, layout);
        const s = summarize(
          play(engine, 4 * 60_000, { invest: false, mode: 'help', warmupMs: 60_000 }).probe,
        );
        out(
          `| ${name.replace('ap3c-', '')} min | ${LABEL[layout]} | ${f1(s.inHall)} | ${f1(s.bays)} | ${f1(s.arrivedPerMin)} | ${f1(s.missedParkingPerMin)} / ${f1(s.missedStandsPerMin)} | ${f1(s.ordersPerMin)} | ${s.itemsPerOrder.toFixed(2)} | ${usd(s.revenuePerOrder)} | ${usd(s.revenuePerMin)} | ${s.walkouts.stock} / ${s.walkouts.seller} / ${s.walkouts.checkout} | ${pct(s.waitEmpty)} | ${s.snakeMax} |`,
        );
      }
    out();
  }, 3_600_000);
});
