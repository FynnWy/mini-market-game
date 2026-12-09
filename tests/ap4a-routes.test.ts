/**
 * AP4A measurement tools (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md): fast checks that the test-only
 * router walks like the engine and that both candidate layouts are sound, walkable plans. The
 * traced comparison behind the contract's tables is opt-in:
 *
 *   AP4A_REPORT=/tmp/ap4a-report.md npx vitest run tests/ap4a-routes.test.ts
 *
 * and the plan drawings in docs/ are redrawn with AP4A_PLANS=docs.
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { layoutSolids, standSpot } from '../src/game/data/layout';
import { PRODUCTS } from '../src/game/data/products';
import { walkRoute } from '../src/game/systems/Navigation';
import {
  CORRAL,
  HALL,
  HALL_B,
  ROOM_B,
  ROOM_B_START_LEFT,
  B_PICKS,
  candidateA,
  candidateB,
  layout7,
  planProblems,
  type Candidate,
} from './sim/ap4/candidates';
import { planSvg } from './sim/ap4/planSvg';
import { ap4aReport, layout7Shelves, loadMarket, staffLegs } from './sim/ap4/report';
import { Router, distance, pathLength } from './sim/ap4/router';

const state = loadMarket('240');
const candidates: Candidate[] = [candidateA(), candidateB()];
const LANE_1 = GAME_CONFIG.queueStart;

describe('AP4A router', () => {
  it('walks layout 7 like the engine', () => {
    const router = new Router(layoutSolids(state), GAME_CONFIG.bounds);
    const inside = { x: GAME_CONFIG.entrance.x, y: 820 };
    for (const { id } of PRODUCTS) {
      const pocket = standSpot(state, id, 75);
      for (const [from, to] of [
        [inside, pocket],
        [pocket, LANE_1],
      ]) {
        const engine = pathLength(from, walkRoute(state, from, to));
        expect(router.length(from, to)).toBeCloseTo(engine, 6);
      }
    }
  });
});

describe.each(candidates.map((candidate) => [candidate.id, candidate] as const))(
  'AP4A candidate %s',
  (_id, candidate) => {
    it('is a sound plan: nothing overlaps, every bay is on free ground inside the world', () => {
      expect(planProblems(candidate)).toEqual([]);
      expect(candidate.bays).toHaveLength(GAME_CONFIG.customerMax);
    });

    it('can stand on every checkpoint: pockets, stock spots, picks, curbs, corral', () => {
      const blocked = candidate
        .checkpoints()
        .filter(
          (point) =>
            !(point.who === 'staff' ? candidate.staff : candidate.customers).canStand(point.at),
        );
      expect(blocked.map((point) => point.name)).toEqual([]);
    });

    it('lets every bay walk in and out, and every stand be reached from every other', () => {
      for (const bay of candidate.bays) {
        expect(candidate.customers.via([bay.curb, ...candidate.arrival(bay.index)])).toBeLessThan(
          Infinity,
        );
        for (const lane of [1, 2, 3, 4])
          expect(
            candidate.customers.via([LANE_1, ...candidate.departure(lane, bay.index)]),
          ).toBeLessThan(Infinity);
      }
      const pockets = PRODUCTS.map(({ id }) => ({
        x: candidate.shelves[id].x,
        y: candidate.shelves[id].y + 75,
      }));
      for (const a of pockets)
        for (const b of pockets) expect(candidate.customers.length(a, b)).toBeLessThan(Infinity);
    });

    it('keeps shoppers out of the store room and lets staff reach every stand from it', () => {
      for (const { id } of PRODUCTS) {
        expect(candidate.customers.canStand(candidate.supply(id))).toBe(false);
        expect(candidate.staff.length(candidate.supply(id), candidate.stockSpot(id))).toBeLessThan(
          Infinity,
        );
      }
    });

    it('numbers the bays outwards from the doors, so the lot grows away from the store', () => {
      const walk = candidate.bays.map(
        (bay) => bay.curb.y - bay.aisleHead.y + distance(bay.aisleHead, CORRAL),
      );
      for (let index = 1; index < walk.length; index++)
        expect(walk[index]).toBeGreaterThanOrEqual(walk[index - 1]);
    });
  },
);

describe('AP4A comparison (geometry only)', () => {
  // A one-stand visit for every bay and every stand, paid at lane 1, at the engine's speeds:
  // a cheap stand-in for the traced replay that the report runs.
  const FAST = GAME_CONFIG.customerSpeed * GAME_CONFIG.customerExteriorSpeedMultiplier;
  const SLOW = GAME_CONFIG.customerSpeed;
  const oneStand = (candidate: Candidate) => {
    const router = candidate.customers;
    const outside =
      candidate.bays.reduce(
        (sum, bay) =>
          sum +
          router.via([bay.curb, ...candidate.arrival(bay.index)]) / FAST +
          router.via([LANE_1, ...candidate.departure(1, bay.index)]) / FAST,
        0,
      ) / candidate.bays.length;
    const arrival = candidate.arrival(0);
    const inside = arrival[arrival.length - 1];
    const stands =
      PRODUCTS.reduce((sum, { id }) => {
        const pocket = { x: candidate.shelves[id].x, y: candidate.shelves[id].y + 75 };
        return sum + router.via([inside, pocket, LANE_1]) / SLOW;
      }, 0) / PRODUCTS.length;
    return { outside, stands, total: outside + stands };
  };

  it('walks a one-stand visit faster on both candidates, fastest on B', () => {
    const l7 = oneStand(layout7(state));
    const [a, b] = candidates.map(oneStand);
    expect(a.outside).toBeLessThan(l7.outside / 2);
    expect(b.outside).toBeLessThan(l7.outside / 2);
    expect(b.stands).toBeLessThan(l7.stands);
    expect(a.total).toBeLessThan(0.85 * l7.total);
    expect(b.total).toBeLessThan(a.total);
  });

  it('shortens the staff legs: supply point to stand', () => {
    const l7 = staffLegs(layout7(state)).mean;
    const [a, b] = candidates.map((candidate) => staffLegs(candidate).mean);
    expect(a).toBeLessThan(l7);
    expect(b).toBeLessThan(a);
  });

  it('keeps B compact: a smaller hall, the start products picked in the start bay', () => {
    const area = (r: { left: number; right: number; top: number; bottom: number }) =>
      (r.right - r.left) * (r.bottom - r.top);
    expect(area(HALL_B)).toBeLessThan(area(HALL));
    for (const id of ['tomato', 'tomatoPaste'] as const) {
      expect(B_PICKS[id].x).toBeGreaterThan(ROOM_B_START_LEFT);
      expect(B_PICKS[id].x).toBeLessThan(ROOM_B.right);
    }
    expect(Object.keys(layout7Shelves(state))).toHaveLength(PRODUCTS.length);
  });
});

describe.runIf(Boolean(process.env.AP4A_REPORT))('AP4A measurement report', () => {
  it('traces the fixtures and writes the report', () => {
    writeFileSync(process.env.AP4A_REPORT!, ap4aReport());
  }, 3_600_000);
});

describe.runIf(Boolean(process.env.AP4A_PLANS))('AP4A plan drawings', () => {
  it('draws both candidates', () => {
    for (const candidate of candidates)
      writeFileSync(
        `${process.env.AP4A_PLANS}/ap4a-layout-${candidate.id.toLowerCase()}.svg`,
        planSvg(candidate),
      );
  });
});
