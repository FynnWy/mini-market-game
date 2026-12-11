/**
 * Layout 9: the AP4G production geometry (docs/AP4G_PRODUCT_QUALITY.md §1, Plan D of
 * docs/AP4GA_LAYOUT_ECONOMY.md §3.9 with the adjustments listed in docs/AP4GC_LAYOUT9.md).
 * Engine-owned data for AP4 markets only. An engine runs it only when asked explicitly
 * (`GameEngine` options `{ economy: 'ap4', layout: 9 }`); AP4 markets stay on layout 8 until the
 * coordinated switch after AP4G-C/D.
 *
 * - The building grows in small modules. Each opens with a purchase that needs it: a product's
 *   listing (its counter section and its pallet), the first expansion (the queue hall), the
 *   second checkout (the checkout wing) or the office annex. A closed module is not floor.
 * - Department counters at AP4G-B scale: two sections of 135 × 150 per department, one for the
 *   egg department, two of 140 × 180 for the bakery with its oven inside the bread section.
 *   A section is a solid while its product is listed.
 * - Three product columns (tomato and egg, corn and coffee, berries and garden) with a staff-only
 *   receiving strip at the back of each, and a back row with the bakery and the dairy above a
 *   wide checkout snake (50 real slots).
 * - A separate office annex (45k) with the vault, only once the market owns it.
 *
 * Nothing here imports layout.ts: layout.ts reads this module.
 */
import { GAME_CONFIG } from './gameConfig';
import { AP3C_CURVES } from './demandEconomy';
import { PRODUCTS } from './products';
import type { Rect } from './worldLayout';
import type { GameState, ProductId, Vec2 } from '../types';

export const LAYOUT9 = 9 as const;

/** The purchases layout 9 reads. */
export type Layout9State = Pick<GameState, 'upgrades' | 'unlockedProducts'> &
  Partial<Pick<GameState, 'officeAnnex'>>;

/** What opens a part of the building. */
export type Layout9Trigger =
  | 'start'
  | 'expansion1'
  | 'expansion2'
  | 'expansion3'
  | 'expansion4'
  | 'secondCheckout'
  | 'office'
  /** More bays than the first snake block holds before expansion 1 (see LAYOUT9_QUEUE). */
  | 'longQueue'
  | ProductId;

export type Layout9ModuleId =
  | 'k0r'
  | 'k0b'
  | 'k0f'
  | 'k1r'
  | 'k1b'
  | 'k1a'
  | 'k1f'
  | 'k2r'
  | 'k2rw'
  | 'k2b'
  | 'k2f'
  | 'front'
  | 'queue'
  | 'checkouts'
  | 'rBack'
  | 'backAisle'
  | 'bakery'
  | 'dairy'
  | 'office'
  | 'vault';
/**
 * `hall`: sales floor. `receiving`: staff-only strip with racks and pallets. `office`: the annex
 * (staff and the player only). `vault`: the vault room inside the annex (manager and accountant).
 */
export type Layout9ModuleKind = 'hall' | 'receiving' | 'office' | 'vault';
export interface Layout9Module {
  id: Layout9ModuleId;
  kind: Layout9ModuleKind;
  rects: readonly Rect[];
  /** Opens when any of these holds; it never closes again. */
  opens: readonly Layout9Trigger[];
  /** Receiving: the rack row along its back wall (a solid for staff). */
  racks?: Rect;
}

export type Layout9DoorId =
  'entrance' | 'exitWest' | 'exitEast' | 'k0r' | 'k1r' | 'k2r' | 'rBack' | 'office' | 'vault';
export interface Layout9Door {
  id: Layout9DoorId;
  /** `outer`: in the outer wall. The others are inner doors of their room. */
  kind: 'outer' | 'receiving' | 'office' | 'vault';
  /** Horizontal doors sit on a y line, vertical ones on an x line. */
  axis: 'horizontal' | 'vertical';
  line: number;
  from: number;
  to: number;
  opens: readonly Layout9Trigger[];
}

const rect = (left: number, right: number, top: number, bottom: number): Rect => ({
  left,
  right,
  top,
  bottom,
});
const around = (at: Vec2, half: Vec2): Rect =>
  rect(at.x - half.x, at.x + half.x, at.y - half.y, at.y + half.y);

// ---------------------------------------------------------------------------------------------
// Product columns.

/** Column right edges, east to west. Each column is 360 wide: a counter and a 70 service gap. */
export const LAYOUT9_COLUMNS = [1320, 960, 600] as const;
const COLUMN_WIDTH = 360;
/** Receiving strip of every column: racks along its north wall, pallets at `pickY`. */
export const LAYOUT9_RECEIVING = {
  top: 400,
  bottom: 500,
  // 20 deep: 60 stay between the racks and the strip's south wall (from 490), wider than the
  // player walking along the strip (56 across, LAYOUT9_FIGURES.player).
  racks: { top: 410, bottom: 430 },
  pickY: 470,
} as const;
/** Back half (receiving, back counter, its aisle) and front half (front counter, front aisle). */
/**
 * The line between a column's back and front modules. A front module can open without its back
 * one (a front product listed alone): the wall on this line (790–810) then stands clear of the
 * front sections (from 814) and of the back aisle's walkers (lane 762, 25 each side).
 */
const SPLIT = 800;
/**
 * Top of column 1's aisle module (`k1a`, 80 deep). Listing a column-2 back product while column
 * 1 shows only its front opens column 2's east strip half (18k), its back module (108k) and this
 * aisle (28.8k): 154.8k, within the 165k step. Where the aisle meets column 2, 60 stay between
 * its north wall (to 730) and the wall above column 2's closed front (from 790): more than the
 * player's width (56).
 */
const K1_AISLE_TOP = 720;
/**
 * Column 2's receiving strip in two halves: the east half (strawberry and jam pallets, the door)
 * opens with any column-2 product, the west half (carrots and juice) with the front products.
 * Its wall (410–430) stands 30 from the jam pallet (460): a player (28 each side) still picks.
 */
const K2_STRIP_SPLIT = 420;
const BACK_TOP = 520;
const FRONT_TOP = 814;
/** The outer front wall with the entrance and the exits. */
export const LAYOUT9_FRONT = 1100;
/** AP4G-B produce display 2.68 × 1.52 m: product sections of 135 × 150 (half sizes). */
export const LAYOUT9_SECTION: Vec2 = { x: 67.5, y: 75 };
/** AP4G-B bakery 2.86 × 1.76 m with its oven: two sections of 140 × 180 (half sizes). */
export const LAYOUT9_BAKERY_SECTION: Vec2 = { x: 70, y: 90 };

/** Products by column, east section first, back counter before front counter. */
const COLUMN_PRODUCTS: readonly (readonly ProductId[])[] = [
  ['tomato', 'tomatoPaste', 'egg'],
  ['corn', 'grilledCorn', 'coffee', 'groundCoffee'],
  ['strawberry', 'jam', 'carrot', 'carrotJuice'],
];
const FRONT_PRODUCTS: readonly (readonly ProductId[])[] = [
  ['egg'],
  ['coffee', 'groundCoffee'],
  ['carrot', 'carrotJuice'],
];
/** The back row: bakery (wheat, bread) and dairy (milk, cheese). */
/**
 * The products of a column's back half (behind its front aisle): their listing opens the back
 * module. A front product alone opens only the receiving strip and the front module, so no
 * single purchase opens a whole column (AP4G-C1 follow-up: every step at most 165k).
 */
const BACK_PRODUCTS: readonly (readonly ProductId[])[] = COLUMN_PRODUCTS.map((ids, k) =>
  ids.filter((id) => !FRONT_PRODUCTS[k].includes(id)),
);
const BACK_ROW_PRODUCTS: readonly ProductId[] = ['wheat', 'bread', 'milk', 'cheese'];
const BAKERY_PRODUCTS: readonly ProductId[] = ['wheat', 'bread'];
const DAIRY_PRODUCTS: readonly ProductId[] = ['milk', 'cheese'];

/** Section centres of a column's counter, east section first, flush with the column's west wall. */
function counterCentres(k: number, back: boolean): [Vec2, Vec2] {
  const half = LAYOUT9_SECTION;
  const centre = LAYOUT9_COLUMNS[k] - 350 + 2 * half.x;
  const y = (back ? BACK_TOP : FRONT_TOP) + half.y;
  return [
    { x: centre + half.x, y },
    { x: centre - half.x, y },
  ];
}

/** Back row: receiving along the north wall, bakery and dairy counters below it. */
export const LAYOUT9_BACK_ROW = {
  top: 165,
  bottom: 265,
  // As the columns' strips: 60 free between the racks and the south wall (from 255).
  racks: { top: 175, bottom: 195 },
  pickY: 235,
  /** Bottom of the bakery half (the queue hall begins here) and of the dairy's east part. */
  bakeryBottom: 510,
  dairyBottom: 560,
} as const;

const [TOMATO, PASTE] = counterCentres(0, true);
const [CORN, GRILL] = counterCentres(1, true);
const [COFFEE, GROUND] = counterCentres(1, false);
const [BERRY, JAM] = counterCentres(2, true);
const [CARROT, JUICE] = counterCentres(2, false);
const SECTION_TOP_BACK_ROW = LAYOUT9_BACK_ROW.bottom + 10;

/** Centre of each product's counter section. */
export const LAYOUT9_SECTIONS: Readonly<Record<ProductId, Vec2>> = {
  tomato: TOMATO,
  tomatoPaste: PASTE,
  // The egg department has one product: one section, centred in the column's counter run.
  egg: { x: LAYOUT9_COLUMNS[0] - 215, y: FRONT_TOP + LAYOUT9_SECTION.y },
  corn: CORN,
  grilledCorn: GRILL,
  coffee: COFFEE,
  groundCoffee: GROUND,
  strawberry: BERRY,
  jam: JAM,
  carrot: CARROT,
  carrotJuice: JUICE,
  wheat: { x: 1400, y: SECTION_TOP_BACK_ROW + LAYOUT9_BAKERY_SECTION.y },
  bread: { x: 1540, y: SECTION_TOP_BACK_ROW + LAYOUT9_BAKERY_SECTION.y },
  milk: { x: 1747.5, y: SECTION_TOP_BACK_ROW + LAYOUT9_SECTION.y },
  cheese: { x: 1882.5, y: SECTION_TOP_BACK_ROW + LAYOUT9_SECTION.y },
};
/** Half size of a product's section. */
export const layout9SectionHalf = (id: ProductId): Vec2 =>
  id === 'wheat' || id === 'bread' ? LAYOUT9_BAKERY_SECTION : LAYOUT9_SECTION;
/** The section's solid (only while its product is listed). */
export const layout9SectionRect = (id: ProductId): Rect =>
  around(LAYOUT9_SECTIONS[id], layout9SectionHalf(id));
/** Front edge (south side) of a product's section: everything faces south. */
export const layout9SectionFront = (id: ProductId): number =>
  LAYOUT9_SECTIONS[id].y + layout9SectionHalf(id).y;
/** The oven: presentation only, inside the bread section's back strip. */
export const LAYOUT9_OVEN: Rect = rect(
  LAYOUT9_SECTIONS.bread.x - 55,
  LAYOUT9_SECTIONS.bread.x + 55,
  LAYOUT9_SECTIONS.bread.y - 85,
  LAYOUT9_SECTIONS.bread.y - 35,
);

/** One pallet place per product: 60 apart in its column's strip, or along the back row. */
export const LAYOUT9_PICKS: Readonly<Record<ProductId, Vec2>> = {
  ...(Object.fromEntries(
    COLUMN_PRODUCTS.flatMap((ids, k) =>
      ids.map((id, slot) => [
        id,
        { x: LAYOUT9_COLUMNS[k] - 80 - 60 * slot, y: LAYOUT9_RECEIVING.pickY },
      ]),
    ),
  ) as Record<ProductId, Vec2>),
  bread: { x: 1605, y: LAYOUT9_BACK_ROW.pickY },
  wheat: { x: 1545, y: LAYOUT9_BACK_ROW.pickY },
  milk: { x: 1685, y: LAYOUT9_BACK_ROW.pickY },
  cheese: { x: 1745, y: LAYOUT9_BACK_ROW.pickY },
};
/**
 * The return point below the start column's receiving door, more than 70 from every pallet
 * place (pick radius 40 plus return radius 30): standing on it returns what the player carries.
 */
export const LAYOUT9_RETURN_POINT: Vec2 = { x: 1280, y: 560 };

// ---------------------------------------------------------------------------------------------
// Modules and doors.

const columnModules = (k: number): Layout9Module[] => {
  const right = LAYOUT9_COLUMNS[k];
  const left = right - COLUMN_WIDTH;
  const strip: Layout9Trigger[] = k === 0 ? ['start'] : [...COLUMN_PRODUCTS[k]];
  const back: Layout9Trigger[] = k === 0 ? ['start'] : [...BACK_PRODUCTS[k]];
  const front: Layout9Trigger[] = k === 0 ? ['start'] : [...FRONT_PRODUCTS[k]];
  const r = LAYOUT9_RECEIVING;
  // Column 1's back module ends in an aisle of its own that column 2's back products open too:
  // the way from column 2's back module to the shop floor while column 1 shows only its front.
  const aisle = k === 1;
  return [
    {
      id: `k${k}r` as Layout9ModuleId,
      kind: 'receiving',
      // The column's pallets. Without the back module (a front product listed alone) the strip
      // is reached through the neighbouring strip.
      rects: [rect(k === 2 ? K2_STRIP_SPLIT : left, right, r.top, r.bottom)],
      opens: strip,
      racks: rect(k === 2 ? K2_STRIP_SPLIT : left + 10, right - 10, r.racks.top, r.racks.bottom),
    },
    ...(k === 2
      ? [
          {
            id: 'k2rw' as const,
            kind: 'receiving' as const,
            rects: [rect(left, K2_STRIP_SPLIT, r.top, r.bottom)],
            opens: front,
            racks: rect(left + 10, K2_STRIP_SPLIT, r.racks.top, r.racks.bottom),
          },
        ]
      : []),
    {
      id: `k${k}b` as Layout9ModuleId,
      kind: 'hall',
      rects: [rect(left, right, r.bottom, aisle ? K1_AISLE_TOP : SPLIT)],
      opens: back,
    },
    ...(aisle
      ? [
          {
            id: 'k1a' as const,
            kind: 'hall' as const,
            rects: [rect(left, right, K1_AISLE_TOP, SPLIT)],
            opens: [...back, ...BACK_PRODUCTS[2]],
          },
        ]
      : []),
    {
      id: `k${k}f` as Layout9ModuleId,
      kind: 'hall',
      rects: [rect(left, right, SPLIT, LAYOUT9_FRONT)],
      opens: front,
    },
  ];
};

/** The office annex and its vault room. */
export const LAYOUT9_OFFICE = {
  rect: rect(1800, 2050, 560, 740),
  vault: rect(1960, 2050, 560, 740),
} as const;

/** Top of the front module: the line between the first snake block and the queue hall. */
const QUEUE_LINE = 730;
/** Top of the checkout wing (and bottom of the annex). */
const CHECKOUTS_TOP = 740;
/** The east edge of the bread section: the back aisle runs from here to the dairy. */
const BACK_AISLE_LEFT = 1610;

export const LAYOUT9_MODULES: readonly Layout9Module[] = [
  ...columnModules(0),
  ...columnModules(1),
  ...columnModules(2),
  // Checkout 1 and the first snake block.
  {
    id: 'front',
    kind: 'hall',
    rects: [rect(1320, 1760, QUEUE_LINE, LAYOUT9_FRONT)],
    opens: ['start'],
  },
  // Snake slots 15–49. The back row, the annex and the office pad are reached through it. The
  // strip below its east end keeps the wall of the closed checkout wing a figure away from the
  // last slot of row 0.
  {
    id: 'queue',
    kind: 'hall',
    rects: [
      rect(1320, 1800, LAYOUT9_BACK_ROW.bakeryBottom, QUEUE_LINE),
      rect(1760, 1800, QUEUE_LINE, CHECKOUTS_TOP),
    ],
    opens: ['expansion1', 'longQueue', 'office', ...BACK_ROW_PRODUCTS],
  },
  // Checkouts 2 and 3 with the east exit.
  {
    id: 'checkouts',
    kind: 'hall',
    // 10 wider than the annex above it: lane 3's cashier walks a figure-wide gap (53) between
    // its counter and the east wall.
    rects: [rect(1760, 2060, CHECKOUTS_TOP, LAYOUT9_FRONT)],
    opens: ['secondCheckout'],
  },
  {
    id: 'rBack',
    kind: 'receiving',
    rects: [rect(1320, 1960, LAYOUT9_BACK_ROW.top, LAYOUT9_BACK_ROW.bottom)],
    opens: BACK_ROW_PRODUCTS,
    racks: rect(1330, 1950, LAYOUT9_BACK_ROW.racks.top, LAYOUT9_BACK_ROW.racks.bottom),
  },
  // The aisle between the bakery and the dairy holds the back row's receiving door: it opens
  // with either, so the dairy alone does not open the bakery (AP4G-C1 follow-up).
  {
    id: 'backAisle',
    kind: 'hall',
    rects: [rect(BACK_AISLE_LEFT, 1680, LAYOUT9_BACK_ROW.bottom, LAYOUT9_BACK_ROW.bakeryBottom)],
    opens: BACK_ROW_PRODUCTS,
  },
  {
    id: 'bakery',
    kind: 'hall',
    rects: [rect(1320, BACK_AISLE_LEFT, LAYOUT9_BACK_ROW.bottom, LAYOUT9_BACK_ROW.bakeryBottom)],
    opens: BAKERY_PRODUCTS,
  },
  {
    id: 'dairy',
    kind: 'hall',
    rects: [
      rect(1680, 1800, LAYOUT9_BACK_ROW.bottom, LAYOUT9_BACK_ROW.bakeryBottom),
      // East of the queue hall the dairy keeps its full front aisle.
      rect(1800, 1960, LAYOUT9_BACK_ROW.bottom, LAYOUT9_BACK_ROW.dairyBottom),
    ],
    opens: DAIRY_PRODUCTS,
  },
  { id: 'office', kind: 'office', rects: [LAYOUT9_OFFICE.rect], opens: ['office'] },
  { id: 'vault', kind: 'vault', rects: [LAYOUT9_OFFICE.vault], opens: ['office'] },
];

const receivingDoor = (k: number): Layout9Door => ({
  id: `k${k}r` as Layout9DoorId,
  kind: 'receiving',
  axis: 'horizontal',
  line: LAYOUT9_RECEIVING.bottom,
  from: LAYOUT9_COLUMNS[k] - 70,
  to: LAYOUT9_COLUMNS[k] - 10,
  // The door leads into the back module: it opens with it.
  opens: k === 0 ? ['start'] : BACK_PRODUCTS[k],
});
export const LAYOUT9_DOORS: readonly Layout9Door[] = [
  {
    id: 'entrance',
    kind: 'outer',
    axis: 'horizontal',
    line: LAYOUT9_FRONT,
    from: 1060,
    to: 1180,
    opens: ['start'],
  },
  {
    id: 'exitWest',
    kind: 'outer',
    axis: 'horizontal',
    line: LAYOUT9_FRONT,
    from: 1260,
    to: 1340,
    opens: ['start'],
  },
  {
    id: 'exitEast',
    kind: 'outer',
    axis: 'horizontal',
    line: LAYOUT9_FRONT,
    // Layout 8's east exit (1810–1870) is 40 wide between its wall ends: too narrow for a figure.
    from: 1800,
    to: 1880,
    opens: ['secondCheckout'],
  },
  receivingDoor(0),
  receivingDoor(1),
  receivingDoor(2),
  {
    id: 'rBack',
    kind: 'receiving',
    axis: 'horizontal',
    line: LAYOUT9_BACK_ROW.bottom,
    from: 1615,
    to: 1675,
    opens: BACK_ROW_PRODUCTS,
  },
  {
    id: 'office',
    kind: 'office',
    axis: 'vertical',
    line: 1800,
    // A double door: its top half is reached from the north lane past a full snake, its bottom
    // half keeps the vault round short (AP4G §1: at most 1.1 × the two-pile round).
    from: 565,
    to: 680,
    opens: ['office'],
  },
  {
    id: 'vault',
    kind: 'vault',
    axis: 'vertical',
    line: 1960,
    from: 620,
    to: 680,
    opens: ['office'],
  },
];
/** The delivery dock in the start column's receiving wall: a closed roller door, presentation only. */
export const LAYOUT9_DOCK = {
  axis: 'horizontal',
  line: LAYOUT9_RECEIVING.top,
  from: 1040,
  to: 1160,
} as const;

// ---------------------------------------------------------------------------------------------
// Open parts in a state.

/**
 * The market owns the office annex: `officeAnnex` (AP4G-C2 sells it, officePurchase.ts; AP4G-C3
 * grants it to existing offices). An accountant always implies it: no market has an accountant
 * without a desk.
 */
export type Layout9OfficeState = Pick<GameState, 'upgrades'> &
  Partial<Pick<GameState, 'officeAnnex'>>;
export const layout9OfficeOwned = (state: Layout9OfficeState): boolean =>
  state.officeAnnex !== undefined || state.upgrades.accountant > 0;

export function layout9Trigger(state: Layout9State, trigger: Layout9Trigger): boolean {
  const { upgrades } = state;
  switch (trigger) {
    case 'start':
      return true;
    case 'expansion1':
      return upgrades.expansion >= 1;
    case 'expansion2':
      return upgrades.expansion >= 2;
    case 'expansion3':
      return upgrades.expansion >= 3;
    case 'expansion4':
      return upgrades.expansion >= 4;
    case 'secondCheckout':
      return upgrades.secondCashier > 0;
    case 'office':
      return layout9OfficeOwned(state);
    case 'longQueue':
      // Before expansion 1 a market has its starting bays plus its carts (AP3C): more than the
      // first block can hold needs the queue hall.
      return AP3C_CURVES.bays.start + upgrades.carts > LAYOUT9_QUEUE.firstBlock;
    default:
      return state.unlockedProducts.includes(trigger);
  }
}
const opened = (state: Layout9State, opens: readonly Layout9Trigger[]): boolean =>
  opens.some((trigger) => layout9Trigger(state, trigger));
export const layout9ModuleOpen = (state: Layout9State, module: Layout9Module): boolean =>
  opened(state, module.opens);
export const layout9DoorOpen = (state: Layout9State, door: Layout9Door): boolean =>
  opened(state, door.opens);
export const layout9Module = (id: Layout9ModuleId): Layout9Module =>
  LAYOUT9_MODULES.find((module) => module.id === id)!;
export const layout9OpenModules = (state: Layout9State): Layout9Module[] =>
  LAYOUT9_MODULES.filter((module) => opened(state, module.opens));

const inside = (p: Vec2, r: Rect): boolean =>
  p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom;
/** The module a point lies in (a vault point reports the vault), or undefined outside. */
export function layout9ModuleAt(p: Vec2): Layout9Module | undefined {
  const all = LAYOUT9_MODULES.filter((module) => module.rects.some((r) => inside(p, r)));
  return all.find((module) => module.kind === 'vault') ?? all[0];
}
/** The hall module of a product's section. */
export const layout9SectionModule = (id: ProductId): Layout9Module =>
  layout9ModuleAt(LAYOUT9_SECTIONS[id])!;
/** The receiving module of a product's pallet place. */
export const layout9PickModule = (id: ProductId): Layout9Module =>
  layout9ModuleAt(LAYOUT9_PICKS[id])!;
/** A product's counter section stands in an open module (built when the product is listed). */
export const layout9SectionOpen = (state: Layout9State, id: ProductId): boolean =>
  layout9ModuleOpen(state, layout9SectionModule(id));
export const layout9PickOpen = (state: Layout9State, id: ProductId): boolean =>
  layout9ModuleOpen(state, layout9PickModule(id));

// ---------------------------------------------------------------------------------------------
// Walls and solids.

type DoorLine = Pick<Layout9Door, 'axis' | 'line' | 'from' | 'to'>;
/**
 * Walls on the edges of `region` where the other side satisfies `other`, 20 thick. Edges are
 * sampled in 5-unit cells: every module edge and door end lies on a multiple of 5, so a sample
 * never falls on one. Outer walls follow layout.ts `zoneWalls` (every run extends 10 past both
 * ends); inner walls (receiving, office, vault) end exactly at their doors.
 */
const CELL = 5;
function boundary(
  region: readonly Rect[],
  other: (p: Vec2) => boolean,
  doors: readonly DoorLine[],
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
      for (let at = edge.from; at < edge.to; at += CELL) {
        const mid = at + CELL / 2;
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

export interface Layout9Walls {
  /** Walls between open floor and outside (including closed modules). */
  outer: Rect[];
  /** Walls between receiving strips and the open sales floor. */
  receiving: Rect[];
  /** Walls between the annex and the open sales floor. */
  office: Rect[];
  /** Walls between the vault room and the rest of the annex. */
  vault: Rect[];
}

const wallCache = new Map<string, Layout9Walls>();
const openKey = (state: Layout9State): string =>
  layout9OpenModules(state)
    .map((module) => module.id)
    .join(',');

/** Every wall in this state; equal open-module sets share one cached result. */
export function layout9Walls(state: Layout9State): Layout9Walls {
  const key = openKey(state);
  const cached = wallCache.get(key);
  if (cached) return cached;
  const modules = layout9OpenModules(state);
  const of = (kind: Layout9ModuleKind) =>
    modules.filter((module) => module.kind === kind).flatMap((module) => module.rects);
  const hall = of('hall');
  const receiving = of('receiving');
  const office = of('office');
  const vault = of('vault');
  const all = [...hall, ...receiving, ...office];
  const doors = LAYOUT9_DOORS.filter((door) => opened(state, door.opens));
  const open = (p: Vec2) => all.some((r) => inside(p, r));
  const isIn = (p: Vec2, rects: readonly Rect[]) => rects.some((r) => inside(p, r));
  const walls: Layout9Walls = {
    outer: boundary(all, (p) => !open(p), doors, true),
    receiving: boundary(
      receiving,
      (p) => open(p) && !isIn(p, receiving) && !isIn(p, office),
      doors,
      false,
    ),
    office: boundary(office, (p) => open(p) && !isIn(p, office), doors, false),
    vault: boundary(vault, (p) => isIn(p, office) && !isIn(p, vault), doors, false),
  };
  wallCache.set(key, walls);
  return walls;
}
export const layout9WallList = (state: Layout9State): Rect[] => {
  const walls = layout9Walls(state);
  return [...walls.outer, ...walls.receiving, ...walls.office, ...walls.vault];
};
/** Racks of the open receiving strips (solids for staff). */
export const layout9Racks = (state: Layout9State): Rect[] =>
  layout9OpenModules(state).flatMap((module) => (module.racks ? [{ ...module.racks }] : []));
/** Open floor: halls and receiving strips (the annex not included). */
export const layout9Floor = (state: Layout9State): Rect[] =>
  layout9OpenModules(state)
    .filter((module) => module.kind === 'hall' || module.kind === 'receiving')
    .flatMap((module) => module.rects.map((r) => ({ ...r })));
/** Where shoppers never walk: the open receiving strips and the annex, grown by their walls. */
export const layout9StaffOnly = (state: Layout9State): Rect[] =>
  layout9OpenModules(state)
    .filter((module) => module.kind === 'receiving' || module.kind === 'office')
    .flatMap((module) =>
      module.rects.map((r) => rect(r.left - 10, r.right + 10, r.top - 10, r.bottom + 10)),
    );

// ---------------------------------------------------------------------------------------------
// Spots at a counter section. All sections face south.

/**
 * Figure envelopes, measured from the production art (AP4G-D, 1 unit = 1 cm) and shared with it:
 * a rectangle across × along the figure's facing, `back` behind its feet and `front` ahead.
 * Shoppers push their cart ahead of them and face their counter while they wait (the renderer's
 * WAITING_FOR_PRODUCT pose), so a waiting shopper and its cart reach 39 towards the counter.
 */
export const LAYOUT9_FIGURES = {
  /** Shopper body and arms (customer model at the AP4 scale 1.05). */
  shopper: { half: 15.5, back: 9, front: 14 },
  /** The push cart ahead of a shopper. */
  cart: { half: 9.5, back: -10, front: 39 },
  /** Sellers, cashiers, stock workers and the accountant. */
  staff: { half: 16.5, back: 12, front: 10 },
  /** The player (AP4 scale 1.65), arms and carry tray included. */
  player: { half: 28, back: 13.5, front: 18.5 },
} as const;

/**
 * Shopper pockets: five per section in two interleaved rows facing the counter. Row 1 stands
 * with its carts 2 off the counter (41), row 2 25 behind it with its carts between row 1's
 * shoppers. Offsets are 26 apart (a shopper's half width plus a cart's, plus 1): 0 and ±52 in
 * one row, ±26 in the other. Neighbouring sections alternate (`LAYOUT9_POCKET_ROW_ONE`), so two
 * shoppers at a shared section edge never stand in the same row. A layout-9 stand takes at most
 * five shoppers (CustomerSystem.shoppersPerStand); a sixth index would stand in a third row.
 */
export const LAYOUT9_POCKETS_PER_STAND = 5;
export const LAYOUT9_POCKET = {
  rows: [41, 66, 91],
  /** Offsets in the row with three shoppers and in the row with two. */
  three: [0, -52, 52],
  two: [-26, 26],
  /** The free aisle starts here: the back of row 2 plus 1. */
  depth: 76,
} as const;
/**
 * Sections whose first row has three shoppers (the east section of each counter and the egg
 * section); every other section has two in its first row.
 */
export const LAYOUT9_POCKET_ROW_ONE_THREE: readonly ProductId[] = [
  'tomato',
  'egg',
  'corn',
  'coffee',
  'strawberry',
  'carrot',
  'bread',
  'cheese',
];
const pocketOffsets = (id: ProductId): [readonly number[], readonly number[]] =>
  LAYOUT9_POCKET_ROW_ONE_THREE.includes(id)
    ? [LAYOUT9_POCKET.three, LAYOUT9_POCKET.two]
    : [LAYOUT9_POCKET.two, LAYOUT9_POCKET.three];
export const layout9ShopperSpot = (id: ProductId, index: number): Vec2 => {
  const safe = Math.max(0, Math.floor(index));
  const [first, second] = pocketOffsets(id);
  const front = layout9SectionFront(id);
  const at = LAYOUT9_SECTIONS[id].x;
  if (safe < first.length) return { x: at + first[safe], y: front + LAYOUT9_POCKET.rows[0] };
  if (safe < 5) return { x: at + second[safe - first.length], y: front + LAYOUT9_POCKET.rows[1] };
  return { x: at + first[(safe - 5) % first.length], y: front + LAYOUT9_POCKET.rows[2] };
};
/**
 * The pockets' zone in front of a listed section: shoppers waiting there and their carts.
 * Routed walkers (shoppers, staff) go around it and enter or leave a pocket straight from the
 * aisle (`layout9PocketLane`).
 */
export const layout9PocketZone = (id: ProductId): Rect => {
  const front = layout9SectionFront(id);
  const half = layout9SectionHalf(id).x;
  const at = LAYOUT9_SECTIONS[id].x;
  return rect(at - half, at + half, front, front + LAYOUT9_POCKET.depth);
};
/** Where the aisle in front of a section's pockets runs: 92 in front of the section. */
export const layout9PocketLane = (id: ProductId): number => layout9SectionFront(id) + 92;

/**
 * The cheese section ends 67.5 from the dairy's east wall: its spots and pad shift west so the
 * stock worker keeps clear of that wall.
 */
const SPOT_SHIFT: Readonly<Partial<Record<ProductId, number>>> = { cheese: -16 };
const spotShift = (id: ProductId): number => SPOT_SHIFT[id] ?? 0;
/**
 * Service spot (the player's circle, `offset` below 60) and stock spot (stock workers, 60 and
 * more). The service spot stands in the aisle behind the pockets (94 in front of the section),
 * the stock worker (33 wide) beside it at the section's east end, nearest the receiving doors,
 * 3.5 clear of the player (56) and 2 clear of the pockets (88 in front). The egg section stands
 * alone in its counter run with open floor east of it: its stock worker stands beside the
 * counter's east end instead (`layout9StockFacing`), off the long way round its pockets.
 */
export const layout9StandSpot = (id: ProductId, offset = 50): Vec2 => {
  const at = LAYOUT9_SECTIONS[id];
  if (offset < 60) return { x: at.x + 10 + spotShift(id), y: layout9SectionFront(id) + 94 };
  if (id === 'egg') return { x: at.x + LAYOUT9_SECTION.x + 24, y: at.y };
  return { x: at.x + 58 + spotShift(id), y: layout9SectionFront(id) + 88 };
};
/** Which way a stock worker at the stock spot faces: towards the counter. */
export const layout9StockFacing = (id: ProductId): 'north' | 'west' =>
  id === 'egg' ? 'west' : 'north';
/**
 * The point the player's stocking reach (GAME_CONFIG.interactionRadius, 70) is measured from:
 * 50 in front of the section, 24 east of its middle. Both spots in the aisle lie within reach
 * (46 and 51 from it), and so does the aisle up to 78 east of the middle, where the walk from
 * the receiving doors arrives.
 */
export const layout9StockAnchor = (id: ProductId): Vec2 => ({
  x: LAYOUT9_SECTIONS[id].x + 24 + spotShift(id),
  y: layout9SectionFront(id) + 50,
});
/**
 * Presentation only: where up to four sellers stand inside the section's envelope, behind its
 * display (the bread section's sellers stand in front of the oven). Never floor.
 */
export const layout9SellerSpots = (id: ProductId): Vec2[] => {
  const at = LAYOUT9_SECTIONS[id];
  const top = at.y - layout9SectionHalf(id).y;
  const y = top + (id === 'bread' ? 72 : 28);
  // A staff figure is 33 wide: four fit side by side in a section's 135, 0.5 apart.
  return [-50.25, 50.25, -16.75, 16.75].map((dx) => ({ x: at.x + dx, y }));
};

// ---------------------------------------------------------------------------------------------
// Receiving, staff homes, entrance.

/**
 * Idle stock workers wait in a row in the start column's strip, on its walkway (50 wide between
 * the racks and the south wall), from its west end towards the pallets.
 */
export function layout9HelperHome(id: number): Vec2 {
  const slot = Math.max(0, id - 1) % 10;
  return { x: 995 + slot * 20, y: LAYOUT9_RECEIVING.pickY - 5 };
}
export const LAYOUT9_HELPER_HUB: Vec2 = { x: 1035, y: LAYOUT9_RECEIVING.pickY - 5 };
/** The first step inside the entrance: ENTERING ends here. */
export const LAYOUT9_INSIDE: Vec2 = { x: 1120, y: 1072 };
export const LAYOUT9_LEAVE_APRON_Y = 1075;

// ---------------------------------------------------------------------------------------------
// Checkout snake: 50 real slots.

/**
 * Slots 0–14: the first block of layout 6/7/8 in the front module. Slots 15–49: three rows of
 * twelve in the queue hall, 38 apart in line and 56 between rows, as a snake (row 0 and 2
 * west → east, row 1 east → west). Row 2 uses 11 of its 12 places.
 */
export const LAYOUT9_QUEUE = {
  firstBlock: 15,
  left: 1345,
  spacing: 38,
  columns: 12,
  rows: [707, 651, 595],
  /**
   * Row 2 starts 10 further west than rows 0 and 1, so its east end leaves a figure's width
   * (53) to the annex door's corner when the snake is full.
   */
  lastRowLeft: 1335,
  /** Free lanes: west of the snake, north of it (queue hall) and below the first block. */
  westLaneX: 1290,
  northLaneY: 545,
  frontLaneY: 975,
  /** The lane up between the first block's columns 0 and 1 (column 1 fills last of the two). */
  blockLaneX: 1403,
  /** The lane west of column 2. */
  blockWestLaneX: 1303,
  /** Origins north of this line come from the back row or the queue hall's north lane. */
  northOriginY: 570,
  eastLimitX: 1763,
} as const;

export function layout9QueueSlot(index: number): Vec2 {
  const q = LAYOUT9_QUEUE;
  const safe = Math.max(0, Math.min(GAME_CONFIG.customerMax - 1, Math.floor(index)));
  if (safe < q.firstBlock) {
    const column = Math.floor(safe / 5);
    const slot = safe % 5;
    return {
      x: GAME_CONFIG.queueStart.x - column * 50,
      y: GAME_CONFIG.queueStart.y - (column % 2 === 0 ? slot : 4 - slot) * GAME_CONFIG.queueSpacing,
    };
  }
  const n = safe - q.firstBlock;
  const row = Math.floor(n / q.columns);
  const step = n % q.columns;
  const column = row % 2 === 0 ? step : q.columns - 1 - step;
  return { x: (row === 2 ? q.lastRowLeft : q.left) + column * q.spacing, y: q.rows[row] };
}

/**
 * Waypoints a shopper follows to queue slot `index`, after a normal route to the first one. Each
 * lane passes only slots after `index`, which are still empty (a new shopper always takes the
 * first free slot), so an occupied snake never stands in the way.
 */
export function layout9QueueApproach(from: Vec2, index: number): Vec2[] {
  const q = LAYOUT9_QUEUE;
  const safe = Math.max(0, Math.min(GAME_CONFIG.customerMax - 1, Math.floor(index)));
  const target = layout9QueueSlot(safe);
  const north = from.y < q.northOriginY && from.x > q.westLaneX - 50;
  const front = !north && from.x >= 1320 && from.y >= QUEUE_LINE;
  const lead: Vec2[] = north
    ? [{ x: Math.max(q.westLaneX, Math.min(q.eastLimitX, from.x)), y: q.northLaneY }]
    : front
      ? [{ x: from.x, y: q.frontLaneY }]
      : [];
  const dedupe = (points: Vec2[]): Vec2[] =>
    points.filter(
      (p, i) =>
        i === 0 || Math.abs(p.x - points[i - 1].x) > 0.5 || Math.abs(p.y - points[i - 1].y) > 0.5,
    );
  if (safe < q.firstBlock) {
    const laneX = Math.floor(safe / 5) <= 1 ? q.blockLaneX : q.blockWestLaneX;
    const toFront: Vec2[] = north
      ? [
          { x: q.westLaneX, y: q.northLaneY },
          { x: q.westLaneX, y: q.frontLaneY },
        ]
      : [];
    return dedupe([
      ...lead,
      ...toFront,
      { x: laneX, y: q.frontLaneY },
      { x: laneX, y: target.y },
      target,
    ]);
  }
  const row = Math.floor((safe - q.firstBlock) / q.columns);
  if (row === 2) {
    // The last row fills west → east from the north lane.
    const toNorth: Vec2[] = north
      ? []
      : front
        ? [
            { x: q.westLaneX, y: q.frontLaneY },
            { x: q.westLaneX, y: q.northLaneY },
          ]
        : [{ x: q.westLaneX, y: q.northLaneY }];
    return dedupe([...lead, ...toNorth, { x: target.x, y: q.northLaneY }, target]);
  }
  // Rows 0 and 1 are reached along row 1's line from the west lane.
  const toWest: Vec2[] = north
    ? [{ x: q.westLaneX, y: q.northLaneY }]
    : front
      ? [{ x: q.westLaneX, y: q.frontLaneY }]
      : [];
  const laneY = q.rows[1];
  return dedupe([
    ...lead,
    ...toWest,
    { x: q.westLaneX, y: laneY },
    ...(row === 0 ? [{ x: target.x, y: laneY }] : []),
    target,
  ]);
}

// ---------------------------------------------------------------------------------------------
// The office annex.

export interface Layout9OfficeSpots {
  rect: Rect;
  vault: Rect;
  /** The accountant's desk (a solid while the annex stands). */
  desk: Rect;
  accountantSeat: Vec2;
  vaultDeposit: Vec2;
  /** Where the player collects the vault (outside the vault room). */
  vaultCollect: Vec2;
  /** Just outside the annex door, in the queue hall. */
  entrance: Vec2;
  /** The accountant's pad, in the annex. */
  accountantPad: Vec2;
  /** The annex's purchase pad (AP4G-C2), in the queue hall clear of the snake. */
  purchasePad: Vec2;
  vaultDoor: {
    axis: 'vertical';
    x: number;
    y: number;
    width: number;
    barrier: Rect;
    /** A safe spot outside the vault for a visitor found inside without access. */
    outside: Vec2;
  };
  /** Non-authorized walkers never cross this (the vault room grown by its walls). */
  vaultRestricted: Rect;
}
export const LAYOUT9_OFFICE_SPOTS: Layout9OfficeSpots = {
  rect: { ...LAYOUT9_OFFICE.rect },
  vault: { ...LAYOUT9_OFFICE.vault },
  desk: rect(1840, 1920, 570, 610),
  accountantSeat: { x: 1880, y: 635 },
  vaultDeposit: { x: 2005, y: 650 },
  vaultCollect: { x: 1925, y: 650 },
  entrance: { x: 1775, y: 615 },
  accountantPad: { x: 1840, y: 705 },
  // West of the snake: the back row's spots and pads fill the queue hall's north lane.
  purchasePad: { x: 1290, y: 640 },
  vaultDoor: {
    axis: 'vertical',
    x: 1960,
    y: 650,
    width: 60,
    barrier: rect(1950, 1970, 620, 680),
    outside: { x: 1905, y: 650 },
  },
  vaultRestricted: rect(1950, 2060, 550, 750),
};

// ---------------------------------------------------------------------------------------------
// Purchase pads (all on open floor, at least 92 apart from every pad shown at the same time).

export const LAYOUT9_PADS = {
  /** Marketing (`customers`) just inside the entrance; Manage stays an optional second way. */
  marketing: { x: 1250, y: 1050 },
  cashier: { x: 1700, y: 960 },
  /** South of checkout 1's lane, at the closed checkout wing. */
  secondCheckout: { x: 1720, y: 1055 },
  /** Every level on the shop floor by the queue hall. */
  expansion: { x: 1700, y: 800 },
  /** By the start column's service gap, off the pick and return points. */
  helper: { x: 1285, y: 760 },
  /** In front of the egg section, west of the player's start (80 away: the pad starts armed). */
  egg: { x: 1020, y: 1021 },
} as const;
/**
 * Where a listing pad stands while its product's module is still closed: at the wall of that
 * module in the nearest open one. Products not listed here only become available once their
 * module is open.
 */
export const LAYOUT9_LISTING_GATES: Readonly<Partial<Record<ProductId, readonly Vec2[]>>> = {
  // Beside the egg section, clear of the tomato paste's upgrade pad in the back aisle.
  corn: [{ x: 1003, y: 890 }],
  // In the nearest open module at column 2's back module: column 2's front (east gap, carrots
  // listed), else column 1's aisle at the shared wall, else column 1's front (east gap, while
  // column 1 shows only its front).
  strawberry: [
    { x: 560, y: 845 },
    { x: 640, y: 760 },
    { x: 920, y: 845 },
  ],
  wheat: [{ x: 1500, y: 548 }],
  bread: [{ x: 1500, y: 548 }],
};
/** The first place of a product's listing gate that is open floor now. */
const listingGate = (state: Layout9State, id: ProductId): Vec2 | undefined => {
  const places = LAYOUT9_LISTING_GATES[id] ?? [];
  const open = places.find((p) => {
    const module = layout9ModuleAt(p);
    return module !== undefined && layout9ModuleOpen(state, module);
  });
  return open ?? places[0];
};
/** A listing pad 41 in front of its section once the section's module is open. */
export const layout9ListingPad = (id: ProductId): Vec2 =>
  id === 'egg'
    ? { ...LAYOUT9_PADS.egg }
    : { x: LAYOUT9_SECTIONS[id].x, y: layout9SectionFront(id) + 41 };
/**
 * The pad for a listed section's further levels: in the aisle behind its pockets, at the
 * section's west end, 55 from its service spot (more than a pad's radius, 46, so serving never
 * starts a purchase).
 * The egg pad already stands beside its section.
 */
export const layout9UpgradePad = (id: ProductId): Vec2 =>
  id === 'egg'
    ? { ...LAYOUT9_PADS.egg }
    : { x: LAYOUT9_SECTIONS[id].x - 45 + spotShift(id), y: layout9PocketLane(id) };
/** A section is listed (a solid with shoppers) once its product is on sale and its module open. */
export const layout9SectionListed = (state: Layout9State, id: ProductId): boolean => {
  const product = PRODUCTS.find((entry) => entry.id === id)!;
  return (
    state.upgrades.expansion >= product.area &&
    (!product.buildOnPurchase || state.unlockedProducts.includes(id)) &&
    layout9SectionOpen(state, id)
  );
};
export const layout9ListingPadAt = (state: Layout9State, id: ProductId): Vec2 =>
  layout9SectionListed(state, id)
    ? layout9UpgradePad(id)
    : layout9SectionOpen(state, id) || !LAYOUT9_LISTING_GATES[id]
      ? layout9ListingPad(id)
      : { ...listingGate(state, id)! };
