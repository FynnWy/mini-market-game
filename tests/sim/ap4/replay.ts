/**
 * AP4A replay (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §2): the visits traced on today's market
 * (`visits.ts`) walked again on a candidate layout. Each visit keeps its bay, its stands (and
 * the pocket it stood in, relative to the stand), its lane and its waiting, service, line and
 * paying time; only the walks change. Speeds are the engine's: 3 × 110 units/s while entering
 * and leaving, 110 inside (no change of speed is proposed).
 */
import { GAME_CONFIG } from '../../../src/game/data/gameConfig';
import type { ProductId, Vec2 } from '../../../src/game/types';
import type { Candidate } from './candidates';
import type { TraceResult, VisitTrace } from './visits';

const FAST = GAME_CONFIG.customerSpeed * GAME_CONFIG.customerExteriorSpeedMultiplier;
const SLOW = GAME_CONFIG.customerSpeed;

export interface WalkSplit {
  /** Bay (or spawn) to the first step inside. */
  arrival: number;
  /** Inside to the stands. */
  stands: number;
  /** Last stand to the lane. */
  checkout: number;
  /** Lane to the car. */
  departure: number;
}

export interface ReplayedVisit {
  id: number;
  walk: WalkSplit;
  /** Seconds of walking, and of the whole visit with the traced waits. */
  walking: number;
  total: number;
}

export interface Distribution {
  mean: number;
  median: number;
  p90: number;
}

export const distribution = (values: readonly number[]): Distribution => {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  return {
    mean: values.reduce((a, b) => a + b, 0) / Math.max(1, values.length),
    median: at(0.5),
    p90: at(0.9),
  };
};

export interface ReplaySummary {
  candidate: string;
  visits: number;
  walk: Record<keyof WalkSplit, number>;
  walking: Distribution;
  total: Distribution;
  /** Orders per minute the full lot could serve at this visit time (Little's law). */
  lotCapacity: number;
  /** Cars per minute that came (parked or drove past) in the traced window. */
  offered: number;
  /** Expected orders per minute: the smaller of the two. */
  orders: number;
  /** Bays in use at that rate. */
  baysUsed: number;
  unreachable: number;
}

const waits = (visit: VisitTrace): number =>
  visit.seconds.standWait + visit.seconds.service + visit.seconds.line + visit.seconds.pay;

/** Where a traced pocket lies at the candidate's stand. */
function pocket(
  candidate: Candidate,
  from: Record<ProductId, Vec2>,
  stop: VisitTrace['stands'][number],
): Vec2 {
  const was = from[stop.product];
  const now = candidate.shelves[stop.product];
  const moved = { x: now.x + stop.at.x - was.x, y: now.y + stop.at.y - was.y };
  return candidate.customers.canStand(moved) ? moved : { x: now.x, y: now.y + 75 };
}

/** The traced point, or the nearest point a shopper can stand on (rings 10 units apart). */
function standable(candidate: Candidate, at: Vec2): Vec2 {
  const router = candidate.customers;
  if (router.canStand(at)) return at;
  for (let radius = 10; radius <= 200; radius += 10)
    for (let step = 0; step < 16; step++) {
      const angle = (step / 16) * 2 * Math.PI;
      const p = { x: at.x + radius * Math.cos(angle), y: at.y + radius * Math.sin(angle) };
      if (router.canStand(p)) return p;
    }
  return at;
}

/**
 * Seconds a traced walk to the lane took beyond the shortest route on layout 7: the snake's
 * and the lines' approach lanes (layout.ts `queueApproach`), which every candidate keeps.
 */
export function laneApproach(
  layout7: Candidate,
  shelves: Record<ProductId, Vec2>,
  visit: VisitTrace,
): number {
  if (!visit.checkout || !visit.stands.length) return 0;
  const last = pocket(layout7, shelves, visit.stands[visit.stands.length - 1]);
  return Math.max(
    0,
    visit.seconds.toCheckout - layout7.customers.length(last, visit.checkout) / SLOW,
  );
}

export function replayVisit(
  candidate: Candidate,
  shelves: Record<ProductId, Vec2>,
  visit: VisitTrace,
  approach = 0,
): ReplayedVisit | null {
  if (!visit.entered || !visit.checkout || !visit.left || !visit.stands.length) return null;
  const router = candidate.customers;
  const bay = candidate.bays[Math.max(0, Math.min(candidate.bays.length - 1, visit.bay))];
  const arrivalPoints = [bay.curb, ...candidate.arrival(bay.index)];
  const inside = arrivalPoints[arrivalPoints.length - 1];
  const stops = visit.stands.map((stop) => pocket(candidate, shelves, stop));
  const walk: WalkSplit = {
    arrival: router.via(arrivalPoints) / FAST,
    stands: router.via([inside, ...stops]) / SLOW,
    // A lane's approach point can fall under a moved stand (B's tomato stand covers layout 7's
    // lane-1 approach): the lane then starts at the nearest free point.
    checkout:
      router.length(stops[stops.length - 1], standable(candidate, visit.checkout)) / SLOW +
      approach,
    departure: router.via([visit.left, ...candidate.departure(visit.lane, bay.index)]) / FAST,
  };
  const walking = walk.arrival + walk.stands + walk.checkout + walk.departure;
  if (!Number.isFinite(walking)) return null;
  return { id: visit.id, walk, walking, total: walking + waits(visit) };
}

export function replay(
  candidate: Candidate,
  shelves: Record<ProductId, Vec2>,
  trace: TraceResult,
  layout7?: Candidate,
): ReplaySummary {
  const replayed = trace.visits
    .map((visit) =>
      replayVisit(candidate, shelves, visit, layout7 ? laneApproach(layout7, shelves, visit) : 0),
    )
    .filter((entry): entry is ReplayedVisit => entry !== null);
  const mean = (pick: (entry: ReplayedVisit) => number) =>
    replayed.reduce((total, entry) => total + pick(entry), 0) / Math.max(1, replayed.length);
  const total = distribution(replayed.map((entry) => entry.total));
  const lotCapacity = (60 * trace.bays) / total.mean;
  const offered = (trace.arrived + trace.missed) / trace.minutes;
  const orders = Math.min(lotCapacity, offered);
  return {
    candidate: candidate.id,
    visits: replayed.length,
    walk: {
      arrival: mean((entry) => entry.walk.arrival),
      stands: mean((entry) => entry.walk.stands),
      checkout: mean((entry) => entry.walk.checkout),
      departure: mean((entry) => entry.walk.departure),
    },
    walking: distribution(replayed.map((entry) => entry.walking)),
    total,
    lotCapacity,
    offered,
    orders,
    baysUsed: (orders * total.mean) / 60,
    unreachable: trace.visits.length - replayed.length,
  };
}

/** The traced walk split the same way, for the replay's check against the engine. */
export function tracedSplit(
  trace: TraceResult,
): Record<keyof WalkSplit, number> & { walking: Distribution } {
  const visits = trace.visits;
  const mean = (pick: (visit: VisitTrace) => number) =>
    visits.reduce((total, visit) => total + pick(visit), 0) / Math.max(1, visits.length);
  const walking = (visit: VisitTrace) =>
    visit.seconds.approach +
    visit.seconds.entry +
    visit.seconds.standTravel +
    visit.seconds.toCheckout +
    visit.seconds.exitStore +
    visit.seconds.cartReturn +
    visit.seconds.toCar;
  return {
    arrival: mean((visit) => visit.seconds.approach + visit.seconds.entry),
    stands: mean((visit) => visit.seconds.standTravel),
    checkout: mean((visit) => visit.seconds.toCheckout),
    departure: mean(
      (visit) => visit.seconds.exitStore + visit.seconds.cartReturn + visit.seconds.toCar,
    ),
    walking: distribution(visits.map(walking)),
  };
}
