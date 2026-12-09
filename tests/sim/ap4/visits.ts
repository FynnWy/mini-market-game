/**
 * AP4A visit and supply tracer (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §2). Runs a frozen AP3C
 * market without purchases and records, per finished visit, the time and distance of each
 * segment of the walk and the points where it changed segment, so the same visits can be
 * walked again on another layout (`replay.ts`). It also records the supply work: items sold,
 * helper time by activity and the player's walking.
 */
import { GAME_CONFIG } from '../../../src/game/data/gameConfig';
import { shelfPosition } from '../../../src/game/data/layout';
import { PRODUCTS } from '../../../src/game/data/products';
import { cartCapacity } from '../../../src/game/data/upgrades';
import type { GameEngine } from '../../../src/game/systems/GameEngine';
import { itemCount } from '../../../src/game/systems/InventorySystem';
import type { CustomerData, GameEvent, ProductId, Vec2 } from '../../../src/game/types';
import { playAp2Market } from '../ap2/ap2Bot';
import { distance } from './router';

export const SEGMENTS = [
  'approach',
  'entry',
  'standTravel',
  'standWait',
  'service',
  'toCheckout',
  'line',
  'pay',
  'exitStore',
  'cartReturn',
  'toCar',
] as const;
export type Segment = (typeof SEGMENTS)[number];
/** Segments that are walking at the shopper's own pace (not waiting, served or in line). */
export const WALKING: ReadonlySet<Segment> = new Set([
  'approach',
  'entry',
  'standTravel',
  'toCheckout',
  'exitStore',
  'cartReturn',
  'toCar',
]);

export interface VisitTrace {
  id: number;
  bay: number;
  /** Lane paid at (1: the snake). */
  lane: number;
  items: number;
  seconds: Record<Segment, number>;
  /** Distance moved in each segment. */
  walked: Record<Segment, number>;
  /** Where the shopper stood waiting at each stand, with the stand's product. */
  stands: Array<{ product: ProductId; at: Vec2 }>;
  /** Where the shopper's walk into the store ended (first step after ENTERING). */
  entered: Vec2 | null;
  /** Where the walk to checkout ended: the first step in line or paying. */
  checkout: Vec2 | null;
  /** Where the shopper started to leave (after paying). */
  left: Vec2 | null;
}

export interface SupplyTrace {
  minutes: number;
  sold: Record<ProductId, number>;
  /** Helper-seconds by activity. */
  helpers: { count: number; walking: number; acting: number; idle: number; distance: number };
  /** Items placed on stands, by actor. */
  stocked: { player: number; helpers: number };
  /** Helper stock deliveries (one unload at one stand). */
  deliveries: number;
  /** Share of the time the player walked, and walked with goods; distance walked. */
  player: { moving: number; carrying: number; distance: number };
}

export interface TraceResult {
  visits: VisitTrace[];
  supply: SupplyTrace;
  orders: number;
  arrived: number;
  missed: number;
  minutes: number;
  /** Mean visitors on the lot (bays in use) during the window. */
  baysUsed: number;
  bays: number;
}

const zero = (): Record<Segment, number> =>
  Object.fromEntries(SEGMENTS.map((segment) => [segment, 0])) as Record<Segment, number>;

const holds = (path: readonly Vec2[], point: Vec2): boolean =>
  path.some((p) => p.x === point.x && p.y === point.y);

const inStore = (p: Vec2): boolean =>
  p.y < GAME_CONFIG.storeBounds.bottom &&
  p.x > GAME_CONFIG.storeBounds.left &&
  p.x < GAME_CONFIG.storeBounds.right;

/** The segment a shopper is in this step. */
export function segmentOf(
  customer: CustomerData,
  served: ReadonlySet<number>,
  line: ReadonlySet<number>,
): Segment {
  switch (customer.state) {
    case 'ENTERING':
      return holds(customer.path, GAME_CONFIG.cartStation) ? 'approach' : 'entry';
    case 'MOVING_TO_SHELF':
      return 'standTravel';
    case 'WAITING_FOR_PRODUCT':
      return served.has(customer.id) ? 'service' : 'standWait';
    case 'MOVING_TO_CHECKOUT':
    case 'MOVING_TO_SECOND_CHECKOUT':
      return line.has(customer.id) ? 'line' : 'toCheckout';
    case 'QUEUEING':
    case 'SECOND_QUEUEING':
      return 'line';
    case 'PAYING':
    case 'SECOND_PAYING':
      return 'pay';
    case 'LEAVING':
      return inStore(customer)
        ? 'exitStore'
        : holds(customer.path, GAME_CONFIG.cartStation)
          ? 'cartReturn'
          : 'toCar';
  }
}

export interface TraceOptions {
  engine: GameEngine;
  warmMs?: number;
  measureMs?: number;
  /** Most extra time for visits that started in the window to finish. */
  graceMs?: number;
  mode?: 'automation' | 'active' | 'help';
}

export function traceMarket({
  engine,
  warmMs = 60_000,
  measureMs = 240_000,
  graceMs = 180_000,
  mode = 'automation',
}: TraceOptions): TraceResult {
  const { state } = engine;
  playAp2Market({ engine, durationMs: warmMs, mode, invest: false });
  const events: GameEvent[] = [];
  const drain = engine.drainEvents.bind(engine);
  engine.drainEvents = () => {
    const drained = drain();
    if (state.elapsed <= windowEnd) events.push(...drained);
    return drained;
  };
  const start = {
    elapsed: state.elapsed,
    served: state.totalServed,
    arrived: state.ap2!.demand.arrived,
    missed: state.ap2!.demand.missed,
    sold: { ...state.career.sold },
  };
  let windowEnd = start.elapsed + measureMs;
  const before = new Set(state.customers.map((customer) => customer.id));
  const open = new Map<number, VisitTrace & { at: Vec2; segment: Segment | null }>();
  const visits: VisitTrace[] = [];
  const helpers = { count: state.workers.length, walking: 0, acting: 0, idle: 0, distance: 0 };
  const workerAt = new Map(
    state.workers.map((worker) => [worker.id, { x: worker.x, y: worker.y }]),
  );
  const player = { moving: 0, carrying: 0, distance: 0 };
  let playerAt = { ...state.player };
  let bayTime = 0;
  let steps = 0;
  const step = 0.05;

  const onStep = () => {
    const now = state.elapsed;
    const measuring = now <= windowEnd;
    const served = engine.departments.servedShoppers();
    const line = engine.checkout.shoppersInLine();
    const present = new Set<number>();
    for (const customer of state.customers) {
      present.add(customer.id);
      let visit = open.get(customer.id);
      if (!visit) {
        // Only visits that arrive in the window, from their first step.
        if (!measuring || before.has(customer.id) || customer.state !== 'ENTERING') continue;
        visit = {
          id: customer.id,
          bay: customer.bay ?? -1,
          lane: 1,
          items: 0,
          seconds: zero(),
          walked: zero(),
          stands: [],
          entered: null,
          checkout: null,
          left: null,
          at: { ...GAME_CONFIG.customerSpawn },
          segment: null,
        };
        open.set(customer.id, visit);
      }
      const segment = segmentOf(customer, served, line);
      const previous = visit.segment;
      if (previous === 'approach' || previous === 'entry')
        if (segment !== 'approach' && segment !== 'entry') visit.entered ??= { ...visit.at };
      if (
        (segment === 'standWait' || segment === 'service') &&
        previous !== 'standWait' &&
        previous !== 'service'
      )
        visit.stands.push({
          product: customer.targetProduct,
          at: { x: customer.x, y: customer.y },
        });
      if ((segment === 'line' || segment === 'pay') && !visit.checkout)
        visit.checkout = { ...visit.at };
      if (segment === 'exitStore' || segment === 'cartReturn' || segment === 'toCar')
        visit.left ??= { ...visit.at };
      if (customer.lane) visit.lane = customer.lane;
      visit.items = Math.max(visit.items, itemCount(customer.basket));
      visit.seconds[segment] += step;
      visit.walked[segment] += distance(visit.at, customer);
      visit.at = { x: customer.x, y: customer.y };
      visit.segment = segment;
    }
    for (const [id, visit] of open)
      if (!present.has(id)) {
        // The last step's walk to customerExit happened before removal.
        visit.walked.toCar += distance(visit.at, GAME_CONFIG.customerExit);
        if (visit.left)
          visits.push({
            id: visit.id,
            bay: visit.bay,
            lane: visit.lane,
            items: visit.items,
            seconds: visit.seconds,
            walked: visit.walked,
            stands: visit.stands,
            entered: visit.entered,
            checkout: visit.checkout,
            left: visit.left,
          });
        open.delete(id);
      }
    if (!measuring) return;
    steps += 1;
    bayTime += state.customers.length;
    for (const worker of state.workers) {
      const was = workerAt.get(worker.id) ?? worker;
      const moved = distance(was, worker);
      helpers.distance += moved;
      if (moved > 0) helpers.walking += step;
      else if (worker.task !== 'idle') helpers.acting += step;
      else helpers.idle += step;
      workerAt.set(worker.id, { x: worker.x, y: worker.y });
    }
    const moved = distance(playerAt, state.player);
    player.distance += moved;
    const holding = itemCount(state.inventory);
    if (moved > 0) player.moving += step;
    if (moved > 0 && holding > 0) player.carrying += step;
    playerAt = { ...state.player };
  };

  playAp2Market({ engine, durationMs: measureMs, mode, invest: false, onStep });
  const end = {
    elapsed: state.elapsed,
    served: state.totalServed,
    arrived: state.ap2!.demand.arrived,
    missed: state.ap2!.demand.missed,
    sold: { ...state.career.sold },
  };
  windowEnd = state.elapsed;
  // Let the window's visits finish; nothing new is traced or counted.
  const graceEnd = state.elapsed + graceMs;
  while (open.size && state.elapsed < graceEnd)
    playAp2Market({ engine, durationMs: 1000, mode, invest: false, onStep });
  engine.drainEvents = drain;

  let placedByPlayer = 0;
  let placedByHelpers = 0;
  let deliveries = 0;
  for (const event of events) {
    const handoff = event.handoff;
    if (handoff?.action !== 'place' || event.type !== 'stock') continue;
    // Stands only: a helper's load into a processor is a 'place' as well.
    const shelf = shelfPosition(state, handoff.product);
    const at = handoff.station ?? event;
    if (at.x !== shelf.x || at.y !== shelf.y) continue;
    const amount = Math.abs(Number(/[0-9]+/.exec(event.text)?.[0] ?? 0));
    if (handoff.actor === 'player') placedByPlayer += amount;
    else {
      placedByHelpers += amount;
      deliveries += 1;
    }
  }
  const minutes = (end.elapsed - start.elapsed) / 60_000;
  return {
    visits,
    orders: end.served - start.served,
    arrived: end.arrived - start.arrived,
    missed: end.missed - start.missed,
    minutes,
    baysUsed: bayTime / Math.max(1, steps),
    bays: cartCapacity(state),
    supply: {
      minutes,
      sold: Object.fromEntries(
        PRODUCTS.map(({ id }) => [id, end.sold[id] - start.sold[id]]),
      ) as Record<ProductId, number>,
      helpers,
      stocked: { player: placedByPlayer, helpers: placedByHelpers },
      deliveries,
      player: {
        moving: player.moving / (minutes * 60),
        carrying: player.carrying / (minutes * 60),
        distance: player.distance,
      },
    },
  };
}
