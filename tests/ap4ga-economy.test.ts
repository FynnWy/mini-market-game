/**
 * AP4G-A economy measurements (docs/AP4G_PRODUCT_QUALITY.md, AP4G-A) on the production engine:
 * the AP4 baseline (new market, active and automated; prepared markets), customer-density
 * candidates and automation-progression candidates. Short, deterministic runs; no campaign.
 *
 * `AP4GA_ECONOMY=docs/ap4ga-economy.md npx vitest run tests/ap4ga-economy.test.ts` writes the
 * report; format it with Prettier afterwards. `AP4GA_ONLY=baseline|density|automation` runs one
 * part. Without AP4GA_ECONOMY every test is skipped. Variants change the exported curve objects
 * for one run and restore them (tests/ap4ga/economy.ts); nothing in src/ is changed. The bot is
 * not a human player: its timings show where an average player waits, not how the game feels.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ap4ZoneOpen } from '../src/game/data/ap4Layout';
import { playerLevel } from '../src/game/data/upgrades';
import { importAp2Market } from '../src/game/systems/Ap4Import';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';
import {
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
    engine.update = (step, input) => {
      update(step, input);
      for (const zone of ['market', 'east', 'back'] as const)
        if (zones[`zone:${zone}`] === undefined && ap4ZoneOpen(engine.state, zone))
          zones[`zone:${zone}`] = engine.state.elapsed;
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
});
