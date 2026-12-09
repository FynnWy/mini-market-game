/**
 * AP4B comparison runs on the production engine (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §9). Short
 * and deterministic, no long campaign:
 *
 * - early: a new market for 20 minutes with the active bot, AP2 (layout 7) against AP4
 *   (layout 8, central supply): first paid order, income, goods stocked and sold (criterion 3);
 * - frozen: the AP3C fixtures (20 min, 1 h, 4 h) as AP2 markets and imported into AP4, no
 *   purchases, the bot helping at the till and stands: orders, sales, walking per visit, missed
 *   cars, stand waits and supply gaps per product (criteria 1, 2, 5); the 4-h market once more
 *   without delivery-rate levels;
 * - staff: a supply-short AP4 market with 1, 2 and 4 workers (criterion 9).
 *
 * `AP4B_MEASURE=docs/ap4b-measurements.md npx vitest run tests/ap4b-measure.test.ts` writes the
 * report (a few minutes); format it with Prettier afterwards.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRODUCTS } from '../src/game/data/products';
import { importAp2Market } from '../src/game/systems/Ap4Import';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import type { GameEvent, GameState, ProductId } from '../src/game/types';
import { playAp2Market } from './sim/ap2/ap2Bot';

const REPORT = process.env.AP4B_MEASURE;
const lines: string[] = [];
const out = (text = '') => {
  lines.push(text);
  if (REPORT) writeFileSync(REPORT, lines.join('\n') + '\n');
};
const fixture = (name: string) =>
  JSON.parse(readFileSync(`tests/fixtures/ap4a/${name}.json`, 'utf8')) as unknown;
const sold = (state: GameState) =>
  PRODUCTS.reduce((sum, product) => sum + state.career.sold[product.id], 0);
const pct = (value: number) => `${(value * 100).toFixed(0)} %`;
const f1 = (value: number) => value.toFixed(1);

/** Per-second probe of one run. */
class Probe {
  samples = 0;
  playerStocked = 0;
  allStocked = 0;
  /** Stocked by the player before the first worker is hired (the hands-on phase). */
  handsOnStocked = 0;
  handsOnMs = 0;
  firstOrder: number | null = null;
  readonly start: {
    served: number;
    sold: number;
    earned: number;
    walkouts: number;
    missed: number;
    delivered: number;
  };
  readonly gaps = new Map<
    ProductId,
    { pallet: number; stand: number; wait: number; listed: number }
  >();
  waitAny = 0;
  private walking = new Map<number, { ms: number; last: { x: number; y: number } }>();
  private readonly shelves = new Map<ProductId, number>();
  readonly visits: number[] = [];
  workerBusy = 0;
  workerSamples = 0;
  readonly startedAt: number;
  readonly wall = performance.now();

  constructor(readonly engine: GameEngine) {
    const state = engine.state;
    this.startedAt = state.elapsed;
    this.start = {
      served: state.totalServed,
      sold: sold(state),
      earned: state.totalEarned,
      walkouts: state.totalWalkouts,
      missed: state.ap2?.demand.missed ?? 0,
      delivered: state.supply?.delivered ?? 0,
    };
  }

  step(engine: GameEngine, events: readonly GameEvent[], stepMs: number): void {
    const state = engine.state;
    if (this.firstOrder === null && state.totalServed > 0) this.firstOrder = state.elapsed;
    const handsOn = state.upgrades.helpers === 0;
    if (handsOn) this.handsOnMs += stepMs;
    // Goods placed on stands by anyone: what each stand gained this step (sales only take).
    for (const id of state.unlockedProducts) {
      const gained = state.shelves[id] - (this.shelves.get(id) ?? state.shelves[id]);
      if (gained > 0) this.allStocked += gained;
      this.shelves.set(id, state.shelves[id]);
    }
    // The player's stand placements (not returns, not loading a processor in AP2).
    for (const event of events) {
      const handoff = event.handoff;
      if (
        handoff?.actor !== 'player' ||
        handoff.action !== 'place' ||
        handoff.kind === 'return' ||
        event.text === 'Input loaded'
      )
        continue;
      this.playerStocked += handoff.amount ?? 1;
      if (handsOn) this.handsOnStocked += handoff.amount ?? 1;
    }
    // Walking time per visit: steps in which a shopper moved, summed until it leaves.
    const present = new Set<number>();
    for (const customer of state.customers) {
      present.add(customer.id);
      const entry = this.walking.get(customer.id);
      if (!entry) this.walking.set(customer.id, { ms: 0, last: { x: customer.x, y: customer.y } });
      else {
        if (entry.last.x !== customer.x || entry.last.y !== customer.y) entry.ms += stepMs;
        entry.last = { x: customer.x, y: customer.y };
      }
    }
    for (const [id, entry] of this.walking)
      if (!present.has(id)) {
        this.visits.push(entry.ms / 1000);
        this.walking.delete(id);
      }
    if ((state.elapsed - this.startedAt) % 1000 !== 0) return;
    this.samples++;
    const waiting = (id: ProductId) =>
      state.customers.some(
        (customer) => customer.state === 'WAITING_FOR_PRODUCT' && customer.targetProduct === id,
      ) && state.shelves[id] === 0;
    if (state.unlockedProducts.some(waiting)) this.waitAny++;
    for (const id of state.unlockedProducts) {
      const gap = this.gaps.get(id) ?? { pallet: 0, stand: 0, wait: 0, listed: 0 };
      gap.listed++;
      if (state.supply && state.supply.stock[id] === 0) gap.pallet++;
      if (state.shelves[id] === 0) gap.stand++;
      if (waiting(id)) gap.wait++;
      this.gaps.set(id, gap);
    }
    for (const worker of state.workers) {
      this.workerSamples++;
      if (worker.task !== 'idle') this.workerBusy++;
    }
  }

  summary() {
    const state = this.engine.state;
    const minutes = (state.elapsed - this.startedAt) / 60_000;
    const sorted = [...this.visits].sort((a, b) => a - b);
    const quantile = (q: number) =>
      sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
    const gaps = [...this.gaps.entries()].map(([id, gap]) => ({
      id,
      pallet: gap.pallet / gap.listed,
      stand: gap.stand / gap.listed,
      wait: gap.wait / gap.listed,
    }));
    return {
      minutes,
      ordersPerMin: (state.totalServed - this.start.served) / minutes,
      soldPerMin: (sold(state) - this.start.sold) / minutes,
      earnedPerMin: (state.totalEarned - this.start.earned) / minutes,
      walkoutsPerMin: (state.totalWalkouts - this.start.walkouts) / minutes,
      missedPerMin: ((state.ap2?.demand.missed ?? 0) - this.start.missed) / minutes,
      deliveredPerMin: ((state.supply?.delivered ?? 0) - this.start.delivered) / minutes,
      stockedPerMin: this.allStocked / minutes,
      playerStockedPerMin: this.playerStocked / minutes,
      handsOnPerMin: this.handsOnMs ? this.handsOnStocked / (this.handsOnMs / 60_000) : 0,
      handsOnMinutes: this.handsOnMs / 60_000,
      waitShare: this.samples ? this.waitAny / this.samples : 0,
      walkMean: sorted.length ? sorted.reduce((sum, value) => sum + value, 0) / sorted.length : 0,
      walkMedian: quantile(0.5),
      walkP90: quantile(0.9),
      visits: sorted.length,
      gaps,
      workerBusy: this.workerSamples ? this.workerBusy / this.workerSamples : 0,
      msPerGameMinute: (performance.now() - this.wall) / minutes,
    };
  }
}

function run(
  engine: GameEngine,
  durationMs: number,
  options: { invest?: boolean; mode?: 'active' | 'help' | 'till'; warmupMs?: number } = {},
) {
  if (options.warmupMs)
    playAp2Market({ engine, durationMs: options.warmupMs, invest: false, mode: options.mode });
  const probe = new Probe(engine);
  playAp2Market({
    engine,
    durationMs,
    invest: options.invest ?? true,
    mode: options.mode ?? 'active',
    onStep: (current, events) => probe.step(current, events, 50),
  });
  return probe;
}

const gapText = (gaps: Array<{ id: ProductId; pallet: number; stand: number; wait: number }>) =>
  gaps
    .filter((gap) => gap.pallet > 0 || gap.wait > 0)
    .sort((a, b) => b.wait - a.wait || b.pallet - a.pallet)
    .map((gap) => `${gap.id} ${pct(gap.pallet)}/${pct(gap.wait)}`)
    .join(', ') || '—';

describe.skipIf(!REPORT)('AP4B comparison runs (opt-in)', () => {
  it('early: a new market for 20 minutes, AP2 against AP4', () => {
    out('# AP4B comparison runs');
    out();
    out(
      'Generated by `tests/ap4b-measure.test.ts` on the production engine (`AP4B_MEASURE=<file> npx vitest run tests/ap4b-measure.test.ts`, about 1 minute). The game values are deterministic; the "ms per game minute" column is wall-clock time of this container and varies between runs by about 10–20 %.',
    );
    out();
    out('## Early market (criterion 3)');
    out();
    out('A new market, the active bot for 20 minutes, same policy (tests/sim/ap2/ap2Bot.ts).');
    out();
    const results = (['ap2', 'ap4'] as const).map((economy) => {
      const engine = new GameEngine(createInitialState(economy), { economy });
      const probe = new Probe(engine);
      const marks: Record<number, { money: number; earned: number; sold: number }> = {};
      playAp2Market({
        engine,
        durationMs: 20 * 60_000,
        onStep: (current, events) => {
          probe.step(current, events, 50);
          if (current.state.elapsed % 600_000 === 0)
            marks[current.state.elapsed / 60_000] = {
              money: current.state.money,
              earned: current.state.totalEarned,
              sold: sold(current.state),
            };
        },
      });
      return { economy, probe, summary: probe.summary(), marks };
    });
    const [ap2, ap4] = results;
    const ratio = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(0)} %` : '—');
    out('| Measure | AP2 (layout 7) | AP4 (layout 8) | AP4 ÷ AP2 | Target |');
    out('| --- | ---: | ---: | ---: | --- |');
    out(
      `| First paid order | ${f1(ap2.probe.firstOrder! / 1000)} s | ${f1(ap4.probe.firstOrder! / 1000)} s | ${ratio(ap4.probe.firstOrder!, ap2.probe.firstOrder!)} | ≤ 105 % |`,
    );
    for (const minute of [10, 20])
      out(
        `| Income booked by ${minute} min | $${ap2.marks[minute].earned} | $${ap4.marks[minute].earned} | ${ratio(ap4.marks[minute].earned, ap2.marks[minute].earned)} | ≥ 95 % |`,
      );
    for (const minute of [10, 20])
      out(
        `| Cash in hand at ${minute} min | $${ap2.marks[minute].money} | $${ap4.marks[minute].money} | ${ratio(ap4.marks[minute].money, ap2.marks[minute].money)} | (spending differs) |`,
      );
    for (const minute of [10, 20])
      out(
        `| Items sold by ${minute} min | ${ap2.marks[minute].sold} | ${ap4.marks[minute].sold} | ${ratio(ap4.marks[minute].sold, ap2.marks[minute].sold)} | ≥ 95 % |`,
      );
    out(
      `| Goods stocked per minute (all) | ${f1(ap2.summary.stockedPerMin)} | ${f1(ap4.summary.stockedPerMin)} | ${ratio(ap4.summary.stockedPerMin, ap2.summary.stockedPerMin)} | ≥ 95 % |`,
    );
    out(
      `| Stocked per minute by the player before the first worker | ${f1(ap2.summary.handsOnPerMin)} (${f1(ap2.summary.handsOnMinutes)} min) | ${f1(ap4.summary.handsOnPerMin)} (${f1(ap4.summary.handsOnMinutes)} min) | ${ratio(ap4.summary.handsOnPerMin, ap2.summary.handsOnPerMin)} | ≥ 95 % |`,
    );
    out(
      `| Stocked per minute by the player, whole run | ${f1(ap2.summary.playerStockedPerMin)} | ${f1(ap4.summary.playerStockedPerMin)} | ${ratio(ap4.summary.playerStockedPerMin, ap2.summary.playerStockedPerMin)} | (workers take over) |`,
    );
    out(
      `| Time a shopper waits at an empty stand | ${pct(ap2.summary.waitShare)} | ${pct(ap4.summary.waitShare)} | | |`,
    );
    out();
    out(
      `AP4 supply gaps per product (pallet empty / shopper waiting at its empty stand): ${gapText(ap4.summary.gaps)}.`,
    );
    out();
    expect(ap4.probe.firstOrder).not.toBeNull();
  }, 600_000);

  it('frozen: the AP3C fixtures as AP2 and imported into AP4', () => {
    out('## Frozen markets (criteria 1, 2 and 5)');
    out();
    out(
      'Each fixture as an AP2 market (layout 7) and imported into AP4. No purchases; the bot helps at the till and stands (mode `help`); 1 minute to settle, 4 minutes measured.',
    );
    out(
      'Supply gaps: share of the window each listed product’s pallet was empty / a shopper waited at its empty stand, products with any gap only.',
    );
    out();
    out(
      '| Market | Economy | Orders/min | Sold/min | Income/min | Missed cars/min | Walkouts/min | Walk per visit mean / median / p90 (s) | Wait at empty stand | Delivered/min | Workers busy | Supply gaps | ms per game minute |',
    );
    out('| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | --- | ---: |');
    const rows: Array<[string, string, ReturnType<Probe['summary']>]> = [];
    for (const name of ['ap3c-20', 'ap3c-60', 'ap3c-240']) {
      const raw = fixture(name);
      const variants: Array<[string, () => GameEngine]> = [
        ['AP2', () => new GameEngine(validateSave(raw, 'ap2')!, { economy: 'ap2' })],
        ['AP4', () => new GameEngine(importAp2Market(raw)!, { economy: 'ap4' })],
      ];
      if (name === 'ap3c-240')
        variants.push([
          'AP4, `machineSpeed` 0',
          () => {
            const state = importAp2Market(raw)!;
            state.upgrades.machineSpeed = 0;
            return new GameEngine(state, { economy: 'ap4' });
          },
        ]);
      for (const [label, make] of variants) {
        const summary = run(make(), 4 * 60_000, {
          invest: false,
          mode: 'help',
          warmupMs: 60_000,
        }).summary();
        rows.push([name, label, summary]);
        out(
          `| ${name.replace('ap3c-', '')} min | ${label} | ${f1(summary.ordersPerMin)} | ${f1(summary.soldPerMin)} | $${Math.round(summary.earnedPerMin)} | ${f1(summary.missedPerMin)} | ${f1(summary.walkoutsPerMin)} | ${f1(summary.walkMean)} / ${f1(summary.walkMedian)} / ${f1(summary.walkP90)} | ${pct(summary.waitShare)} | ${label.startsWith('AP4') ? f1(summary.deliveredPerMin) : '—'} | ${pct(summary.workerBusy)} | ${label.startsWith('AP4') ? gapText(summary.gaps) : '—'} | ${Math.round(summary.msPerGameMinute)} |`,
        );
      }
    }
    out();
    const hour = rows.filter(([name]) => name === 'ap3c-60');
    out(
      `1-h market throughput: the AP4A replay gave 40.3 orders/min (layout 7) against 50.8 (variant B), the measured AP3C trace 43.8; the provisional target is ≥ 48.2. Engine runs here: AP2 ${f1(hour[0][2].ordersPerMin)}, AP4 ${f1(hour[1][2].ordersPerMin)} orders/min.`,
    );
    out();
    expect(rows.length).toBe(7);
  }, 900_000);

  it('staff: workers in a supply-short AP4 market', () => {
    out('## Workers in a supply-short market (criterion 9)');
    out();
    out(
      'The 1-h fixture imported into AP4 with carry and speed reset to level 0, so workers limit supply; the player helps at the till only (frozen, no purchases). 1 minute to settle, 4 minutes measured.',
    );
    out();
    out(
      '| Workers | Stocked/min | Change | Sold/min | Orders/min | Wait at empty stand | Workers busy |',
    );
    out('| ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    const raw = fixture('ap3c-60');
    let previous = 0;
    for (const count of [1, 2, 4]) {
      const state = importAp2Market(raw)!;
      Object.assign(state.upgrades, { helpers: count, helperCapacity: 0, helperSpeed: 0 });
      state.workers = state.workers.slice(0, count);
      for (const worker of state.workers) for (const { id } of PRODUCTS) worker.basket[id] = 0;
      const engine = new GameEngine(state, { economy: 'ap4' });
      const summary = run(engine, 4 * 60_000, {
        invest: false,
        mode: 'till',
        warmupMs: 60_000,
      }).summary();
      out(
        `| ${count} | ${f1(summary.stockedPerMin)} | ${previous ? `+${pct(summary.stockedPerMin / previous - 1)}` : ''} | ${f1(summary.soldPerMin)} | ${f1(summary.ordersPerMin)} | ${pct(summary.waitShare)} | ${pct(summary.workerBusy)} |`,
      );
      previous = summary.stockedPerMin;
    }
    out();
    out(
      'Delivery rate in the 4-h market at `machineSpeed` 0 and 5 (the fixture itself carries level 20, the AP4 row above; frozen, as above):',
    );
    out();
    out('| `machineSpeed` | Delivered/min | Sold/min | Orders/min | Wait at empty stand |');
    out('| ---: | ---: | ---: | ---: | ---: |');
    for (const level of [0, 5]) {
      const state = importAp2Market(fixture('ap3c-240'))!;
      state.upgrades.machineSpeed = level;
      const summary = run(new GameEngine(state, { economy: 'ap4' }), 4 * 60_000, {
        invest: false,
        mode: 'help',
        warmupMs: 60_000,
      }).summary();
      out(
        `| ${level} | ${f1(summary.deliveredPerMin)} | ${f1(summary.soldPerMin)} | ${f1(summary.ordersPerMin)} | ${pct(summary.waitShare)} |`,
      );
    }
    out();
  }, 600_000);
});
