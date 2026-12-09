import { vaultAuthorized, vaultDoorAt, vaultRestrictedAt, type VaultAccess } from '../data/office';
import { GAME_CONFIG } from '../data/gameConfig';
import { geometryKey, layoutSolids, supermarketLayout, type WalkAudience } from '../data/layout';
import { ap4DeparturePath, ap4LeaveApron } from '../data/ap4Layout';
import { crossesRect } from '../data/worldLayout';
import type { Rect } from '../data/worldLayout';
import type { CustomerData, GameState, Vec2 } from '../types';

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
type Graph = { solids: Rect[]; nodes: Vec2[]; edges: number[][] };
let topologyKey = '';
/**
 * One graph per kind of walker: shoppers and staff differ in layout 8 (the receiving room), the
 * vault's authorized visitors everywhere. Keys: `<audience>|<vault>`.
 */
const cached = new Map<string, Graph>();
/** Shoppers, thieves and police walk as customers; everyone else as staff. */
export const audienceOf = (access: VaultAccess): WalkAudience =>
  access === 'public' ? 'customers' : 'staff';
function graph(state: GameState, access: VaultAccess) {
  // Every geometry input, the layout version included: Flight and AP1 engines can share
  // this module, and a stand or wall that appears must never be missing from the graph.
  const key = geometryKey(state);
  if (key !== topologyKey) {
    cached.clear();
    topologyKey = key;
  }
  const authorized = vaultAuthorized(access);
  // Layouts 6 and 7: shoppers and staff share solids, so they share a graph.
  const audience = supermarketLayout(state) ? audienceOf(access) : 'staff';
  const cacheKey = `${audience}|${authorized}`;
  const previous = cached.get(cacheKey);
  if (previous) return previous;
  const solids = [
    ...layoutSolids(state, audience),
    ...(authorized ? [] : [vaultRestrictedAt(state)]),
  ];
  const nodes = solids
    .flatMap((r) => [
      { x: r.left - 10, y: r.top - 10 },
      { x: r.right + 10, y: r.top - 10 },
      { x: r.left - 10, y: r.bottom + 10 },
      { x: r.right + 10, y: r.bottom + 10 },
    ])
    .filter(
      (p) =>
        p.x >= GAME_CONFIG.bounds.left &&
        p.x <= GAME_CONFIG.bounds.right &&
        p.y >= GAME_CONFIG.bounds.top &&
        p.y <= GAME_CONFIG.bounds.bottom &&
        !solids.some((r) => crossesRect(p, p, r)),
    );
  const edges = nodes.map(() => [] as number[]);
  for (let a = 0; a < nodes.length; a++)
    for (let b = a + 1; b < nodes.length; b++)
      if (!solids.some((r) => crossesRect(nodes[a], nodes[b], r))) {
        edges[a].push(b);
        edges[b].push(a);
      }
  const result = { solids, nodes, edges };
  cached.set(cacheKey, result);
  return result;
}
export function canStand(state: GameState, p: Vec2, access: VaultAccess = 'public'): boolean {
  const b = GAME_CONFIG.bounds;
  return (
    p.x >= b.left &&
    p.x <= b.right &&
    p.y >= b.top &&
    p.y <= b.bottom &&
    !graph(state, access).solids.some((r) => crossesRect(p, p, r))
  );
}
export const clearWalk = (
  state: GameState,
  from: Vec2,
  to: Vec2,
  access: VaultAccess = 'public',
): boolean => !graph(state, access).solids.some((r) => crossesRect(from, to, r));

/** The closest free spot within 200 units, searched in rings of 10; null if there is none. */
export function nearestStandable(
  state: GameState,
  point: Vec2,
  access: VaultAccess = 'public',
): Vec2 | null {
  for (let radius = 10; radius <= 200; radius += 10)
    for (let i = 0; i < 16; i++) {
      const candidate = {
        x: point.x + Math.cos((i * Math.PI) / 8) * radius,
        y: point.y + Math.sin((i * Math.PI) / 8) * radius,
      };
      if (canStand(state, candidate, access)) return candidate;
    }
  return null;
}

/** A new department, stand or wall can appear on an actor or across its planned route. */
export function repairWalk(
  state: GameState,
  actor: Vec2 & { path: Vec2[] },
  access: VaultAccess = 'public',
): void {
  let changed = false;
  if (!clearWalk(state, actor, actor, access)) {
    const free = nearestStandable(state, actor, access);
    if (free) {
      Object.assign(actor, free);
      changed = true;
    }
  }
  let from: Vec2 = actor;
  for (const point of actor.path) {
    if (!clearWalk(state, from, point, access)) changed = true;
    from = point;
  }
  if (changed && actor.path.length)
    actor.path = walkRoute(state, actor, actor.path.at(-1)!, access);
}

/** Cached furniture visibility graph. A route is planned only when a destination changes. */
export function walkRoute(
  state: GameState,
  from: Vec2,
  to: Vec2,
  access: VaultAccess = 'public',
): Vec2[] {
  const g = graph(state, access);
  const clear = (a: Vec2, b: Vec2) => !g.solids.some((r) => crossesRect(a, b, r));
  if (clear(from, to)) return [{ ...to }];
  const nodes = [...g.nodes, { ...from }, { ...to }];
  const start = nodes.length - 2,
    finish = nodes.length - 1;
  const edges = g.edges.map((list) => [...list]);
  edges.push([], []);
  for (const endpoint of [start, finish])
    for (let i = 0; i < g.nodes.length; i++)
      if (clear(nodes[endpoint], nodes[i])) {
        edges[endpoint].push(i);
        edges[i].push(endpoint);
      }
  const costs = nodes.map(() => Infinity),
    previous = nodes.map(() => -1);
  const visited = new Set<number>();
  costs[start] = 0;
  while (visited.size < nodes.length) {
    let next = -1;
    for (let i = 0; i < nodes.length; i++)
      if (
        !visited.has(i) &&
        Number.isFinite(costs[i]) &&
        (next < 0 || costs[i] + distance(nodes[i], to) < costs[next] + distance(nodes[next], to))
      )
        next = i;
    if (next < 0) return []; // Never fall back to walking through a wall.
    if (next === finish) {
      const path: Vec2[] = [];
      for (let i = finish; i !== start; i = previous[i]) path.unshift({ ...nodes[i] });
      return path;
    }
    visited.add(next);
    for (const i of edges[next]) {
      const cost = costs[next] + distance(nodes[next], nodes[i]);
      if (cost < costs[i]) {
        costs[i] = cost;
        previous[i] = next;
      }
    }
  }
  return [];
}
export function exitRoute(state: GameState, from: Vec2): Vec2[] {
  return [
    ...walkRoute(state, from, GAME_CONFIG.entrance),
    { ...GAME_CONFIG.entranceOutside },
    { ...GAME_CONFIG.cartStation },
    { ...GAME_CONFIG.customerExit },
  ];
}

/**
 * A shopper's LEAVING route. Layout 8: from where it stands to the apron of the exit behind
 * `lane` (null: no purchase, the entrance), out through that door, along the sidewalk to its
 * bay's aisle head and down to its curb. Elsewhere, and for a shopper without a bay, exitRoute.
 */
export function leaveRoute(state: GameState, customer: CustomerData, lane: number | null): Vec2[] {
  if (!supermarketLayout(state) || customer.bay === undefined) return exitRoute(state, customer);
  const apron = ap4LeaveApron(lane);
  const inside = walkRoute(state, customer, apron);
  return [...(inside.length ? inside : [apron]), ...ap4DeparturePath(lane, customer.bay)];
}

/** Access remains enforced even while an authorized visitor holds the door open. */
export const vaultAccessAllows = (
  from: Vec2,
  to: Vec2,
  access: VaultAccess = 'public',
  state: Pick<GameState, 'layoutVersion'> = { layoutVersion: 6 },
): boolean => vaultAuthorized(access) || !crossesRect(from, to, vaultRestrictedAt(state));
export const clearMovement = (
  state: GameState,
  from: Vec2,
  to: Vec2,
  access: VaultAccess,
): boolean =>
  clearWalk(state, from, to, access) &&
  (state.office.doorOpen >= 0.95 || !crossesRect(from, to, vaultDoorAt(state).barrier));

/** Old saved routes must not bypass the new secure room or strand an existing visitor. */
export function secureVaultVisitors(state: GameState): void {
  for (const actor of [
    ...state.customers,
    ...state.workers,
    ...[state.security.thief, state.security.police].filter((a): a is NonNullable<typeof a> => !!a),
  ]) {
    const worker = state.workers.some((w) => w === actor);
    const access: VaultAccess = worker ? 'staff' : 'public';
    const inside = !vaultAccessAllows(actor, actor, access, state);
    const destination = actor.path.at(-1) ?? state.workers.find((w) => w === actor)?.target;
    const unsafe =
      inside ||
      actor.path.some(
        (p, i) => !vaultAccessAllows(i ? actor.path[i - 1] : actor, p, access, state),
      );
    if (!unsafe) continue;
    const door = vaultDoorAt(state);
    if (inside) Object.assign(actor, { x: door.x, y: door.y - 60 });
    actor.path = destination ? walkRoute(state, actor, destination, access) : [];
  }
}
