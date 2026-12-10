/**
 * AP4G-A / AP4G-A2: candidate floor plans for layout 9 as isolated data, with the engine's wall
 * rule and route search, so floor, routes, queues and clearances can be compared with layout 8
 * stage by stage. Nothing here is used by the game; AP4G-C implements the accepted plan in src/
 * (docs/AP4GA_LAYOUT_ECONOMY.md §3).
 *
 * Plans:
 * - A: the PR #40 draft. Column modules of three engine stands (156 × 88), receiving at the head
 *   of each column, layout 8's checkouts and snake, a late office annex above the queue hall.
 * - A1: A with the west column (bread, milk, cheese) opened by the bakery listing instead of
 *   expansion 3: the smallest change against the expansion-3 jump.
 * - B: the "back row" variant: four columns, and wheat, bread, milk and cheese in a row above the
 *   queue hall with its own receiving strip; the annex north of the start columns' receiving.
 * - C: department counters at AP4G-B scale (a 270 × 150 display per department, two product
 *   sections; the bakery 280 × 180 with its oven inside), half-column modules opened by the
 *   department's first listing, a snake with figure clearance and a compact east wing.
 *
 * Grammar kept from the engine: stands face south (staff spot 6 below the front edge, shopper
 * pockets 31 below it), staff-only receiving with pallets, checkout lanes of layout 8, the front
 * wall at y 1100 with the lot outside unchanged.
 */
import { GAME_CONFIG } from '../../src/game/data/gameConfig';
import { compactQueueSlot, flightQueueSlot } from '../../src/game/data/layout';
import { crossesRect, type Rect } from '../../src/game/data/worldLayout';
import type { ProductId, UpgradeId, Vec2 } from '../../src/game/types';

/** What opens a part of the building: a purchase stage, or the listing of a product. */
export type Trigger =
  | 'start'
  | 'expansion1'
  | 'expansion2'
  | 'expansion3'
  | 'expansion4'
  | 'secondCheckout'
  | 'office'
  | ProductId;

export interface PlanModule {
  id: string;
  kind: 'hall' | 'receiving' | 'office' | 'vault';
  rects: Rect[];
  /** Opens when any of these holds. */
  opens: Trigger[];
  /** Receiving: the rack row along its back wall. */
  racks?: Rect;
}
export interface PlanDoor {
  id: string;
  axis: 'horizontal' | 'vertical';
  line: number;
  from: number;
  to: number;
  opens: Trigger[];
}
export interface Plan {
  id: string;
  title: string;
  modules: PlanModule[];
  doors: PlanDoor[];
  /** Product places (centre of the product's stand or counter section). */
  stands: Record<ProductId, Vec2>;
  /** Half sizes of a product's solid; default 78 × 44 (engine stand 156 × 88). */
  half: Partial<Record<ProductId, Vec2>>;
  picks: Record<ProductId, Vec2>;
  /** Oven drawn inside the bread solid (the bake station is part of the bakery). */
  oven: Rect;
  desks: Vec2[];
  vaultCollect: Vec2;
  inside: Vec2;
  leaveApron: Vec2;
  queueSlot: (index: number) => Vec2;
}

/** The purchases a stage stands for. */
export interface ProposalState {
  upgrades: Partial<Record<UpgradeId, number>>;
  listed: readonly ProductId[];
  office: boolean;
}

const STAND: Vec2 = { x: 78, y: 44 };
const rect = (left: number, right: number, top: number, bottom: number): Rect => ({
  left,
  right,
  top,
  bottom,
});
const around = (at: Vec2, half: Vec2): Rect =>
  rect(at.x - half.x, at.x + half.x, at.y - half.y, at.y + half.y);

export const halfOf = (plan: Plan, id: ProductId): Vec2 => plan.half[id] ?? STAND;
export const standSolid = (plan: Plan, id: ProductId): Rect =>
  around(plan.stands[id], halfOf(plan, id));
export const staffSpot = (plan: Plan, id: ProductId): Vec2 => ({
  x: plan.stands[id].x,
  y: plan.stands[id].y + halfOf(plan, id).y + 6,
});
export const pocketSpot = (plan: Plan, id: ProductId): Vec2 => ({
  x: plan.stands[id].x,
  y: plan.stands[id].y + halfOf(plan, id).y + 31,
});

const DOOR_OUTER = [
  { id: 'exitWest', axis: 'horizontal', line: 1100, from: 1260, to: 1340, opens: ['start'] },
  {
    id: 'exitEast',
    axis: 'horizontal',
    line: 1100,
    from: 1810,
    to: 1870,
    opens: ['secondCheckout'],
  },
] as const satisfies readonly PlanDoor[];

// ---------------------------------------------------------------------------------------------
// Plan A: the PR #40 draft (unchanged coordinates).

const A_COLUMNS = [1180, 980, 780, 580, 380] as const;
const A_ROWS = [960, 790, 620] as const;
const A_RECEIVING = { top: 460, bottom: 560, racks: { top: 470, bottom: 500 }, pickY: 530 };

function aColumn(index: number, opens: Trigger[]): PlanModule[] {
  const centre = A_COLUMNS[index];
  const left = centre - 100;
  // c0 is 40 wider on its east side: a service gap next to the checkout block's wall.
  const right = index === 0 ? centre + 140 : centre + 100;
  return [
    { id: `c${index}`, kind: 'hall', rects: [rect(left, right, A_RECEIVING.bottom, 1100)], opens },
    {
      id: `r${index}`,
      kind: 'receiving',
      rects: [rect(left, right, A_RECEIVING.top, A_RECEIVING.bottom)],
      opens,
      racks: rect(left + 10, right - 10, A_RECEIVING.racks.top, A_RECEIVING.racks.bottom),
    },
  ];
}
const aDoor = (index: number, opens: Trigger[]): PlanDoor => {
  const centre = A_COLUMNS[index];
  const [from, to] = index === 0 ? [centre + 90, centre + 130] : [centre + 80, centre + 120];
  return { id: `r${index}`, axis: 'horizontal', line: A_RECEIVING.bottom, from, to, opens };
};
const A_STANDS: Record<ProductId, Vec2> = {
  tomato: { x: A_COLUMNS[0], y: A_ROWS[1] },
  egg: { x: A_COLUMNS[0], y: A_ROWS[0] },
  corn: { x: A_COLUMNS[0], y: A_ROWS[2] },
  tomatoPaste: { x: A_COLUMNS[1], y: A_ROWS[1] },
  coffee: { x: A_COLUMNS[1], y: A_ROWS[0] },
  grilledCorn: { x: A_COLUMNS[1], y: A_ROWS[2] },
  strawberry: { x: A_COLUMNS[2], y: A_ROWS[0] },
  jam: { x: A_COLUMNS[2], y: A_ROWS[1] },
  groundCoffee: { x: A_COLUMNS[2], y: A_ROWS[2] },
  carrot: { x: A_COLUMNS[3], y: A_ROWS[0] },
  carrotJuice: { x: A_COLUMNS[3], y: A_ROWS[1] },
  wheat: { x: A_COLUMNS[3], y: A_ROWS[2] },
  milk: { x: A_COLUMNS[4], y: A_ROWS[0] },
  cheese: { x: A_COLUMNS[4], y: A_ROWS[1] },
  bread: { x: A_COLUMNS[4], y: A_ROWS[2] },
};
/** Pallets at the head of the stand's column, 60 apart from its door (tomatoes nearest in c0). */
function columnPicks(
  stands: Record<ProductId, Vec2>,
  columns: readonly number[],
  rows: readonly number[],
  door: (index: number) => number,
  pickY: number,
): Record<ProductId, Vec2> {
  const picks = {} as Record<ProductId, Vec2>;
  for (const [id, at] of Object.entries(stands) as Array<[ProductId, Vec2]>) {
    const index = columns.indexOf(at.x);
    const row = rows.indexOf(at.y);
    if (index < 0 || row < 0) continue;
    const slot = index === 0 ? [1, 0, 2][row] : row;
    picks[id] = { x: door(index) - 10 - 60 * slot, y: pickY };
  }
  return picks;
}
const A_OFFICE = rect(1320, 1760, 300, 580);
const A_VAULT = rect(1620, 1760, 300, 460);
const A_CHECKOUT = (eastWing: Rect, opensQueue: Trigger[]): PlanModule[] => [
  { id: 'front', kind: 'hall', rects: [rect(1320, 1760, 740, 1100)], opens: ['start'] },
  { id: 'queue', kind: 'hall', rects: [rect(1320, 1760, 580, 740)], opens: opensQueue },
  { id: 'checkouts', kind: 'hall', rects: [eastWing], opens: ['secondCheckout'] },
];

function planA(id: string, title: string, westColumn: Trigger[]): Plan {
  const opens: Trigger[][] = [
    ['start'],
    ['expansion1'],
    ['expansion2'],
    ['expansion3'],
    westColumn,
  ];
  return {
    id,
    title,
    modules: [
      ...opens.flatMap((trigger, index) => aColumn(index, trigger)),
      ...A_CHECKOUT(rect(1760, 2100, 580, 1100), ['expansion1']),
      { id: 'office', kind: 'office', rects: [A_OFFICE], opens: ['office'] },
      { id: 'vault', kind: 'vault', rects: [A_VAULT], opens: ['office'] },
    ],
    doors: [
      { id: 'entrance', axis: 'horizontal', line: 1100, from: 1120, to: 1240, opens: ['start'] },
      ...DOOR_OUTER,
      ...opens.map((trigger, index) => aDoor(index, trigger)),
      { id: 'office', axis: 'horizontal', line: 580, from: 1500, to: 1580, opens: ['office'] },
      { id: 'vault', axis: 'horizontal', line: 460, from: 1660, to: 1720, opens: ['office'] },
    ],
    stands: A_STANDS,
    half: {},
    picks: columnPicks(
      A_STANDS,
      A_COLUMNS,
      A_ROWS,
      (index) => aDoor(index, []).from,
      A_RECEIVING.pickY,
    ),
    oven: rect(-60, 60, -40, -10),
    desks: [
      { x: 1400, y: 400 },
      { x: 1540, y: 400 },
    ],
    vaultCollect: { x: 1690, y: 510 },
    inside: { x: 1180, y: 1060 },
    leaveApron: { x: 1300, y: 1075 },
    queueSlot: compactQueueSlot,
  };
}

export const PLAN_A = planA('A', 'A: PR #40 draft (columns, engine stands)', ['expansion3']);
export const PLAN_A1 = planA('A1', 'A1: A, west column opened by the bakery listing', [
  'bread',
  'milk',
]);

// ---------------------------------------------------------------------------------------------
// Plan B: back row above the queue hall.

const B_BACK = { top: 300, bottom: 400, racks: { top: 310, bottom: 340 }, pickY: 370 };
const B_STANDS: Record<ProductId, Vec2> = {
  ...A_STANDS,
  // The bakery pair and the dairy pair in a row above the queue hall (layout 8's back row
  // spacing inside each pair); the receiving door between the pairs.
  wheat: { x: 1410, y: 454 },
  bread: { x: 1590, y: 454 },
  milk: { x: 1810, y: 454 },
  cheese: { x: 1990, y: 454 },
};
const B_PICKS: Record<ProductId, Vec2> = {
  ...columnPicks(
    A_STANDS,
    A_COLUMNS.slice(0, 4),
    A_ROWS,
    (index) => aDoor(index, []).from,
    A_RECEIVING.pickY,
  ),
  // Back row: pallets either side of its receiving door (x 1680–1720).
  bread: { x: 1670, y: B_BACK.pickY },
  wheat: { x: 1610, y: B_BACK.pickY },
  milk: { x: 1730, y: B_BACK.pickY },
  cheese: { x: 1790, y: B_BACK.pickY },
};
export const PLAN_B: Plan = {
  id: 'B',
  title: 'B: back row (bakery and dairy above the queue hall, engine stands)',
  modules: [
    ...aColumn(0, ['start']),
    ...aColumn(1, ['expansion1']),
    ...aColumn(2, ['expansion2']),
    ...aColumn(3, ['expansion3']),
    ...A_CHECKOUT(rect(1760, 2050, 740, 1100), ['expansion1']),
    // The bakery half holds the back row's receiving door: it also opens if the dairy comes first.
    {
      id: 'bakery',
      kind: 'hall',
      rects: [rect(1320, 1730, B_BACK.bottom, 580)],
      opens: ['wheat', 'milk'],
    },
    { id: 'dairy', kind: 'hall', rects: [rect(1730, 2100, B_BACK.bottom, 580)], opens: ['milk'] },
    {
      id: 'rBack',
      kind: 'receiving',
      rects: [rect(1320, 2100, B_BACK.top, B_BACK.bottom)],
      opens: ['wheat', 'milk'],
      racks: rect(1330, 2090, B_BACK.racks.top, B_BACK.racks.bottom),
    },
    // The annex east of the queue hall, above the east wing (marketing is an entrance pad).
    { id: 'office', kind: 'office', rects: [rect(1760, 2050, 580, 740)], opens: ['office'] },
    { id: 'vault', kind: 'vault', rects: [rect(1960, 2050, 580, 740)], opens: ['office'] },
  ],
  doors: [
    { id: 'entrance', axis: 'horizontal', line: 1100, from: 1120, to: 1240, opens: ['start'] },
    ...DOOR_OUTER,
    aDoor(0, ['start']),
    aDoor(1, ['expansion1']),
    aDoor(2, ['expansion2']),
    aDoor(3, ['expansion3']),
    {
      id: 'rBack',
      axis: 'horizontal',
      line: B_BACK.bottom,
      from: 1680,
      to: 1720,
      opens: ['wheat', 'milk'],
    },
    { id: 'office', axis: 'vertical', line: 1760, from: 630, to: 700, opens: ['office'] },
    { id: 'vault', axis: 'vertical', line: 1960, from: 630, to: 690, opens: ['office'] },
  ],
  stands: B_STANDS,
  half: {},
  picks: B_PICKS,
  oven: rect(-60, 60, -40, -10),
  desks: [{ x: 1860, y: 610 }],
  vaultCollect: { x: 1930, y: 660 },
  inside: { x: 1180, y: 1060 },
  leaveApron: { x: 1300, y: 1075 },
  queueSlot: compactQueueSlot,
};

// ---------------------------------------------------------------------------------------------
// Plan C: department counters at AP4G-B scale.

/** Column right edges (east to west), 360 wide: a counter of up to 280 and a 70 service gap. */
const C_RIGHT = [1320, 960, 600, 240] as const;
const C_RECEIVING = { top: 400, bottom: 500, racks: { top: 410, bottom: 440 }, pickY: 470 };
/** Back half (receiving, back counter, its aisle) and front half (front counter, front aisle). */
const C_SPLIT = 810;
const C_BACK_TOP = 520;
const C_FRONT_TOP = 830;
/** AP4G-B produce display 2.68 × 1.52 m: two product sections of 135 × 150. */
const C_SECTION: Vec2 = { x: 67.5, y: 75 };
/** AP4G-B bakery 2.86 × 1.76 m with its oven: two sections of 140 × 180. */
const C_BAKERY: Vec2 = { x: 70, y: 90 };

/**
 * Section centres of a department counter in column `k`, east section first: flush with the
 * column's west wall (no squeeze gap), the service gap east of it.
 */
function cCounter(k: number, back: boolean, half: Vec2 = C_SECTION): [Vec2, Vec2] {
  const centre = C_RIGHT[k] - 350 + 2 * half.x;
  const y = (back ? C_BACK_TOP : C_FRONT_TOP) + half.y;
  return [
    { x: centre + half.x, y },
    { x: centre - half.x, y },
  ];
}
const C_PLACES = {
  tomato: cCounter(0, true),
  egg: cCounter(0, false),
  corn: cCounter(1, true),
  coffee: cCounter(1, false),
  berry: cCounter(2, true),
  garden: cCounter(2, false),
  bakery: cCounter(3, true, C_BAKERY),
  dairy: cCounter(3, false),
};
const C_STANDS: Record<ProductId, Vec2> = {
  tomato: C_PLACES.tomato[0],
  tomatoPaste: C_PLACES.tomato[1],
  // The egg department has one product: one section, centred.
  egg: { x: C_RIGHT[0] - 215, y: C_PLACES.egg[0].y },
  corn: C_PLACES.corn[0],
  grilledCorn: C_PLACES.corn[1],
  coffee: C_PLACES.coffee[0],
  groundCoffee: C_PLACES.coffee[1],
  strawberry: C_PLACES.berry[0],
  jam: C_PLACES.berry[1],
  carrot: C_PLACES.garden[0],
  carrotJuice: C_PLACES.garden[1],
  bread: C_PLACES.bakery[0],
  wheat: C_PLACES.bakery[1],
  milk: C_PLACES.dairy[0],
  cheese: C_PLACES.dairy[1],
};
const C_COLUMN_PICKS: ProductId[][] = [
  ['tomato', 'tomatoPaste', 'egg'],
  ['corn', 'grilledCorn', 'coffee', 'groundCoffee'],
  ['strawberry', 'jam', 'carrot', 'carrotJuice'],
  ['bread', 'wheat', 'milk', 'cheese'],
];
const C_PICKS = Object.fromEntries(
  C_COLUMN_PICKS.flatMap((ids, k) =>
    ids.map((id, slot) => [id, { x: C_RIGHT[k] - 70 - 10 - 60 * slot, y: C_RECEIVING.pickY }]),
  ),
) as Record<ProductId, Vec2>;
/** The back half of each column opens with the department of its back counter. */
const C_OPENS: Array<{ back: Trigger[]; front: Trigger[] }> = [
  { back: ['start'], front: ['start'] },
  { back: ['corn', 'coffee'], front: ['coffee'] },
  { back: ['strawberry', 'carrot'], front: ['carrot'] },
  { back: ['wheat', 'milk'], front: ['milk'] },
];
/**
 * Snake slots 15–49 with figure clearance: four rows of nine, 42 apart in line and 56 between
 * rows (AP4G-B: 0.46 m arm span, 0.56 m line pitch at the till), above the first block.
 */
export const CLEAR_QUEUE = { left: 1355, spacing: 42, columns: 9, rows: [712, 656, 600, 544] };
export function clearQueueSlot(index: number): Vec2 {
  const safe = Math.max(0, Math.min(GAME_CONFIG.customerMax - 1, index));
  if (safe < 15) return flightQueueSlot(safe);
  const n = safe - 15;
  const row = Math.floor(n / CLEAR_QUEUE.columns);
  const step = n % CLEAR_QUEUE.columns;
  const column = row % 2 === 0 ? step : CLEAR_QUEUE.columns - 1 - step;
  return { x: CLEAR_QUEUE.left + column * CLEAR_QUEUE.spacing, y: CLEAR_QUEUE.rows[row] };
}

/** Half-column modules of the first `count` columns: receiving and back half, front half. */
const cColumns = (count: number): PlanModule[] =>
  C_OPENS.slice(0, count).flatMap(({ back, front }, k): PlanModule[] => {
    const right = C_RIGHT[k];
    const left = right - 360;
    return [
      {
        id: `k${k}r`,
        kind: 'receiving',
        rects: [rect(left, right, C_RECEIVING.top, C_RECEIVING.bottom)],
        opens: back,
        racks: rect(left + 10, right - 10, C_RECEIVING.racks.top, C_RECEIVING.racks.bottom),
      },
      {
        id: `k${k}b`,
        kind: 'hall',
        rects: [rect(left, right, C_RECEIVING.bottom, C_SPLIT)],
        opens: back,
      },
      { id: `k${k}f`, kind: 'hall', rects: [rect(left, right, C_SPLIT, 1100)], opens: front },
    ];
  });
/** Each column's receiving door: its east service gap, 60 wide. */
const cDoors = (count: number): PlanDoor[] =>
  C_OPENS.slice(0, count).map(({ back }, k) => ({
    id: `k${k}r`,
    axis: 'horizontal',
    line: C_RECEIVING.bottom,
    from: C_RIGHT[k] - 70,
    to: C_RIGHT[k] - 10,
    opens: back,
  }));

export const PLAN_C: Plan = {
  id: 'C',
  title: 'C: department counters at AP4G-B scale, half-column modules',
  modules: [
    ...cColumns(4),
    { id: 'front', kind: 'hall', rects: [rect(1320, 1760, 740, 1100)], opens: ['start'] },
    { id: 'queue', kind: 'hall', rects: [rect(1320, 1760, 510, 740)], opens: ['expansion1'] },
    {
      id: 'checkouts',
      kind: 'hall',
      rects: [rect(1760, 2050, 740, 1100)],
      opens: ['secondCheckout'],
    },
    { id: 'office', kind: 'office', rects: [rect(1320, 1760, 300, 510)], opens: ['office'] },
    { id: 'vault', kind: 'vault', rects: [rect(1620, 1760, 300, 430)], opens: ['office'] },
  ],
  doors: [
    { id: 'entrance', axis: 'horizontal', line: 1100, from: 1060, to: 1180, opens: ['start'] },
    ...DOOR_OUTER,
    ...cDoors(4),
    { id: 'office', axis: 'horizontal', line: 510, from: 1700, to: 1750, opens: ['office'] },
    { id: 'vault', axis: 'horizontal', line: 430, from: 1660, to: 1720, opens: ['office'] },
  ],
  stands: C_STANDS,
  half: {
    ...Object.fromEntries(Object.keys(C_STANDS).map((id) => [id, C_SECTION])),
    wheat: C_BAKERY,
    bread: C_BAKERY,
  },
  picks: C_PICKS,
  oven: rect(-55, 55, -85, -35),
  desks: [
    { x: 1420, y: 400 },
    { x: 1540, y: 400 },
  ],
  vaultCollect: { x: 1690, y: 470 },
  inside: { x: 1120, y: 1060 },
  leaveApron: { x: 1300, y: 1075 },
  queueSlot: clearQueueSlot,
};

// ---------------------------------------------------------------------------------------------
// Plan D: C's counters in three columns, bakery and dairy in a back row (B's idea) above a
// shallower snake with figure clearance, and a small annex east of the queue hall.

/** Snake slots 15–49: three rows of twelve, 38 apart in line, 56 between rows. */
export const WIDE_QUEUE = { left: 1345, spacing: 38, columns: 12, rows: [707, 651, 595] };
export function wideQueueSlot(index: number): Vec2 {
  const safe = Math.max(0, Math.min(GAME_CONFIG.customerMax - 1, index));
  if (safe < 15) return flightQueueSlot(safe);
  const n = safe - 15;
  const row = Math.floor(n / WIDE_QUEUE.columns);
  const step = n % WIDE_QUEUE.columns;
  const column = row % 2 === 0 ? step : WIDE_QUEUE.columns - 1 - step;
  return { x: WIDE_QUEUE.left + column * WIDE_QUEUE.spacing, y: WIDE_QUEUE.rows[row] };
}
const D_BACK = { top: 185, bottom: 285, racks: { top: 195, bottom: 225 }, pickY: 255 };
const D_STANDS: Record<ProductId, Vec2> = {
  ...C_STANDS,
  wheat: { x: 1400, y: D_BACK.bottom + 10 + C_BAKERY.y },
  bread: { x: 1540, y: D_BACK.bottom + 10 + C_BAKERY.y },
  milk: { x: 1747.5, y: D_BACK.bottom + 10 + C_SECTION.y },
  cheese: { x: 1882.5, y: D_BACK.bottom + 10 + C_SECTION.y },
};
export const PLAN_D: Plan = {
  id: 'D',
  title: 'D: AP4G-B counters, back row for bakery and dairy, clear snake',
  modules: [
    ...cColumns(3),
    { id: 'front', kind: 'hall', rects: [rect(1320, 1760, 740, 1100)], opens: ['start'] },
    { id: 'queue', kind: 'hall', rects: [rect(1320, 1800, 560, 740)], opens: ['expansion1'] },
    {
      id: 'checkouts',
      kind: 'hall',
      rects: [rect(1760, 2050, 740, 1100)],
      opens: ['secondCheckout'],
    },
    {
      id: 'rBack',
      kind: 'receiving',
      rects: [rect(1320, 1960, D_BACK.top, D_BACK.bottom)],
      opens: ['wheat', 'milk'],
      racks: rect(1330, 1950, D_BACK.racks.top, D_BACK.racks.bottom),
    },
    // The bakery half holds the back row's receiving door: it also opens if the dairy comes first.
    {
      id: 'bakery',
      kind: 'hall',
      rects: [rect(1320, 1680, D_BACK.bottom, 560)],
      opens: ['wheat', 'milk'],
    },
    { id: 'dairy', kind: 'hall', rects: [rect(1680, 1960, D_BACK.bottom, 560)], opens: ['milk'] },
    { id: 'office', kind: 'office', rects: [rect(1800, 2050, 560, 740)], opens: ['office'] },
    { id: 'vault', kind: 'vault', rects: [rect(1960, 2050, 560, 740)], opens: ['office'] },
  ],
  doors: [
    { id: 'entrance', axis: 'horizontal', line: 1100, from: 1060, to: 1180, opens: ['start'] },
    ...DOOR_OUTER,
    ...cDoors(3),
    {
      id: 'rBack',
      axis: 'horizontal',
      line: D_BACK.bottom,
      from: 1615,
      to: 1675,
      opens: ['wheat', 'milk'],
    },
    { id: 'office', axis: 'vertical', line: 1800, from: 600, to: 680, opens: ['office'] },
    { id: 'vault', axis: 'vertical', line: 1960, from: 620, to: 680, opens: ['office'] },
  ],
  stands: D_STANDS,
  half: PLAN_C.half,
  picks: {
    ...C_PICKS,
    bread: { x: 1605, y: D_BACK.pickY },
    wheat: { x: 1545, y: D_BACK.pickY },
    milk: { x: 1685, y: D_BACK.pickY },
    cheese: { x: 1745, y: D_BACK.pickY },
  },
  oven: PLAN_C.oven,
  desks: [{ x: 1880, y: 600 }],
  vaultCollect: { x: 1930, y: 650 },
  inside: { x: 1120, y: 1060 },
  leaveApron: { x: 1300, y: 1075 },
  queueSlot: wideQueueSlot,
};

// ---------------------------------------------------------------------------------------------
// Plan B2: B with figure clearance (engine stands, aisles of 100, service gaps of 64, doors of
// 52 or more, the snake of plan D), every module opened by the listing of a product it holds.

const B2_RIGHT = [1320, 1080, 850, 620] as const;
/** c0 is 240 wide (like A's) so its service gap stays 64 next to the closed queue hall. */
const b2Left = (k: number) => B2_RIGHT[k] - (k === 0 ? 240 : 230);
const B2_RECEIVING = { top: 410, bottom: 510, racks: { top: 420, bottom: 450 }, pickY: 480 };
/** Rows: back stands flush with the receiving wall, aisles of 100, front aisle 106. */
const B2_ROWS = [940, 752, 564] as const;
const B2_COLUMNS = B2_RIGHT.map((_, k) => b2Left(k) + 88);
const B2_BACK = { top: 252, bottom: 352, racks: { top: 262, bottom: 292 }, pickY: 322 };
const b2Column = (k: number, opens: Trigger[]): PlanModule[] => {
  const right = B2_RIGHT[k];
  const left = b2Left(k);
  return [
    {
      id: `c${k}r`,
      kind: 'receiving',
      rects: [rect(left, right, B2_RECEIVING.top, B2_RECEIVING.bottom)],
      opens,
      racks: rect(left + 10, right - 10, B2_RECEIVING.racks.top, B2_RECEIVING.racks.bottom),
    },
    { id: `c${k}`, kind: 'hall', rects: [rect(left, right, B2_RECEIVING.bottom, 1100)], opens },
  ];
};
/** Product-linked: each column opens with the first listing of a product it holds. */
const B2_OPENS: Trigger[][] = [
  ['start'],
  ['tomatoPaste', 'coffee', 'grilledCorn'],
  ['strawberry', 'jam', 'groundCoffee'],
  ['carrot', 'carrotJuice'],
];
const B2_STANDS: Record<ProductId, Vec2> = Object.fromEntries(
  (Object.entries(A_STANDS) as Array<[ProductId, Vec2]>).map(([id, at]) => {
    const k = A_COLUMNS.indexOf(at.x as (typeof A_COLUMNS)[number]);
    const row = A_ROWS.indexOf(at.y as (typeof A_ROWS)[number]);
    return [id, { x: B2_COLUMNS[k] ?? 0, y: B2_ROWS[row] }];
  }),
) as Record<ProductId, Vec2>;
Object.assign(B2_STANDS, {
  wheat: { x: 1408, y: B2_BACK.bottom + 10 + STAND.y },
  bread: { x: 1564, y: B2_BACK.bottom + 10 + STAND.y },
  milk: { x: 1800, y: B2_BACK.bottom + 10 + STAND.y },
  cheese: { x: 1956, y: B2_BACK.bottom + 10 + STAND.y },
});
export const PLAN_B2: Plan = {
  id: 'B2',
  title: 'B2: back row with figure clearance (engine stands)',
  modules: [
    ...B2_OPENS.flatMap((opens, k) => b2Column(k, opens)),
    { id: 'front', kind: 'hall', rects: [rect(1320, 1760, 740, 1100)], opens: ['start'] },
    { id: 'queue', kind: 'hall', rects: [rect(1320, 1800, 560, 740)], opens: ['expansion1'] },
    {
      id: 'checkouts',
      kind: 'hall',
      rects: [rect(1760, 2050, 740, 1100)],
      opens: ['secondCheckout'],
    },
    {
      id: 'rBack',
      kind: 'receiving',
      rects: [rect(1320, 2044, B2_BACK.top, B2_BACK.bottom)],
      opens: ['wheat', 'milk'],
      racks: rect(1330, 2034, B2_BACK.racks.top, B2_BACK.racks.bottom),
    },
    // The bakery half holds the back row's receiving door: it also opens if the dairy comes first.
    {
      id: 'bakery',
      kind: 'hall',
      rects: [rect(1320, 1720, B2_BACK.bottom, 560)],
      opens: ['wheat', 'milk'],
    },
    { id: 'dairy', kind: 'hall', rects: [rect(1720, 2044, B2_BACK.bottom, 560)], opens: ['milk'] },
    { id: 'office', kind: 'office', rects: [rect(1800, 2050, 560, 740)], opens: ['office'] },
    { id: 'vault', kind: 'vault', rects: [rect(1960, 2050, 560, 740)], opens: ['office'] },
  ],
  doors: [
    { id: 'entrance', axis: 'horizontal', line: 1100, from: 1120, to: 1240, opens: ['start'] },
    ...DOOR_OUTER,
    ...B2_OPENS.map((opens, k): PlanDoor => ({
      id: `c${k}r`,
      axis: 'horizontal',
      line: B2_RECEIVING.bottom,
      from: B2_RIGHT[k] - 62,
      to: B2_RIGHT[k] - 10,
      opens,
    })),
    {
      id: 'rBack',
      axis: 'horizontal',
      line: B2_BACK.bottom,
      from: 1650,
      to: 1710,
      opens: ['wheat', 'milk'],
    },
    { id: 'office', axis: 'vertical', line: 1800, from: 600, to: 680, opens: ['office'] },
    { id: 'vault', axis: 'vertical', line: 1960, from: 620, to: 680, opens: ['office'] },
  ],
  stands: B2_STANDS,
  half: {},
  picks: {
    ...columnPicks(B2_STANDS, B2_COLUMNS, B2_ROWS, (k) => B2_RIGHT[k] - 62, B2_RECEIVING.pickY),
    bread: { x: 1640, y: B2_BACK.pickY },
    wheat: { x: 1580, y: B2_BACK.pickY },
    milk: { x: 1720, y: B2_BACK.pickY },
    cheese: { x: 1780, y: B2_BACK.pickY },
  },
  oven: rect(-60, 60, -40, -10),
  desks: [{ x: 1880, y: 600 }],
  vaultCollect: { x: 1930, y: 650 },
  inside: { x: 1180, y: 1060 },
  leaveApron: { x: 1300, y: 1075 },
  queueSlot: (index) => wideQueueSlot(index),
};

export const PLANS: readonly Plan[] = [PLAN_A, PLAN_A1, PLAN_B, PLAN_B2, PLAN_C, PLAN_D];

// ---------------------------------------------------------------------------------------------
// Stage geometry.

export const triggerHolds = (state: ProposalState, trigger: Trigger): boolean => {
  const expansion = state.upgrades.expansion ?? 0;
  switch (trigger) {
    case 'start':
      return true;
    case 'expansion1':
      return expansion >= 1;
    case 'expansion2':
      return expansion >= 2;
    case 'expansion3':
      return expansion >= 3;
    case 'expansion4':
      return expansion >= 4;
    case 'secondCheckout':
      return (state.upgrades.secondCashier ?? 0) > 0;
    case 'office':
      return state.office;
    default:
      return state.listed.includes(trigger);
  }
};
const opened = (state: ProposalState, opens: readonly Trigger[]) =>
  opens.some((trigger) => triggerHolds(state, trigger));

const inside = (p: Vec2, r: Rect) => p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom;
type Door = Pick<PlanDoor, 'axis' | 'line' | 'from' | 'to'>;

/**
 * Walls on the edges of `region` where the other side is `other`, in 10-unit cells. Outer walls
 * follow layout.ts `zoneWalls` (every run extends 10 past both ends, doors included); inner walls
 * (receiving, office, vault) end exactly at their doors.
 */
function boundary(
  region: readonly Rect[],
  other: (p: Vec2) => boolean,
  doors: readonly Door[],
  outer: boolean,
): Rect[] {
  const inRegion = (p: Vec2) => region.some((r) => inside(p, r));
  const result: Rect[] = [];
  for (const r of region) {
    const edges = [
      { axis: 'horizontal', line: r.top, from: r.left, to: r.right },
      { axis: 'horizontal', line: r.bottom, from: r.left, to: r.right },
      { axis: 'vertical', line: r.left, from: r.top, to: r.bottom },
      { axis: 'vertical', line: r.right, from: r.top, to: r.bottom },
    ] as const;
    for (const edge of edges) {
      let start: number | null = null;
      let startAtDoor = false;
      const flush = (end: number, endAtDoor: boolean) => {
        if (start === null) return;
        const a = start - (outer || !startAtDoor ? 10 : 0);
        const b = end + (outer || !endAtDoor ? 10 : 0);
        result.push(
          edge.axis === 'horizontal'
            ? { left: a, right: b, top: edge.line - 10, bottom: edge.line + 10 }
            : { left: edge.line - 10, right: edge.line + 10, top: a, bottom: b },
        );
        start = null;
      };
      let previousDoor = false;
      for (let at = edge.from; at < edge.to; at += 10) {
        const mid = at + 5;
        const [p, q] =
          edge.axis === 'horizontal'
            ? [
                { x: mid, y: edge.line - 1 },
                { x: mid, y: edge.line + 1 },
              ]
            : [
                { x: edge.line - 1, y: mid },
                { x: edge.line + 1, y: mid },
              ];
        const door = doors.some(
          (d) => d.axis === edge.axis && d.line === edge.line && mid > d.from && mid < d.to,
        );
        const outside = inRegion(p) ? q : p;
        const wall = inRegion(p) !== inRegion(q) && other(outside) && !door;
        if (wall && start === null) {
          start = at;
          startAtDoor = previousDoor;
        } else if (!wall) flush(at, door);
        previousDoor = door;
      }
      flush(edge.to, false);
    }
  }
  return result;
}

export interface PlanStage {
  modules: PlanModule[];
  /** Open floor of the building: hall and receiving. */
  rects: Rect[];
  office: Rect[];
  walls: Rect[];
  racks: Rect[];
  stands: ProductId[];
  /** Places in open modules whose product is not listed yet. */
  emptyPlaces: ProductId[];
  counters: Vec2[];
  solids: { staff: Rect[]; customers: Rect[]; manager: Rect[] };
  queueSlots: Vec2[];
  doors: PlanDoor[];
}

const counterSolid = (c: Vec2): Rect => rect(c.x - 37, c.x + 37, c.y - 53, c.y + 35);
const grow = (r: Rect, by: number): Rect =>
  rect(r.left - by, r.right + by, r.top - by, r.bottom + by);

export function planStage(plan: Plan, state: ProposalState): PlanStage {
  const modules = plan.modules.filter((module) => opened(state, module.opens));
  const of = (...kinds: PlanModule['kind'][]) =>
    modules.filter((module) => kinds.includes(module.kind)).flatMap((module) => module.rects);
  const hall = of('hall');
  const receiving = of('receiving');
  const office = of('office');
  const vault = of('vault');
  const all = [...hall, ...receiving, ...office];
  const doors = plan.doors.filter((door) => opened(state, door.opens));
  const open = (p: Vec2) => all.some((r) => inside(p, r));
  const isIn = (p: Vec2, rects: readonly Rect[]) => rects.some((r) => inside(p, r));
  const outer = boundary(all, (p) => !open(p), doors, true);
  const receivingWalls = boundary(
    receiving,
    (p) => open(p) && !isIn(p, receiving) && !isIn(p, office),
    doors,
    false,
  );
  const officeWalls = boundary(office, (p) => open(p) && !isIn(p, office), doors, false);
  const vaultWalls = boundary(vault, (p) => isIn(p, office) && !isIn(p, vault), doors, false);
  const placeOpen = (id: ProductId) => isIn(plan.stands[id], hall);
  const stands = state.listed.filter(placeOpen);
  const emptyPlaces = (Object.keys(plan.stands) as ProductId[]).filter(
    (id) => placeOpen(id) && !state.listed.includes(id),
  );
  const counters: Vec2[] = [
    GAME_CONFIG.checkout,
    ...((state.upgrades.secondCashier ?? 0) > 0 ? [GAME_CONFIG.secondCheckout] : []),
  ];
  const racks = modules.flatMap((module) => (module.racks ? [module.racks] : []));
  const desks = state.office ? plan.desks.map((at) => around(at, { x: 40, y: 20 })) : [];
  const common = [
    ...outer,
    ...stands.map((id) => standSolid(plan, id)),
    ...counters.map(counterSolid),
  ];
  const inner = [...receivingWalls, ...racks, ...officeWalls, ...vaultWalls, ...desks];
  const bays = (state.upgrades.expansion ?? 0) >= 1 ? GAME_CONFIG.customerMax : 15;
  return {
    modules,
    rects: [...hall, ...receiving],
    office,
    walls: [...outer, ...receivingWalls, ...officeWalls, ...vaultWalls],
    racks,
    stands,
    emptyPlaces,
    counters,
    solids: {
      staff: [...common, ...inner, ...vault],
      manager: [...common, ...inner],
      customers: [
        ...common,
        ...receiving.map((r) => grow(r, 10)),
        ...office.map((r) => grow(r, 10)),
      ],
    },
    queueSlots: Array.from({ length: bays }, (_, index) => plan.queueSlot(index)),
    doors,
  };
}

// ---------------------------------------------------------------------------------------------
// Routes.

/**
 * Shortest walk through `solids`: Navigation.walkRoute's visibility graph (nodes 10 units off
 * every solid's corners inside the world bounds, straight edges that cross no solid, A*).
 * Returns the length (Infinity without a route) and the points walked.
 */
export function planPath(
  solids: readonly Rect[],
  from: Vec2,
  to: Vec2,
): { length: number; path: Vec2[] } {
  const clear = (a: Vec2, b: Vec2) => !solids.some((r) => crossesRect(a, b, r));
  if (clear(from, to))
    return { length: Math.hypot(to.x - from.x, to.y - from.y), path: [from, to] };
  const b = GAME_CONFIG.bounds;
  const nodes = solids
    .flatMap((r) => [
      { x: r.left - 10, y: r.top - 10 },
      { x: r.right + 10, y: r.top - 10 },
      { x: r.left - 10, y: r.bottom + 10 },
      { x: r.right + 10, y: r.bottom + 10 },
    ])
    .filter(
      (p) =>
        p.x >= b.left &&
        p.x <= b.right &&
        p.y >= b.top &&
        p.y <= b.bottom &&
        !solids.some((r) => crossesRect(p, p, r)),
    );
  nodes.push({ ...from }, { ...to });
  const start = nodes.length - 2;
  const finish = nodes.length - 1;
  const cost = nodes.map(() => Infinity);
  const previous = nodes.map(() => -1);
  const done = nodes.map(() => false);
  cost[start] = 0;
  const h = (i: number) => Math.hypot(nodes[i].x - to.x, nodes[i].y - to.y);
  for (;;) {
    let next = -1;
    for (let i = 0; i < nodes.length; i++)
      if (
        !done[i] &&
        Number.isFinite(cost[i]) &&
        (next < 0 || cost[i] + h(i) < cost[next] + h(next))
      )
        next = i;
    if (next < 0) return { length: Infinity, path: [] };
    if (next === finish) {
      const path: Vec2[] = [];
      for (let at = finish; at >= 0; at = previous[at]) path.unshift(nodes[at]);
      return { length: cost[finish], path };
    }
    done[next] = true;
    for (let i = 0; i < nodes.length; i++) {
      if (done[i] || !clear(nodes[next], nodes[i])) continue;
      const step = cost[next] + Math.hypot(nodes[i].x - nodes[next].x, nodes[i].y - nodes[next].y);
      if (step < cost[i]) {
        cost[i] = step;
        previous[i] = next;
      }
    }
  }
}
export const planRoute = (solids: readonly Rect[], from: Vec2, to: Vec2): number =>
  planPath(solids, from, to).length;

// ---------------------------------------------------------------------------------------------
// Clearance.

/** AP4G-B figures: arm span 0.46 m (±0.23 m), so a walker needs about 50 units. */
export const FIGURE = 50;
/** In front of a stand: the pocket row (31 + half a figure) and a passing figure. */
export const FRONT_AISLE = 100;

/** Gaps narrower than a figure between two solids: thin passages a route may squeeze through. */
function narrowGaps(solids: readonly Rect[]): Array<{ gap: Rect; width: number }> {
  const gaps: Array<{ gap: Rect; width: number }> = [];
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
              gap: rect(
                Math.max(a.left, b.left),
                Math.min(a.right, b.right),
                upper.bottom,
                lower.top,
              ),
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
              gap: rect(
                west.right,
                east.left,
                Math.max(a.top, b.top),
                Math.min(a.bottom, b.bottom),
              ),
              width,
            });
        }
      }
    }
  return gaps;
}
/** The narrowest gap a path squeezes through, or null when every gap it passes is wide enough. */
function narrowestOn(path: readonly Vec2[], gaps: ReadonlyArray<{ gap: Rect; width: number }>) {
  let narrowest: number | null = null;
  for (let i = 1; i < path.length; i++)
    for (const { gap, width } of gaps)
      if (crossesRect(path[i - 1], path[i], gap) && (narrowest === null || width < narrowest))
        narrowest = width;
  return narrowest;
}

// ---------------------------------------------------------------------------------------------
// Audit and checks.

const area = (r: Rect) => (r.right - r.left) * (r.bottom - r.top);
const sum = (rects: readonly Rect[]) => rects.reduce((total, r) => total + area(r), 0);
const mean = (values: number[]) =>
  values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;

/** Floor, fixtures, routes, queue and clearance of one stage of one plan. */
export function planAudit(plan: Plan, state: ProposalState) {
  const stage = planStage(plan, state);
  const hall = sum(stage.rects);
  const receiving = sum(
    stage.modules.filter((m) => m.kind === 'receiving').flatMap((m) => m.rects),
  );
  const office = sum(stage.office);
  const fixtures =
    stage.stands.reduce((total, id) => total + area(standSolid(plan, id)), 0) +
    stage.counters.length * 74 * 88;
  const salesFloor = hall - receiving;
  const staffGaps = narrowGaps(stage.solids.manager);
  const customerGaps = narrowGaps(stage.solids.customers);
  const narrow: number[] = [];
  const note = (path: Vec2[], gaps: typeof staffGaps) => {
    const width = narrowestOn(path, gaps);
    if (width !== null) narrow.push(width);
  };
  const supply = stage.stands.map((id) => {
    const route = planPath(stage.solids.manager, plan.picks[id], staffSpot(plan, id));
    note(route.path, staffGaps);
    return route.length;
  });
  const head = stage.queueSlots[0];
  const shopping = stage.stands.map((id) => {
    const pocket = pocketSpot(plan, id);
    const a = planPath(stage.solids.customers, plan.inside, pocket);
    const b = planPath(stage.solids.customers, pocket, head);
    note(a.path, customerGaps);
    note(b.path, customerGaps);
    return a.length + b.length;
  });
  const leave = planRoute(stage.solids.customers, head, plan.leaveApron);
  const till = GAME_CONFIG.cashierSpot;
  const loopLegs: Array<[Vec2, Vec2]> = [
    [plan.picks.tomato, staffSpot(plan, 'tomato')],
    [staffSpot(plan, 'tomato'), till],
    [till, GAME_CONFIG.storeCash],
    [GAME_CONFIG.storeCash, plan.picks.tomato],
  ];
  const loop = loopLegs.reduce((total, [a, b]) => {
    const route = planPath(stage.solids.manager, a, b);
    note(route.path, staffGaps);
    return total + route.length;
  }, 0);
  const toVault = state.office
    ? planRoute(stage.solids.manager, GAME_CONFIG.storeCash, plan.vaultCollect)
    : null;
  // Depth in front of each listed stand down to the next solid or snake slot under its pockets.
  const below = [
    ...stage.solids.customers,
    ...stage.queueSlots.map((slot) => around(slot, { x: 20, y: 20 })),
  ];
  const aisles = stage.stands.map((id) => {
    const solid = standSolid(plan, id);
    const span = { left: plan.stands[id].x - 50, right: plan.stands[id].x + 50 };
    const next = below
      .filter((r) => r.top >= solid.bottom && r.left < span.right && r.right > span.left)
      .reduce((nearest, r) => Math.min(nearest, r.top), Infinity);
    return next - solid.bottom;
  });
  const queueOutside = stage.queueSlots.filter(
    (slot) => !stage.rects.some((r) => inside(slot, r)),
  ).length;
  let queueTight = 0;
  for (let i = 0; i < stage.queueSlots.length; i++)
    for (let j = i + 1; j < stage.queueSlots.length; j++) {
      const d = Math.hypot(
        stage.queueSlots[i].x - stage.queueSlots[j].x,
        stage.queueSlots[i].y - stage.queueSlots[j].y,
      );
      if (d < (j === i + 1 ? 38 : FIGURE)) queueTight++;
    }
  const xs = stage.stands.map((id) => plan.stands[id].x);
  const ys = stage.stands.map((id) => plan.stands[id].y);
  return {
    listed: stage.stands.length,
    emptyPlaces: stage.emptyPlaces.length,
    hall,
    receiving,
    office,
    salesFloor,
    fixtures,
    free: salesFloor - fixtures,
    supply: mean(supply),
    supplyMax: Math.max(0, ...supply),
    shopping: mean(shopping),
    shoppingMax: Math.max(0, ...shopping),
    leave,
    loop,
    toVault,
    spread: xs.length ? Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys) : 0,
    queueOutside,
    queueTight,
    frontAisle: Math.min(Infinity, ...aisles),
    narrowRoutes: narrow.length,
    narrowest: narrow.length ? Math.min(...narrow) : null,
  };
}

/** Consistency checks of one stage: what AP4G-C must keep when it builds the layout. */
export function planProblems(plan: Plan, state: ProposalState): string[] {
  const stage = planStage(plan, state);
  const problems: string[] = [];
  const onFloor = (p: Vec2) => stage.rects.some((r) => inside(p, r));
  const free = (p: Vec2, solids: readonly Rect[]) => !solids.some((r) => crossesRect(p, p, r));
  for (const id of state.listed) {
    if (!stage.stands.includes(id)) {
      problems.push(`${id}: listed but its place is closed`);
      continue;
    }
    for (const [name, p] of [
      ['staff spot', staffSpot(plan, id)],
      ['pocket', pocketSpot(plan, id)],
      ['pallet', plan.picks[id]],
    ] as const)
      if (!onFloor(p) || !free(p, name === 'pocket' ? stage.solids.customers : stage.solids.staff))
        problems.push(`${id}: ${name} not on free floor`);
    if (!Number.isFinite(planRoute(stage.solids.manager, plan.picks[id], staffSpot(plan, id))))
      problems.push(`${id}: no supply route`);
    if (!Number.isFinite(planRoute(stage.solids.customers, plan.inside, pocketSpot(plan, id))))
      problems.push(`${id}: no shopper route`);
  }
  for (const [index, slot] of stage.queueSlots.entries())
    if (!onFloor(slot) || !free(slot, stage.solids.customers))
      problems.push(`queue slot ${index} not on free floor`);
  const solids = stage.stands.map((id) => standSolid(plan, id));
  for (let a = 0; a < solids.length; a++)
    for (let b = a + 1; b < solids.length; b++)
      if (
        solids[a].left < solids[b].right &&
        solids[b].left < solids[a].right &&
        solids[a].top < solids[b].bottom &&
        solids[b].top < solids[a].bottom
      )
        problems.push(`${stage.stands[a]} and ${stage.stands[b]} overlap`);
  const fixed = [...stage.walls, ...stage.racks];
  for (const [index, solid] of solids.entries())
    if (
      fixed.some(
        (r) =>
          r.left < solid.right &&
          solid.left < r.right &&
          r.top < solid.bottom &&
          solid.top < r.bottom,
      )
    )
      problems.push(`${stage.stands[index]}: stand overlaps a wall or rack`);
  return problems;
}
