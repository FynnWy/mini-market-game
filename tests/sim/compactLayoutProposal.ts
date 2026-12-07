/**
 * AP1D-A layout PROPOSAL (layout version 7, AP1 only). Pure data for review: nothing in the
 * engine, navigation or renderer reads this yet. After the coordinator approves the contract
 * in docs/AP1D_LAYOUT_CONTRACT.md it becomes the authoritative state-aware layout module.
 *
 * Coordinates use the existing world frame (x east, y south, 1 unit = 1 px at zoom 1).
 */
import { GAME_CONFIG } from '../../src/game/data/gameConfig';
import { OFFICE_FURNITURE, OFFICE_WALLS } from '../../src/game/data/office';
import { crossesRect, rectangle, type Rect } from '../../src/game/data/worldLayout';
import type { ProductId, Vec2 } from '../../src/game/types';

export type ZoneId = 'shop' | 'market' | 'production' | 'coffee' | 'garden' | 'dairy';

/** What a proposal stage owns; mirrors the upgrade levels that open zones and build stands. */
export interface Stage {
  name: string;
  eggs: boolean;
  corn: boolean;
  expansion: number;
  secondCashier: boolean;
  /** Products whose stand is built (buildOnPurchase products included once bought). */
  products: ProductId[];
  /** Machines built, by output product. */
  machines: ProductId[];
}

export interface Zone {
  id: ZoneId;
  title: string;
  rects: Rect[];
  /** Plain-language unlock rule, reusing existing upgrades only. */
  opensWith: string;
  open: (stage: Stage) => boolean;
}

/**
 * Store floor zones. The final store is x 100–2100, y 380–1100: the old strip y 130–380 is not
 * needed any more and stays outdoors.
 */
export const ZONES: readonly Zone[] = [
  {
    id: 'shop',
    title: 'Starter shop',
    rects: [
      { left: 1000, right: 1760, top: 760, bottom: 1100 },
      // Room for the real checkout snake: queue slots 15+ sit at y 611–725.
      { left: 1300, right: 1760, top: 580, bottom: 760 },
    ],
    opensWith: 'always open',
    open: () => true,
  },
  {
    id: 'market',
    title: 'Market aisle',
    rects: [{ left: 400, right: 1000, top: 760, bottom: 1100 }],
    opensWith: 'first chicken coop (eggPlots ≥ 1) or corn farm (corn ≥ 1)',
    open: (s) => s.eggs || s.corn,
  },
  {
    id: 'production',
    title: 'Production wing',
    rects: [{ left: 1760, right: 2100, top: 580, bottom: 1100 }],
    opensWith: 'expansion ≥ 1 (or the second checkout)',
    open: (s) => s.expansion >= 1 || s.secondCashier,
  },
  {
    id: 'coffee',
    title: 'Coffee hall',
    rects: [
      { left: 1000, right: 1300, top: 580, bottom: 760 },
      { left: 1000, right: 2100, top: 380, bottom: 580 },
    ],
    opensWith: 'expansion ≥ 2',
    open: (s) => s.expansion >= 2,
  },
  {
    id: 'garden',
    title: 'Garden hall',
    rects: [
      { left: 100, right: 400, top: 380, bottom: 1100 },
      { left: 400, right: 1000, top: 580, bottom: 760 },
    ],
    opensWith: 'expansion ≥ 3',
    open: (s) => s.expansion >= 3,
  },
  {
    id: 'dairy',
    title: 'Dairy hall',
    rects: [{ left: 400, right: 1000, top: 380, bottom: 580 }],
    opensWith: 'expansion ≥ 4',
    open: (s) => s.expansion >= 4,
  },
];

/** Openings in the outer wall. Shared zone edges have no wall at all once both are open. */
export interface Door {
  id: string;
  zone: ZoneId;
  /** Horizontal doors sit on a y line, vertical ones on an x line. */
  axis: 'horizontal' | 'vertical';
  line: number;
  from: number;
  to: number;
}

export const DOORS: readonly Door[] = [
  // Existing sliding entrance, unchanged.
  { id: 'entrance', zone: 'shop', axis: 'horizontal', line: 1100, from: 1000, to: 1200 },
  // Back door between the egg yard and the corn field.
  { id: 'marketDoor', zone: 'market', axis: 'horizontal', line: 1100, from: 600, to: 680 },
  // Loading door to the production court.
  { id: 'loadingDoor', zone: 'production', axis: 'horizontal', line: 1100, from: 1770, to: 1850 },
  // Back door to the garden court.
  { id: 'gardenDoor', zone: 'garden', axis: 'horizontal', line: 1100, from: 110, to: 190 },
  // Existing service door to the back office.
  { id: 'officeDoor', zone: 'garden', axis: 'vertical', line: 100, from: 580, to: 700 },
];

/** Shelf (stand) positions. All face south: stand spot y + 50, shopper pockets y + 75. */
export const SHELVES: Record<ProductId, Vec2> = {
  // Starter shop and market aisle.
  tomato: { x: 1200, y: 900 },
  corn: { x: 560, y: 900 },
  egg: { x: 850, y: 900 },
  // Production wing.
  tomatoPaste: { x: 1930, y: 660 },
  // Coffee hall.
  groundCoffee: { x: 1150, y: 660 },
  coffee: { x: 1150, y: 460 },
  jam: { x: 1470, y: 460 },
  strawberry: { x: 1790, y: 460 },
  // Garden hall.
  bread: { x: 250, y: 900 },
  wheat: { x: 250, y: 660 },
  grilledCorn: { x: 250, y: 460 },
  carrotJuice: { x: 560, y: 660 },
  carrot: { x: 850, y: 660 },
  // Dairy hall.
  milk: { x: 560, y: 460 },
  cheese: { x: 850, y: 460 },
};

/**
 * Farm centres (plot 0; later plots follow plotPosition's existing pattern) and machine
 * positions outdoors, in three rows: fields at y 1290 next to the promenade, machines and
 * later fields behind them.
 */
export const FARMS: Partial<Record<ProductId, Vec2>> = {
  wheat: { x: -230, y: 1290 },
  milk: { x: 100, y: 1290 },
  corn: { x: 430, y: 1290 },
  egg: { x: 770, y: 1290 },
  tomato: { x: 1100, y: 1290 },
  coffee: { x: 1150, y: 1530 },
  carrot: { x: 760, y: 1740 },
  strawberry: { x: 1840, y: 1430 },
};
export const MACHINES_AT: Partial<Record<ProductId, Vec2>> = {
  // East court, close to the loading door (no promenade east of the cart station).
  tomatoPaste: { x: 1620, y: 1210 },
  jam: { x: 1940, y: 1210 },
  groundCoffee: { x: 1490, y: 1530 },
  // West court, second row.
  bread: { x: -290, y: 1530 },
  grilledCorn: { x: 190, y: 1530 },
  cheese: { x: 610, y: 1530 },
  carrotJuice: { x: 410, y: 1690 },
};

/** Core stations of the AP1 layout (unchanged ones repeat today's coordinates). */
export const STATIONS = {
  entrance: GAME_CONFIG.entrance,
  entranceOutside: GAME_CONFIG.entranceOutside,
  cartStation: GAME_CONFIG.cartStation,
  playerStart: GAME_CONFIG.playerStart,
  checkout: GAME_CONFIG.checkout,
  cashierSpot: GAME_CONFIG.cashierSpot,
  queueStart: GAME_CONFIG.queueStart,
  storeCash: GAME_CONFIG.storeCash,
  secondCheckout: GAME_CONFIG.secondCheckout,
  secondCashierSpot: GAME_CONFIG.secondCashierSpot,
  secondQueueStart: GAME_CONFIG.secondQueueStart,
  secondCash: GAME_CONFIG.secondCash,
  serviceDoor: GAME_CONFIG.serviceDoor,
  /** Moved: the old spots lie inside the market aisle and under the tomato field. */
  trash: { x: 1430, y: 1330 },
  helperHub: { x: 1330, y: 1360 },
};

/** Purchase pads that move; all others keep today's position or follow their plot/machine. */
export const PADS = {
  cashier: { x: 1700, y: 960 },
  helper: { x: 1330, y: 1250 },
  /** In the starter shop at the wall it opens: buying the coop opens the market aisle. */
  chickenCoop: { x: 1055, y: 960 },
  secondCheckout: { x: 1830, y: 990 },
  /** Expansion pads sit on open floor at the wall of the zone they open. */
  expansion: [
    { x: 1700, y: 800 }, // → production wing (east wall of the starter shop)
    { x: 1075, y: 815 }, // → coffee hall (north wall of the starter shop)
    { x: 705, y: 805 }, // → garden hall (north wall of the market aisle)
    { x: 705, y: 620 }, // → dairy hall (north wall of the garden hall)
  ],
};

const SHELF_HALF = { x: 78, y: 44 };

/** Same plot pattern as products.ts plotPosition, around the layout's farm centre. */
export function plotPosition(id: ProductId, index: number): Vec2 {
  const farm = FARMS[id]!;
  if (id === 'carrot')
    return { x: farm.x + (index % 4) * 100 - 150, y: farm.y + Math.floor(index / 4) * 110 };
  const column = [0, -1, 1][index % 3];
  return { x: farm.x + column * 110, y: farm.y + Math.floor(index / 3) * 110 };
}
export const fieldSpot = (id: ProductId): Vec2 => {
  const plot = plotPosition(id, 0);
  return { x: plot.x, y: plot.y - 35 };
};
/** The store zone a point lies in, if any (closed or open). */
export const zoneAt = (p: Vec2): Zone | undefined =>
  ZONES.find((zone) =>
    zone.rects.some((r) => p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom),
  );
export const standSpot = (id: ProductId): Vec2 => ({ x: SHELVES[id].x, y: SHELVES[id].y + 50 });
export const machineSpot = (id: ProductId): Vec2 => ({
  x: MACHINES_AT[id]!.x,
  y: MACHINES_AT[id]!.y + 50,
});

/** Outer walls of the open floor: every zone edge that does not border another open zone. */
export function walls(stage: Stage, doorList: readonly Door[] = DOORS): Rect[] {
  const open = ZONES.filter((zone) => zone.open(stage));
  const rects = open.flatMap((zone) => zone.rects);
  const inside = (x: number, y: number) =>
    rects.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom);
  const doors = doorList.filter((door) => open.some((zone) => zone.id === door.zone));
  const result: Rect[] = [];
  const step = 10;
  // Walk each edge in 10 px cells; keep cells with floor on exactly one side.
  for (const r of rects) {
    const edges: Array<{
      axis: 'horizontal' | 'vertical';
      line: number;
      from: number;
      to: number;
    }> = [
      { axis: 'horizontal', line: r.top, from: r.left, to: r.right },
      { axis: 'horizontal', line: r.bottom, from: r.left, to: r.right },
      { axis: 'vertical', line: r.left, from: r.top, to: r.bottom },
      { axis: 'vertical', line: r.right, from: r.top, to: r.bottom },
    ];
    for (const edge of edges) {
      let start: number | null = null;
      const flush = (end: number) => {
        if (start === null) return;
        result.push(
          edge.axis === 'horizontal'
            ? { left: start - 10, right: end + 10, top: edge.line - 10, bottom: edge.line + 10 }
            : { left: edge.line - 10, right: edge.line + 10, top: start - 10, bottom: end + 10 },
        );
        start = null;
      };
      for (let at = edge.from; at < edge.to; at += step) {
        const mid = at + step / 2;
        const [a, b] =
          edge.axis === 'horizontal'
            ? [inside(mid, edge.line - 1), inside(mid, edge.line + 1)]
            : [inside(edge.line - 1, mid), inside(edge.line + 1, mid)];
        const door = doors.some(
          (d) => d.axis === edge.axis && d.line === edge.line && mid > d.from && mid < d.to,
        );
        if (a !== b && !door) start ??= at;
        else flush(at);
      }
      flush(edge.to);
    }
  }
  // Duplicate edges (the same boundary seen from one rect only) cannot occur; keep as is.
  return result;
}

/** Everything that blocks walking at a stage, built the same way as worldSolids(). */
export function solids(
  stage: Stage,
  doorList: readonly Door[] = DOORS,
  shelves: Record<ProductId, Vec2> = SHELVES,
): Rect[] {
  const list: Rect[] = [...walls(stage, doorList), ...OFFICE_WALLS, ...OFFICE_FURNITURE];
  for (const id of stage.products) list.push(rectangle(shelves[id], SHELF_HALF.x, SHELF_HALF.y));
  for (const id of stage.machines) list.push(rectangle(MACHINES_AT[id]!, 118, 36));
  for (const counter of [
    STATIONS.checkout,
    ...(stage.secondCashier ? [STATIONS.secondCheckout] : []),
  ])
    list.push({
      left: counter.x - 37,
      right: counter.x + 37,
      top: counter.y - 53,
      bottom: counter.y + 35,
    });
  list.push(rectangle(STATIONS.trash, 32, 32));
  return list;
}

/**
 * Same visibility-graph search as src/game/systems/Navigation.ts (corner nodes 10 px off each
 * solid, straight segments that cross no solid, A* by route length). Validated against the
 * engine's walkRoute on today's geometry in tests/layout-contract.test.ts.
 */
export function routeLength(blockers: readonly Rect[], from: Vec2, to: Vec2): number {
  const bounds = GAME_CONFIG.bounds;
  const clear = (a: Vec2, b: Vec2) => !blockers.some((r) => crossesRect(a, b, r));
  const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
  if (clear(from, to)) return d(from, to);
  const nodes = blockers
    .flatMap((r) => [
      { x: r.left - 10, y: r.top - 10 },
      { x: r.right + 10, y: r.top - 10 },
      { x: r.left - 10, y: r.bottom + 10 },
      { x: r.right + 10, y: r.bottom + 10 },
    ])
    .filter(
      (p) =>
        p.x >= bounds.left &&
        p.x <= bounds.right &&
        p.y >= bounds.top &&
        p.y <= bounds.bottom &&
        !blockers.some((r) => crossesRect(p, p, r)),
    );
  nodes.push({ ...from }, { ...to });
  const start = nodes.length - 2;
  const finish = nodes.length - 1;
  const cost = nodes.map(() => Infinity);
  const done = new Set<number>();
  cost[start] = 0;
  while (done.size < nodes.length) {
    let next = -1;
    for (let i = 0; i < nodes.length; i++)
      if (
        !done.has(i) &&
        Number.isFinite(cost[i]) &&
        (next < 0 || cost[i] + d(nodes[i], to) < cost[next] + d(nodes[next], to))
      )
        next = i;
    if (next < 0) return NaN;
    if (next === finish) return cost[finish];
    done.add(next);
    for (let i = 0; i < nodes.length; i++)
      if (!done.has(i) && clear(nodes[next], nodes[i])) {
        const c = cost[next] + d(nodes[next], nodes[i]);
        if (c < cost[i]) cost[i] = c;
      }
  }
  return NaN;
}
