/**
 * AP3C-A demand probe (docs/AP3C_GROWING_DEMAND.md §2): where a shopper's time goes in an AP2
 * market, and which stage limits paid orders. Opt-in, about one minute:
 *
 *   AP3C_PROBE=1 npx vitest run tests/ap3c-demand-probe.test.ts --silent=false
 *
 * AP3C_PROBE_OUT=<file> also writes the table to that file.
 *
 * Each setup builds a market with the store levels of the AP2 automation run at that minute
 * (docs/ap2a-simulation-report.md) on the production engine, layout 7, plays two minutes to
 * settle and measures the next five, without purchases. Shelves are topped up every step unless
 * the setup uses the helpers' own supply, so demand and service are measured without stock
 * shortages. Probe only: no engine code is replaced or changed.
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEPARTMENTS, maxSpeed } from '../src/game/data/departmentEconomy';
import type { DepartmentId } from '../src/game/data/departments';
import { cartCapacity } from '../src/game/data/upgrades';
import { orderedQueue } from '../src/game/systems/CustomerSystem';
import { GameEngine } from '../src/game/systems/GameEngine';
import { itemCount } from '../src/game/systems/InventorySystem';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type { CustomerState, GameState } from '../src/game/types';
import { playAp2Market } from './sim/ap2/ap2Bot';

interface Setup {
  name: string;
  store: { cashier: number; helpers: number; carts: number; customers: number };
  quality: number;
  staff?: Partial<Record<DepartmentId, number>>;
  speed?: Partial<Record<DepartmentId, number>> | 'max';
  mode: 'automation' | 'help' | 'till';
  helperSupply?: boolean;
}

const STORE = {
  60: { cashier: 7, helpers: 6, carts: 10, customers: 12 },
  120: { cashier: 14, helpers: 9, carts: 19, customers: 19 },
  240: { cashier: 29, helpers: 15, carts: 34, customers: 30 },
  480: { cashier: 30, helpers: 20, carts: 47, customers: 30 },
} as const;
/** Sellers and speed the AP2 bot bought by eight hours; one seller at speed 1 elsewhere. */
const LATE = {
  staff: { tomato: 4, egg: 2, coffee: 3 },
  speed: { tomato: 28, egg: 12, coffee: 23 },
};
const SIX = Object.fromEntries(DEPARTMENTS.map((d) => [d.id, 6])) as Record<DepartmentId, number>;

const SETUPS: Setup[] = [
  { name: '60 min', store: STORE[60], quality: 100, mode: 'automation' },
  {
    name: '60 min, all stands at top speed',
    store: STORE[60],
    quality: 100,
    speed: 'max',
    mode: 'automation',
  },
  { name: '60 min, player helps', store: STORE[60], quality: 100, mode: 'help' },
  {
    name: '60 min, helper supply',
    store: STORE[60],
    quality: 100,
    mode: 'automation',
    helperSupply: true,
  },
  {
    name: '60 min, helper supply, player helps',
    store: STORE[60],
    quality: 100,
    mode: 'help',
    helperSupply: true,
  },
  { name: '120 min', store: STORE[120], quality: 180, mode: 'automation' },
  {
    name: '120 min, all stands at top speed',
    store: STORE[120],
    quality: 180,
    speed: 'max',
    mode: 'automation',
  },
  { name: '240 min', store: STORE[240], quality: 270, mode: 'automation' },
  {
    name: '240 min, all stands at top speed',
    store: STORE[240],
    quality: 270,
    speed: 'max',
    mode: 'automation',
  },
  { name: '480 min', store: STORE[480], quality: 360, ...LATE, mode: 'automation' },
  {
    name: '480 min, helper supply',
    store: STORE[480],
    quality: 360,
    ...LATE,
    mode: 'automation',
    helperSupply: true,
  },
  { name: '480 min, player helps', store: STORE[480], quality: 360, ...LATE, mode: 'help' },
  {
    name: '480 min, all stands at top speed',
    store: STORE[480],
    quality: 360,
    staff: LATE.staff,
    speed: 'max',
    mode: 'automation',
  },
  {
    name: '480 min, top speed, player at checkout 1',
    store: STORE[480],
    quality: 360,
    staff: LATE.staff,
    speed: 'max',
    mode: 'till',
  },
  {
    name: '480 min, six sellers, top speed',
    store: STORE[480],
    quality: 360,
    staff: SIX,
    speed: 'max',
    mode: 'automation',
  },
];

function market(setup: Setup): GameEngine {
  const engine = new GameEngine(createInitialState('ap2'), { economy: 'ap2' });
  const { state } = engine;
  for (const id of Object.keys(state.upgrades) as (keyof GameState['upgrades'])[])
    if (id !== 'brand') state.upgrades[id] = Math.max(state.upgrades[id], 1);
  Object.assign(state.upgrades, { ...setup.store, expansion: 4, secondCashier: 1 });
  state.cashier = true;
  for (const { id } of DEPARTMENTS) {
    const department = state.ap2!.departments[id];
    department.quality = setup.quality;
    department.staff = setup.staff?.[id] ?? 1;
    department.speed = setup.speed === 'max' ? maxSpeed(setup.quality) : (setup.speed?.[id] ?? 1);
  }
  applyUpgradeEffects(state);
  for (const product of state.unlockedProducts)
    state.shelves[product] = state.shelfCapacities[product];
  state.player = { x: 1100, y: 1020 };
  return engine;
}

type Phase = 'exterior' | 'toStand' | 'atStand' | 'checkout';
const SNAKE: CustomerState[] = ['MOVING_TO_CHECKOUT', 'QUEUEING', 'PAYING'];
const LANES: CustomerState[] = ['MOVING_TO_SECOND_CHECKOUT', 'SECOND_QUEUEING', 'SECOND_PAYING'];
const phase = (state: CustomerState): Phase =>
  state === 'ENTERING' || state === 'LEAVING'
    ? 'exterior'
    : state === 'MOVING_TO_SHELF'
      ? 'toStand'
      : state === 'WAITING_FOR_PRODUCT'
        ? 'atStand'
        : 'checkout';

function probe(setup: Setup) {
  const engine = market(setup);
  const { state } = engine;
  const visits = new Map<number, Record<Phase, number> & { born: number; items: number }>();
  const done: (Record<Phase, number> & { items: number })[] = [];
  const last = new Map<number, CustomerState>();
  const sample = { steps: 0, full: 0, queue: 0, idle: 0, busy1: 0, till1: 0, till2: 0 };
  let start = Infinity;
  const onStep = () => {
    if (!setup.helperSupply)
      for (const product of state.unlockedProducts)
        state.shelves[product] = state.shelfCapacities[product];
    const alive = new Set<number>();
    for (const customer of state.customers) {
      alive.add(customer.id);
      const visit = visits.get(customer.id) ?? {
        born: state.elapsed,
        items: 0,
        exterior: 0,
        toStand: 0,
        atStand: 0,
        checkout: 0,
      };
      visit[phase(customer.state)] += 50;
      if (customer.state !== 'LEAVING')
        visit.items = Math.max(visit.items, itemCount(customer.basket));
      visits.set(customer.id, visit);
    }
    for (const [id, visit] of visits)
      if (!alive.has(id)) {
        if (visit.born >= start) done.push(visit);
        visits.delete(id);
      }
    if (state.elapsed >= start) {
      for (const customer of state.customers) {
        const before = last.get(customer.id);
        // A paid order leaves from the snake (lane 1) or from a lane of its own (lanes 2–4).
        if (customer.state === 'LEAVING' && before && SNAKE.includes(before)) sample.till1++;
        if (customer.state === 'LEAVING' && before && LANES.includes(before)) sample.till2++;
      }
      const queue = orderedQueue(state);
      sample.steps++;
      sample.queue += queue.length;
      if (state.customers.length >= cartCapacity(state)) sample.full++;
      if (state.checkoutProgress > 0) sample.busy1++;
      else if (queue.length > 0) sample.idle++;
    }
    for (const customer of state.customers) last.set(customer.id, customer.state);
  };
  const play = (ms: number) =>
    playAp2Market({
      engine,
      durationMs: ms,
      mode: setup.mode,
      invest: false,
      claimGoals: false,
      onStep,
    });
  play(120_000);
  start = state.elapsed;
  const served = state.totalServed;
  const demand = { ...state.ap2!.demand };
  play(300_000);
  const arrived = state.ap2!.demand.arrived - demand.arrived;
  const missed = state.ap2!.demand.missed - demand.missed;
  const n = Math.max(1, done.length);
  const mean = (key: Phase | 'items') => done.reduce((sum, visit) => sum + visit[key], 0) / n;
  const steps = Math.max(1, sample.steps);
  return {
    name: setup.name,
    carts: cartCapacity(state),
    ordersPerMinute: (state.totalServed - served) / 5,
    itemsPerOrder: mean('items'),
    seconds: {
      exterior: mean('exterior') / 1000,
      toStand: mean('toStand') / 1000,
      atStand: mean('atStand') / 1000,
      checkout: mean('checkout') / 1000,
    },
    cartsFull: sample.full / steps,
    meanQueue: sample.queue / steps,
    till1PerMinute: sample.till1 / 5,
    till2PerMinute: sample.till2 / 5,
    till1Busy: sample.busy1 / steps,
    till1IdleWithQueue: sample.idle / steps,
    walkouts: state.totalWalkouts,
    missedShare: missed / Math.max(1, arrived + missed),
  };
}

const pct = (value: number) => `${Math.round(value * 100)} %`;

describe.skipIf(!process.env.AP3C_PROBE)('AP3C-A demand probe', () => {
  it('measures the shopper cycle and the checkout in AP2 markets', () => {
    const rows = SETUPS.map(probe);
    const lines = [
      '| Setup | Carts | Orders/min | Items/order | Cycle s: outside / to stand / at stand / checkout area | Carts full | Queue | Till 1 / 2 orders/min | Till 1 busy | Till 1 idle with a queue | Missed cars | Walkouts |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
      ...rows.map((r) => {
        const s = r.seconds;
        const cycle = s.exterior + s.toStand + s.atStand + s.checkout;
        return `| ${r.name} | ${r.carts} | ${r.ordersPerMinute.toFixed(1)} | ${r.itemsPerOrder.toFixed(1)} | ${cycle.toFixed(1)}: ${s.exterior.toFixed(1)} / ${s.toStand.toFixed(1)} / ${s.atStand.toFixed(1)} / ${s.checkout.toFixed(1)} | ${pct(r.cartsFull)} | ${r.meanQueue.toFixed(1)} | ${r.till1PerMinute.toFixed(1)} / ${r.till2PerMinute.toFixed(1)} | ${pct(r.till1Busy)} | ${pct(r.till1IdleWithQueue)} | ${pct(r.missedShare)} | ${r.walkouts} |`;
      }),
    ];
    console.log(lines.join('\n'));
    if (process.env.AP3C_PROBE_OUT) writeFileSync(process.env.AP3C_PROBE_OUT, lines.join('\n'));
    for (const row of rows) expect(row.walkouts).toBe(0);
  }, 600_000);
});
