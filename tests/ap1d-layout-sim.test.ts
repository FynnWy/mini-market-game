/**
 * AP1D-A simulation evidence: the AP1 market on the AP1C map (layout 6) and on the compact
 * layout 7, with identical economy and the same bot. Opt-in, no assertions; the numbers are
 * quoted in docs/AP1D_LAYOUT_CONTRACT.md section 11.
 *
 *   LAYOUT_SIM=/tmp/layout-sim.md npx vitest run tests/ap1d-layout-sim.test.ts
 *
 * LAYOUT_SIM_MINUTES (default 20) sets the comparison length, LAYOUT_SIM_BRAND_MINUTES
 * (default 60) the Brand-timing run.
 */
import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { formatMoney } from '../src/game/data/currency';
import type { LayoutVersion } from '../src/game/data/layout';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';
import type { CustomerState } from '../src/game/types';
import {
  EngagementCollector,
  departmentAffordable,
  tomatoStandProbe,
  type EngagementSummary,
} from './sim/engagementMetrics';
import { prepareMarket, runBranch } from './sim/engagementScenarios';
import { playMarket, type SimulationReport } from './sim/marketBot';

const MINUTE = 60_000;

/** Where the time of the player, the helpers and the shoppers goes. */
class TimeUse {
  private steps = 0;
  private playerWalk = 0;
  private playerDistance = 0;
  private helperSteps = 0;
  private helperWalk = 0;
  private helperIdle = 0;
  private last = new Map<string, { x: number; y: number }>();
  private visits = new Map<number, Partial<Record<CustomerState, number>>>();
  private done: Array<Partial<Record<CustomerState, number>>> = [];

  constructor(private readonly engine: GameEngine) {}

  observe(stepMs: number): void {
    const { state } = this.engine;
    this.steps += 1;
    const moved = (key: string, at: { x: number; y: number }) => {
      const before = this.last.get(key);
      this.last.set(key, { x: at.x, y: at.y });
      return before ? Math.hypot(at.x - before.x, at.y - before.y) : 0;
    };
    const player = moved('player', state.player);
    if (player > 0.05) this.playerWalk += 1;
    this.playerDistance += player;
    for (const worker of state.workers) {
      this.helperSteps += 1;
      if (moved(`w${worker.id}`, worker) > 0.05) this.helperWalk += 1;
      else if (worker.task === 'idle') this.helperIdle += 1;
    }
    const present = new Set<number>();
    for (const customer of state.customers) {
      present.add(customer.id);
      const visit = this.visits.get(customer.id) ?? {};
      visit[customer.state] = (visit[customer.state] ?? 0) + stepMs;
      this.visits.set(customer.id, visit);
    }
    for (const [id, visit] of this.visits)
      if (!present.has(id)) {
        if (visit.PAYING || visit.SECOND_PAYING) this.done.push(visit);
        this.visits.delete(id);
      }
  }

  summary() {
    const average = (states: CustomerState[]) =>
      this.done.length
        ? this.done.reduce((sum, v) => sum + states.reduce((s, k) => s + (v[k] ?? 0), 0), 0) /
          this.done.length /
          1000
        : 0;
    return {
      playerWalking: this.playerWalk / Math.max(1, this.steps),
      playerWalkSeconds: this.playerDistance / GAME_CONFIG.playerSpeed,
      helperWalking: this.helperWalk / Math.max(1, this.helperSteps),
      helperIdle: this.helperIdle / Math.max(1, this.helperSteps),
      shopperWalk: average([
        'ENTERING',
        'MOVING_TO_SHELF',
        'MOVING_TO_CHECKOUT',
        'MOVING_TO_SECOND_CHECKOUT',
      ]),
      shopperStand: average(['WAITING_FOR_PRODUCT']),
      shopperQueue: average(['QUEUEING', 'SECOND_QUEUEING']),
      shopperPay: average(['PAYING', 'SECOND_PAYING']),
      shoppers: this.done.length,
    };
  }
}

interface Run {
  layout: LayoutVersion;
  engine: GameEngine;
  report: SimulationReport;
  summary: EngagementSummary;
  use: ReturnType<TimeUse['summary']>;
}

function play(layout: LayoutVersion, mode: 'active' | 'automation', minutes: number): Run {
  const engine = new GameEngine(createInitialState(), { ap1: true, layout });
  const collector = new EngagementCollector(engine, departmentAffordable, tomatoStandProbe, true);
  const use = new TimeUse(engine);
  const report = playMarket({
    durationMs: minutes * MINUTE,
    engine,
    mode,
    bottlenecks: true,
    onStep: () => {
      collector.observe();
      use.observe(50);
    },
  });
  return { layout, engine, report, summary: collector.finish(), use: use.summary() };
}

const pct = (value: number) => `${Math.round(value * 100)} %`;
const sec = (value: number) => `${value.toFixed(1)} s`;
const clock = (ms: number) =>
  Number.isFinite(ms)
    ? `${Math.floor(ms / MINUTE)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
    : '—';
const mean = (
  summary: EngagementSummary,
  pick: (m: EngagementSummary['minutes'][number]) => number,
) => summary.minutes.reduce((sum, m) => sum + pick(m), 0) / Math.max(1, summary.minutes.length);
const name = (layout: LayoutVersion) => (layout === 6 ? 'AP1C (layout 6)' : 'Layout 7');

function comparison(runs: Run[]): string[] {
  const rows: Array<[string, (run: Run) => string]> = [
    ['Orders served', (r) => String(r.engine.state.totalServed)],
    ['Revenue', (r) => formatMoney(r.engine.state.totalEarned)],
    ['Walkouts', (r) => String(r.engine.state.totalWalkouts)],
    [
      'Throughput, orders per minute (last 5 min)',
      (r) =>
        mean({ ...r.summary, minutes: r.summary.minutes.slice(-5) }, (m) => m.completions).toFixed(
          1,
        ),
    ],
    ['Checkout 1 busy', (r) => pct(mean(r.summary, (m) => m.checkoutBusy))],
    ['Tomato stand busy', (r) => pct(mean(r.summary, (m) => m.standBusy))],
    ['Shoppers waiting at an empty shelf', (r) => pct(mean(r.summary, (m) => m.shortage))],
    [
      'Queue, average / longest',
      (r) =>
        `${mean(r.summary, (m) => m.queueAvg).toFixed(1)} / ${Math.max(...r.summary.minutes.map((m) => m.queueMax))}`,
    ],
    ['Player walking (share of time)', (r) => pct(r.use.playerWalking)],
    ['Player walking time in total', (r) => `${Math.round(r.use.playerWalkSeconds)} s`],
    ['Helpers walking / idle', (r) => `${pct(r.use.helperWalking)} / ${pct(r.use.helperIdle)}`],
    ['Shopper visit: walking', (r) => sec(r.use.shopperWalk)],
    ['Shopper visit: waiting at stands', (r) => sec(r.use.shopperStand)],
    [
      'Shopper visit: queueing / paying',
      (r) => `${sec(r.use.shopperQueue)} / ${sec(r.use.shopperPay)}`,
    ],
    [
      'Player with nothing to do (total / longest)',
      (r) =>
        `${Math.round(r.summary.totalIdleMs / 1000)} s / ${Math.round(r.summary.longestIdleMs / 1000)} s`,
    ],
    ['Purchases', (r) => String(r.report.purchases.length)],
    [
      'Chicken coop / corn bought',
      (r) =>
        `${clock(r.report.timeline['eggPlots:1'] ?? Infinity)} / ${clock(r.report.timeline['corn:1'] ?? Infinity)}`,
    ],
    [
      'Expansion 1 / 2 bought',
      (r) =>
        `${clock(r.report.timeline['expansion:1'] ?? Infinity)} / ${clock(r.report.timeline['expansion:2'] ?? Infinity)}`,
    ],
  ];
  return [
    `| | ${runs.map((r) => name(r.layout)).join(' | ')} |`,
    `|---|${runs.map(() => '---:').join('|')}|`,
    ...rows.map(([label, value]) => `| ${label} | ${runs.map(value).join(' | ')} |`),
  ];
}

function perMinute(runs: Run[]): string[] {
  const lines = [
    `| Minute | ${runs.map((r) => `${name(r.layout)}: orders · revenue · queue max`).join(' | ')} |`,
    `|---:|${runs.map(() => '---').join('|')}|`,
  ];
  const length = Math.max(...runs.map((r) => r.summary.minutes.length));
  for (let i = 0; i < length; i++)
    lines.push(
      `| ${i + 1} | ${runs
        .map((r) => {
          const m = r.summary.minutes[i];
          return m ? `${m.completions} · ${formatMoney(m.income)} · ${m.queueMax}` : '';
        })
        .join(' | ')} |`,
    );
  return lines;
}

describe('AP1D layout simulation report', () => {
  it.skipIf(!process.env.LAYOUT_SIM)(
    'compares AP1C and layout 7 with the same bot and economy',
    () => {
      const minutes = Number(process.env.LAYOUT_SIM_MINUTES ?? 20);
      const brandMinutes = Number(process.env.LAYOUT_SIM_BRAND_MINUTES ?? 60);
      const out: string[] = [];
      for (const mode of ['active', 'automation'] as const) {
        const runs = ([6, 7] as const).map((layout) => play(layout, mode, minutes));
        out.push(`### New market, ${minutes} min, ${mode} bot`, '', ...comparison(runs), '');
        out.push(
          '<details><summary>Per minute</summary>',
          '',
          ...perMinute(runs),
          '',
          '</details>',
          '',
        );
      }
      // Same market, same moment: only the map differs (no purchases in the branch).
      out.push('### One frozen market, next 5 min on each map', '');
      out.push(
        '| Frozen after | Player | AP1C orders · revenue · walkouts | Layout 7 orders · revenue · walkouts |',
        '|---|---|---|---|',
      );
      for (const at of [10, 15]) {
        const { state } = prepareMarket(true, at, 6);
        for (const policy of ['idle', 'active'] as const) {
          const cells = ([6, 7] as const).map((layout) => {
            const result = runBranch(state, { ap1: true, policy, minutes: 5, layout });
            return `${result.served} · ${formatMoney(result.income)} · ${result.walkouts}`;
          });
          out.push(`| ${at} min | ${policy} | ${cells.join(' | ')} |`);
        }
      }
      out.push('');
      // Brand timing: revenue per 10 minutes and when Premium Brand is bought.
      const brandRuns = ([6, 7] as const).map((layout) => {
        const engine = new GameEngine(createInitialState(), { ap1: true, layout });
        const report = playMarket({ durationMs: brandMinutes * MINUTE, engine, bottlenecks: true });
        return { layout, engine, report };
      });
      out.push(`### Brand timing, ${brandMinutes} min, active bot`, '');
      out.push(
        `| Minute | ${brandRuns.map((r) => `${name(r.layout)}: revenue · brand · expansion`).join(' | ')} |`,
        `|---:|${brandRuns.map(() => '---').join('|')}|`,
      );
      for (let at = 10; at <= brandMinutes; at += 10) {
        const cells = brandRuns.map(({ report }) => {
          const sample = [...report.samples].reverse().find((s) => s.at <= at * MINUTE);
          return sample
            ? `${formatMoney(sample.earned)} · ${sample.brand} · ${sample.expansion}`
            : '—';
        });
        out.push(`| ${at} | ${cells.join(' | ')} |`);
      }
      out.push('');
      for (const { layout, engine, report } of brandRuns) {
        const brand = report.purchases.filter((p) => p.id === 'brand');
        out.push(
          `- ${name(layout)}: Brand levels bought at ${brand.map((p) => `${clock(p.at)} (L${p.level}, ${formatMoney(p.cost)})`).join(', ') || 'none'}; ${engine.state.totalServed} orders, ${formatMoney(engine.state.totalEarned)}, ${engine.state.totalWalkouts} walkouts.`,
        );
      }
      writeFileSync(process.env.LAYOUT_SIM!, out.join('\n') + '\n');
    },
    3_600_000,
  );
});
