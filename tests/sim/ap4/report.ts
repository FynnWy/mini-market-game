/**
 * AP4A measurement report (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §2 and §3): traces the frozen
 * AP3C markets in tests/fixtures/ap4a, replays their visits on layout 7 and on both candidates
 * and lists the staff legs. `AP4A_REPORT=<file> npx vitest run tests/ap4a-routes.test.ts`
 * writes it; the contract's tables come from it.
 */
import { readFileSync } from 'node:fs';
import { GAME_CONFIG } from '../../../src/game/data/gameConfig';
import { shelfPosition } from '../../../src/game/data/layout';
import { PRODUCTS } from '../../../src/game/data/products';
import { GameEngine } from '../../../src/game/systems/GameEngine';
import { validateSave } from '../../../src/game/systems/SaveSystem';
import type { GameState, ProductId, Vec2 } from '../../../src/game/types';
import { candidateA, candidateB, layout7, type Candidate } from './candidates';
import { distribution, replay, type Distribution } from './replay';
import { SEGMENTS, WALKING, traceMarket, type TraceResult } from './visits';

export const AP4A_MARKETS = ['20', '60', '240'] as const;
export type Ap4aMarket = (typeof AP4A_MARKETS)[number];

export function loadMarket(market: Ap4aMarket): GameState {
  const raw = JSON.parse(readFileSync(`tests/fixtures/ap4a/ap3c-${market}.json`, 'utf8'));
  const state = validateSave(raw, 'ap2');
  if (!state) throw new Error(`fixture ap3c-${market} does not load`);
  return state;
}

export const layout7Shelves = (state: GameState): Record<ProductId, Vec2> =>
  Object.fromEntries(PRODUCTS.map(({ id }) => [id, shelfPosition(state, id)])) as Record<
    ProductId,
    Vec2
  >;

export interface StaffLegs {
  mean: number;
  /** Weighted by the items sold of each product in the trace. */
  weighted: number;
  max: number;
  legs: Record<ProductId, number>;
}

/** Shortest staff walk from each product's supply point to its stand, in world units. */
export function staffLegs(candidate: Candidate, sold?: Record<ProductId, number>): StaffLegs {
  const legs = Object.fromEntries(
    PRODUCTS.map(({ id }) => [
      id,
      candidate.staff.length(candidate.supply(id), candidate.stockSpot(id)),
    ]),
  ) as Record<ProductId, number>;
  const values = Object.values(legs);
  const weights = sold ?? (Object.fromEntries(PRODUCTS.map(({ id }) => [id, 1])) as never);
  const total = PRODUCTS.reduce((sum, { id }) => sum + weights[id], 0);
  return {
    mean: values.reduce((a, b) => a + b, 0) / values.length,
    weighted:
      PRODUCTS.reduce((sum, { id }) => sum + legs[id] * weights[id], 0) / Math.max(1, total),
    max: Math.max(...values),
    legs,
  };
}

const f = (value: number, digits = 1): string => value.toFixed(digits);
const dist = (d: Distribution): string => `${f(d.mean)} / ${f(d.median)} / ${f(d.p90)}`;

function tracedSection(market: string, mode: string, trace: TraceResult): string[] {
  const visits = trace.visits;
  const mean = (segment: (typeof SEGMENTS)[number]) =>
    visits.reduce((sum, visit) => sum + visit.seconds[segment], 0) / Math.max(1, visits.length);
  const walking = distribution(
    visits.map((visit) =>
      SEGMENTS.filter((s) => WALKING.has(s)).reduce((t, s) => t + visit.seconds[s], 0),
    ),
  );
  const total = distribution(
    visits.map((visit) => SEGMENTS.reduce((t, s) => t + visit.seconds[s], 0)),
  );
  const { supply } = trace;
  const seconds = supply.minutes * 60 * Math.max(1, supply.helpers.count);
  const sold = Object.values(supply.sold).reduce((a, b) => a + b, 0);
  return [
    `### Market ${market} min, ${mode}`,
    '',
    `Traced: ${visits.length} visits, ${f(trace.orders / trace.minutes)} orders/min, ` +
      `${f((trace.arrived + trace.missed) / trace.minutes)} cars/min offered, ` +
      `${trace.bays} bays (${f(trace.baysUsed)} in use), ${f(sold / supply.minutes)} items sold/min.`,
    '',
    `Walking mean / median / p90: ${dist(walking)} s; whole visit ${dist(total)} s.`,
    '',
    '| ' + SEGMENTS.join(' | ') + ' |',
    '|' + SEGMENTS.map(() => '---:').join('|') + '|',
    '| ' + SEGMENTS.map((s) => f(mean(s), 2)).join(' | ') + ' |',
    '',
    `Helpers: ${supply.helpers.count}, walking ${f((100 * supply.helpers.walking) / seconds, 0)} %, ` +
      `acting ${f((100 * supply.helpers.acting) / seconds, 0)} %, idle ${f((100 * supply.helpers.idle) / seconds, 0)} %, ` +
      `${f(supply.helpers.distance / Math.max(1, supply.stocked.helpers), 0)} units walked per item stocked. ` +
      `Stocked by the player ${supply.stocked.player}, by helpers ${supply.stocked.helpers} ` +
      `(${supply.deliveries} deliveries); player walking ${f(100 * supply.player.moving, 0)} % of the time.`,
    '',
  ];
}

function replaySection(state: GameState, trace: TraceResult): string[] {
  const shelves = layout7Shelves(state);
  const l7 = layout7(state);
  const rows = [
    '| Layout | arrival | stands | checkout | departure | walking mean / median / p90 | visit mean / median / p90 | lot capacity /min | orders /min | bays in use | staff leg mean / weighted / max |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  ];
  for (const candidate of [l7, candidateA(), candidateB()]) {
    const r = replay(candidate, shelves, trace, l7);
    const legs = staffLegs(candidate, trace.supply.sold);
    rows.push(
      `| ${candidate.id} | ${f(r.walk.arrival, 2)} | ${f(r.walk.stands, 2)} | ${f(r.walk.checkout, 2)} | ` +
        `${f(r.walk.departure, 2)} | ${dist(r.walking)} | ${dist(r.total)} | ${f(r.lotCapacity)} | ` +
        `${f(r.orders)} | ${f(r.baysUsed)} | ${f(legs.mean, 0)} / ${f(legs.weighted, 0)} / ${f(legs.max, 0)} |`,
    );
  }
  return [...rows, ''];
}

/**
 * The start loop's legs at the player's speed: tomato supply to its stand, stand to the lane-1
 * cashier spot, and back to the supply (layout 7: the first tomato plot).
 */
export function startLoop(candidate: Candidate): {
  legs: [number, number, number];
  seconds: number;
} {
  const cashier = GAME_CONFIG.cashierSpot;
  const supply = candidate.supply('tomato');
  const stand = candidate.stockSpot('tomato');
  const legs: [number, number, number] = [
    candidate.staff.length(supply, stand),
    candidate.staff.length(stand, cashier),
    candidate.staff.length(cashier, supply),
  ];
  return { legs, seconds: legs.reduce((a, b) => a + b, 0) / GAME_CONFIG.playerSpeed };
}

/** Traces each market and returns the report as Markdown. */
export function ap4aReport(
  jobs: ReadonlyArray<{ market: Ap4aMarket; mode: 'automation' | 'active' }> = [
    { market: '20', mode: 'active' },
    { market: '20', mode: 'automation' },
    { market: '60', mode: 'automation' },
    { market: '240', mode: 'automation' },
  ],
): string {
  const lines = [
    '# AP4A measurement report',
    '',
    `Speeds: shopper ${GAME_CONFIG.customerSpeed} units/s (× ${GAME_CONFIG.customerExteriorSpeedMultiplier} entering and leaving), ` +
      `player ${GAME_CONFIG.playerSpeed} units/s. Staff legs in world units.`,
    '',
  ];
  lines.push(
    '## Start loop (player, tomato → stand → lane-1 cashier → tomato)',
    '',
    '| Layout | supply → stand | stand → cashier | cashier → supply | loop seconds |',
    '|---|---:|---:|---:|---:|',
  );
  for (const candidate of [layout7(loadMarket('20')), candidateA(), candidateB()]) {
    const { legs, seconds } = startLoop(candidate);
    lines.push(`| ${candidate.id} | ${legs.map((leg) => f(leg, 0)).join(' | ')} | ${f(seconds)} |`);
  }
  lines.push('');
  for (const { market, mode } of jobs) {
    const state = loadMarket(market);
    const engine = new GameEngine(state, { economy: 'ap2' });
    const trace = traceMarket({ engine, mode });
    lines.push(...tracedSection(market, mode, trace), ...replaySection(loadMarket(market), trace));
  }
  return lines.join('\n');
}
