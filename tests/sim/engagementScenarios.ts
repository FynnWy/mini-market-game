/**
 * Controlled AP1 engagement scenarios (ENG-04): branch one saved market into variants that
 * differ in a single respect — the player's behaviour or one capacity level — and compare
 * the next minutes of real engine play. No purchases happen inside a branch.
 */
import { applyUpgradeEffects } from '../../src/game/systems/UpgradeSystem';
import { GameEngine } from '../../src/game/systems/GameEngine';
import { createInitialState } from '../../src/game/systems/SaveSystem';
import type { GameState } from '../../src/game/types';
import type { LayoutVersion } from '../../src/game/data/layout';
import {
  EngagementCollector,
  departmentAffordable,
  tomatoStandProbe,
  type EngagementSummary,
} from './engagementMetrics';
import { playMarket, type SimulationReport } from './marketBot';

export interface BranchResult {
  served: number;
  income: number;
  walkouts: number;
  summary: EngagementSummary;
}

export interface Prepared {
  state: GameState;
  report: SimulationReport;
}

/** Play a new market with the automation bot for `minutes`, then freeze it. */
export function prepareMarket(ap1: boolean, minutes: number, layout?: LayoutVersion): Prepared {
  const engine = new GameEngine(createInitialState(), { ap1, layout });
  const report = playMarket({
    durationMs: minutes * 60_000,
    engine,
    mode: 'automation',
    bottlenecks: true,
  });
  return { state: structuredClone(engine.state), report };
}

/**
 * Continue a frozen market for `minutes`. idle: the staff run the market and the player only
 * collects cash. active: the player also supplies stands and helps at the busiest station.
 */
export function runBranch(
  frozen: GameState,
  options: {
    ap1: boolean;
    policy: 'idle' | 'active';
    minutes: number;
    adjust?: (state: GameState) => void;
    /** AP1 world layout: 6 (AP1C map, the default) or 7 (compact growth). */
    layout?: LayoutVersion;
  },
): BranchResult {
  const state = structuredClone(frozen);
  options.adjust?.(state);
  const engine = new GameEngine(state, { ap1: options.ap1, layout: options.layout });
  // Thieves are random in timing relative to cash; keep branches comparable.
  engine.securityProtected = true;
  const served = state.totalServed;
  const earned = state.totalEarned;
  const walkouts = state.totalWalkouts;
  const collector = options.ap1
    ? new EngagementCollector(engine, departmentAffordable, tomatoStandProbe, true)
    : new EngagementCollector(engine);
  playMarket({
    durationMs: state.elapsed + options.minutes * 60_000,
    engine,
    mode: options.policy === 'idle' ? 'automation' : 'active',
    invest: false,
    onStep: () => collector.observe(),
  });
  return {
    served: engine.state.totalServed - served,
    income: engine.state.totalEarned - earned,
    walkouts: engine.state.totalWalkouts - walkouts,
    summary: collector.finish(),
  };
}

/** One extra level of a single capacity, granted for free to isolate its effect. */
export const CAPACITY_GRANTS: Record<string, (state: GameState) => void> = {
  'cashier +1': (state) => {
    state.upgrades.cashier += 1;
    applyUpgradeEffects(state);
  },
  'seller +1': (state) => {
    state.departments.tomato.staff += 1;
  },
  'stand speed +1': (state) => {
    state.departments.tomato.speed += 1;
  },
  'helper +1': (state) => {
    state.upgrades.helpers += 1;
    applyUpgradeEffects(state);
  },
  'egg nest +1': (state) => {
    state.upgrades.eggPlots += 1;
    applyUpgradeEffects(state);
  },
  'corn plot +1': (state) => {
    if (!state.upgrades.corn) return;
    state.upgrades.cornPlots += 1;
    applyUpgradeEffects(state);
  },
  'cart +1': (state) => {
    state.upgrades.carts += 1;
  },
  'marketing +1': (state) => {
    state.upgrades.customers += 1;
  },
};
