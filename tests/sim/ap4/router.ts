/**
 * AP4A measurement router (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §2). The engine's own rule
 * (src/game/systems/Navigation.ts) on any set of solids: nodes 10 units off every solid corner,
 * edges where a straight walk crosses no solid, shortest path. It lets the measurement tools
 * walk candidate layouts that do not exist in the engine yet; `tests/ap4a-routes.test.ts`
 * checks it against `walkRoute` on the engine's layout 7.
 */
import { crossesRect, type Rect } from '../../../src/game/data/worldLayout';
import type { Vec2 } from '../../../src/game/types';

export interface Bounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

export const pathLength = (from: Vec2, path: readonly Vec2[]): number => {
  let length = 0;
  let at = from;
  for (const point of path) {
    length += distance(at, point);
    at = point;
  }
  return length;
};

export class Router {
  private readonly nodes: Vec2[];
  private readonly edges: number[][];

  constructor(
    readonly solids: readonly Rect[],
    readonly bounds: Bounds,
  ) {
    this.nodes = solids
      .flatMap((r) => [
        { x: r.left - 10, y: r.top - 10 },
        { x: r.right + 10, y: r.top - 10 },
        { x: r.left - 10, y: r.bottom + 10 },
        { x: r.right + 10, y: r.bottom + 10 },
      ])
      .filter((p) => this.inBounds(p) && this.canStand(p));
    this.edges = this.nodes.map(() => []);
    for (let a = 0; a < this.nodes.length; a++)
      for (let b = a + 1; b < this.nodes.length; b++)
        if (this.clear(this.nodes[a], this.nodes[b])) {
          this.edges[a].push(b);
          this.edges[b].push(a);
        }
  }

  private inBounds(p: Vec2): boolean {
    const b = this.bounds;
    return p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom;
  }

  canStand(p: Vec2): boolean {
    return this.inBounds(p) && !this.solids.some((r) => crossesRect(p, p, r));
  }

  clear(a: Vec2, b: Vec2): boolean {
    return !this.solids.some((r) => crossesRect(a, b, r));
  }

  /** Waypoints after `from`, ending at `to`; null when no route exists. */
  route(from: Vec2, to: Vec2): Vec2[] | null {
    if (this.clear(from, to)) return [{ ...to }];
    const nodes = [...this.nodes, from, to];
    const start = nodes.length - 2;
    const finish = nodes.length - 1;
    const near = (index: number): number[] => {
      if (index < this.nodes.length) {
        const list = [...this.edges[index]];
        if (this.clear(nodes[index], to)) list.push(finish);
        return list;
      }
      return this.nodes.map((_, i) => i).filter((i) => this.clear(nodes[index], this.nodes[i]));
    };
    const cost = nodes.map(() => Infinity);
    const previous = nodes.map(() => -1);
    const done = new Set<number>();
    cost[start] = 0;
    for (;;) {
      let next = -1;
      for (let i = 0; i < nodes.length; i++)
        if (!done.has(i) && Number.isFinite(cost[i]) && (next < 0 || cost[i] < cost[next]))
          next = i;
      if (next < 0) return null;
      if (next === finish) break;
      done.add(next);
      for (const i of near(next)) {
        const value = cost[next] + distance(nodes[next], nodes[i]);
        if (value < cost[i]) {
          cost[i] = value;
          previous[i] = next;
        }
      }
    }
    const path: Vec2[] = [];
    for (let i = finish; i !== start; i = previous[i]) path.unshift({ ...nodes[i] });
    return path;
  }

  /** Length of the shortest walk; Infinity when there is none. */
  length(from: Vec2, to: Vec2): number {
    const path = this.route(from, to);
    return path ? pathLength(from, path) : Infinity;
  }

  /** Length through fixed waypoints, each leg routed. */
  via(points: readonly Vec2[]): number {
    let total = 0;
    for (let i = 1; i < points.length; i++) total += this.length(points[i - 1], points[i]);
    return total;
  }
}
