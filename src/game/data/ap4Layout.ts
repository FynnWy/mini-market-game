/**
 * Layout 8: the AP4 compact supermarket (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §2.3, variant B,
 * approved as D1). Engine-owned data for AP4 markets only (GameEngine option `economy: 'ap4'`).
 * Flight, AP1 and AP2 never read it.
 *
 * - A compact hall, x 340–2100 × y 380–1100: layout 7 less 240 units of its west wing. The
 *   office moves east with the west wall (`AP4_OFFICE_SHIFT`).
 * - A staff-only receiving room along the back wall, with racks and one pallet place per
 *   product. Shoppers never enter it; the player and the workers do (Navigation access).
 * - A broad ground lot in front of the store, without a deck. It grows outwards from the doors
 *   with the bays the market owns.
 * - Separate exits behind the checkout lanes: lanes 1 and 4 use the west exit, lanes 2 and 3
 *   the east exit.
 *
 * Zones open with existing purchases only, never with a price of their own. Every product's
 * stand and pallet place is open whenever the product is listed, in every purchase order
 * (tests/ap4b-layout.test.ts).
 */
import { GAME_CONFIG } from './gameConfig';
import { LAYOUT9, LAYOUT9_DOORS, LAYOUT9_INSIDE } from './layout9';
import { rectangle, type Rect } from './worldLayout';
import type { GameState, ProductId, UpgradeId, Vec2 } from '../types';

export const AP4_LAYOUT = 8 as const;

/** Final hall outline. Open floor follows the zones. */
export const AP4_HALL = { left: 340, right: 2100, top: 380, bottom: 1100 } as const;
/** Every office coordinate moves east by this much (the hall's west wall moved from 100 to 340). */
export const AP4_OFFICE_SHIFT = 240;

export type Ap4ZoneId = 'shop' | 'market' | 'east' | 'back';
export interface Ap4Zone {
  id: Ap4ZoneId;
  rects: readonly Rect[];
  open: (state: Pick<GameState, 'upgrades'>) => boolean;
}

/**
 * The market wing opens with the first product that has its stand or pallet place there: egg
 * or corn (as layout 7), strawberries (expansion 2), or expansion 3 (carrot's pallet, wheat,
 * bread, juice and grilled corn).
 */
export const ap4MarketOpen = ({ upgrades }: Pick<GameState, 'upgrades'>): boolean =>
  upgrades.eggPlots > 0 ||
  upgrades.corn > 0 ||
  upgrades.strawberryBeds > 0 ||
  upgrades.expansion >= 3;

export const AP4_ZONES: readonly Ap4Zone[] = [
  {
    id: 'shop',
    rects: [
      { left: 1000, right: 1760, top: 580, bottom: 1100 },
      // The start bay of the receiving room and the strip south of it.
      { left: 1000, right: 1320, top: 380, bottom: 580 },
    ],
    open: () => true,
  },
  {
    id: 'market',
    rects: [{ left: 340, right: 1000, top: 380, bottom: 1100 }],
    open: ap4MarketOpen,
  },
  {
    id: 'east',
    rects: [{ left: 1760, right: 2100, top: 580, bottom: 1100 }],
    // Lanes 2 and 3 stand in this wing: the second checkout opens it, as in layout 7.
    open: ({ upgrades }) => upgrades.expansion >= 1 || upgrades.secondCashier > 0,
  },
  {
    id: 'back',
    rects: [{ left: 1320, right: 2100, top: 380, bottom: 580 }],
    open: ({ upgrades }) => upgrades.expansion >= 2,
  },
];

export interface Ap4Door {
  id: 'entrance' | 'exitWest' | 'exitEast' | 'office' | 'dock';
  zone: Ap4ZoneId;
  axis: 'horizontal' | 'vertical';
  line: number;
  from: number;
  to: number;
}
/** Openings in the outer wall while their zone is open. The dock is drawn closed: a wall. */
export const AP4_DOORS: readonly Ap4Door[] = [
  { id: 'entrance', zone: 'shop', axis: 'horizontal', line: 1100, from: 1000, to: 1200 },
  { id: 'exitWest', zone: 'shop', axis: 'horizontal', line: 1100, from: 1260, to: 1340 },
  { id: 'exitEast', zone: 'east', axis: 'horizontal', line: 1100, from: 1810, to: 1870 },
  { id: 'office', zone: 'market', axis: 'vertical', line: 340, from: 580, to: 700 },
];
/** The delivery dock on the back wall: a closed roller door, presentation only. */
export const AP4_DOCK: Ap4Door = {
  id: 'dock',
  zone: 'shop',
  axis: 'horizontal',
  line: 380,
  from: 1040,
  to: 1160,
};

// ---------------------------------------------------------------------------------------------
// Receiving room (staff only).

export const AP4_RECEIVING = {
  /** The whole room; its west part (x < startLeft) belongs to the market wing. */
  room: { left: 340, right: 1320, top: 380, bottom: 520 },
  /** The start bay: the part east of this line, open from the start. */
  startLeft: 1000,
  /** Racks along the north wall; staff pick in front of them at `pickY`. */
  racks: { top: 390, bottom: 425 },
  pickY: 455,
  /** Doors on the room's south wall, at the head of the aisles. */
  doors: [
    { from: 560, to: 640 },
    { from: 800, to: 880 },
    { from: 1040, to: 1120 },
    { from: 1240, to: 1310 },
  ],
} as const;

/** One pallet place per product, 60 apart (contract §2.3): tomato by the start bay's door. */
export const AP4_PICKS: Readonly<Record<ProductId, Vec2>> = Object.fromEntries(
  (
    [
      ['tomato', 1280],
      ['groundCoffee', 1220],
      ['milk', 1160],
      ['coffee', 1100],
      ['tomatoPaste', 1040],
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
  ).map(([id, x]) => [id, { x, y: AP4_RECEIVING.pickY }]),
) as Record<ProductId, Vec2>;

/** Standing still this close to a pallet place picks from it (only the nearest place counts). */
export const AP4_PICK_RADIUS = 40;
/**
 * The return point by the start bay's doors, outside every pick radius: holding still on it for
 * `GAME_CONFIG.trashHoldTime` puts everything the player carries back on its pallets. It
 * replaces the trash; nothing is discarded in AP4.
 */
export const AP4_RETURN_POINT: Vec2 = { x: 1180, y: 545 };
export const AP4_RETURN_RADIUS = 30;
/** Where idle workers wait: the start bay. */
export const AP4_HELPER_HUB: Vec2 = { x: 1160, y: 495 };

// ---------------------------------------------------------------------------------------------
// Stands and fixtures.

/** Stand centres (156 × 88, all face south: staff spot y + 65, shopper pockets from y + 75). */
export const AP4_SHELVES: Readonly<Record<ProductId, Vec2>> = {
  tomatoPaste: { x: 1200, y: 960 },
  egg: { x: 960, y: 960 },
  corn: { x: 720, y: 960 },
  grilledCorn: { x: 480, y: 960 },
  tomato: { x: 1200, y: 780 },
  bread: { x: 960, y: 780 },
  wheat: { x: 720, y: 780 },
  carrot: { x: 1200, y: 600 },
  carrotJuice: { x: 960, y: 600 },
  jam: { x: 720, y: 600 },
  strawberry: { x: 480, y: 600 },
  coffee: { x: 1430, y: 460 },
  groundCoffee: { x: 1610, y: 460 },
  milk: { x: 1790, y: 460 },
  cheese: { x: 1970, y: 460 },
};
/** The bake station: a presentation-only solid at the bakery counter, built with wheat or bread. */
export const AP4_BAKE_STATION: Vec2 = { x: 480, y: 780 };
export const AP4_SHELF_HALF = { x: 78, y: 44 } as const;

// ---------------------------------------------------------------------------------------------
// Outside: sidewalk, cart corral and the ground lot.

export const AP4_SIDEWALK = { top: 1110, bottom: 1160, y: 1135 } as const;
/** Carts wait right by the entrance. */
export const AP4_CORRAL: Vec2 = { x: 1230, y: 1135 };
/** The first step inside the entrance: ENTERING ends here. */
export const AP4_INSIDE: Vec2 = { x: 1100, y: 1060 };
/** Exit aprons sit this far inside the front wall. */
const APRON_Y = 1075;

export interface Ap4Bay {
  index: number;
  /** Centre of the bay (a car is 100 × 50). */
  x: number;
  y: number;
  /** Where the shopper gets out and back in: the aisle beside the bay. */
  curb: Vec2;
  /** Where the bay's aisle meets the sidewalk. */
  aisleHead: Vec2;
  /** -1: the bay lies west of its aisle, 1: east. Cars face the aisle. */
  side: -1 | 1;
}

export const AP4_LOT = {
  left: 600,
  top: 1160,
  modules: 4,
  depth: 7,
  bay: { width: 50, depth: 100 },
  aisle: 120,
} as const;

/**
 * The lot's bays, nearest first: 4 modules of two rows of 7 bays facing a 120-unit aisle, ranked
 * by the walk from the curb to the cart corral. The first 50 are used, so the lot fills from the
 * doors outwards; a market uses its first `cartCapacity` bays.
 */
export const AP4_BAYS: readonly Ap4Bay[] = (() => {
  const { left, top, modules, depth, bay, aisle } = AP4_LOT;
  const spots: Omit<Ap4Bay, 'index'>[] = [];
  for (let module = 0; module < modules; module++) {
    const aisleX = left + module * (2 * bay.depth + aisle) + bay.depth + aisle / 2;
    for (const side of [-1, 1] as const)
      for (let row = 0; row < depth; row++) {
        const y = top + bay.width / 2 + row * bay.width;
        spots.push({
          x: aisleX + side * (aisle / 2 + bay.depth / 2),
          y,
          curb: { x: aisleX + side * 45, y },
          aisleHead: { x: aisleX + side * 45, y: AP4_SIDEWALK.y },
          side,
        });
      }
  }
  const walk = (spot: Omit<Ap4Bay, 'index'>) =>
    spot.curb.y -
    AP4_SIDEWALK.y +
    Math.hypot(spot.aisleHead.x - AP4_CORRAL.x, spot.aisleHead.y - AP4_CORRAL.y);
  return spots
    .sort((a, b) => walk(a) - walk(b) || a.x - b.x)
    .slice(0, GAME_CONFIG.customerMax)
    .map((spot, index) => ({ index, ...spot }));
})();

export const ap4Bay = (index: number): Ap4Bay =>
  AP4_BAYS[Math.max(0, Math.min(AP4_BAYS.length - 1, Math.floor(index)))];

const doorCentre = (door: Pick<Ap4Door, 'axis' | 'line' | 'from' | 'to'>): Vec2 =>
  door.axis === 'horizontal'
    ? { x: (door.from + door.to) / 2, y: door.line }
    : { x: door.line, y: (door.from + door.to) / 2 };
export const ap4Door = (id: Ap4Door['id']): Ap4Door =>
  id === 'dock' ? AP4_DOCK : AP4_DOORS.find((door) => door.id === id)!;

/**
 * The layout an AP4 path is for: layout 9 (layout9.ts) has a narrower entrance and its own first
 * step inside; its exits, sidewalk and lot are layout 8's.
 */
type AnyAp4Layout = Pick<GameState, 'layoutVersion'>;
const LAYOUT8: AnyAp4Layout = { layoutVersion: AP4_LAYOUT };
const layout9Door = (id: 'entrance' | 'exitWest' | 'exitEast') =>
  LAYOUT9_DOORS.find((door) => door.id === id)!;
const doorFor = (layout: AnyAp4Layout, id: 'entrance' | 'exitWest' | 'exitEast') =>
  layout.layoutVersion === LAYOUT9 ? layout9Door(id) : ap4Door(id);

/** ENTERING waypoints after the shopper appears at its bay's curb. */
export function ap4ArrivalPath(bay: number, layout: AnyAp4Layout = LAYOUT8): Vec2[] {
  const spot = ap4Bay(bay);
  const entrance = doorCentre(doorFor(layout, 'entrance'));
  return [
    { ...spot.aisleHead },
    { ...AP4_CORRAL },
    { x: entrance.x, y: AP4_SIDEWALK.y },
    entrance,
    { ...(layout.layoutVersion === LAYOUT9 ? LAYOUT9_INSIDE : AP4_INSIDE) },
  ];
}

/**
 * The door a leaving shopper uses: the exit behind its lane (west for lanes 1 and 4, east for
 * lanes 2 and 3), or the entrance for a shopper who leaves without paying.
 */
export const ap4LeaveDoorId = (lane: number | null): 'entrance' | 'exitWest' | 'exitEast' =>
  lane === null ? 'entrance' : lane === 2 || lane === 3 ? 'exitEast' : 'exitWest';
export const ap4LeaveDoor = (lane: number | null): Ap4Door => ap4Door(ap4LeaveDoorId(lane));

/**
 * LEAVING waypoints from the door's apron inside the hall: through the door, out to the
 * sidewalk, along it to the bay's aisle head (the cart return) and down the aisle to the curb.
 * The walk to the apron is routed by Navigation.
 */
export function ap4DeparturePath(
  lane: number | null,
  bay: number,
  layout: AnyAp4Layout = LAYOUT8,
): Vec2[] {
  const centre = doorCentre(doorFor(layout, ap4LeaveDoorId(lane)));
  const spot = ap4Bay(bay);
  return [centre, { x: centre.x, y: AP4_SIDEWALK.y }, { ...spot.aisleHead }, { ...spot.curb }];
}
export const ap4LeaveApron = (lane: number | null, layout: AnyAp4Layout = LAYOUT8): Vec2 => ({
  x: doorCentre(doorFor(layout, ap4LeaveDoorId(lane))).x,
  y: APRON_Y,
});

// ---------------------------------------------------------------------------------------------
// Purchase pads (contract §6.3): every one on walkable floor or lawn, none in the lot.

export const AP4_PADS = {
  cashier: { x: 1700, y: 960 },
  /** By the start bay's door, off the pick and return points. */
  helper: { x: 1300, y: 690 },
  /** In the shop at the wall of the market wing, by the egg stand's place. */
  chickenCoop: { x: 1050, y: 960 },
  secondCheckout: { x: 1830, y: 990 },
  /** One pad per level, all on the shop floor. */
  expansion: [
    { x: 1700, y: 800 },
    { x: 1075, y: 815 },
    { x: 1075, y: 700 },
    { x: 1075, y: 590 },
  ],
} as const;
/** Listing pads stand in front of the product's future stand. */
export const ap4ListingPad = (product: ProductId): Vec2 => ({
  x: AP4_SHELVES[product].x,
  y: AP4_SHELVES[product].y + 85,
});
/**
 * Where a product's listing pad is now: in front of its stand's place, or, while that place's
 * zone is still closed, at the market wing's wall in the shop. Only strawberries can be listed
 * before the market wing opens (expansion 2 without eggs or corn); the spot is the expansion
 * pad's from expansion 3, when the wing is always open.
 */
export const AP4_LISTING_GATE: Vec2 = { x: 1075, y: 590 };
export const ap4ListingPadAt = (state: Pick<GameState, 'upgrades'>, product: ProductId): Vec2 =>
  ap4ZoneOpen(state, ap4StandZone(product)) ? ap4ListingPad(product) : { ...AP4_LISTING_GATE };

/** An office coordinate in layout 8. */
export const ap4OfficePoint = (point: Vec2): Vec2 => ({
  x: point.x + AP4_OFFICE_SHIFT,
  y: point.y,
});
export const ap4OfficeRect = (rect: Rect): Rect => ({
  ...rect,
  left: rect.left + AP4_OFFICE_SHIFT,
  right: rect.right + AP4_OFFICE_SHIFT,
});

// ---------------------------------------------------------------------------------------------
// Open parts in a state.

export const ap4ZoneOpen = (state: Pick<GameState, 'upgrades'>, id: Ap4ZoneId): boolean =>
  AP4_ZONES.find((zone) => zone.id === id)!.open(state);
const insideRect = (p: Vec2, r: Rect): boolean =>
  p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom;
export const ap4ZoneAt = (p: Vec2): Ap4Zone | undefined =>
  AP4_ZONES.find((zone) => zone.rects.some((r) => insideRect(p, r)));
/** The zone of a product's stand; every product's stand opens no later than its listing. */
export const ap4StandZone = (id: ProductId): Ap4ZoneId => ap4ZoneAt(AP4_SHELVES[id])!.id;
/** The open part of the receiving room: the start bay, and all of it with the market wing. */
export const ap4ReceivingLeft = (state: Pick<GameState, 'upgrades'>): number =>
  ap4MarketOpen(state) ? AP4_RECEIVING.room.left : AP4_RECEIVING.startLeft;
/** A pallet place is open when its part of the receiving room is. */
export const ap4PickOpen = (state: Pick<GameState, 'upgrades'>, id: ProductId): boolean =>
  AP4_PICKS[id].x > ap4ReceivingLeft(state);
export const ap4BakeStationBuilt = (state: Pick<GameState, 'upgrades'>): boolean =>
  state.upgrades.expansion >= 3 && ap4MarketOpen(state);

/** Racks, room walls (staff) and the room's closed footprint (shoppers) in this state. */
export function ap4ReceivingSolids(state: Pick<GameState, 'upgrades'>): {
  racks: Rect[];
  walls: Rect[];
  closed: Rect;
} {
  const { room, racks, doors } = AP4_RECEIVING;
  const left = ap4ReceivingLeft(state);
  const wall = 10;
  const walls: Rect[] = [];
  // South wall with the open doors.
  let start = left - wall;
  for (const door of doors.filter((entry) => entry.from > left)) {
    walls.push({
      left: start,
      right: door.from,
      top: room.bottom - wall,
      bottom: room.bottom + wall,
    });
    start = door.to;
  }
  walls.push({
    left: start,
    right: room.right + wall,
    top: room.bottom - wall,
    bottom: room.bottom + wall,
  });
  // East wall: between the room and the back-wall row.
  walls.push({
    left: room.right - wall,
    right: room.right + wall,
    top: room.top - wall,
    bottom: room.bottom + wall,
  });
  return {
    racks: [{ left: left + wall, right: room.right - wall, top: racks.top, bottom: racks.bottom }],
    walls,
    closed: {
      left: left - wall,
      right: room.right + wall,
      top: room.top - wall,
      bottom: room.bottom + wall,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Upgrades in AP4 markets (contract §6.1).

/** Ids whose first level lists a product; their further levels are retired. */
export const AP4_LISTING_UPGRADES: readonly UpgradeId[] = [
  'eggPlots',
  'corn',
  'strawberryBeds',
  'wheatPlots',
  'pasteMachine',
  'coffeeMachine',
  'grillMachine',
  'jamKettle',
  'breadOven',
  'juicePress',
  'dairyMachine',
];
/** Plot ids with no listing role: not sold in AP4. */
export const AP4_RETIRED_UPGRADES: readonly UpgradeId[] = [
  'tomatoPlots',
  'cornPlots',
  'coffeePlots',
  'carrotPlots',
  'cowPlots',
];
/** The most levels an AP4 market can own of `id`, or null when unchanged. */
export const ap4UpgradeLimit = (id: UpgradeId): number | null =>
  AP4_LISTING_UPGRADES.includes(id) ? 1 : AP4_RETIRED_UPGRADES.includes(id) ? 0 : null;

// ---------------------------------------------------------------------------------------------
// Shared interface for rendering (contract §8): read-only, built fresh on each call.

export interface Ap4LayoutView {
  hall: Rect;
  zones: Array<{ id: Ap4ZoneId; rects: Rect[]; open: boolean }>;
  doors: Array<Omit<Ap4Door, 'zone'> & { open: boolean }>;
  receiving: {
    room: Rect;
    startLeft: number;
    /** The open part of the room (x from `openLeft`). */
    openLeft: number;
    racks: Rect[];
    doors: Array<{ from: number; to: number; line: number; open: boolean }>;
    returnPoint: Vec2;
    returnRadius: number;
    pickRadius: number;
    helperHub: Vec2;
  };
  pallets: Record<ProductId, { pick: Vec2; open: boolean; listed: boolean }>;
  stands: Record<ProductId, Vec2>;
  bakeStation: { at: Vec2; built: boolean };
  lot: {
    bays: Array<Ap4Bay & { open: boolean }>;
    modules: Rect[];
    aisles: Rect[];
    sidewalk: Rect;
    corral: Vec2;
  };
  office: { shift: number };
}

export function ap4LayoutView(
  state: Pick<GameState, 'upgrades' | 'unlockedProducts'>,
  openBays: number,
): Ap4LayoutView {
  const left = ap4ReceivingLeft(state);
  const { lot } = { lot: AP4_LOT };
  const moduleWidth = 2 * lot.bay.depth + lot.aisle;
  const bottom = lot.top + lot.depth * lot.bay.width;
  const open = (zone: Ap4ZoneId) => ap4ZoneOpen(state, zone);
  return {
    hall: { ...AP4_HALL },
    zones: AP4_ZONES.map((zone) => ({
      id: zone.id,
      rects: zone.rects.map((r) => ({ ...r })),
      open: zone.open(state),
    })),
    doors: [...AP4_DOORS, AP4_DOCK].map(({ zone, ...door }) => ({
      ...door,
      open: door.id !== 'dock' && open(zone),
    })),
    receiving: {
      room: { ...AP4_RECEIVING.room },
      startLeft: AP4_RECEIVING.startLeft,
      openLeft: left,
      racks: ap4ReceivingSolids(state).racks,
      doors: AP4_RECEIVING.doors.map((door) => ({
        ...door,
        line: AP4_RECEIVING.room.bottom,
        open: door.from > left,
      })),
      returnPoint: { ...AP4_RETURN_POINT },
      returnRadius: AP4_RETURN_RADIUS,
      pickRadius: AP4_PICK_RADIUS,
      helperHub: { ...AP4_HELPER_HUB },
    },
    pallets: Object.fromEntries(
      (Object.keys(AP4_PICKS) as ProductId[]).map((id) => [
        id,
        {
          pick: { ...AP4_PICKS[id] },
          open: ap4PickOpen(state, id),
          listed: state.unlockedProducts.includes(id),
        },
      ]),
    ) as Ap4LayoutView['pallets'],
    stands: Object.fromEntries(
      (Object.keys(AP4_SHELVES) as ProductId[]).map((id) => [id, { ...AP4_SHELVES[id] }]),
    ) as Record<ProductId, Vec2>,
    bakeStation: { at: { ...AP4_BAKE_STATION }, built: ap4BakeStationBuilt(state) },
    lot: {
      bays: AP4_BAYS.map((bay) => ({
        ...bay,
        curb: { ...bay.curb },
        aisleHead: { ...bay.aisleHead },
        open: bay.index < openBays,
      })),
      modules: Array.from({ length: lot.modules }, (_, module) => ({
        left: lot.left + module * moduleWidth,
        right: lot.left + (module + 1) * moduleWidth,
        top: lot.top,
        bottom,
      })),
      aisles: Array.from({ length: lot.modules }, (_, module) => {
        const x = lot.left + module * moduleWidth + lot.bay.depth + lot.aisle / 2;
        return rectangle({ x, y: (lot.top + bottom) / 2 }, lot.aisle / 2, (bottom - lot.top) / 2);
      }),
      sidewalk: {
        left: lot.left,
        right: lot.left + lot.modules * moduleWidth,
        top: AP4_SIDEWALK.top,
        bottom: AP4_SIDEWALK.bottom,
      },
      corral: { ...AP4_CORRAL },
    },
    office: { shift: AP4_OFFICE_SHIFT },
  };
}
