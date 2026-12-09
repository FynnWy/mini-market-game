/**
 * AP4A candidate layouts (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §1). Test data only: the
 * measurement tools walk them with the engine's routing rule (`router.ts`); nothing here is
 * read by the game. Coordinates are world units, like src/game/data/layout.ts; the final stage
 * (every zone, stand and lane open) is what the replay walks.
 *
 * - `L7`: today's AP3C market (layout 7 with the west parking lot), built from the engine.
 * - `A` "Front lot": the layout-7 hall and checkout kept; farms and processors replaced by a
 *   broad ground lot in front, a cart corral at the doors, exits behind the lanes and a
 *   staff-only store room behind the starter shop.
 * - `B` "Compact hall": as A outside, inside the departments regrouped into a compact block
 *   between the doors and the lanes, with a receiving room along the back wall.
 */
import { GAME_CONFIG } from '../../../src/game/data/gameConfig';
import {
  CHECKOUT_LANES,
  COMPACT_SHELVES,
  layoutSolids,
  machineLoadingSpot,
  plotAt,
  shelfPosition,
  standSpot,
} from '../../../src/game/data/layout';
import { MACHINES } from '../../../src/game/data/machines';
import { OFFICE_FURNITURE, OFFICE_WALLS } from '../../../src/game/data/office';
import { PRODUCTS, plotCount } from '../../../src/game/data/products';
import { rectangle, type Rect } from '../../../src/game/data/worldLayout';
import type { GameState, ProductId, Vec2 } from '../../../src/game/types';
import { Router } from './router';

export type CandidateId = 'L7' | 'A' | 'B';

export interface Door {
  axis: 'horizontal' | 'vertical';
  line: number;
  from: number;
  to: number;
}

export interface LotBay {
  index: number;
  /** Bay centre. */
  x: number;
  y: number;
  /** Where the shopper gets out: the aisle beside the bay. */
  curb: Vec2;
  /** Where the bay's aisle meets the sidewalk. */
  aisleHead: Vec2;
}

export interface Candidate {
  id: CandidateId;
  name: string;
  /** Stand centres; every stand faces south (stand spot y + 50, pockets from y + 75). */
  shelves: Readonly<Record<ProductId, Vec2>>;
  /** Shoppers: the store room is closed to them. */
  customers: Router;
  /** Player and helpers: store-room doors open. */
  staff: Router;
  bays: readonly LotBay[];
  /** ENTERING waypoints after the bay (or the spawn point): each leg is routed. */
  arrival: (bay: number) => Vec2[];
  /** LEAVING waypoints from the lane's paying spot: each leg is routed. */
  departure: (lane: number, bay: number) => Vec2[];
  /** Where staff pick up each product (store room) or its farm/processor (L7). */
  supply: (product: ProductId) => Vec2;
  /** Where staff stand to fill a stand. */
  stockSpot: (product: ProductId) => Vec2;
  /** Every point that has to be walkable, by name. */
  checkpoints: () => Array<{ name: string; at: Vec2; who: 'customers' | 'staff' }>;
  /** Front-lot candidates: the outline, the store room and every placed object by name. */
  plan?: {
    hall: { left: number; right: number; top: number; bottom: number };
    room: Rect;
    walls: readonly Rect[];
    fixtures: ReadonlyArray<{ name: string; rect: Rect }>;
  };
}

const overlaps = (a: Rect, b: Rect): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** A parked car's footprint in a bay (MAP-07). */
export const bayRect = (bay: LotBay): Rect => rectangle(bay, 50, 25);

/**
 * Geometry faults of a front-lot plan (MAP-09): objects overlapping each other or a wall, stands
 * outside the hall, bays outside the world or on any solid, the sidewalk or the hall.
 */
export function planProblems(candidate: Candidate): string[] {
  const plan = candidate.plan;
  if (!plan) return [];
  const problems: string[] = [];
  const inside = (r: Rect) =>
    r.left >= plan.hall.left + WALL &&
    r.right <= plan.hall.right - WALL &&
    r.top >= plan.hall.top + WALL &&
    r.bottom <= plan.hall.bottom - WALL;
  plan.fixtures.forEach((a, index) => {
    if (!inside(a.rect)) problems.push(`${a.name} outside the hall`);
    for (const wall of plan.walls) if (overlaps(a.rect, wall)) problems.push(`${a.name} in a wall`);
    for (const b of plan.fixtures.slice(index + 1))
      if (overlaps(a.rect, b.rect)) problems.push(`${a.name} overlaps ${b.name}`);
    if (!a.name.startsWith('rack') && overlaps(a.rect, plan.room))
      problems.push(`${a.name} in the store room`);
  });
  const front = { left: -Infinity, right: Infinity, top: -Infinity, bottom: LOT_TOP };
  for (const bay of candidate.bays) {
    const r = bayRect(bay);
    const b = GAME_CONFIG.bounds;
    if (r.left < b.left || r.right > b.right || r.top < b.top || r.bottom > b.bottom)
      problems.push(`bay ${bay.index} outside the world`);
    if (overlaps(r, front)) problems.push(`bay ${bay.index} on the sidewalk or hall`);
    for (const solid of candidate.customers.solids)
      if (overlaps(r, solid)) problems.push(`bay ${bay.index} on a solid`);
  }
  return problems;
}

const WALL = 10;
/** A rectangular hall's outer walls (20 units thick, centred on the outline) less its doors. */
export function hallWalls(
  hall: { left: number; right: number; top: number; bottom: number },
  doors: readonly Door[],
): Rect[] {
  const sides: Door[] = [
    { axis: 'horizontal', line: hall.top, from: hall.left, to: hall.right },
    { axis: 'horizontal', line: hall.bottom, from: hall.left, to: hall.right },
    { axis: 'vertical', line: hall.left, from: hall.top, to: hall.bottom },
    { axis: 'vertical', line: hall.right, from: hall.top, to: hall.bottom },
  ];
  const walls: Rect[] = [];
  for (const side of sides) {
    const gaps = doors
      .filter((door) => door.axis === side.axis && door.line === side.line)
      .sort((a, b) => a.from - b.from);
    let start = side.from;
    for (const gap of [...gaps, { from: side.to, to: side.to }]) {
      if (gap.from > start)
        walls.push(
          side.axis === 'horizontal'
            ? {
                left: start - WALL,
                right: gap.from + WALL,
                top: side.line - WALL,
                bottom: side.line + WALL,
              }
            : {
                left: side.line - WALL,
                right: side.line + WALL,
                top: start - WALL,
                bottom: gap.from + WALL,
              },
        );
      start = gap.to;
    }
  }
  return walls;
}

const SHELF = (at: Vec2): Rect => rectangle(at, 78, 44);
const COUNTER = (at: Vec2): Rect => ({
  left: at.x - 37,
  right: at.x + 37,
  top: at.y - 53,
  bottom: at.y + 35,
});

/**
 * A front lot of `modules` double rows running south from the sidewalk, `depth` bays per row,
 * each module two rows of bays facing a 120-unit aisle. Bays are numbered by their walk to
 * `door`: bay 0 is the nearest, so the lot fills from the doors outwards and grows outwards.
 */
export function frontLot(options: {
  left: number;
  top: number;
  modules: number;
  depth: number;
  sidewalkY: number;
  door: Vec2;
  count?: number;
}): LotBay[] {
  const bay = { width: 50, depth: 100 };
  const aisle = 120;
  const spots: Omit<LotBay, 'index'>[] = [];
  for (let module = 0; module < options.modules; module++) {
    const aisleX = options.left + module * (2 * bay.depth + aisle) + bay.depth + aisle / 2;
    for (const side of [-1, 1] as const)
      for (let row = 0; row < options.depth; row++) {
        const y = options.top + bay.width / 2 + row * bay.width;
        spots.push({
          x: aisleX + side * (aisle / 2 + bay.depth / 2),
          y,
          curb: { x: aisleX + side * 45, y },
          aisleHead: { x: aisleX + side * 45, y: options.sidewalkY },
        });
      }
  }
  const walk = (spot: Omit<LotBay, 'index'>) =>
    spot.curb.y -
    options.sidewalkY +
    Math.hypot(spot.aisleHead.x - options.door.x, spot.aisleHead.y - options.door.y);
  return spots
    .sort((a, b) => walk(a) - walk(b) || a.x - b.x)
    .slice(0, options.count ?? GAME_CONFIG.customerMax)
    .map((spot, index) => ({ index, ...spot }));
}

const BOUNDS = GAME_CONFIG.bounds;

// ---------------------------------------------------------------------------------------------
// L7: the engine's own final layout-7 market with the AP3C west lot.

export function layout7(state: GameState): Candidate {
  const solids = layoutSolids(state);
  const router = new Router(solids, BOUNDS);
  const shelves = Object.fromEntries(
    PRODUCTS.map(({ id }) => [id, shelfPosition(state, id)]),
  ) as Record<ProductId, Vec2>;
  // The AP3C shopper appears at the promenade point by the lot, whatever the bay.
  const spawn = { ...GAME_CONFIG.customerSpawn };
  const bays = Array.from({ length: GAME_CONFIG.customerMax }, (_, index) => ({
    index,
    x: spawn.x,
    y: spawn.y,
    curb: spawn,
    aisleHead: spawn,
  }));
  return {
    id: 'L7',
    name: 'AP3C today (layout 7, west lot)',
    shelves,
    customers: router,
    staff: new Router(solids, BOUNDS),
    bays,
    arrival: () => [
      { ...GAME_CONFIG.cartStation },
      { ...GAME_CONFIG.entranceOutside },
      { ...GAME_CONFIG.entrance },
      { x: GAME_CONFIG.entrance.x, y: 820 },
    ],
    departure: () => [
      { ...GAME_CONFIG.entrance },
      { ...GAME_CONFIG.entranceOutside },
      { ...GAME_CONFIG.cartStation },
      { ...GAME_CONFIG.customerExit },
    ],
    supply: (product) => {
      const machine = MACHINES.find((entry) => entry.output === product);
      if (machine) return machineLoadingSpot(state, machine);
      const plots = Math.max(1, plotCount(state, product));
      return plotAt(state, product, Math.floor((plots - 1) / 2));
    },
    stockSpot: (product) => standSpot(state, product, 65),
    checkpoints: () => [],
  };
}

// ---------------------------------------------------------------------------------------------
// Shared by A and B: the hall's outline and checkout stay; the farms and processors go.

/** The final hall, as layout 7: x 100–2100, y 380–1100. */
export const HALL = { left: 100, right: 2100, top: 380, bottom: 1100 } as const;
/** Sidewalk along the front: shoppers walk its middle line. */
export const SIDEWALK_Y = 1135;
/** Lot from the sidewalk to y 1510: four modules of 2 × 7 bays (56 places, 50 used). */
export const LOT_TOP = 1160;
export const ENTRANCE: Door = { axis: 'horizontal', line: HALL.bottom, from: 1000, to: 1200 };
/** Exits right behind the lanes: west (lanes 1 and 4) and east (lanes 2 and 3). */
export const EXIT_WEST: Door = { axis: 'horizontal', line: HALL.bottom, from: 1260, to: 1340 };
export const EXIT_EAST: Door = { axis: 'horizontal', line: HALL.bottom, from: 1810, to: 1870 };
export const CORRAL: Vec2 = { x: 1230, y: SIDEWALK_Y };
const doorCentre = (door: Door): Vec2 =>
  door.axis === 'horizontal'
    ? { x: (door.from + door.to) / 2, y: door.line }
    : { x: door.line, y: (door.from + door.to) / 2 };
/** Office door to the hall (the AP3C service door). */
const OFFICE_DOOR: Door = { axis: 'vertical', line: HALL.left, from: 580, to: 700 };

function lanes(): Rect[] {
  return CHECKOUT_LANES.map((lane) => COUNTER(lane.counter));
}

function exitFor(lane: number): Door {
  return lane === 1 || lane === 4 ? EXIT_WEST : EXIT_EAST;
}

export function frontLotCandidate(options: {
  id: CandidateId;
  name: string;
  shelves: Record<ProductId, Vec2>;
  room: { rect: Rect; doors: readonly Door[]; picks: Readonly<Record<ProductId, Vec2>> };
  lot: { left: number; modules: number; depth: number };
  inside: Vec2;
  extraDoors?: readonly Door[];
  /** Further solids, for shoppers and staff (B's bake station), by name. */
  fixtures?: ReadonlyArray<{ name: string; rect: Rect }>;
  /** Solids inside the store room (racks): staff only, the room is closed to shoppers. */
  racks?: readonly Rect[];
  /** The final hall; its west wall keeps the office's service door. Default: layout 7's. */
  hall?: { left: number; right: number; top: number; bottom: number };
}): Candidate {
  const hall = options.hall ?? HALL;
  // A narrower hall takes the office along: the whole office moves east with the west wall,
  // so the walk from the service door to every office station stays the same.
  const officeShift = hall.left - HALL.left;
  const shift = (rect: Rect): Rect => ({
    ...rect,
    left: rect.left + officeShift,
    right: rect.right + officeShift,
  });
  const doors = [
    ENTRANCE,
    EXIT_WEST,
    EXIT_EAST,
    { ...OFFICE_DOOR, line: hall.left },
    ...(options.extraDoors ?? []),
  ];
  const base: Rect[] = [
    ...hallWalls(hall, doors),
    ...OFFICE_WALLS.map(shift),
    ...OFFICE_FURNITURE.map(shift),
    ...PRODUCTS.map(({ id }) => SHELF(options.shelves[id])),
    ...lanes(),
    rectangle(GAME_CONFIG.driveThroughWindow, 36, 45),
    ...(options.fixtures ?? []).map((fixture) => fixture.rect),
  ];
  const room = options.room;
  const customers = new Router([...base, room.rect], BOUNDS);
  const staff = new Router(
    [...base, ...hallWalls(room.rect, room.doors), ...(options.racks ?? [])],
    BOUNDS,
  );
  const bays = frontLot({
    left: options.lot.left,
    top: LOT_TOP,
    modules: options.lot.modules,
    depth: options.lot.depth,
    sidewalkY: SIDEWALK_Y,
    door: CORRAL,
  });
  const outside = (door: Door): Vec2 => ({ x: doorCentre(door).x, y: SIDEWALK_Y });
  return {
    id: options.id,
    name: options.name,
    shelves: options.shelves,
    customers,
    staff,
    bays,
    arrival: (bay) => [
      bays[bay].aisleHead,
      CORRAL,
      outside(ENTRANCE),
      doorCentre(ENTRANCE),
      options.inside,
    ],
    departure: (lane, bay) => {
      const exit = exitFor(lane);
      return [
        { x: doorCentre(exit).x, y: HALL.bottom - 25 },
        doorCentre(exit),
        outside(exit),
        bays[bay].aisleHead,
        bays[bay].curb,
      ];
    },
    supply: (product) => room.picks[product],
    stockSpot: (product) => ({ x: options.shelves[product].x, y: options.shelves[product].y + 65 }),
    plan: {
      hall,
      room: room.rect,
      walls: hallWalls(hall, doors),
      fixtures: [
        ...PRODUCTS.map(({ id }) => ({ name: `${id} stand`, rect: SHELF(options.shelves[id]) })),
        ...CHECKOUT_LANES.map((lane) => ({ name: `lane ${lane.id}`, rect: COUNTER(lane.counter) })),
        ...(options.fixtures ?? []),
        ...(options.racks ?? []).map((rect, index) => ({ name: `rack ${index}`, rect })),
      ],
    },
    checkpoints: () => [
      ...PRODUCTS.flatMap(({ id }) => [
        {
          name: `${id} pocket`,
          at: { x: options.shelves[id].x, y: options.shelves[id].y + 75 },
          who: 'customers' as const,
        },
        {
          name: `${id} stock spot`,
          at: { x: options.shelves[id].x, y: options.shelves[id].y + 65 },
          who: 'staff' as const,
        },
        { name: `${id} pick`, at: room.picks[id], who: 'staff' as const },
      ]),
      ...bays.map((bay) => ({
        name: `bay ${bay.index} curb`,
        at: bay.curb,
        who: 'customers' as const,
      })),
      { name: 'corral', at: CORRAL, who: 'customers' },
      { name: 'inside', at: options.inside, who: 'customers' },
    ],
  };
}

// ---------------------------------------------------------------------------------------------
// A: front lot, layout-7 hall kept, store room behind the starter shop.

/**
 * A's pallet places: a 5 × 3 grid, 55 apart, from (1040, 615). Chosen like B's to minimise the
 * sales-weighted walk on the traced four-hour market, with tomato by the south door.
 */
export const A_PICKS: Readonly<Record<ProductId, Vec2>> = {
  tomato: { x: 1150, y: 725 },
  egg: { x: 1205, y: 725 },
  corn: { x: 1095, y: 725 },
  tomatoPaste: { x: 1260, y: 725 },
  coffee: { x: 1150, y: 615 },
  groundCoffee: { x: 1205, y: 615 },
  carrot: { x: 1040, y: 670 },
  milk: { x: 1040, y: 615 },
  cheese: { x: 1205, y: 670 },
  grilledCorn: { x: 1095, y: 615 },
  strawberry: { x: 1260, y: 670 },
  jam: { x: 1260, y: 615 },
  wheat: { x: 1150, y: 670 },
  bread: { x: 1040, y: 725 },
  carrotJuice: { x: 1095, y: 670 },
};
/** Staff-only store room in the middle of the hall, behind the starter shop's tomato stand. */
export const ROOM_A: Rect = { left: 1000, right: 1300, top: 580, bottom: 760 };
export function candidateA(): Candidate {
  const shelves: Record<ProductId, Vec2> = {
    ...COMPACT_SHELVES,
    // The layout-7 coffee-bag stand stands where the store room goes: it moves next to the
    // coffee stand in the coffee hall's row, and the berry pair moves one place east.
    groundCoffee: { x: 1440, y: 460 },
    jam: { x: 1730, y: 460 },
    strawberry: { x: 1960, y: 460 },
  };
  return frontLotCandidate({
    id: 'A',
    name: 'Front lot, layout-7 hall, central store room',
    shelves,
    room: {
      rect: ROOM_A,
      doors: [
        { axis: 'horizontal', line: ROOM_A.bottom, from: 1110, to: 1190 },
        { axis: 'horizontal', line: ROOM_A.top, from: 1110, to: 1190 },
        { axis: 'vertical', line: ROOM_A.left, from: 630, to: 710 },
      ],
      picks: A_PICKS,
    },
    lot: { left: 600, modules: 4, depth: 7 },
    inside: { x: 1100, y: 820 },
  });
}

// ---------------------------------------------------------------------------------------------
// B: front lot, compact department block, receiving along the back wall.

/** Final hall of B: layout 7 less 240 units of its west wing. */
export const HALL_B = { left: 340, right: 2100, top: 380, bottom: 1100 } as const;
/** Receiving room along the back wall (staff only); its east part is the start's small bay. */
export const ROOM_B: Rect = { left: 340, right: 1320, top: 380, bottom: 520 };
/** Start receiving bay: the part of ROOM_B east of x 1000. */
export const ROOM_B_START_LEFT = 1000;
/** Racks along the room's north (dock) wall; staff pick in front of them at y 455. */
export const RACKS_B: Rect = { left: 350, right: 1310, top: 390, bottom: 425 };
export const B_COLUMNS = [480, 720, 960, 1200] as const;
export const B_ROWS = [960, 780, 600] as const;
/** The back-wall row (coffee and dairy) east of the room, above the checkout snake. */
export const B_WALL = [1430, 1610, 1790, 1970] as const;
/** The bake station (presentation only, a real solid) at the west end of the bakery row. */
export const BAKE_STATION_B: Vec2 = { x: 480, y: 780 };
export const B_SHELVES: Readonly<Record<ProductId, Vec2>> = {
  // Front row: paste by the entrance; the market wing's egg and corn stands.
  tomatoPaste: { x: 1200, y: 960 },
  egg: { x: 960, y: 960 },
  corn: { x: 720, y: 960 },
  grilledCorn: { x: 480, y: 960 },
  // Middle row: the starter tomato stand (short leg from the start bay); the bakery counter
  // (station, wheat, bread).
  tomato: { x: 1200, y: 780 },
  bread: { x: 960, y: 780 },
  wheat: { x: 720, y: 780 },
  // Back row: garden pair and berry pair.
  carrot: { x: 1200, y: 600 },
  carrotJuice: { x: 960, y: 600 },
  jam: { x: 720, y: 600 },
  strawberry: { x: 480, y: 600 },
  // Back wall above the snake: coffee pair and dairy pair (chilled).
  coffee: { x: 1430, y: 460 },
  groundCoffee: { x: 1610, y: 460 },
  milk: { x: 1790, y: 460 },
  cheese: { x: 1970, y: 460 },
};
/** Room doors: one at the head of every aisle between and beside the stand columns. */
export const ROOM_B_DOORS: readonly Door[] = [
  { axis: 'horizontal', line: ROOM_B.bottom, from: 560, to: 640 },
  { axis: 'horizontal', line: ROOM_B.bottom, from: 800, to: 880 },
  { axis: 'horizontal', line: ROOM_B.bottom, from: 1040, to: 1120 },
  { axis: 'horizontal', line: ROOM_B.bottom, from: 1240, to: 1310 },
];
/** Rack places, 60 apart along the racks; the five east of x 1000 make the start bay. */
export const B_RACK_X = Array.from({ length: 15 }, (_, index) => 440 + index * 60);
/**
 * Each product's rack place (pick spot x, y 455): chosen to minimise the sales-weighted walk
 * to the stands on the traced four-hour market, with tomato and paste in the start bay and
 * tomato by the bay's door for the start loop.
 */
export const B_PICKS: Readonly<Record<ProductId, Vec2>> = Object.fromEntries(
  (
    [
      // Start bay (x > 1000): tomato and paste, plus the back-wall products by the east door.
      ['tomato', 1280],
      ['groundCoffee', 1220],
      ['milk', 1160],
      ['coffee', 1100],
      ['tomatoPaste', 1040],
      // West part (opens with the market wing): each pallet by its aisle's door.
      ['carrot', 980],
      ['cheese', 920],
      ['bread', 860],
      ['egg', 800],
      ['carrotJuice', 740],
      ['jam', 680],
      ['wheat', 620],
      ['corn', 560],
      ['strawberry', 500],
      ['grilledCorn', 440],
    ] as const
  ).map(([id, x]) => [id, { x, y: 455 }]),
) as Record<ProductId, Vec2>;

export function candidateB(): Candidate {
  return frontLotCandidate({
    id: 'B',
    name: 'Front lot, compact department block, back receiving',
    shelves: { ...B_SHELVES },
    room: { rect: ROOM_B, doors: ROOM_B_DOORS, picks: B_PICKS },
    lot: { left: 600, modules: 4, depth: 7 },
    inside: { x: 1100, y: 1060 },
    fixtures: [{ name: 'bake station', rect: SHELF(BAKE_STATION_B) }],
    racks: [RACKS_B],
    hall: HALL_B,
  });
}
