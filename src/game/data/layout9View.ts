/**
 * The shared read-only interface of layout 9 for rendering and UI (AP4G-C1, for AP4G-D). Built
 * fresh on every call from the engine's own geometry: the renderer draws what it gets and never
 * derives walls, solids, spots or pads of its own. Nothing here changes the market.
 *
 * `GameEngine.getLayout9()` returns it for a layout-9 engine. `layout9StageView()` builds it for
 * a named representative stage (LAYOUT9_STAGES) without an engine; the same stages are stored in
 * tests/fixtures/ap4gc/layout9-stages.json.
 */
import { AP4_PICK_RADIUS, AP4_RETURN_RADIUS, ap4LayoutView, ap4UpgradeLimit } from './ap4Layout';
import type { Ap4LayoutView } from './ap4Layout';
import { DEPARTMENTS } from './departmentEconomy';
import type { DepartmentId } from './departments';
import { GAME_CONFIG } from './gameConfig';
import {
  AP4G_LAYOUT,
  CHECKOUT_LANES,
  checkoutCounterRect,
  openCheckoutLanes,
  queueSlot,
  standBuilt,
  type CheckoutLaneSpots,
} from './layout';
import {
  LAYOUT9_DOCK,
  LAYOUT9_DOORS,
  LAYOUT9_INSIDE,
  LAYOUT9_LEAVE_APRON_Y,
  LAYOUT9_MODULES,
  LAYOUT9_OFFICE_SPOTS,
  LAYOUT9_OVEN,
  LAYOUT9_PICKS,
  LAYOUT9_QUEUE,
  LAYOUT9_RETURN_POINT,
  LAYOUT9_SECTIONS,
  layout9DoorOpen,
  layout9HelperHome,
  layout9ListingPadAt,
  layout9Module,
  layout9ModuleOpen,
  layout9OfficeOwned,
  layout9PickModule,
  layout9PickOpen,
  layout9SectionHalf,
  layout9SectionModule,
  layout9SectionRect,
  layout9SellerSpots,
  layout9ShopperSpot,
  layout9PocketZone,
  LAYOUT9_POCKETS_PER_STAND,
  LAYOUT9_FIGURES,
  layout9StandSpot,
  layout9StockFacing,
  layout9Walls,
  type Layout9DoorId,
  type Layout9ModuleId,
  type Layout9ModuleKind,
  type Layout9State,
  type Layout9Trigger,
} from './layout9';
import { PRODUCTS } from './products';
import { PURCHASE_PADS, type PurchasePadId } from './purchasePads';
import { UPGRADES } from './upgrades';
import type { Rect } from './worldLayout';
import type { GameState, ProductId, UpgradeId, Vec2 } from '../types';

export interface Layout9View {
  version: 9;
  /** Bounding box of the fully built building (every module), for framing. */
  footprint: Rect;
  /**
   * Figure envelopes the geometry is checked against (LAYOUT9_FIGURES): half width across the
   * facing, and depth behind (`back`) and ahead (`front`) of the feet. Keep the models inside.
   */
  figures: typeof LAYOUT9_FIGURES;
  /** Every module, open or not. A closed module is not floor: show at most its outline. */
  modules: Array<{
    id: Layout9ModuleId;
    kind: Layout9ModuleKind;
    rects: Rect[];
    open: boolean;
    /** What opens it (any one): for a "coming next" outline. */
    opens: Layout9Trigger[];
    /** Receiving strips: the rack row (a solid for staff). */
    racks?: Rect;
  }>;
  /**
   * Every wall that blocks walking now, 20 thick, by kind. Draw exactly these: outer walls of the
   * open floor, the receiving strips' walls, the annex's and the vault room's walls.
   */
  walls: { outer: Rect[]; receiving: Rect[]; office: Rect[]; vault: Rect[] };
  doors: Array<{
    id: Layout9DoorId;
    kind: 'outer' | 'receiving' | 'office' | 'vault';
    axis: 'horizontal' | 'vertical';
    line: number;
    from: number;
    to: number;
    open: boolean;
  }>;
  /** The delivery dock: a closed roller door, presentation only. */
  dock: { axis: 'horizontal'; line: number; from: number; to: number; open: false };
  /** One counter per department: one or two product sections, all facing south. */
  counters: Array<{
    department: DepartmentId;
    module: Layout9ModuleId;
    /** Envelope of all its sections. Only built sections are solids. */
    rect: Rect;
    sections: Array<{
      product: ProductId;
      /** Centre and half size (135 × 150; bakery 140 × 180). */
      at: Vec2;
      half: Vec2;
      rect: Rect;
      listed: boolean;
      /** Listed and its module open: a solid, stocked and served. */
      built: boolean;
      /** The player's circle: in the aisle behind the pockets (94 in front, 10 east of the middle). */
      serviceSpot: Vec2;
      /** Where a stock worker stands to stock: beside the service spot, east (88 in front). */
      stockSpot: Vec2;
      /** Which way a stock worker at `stockSpot` faces (the egg section's stands beside it). */
      stockFacing: 'north' | 'west';
      /** Five shopper pockets (the most shoppers a stand takes), first row first. */
      pockets: Vec2[];
      /** Where waiting shoppers and their carts stand while the section is built; routes go around it. */
      pocketZone: Rect | null;
      /** Presentation only: up to four sellers behind the display, inside the envelope. */
      sellerSpots: Vec2[];
      /**
       * Where its listing pad stands in this state: at its module's gate, 41 in front of the
       * section, or once listed in the aisle at the section's west end (further levels).
       */
      listingPad: Vec2;
    }>;
    /** The bakery's oven: presentation only, inside the bread section. */
    oven?: { rect: Rect; built: boolean };
  }>;
  receiving: {
    strips: Array<{ module: Layout9ModuleId; rect: Rect; racks: Rect; open: boolean }>;
    returnPoint: Vec2;
    returnRadius: number;
    pickRadius: number;
    /** Where idle stock workers 1–10 wait. */
    helperHomes: Vec2[];
  };
  pallets: Record<
    ProductId,
    { pick: Vec2; open: boolean; listed: boolean; module: Layout9ModuleId }
  >;
  checkout: {
    /** Lanes 1–4 as in layouts 7 and 8, with their counter solids. */
    lanes: Array<CheckoutLaneSpots & { open: boolean; counterRect: Rect }>;
    cash: { store: Vec2; second: Vec2 };
  };
  queue: {
    /** All 50 slots in index order; slot 0 pays at lane 1. */
    slots: Vec2[];
    /** Slots on open floor now: 15 until the queue hall opens, then 50. */
    open: number;
    firstBlock: number;
    /** The free lanes shoppers use to join (never occupied). */
    lanes: { westX: number; northY: number; frontY: number };
  };
  entrance: {
    /** The first step inside the entrance. */
    inside: Vec2;
    /** Where leaving shoppers head inside the hall: by the entrance and by each exit. */
    leaveAprons: { entrance: Vec2; exitWest: Vec2; exitEast: Vec2 };
  };
  lot: Ap4LayoutView['lot'];
  office: {
    /** The annex exists (walls, desk, vault rules) only while owned. */
    owned: boolean;
    rect: Rect;
    vault: Rect;
    desk: Rect;
    door: { axis: 'vertical'; line: number; from: number; to: number };
    vaultDoor: { axis: 'vertical'; line: number; from: number; to: number; barrier: Rect };
    accountantSeat: Vec2;
    vaultDeposit: Vec2;
    vaultCollect: Vec2;
    /** Just outside the annex door. */
    entrance: Vec2;
    accountantPad: Vec2;
    /** Where the annex is bought (AP4G-C2), in the queue hall clear of the snake. */
    purchasePad: Vec2;
  };
  /**
   * Where each pad an AP4 market can use stands in this state, shown or not. Which pads are live
   * (price, gate, hold) still comes from `getPurchasePads()`.
   */
  pads: Partial<Record<PurchasePadId, Vec2>>;
}

/** What the view reads: purchases, and the AP2 lanes bought. */
export type Layout9ViewState = Layout9State & Partial<Pick<GameState, 'ap2'>>;

const copy = (r: Rect): Rect => ({ ...r });
const span = (rects: readonly Rect[]): Rect => ({
  left: Math.min(...rects.map((r) => r.left)),
  right: Math.max(...rects.map((r) => r.right)),
  top: Math.min(...rects.map((r) => r.top)),
  bottom: Math.max(...rects.map((r) => r.bottom)),
});
const doorCentre = (id: Layout9DoorId): Vec2 => {
  const door = LAYOUT9_DOORS.find((entry) => entry.id === id)!;
  return door.axis === 'horizontal'
    ? { x: (door.from + door.to) / 2, y: door.line }
    : { x: door.line, y: (door.from + door.to) / 2 };
};
const doorLine = (id: Layout9DoorId) => {
  const { line, from, to } = LAYOUT9_DOORS.find((entry) => entry.id === id)!;
  return { axis: 'vertical' as const, line, from, to };
};

/** Layout 9 in this state. `openBays`: the market's open parking bays (cartCapacity). */
export function layout9View(state: Layout9ViewState, openBays: number): Layout9View {
  const layout = { ...state, layoutVersion: AP4G_LAYOUT } as GameState;
  const walls = layout9Walls(state);
  const owned = layout9OfficeOwned(state);
  const listed = (id: ProductId) => state.unlockedProducts.includes(id);
  const lanes = openCheckoutLanes(layout).map((lane) => lane.id);
  const queueOpen = layout9ModuleOpen(state, layout9Module('queue'));
  return {
    version: AP4G_LAYOUT,
    footprint: span(LAYOUT9_MODULES.flatMap((module) => module.rects)),
    figures: LAYOUT9_FIGURES,
    modules: LAYOUT9_MODULES.map((module) => ({
      id: module.id,
      kind: module.kind,
      rects: module.rects.map(copy),
      open: layout9ModuleOpen(state, module),
      opens: [...module.opens],
      ...(module.racks ? { racks: copy(module.racks) } : {}),
    })),
    walls: {
      outer: walls.outer.map(copy),
      receiving: walls.receiving.map(copy),
      office: walls.office.map(copy),
      vault: walls.vault.map(copy),
    },
    doors: LAYOUT9_DOORS.map((door) => ({
      id: door.id,
      kind: door.kind,
      axis: door.axis,
      line: door.line,
      from: door.from,
      to: door.to,
      open: layout9DoorOpen(state, door),
    })),
    dock: { ...LAYOUT9_DOCK, open: false },
    counters: DEPARTMENTS.map((department) => {
      const sections = department.products.map((product) => {
        const built = standBuilt(layout, product);
        return {
          product,
          at: { ...LAYOUT9_SECTIONS[product] },
          half: { ...layout9SectionHalf(product) },
          rect: layout9SectionRect(product),
          listed: listed(product),
          built,
          serviceSpot: layout9StandSpot(product),
          stockSpot: layout9StandSpot(product, 65),
          stockFacing: layout9StockFacing(product),
          pockets: Array.from({ length: LAYOUT9_POCKETS_PER_STAND }, (_, index) =>
            layout9ShopperSpot(product, index),
          ),
          pocketZone: built ? layout9PocketZone(product) : null,
          sellerSpots: layout9SellerSpots(product),
          listingPad: layout9ListingPadAt(state, product),
        };
      });
      return {
        department: department.id,
        module: layout9SectionModule(department.products[0]).id,
        rect: span(sections.map((section) => section.rect)),
        sections,
        ...(department.id === 'bakery'
          ? { oven: { rect: copy(LAYOUT9_OVEN), built: standBuilt(layout, 'bread') } }
          : {}),
      };
    }),
    receiving: {
      strips: LAYOUT9_MODULES.filter((module) => module.kind === 'receiving').map((module) => ({
        module: module.id,
        rect: copy(module.rects[0]),
        racks: copy(module.racks!),
        open: layout9ModuleOpen(state, module),
      })),
      returnPoint: { ...LAYOUT9_RETURN_POINT },
      returnRadius: AP4_RETURN_RADIUS,
      pickRadius: AP4_PICK_RADIUS,
      helperHomes: Array.from({ length: 10 }, (_, index) => layout9HelperHome(index + 1)),
    },
    pallets: Object.fromEntries(
      PRODUCTS.map(({ id }) => [
        id,
        {
          pick: { ...LAYOUT9_PICKS[id] },
          open: layout9PickOpen(state, id),
          listed: listed(id),
          module: layout9PickModule(id).id,
        },
      ]),
    ) as Layout9View['pallets'],
    checkout: {
      lanes: CHECKOUT_LANES.map((lane) => ({
        ...structuredClone(lane),
        open: lanes.includes(lane.id),
        counterRect: checkoutCounterRect(layout, lane.counter),
      })),
      cash: { store: { ...GAME_CONFIG.storeCash }, second: { ...GAME_CONFIG.secondCash } },
    },
    queue: {
      slots: Array.from({ length: GAME_CONFIG.customerMax }, (_, index) =>
        queueSlot(layout, index),
      ),
      open: queueOpen ? GAME_CONFIG.customerMax : LAYOUT9_QUEUE.firstBlock,
      firstBlock: LAYOUT9_QUEUE.firstBlock,
      lanes: {
        westX: LAYOUT9_QUEUE.westLaneX,
        northY: LAYOUT9_QUEUE.northLaneY,
        frontY: LAYOUT9_QUEUE.frontLaneY,
      },
    },
    entrance: {
      inside: { ...LAYOUT9_INSIDE },
      leaveAprons: {
        entrance: { x: doorCentre('entrance').x, y: LAYOUT9_LEAVE_APRON_Y },
        exitWest: { x: doorCentre('exitWest').x, y: LAYOUT9_LEAVE_APRON_Y },
        exitEast: { x: doorCentre('exitEast').x, y: LAYOUT9_LEAVE_APRON_Y },
      },
    },
    lot: ap4LayoutView(state, openBays).lot,
    office: {
      owned,
      rect: copy(LAYOUT9_OFFICE_SPOTS.rect),
      vault: copy(LAYOUT9_OFFICE_SPOTS.vault),
      desk: copy(LAYOUT9_OFFICE_SPOTS.desk),
      door: doorLine('office'),
      vaultDoor: { ...doorLine('vault'), barrier: copy(LAYOUT9_OFFICE_SPOTS.vaultDoor.barrier) },
      accountantSeat: { ...LAYOUT9_OFFICE_SPOTS.accountantSeat },
      vaultDeposit: { ...LAYOUT9_OFFICE_SPOTS.vaultDeposit },
      vaultCollect: { ...LAYOUT9_OFFICE_SPOTS.vaultCollect },
      entrance: { ...LAYOUT9_OFFICE_SPOTS.entrance },
      accountantPad: { ...LAYOUT9_OFFICE_SPOTS.accountantPad },
      purchasePad: { ...LAYOUT9_OFFICE_SPOTS.purchasePad },
    },
    pads: Object.fromEntries(
      PURCHASE_PADS.filter((pad) => ap4UpgradeLimit(pad.upgrade) !== 0).map((pad) => [
        pad.id,
        pad.position(layout),
      ]),
    ),
  };
}

// ---------------------------------------------------------------------------------------------
// Representative stages (fixture data for AP4G-D).

export interface Layout9Stage {
  id: 'start' | 'egg' | 'expansion1' | 'expansion2' | 'expansion3' | 'final';
  title: string;
  /**
   * Owned levels; every other upgrade is 0. `office` is the annex: `layout9StageState` turns it
   * into the market's `officeAnnex` (AP4G-C2).
   */
  upgrades: Partial<Record<UpgradeId | 'office', number>>;
  listed: ProductId[];
  /** AP2 checkout lanes 3 and 4 bought. */
  lanes: number;
  /** Open parking bays at this stage. */
  bays: number;
}

/** A plausible purchase sequence from the first minute to the full market. */
export const LAYOUT9_STAGES: readonly Layout9Stage[] = [
  { id: 'start', title: 'New market', upgrades: {}, listed: ['tomato'], lanes: 0, bays: 8 },
  {
    id: 'egg',
    title: 'Eggs listed, cashier hired',
    upgrades: { eggPlots: 1, cashier: 1 },
    listed: ['tomato', 'egg'],
    lanes: 0,
    bays: 10,
  },
  {
    id: 'expansion1',
    title: 'Expansion 1: queue hall, corn and paste',
    upgrades: { expansion: 1, eggPlots: 1, corn: 1, pasteMachine: 1, cashier: 2, helpers: 1 },
    listed: ['tomato', 'egg', 'corn', 'tomatoPaste'],
    lanes: 0,
    bays: 16,
  },
  {
    id: 'expansion2',
    title: 'Expansion 2: coffee and berries',
    upgrades: {
      expansion: 2,
      eggPlots: 1,
      corn: 1,
      pasteMachine: 1,
      coffeeMachine: 1,
      strawberryBeds: 1,
      cashier: 3,
      helpers: 2,
    },
    listed: ['tomato', 'egg', 'corn', 'tomatoPaste', 'coffee', 'groundCoffee', 'strawberry'],
    lanes: 0,
    bays: 24,
  },
  {
    id: 'expansion3',
    title: 'Expansion 3: garden, grill, bakery and the office annex',
    upgrades: {
      expansion: 3,
      eggPlots: 1,
      corn: 1,
      pasteMachine: 1,
      coffeeMachine: 1,
      strawberryBeds: 1,
      jamKettle: 1,
      grillMachine: 1,
      juicePress: 1,
      wheatPlots: 1,
      breadOven: 1,
      cashier: 4,
      helpers: 4,
      office: 1,
      accountant: 1,
    },
    listed: [
      'tomato',
      'egg',
      'corn',
      'tomatoPaste',
      'coffee',
      'groundCoffee',
      'strawberry',
      'jam',
      'grilledCorn',
      'carrot',
      'carrotJuice',
      'wheat',
      'bread',
    ],
    lanes: 0,
    bays: 32,
  },
  {
    id: 'final',
    title: 'Expansion 4: dairy, every checkout lane',
    upgrades: {
      expansion: 4,
      eggPlots: 1,
      corn: 1,
      pasteMachine: 1,
      coffeeMachine: 1,
      strawberryBeds: 1,
      jamKettle: 1,
      grillMachine: 1,
      juicePress: 1,
      wheatPlots: 1,
      breadOven: 1,
      dairyMachine: 1,
      cashier: 8,
      secondCashier: 1,
      helpers: 8,
      office: 1,
      accountant: 3,
    },
    listed: PRODUCTS.map(({ id }) => id),
    lanes: 2,
    bays: 50,
  },
];

/** The purchases of a stage as a market state (every other upgrade 0). */
export function layout9StageState(stage: Layout9Stage): Layout9ViewState {
  const upgrades = Object.fromEntries(UPGRADES.map(({ id }) => [id, 0])) as Record<
    UpgradeId,
    number
  >;
  const { office, ...levels } = stage.upgrades;
  Object.assign(upgrades, levels);
  return {
    upgrades,
    unlockedProducts: [...stage.listed],
    ap2: { checkoutLanes: stage.lanes } as GameState['ap2'],
    // `office` names the annex: a market owns it as `officeAnnex` (AP4G-C2).
    ...(office ? { officeAnnex: { source: 'grant' as const, paid: 0, at: 0 } } : {}),
  };
}
export const layout9StageView = (id: Layout9Stage['id']): Layout9View => {
  const stage = LAYOUT9_STAGES.find((entry) => entry.id === id)!;
  return layout9View(layout9StageState(stage), stage.bays);
};
