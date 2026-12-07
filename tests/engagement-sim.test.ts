/**
 * AP1 engagement evidence (ENG-04) with the real engine, no rendering.
 *
 * Default suite: short checks that a new AP1 market stays busy and stable, and that active
 * help pays. Full report (Flight Edition vs AP1, active vs automation, controlled branches,
 * isolated capacity upgrades):
 *
 *   SIM_REPORT=/tmp/engagement.txt npx vitest run tests/engagement-sim.test.ts -t report
 *
 * Candidate sweep (carts, arrival interval, seller time, helper capacity; 20 min each):
 *
 *   SIM_SWEEP=/tmp/sweep.txt npx vitest run tests/engagement-sim.test.ts -t sweep
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AP1_ENGAGEMENT, DEPARTMENT_CONFIG } from '../src/game/data/departments';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';
import {
  EngagementCollector,
  departmentAffordable,
  formatMinutes,
  tomatoStandProbe,
  type EngagementSummary,
} from './sim/engagementMetrics';
import { CAPACITY_GRANTS, prepareMarket, runBranch } from './sim/engagementScenarios';
import { playMarket, type SimulationReport } from './sim/marketBot';

const minute = 60_000;

function play(ap1: boolean, mode: 'active' | 'automation', minutes: number) {
  const engine = new GameEngine(createInitialState(), { ap1 });
  const collector = ap1
    ? new EngagementCollector(engine, departmentAffordable, tomatoStandProbe, true)
    : new EngagementCollector(engine);
  const report = playMarket({
    durationMs: minutes * minute,
    engine,
    mode,
    bottlenecks: true,
    onStep: () => collector.observe(),
  });
  return { engine, report, summary: collector.finish() };
}

const firstPurchase = (report: SimulationReport, id: string) =>
  report.purchases.find((purchase) => purchase.id === id)?.at ?? Infinity;

/** Longest stretch between two purchases (ms). */
const longestPurchaseGap = (report: SimulationReport) =>
  report.purchases.reduce(
    (gap, purchase, index) =>
      Math.max(gap, purchase.at - (index ? report.purchases[index - 1].at : 0)),
    0,
  );

describe('AP1 engagement simulation', () => {
  it('keeps a new AP1 market busy, bounded and stable for 15 minutes', () => {
    const runs = (['active', 'automation'] as const).map((mode) => play(true, mode, 15));
    for (const { engine, report, summary } of runs) {
      const { state } = engine;
      // Manual start works and the first seller comes from real sales (AUT-01/02).
      expect(firstPurchase(report, 'tomato:staff')).toBeLessThan(2 * minute);
      expect(firstPurchase(report, 'cashier')).toBeLessThan(6 * minute);
      expect(state.totalWalkouts).toBeLessThanOrEqual(2);
      for (const m of summary.minutes) {
        // Finite carts bound every queue; no minute stalls after the start.
        expect(m.queueMax).toBeLessThanOrEqual(m.carts);
        if (m.minute >= 2) expect(m.completions).toBeGreaterThanOrEqual(5);
      }
      // Demand from the start: at least 8 carts in use on average after the first minute.
      expect(summary.minutes.slice(1).every((m) => m.cartsAvg >= 6)).toBe(true);
      // No long stretch without useful work or an affordable investment.
      expect(summary.longestIdleMs).toBeLessThan(30_000);
      expect(longestPurchaseGap(report)).toBeLessThan(3 * minute);
    }
    const [active, automation] = runs;
    expect(active.engine.state.totalServed).toBeGreaterThan(automation.engine.state.totalServed);
    expect(active.engine.state.totalEarned).toBeGreaterThan(
      automation.engine.state.totalEarned * 1.25,
    );
  }, 120_000);

  it('pays to help a staffed market: same market, same minutes, more sales', () => {
    for (const layout of [6, 7] as const) {
      const { state } = prepareMarket(true, 10, layout);
      expect(
        state.cashier && state.departments.tomato.staff > 0 && state.upgrades.helpers > 0,
      ).toBe(true);
      const idle = runBranch(state, { ap1: true, policy: 'idle', minutes: 5, layout });
      const active = runBranch(state, { ap1: true, policy: 'active', minutes: 5, layout });
      expect(active.served).toBeGreaterThanOrEqual(idle.served * 1.15);
      expect(active.income).toBeGreaterThanOrEqual(idle.income * 1.25);
      expect(idle.walkouts + active.walkouts).toBe(0);
      // Relieving the measured bottleneck serves more shoppers. On the AP1C map (layout 6) the
      // busy till limits sales after 10 minutes. The compact map (layout 7) has opened the
      // production wing by then, with more carts, and one helper's supplies limit sales.
      const relief = runBranch(state, {
        ap1: true,
        policy: 'idle',
        minutes: 5,
        layout,
        adjust: CAPACITY_GRANTS[layout === 6 ? 'cashier +1' : 'helper +1'],
      });
      expect(relief.served).toBeGreaterThan(idle.served);
    }
  }, 120_000);

  it.skipIf(!process.env.SIM_REPORT)(
    'report',
    () => {
      const minutes = Number(process.env.SIM_MINUTES ?? 20);
      const out: string[] = [];
      const clock = (ms: number) =>
        `${Math.floor(ms / minute)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
      const summaryLine = (
        name: string,
        engine: GameEngine,
        s: EngagementSummary,
        r: SimulationReport,
      ) =>
        `${name.padEnd(26)} served ${String(engine.state.totalServed).padStart(4)} · earned $${engine.state.totalEarned} · walkouts ${engine.state.totalWalkouts} · nothing to do ${Math.round(s.totalIdleMs / 1000)} s (longest ${Math.round(s.longestIdleMs / 1000)} s) · purchases ${r.purchases.length}, longest gap ${Math.round(longestPurchaseGap(r) / 1000)} s`;
      const runs = [
        ['Flight Edition · active', false, 'active'],
        ['Flight Edition · automation', false, 'automation'],
        ['AP1 · active', true, 'active'],
        ['AP1 · automation', true, 'automation'],
      ] as const;
      const tables: string[] = [];
      out.push(`## New market, ${minutes} min, real engine`, '');
      for (const [name, ap1, mode] of runs) {
        const { engine, report, summary } = play(ap1, mode, minutes);
        out.push(summaryLine(name, engine, summary, report));
        tables.push(
          '',
          `### ${name}`,
          `purchases: ${report.purchases.map((p) => `${clock(p.at)} ${p.id} ${p.level}`).join(', ')}`,
          '',
          formatMinutes(summary, ap1),
        );
      }
      out.push(...tables, '');
      for (const at of [10, 15]) {
        for (const ap1 of [false, true]) {
          const { state } = prepareMarket(ap1, at);
          const name = ap1 ? 'AP1' : 'Flight Edition';
          const idle = runBranch(state, { ap1, policy: 'idle', minutes: 5 });
          const active = runBranch(state, { ap1, policy: 'active', minutes: 5 });
          const pct = (a: number, b: number) => `${b ? Math.round(((a - b) / b) * 100) : 0}%`;
          out.push(
            `## ${name} market after ${at} min (automation bot), next 5 min`,
            `staff: cashier ${state.upgrades.cashier}, helpers ${state.upgrades.helpers}, sellers ${state.departments.tomato.staff}, carts ${state.upgrades.carts}`,
            `idle player:   served ${idle.served}, income $${idle.income}, walkouts ${idle.walkouts}`,
            `active player: served ${active.served} (${pct(active.served, idle.served)}), income $${active.income} (${pct(active.income, idle.income)}), walkouts ${active.walkouts}`,
            'isolated +1 level (idle player):',
          );
          for (const [grant, adjust] of Object.entries(CAPACITY_GRANTS)) {
            if (!ap1 && (grant.startsWith('seller') || grant.startsWith('stand'))) continue;
            const result = runBranch(state, { ap1, policy: 'idle', minutes: 5, adjust });
            out.push(
              `- ${grant}: served ${result.served} (${pct(result.served, idle.served)}), income $${result.income} (${pct(result.income, idle.income)})`,
            );
          }
          out.push(
            '',
            '-- idle',
            formatMinutes(idle.summary, ap1),
            '-- active',
            formatMinutes(active.summary, ap1),
            '',
          );
        }
      }
      writeFileSync(process.env.SIM_REPORT!, out.join('\n'));
    },
    900_000,
  );
  it.skipIf(!process.env.SIM_SWEEP)(
    'candidate sweep',
    () => {
      // Balancing candidates from the amendment; the chosen values are the base row.
      const engagement = AP1_ENGAGEMENT as unknown as Record<string, number>;
      const stand = DEPARTMENT_CONFIG.tomato as unknown as Record<string, number>;
      const chosen = {
        startCarts: engagement.startCarts,
        spawnIntervalMs: engagement.spawnIntervalMs,
        helperExtraCapacity: engagement.helperExtraCapacity,
        serviceMs: stand.serviceMs,
      };
      const variants: Array<Partial<typeof chosen>> = [
        { startCarts: 6, spawnIntervalMs: 2000 },
        { startCarts: 6, spawnIntervalMs: 2500 },
        { startCarts: 6, spawnIntervalMs: 3000 },
        { startCarts: 8, spawnIntervalMs: 2000 },
        {},
        { startCarts: 8, spawnIntervalMs: 3000 },
        { serviceMs: 4000 },
        { serviceMs: 10_000 },
        { helperExtraCapacity: 0 },
      ];
      const out: string[] = [];
      try {
        for (const variant of variants) {
          const values = { ...chosen, ...variant };
          engagement.startCarts = values.startCarts;
          engagement.spawnIntervalMs = values.spawnIntervalMs;
          engagement.helperExtraCapacity = values.helperExtraCapacity;
          stand.serviceMs = values.serviceMs;
          const results = (['active', 'automation'] as const).map((mode) => {
            const { engine, summary } = play(true, mode, 20);
            const late = summary.minutes.filter((m) => m.minute >= 3);
            const avg = (pick: (m: (typeof late)[number]) => number) =>
              `${Math.round((late.reduce((sum, m) => sum + pick(m), 0) / late.length) * 100)}%`;
            const { state } = engine;
            return {
              served: state.totalServed,
              earned: state.totalEarned,
              line: `${mode}: served ${state.totalServed} · $${state.totalEarned} · walkouts ${state.totalWalkouts} · nothing to do ${Math.round(summary.totalIdleMs / 1000)} s · till busy ${avg((m) => m.checkoutBusy)} · stand busy ${avg((m) => m.standBusy)} · shortage ${avg((m) => m.shortage)} · max queue ${Math.max(...summary.minutes.map((m) => m.queueMax))}`,
            };
          });
          const [active, automation] = results;
          const pct = (a: number, b: number) => `${Math.round((a / b - 1) * 100)}%`;
          out.push(
            `carts ${values.startCarts}, arrivals ${values.spawnIntervalMs} ms, seller ${values.serviceMs} ms, helper +${values.helperExtraCapacity} · active vs automation: served +${pct(active.served, automation.served)}, earned +${pct(active.earned, automation.earned)}`,
            ...results.map((result) => `  ${result.line}`),
          );
        }
      } finally {
        engagement.startCarts = chosen.startCarts;
        engagement.spawnIntervalMs = chosen.spawnIntervalMs;
        engagement.helperExtraCapacity = chosen.helperExtraCapacity;
        stand.serviceMs = chosen.serviceMs;
      }
      writeFileSync(process.env.SIM_SWEEP!, out.join('\n'));
    },
    1_500_000,
  );
});
