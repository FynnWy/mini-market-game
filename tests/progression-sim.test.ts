import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatMoney } from '../src/game/data/currency';
import { playMarket, type SimulationReport } from './sim/marketBot';

const minute = 60_000;
const clock = (ms: number) =>
  `${Math.floor(ms / 3_600_000)}:${String(Math.floor(ms / minute) % 60).padStart(2, '0')}`;

/** A readable summary: milestones, the longest waits between purchases, gated stretches. */
export function summarize(report: SimulationReport): string {
  const { timeline, purchases, gated, samples, engine } = report;
  const state = engine.state;
  const lines = [
    `Simulated ${clock(state.elapsed)} h:min · level ${samples.at(-1)?.level} · ${state.totalServed} orders · earned ${formatMoney(state.totalEarned)} · wallet ${formatMoney(state.money)}`,
    '',
    'Milestones (h:min):',
  ];
  const named: Array<[string, string]> = [
    ['firstRevenue', 'first revenue'],
    ['cashier:1', 'first cashier'],
    ['eggPlots:1', 'chicken coop'],
    ['helpers:1', 'first helper'],
    ['expansion:1', 'production department'],
    ['brand:1', 'premium brand'],
    ['expansion:2', 'coffee corner'],
    ['expansion:3', 'carrot garden'],
    ['expansion:4', 'dairy meadow'],
    ['secondCashier:1', 'second checkout'],
    ['driveThrough:1', 'drive-through'],
    ['brand:10', 'brand 10'],
    ['brand:20', 'brand 20'],
    ['brand:30', 'brand 30'],
    ['brand:40', 'brand 40'],
    ['brand:50', 'brand 50'],
    ['earned:1000', 'earned $1K'],
    ['earned:1000000', 'earned $1M'],
    ['earned:1000000000', 'earned $1B'],
    ['earned:1000000000000', 'earned $1T'],
    ['level:10', 'player level 10'],
    ['level:20', 'player level 20'],
    ['level:30', 'player level 30'],
  ];
  for (const [key, name] of named)
    lines.push(`- ${name}: ${key in timeline ? clock(timeline[key]) : '—'}`);
  const gaps = purchases
    .map((entry, index) => ({
      from: index ? purchases[index - 1].at : 0,
      to: entry.at,
      id: entry.id,
      level: entry.level,
    }))
    .sort((a, b) => b.to - b.from - (a.to - a.from))
    .slice(0, 8);
  lines.push('', 'Longest waits between purchases:');
  for (const gap of gaps)
    lines.push(
      `- ${clock(gap.from)} → ${clock(gap.to)} (${Math.round((gap.to - gap.from) / 1000)} s), then ${gap.id} ${gap.level}`,
    );
  lines.push('', 'Stretches with every useful upgrade gated (≥ 30 s):');
  if (!gated.length) lines.push('- none');
  for (const entry of gated)
    lines.push(
      `- ${clock(entry.from)} → ${clock(entry.to)}: waiting for ${entry.waitingFor || 'nothing'}`,
    );
  lines.push('', 'Per hour (h: level · orders · earned · brand · expansion):');
  for (const sample of samples.filter((entry) => entry.at % (60 * minute) === 0))
    lines.push(
      `- ${sample.at / (60 * minute)}: ${sample.level} · ${sample.served} · ${formatMoney(sample.earned)} · ${sample.brand} · ${sample.expansion}`,
    );
  lines.push('', `Purchases: ${purchases.length}`);
  return lines.join('\n');
}

describe('progression simulation', () => {
  it('keeps the first 30 minutes moving with new unlocks and no long stalls', () => {
    const report = playMarket({ durationMs: 30 * minute });
    const { timeline, purchases } = report;
    expect(timeline['expansion:1']).toBeLessThanOrEqual(12 * minute);
    expect(purchases.length).toBeGreaterThan(25);
    let longest = 0;
    for (let index = 1; index < purchases.length; index += 1)
      longest = Math.max(longest, purchases[index].at - purchases[index - 1].at);
    expect(longest).toBeLessThanOrEqual(4 * minute);
  }, 120_000);

  // Long runs for balancing: SIM_MINUTES=600 SIM_REPORT=/tmp/report.txt npx vitest run tests/progression-sim.test.ts
  const minutes = Number(process.env.SIM_MINUTES ?? 0);
  it.skipIf(!minutes)(
    'reports a long headless run',
    () => {
      const report = playMarket({
        durationMs: minutes * minute,
        engaged: process.env.SIM_ENGAGED === '1',
      });
      writeFileSync(process.env.SIM_REPORT ?? 'progression-report.txt', summarize(report) + '\n');
    },
    60 * minute,
  );
});
