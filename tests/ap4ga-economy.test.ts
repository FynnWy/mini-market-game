/**
 * AP4G-A economy measurements (docs/AP4G_PRODUCT_QUALITY.md, AP4G-A) on the production engine:
 * the AP4 baseline (new market, active and automated; prepared markets), customer-density
 * candidates and automation-progression candidates. Short, deterministic runs; no campaign.
 *
 * `AP4GA_ECONOMY=docs/ap4ga-economy.md npx vitest run tests/ap4ga-economy.test.ts` writes the
 * report; format it with Prettier afterwards. `AP4GA_ONLY=baseline|density|automation|staged`
 * runs one part; the AP4G-A2 part (`staged`: the D5 combination staged by expansion with the A5
 * gates, price corrections and an office price proxy) was written to a scratch file and appended
 * to the report. Without AP4GA_ECONOMY every test is skipped. Variants change the exported curve objects
 * for one run and restore them (tests/ap4ga/economy.ts); nothing in src/ is changed. The bot is
 * not a human player: its timings show where an average player waits, not how the game feels.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ap4ZoneOpen } from '../src/game/data/ap4Layout';
import { incomeScale } from '../src/game/data/demandEconomy';
import { UPGRADES, playerLevel } from '../src/game/data/upgrades';
import { importAp2Market } from '../src/game/systems/Ap4Import';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';
import {
  applyStage,
  patchPerStand,
  play,
  purchaseRhythm,
  summarize,
  withVariant,
  type DensityVariant,
  type GateVariant,
} from './ap4ga/economy';

const REPORT = process.env.AP4GA_ECONOMY;
const ONLY = process.env.AP4GA_ONLY;
const lines: string[] = [];
const out = (text = '') => {
  lines.push(text);
  if (REPORT) writeFileSync(REPORT, lines.join('\n') + '\n');
};
const fixture = (name: string) =>
  JSON.parse(readFileSync(`tests/fixtures/ap4a/${name}.json`, 'utf8')) as unknown;
const part = (name: string) => Boolean(REPORT) && (!ONLY || ONLY === name);
const f1 = (value: number) => value.toFixed(1);
const pct = (value: number) => `${Math.round(value * 100)} %`;
const usd = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;
export function mmss(ms: number | null | undefined) {
  if (ms === null || ms === undefined) return '—';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
function densityHeader(first: string) {
  out(
    `| ${first} | Shoppers in market / in hall | At stands / in lines | Bays | Arrivals/min | Drive-pasts/min (no bay / stands full) | Paid orders/min | Items per order | Revenue per order | Revenue/min | Walkouts | Snake max | Limiting stage |`,
  );
  out('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
}
function densityRow(label: string, s: ReturnType<typeof summarize>) {
  out(
    `| ${label} | ${f1(s.visitors)} / ${f1(s.inHall)} | ${f1(s.atStands)} / ${f1(s.inLines)} | ${f1(s.bays)} | ${f1(s.arrivedPerMin)} | ${f1(s.missedParkingPerMin)} / ${f1(s.missedStandsPerMin)} | ${f1(s.ordersPerMin)} | ${s.itemsPerOrder.toFixed(2)} | ${usd(s.revenuePerOrder)} | ${usd(s.revenuePerMin)} | ${s.walkouts.stock + s.walkouts.seller + s.walkouts.checkout} | ${s.snakeMax} | ${s.limiting} |`,
  );
}

/** Timeline keys of the bot report (ap2Bot `mark`). */
const MARKS: Array<[string, string]> = [
  ['First seller (tomato)', 'tomato:staff:1'],
  ['Eggs listed', 'eggPlots:1'],
  ['Corn listed', 'corn:1'],
  ['First cashier', 'cashier:1'],
  ['Expansion 1', 'expansion:1'],
  ['First stock worker', 'helpers:1'],
  ['Second stock worker', 'helpers:2'],
  ['Third stock worker', 'helpers:3'],
  ['Office (price proxy)', 'office:1'],
  ['Accountant', 'accountant:1'],
  ['Marketing director', 'customers:1'],
  ['First extra bay (cart)', 'carts:1'],
  ['Expansion 2', 'expansion:2'],
  ['Expansion 3', 'expansion:3'],
  ['Expansion 4', 'expansion:4'],
  ['Second checkout', 'secondCashier:1'],
  ['Market wing opens', 'zone:market'],
  ['East wing opens', 'zone:east'],
  ['Back hall opens', 'zone:back'],
  ['Player level 10', 'level:10'],
  ['Player level 20', 'level:20'],
];

interface Run {
  label: string;
  engine: GameEngine;
  probe: ReturnType<typeof play>['probe'];
  report: ReturnType<typeof play>['report'];
}

/** A new market played by the bot; zone openings are added to the timeline. */
function newMarket(
  label: string,
  variant: DensityVariant & GateVariant,
  mode: 'active' | 'automation',
  minutes: number,
): Run {
  return withVariant(variant, () => {
    const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
    if (variant.perStand) patchPerStand(engine, variant.perStand);
    const zones: Record<string, number> = {};
    const update = engine.update.bind(engine);
    const accountant = UPGRADES.find((entry) => entry.id === 'accountant')! as unknown as {
      playerLevels?: Record<number, number>;
    };
    const proxy = variant.officeProxy;
    if (proxy) accountant.playerLevels = { 1: 999 };
    // The bot spends at once; a player saves for the office. From the gate until the proxy
    // price is paid, the bot buys nothing else.
    const saving = () =>
      proxy !== undefined &&
      zones['office:1'] === undefined &&
      playerLevel(engine.state.xp) >= proxy.level &&
      engine.state.upgrades.expansion >= proxy.expansion;
    if (proxy) {
      const upgrade = engine.purchaseUpgrade.bind(engine);
      engine.purchaseUpgrade = (...args) => !saving() && upgrade(...args);
      const department = engine.purchaseDepartmentUpgrade.bind(engine);
      engine.purchaseDepartmentUpgrade = (...args) =>
        saving() ? ({ ok: false } as ReturnType<typeof department>) : department(...args);
      const lane = engine.purchaseCheckoutLane.bind(engine);
      engine.purchaseCheckoutLane = () =>
        saving() ? ({ ok: false } as ReturnType<typeof lane>) : lane();
    }
    let stagedAt = -1;
    engine.update = (step, input) => {
      if (engine.state.upgrades.expansion !== stagedAt) {
        stagedAt = engine.state.upgrades.expansion;
        applyStage(variant, stagedAt);
      }
      update(step, input);
      for (const zone of ['market', 'east', 'back'] as const)
        if (zones[`zone:${zone}`] === undefined && ap4ZoneOpen(engine.state, zone))
          zones[`zone:${zone}`] = engine.state.elapsed;
      const state = engine.state;
      if (saving()) {
        const price = Math.round(proxy!.minutes * incomeScale(playerLevel(state.xp)));
        if (state.money >= price) {
          state.money -= price;
          zones['office:price'] = price;
          zones['office:1'] = state.elapsed;
          accountant.playerLevels = { 1: proxy!.level };
        }
      }
    };
    const { probe, report } = play(engine, minutes * 60_000, { mode, windowMs: 5 * 60_000 });
    Object.assign(report.timeline, zones);
    return { label, engine, probe, report };
  });
}

function timelineTable(runs: Run[]) {
  out(`| Event | ${runs.map((run) => run.label).join(' | ')} |`);
  out(`| --- | ${runs.map(() => '---:').join(' | ')} |`);
  for (const [label, key] of MARKS)
    out(`| ${label} | ${runs.map((run) => mmss(run.report.timeline[key])).join(' | ')} |`);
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

function progressTable(runs: Run[], minutes: number) {
  out(`| Measure | ${runs.map((run) => run.label).join(' | ')} |`);
  out(`| --- | ${runs.map(() => '---:').join(' | ')} |`);
  const row = (name: string, cell: (run: Run) => string) =>
    out(`| ${name} | ${runs.map(cell).join(' | ')} |`);
  const s = (run: Run) => summarize(run.probe);
  const rhythm = (run: Run) => purchaseRhythm(run.report, 0, minutes * 60_000, 5 * 60_000);
  row('Revenue (without tips)', (run) => usd(run.probe.total().revenue));
  row('Tips', (run) => usd(run.probe.total().tips));
  row('Paid orders/min', (run) => f1(s(run).ordersPerMin));
  row('Revenue per order', (run) => usd(s(run).revenuePerOrder));
  row('Items per order', (run) => s(run).itemsPerOrder.toFixed(2));
  row('Shoppers in the hall (mean)', (run) => f1(s(run).inHall));
  row('Purchases (all)', (run) => `${rhythm(run).count}`);
  row('Purchases per 5 min', (run) => rhythm(run).windows.join(' '));
  row('Longest stretch without a purchase', (run) => mmss(rhythm(run).longest));
  row('Walkouts (stock / seller / checkout)', (run) => {
    const w = s(run).walkouts;
    return `${w.stock} / ${w.seller} / ${w.checkout}`;
  });
  row('Shopper waits at an empty stand', (run) => pct(s(run).waitEmpty));
  row('Staffed lanes scanning', (run) => pct(s(run).laneScanning));
  row('Sellers busy', (run) => pct(s(run).sellerBusy));
}

// ---------------------------------------------------------------------------------------------
// Candidates.

/**
 * Customer density (AP4G-A §5): more shoppers, smaller baskets. Each builds on the one before.
 * Engine values: 3 shoppers per stand, first stand 2 + expansions items at most 8, second stand
 * 2, bays 8 + 3 per expansion, 20 arrivals/min, 1.5 s per order and 0.75 s per item.
 */
export const DENSITY: Array<DensityVariant> = [
  { name: 'D0 engine values' },
  {
    name: 'D1 smaller baskets',
    basket: { firstStandBase: 1, firstStandMax: 4, secondItems: 1 },
  },
  {
    name: 'D2 = D1 + 5 shoppers per stand',
    basket: { firstStandBase: 1, firstStandMax: 4, secondItems: 1 },
    perStand: 5,
  },
  {
    name: 'D3 = D2 + bays 12, +4 per expansion',
    basket: { firstStandBase: 1, firstStandMax: 4, secondItems: 1 },
    perStand: 5,
    bays: { start: 12, perExpansion: 4 },
  },
  {
    name: 'D4 = D3 + payment 1.0 s per order',
    basket: { firstStandBase: 1, firstStandMax: 4, secondItems: 1 },
    perStand: 5,
    bays: { start: 12, perExpansion: 4 },
    checkout: { orderMs: 1000, assistOrderMs: 400 },
  },
  {
    name: 'D5 = D4 + 30 arrivals/min',
    basket: { firstStandBase: 1, firstStandMax: 4, secondItems: 1 },
    perStand: 5,
    bays: { start: 12, perExpansion: 4 },
    checkout: { orderMs: 1000, assistOrderMs: 400 },
    demandBase: 30,
  },
];

/**
 * Automation progression (AP4G-A §6): later cashier, second checkout and accountant. Engine
 * values (AP4E): cashier $350, no gate; checkout 2 at 1.5 lane minutes, player level 20;
 * accountant $200, no gate; first stock worker $450. A4 adds the density candidate D4, since a
 * later second checkout leaves lane 1 alone for longer.
 */
const LATE_CASHIER = { cashier: { requires: { expansion: 1 } } };
const LATE_CHECKOUT = {
  secondCashier: { playerLevels: { 1: 25 }, requires: { cashier: 1, expansion: 4 } },
};
const LATE_ACCOUNTANT = { accountant: { playerLevels: { 1: 15 } } };
export const AUTOMATION: Array<GateVariant & DensityVariant> = [
  { name: 'A0 engine values' },
  {
    name: 'A1 cashier after expansion 1, $800',
    upgrades: { ...LATE_CASHIER },
    staff: { cashierHire: 800 },
  },
  {
    name: 'A2 = A1 + checkout 2 after expansion 4 and level 25, 3 lane minutes',
    upgrades: { ...LATE_CASHIER, ...LATE_CHECKOUT },
    staff: { cashierHire: 800 },
    laneMinutes: 3,
  },
  {
    name: 'A3 = A2 + accountant at player level 15',
    upgrades: { ...LATE_CASHIER, ...LATE_CHECKOUT, ...LATE_ACCOUNTANT },
    staff: { cashierHire: 800 },
    laneMinutes: 3,
  },
  {
    name: 'A4 = A3 + D4',
    upgrades: { ...LATE_CASHIER, ...LATE_CHECKOUT, ...LATE_ACCOUNTANT },
    staff: { cashierHire: 800 },
    laneMinutes: 3,
    ...{
      basket: DENSITY[4]!.basket,
      perStand: DENSITY[4]!.perStand,
      bays: DENSITY[4]!.bays,
      checkout: DENSITY[4]!.checkout,
    },
  },
  {
    name: 'A5 = A4 + seller hires ×2, first stock worker $900',
    upgrades: { ...LATE_CASHIER, ...LATE_CHECKOUT, ...LATE_ACCOUNTANT },
    staff: { cashierHire: 800, hireFactor: 48 },
    stockWorkers: { first: 900 },
    laneMinutes: 3,
    ...{
      basket: DENSITY[4]!.basket,
      perStand: DENSITY[4]!.perStand,
      bays: DENSITY[4]!.bays,
      checkout: DENSITY[4]!.checkout,
    },
  },
];
/**
 * AP4G-A2: the full density combination with A5's later automation (A5 was measured with D4,
 * not D5), from the start and staged by store expansion, and with moderate price corrections.
 * D5 contains D1–D4: its effect is the combination's, not that of the arrivals alone.
 */
const A5_GATES: GateVariant & DensityVariant = {
  name: 'A5 gates',
  upgrades: { ...LATE_CASHIER, ...LATE_CHECKOUT, ...LATE_ACCOUNTANT },
  staff: { cashierHire: 800, hireFactor: 48 },
  stockWorkers: { first: 900 },
  laneMinutes: 3,
  perStand: 5,
};
const D5_VALUES = {
  basket: { firstStandBase: 1, firstStandMax: 4, secondItems: 1 },
  bays: { start: 12, perExpansion: 4 },
  checkout: { orderMs: 1000, assistOrderMs: 400 },
};
const S2: GateVariant & DensityVariant = {
  ...A5_GATES,
  name: 'S2 = A5 gates + D5 staged',
  stages: [
    { expansion: 1, ...D5_VALUES, demandBase: 25 },
    { expansion: 2, demandBase: 30 },
  ],
};
export const STAGED: Array<GateVariant & DensityVariant> = [
  { name: 'E0 = engine values (today)' },
  { ...AUTOMATION[5]!, name: 'S0 = A5 (D4 from the start)' },
  { ...A5_GATES, ...D5_VALUES, demandBase: 30, name: 'S1 = A5 gates + D5 from the start' },
  S2,
  { ...S2, name: 'S3 = S2 + prices +10 %', priceFactor: 1.1 },
  { ...S2, name: 'S4 = S2 + prices +20 %', priceFactor: 1.2 },
  {
    ...S2,
    name: 'S5 = S3 + office price proxy (2.5 income minutes, level 15, expansion 3)',
    priceFactor: 1.1,
    officeProxy: { minutes: 2.5, level: 15, expansion: 3 },
  },
  {
    ...S2,
    name: 'S6 = S3 + first stock worker at the engine price ($450)',
    priceFactor: 1.1,
    stockWorkers: {},
  },
  {
    ...S2,
    name: 'S7 = S3 without the cashier gate (cashier at $800 from the start)',
    priceFactor: 1.1,
    upgrades: { ...LATE_CHECKOUT, ...LATE_ACCOUNTANT },
  },
];

/** `AP4GA_PICK=A4,A5` runs only the candidates whose names start with these. */
const PICK = process.env.AP4GA_PICK?.split(',');
const picked = <T extends { name: string }>(list: T[]) =>
  PICK ? list.filter((entry) => PICK.some((prefix) => entry.name.startsWith(prefix))) : list;

describe.skipIf(!REPORT)('AP4G-A economy measurements (opt-in)', () => {
  it.runIf(part('baseline'))(
    'baseline: new market, active and automated, 45 minutes',
    () => {
      out('## Baseline: new market (AP4E values of main)');
      out();
      const runs = (['active', 'automation'] as const).map((mode) =>
        newMarket(mode, { name: 'engine' }, mode, 45),
      );
      out('### Timeline (m:ss)');
      out();
      timelineTable(runs);
      out();
      for (const run of runs) {
        out(`### Density by 5-minute window, ${run.label}`);
        out();
        densityHeader('Minutes');
        run.probe.windows.forEach((_, index) =>
          densityRow(`${index * 5}–${index * 5 + 5}`, summarize(run.probe, index, index + 1)),
        );
        out();
      }
      out('### Progress, 45 minutes');
      out();
      progressTable(runs, 45);
      out();
      expect(runs.every((run) => run.engine.state.totalServed > 0)).toBe(true);
    },
    1_800_000,
  );

  it.runIf(part('baseline'))(
    'baseline: prepared markets, frozen',
    () => {
      out('## Baseline: prepared markets (AP3C fixtures imported into AP4, frozen)');
      out();
      out(
        '1 minute to settle, 4 minutes measured; the bot helps at the till and the busiest stand.',
      );
      out();
      densityHeader('Market');
      for (const name of ['ap3c-20', 'ap3c-60', 'ap3c-240']) {
        const engine = new GameEngine(importAp2Market(fixture(name))!, { economy: 'ap4' });
        const { probe } = play(engine, 4 * 60_000, {
          invest: false,
          mode: 'help',
          warmupMs: 60_000,
        });
        densityRow(`${name.replace('ap3c-', '')} min`, summarize(probe));
      }
      out();
    },
    1_800_000,
  );

  it.runIf(part('density'))(
    'density candidates: prepared markets and a new market',
    () => {
      out('## Customer density candidates');
      out();
      for (const name of ['ap3c-20', 'ap3c-60']) {
        out(`### ${name.replace('ap3c-', '')}-minute market, frozen (1 + 4 minutes)`);
        out();
        densityHeader('Candidate');
        for (const variant of DENSITY) {
          const summary = withVariant(variant, () => {
            const engine = new GameEngine(importAp2Market(fixture(name))!, { economy: 'ap4' });
            if (variant.perStand) patchPerStand(engine, variant.perStand);
            return summarize(
              play(engine, 4 * 60_000, { invest: false, mode: 'help', warmupMs: 60_000 }).probe,
            );
          });
          densityRow(variant.name, summary);
        }
        out();
      }
      out('### New market, active, 30 minutes (investing)');
      out();
      const runs = DENSITY.map((variant) => newMarket(variant.name, variant, 'active', 30));
      progressTable(runs, 30);
      out();
      timelineTable(runs);
      out();
    },
    1_800_000,
  );

  it.runIf(part('automation'))(
    'automation candidates: new market, 45 minutes',
    () => {
      out('## Automation progression candidates');
      out();
      for (const mode of ['active', 'automation'] as const) {
        out(`### New market, ${mode}, 45 minutes`);
        out();
        const runs = picked(AUTOMATION).map((variant) =>
          newMarket(variant.name, variant, mode, 45),
        );
        timelineTable(runs);
        out();
        progressTable(runs, 45);
        out();
      }
    },
    1_800_000,
  );

  it.runIf(part('staged'))(
    'AP4G-A2 staged combination: new market and prepared markets',
    () => {
      out('## AP4G-A2: staged density with A5 automation');
      out();
      out(
        "S2–S7: engine values until expansion 1; from expansion 1 smaller baskets (first stand 1 + expansions, at most 4; second stand 1), bays 12 + 4 per expansion, payment 1.0 s and 25 arrivals/min; from expansion 2, 30 arrivals/min. 5 shoppers per stand and the A5 gates from the start (cashier after expansion 1 at $800, checkout 2 after expansion 4 and level 25 at 3 lane minutes, accountant at level 15, seller hires ×2, first stock worker $900). Prices: base sale prices ×1.1 or ×1.2; department upgrade costs follow base prices in the engine. Office proxy (S5): once level 15 and expansion 3 are reached, the bot saves (buys nothing else) until it can pay 2.5 income minutes at its level; only then is the accountant unlocked (no office exists in the engine). S6 and S7 test the early phase: the first stock worker at the engine price, or the cashier without its expansion gate. E0 is today's engine for reference.",
      );
      out();
      out(
        'Line wait and visit are mean seconds per paid order by Little\'s law (shoppers in lines, or in the market, divided by paid orders per second). "Seconds with a shopper at an empty stand" is the share of sampled seconds in which at least one shopper waits at a stand with no stock. Staffed lanes scanning counts lanes with a cashier; before the first cashier the player serves lane 1 in person.',
      );
      out();
      const extra = (runs: Run[]) => {
        out(
          `| Checkout line wait (s) | ${runs.map((run) => f1(summarize(run.probe).lineSeconds)).join(' | ')} |`,
        );
        out(
          `| Visit per paid order (s) | ${runs.map((run) => f1(summarize(run.probe).visitSeconds)).join(' | ')} |`,
        );
        out(
          `| Drive-pasts/min (no bay) | ${runs.map((run) => f1(summarize(run.probe).missedParkingPerMin)).join(' | ')} |`,
        );
        out(`| Snake max | ${runs.map((run) => `${summarize(run.probe).snakeMax}`).join(' | ')} |`);
      };
      for (const mode of ['active', 'automation'] as const) {
        out(`### New market, ${mode}, 45 minutes`);
        out();
        const runs = picked(STAGED).map((variant) => newMarket(variant.name, variant, mode, 45));
        timelineTable(runs);
        out(
          `| Office proxy price paid | ${runs.map((run) => (run.report.timeline['office:price'] ? usd(run.report.timeline['office:price']) : '—')).join(' | ')} |`,
        );
        out();
        progressTable(runs, 45);
        extra(runs);
        out();
        out(`### Early phase by 5-minute window, ${mode}`);
        out();
        out(
          '| Candidate | Minutes | Shoppers in hall | Arrivals/min | Drive-pasts/min (no bay) | Paid orders/min | Items per order | Revenue/min | Seconds with a shopper at an empty stand | Staffed lanes scanning | Line wait (s) | Snake max |',
        );
        out('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
        for (const run of runs)
          for (const index of [0, 1, 2]) {
            const w = summarize(run.probe, index, index + 1);
            out(
              `| ${run.label.split(' ')[0]} | ${index * 5}–${index * 5 + 5} | ${f1(w.inHall)} | ${f1(w.arrivedPerMin)} | ${f1(w.missedParkingPerMin)} | ${f1(w.ordersPerMin)} | ${w.itemsPerOrder.toFixed(2)} | ${usd(w.revenuePerMin)} | ${pct(w.windowWaitEmpty)} | ${Number.isNaN(w.windowScanning) ? '— (no cashier)' : pct(w.windowScanning)} | ${f1(w.lineSeconds)} | ${w.snakeMax} |`,
            );
          }
        out();
      }
      for (const name of ['ap3c-20', 'ap3c-60']) {
        out(`### ${name.replace('ap3c-', '')}-minute market, frozen (1 + 4 minutes)`);
        out();
        densityHeader('Candidate');
        for (const variant of picked(STAGED).filter((entry) => !entry.officeProxy)) {
          const summary = withVariant(variant, () => {
            const engine = new GameEngine(importAp2Market(fixture(name))!, { economy: 'ap4' });
            if (variant.perStand) patchPerStand(engine, variant.perStand);
            applyStage(variant, engine.state.upgrades.expansion);
            return summarize(
              play(engine, 4 * 60_000, { invest: false, mode: 'help', warmupMs: 60_000 }).probe,
            );
          });
          densityRow(variant.name, summary);
        }
        out();
      }
    },
    1_800_000,
  );
});
