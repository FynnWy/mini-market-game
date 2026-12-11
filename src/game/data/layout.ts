/**
 * The one authoritative world layout for engine, navigation, purchase pads, saves and the
 * simulation bot.
 *
 * - Layout 6 is the Flight Edition map. AP1C used it too. Its values are the static
 *   positions in products.ts, machines.ts, gameConfig.ts and worldLayout.ts, which stay as
 *   they are for Flight and for renderer code that does not read this module yet.
 * - Layout 7 is the AP1 compact growth map from docs/AP1D_LAYOUT_CONTRACT.md: a compact
 *   starter shop plus six fixed zones that open with existing purchases.
 *
 * - Layout 8 is the AP4 compact supermarket with central receiving (ap4Layout.ts), for AP4
 *   markets only.
 * - Layout 9 is the AP4G production geometry (layout9.ts): modules that open with purchases,
 *   department counters, a back row and a 50-slot snake. AP4 markets only, opt-in for now.
 *
 * Every function takes the state, so one call site serves every layout. `geometryKey` lists
 * every input that changes what blocks walking; navigation caches by it.
 */
import { GAME_CONFIG } from './gameConfig';
import { MACHINES } from './machines';
import { officeFurnitureAt, officePoint, officeWallsAt } from './office';
import { PRODUCTS, productById, shelfBuilt } from './products';
import {
  AP4_BAKE_STATION,
  AP4_DOORS,
  AP4_HELPER_HUB,
  AP4_LAYOUT,
  AP4_PICKS,
  AP4_RETURN_POINT,
  AP4_SHELF_HALF,
  AP4_SHELVES,
  AP4_ZONES,
  ap4BakeStationBuilt,
  ap4PickOpen,
  ap4ReceivingSolids,
  ap4StandZone,
  ap4ZoneOpen,
  type Ap4ZoneId,
} from './ap4Layout';
import {
  LAYOUT9,
  LAYOUT9_HELPER_HUB,
  LAYOUT9_OFFICE_SPOTS,
  LAYOUT9_PADS,
  LAYOUT9_PICKS,
  LAYOUT9_RETURN_POINT,
  LAYOUT9_SECTIONS,
  layout9HelperHome,
  layout9OfficeOwned,
  layout9OpenModules,
  layout9PocketZone,
  layout9PickOpen,
  layout9QueueApproach,
  layout9QueueSlot,
  layout9Racks,
  layout9SectionOpen,
  layout9SectionRect,
  layout9ShopperSpot,
  layout9StaffOnly,
  layout9StandSpot,
  layout9StockAnchor,
  layout9Walls,
} from './layout9';
import { STORE_WALLS, rectangle, type Rect } from './worldLayout';
import type {
  GameState,
  MachineDefinition,
  MachineId,
  ProductDefinition,
  ProductId,
  UpgradeId,
  Vec2,
} from '../types';

export type LayoutVersion = 6 | 7 | 8 | 9;
/** Flight Edition and AP1C map. */
export const FLIGHT_LAYOUT = 6 as const;
/** AP1 compact growth map (AP1D). */
export const COMPACT_LAYOUT = 7 as const;
/** AP4 compact supermarket with central receiving (ap4Layout.ts). */
export const SUPERMARKET_LAYOUT = AP4_LAYOUT;
/** AP4G production geometry (layout9.ts). */
export const AP4G_LAYOUT = LAYOUT9;

type LayoutState = Pick<GameState, 'layoutVersion' | 'upgrades' | 'unlockedProducts'> &
  Partial<Pick<GameState, 'ap2' | 'officeAnnex'>>;

export const layoutVersionOf = (state: Pick<GameState, 'layoutVersion'>): LayoutVersion =>
  state.layoutVersion === COMPACT_LAYOUT ||
  state.layoutVersion === SUPERMARKET_LAYOUT ||
  state.layoutVersion === AP4G_LAYOUT
    ? state.layoutVersion
    : FLIGHT_LAYOUT;
/**
 * A zoned compact map: layout 7, and layouts 8 and 9 (which keep layout 7's checkout lanes).
 * Use `supermarketLayout` for what only the AP4 layouts have.
 */
export const compactLayout = (state: Pick<GameState, 'layoutVersion'>): boolean =>
  layoutVersionOf(state) !== FLIGHT_LAYOUT;
/** Layouts 8 and 9: the AP4 supermarket (receiving, pallets, no fields or machines). */
export const supermarketLayout = (state: Pick<GameState, 'layoutVersion'>): boolean =>
  layoutVersionOf(state) === SUPERMARKET_LAYOUT || layoutVersionOf(state) === AP4G_LAYOUT;
/** Layout 9: the AP4G production geometry (layout9.ts). */
export const ap4gLayout = (state: Pick<GameState, 'layoutVersion'>): boolean =>
  layoutVersionOf(state) === AP4G_LAYOUT;
/** Layout 8 only: the AP4 supermarket of AP4B (ap4Layout.ts). */
const layout8 = (state: Pick<GameState, 'layoutVersion'>): boolean =>
  layoutVersionOf(state) === SUPERMARKET_LAYOUT;

// ---------------------------------------------------------------------------------------------
// Layout 7 data (approved contract, docs/AP1D_LAYOUT_CONTRACT.md sections 2–3).

export type ZoneId = 'shop' | 'market' | 'production' | 'coffee' | 'garden' | 'dairy';
export interface LayoutZone {
  id: ZoneId;
  /** Floor while open; lawn (outdoors) while closed. */
  rects: readonly Rect[];
  /** Existing purchases only: no zone has a price or gate of its own. */
  open: (state: Pick<GameState, 'upgrades'>) => boolean;
}

/** Final store x 100–2100, y 380–1100 (2000 × 720). Zones never overlap. */
export const COMPACT_ZONES: readonly LayoutZone[] = [
  {
    id: 'shop',
    rects: [
      { left: 1000, right: 1760, top: 760, bottom: 1100 },
      // Room for the checkout snake: queue slots 15–49 (see compactQueueSlot).
      { left: 1300, right: 1760, top: 580, bottom: 760 },
    ],
    open: () => true,
  },
  {
    id: 'market',
    rects: [{ left: 400, right: 1000, top: 760, bottom: 1100 }],
    open: ({ upgrades }) => upgrades.eggPlots > 0 || upgrades.corn > 0,
  },
  {
    id: 'production',
    rects: [{ left: 1760, right: 2100, top: 580, bottom: 1100 }],
    // Checkout 2 stands in this wing, so buying it opens the wing as well.
    open: ({ upgrades }) => upgrades.expansion >= 1 || upgrades.secondCashier > 0,
  },
  {
    id: 'coffee',
    rects: [
      { left: 1000, right: 1300, top: 580, bottom: 760 },
      { left: 1000, right: 2100, top: 380, bottom: 580 },
    ],
    open: ({ upgrades }) => upgrades.expansion >= 2,
  },
  {
    id: 'garden',
    rects: [
      { left: 100, right: 400, top: 380, bottom: 1100 },
      { left: 400, right: 1000, top: 580, bottom: 760 },
    ],
    open: ({ upgrades }) => upgrades.expansion >= 3,
  },
  {
    id: 'dairy',
    rects: [{ left: 400, right: 1000, top: 380, bottom: 580 }],
    open: ({ upgrades }) => upgrades.expansion >= 4,
  },
];

/** Openings in the outer wall, present while their zone is open. */
export interface LayoutDoor {
  id: string;
  zone: ZoneId;
  /** Horizontal doors sit on a y line, vertical ones on an x line. */
  axis: 'horizontal' | 'vertical';
  line: number;
  from: number;
  to: number;
}
export const COMPACT_DOORS: readonly LayoutDoor[] = [
  { id: 'entrance', zone: 'shop', axis: 'horizontal', line: 1100, from: 1000, to: 1200 },
  { id: 'marketDoor', zone: 'market', axis: 'horizontal', line: 1100, from: 600, to: 680 },
  { id: 'loadingDoor', zone: 'production', axis: 'horizontal', line: 1100, from: 1770, to: 1850 },
  { id: 'gardenDoor', zone: 'garden', axis: 'horizontal', line: 1100, from: 110, to: 190 },
  { id: 'officeDoor', zone: 'garden', axis: 'vertical', line: 100, from: 580, to: 700 },
];

/** Stands. All face south: stand spot y + 50, shopper pockets y + 75. */
export const COMPACT_SHELVES: Readonly<Record<ProductId, Vec2>> = {
  tomato: { x: 1200, y: 900 },
  corn: { x: 560, y: 900 },
  egg: { x: 850, y: 900 },
  tomatoPaste: { x: 1930, y: 660 },
  groundCoffee: { x: 1150, y: 660 },
  coffee: { x: 1150, y: 460 },
  jam: { x: 1470, y: 460 },
  strawberry: { x: 1790, y: 460 },
  bread: { x: 250, y: 900 },
  wheat: { x: 250, y: 660 },
  grilledCorn: { x: 250, y: 460 },
  carrotJuice: { x: 560, y: 660 },
  carrot: { x: 850, y: 660 },
  milk: { x: 560, y: 460 },
  cheese: { x: 850, y: 460 },
};
/** Farm centres (plot 0); further plots follow the existing plot pattern. */
export const COMPACT_FARMS: Readonly<Partial<Record<ProductId, Vec2>>> = {
  wheat: { x: -230, y: 1290 },
  milk: { x: 100, y: 1290 },
  corn: { x: 430, y: 1290 },
  egg: { x: 770, y: 1290 },
  tomato: { x: 1100, y: 1290 },
  coffee: { x: 1150, y: 1530 },
  carrot: { x: 760, y: 1740 },
  strawberry: { x: 1840, y: 1430 },
};
export const COMPACT_MACHINES: Readonly<Record<MachineId, Vec2>> = {
  paste: { x: 1620, y: 1210 },
  kettle: { x: 1940, y: 1210 },
  coffee: { x: 1490, y: 1530 },
  oven: { x: -290, y: 1530 },
  grill: { x: 190, y: 1530 },
  dairy: { x: 610, y: 1530 },
  press: { x: 410, y: 1690 },
};
/** The two stations that move: the layout-6 spots lie in the market aisle and the tomato field. */
export const COMPACT_STATIONS = {
  trash: { x: 1430, y: 1330 },
  helperHub: { x: 1330, y: 1360 },
} as const;
/** Purchase pads that do not follow a plot or machine. */
export const COMPACT_PADS = {
  cashier: { x: 1700, y: 960 },
  helper: { x: 1330, y: 1250 },
  /** In the starter shop at the wall of the market aisle it opens. */
  chickenCoop: { x: 1055, y: 960 },
  secondCheckout: { x: 1830, y: 990 },
  /** On floor (or lawn) at the wall of the zone each level opens. */
  expansion: [
    { x: 1700, y: 800 },
    { x: 1075, y: 815 },
    { x: 705, y: 805 },
    { x: 705, y: 620 },
  ],
} as const;

const SHELF_HALF = { x: 78, y: 44 };
const MACHINE_HALF = { x: 118, y: 36 };

const insideRect = (p: Vec2, r: Rect): boolean =>
  p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom;
/** The layout-7 zone a point lies in, open or closed. */
export const zoneAt = (p: Vec2): LayoutZone | undefined =>
  COMPACT_ZONES.find((zone) => zone.rects.some((r) => insideRect(p, r)));
export const zoneOpen = (state: Pick<GameState, 'upgrades'>, id: ZoneId): boolean =>
  COMPACT_ZONES.find((zone) => zone.id === id)!.open(state);
/** Layout-7 zones that are floor in this state; layouts 6 and 8 have none (see ap4OpenZones). */
export const openZones = (state: LayoutState): ZoneId[] =>
  layoutVersionOf(state) === COMPACT_LAYOUT
    ? COMPACT_ZONES.filter((z) => z.open(state)).map((z) => z.id)
    : [];
/** Layout-8 zones that are floor in this state. */
export const ap4OpenZones = (state: LayoutState): Ap4ZoneId[] =>
  layout8(state) ? AP4_ZONES.filter((z) => z.open(state)).map((z) => z.id) : [];
/** The east wing beside the checkout: layout 7's production wing, layout 8's east wing. */
const eastWingOpen = (state: LayoutState): boolean =>
  layout8(state) ? ap4ZoneOpen(state, 'east') : zoneOpen(state, 'production');
/** The zone whose opening builds a layout-7 stand. */
export const shelfZone = (id: ProductId): ZoneId => zoneAt(COMPACT_SHELVES[id])!.id;

// ---------------------------------------------------------------------------------------------
// Positions.

const product = (entry: ProductDefinition | ProductId): ProductDefinition =>
  typeof entry === 'string' ? productById(entry)! : entry;
const machine = (entry: MachineDefinition | MachineId): MachineDefinition =>
  typeof entry === 'string' ? MACHINES.find((m) => m.id === entry)! : entry;

export const shelfPosition = (
  state: Pick<GameState, 'layoutVersion'>,
  entry: ProductDefinition | ProductId,
): Vec2 => {
  const definition = product(entry);
  return {
    ...(ap4gLayout(state)
      ? LAYOUT9_SECTIONS[definition.id]
      : layout8(state)
        ? AP4_SHELVES[definition.id]
        : compactLayout(state)
          ? COMPACT_SHELVES[definition.id]
          : definition.shelf),
  };
};
/**
 * Where the player's stocking reach is measured from: the stand's centre, and in layout 9 a point
 * in front of the section within reach of its service and stock spots (layout9StockAnchor).
 */
export const stockReachAnchor = (
  state: Pick<GameState, 'layoutVersion'>,
  entry: ProductDefinition | ProductId,
): Vec2 =>
  ap4gLayout(state) ? layout9StockAnchor(product(entry).id) : shelfPosition(state, entry);
/** A stand exists: the existing build rule, and in layouts 7–9 its zone or module is open too. */
export const standBuilt = (state: LayoutState, entry: ProductDefinition | ProductId): boolean => {
  const definition = product(entry);
  if (!shelfBuilt(state as GameState, definition)) return false;
  if (ap4gLayout(state)) return layout9SectionOpen(state, definition.id);
  if (supermarketLayout(state)) return ap4ZoneOpen(state, ap4StandZone(definition.id));
  return !compactLayout(state) || zoneOpen(state, shelfZone(definition.id));
};
export const farmPosition = (state: Pick<GameState, 'layoutVersion'>, id: ProductId): Vec2 => {
  const definition = product(id);
  return { ...((compactLayout(state) && COMPACT_FARMS[id]) || definition.farm) };
};
/** Plot centres; the pattern is the same in both layouts, around the farm centre. */
export function plotAt(
  state: Pick<GameState, 'layoutVersion'>,
  id: ProductId,
  index: number,
): Vec2 {
  const farm = farmPosition(state, id);
  if (id === 'carrot')
    return { x: farm.x + (index % 4) * 100 - 150, y: farm.y + Math.floor(index / 4) * 110 };
  const column = [0, -1, 1][index % 3];
  return { x: farm.x + column * 110, y: farm.y + Math.floor(index / 3) * 110 };
}
export const machinePosition = (
  state: Pick<GameState, 'layoutVersion'>,
  entry: MachineDefinition | MachineId,
): Vec2 => {
  const definition = machine(entry);
  return { ...(compactLayout(state) ? COMPACT_MACHINES[definition.id] : definition.position) };
};
/** Where helpers stand to load and unload a processor. */
export const machineLoadingSpot = (
  state: Pick<GameState, 'layoutVersion'>,
  entry: MachineDefinition | MachineId,
): Vec2 => {
  const at = machinePosition(state, entry);
  return { x: at.x, y: at.y + 65 };
};
/** The trash; in layouts 8 and 9 the return point that replaces it (floor only, not a solid). */
export const trashPosition = (state: Pick<GameState, 'layoutVersion'>): Vec2 => ({
  ...(ap4gLayout(state)
    ? LAYOUT9_RETURN_POINT
    : supermarketLayout(state)
      ? AP4_RETURN_POINT
      : compactLayout(state)
        ? COMPACT_STATIONS.trash
        : GAME_CONFIG.trash),
});
/** AP4 layouts: a product's pallet place (where staff pick and return it). */
export const pickPosition = (state: Pick<GameState, 'layoutVersion'>, id: ProductId): Vec2 => ({
  ...(ap4gLayout(state) ? LAYOUT9_PICKS[id] : AP4_PICKS[id]),
});
/** AP4 layouts: the pallet place stands in an open part of the receiving area. */
export const pickOpen = (state: LayoutState, id: ProductId): boolean =>
  ap4gLayout(state) ? layout9PickOpen(state, id) : ap4PickOpen(state, id);
export const helperHubPosition = (state: Pick<GameState, 'layoutVersion'>): Vec2 => ({
  ...(ap4gLayout(state)
    ? LAYOUT9_HELPER_HUB
    : supermarketLayout(state)
      ? AP4_HELPER_HUB
      : compactLayout(state)
        ? COMPACT_STATIONS.helperHub
        : GAME_CONFIG.helperHub),
});
/**
 * Where a newly hired (or reloaded) helper stands. Layout 8: two rows of ten along the start
 * bay of the receiving room; elsewhere the existing grid around the helper hub.
 */
export function helperHome(state: Pick<GameState, 'layoutVersion'>, id: number): Vec2 {
  const n = Math.max(0, id - 1);
  if (ap4gLayout(state)) return layout9HelperHome(id);
  if (supermarketLayout(state))
    return { x: 1045 + (n % 10) * 25, y: AP4_HELPER_HUB.y - Math.floor(n / 10) * 25 };
  const hub = helperHubPosition(state);
  return { x: hub.x + ((n % 4) - 1.5) * 25, y: hub.y + Math.floor(n / 4) * 25 };
}

/** Same rules as standSpots.ts, on this layout's stand. */
export const farmSpot = (
  state: Pick<GameState, 'layoutVersion'>,
  id: ProductId,
  index: number,
): Vec2 => {
  const plot = plotAt(state, id, index);
  return { x: plot.x, y: plot.y - 35 };
};
export const standSpot = (
  state: Pick<GameState, 'layoutVersion'>,
  entry: ProductDefinition | ProductId,
  offset = 50,
): Vec2 => {
  const definition = product(entry);
  if (ap4gLayout(state)) return layout9StandSpot(definition.id, offset);
  const { x, y } = shelfPosition(state, definition);
  const facing = compactLayout(state) ? undefined : definition.shelf.facing;
  if (facing === 'east') return { x: x + offset, y };
  if (facing === 'west') return { x: x - offset, y };
  return { x, y: y + offset };
};
/**
 * Where hints send the player to stock or serve a stand: the stock spot (65), and in layout 9,
 * whose stock workers stand apart, the service spot, within stocking reach as well.
 */
export const playerStockSpot = (
  state: Pick<GameState, 'layoutVersion'>,
  entry: ProductDefinition | ProductId,
): Vec2 => (ap4gLayout(state) ? standSpot(state, entry) : standSpot(state, entry, 65));
export const machineSpot = (
  state: Pick<GameState, 'layoutVersion'>,
  entry: MachineDefinition | MachineId,
): Vec2 => {
  const at = machinePosition(state, entry);
  return { x: at.x, y: at.y + 50 };
};
/** Compact waiting pockets keep shoppers out of the next aisle. */
export const shopperSpot = (
  state: Pick<GameState, 'layoutVersion'>,
  entry: ProductDefinition | ProductId,
  index: number,
): Vec2 => {
  if (ap4gLayout(state)) return layout9ShopperSpot(product(entry).id, index);
  const at = shelfPosition(state, entry);
  return {
    x: at.x + [0, -25, 25, -50, 50, -75, 75, -100, 100, 125][Math.max(0, index) % 10],
    y: at.y + 75 + Math.floor(Math.max(0, index) / 10) * 22,
  };
};

// ---------------------------------------------------------------------------------------------
// Checkout queue.

/** Layout 6: today's snake. Slots 15+ run east through the old store's middle aisle. */
export function flightQueueSlot(index: number): Vec2 {
  const safe = Math.max(0, Math.min(GAME_CONFIG.customerMax - 1, index));
  if (safe >= 15) {
    const n = safe - 15,
      column = Math.floor(n / 4),
      slot = n % 4;
    return {
      x: GAME_CONFIG.queueStart.x - 100 + column * 72,
      y: 725 - (column % 2 === 0 ? slot : 3 - slot) * GAME_CONFIG.queueSpacing,
    };
  }
  const column = Math.floor(safe / 5),
    slot = safe % 5;
  return {
    x: GAME_CONFIG.queueStart.x - column * 50,
    y: GAME_CONFIG.queueStart.y - (column % 2 === 0 ? slot : 4 - slot) * GAME_CONFIG.queueSpacing,
  };
}

/**
 * Layout 7: slots 0–14 are unchanged. Slots 15–49 fill four rows of nine in the starter shop's
 * north extension, bottom row first, as a snake: rows 0 and 2 fill west → east, rows 1 and 3
 * east → west. All 50 slots (GAME_CONFIG.customerMax) stay in the always-open starter shop.
 */
export const COMPACT_QUEUE = {
  firstBlock: 15,
  left: 1355,
  spacing: 46,
  columns: 9,
  rows: [725, 687, 649, 611],
  /**
   * Free lanes around the snake: west of it (on the navigation node at the shop's wall
   * corner), east of it (production wing open), below the first block, and the corridor's
   * north entry (coffee hall open). Each keeps more than the 26-unit shopper spacing.
   */
  westLaneX: 1320,
  eastLaneX: 1768,
  frontLaneY: 960,
  northEntryY: 585,
} as const;

export function compactQueueSlot(index: number): Vec2 {
  const safe = Math.max(0, Math.min(GAME_CONFIG.customerMax - 1, index));
  if (safe < COMPACT_QUEUE.firstBlock) return flightQueueSlot(safe);
  const n = safe - COMPACT_QUEUE.firstBlock;
  const row = Math.floor(n / COMPACT_QUEUE.columns);
  const step = n % COMPACT_QUEUE.columns;
  const column = row % 2 === 0 ? step : COMPACT_QUEUE.columns - 1 - step;
  return { x: COMPACT_QUEUE.left + column * COMPACT_QUEUE.spacing, y: COMPACT_QUEUE.rows[row] };
}

export const queueSlot = (state: Pick<GameState, 'layoutVersion'>, index: number): Vec2 =>
  ap4gLayout(state)
    ? layout9QueueSlot(index)
    : compactLayout(state)
      ? compactQueueSlot(index)
      : flightQueueSlot(index);

/**
 * Waypoints a shopper follows to reach queue slot `index`, after a normal route to the first
 * one. Each lane passes only free slots: a new shopper always takes the first free slot, and
 * every later slot is still empty.
 */
export function queueApproach(state: GameState, from: Vec2, index: number): Vec2[] {
  if (ap4gLayout(state)) return layout9QueueApproach(from, index);
  const target = queueSlot(state, index);
  if (!compactLayout(state)) {
    // Flight edition: starter-stand shoppers join through the aisle below the snake.
    const fromFront = from.y > GAME_CONFIG.queueStart.y + 20 && index < 15;
    const approach = { x: target.x - 30, y: fromFront ? GAME_CONFIG.queueStart.y + 45 : 610 };
    return [approach, { x: approach.x, y: target.y }, target];
  }
  const q = COMPACT_QUEUE;
  // Production (layout 8: east) wing east of the shop, and the hall north of the snake.
  const east = from.x >= 1760 && eastWingOpen(state);
  const north = !east && from.y < q.rows[3] && from.x > q.westLaneX;
  // Both blocks may be full between east and west, so the way round runs below the first.
  const toWestLane: Vec2[] = east
    ? [
        { x: q.eastLaneX, y: q.frontLaneY },
        { x: q.westLaneX, y: q.frontLaneY },
      ]
    : north
      ? [{ x: q.westLaneX, y: q.northEntryY }]
      : [];
  if (index < q.firstBlock) {
    // The first block fills column by column from the counter; its lane runs below it.
    const lane = { x: target.x - 30, y: q.frontLaneY };
    const toFront: Vec2[] = east
      ? [{ x: q.eastLaneX, y: q.frontLaneY }]
      : north
        ? [...toWestLane, { x: q.westLaneX, y: q.frontLaneY }]
        : [];
    return [...toFront, lane, { x: lane.x, y: target.y }, target];
  }
  const row = Math.floor((Math.min(index, GAME_CONFIG.customerMax - 1) - q.firstBlock) / q.columns);
  const freeEnd = row % 2 === 0 ? 'east' : 'west';
  if (east && row < q.rows.length - 1) {
    // From the production wing: along the own row from its free east end, or along the
    // still empty next row.
    if (freeEnd === 'east') return [{ x: q.eastLaneX, y: target.y }, target];
    const laneY = q.rows[row + 1];
    return [{ x: q.eastLaneX, y: laneY }, { x: target.x, y: laneY }, target];
  }
  if (freeEnd === 'west') return [...toWestLane, { x: q.westLaneX, y: target.y }, target];
  const laneY = q.rows[row + 1];
  return [...toWestLane, { x: q.westLaneX, y: laneY }, { x: target.x, y: laneY }, target];
}

// ---------------------------------------------------------------------------------------------
// Walls and solids.

const wallCache = new Map<string, Rect[]>();
/** Outer walls of the open floor: every zone edge without open floor on its other side. */
function compactWalls(open: readonly ZoneId[]): Rect[] {
  return zoneWalls(
    `7:${open.join(',')}`,
    COMPACT_ZONES.filter((zone) => open.includes(zone.id)).flatMap((zone) => zone.rects),
    COMPACT_DOORS.filter((door) => open.includes(door.zone)),
  );
}
function supermarketWalls(open: readonly Ap4ZoneId[]): Rect[] {
  return zoneWalls(
    `8:${open.join(',')}`,
    AP4_ZONES.filter((zone) => open.includes(zone.id)).flatMap((zone) => zone.rects),
    AP4_DOORS.filter((door) => open.includes(door.zone)),
  );
}
function zoneWalls(
  key: string,
  rects: readonly Rect[],
  doors: ReadonlyArray<Pick<LayoutDoor, 'axis' | 'line' | 'from' | 'to'>>,
): Rect[] {
  const cached = wallCache.get(key);
  if (cached) return cached;
  const inside = (x: number, y: number) => rects.some((r) => insideRect({ x, y }, r));
  const result: Rect[] = [];
  const step = 10;
  for (const r of rects) {
    const edges = [
      { axis: 'horizontal', line: r.top, from: r.left, to: r.right },
      { axis: 'horizontal', line: r.bottom, from: r.left, to: r.right },
      { axis: 'vertical', line: r.left, from: r.top, to: r.bottom },
      { axis: 'vertical', line: r.right, from: r.top, to: r.bottom },
    ] as const;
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
      // 10 px cells; a cell is wall where exactly one side is open floor and no door is open.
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
  wallCache.set(key, result);
  return result;
}

/**
 * Outer store walls in this state: fixed in layout 6, growing with the open zones in layouts 7
 * and 8. Layout 8's receiving-room walls are not outer walls: see layoutSolids.
 */
export const storeWalls = (state: LayoutState): Rect[] =>
  ap4gLayout(state)
    ? layout9Walls(state).outer
    : supermarketLayout(state)
      ? supermarketWalls(ap4OpenZones(state))
      : compactLayout(state)
        ? compactWalls(openZones(state))
        : STORE_WALLS;

/**
 * Who a set of solids is for. Shoppers (`customers`) never enter layout 8's receiving room: its
 * open part is one solid for them. Staff (the player, workers, the accountant) walk through its
 * doors and around its racks. Layouts 6 and 7 have the same solids for both.
 */
export type WalkAudience = 'customers' | 'staff';

/** Everything that blocks walking. Navigation caches its graph by geometryKey(state). */
export function layoutSolids(state: LayoutState, audience: WalkAudience = 'staff'): Rect[] {
  if (ap4gLayout(state)) return layout9Solids(state, audience);
  const solids = [...storeWalls(state), ...officeWallsAt(state), ...officeFurnitureAt(state)];
  const compact = compactLayout(state);
  const supermarket = supermarketLayout(state);
  for (const definition of PRODUCTS)
    if (standBuilt(state, definition)) {
      const at = shelfPosition(state, definition);
      const side = !compact && Boolean(definition.shelf.facing);
      solids.push(
        rectangle(at, side ? SHELF_HALF.y : SHELF_HALF.x, side ? SHELF_HALF.x : SHELF_HALF.y),
      );
    }
  if (supermarket) {
    // No fields or processors in layout 8: the bake station and the receiving room instead.
    if (ap4BakeStationBuilt(state))
      solids.push(rectangle(AP4_BAKE_STATION, AP4_SHELF_HALF.x, AP4_SHELF_HALF.y));
    const receiving = ap4ReceivingSolids(state);
    if (audience === 'customers') solids.push(receiving.closed);
    else solids.push(...receiving.walls, ...receiving.racks);
  } else
    for (const entry of MACHINES)
      if (state.upgrades[entry.upgrade])
        solids.push(rectangle(machinePosition(state, entry), MACHINE_HALF.x, MACHINE_HALF.y));
  solids.push(...checkoutSolids(state));
  if (state.upgrades.driveThrough) solids.push(rectangle(GAME_CONFIG.driveThroughWindow, 36, 45));
  // Layout 8's return point is floor, not a bin.
  if (!supermarket) solids.push(rectangle(trashPosition(state), 32, 32));
  return solids;
}

/**
 * Counter solids of the open checkout lanes (lane 1 always). Layout 9: the AP4G-D counter with
 * its belt (72.8 × 90, centred on the counter) inside 74 × 90; layouts 6–8 keep their envelope.
 */
export const checkoutCounterRect = (
  state: Pick<GameState, 'layoutVersion'>,
  counter: Vec2,
): Rect => {
  const [top, bottom] = ap4gLayout(state) ? [45, 45] : [53, 35];
  return {
    left: counter.x - 37,
    right: counter.x + 37,
    top: counter.y - top,
    bottom: counter.y + bottom,
  };
};
const checkoutSolids = (state: LayoutState): Rect[] =>
  [
    GAME_CONFIG.checkout,
    ...(state.upgrades.secondCashier ? [GAME_CONFIG.secondCheckout] : []),
    ...openCheckoutLanes(state)
      .filter((lane) => lane.id > 2)
      .map((lane) => lane.counter),
  ].map((counter) => checkoutCounterRect(state, counter));

/**
 * Layout 9: walls (outer, receiving, annex, vault), racks, listed counter sections, checkout
 * counters and the accountant's desk. Shoppers also never enter the receiving strips or the annex.
 * The vault room itself is kept out of non-authorized routes by Navigation (vaultRestrictedAt).
 */
function layout9Solids(state: LayoutState, audience: WalkAudience): Rect[] {
  const walls = layout9Walls(state);
  const solids: Rect[] = [
    ...walls.outer,
    ...walls.receiving,
    ...walls.office,
    ...walls.vault,
    ...layout9Racks(state),
  ];
  for (const definition of PRODUCTS)
    if (standBuilt(state, definition)) solids.push(layout9SectionRect(definition.id));
  solids.push(...checkoutSolids(state));
  if (layout9OfficeOwned(state)) solids.push({ ...LAYOUT9_OFFICE_SPOTS.desk });
  if (state.upgrades.driveThrough) solids.push(rectangle(GAME_CONFIG.driveThroughWindow, 36, 45));
  if (audience === 'customers') solids.push(...layout9StaffOnly(state));
  return solids;
}

/**
 * Layout 9: the pocket zones in front of listed sections (shoppers waiting with their carts).
 * Routed walkers plan around them and enter or leave a pocket straight from the aisle; standing
 * in them stays allowed. Empty elsewhere.
 */
export const pocketZones = (state: LayoutState): Rect[] =>
  ap4gLayout(state)
    ? PRODUCTS.filter((definition) => standBuilt(state, definition)).map((definition) =>
        layout9PocketZone(definition.id),
      )
    : [];

/**
 * Every input of layoutSolids: layout version, open zones (layout 9: open modules and the
 * annex), built stands, built machines, the second checkout and the drive-through window. Equal
 * keys mean equal geometry.
 */
export function geometryKey(state: LayoutState): string {
  return [
    layoutVersionOf(state),
    openZones(state).join(','),
    ap4OpenZones(state).join(','),
    ap4gLayout(state)
      ? `${layout9OpenModules(state)
          .map((module) => module.id)
          .join(',')}|${layout9OfficeOwned(state) ? 1 : 0}`
      : '',
    layout8(state) && ap4BakeStationBuilt(state) ? 1 : 0,
    PRODUCTS.map((definition) => (standBuilt(state, definition) ? 1 : 0)).join(''),
    MACHINES.map(({ upgrade }) => (state.upgrades[upgrade] > 0 ? 1 : 0)).join(''),
    state.upgrades.secondCashier > 0 ? 1 : 0,
    state.upgrades.driveThrough > 0 ? 1 : 0,
    openCheckoutLanes(state).length,
  ].join('|');
}

// ---------------------------------------------------------------------------------------------
// AP3C checkout lanes and parking (docs/AP3C_GROWING_DEMAND.md §6). AP2 markets, layout 7.

export type CheckoutLaneId = 1 | 2 | 3 | 4;
/** One checkout lane: its counter, where its cashier stands and where its shoppers stand. */
export interface CheckoutLaneSpots {
  id: CheckoutLaneId;
  counter: Vec2;
  cashier: Vec2;
  /** Where the shopper pays. Lane 1: the head of the shared snake. */
  pay: Vec2;
  /**
   * Next-customer spots behind the paying spot, nearest first. Lane 1 has none: its next
   * shoppers wait in the shared snake.
   */
  next: readonly Vec2[];
  /** The cash pile the lane books into. */
  cash: 'store' | 'second';
  /**
   * AP3C-C, lanes 3 and 4: where the lane is offered for sale while it is closed (the
   * renderer's purchase pad; `CheckoutLaneOffer.position`). South of the lane's cash pile, past
   * the end of the line the lane will have.
   */
  offer?: Vec2;
}

/**
 * Lanes 1 and 2 are the existing checkouts; lanes 3 and 4 are AP3C purchases (§6.2). Lanes 2–4
 * each have a line of their own: the paying spot and four spots south of it, away from the
 * snake. Shoppers join the shortest line (CustomerSystem).
 */
export const CHECKOUT_LANES: readonly CheckoutLaneSpots[] = [
  {
    id: 1,
    counter: GAME_CONFIG.checkout,
    cashier: GAME_CONFIG.cashierSpot,
    pay: GAME_CONFIG.queueStart,
    next: [],
    cash: 'store',
  },
  {
    id: 2,
    counter: GAME_CONFIG.secondCheckout,
    cashier: GAME_CONFIG.secondCashierSpot,
    pay: GAME_CONFIG.secondQueueStart,
    next: [
      { x: 1773, y: 953 },
      { x: 1773, y: 991 },
      { x: 1773, y: 1029 },
      { x: 1773, y: 1067 },
    ],
    cash: 'second',
  },
  {
    id: 3,
    counter: { x: 1960, y: 880 },
    cashier: { x: 2010, y: 880 },
    pay: { x: 1903, y: 915 },
    next: [
      { x: 1903, y: 953 },
      { x: 1903, y: 991 },
      { x: 1903, y: 1029 },
      { x: 1903, y: 1067 },
    ],
    cash: 'second',
    offer: { x: 1925, y: 1068 },
  },
  {
    id: 4,
    counter: { x: 1640, y: 880 },
    cashier: { x: 1690, y: 880 },
    pay: { x: 1583, y: 915 },
    next: [
      { x: 1583, y: 953 },
      { x: 1583, y: 991 },
      { x: 1583, y: 1029 },
      { x: 1583, y: 1067 },
    ],
    cash: 'store',
    offer: { x: 1605, y: 1068 },
  },
];

export const checkoutLane = (id: CheckoutLaneId): CheckoutLaneSpots =>
  CHECKOUT_LANES.find((lane) => lane.id === id)!;

/**
 * Open lanes, lane 1 first: lane 2 with the second checkout, lanes 3 and 4 with the AP2 lanes
 * bought (`ap2.checkoutLanes`). Lanes 3 and 4 exist only in AP2 markets on layout 7.
 */
export function openCheckoutLanes(state: LayoutState): CheckoutLaneSpots[] {
  const lanes = [CHECKOUT_LANES[0]];
  if (!state.upgrades.secondCashier) return lanes;
  lanes.push(CHECKOUT_LANES[1]);
  const extra = compactLayout(state) && state.ap2 ? state.ap2.checkoutLanes : 0;
  return [...lanes, ...CHECKOUT_LANES.slice(2, 2 + Math.max(0, Math.min(2, extra)))];
}

/**
 * The west parking lot (§6.1): a ground lot of two rows of 12 bays facing a central aisle, and
 * a deck above it with two rows of 13 for bays 25–50. Visitors take the free bay with the
 * lowest index, nearest the footpath first, passing over bays freed in the last few seconds
 * while another is free (CustomerSystem, `BAY_TURNOVER_MS`). Shoppers still arrive at and leave
 * from the existing promenade points, which lie at the lot's footpath; the lot is data for the
 * renderer and draws no solids.
 */
export const PARKING_LOT = {
  /** Footprint of the ground lot (to y 1760) and the deck (one row longer). */
  area: { left: -800, right: -480, top: 1160, bottom: 1810 },
  /** Bays per row on the ground and on the deck; two rows each. */
  groundRow: 12,
  deckRow: 13,
  /** Bay size: width along the row, depth from the aisle. */
  bay: { width: 50, depth: 100 },
  /** The central aisle and its footpath onto the promenade. */
  aisle: { x: -640, width: 120 },
  footpath: { x: -640, y: 1150 },
  /** Cars enter and leave from the drive-through road along the aisle. */
  access: { x: -640, y: 2400 },
  /**
   * AP3C-C: the straight ramp to the deck on the aisle axis, from its foot on the access road
   * to the deck's south edge (`area.bottom`). Drawn once a deck bay (index ≥ 24) is open.
   */
  deckRamp: { entrance: { x: -640, y: 2015 }, deck: { x: -640, y: 1810 } },
} as const;
/** Bays in the lot: the most visitors a market can hold (GAME_CONFIG.customerMax). */
export const PARKING_BAYS = (PARKING_LOT.groundRow + PARKING_LOT.deckRow) * 2;

export interface ParkingBaySpot {
  index: number;
  /** Centre of the bay. */
  x: number;
  y: number;
  /** 0: ground, 1: deck. */
  level: number;
  /** The side of the aisle: -1 west, 1 east. Cars face the aisle. */
  side: -1 | 1;
}

/**
 * Bay `index` (0-based). Bays alternate west and east of the aisle from the footpath south;
 * bays 0–23 are on the ground, 24–49 on the deck.
 */
export function parkingBay(index: number): ParkingBaySpot {
  const { area, groundRow, bay, aisle } = PARKING_LOT;
  const ground = groundRow * 2;
  const clamped = Math.max(0, Math.min(PARKING_BAYS - 1, Math.floor(index)));
  const level = clamped < ground ? 0 : 1;
  const onLevel = level ? clamped - ground : clamped;
  const row = Math.floor(onLevel / 2);
  const side: -1 | 1 = onLevel % 2 === 0 ? -1 : 1;
  return {
    index: clamped,
    x: aisle.x + side * (aisle.width / 2 + bay.depth / 2),
    y: area.top + bay.width / 2 + row * bay.width,
    level,
    side,
  };
}

// ---------------------------------------------------------------------------------------------
// Feedback positions.

/** Where purchase feedback from Manage appears: the place the upgrade changes. */
export function upgradeFeedbackPosition(state: GameState, id: UpgradeId, fallback: Vec2): Vec2 {
  if (ap4gLayout(state)) {
    // Layout 9: a listing shows at its section, marketing at the entrance pad, the accountant
    // at the annex desk.
    const listed = PRODUCTS.find((p) => p.unlockUpgrade === id);
    if (listed) return shelfPosition(state, listed);
    if (id === 'customers') return { ...LAYOUT9_PADS.marketing };
    if (id === 'accountant') return { ...LAYOUT9_OFFICE_SPOTS.accountantSeat };
    return fallback;
  }
  if (supermarketLayout(state)) {
    // Layout 8: a listing shows at the product's stand; office upgrades in the moved office.
    const listed = PRODUCTS.find((p) => p.unlockUpgrade === id);
    if (listed) return shelfPosition(state, listed);
    return fallback.x === GAME_CONFIG.office.x && fallback.y === GAME_CONFIG.office.y
      ? officePoint(state, fallback)
      : fallback;
  }
  if (!compactLayout(state)) return fallback;
  const farm = PRODUCTS.find(
    (p) => p.kind === 'farm' && (p.plotUpgrade === id || p.unlockUpgrade === id),
  );
  if (farm) return farmSpot(state, farm.id, 0);
  const processor = MACHINES.find((m) => m.upgrade === id);
  if (processor) return machineSpot(state, processor);
  return fallback;
}
