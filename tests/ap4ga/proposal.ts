/**
 * AP4G-A: the proposed compact, staged supermarket ("layout 9 draft") as isolated data, with the
 * same wall rule and route search as the engine, so its floor and routes can be compared with
 * layout 8 stage by stage. Nothing here is used by the game; AP4G-C implements the accepted
 * version in src/ (docs/AP4GA_LAYOUT_ECONOMY.md §3).
 *
 * Grammar kept from layout 8: stands 156 × 88 facing south (staff spot y + 50, shopper pockets
 * from y + 75), a staff-only receiving strip with pallets on the north side, checkout lanes and
 * the snake of layout 8 unchanged, the front wall at y 1100 with the lot outside unchanged.
 * Changed: stands sit in modules of one column (200 wide, three stands deep, receiving at the
 * head) that open one at a time with the purchases that list their products; every pallet stands
 * at the head of its own column; the office is a small annex bought late.
 */
import { GAME_CONFIG } from '../../src/game/data/gameConfig';
import { compactQueueSlot } from '../../src/game/data/layout';
import { crossesRect, type Rect } from '../../src/game/data/worldLayout';
import type { ProductId, UpgradeId, Vec2 } from '../../src/game/types';

export type ProposalStageId =
  'start' | 'eggs' | 'corn' | 'expansion2' | 'expansion3' | 'expansion4';

/** What opens a part of the building. */
export type ProposalTrigger =
  'start' | 'expansion1' | 'expansion2' | 'expansion3' | 'secondCheckout' | 'office';

export interface ProposalModule {
  id: string;
  rect: Rect;
  opens: ProposalTrigger;
  /** Receiving strip at the head of a stand column (staff only). */
  receiving?: Rect;
  /** Door from the receiving strip to the column's east service gap. */
  receivingDoor?: { from: number; to: number };
}

const COLUMN = 200;
const STAND = { x: 78, y: 44 } as const;
const RECEIVING = { top: 460, bottom: 560, racks: { top: 470, bottom: 500 }, pickY: 530 };
/** Column centres, east to west: c0 is the start column next to the checkouts. */
const COLUMNS = [1180, 980, 780, 580, 380] as const;
/** Row centres: front (by the entrance), middle, back (by the receiving strip). */
const ROWS = [960, 790, 620] as const;

const column = (index: number, opens: ProposalTrigger): ProposalModule => {
  const centre = COLUMNS[index];
  // c0 is 40 wider on its east side: a service gap next to the checkout block's wall.
  const left = centre - COLUMN / 2;
  const right = index === 0 ? centre + 140 : centre + COLUMN / 2;
  const door =
    index === 0 ? { from: centre + 90, to: centre + 130 } : { from: centre + 80, to: centre + 120 };
  return {
    id: `c${index}`,
    rect: { left, right, top: RECEIVING.top, bottom: 1100 },
    opens,
    receiving: { left, right, top: RECEIVING.top, bottom: RECEIVING.bottom },
    receivingDoor: door,
  };
};

export const PROPOSAL = {
  columns: COLUMNS,
  rows: ROWS,
  receiving: RECEIVING,
  modules: [
    column(0, 'start'),
    column(1, 'expansion1'),
    column(2, 'expansion2'),
    column(3, 'expansion3'),
    column(4, 'expansion3'),
    // Checkout block: lane 1, the snake's first 15 slots, the cash pile, lane 4's place.
    { id: 'front', rect: { left: 1320, right: 1760, top: 740, bottom: 1100 }, opens: 'start' },
    // Snake slots 15–49 (layout 8's four rows of nine): needed once bays can exceed 15.
    { id: 'queue', rect: { left: 1320, right: 1760, top: 580, bottom: 740 }, opens: 'expansion1' },
    // Layout 8's east wing with lanes 2 and 3, unchanged (its north part carries the snake's
    // east lane, COMPACT_QUEUE.eastLaneX): opened by the second checkout itself.
    {
      id: 'checkouts',
      rect: { left: 1760, right: 2100, top: 580, bottom: 1100 },
      opens: 'secondCheckout',
    },
    // The late office annex: marketing desk, accountant, vault.
    { id: 'office', rect: { left: 1320, right: 1760, top: 300, bottom: 580 }, opens: 'office' },
  ] as ProposalModule[],
  /** Stand slots: departments side by side, products in the column their listing opens. */
  stands: {
    tomato: { x: COLUMNS[0], y: ROWS[1] },
    egg: { x: COLUMNS[0], y: ROWS[0] },
    corn: { x: COLUMNS[0], y: ROWS[2] },
    tomatoPaste: { x: COLUMNS[1], y: ROWS[1] },
    coffee: { x: COLUMNS[1], y: ROWS[0] },
    grilledCorn: { x: COLUMNS[1], y: ROWS[2] },
    strawberry: { x: COLUMNS[2], y: ROWS[0] },
    jam: { x: COLUMNS[2], y: ROWS[1] },
    groundCoffee: { x: COLUMNS[2], y: ROWS[2] },
    carrot: { x: COLUMNS[3], y: ROWS[0] },
    carrotJuice: { x: COLUMNS[3], y: ROWS[1] },
    wheat: { x: COLUMNS[3], y: ROWS[2] },
    milk: { x: COLUMNS[4], y: ROWS[0] },
    cheese: { x: COLUMNS[4], y: ROWS[1] },
    bread: { x: COLUMNS[4], y: ROWS[2] },
  } satisfies Record<ProductId, Vec2>,
  doors: [
    { id: 'entrance', axis: 'horizontal', line: 1100, from: 1120, to: 1240, opens: 'start' },
    { id: 'exitWest', axis: 'horizontal', line: 1100, from: 1260, to: 1340, opens: 'start' },
    {
      id: 'exitEast',
      axis: 'horizontal',
      line: 1100,
      from: 1810,
      to: 1870,
      opens: 'secondCheckout',
    },
  ] as const,
  /** Inner door from the queue hall into the office annex (staff and the player only). */
  officeDoor: { line: 580, from: 1500, to: 1580 },
  office: {
    marketingDesk: { x: 1400, y: 400 },
    accountantDesk: { x: 1540, y: 400 },
    vault: { left: 1620, right: 1760, top: 300, bottom: 460 } as Rect,
    vaultDoor: { line: 460, from: 1660, to: 1720 },
    vaultCollect: { x: 1690, y: 510 },
  },
  inside: { x: 1180, y: 1060 },
  leaveApron: { x: 1300, y: 1075 },
  storeCash: { ...GAME_CONFIG.storeCash },
  helperHub: { x: 1300, y: 530 },
  returnPoint: { x: 1300, y: 600 },
} as const;

/**
 * A product's pallet: at the head of its stand's column, 60 apart, the first one next to the
 * column's receiving door. The front row's goods (the longest walk) lie nearest the door; in
 * the start column the tomatoes do, the busiest goods of the opening minutes.
 */
export function proposalPick(id: ProductId): Vec2 {
  const stand = PROPOSAL.stands[id];
  const index = COLUMNS.indexOf(stand.x as (typeof COLUMNS)[number]);
  const row = ROWS.indexOf(stand.y as (typeof ROWS)[number]);
  const door = PROPOSAL.modules[index].receivingDoor!;
  const slot = index === 0 ? [1, 0, 2][row] : row;
  return { x: door.from - 10 - 60 * slot, y: RECEIVING.pickY };
}
export const proposalStandSpot = (id: ProductId): Vec2 => ({
  x: PROPOSAL.stands[id].x,
  y: PROPOSAL.stands[id].y + 50,
});
export const proposalShopperSpot = (id: ProductId): Vec2 => ({
  x: PROPOSAL.stands[id].x,
  y: PROPOSAL.stands[id].y + 75,
});

/** The purchases a stage stands for (the same sets as the layout-8 audit). */
export interface ProposalState {
  upgrades: Partial<Record<UpgradeId, number>>;
  listed: readonly ProductId[];
  office: boolean;
}

export const proposalOpen = (state: ProposalState, trigger: ProposalTrigger): boolean => {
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
    case 'secondCheckout':
      return (state.upgrades.secondCashier ?? 0) > 0;
    case 'office':
      return state.office;
  }
};

const inside = (p: Vec2, r: Rect) => p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom;
const rectangle = (at: Vec2, hx: number, hy: number): Rect => ({
  left: at.x - hx,
  right: at.x + hx,
  top: at.y - hy,
  bottom: at.y + hy,
});

/**
 * Outer walls: layout.ts `zoneWalls` (10-unit cells; a cell is wall where exactly one side is
 * open floor and no door is open), repeated here because it is not exported.
 */
function walls(
  rects: readonly Rect[],
  doors: ReadonlyArray<{ axis: 'horizontal' | 'vertical'; line: number; from: number; to: number }>,
): Rect[] {
  const open = (x: number, y: number) => rects.some((r) => inside({ x, y }, r));
  const result: Rect[] = [];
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
      for (let at = edge.from; at < edge.to; at += 10) {
        const mid = at + 5;
        const [a, b] =
          edge.axis === 'horizontal'
            ? [open(mid, edge.line - 1), open(mid, edge.line + 1)]
            : [open(edge.line - 1, mid), open(edge.line + 1, mid)];
        const door = doors.some(
          (d) => d.axis === edge.axis && d.line === edge.line && mid > d.from && mid < d.to,
        );
        if (a !== b && !door) start ??= at;
        else flush(at);
      }
      flush(edge.to);
    }
  }
  return result;
}

/** A horizontal wall from `left` to `right` at `line`, with gaps. */
function wallWithGaps(
  line: number,
  left: number,
  right: number,
  gaps: ReadonlyArray<{ from: number; to: number }>,
): Rect[] {
  const result: Rect[] = [];
  let start = left;
  for (const gap of [...gaps].sort((a, b) => a.from - b.from)) {
    if (gap.from > start)
      result.push({ left: start, right: gap.from, top: line - 10, bottom: line + 10 });
    start = Math.max(start, gap.to);
  }
  if (right > start) result.push({ left: start, right, top: line - 10, bottom: line + 10 });
  return result;
}

export interface ProposalStage {
  modules: ProposalModule[];
  rects: Rect[];
  /** Outer walls, receiving and office walls (for drawing). */
  walls: Rect[];
  racks: Rect;
  stands: ProductId[];
  counters: Vec2[];
  solids: { staff: Rect[]; customers: Rect[]; manager: Rect[] };
  /** Snake slots this stage can use (all slots up to the bays it can have). */
  queueSlots: Vec2[];
}

/** The geometry of one stage. */
export function proposalStage(state: ProposalState): ProposalStage {
  const modules = PROPOSAL.modules.filter((module) => proposalOpen(state, module.opens));
  const rects = modules.map((module) => module.rect);
  const doors = PROPOSAL.doors.filter((door) => proposalOpen(state, door.opens));
  const outer = walls(rects, doors);
  const stands = state.listed.filter((id) =>
    modules.some((module) => inside(PROPOSAL.stands[id], module.rect)),
  );
  const standSolids = stands.map((id) => rectangle(PROPOSAL.stands[id], STAND.x, STAND.y));
  const counters: Vec2[] = [
    GAME_CONFIG.checkout,
    ...((state.upgrades.secondCashier ?? 0) > 0 ? [GAME_CONFIG.secondCheckout] : []),
  ];
  const counterSolids = counters.map((c) => ({
    left: c.x - 37,
    right: c.x + 37,
    top: c.y - 53,
    bottom: c.y + 35,
  }));
  // Receiving: one strip across the open columns, its south wall with a door per column, racks.
  const strips = modules.filter((module) => module.receiving);
  const left = Math.min(...strips.map((module) => module.receiving!.left));
  const right = Math.max(...strips.map((module) => module.receiving!.right));
  const receivingWalls = wallWithGaps(
    RECEIVING.bottom,
    left - 10,
    right + 10,
    strips.map((module) => module.receivingDoor!),
  );
  // Its east wall faces the queue hall and the office annex.
  receivingWalls.push({
    left: right - 10,
    right: right + 10,
    top: RECEIVING.top - 10,
    bottom: 580,
  });
  const racks: Rect = {
    left: left + 10,
    right: right - 10,
    top: RECEIVING.racks.top,
    bottom: RECEIVING.racks.bottom,
  };
  const receivingClosed: Rect = {
    left: left - 10,
    right: right + 10,
    top: RECEIVING.top - 10,
    bottom: RECEIVING.bottom + 10,
  };
  // Office annex: its south wall with the door; desks; the vault (open to the manager only).
  const officeSolids: Rect[] = [];
  const officeClosed: Rect[] = [];
  let vault: Rect[] = [];
  if (state.office) {
    const { officeDoor, office } = PROPOSAL;
    officeSolids.push(...wallWithGaps(officeDoor.line, 1320, 1760, [officeDoor]));
    officeSolids.push(
      rectangle(office.marketingDesk, 40, 20),
      rectangle(office.accountantDesk, 40, 20),
    );
    officeSolids.push(
      ...wallWithGaps(office.vaultDoor.line, office.vault.left, office.vault.right, [
        office.vaultDoor,
      ]),
      {
        left: office.vault.left - 10,
        right: office.vault.left + 10,
        top: office.vault.top,
        bottom: office.vault.bottom + 10,
      },
    );
    vault = [{ ...office.vault }];
    officeClosed.push({ left: 1310, right: 1770, top: 290, bottom: 590 });
  }
  const common = [...outer, ...standSolids, ...counterSolids];
  // Bays: 8 + 3 per expansion + carts (levels 1–7 without a gate): at most 15 before
  // expansion 1, up to the cap of 50 after it.
  const bays = (state.upgrades.expansion ?? 0) >= 1 ? GAME_CONFIG.customerMax : 15;
  return {
    modules,
    rects,
    walls: [
      ...outer,
      ...receivingWalls,
      ...officeSolids.filter((r) => r.bottom - r.top <= 20 || r.right - r.left <= 20),
    ],
    racks,
    stands,
    counters,
    solids: {
      staff: [...common, ...receivingWalls, racks, ...officeSolids, ...vault],
      manager: [...common, ...receivingWalls, racks, ...officeSolids],
      customers: [...common, receivingClosed, ...officeClosed],
    },
    queueSlots: Array.from({ length: bays }, (_, index) => compactQueueSlot(index)),
  };
}

/**
 * Shortest walk through `solids`: Navigation.walkRoute's visibility graph (nodes 10 units off
 * every solid's corners inside the world bounds, straight edges that cross no solid, A*).
 * Returns the length, or Infinity when there is no route.
 */
export function proposalRoute(solids: readonly Rect[], from: Vec2, to: Vec2): number {
  const clear = (a: Vec2, b: Vec2) => !solids.some((r) => crossesRect(a, b, r));
  if (clear(from, to)) return Math.hypot(to.x - from.x, to.y - from.y);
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
    if (next < 0) return Infinity;
    if (next === finish) return cost[finish];
    done[next] = true;
    for (let i = 0; i < nodes.length; i++) {
      if (done[i] || !clear(nodes[next], nodes[i])) continue;
      const step = cost[next] + Math.hypot(nodes[i].x - nodes[next].x, nodes[i].y - nodes[next].y);
      if (step < cost[i]) cost[i] = step;
    }
  }
}

const area = (r: Rect) => (r.right - r.left) * (r.bottom - r.top);
const mean = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

/** Floor, fixtures and routes of one proposal stage: the measures of the layout-8 audit. */
export function proposalAudit(state: ProposalState) {
  const stage = proposalStage(state);
  const hall = stage.modules
    .filter((module) => module.id !== 'office')
    .reduce((sum, module) => sum + area(module.rect), 0);
  const receiving = stage.modules.reduce(
    (sum, module) => sum + (module.receiving ? area(module.receiving) : 0),
    0,
  );
  const office = stage.modules.some((module) => module.id === 'office')
    ? area(PROPOSAL.modules.find((module) => module.id === 'office')!.rect)
    : 0;
  const fixtures = stage.stands.length * 4 * STAND.x * STAND.y + stage.counters.length * 74 * 88;
  const salesFloor = hall - receiving;
  const supply = stage.stands.map((id) =>
    proposalRoute(stage.solids.manager, proposalPick(id), proposalStandSpot(id)),
  );
  const head = stage.queueSlots[0];
  const shopping = stage.stands.map((id) => {
    const pocket = proposalShopperSpot(id);
    return (
      proposalRoute(stage.solids.customers, PROPOSAL.inside, pocket) +
      proposalRoute(stage.solids.customers, pocket, head)
    );
  });
  const leave = proposalRoute(stage.solids.customers, head, PROPOSAL.leaveApron);
  const cash = proposalRoute(stage.solids.manager, proposalStandSpot('tomato'), PROPOSAL.storeCash);
  const toVault = state.office
    ? proposalRoute(stage.solids.manager, PROPOSAL.storeCash, PROPOSAL.office.vaultCollect)
    : null;
  const xs = stage.stands.map((id) => PROPOSAL.stands[id].x);
  const ys = stage.stands.map((id) => PROPOSAL.stands[id].y);
  const queueOutside = stage.queueSlots.filter(
    (slot) => !stage.rects.some((r) => inside(slot, r)),
  ).length;
  return {
    listed: stage.stands.length,
    hall,
    receiving,
    office,
    salesFloor,
    fixtures,
    free: salesFloor - fixtures,
    perStand: hall / Math.max(1, stage.stands.length),
    supply: mean(supply),
    supplyMax: Math.max(0, ...supply),
    shopping: mean(shopping),
    leave,
    cash,
    toVault,
    spread: xs.length ? Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys) : 0,
    queueOutside,
  };
}

/** Consistency checks of one stage: what AP4G-C must keep when it builds the layout. */
export function proposalProblems(state: ProposalState): string[] {
  const stage = proposalStage(state);
  const problems: string[] = [];
  const onFloor = (p: Vec2) => stage.rects.some((r) => inside(p, r));
  const free = (p: Vec2, solids: readonly Rect[]) => !solids.some((r) => crossesRect(p, p, r));
  for (const id of state.listed) {
    if (!stage.stands.includes(id)) problems.push(`${id}: listed but its column is closed`);
    else {
      for (const [name, p] of [
        ['staff spot', proposalStandSpot(id)],
        ['pocket', proposalShopperSpot(id)],
        ['pallet', proposalPick(id)],
      ] as const)
        if (
          !onFloor(p) ||
          !free(p, name === 'pocket' ? stage.solids.customers : stage.solids.staff)
        )
          problems.push(`${id}: ${name} not on free floor`);
      if (
        !Number.isFinite(
          proposalRoute(stage.solids.manager, proposalPick(id), proposalStandSpot(id)),
        )
      )
        problems.push(`${id}: no supply route`);
      if (
        !Number.isFinite(
          proposalRoute(stage.solids.customers, PROPOSAL.inside, proposalShopperSpot(id)),
        )
      )
        problems.push(`${id}: no shopper route`);
    }
  }
  for (const [index, slot] of stage.queueSlots.entries())
    if (!onFloor(slot) || !free(slot, stage.solids.customers))
      problems.push(`queue slot ${index} not on free floor`);
  for (let a = 0; a < stage.stands.length; a++)
    for (let b = a + 1; b < stage.stands.length; b++) {
      const p = PROPOSAL.stands[stage.stands[a]];
      const q = PROPOSAL.stands[stage.stands[b]];
      if (Math.abs(p.x - q.x) < 2 * STAND.x + 40 && Math.abs(p.y - q.y) < 2 * STAND.y + 60)
        problems.push(`${stage.stands[a]} and ${stage.stands[b]} too close`);
    }
  return problems;
}
