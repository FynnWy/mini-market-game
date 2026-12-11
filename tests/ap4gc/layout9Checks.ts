/**
 * AP4G-C1 test helpers for layout 9: every reachable purchase state, a figure-width reachability
 * grid and the narrow-gap measure of AP4G-A.
 */
import { AP4_LISTING_UPGRADES } from '../../src/game/data/ap4Layout';
import { AP3C_CURVES } from '../../src/game/data/demandEconomy';
import { PRODUCTS } from '../../src/game/data/products';
import { upgradeById } from '../../src/game/data/upgrades';
import { crossesRect, type Rect } from '../../src/game/data/worldLayout';
import { createInitialState } from '../../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../../src/game/systems/UpgradeSystem';
import type { GameState, UpgradeId, Vec2 } from '../../src/game/types';

/** AP4G-B figures span 0.46 m: a walker needs about 50 units. */
export const FIGURE = 50;

export interface Purchases {
  expansion: number;
  listings: UpgradeId[];
  secondCashier: boolean;
  /** The annex: bought (AP4G-C2) or granted to an existing office (AP4G-C3), any expansion. */
  office: boolean;
  /** AP2 checkout lanes 3 and 4. */
  lanes: number;
  /** Carts beyond the first snake block before expansion 1. */
  longQueue: boolean;
}

const listingAllowed = (id: UpgradeId, expansion: number, owned: readonly UpgradeId[]) => {
  const product = PRODUCTS.find((entry) => entry.unlockUpgrade === id);
  if (product && product.area > expansion) return false;
  return Object.entries(upgradeById(id).requires ?? {}).every(([need, level]) =>
    need === 'expansion' ? expansion >= level : owned.includes(need as UpgradeId),
  );
};

/**
 * Every set of purchases a market can own, whatever the order it bought them in: geometry is a
 * function of what is owned (modules never close), so this covers every legal purchase order.
 * Listings follow the upgrades' requirements; the second checkout needs the cashier (always
 * buyable); the annex is free at any expansion (grandfathered offices); lanes 3 and 4 need the
 * second checkout and expansion 4.
 */
export function allPurchaseSets(): Purchases[] {
  const result: Purchases[] = [];
  for (let expansion = 0; expansion <= 4; expansion++) {
    const sets: UpgradeId[][] = [[]];
    // Prerequisites come first in this order, so one pass builds every closed set.
    for (const id of AP4_LISTING_UPGRADES) {
      const next: UpgradeId[][] = [];
      for (const set of sets) {
        next.push(set);
        if (listingAllowed(id, expansion, set)) next.push([...set, id]);
      }
      sets.splice(0, sets.length, ...next);
    }
    for (const listings of sets)
      for (const secondCashier of [false, true])
        for (const office of [false, true])
          for (const lanes of secondCashier && expansion >= 4 ? [0, 1, 2] : [0])
            for (const longQueue of expansion === 0 ? [false, true] : [false])
              result.push({ expansion, listings, secondCashier, office, lanes, longQueue });
  }
  return result;
}

/**
 * Every single purchase a market owning `p` can make next, as the purchases it then owns: an
 * expansion, a listing its requirements allow, the second checkout, the annex, a checkout lane,
 * or (before expansion 1) carts past the first snake block.
 */
export function nextPurchases(p: Purchases): Array<{ what: string; next: Purchases }> {
  const result: Array<{ what: string; next: Purchases }> = [];
  if (p.expansion < 4)
    result.push({
      what: 'expansion',
      next: { ...p, expansion: p.expansion + 1, longQueue: false },
    });
  for (const id of AP4_LISTING_UPGRADES)
    if (!p.listings.includes(id) && listingAllowed(id, p.expansion, p.listings))
      result.push({ what: id, next: { ...p, listings: [...p.listings, id] } });
  if (!p.secondCashier) result.push({ what: 'secondCashier', next: { ...p, secondCashier: true } });
  if (!p.office) result.push({ what: 'office', next: { ...p, office: true } });
  if (p.secondCashier && p.expansion >= 4 && p.lanes < 2)
    result.push({ what: `lane ${p.lanes + 3}`, next: { ...p, lanes: p.lanes + 1 } });
  if (p.expansion === 0 && !p.longQueue)
    result.push({ what: 'carts', next: { ...p, longQueue: true } });
  return result;
}

const BASE = (() => {
  const state = createInitialState('ap4');
  state.layoutVersion = 9;
  return state;
})();

/** A layout-9 AP4 market that owns exactly these purchases. */
export function stateOf(purchases: Purchases): GameState {
  const state = structuredClone(BASE);
  state.upgrades.expansion = purchases.expansion;
  for (const id of purchases.listings) state.upgrades[id] = 1;
  state.upgrades.cashier = 1;
  state.upgrades.secondCashier = purchases.secondCashier ? 1 : 0;
  if (purchases.office) state.officeAnnex = { source: 'grant', paid: 0, at: 0 };
  state.upgrades.carts = purchases.longQueue
    ? AP3C_CURVES.bays.start === 8
      ? 8
      : 16 - AP3C_CURVES.bays.start
    : 0;
  state.ap2!.checkoutLanes = purchases.lanes;
  applyUpgradeEffects(state);
  return state;
}

// ---------------------------------------------------------------------------------------------
// Figure-width reachability on a 2-unit grid.

const GRID = { left: 200, right: 2100, top: 140, bottom: 1170, cell: 2 } as const;
const COLUMNS = (GRID.right - GRID.left) / GRID.cell;
const ROWS = (GRID.bottom - GRID.top) / GRID.cell;
/**
 * Half a figure: a cell is free when its centre stays this far from every solid. Cell centres
 * lie on odd coordinates, so every passage of 50 keeps a free cell (50 − 2 × 23.75 > 2).
 */
export const HALF_FIGURE = 23.75;

const centreX = (i: number) => GRID.left + i * GRID.cell + GRID.cell / 2;
const centreY = (j: number) => GRID.top + j * GRID.cell + GRID.cell / 2;
const columnOf = (x: number) => Math.floor((x - GRID.left) / GRID.cell);
const rowOf = (y: number) => Math.floor((y - GRID.top) / GRID.cell);

export interface Reach {
  /** A reached cell within `tolerance` of the point (with a clear line to it). */
  reaches(point: Vec2, tolerance?: number): boolean;
  free(point: Vec2): boolean;
}

/**
 * Cells a figure can stand on: inside `floor` and at least HALF_FIGURE from every solid, flood
 * filled from `start`. A target counts as reached when a reached cell lies within `tolerance`
 * of it (a stand's service spot lies closer to its counter than half a figure).
 */
export function reachGrid(
  floor: readonly Rect[],
  solids: readonly Rect[],
  start: Vec2,
  half: number = HALF_FIGURE,
): Reach {
  const blocked = new Uint8Array(COLUMNS * ROWS).fill(1);
  const mark = (r: Rect, value: 0 | 1, grow: number) => {
    const i0 = Math.max(0, columnOf(r.left - grow) - 1);
    const i1 = Math.min(COLUMNS - 1, columnOf(r.right + grow) + 1);
    const j0 = Math.max(0, rowOf(r.top - grow) - 1);
    const j1 = Math.min(ROWS - 1, rowOf(r.bottom + grow) + 1);
    for (let j = j0; j <= j1; j++) {
      const y = centreY(j);
      for (let i = i0; i <= i1; i++) {
        const x = centreX(i);
        if (grow === 0) {
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
            blocked[j * COLUMNS + i] = value;
        } else {
          const dx = Math.max(r.left - x, 0, x - r.right);
          const dy = Math.max(r.top - y, 0, y - r.bottom);
          if (dx * dx + dy * dy < grow * grow) blocked[j * COLUMNS + i] = value;
        }
      }
    }
  };
  // Floor is inclusive (cells on the line between two floor rects are floor); solids are grown
  // round, like a figure turning a corner.
  for (const r of floor) mark(r, 0, 0);
  for (const r of solids) mark(r, 1, half);
  const reached = new Uint8Array(COLUMNS * ROWS);
  const nearestFree = (p: Vec2, radius: number): number | null => {
    let best: number | null = null;
    let bestD = Infinity;
    const i0 = columnOf(p.x - radius);
    const j0 = rowOf(p.y - radius);
    for (let j = Math.max(0, j0); j <= Math.min(ROWS - 1, rowOf(p.y + radius)); j++)
      for (let i = Math.max(0, i0); i <= Math.min(COLUMNS - 1, columnOf(p.x + radius)); i++) {
        if (blocked[j * COLUMNS + i]) continue;
        const d = Math.hypot(centreX(i) - p.x, centreY(j) - p.y);
        if (d < bestD && d <= radius) {
          bestD = d;
          best = j * COLUMNS + i;
        }
      }
    return best;
  };
  const first = nearestFree(start, 30);
  if (first !== null) {
    const queue = new Int32Array(COLUMNS * ROWS);
    let head = 0;
    let tail = 0;
    queue[tail++] = first;
    reached[first] = 1;
    while (head < tail) {
      const cell = queue[head++];
      const i = cell % COLUMNS;
      const j = (cell - i) / COLUMNS;
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= COLUMNS || nj >= ROWS) continue;
        const next = nj * COLUMNS + ni;
        if (blocked[next] || reached[next]) continue;
        reached[next] = 1;
        queue[tail++] = next;
      }
    }
  }
  return {
    reaches(point, tolerance = 2) {
      for (
        let j = Math.max(0, rowOf(point.y - tolerance));
        j <= Math.min(ROWS - 1, rowOf(point.y + tolerance));
        j++
      )
        for (
          let i = Math.max(0, columnOf(point.x - tolerance));
          i <= Math.min(COLUMNS - 1, columnOf(point.x + tolerance));
          i++
        ) {
          if (!reached[j * COLUMNS + i]) continue;
          const cell = { x: centreX(i), y: centreY(j) };
          if (Math.hypot(cell.x - point.x, cell.y - point.y) > tolerance) continue;
          if (!solids.some((r) => crossesRect(cell, point, r))) return true;
        }
      return false;
    },
    free(point) {
      const i = columnOf(point.x);
      const j = rowOf(point.y);
      return i >= 0 && j >= 0 && i < COLUMNS && j < ROWS && !blocked[j * COLUMNS + i];
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Narrow gaps (AP4G-A): passages narrower than a figure between two solids.

export interface Gap {
  gap: Rect;
  width: number;
}
export function narrowGaps(solids: readonly Rect[]): Gap[] {
  const gaps: Gap[] = [];
  for (let i = 0; i < solids.length; i++)
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i];
      const b = solids[j];
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (overlapX >= 10) {
        const [upper, lower] =
          a.bottom <= b.top ? [a, b] : b.bottom <= a.top ? [b, a] : [null, null];
        if (upper && lower) {
          const width = lower.top - upper.bottom;
          if (width > 0 && width < FIGURE)
            gaps.push({
              gap: {
                left: Math.max(a.left, b.left),
                right: Math.min(a.right, b.right),
                top: upper.bottom,
                bottom: lower.top,
              },
              width,
            });
        }
      }
      if (overlapY >= 10) {
        const [west, east] = a.right <= b.left ? [a, b] : b.right <= a.left ? [b, a] : [null, null];
        if (west && east) {
          const width = east.left - west.right;
          if (width > 0 && width < FIGURE)
            gaps.push({
              gap: {
                left: west.right,
                right: east.left,
                top: Math.max(a.top, b.top),
                bottom: Math.min(a.bottom, b.bottom),
              },
              width,
            });
        }
      }
    }
  return gaps;
}
/** The narrowest gap a path passes through, or null. */
export function narrowestOn(path: readonly Vec2[], gaps: readonly Gap[]): number | null {
  let narrowest: number | null = null;
  for (let i = 1; i < path.length; i++)
    for (const { gap, width } of gaps)
      if (crossesRect(path[i - 1], path[i], gap) && (narrowest === null || width < narrowest))
        narrowest = width;
  return narrowest;
}

/** Shortest distance from point p to segment a–b. */
export function segmentDistance(a: Vec2, b: Vec2, p: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
}
export const pathLength = (from: Vec2, path: readonly Vec2[]): number => {
  let total = 0;
  let at = from;
  for (const point of path) {
    total += Math.hypot(point.x - at.x, point.y - at.y);
    at = point;
  }
  return total;
};
export const square = (at: Vec2, half: number): Rect => ({
  left: at.x - half,
  right: at.x + half,
  top: at.y - half,
  bottom: at.y + half,
});
