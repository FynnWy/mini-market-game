import type { Vec2 } from '../types';

/**
 * Layout primitives and the layout-6 (Flight Edition) store walls. What blocks walking in a
 * given state, for either layout, comes from layoutSolids() in layout.ts.
 */
/** Layout of new markets and of every engine by default; only `{ ap1: true, layout: 7 }` moves to 7. */
export const LAYOUT_VERSION = 6 as const;
export interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export const STORE_WALLS: Rect[] = [
  { left: 90, right: 2110, top: 120, bottom: 140 },
  { left: 90, right: 110, top: 130, bottom: 580 },
  { left: 90, right: 110, top: 700, bottom: 1100 },
  { left: 2090, right: 2110, top: 130, bottom: 1100 },
  { left: 100, right: 1000, top: 1090, bottom: 1110 },
  { left: 1200, right: 2100, top: 1090, bottom: 1110 },
];
export const rectangle = (point: Vec2, halfWidth: number, halfDepth: number): Rect => ({
  left: point.x - halfWidth,
  right: point.x + halfWidth,
  top: point.y - halfDepth,
  bottom: point.y + halfDepth,
});
export function crossesRect(start: Vec2, end: Vec2, rect: Rect): boolean {
  let enter = 0,
    exit = 1;
  for (const [origin, delta, low, high] of [
    [start.x, end.x - start.x, rect.left + 0.001, rect.right - 0.001],
    [start.y, end.y - start.y, rect.top + 0.001, rect.bottom - 0.001],
  ]) {
    if (Math.abs(delta) < 1e-9) {
      if (origin < low || origin > high) return false;
    } else {
      const a = (low - origin) / delta,
        b = (high - origin) / delta;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (enter >= exit) return false;
    }
  }
  return enter < exit;
}
