/**
 * AP4G-A measurements (docs/AP4G_PRODUCT_QUALITY.md, AP4G-A): an audit of layout 8 and of the
 * AP4 economy on the production engine, plus the proposed compact layout as isolated data.
 * Nothing in src/ is changed; variants are set on the exported curve objects for one run and
 * restored afterwards.
 *
 * `AP4GA_MEASURE=docs/ap4ga-measurements.md npx vitest run tests/ap4ga-measure.test.ts` writes
 * the report (several minutes); format it with Prettier afterwards. Without the variable every
 * test is skipped. The bot (tests/sim/ap2/ap2Bot.ts) is not a human player: its timings show
 * where an average player waits, not how the game feels.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AP4_HALL,
  AP4_INSIDE,
  AP4_PICKS,
  AP4_RECEIVING,
  AP4_SHELF_HALF,
  AP4_ZONES,
  AP4_BAKE_STATION,
  AP4_DOORS,
  AP4_SHELVES,
  ap4ArrivalPath,
  ap4BakeStationBuilt,
  ap4ReceivingSolids,
  ap4LeaveApron,
  ap4ReceivingLeft,
  ap4ZoneOpen,
} from '../src/game/data/ap4Layout';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import {
  layoutSolids,
  openCheckoutLanes,
  queueSlot,
  shopperSpot,
  standBuilt,
  standSpot,
  storeWalls,
} from '../src/game/data/layout';
import { departmentOfProduct } from '../src/game/data/departmentEconomy';
import {
  OFFICE,
  OFFICE_ROOMS,
  officeAt,
  officeShift,
  officeWallsAt,
} from '../src/game/data/office';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import { walkRoute } from '../src/game/systems/Navigation';
import { createInitialState } from '../src/game/systems/SaveSystem';
import type { Rect } from '../src/game/data/worldLayout';
import type { GameState, ProductId, UpgradeId, Vec2 } from '../src/game/types';
import {
  PROPOSAL,
  proposalAudit,
  proposalPick,
  proposalProblems,
  proposalRoute,
  proposalStage,
  type ProposalStageId,
  type ProposalState,
} from './ap4ga/proposal';
import { svgPanels, type Panel, type Shape } from './ap4ga/svg';

const REPORT = process.env.AP4GA_MEASURE;
const lines: string[] = [];
export const out = (text = '') => {
  lines.push(text);
  if (REPORT) writeFileSync(REPORT, lines.join('\n') + '\n');
};
export const fixture = (name: string) =>
  JSON.parse(readFileSync(`tests/fixtures/ap4a/${name}.json`, 'utf8')) as unknown;
const k = (value: number) => `${Math.round(value / 1000)}k`;
const len = (from: Vec2, path: readonly Vec2[]) => {
  let total = 0;
  let at = from;
  for (const point of path) {
    total += Math.hypot(point.x - at.x, point.y - at.y);
    at = point;
  }
  return total;
};
const area = (r: Rect) => (r.right - r.left) * (r.bottom - r.top);
const mean = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

/** Layout-8 stages: the purchases of a typical opening order (bot runs, AP4D/E). */
export const LAYOUT8_STAGES: Array<{
  id: ProposalStageId;
  title: string;
  upgrades: Partial<Record<UpgradeId, number>>;
}> = [
  { id: 'start', title: 'Start: tomatoes, checkout 1', upgrades: {} },
  { id: 'eggs', title: 'Eggs listed', upgrades: { eggPlots: 1 } },
  {
    id: 'corn',
    title: 'Corn listed, cashier, expansion 1, tomato cans',
    upgrades: { eggPlots: 1, corn: 1, cashier: 1, expansion: 1, pasteMachine: 1 },
  },
  {
    id: 'expansion2',
    title: 'Expansion 2: coffee, strawberries, jam',
    upgrades: {
      eggPlots: 1,
      corn: 1,
      cashier: 1,
      expansion: 2,
      pasteMachine: 1,
      coffeeMachine: 1,
      strawberryBeds: 1,
      jamKettle: 1,
    },
  },
  {
    id: 'expansion3',
    title: 'Expansion 3: carrots, bakery, juice, grilled corn; second checkout',
    upgrades: {
      eggPlots: 1,
      corn: 1,
      cashier: 1,
      expansion: 3,
      pasteMachine: 1,
      coffeeMachine: 1,
      strawberryBeds: 1,
      jamKettle: 1,
      wheatPlots: 1,
      breadOven: 1,
      juicePress: 1,
      grillMachine: 1,
      secondCashier: 1,
    },
  },
  {
    id: 'expansion4',
    title: 'Expansion 4: dairy, all 15 products',
    upgrades: {
      eggPlots: 1,
      corn: 1,
      cashier: 1,
      expansion: 4,
      pasteMachine: 1,
      coffeeMachine: 1,
      strawberryBeds: 1,
      jamKettle: 1,
      wheatPlots: 1,
      breadOven: 1,
      juicePress: 1,
      grillMachine: 1,
      secondCashier: 1,
      dairyMachine: 1,
    },
  },
];

export function layout8State(upgrades: Partial<Record<UpgradeId, number>>): GameState {
  const state = createInitialState('ap4');
  Object.assign(state.upgrades, upgrades);
  applyUpgradeEffects(state);
  return state;
}

/** Floor, fixtures and routes of one layout-8 state. */
export function layout8Audit(state: GameState) {
  const listed = state.unlockedProducts.filter((id) => standBuilt(state, id));
  const zones = AP4_ZONES.filter((zone) => ap4ZoneOpen(state, zone.id));
  const hall = zones.reduce((sum, zone) => sum + zone.rects.reduce((s, r) => s + area(r), 0), 0);
  const { room } = AP4_RECEIVING;
  const receiving = (room.right - ap4ReceivingLeft(state)) * (room.bottom - room.top);
  const stand = 4 * AP4_SHELF_HALF.x * AP4_SHELF_HALF.y;
  const counters = openCheckoutLanes(state).length * 74 * 88;
  const bake = state.upgrades.expansion >= 3 && zones.some((zone) => zone.id === 'market');
  const fixtures = listed.length * stand + counters + (bake ? stand : 0);
  const salesFloor = hall - receiving;
  const supply = listed.map((id) =>
    len(AP4_PICKS[id], walkRoute(state, AP4_PICKS[id], standSpot(state, id), 'manager')),
  );
  const head = queueSlot(state, 0);
  const shopping = listed.map((id) => {
    const pocket = shopperSpot(state, id, 0);
    return (
      len(AP4_INSIDE, walkRoute(state, AP4_INSIDE, pocket, 'public')) +
      len(pocket, walkRoute(state, pocket, head, 'public'))
    );
  });
  const apron = ap4LeaveApron(1);
  const leave = len(head, walkRoute(state, head, apron, 'public'));
  const outside = len(ap4ArrivalPath(0)[0], ap4ArrivalPath(0).slice(1));
  const tomatoSpot = standSpot(state, 'tomato');
  const cash = len(tomatoSpot, walkRoute(state, tomatoSpot, GAME_CONFIG.storeCash, 'manager'));
  const vault = officeAt(state).vaultCollect;
  const toVault = len(
    GAME_CONFIG.storeCash,
    walkRoute(state, GAME_CONFIG.storeCash, vault, 'manager'),
  );
  // The bounding box of the built stands: how far apart departments stand.
  const xs = listed.map((id) => standSpot(state, id).x);
  const ys = listed.map((id) => standSpot(state, id).y);
  return {
    listed: listed.length,
    hall,
    receiving,
    salesFloor,
    fixtures,
    free: salesFloor - fixtures,
    perStand: hall / Math.max(1, listed.length),
    supply: mean(supply),
    supplyMax: Math.max(0, ...supply),
    shopping: mean(shopping),
    leave,
    outside,
    cash,
    toVault,
    spread: listed.length
      ? Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)
      : 0,
    solids: layoutSolids(state, 'customers').length,
  };
}

describe.skipIf(!REPORT)('AP4G-A measurements (opt-in)', () => {
  it('layout 8 and the proposal: floor and routes by stage', () => {
    out('# AP4G-A measurements');
    out();
    out(
      'Generated by `tests/ap4ga-measure.test.ts` on the production engine (`AP4GA_MEASURE=<file> npx vitest run tests/ap4ga-measure.test.ts`). Deterministic. Lengths in world units (player 235/s, shoppers 110/s inside, 330/s outside, workers 140/s at speed level 0). The bot is not a human player.',
    );
    out();
    out('## Layout 8 by stage');
    out();
    out(
      'Hall: open floor of the building (zones). Receiving: its open part (staff only). Fixtures: stands, the bake station and checkout counters. Supply: pallet to staff spot of each listed stand (staff route, mean and longest). Shopping: inside the entrance to the stand pocket and on to the head of the snake (mean over listed stands). Leave: snake head to exit apron. Vault: checkout-1 cash to the vault collection point.',
    );
    out();
    out(
      '| Stage | Stands | Hall | Receiving | Sales floor | Free floor | Hall per stand | Supply mean / max | Shopping | Leave | Cash walk | Vault walk |',
    );
    out('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const stage of LAYOUT8_STAGES) {
      const audit = layout8Audit(layout8State(stage.upgrades));
      out(
        `| ${stage.title} | ${audit.listed} | ${k(audit.hall)} | ${k(audit.receiving)} | ${k(audit.salesFloor)} | ${k(audit.free)} (${Math.round((audit.free / audit.salesFloor) * 100)} %) | ${k(audit.perStand)} | ${Math.round(audit.supply)} / ${Math.round(audit.supplyMax)} | ${Math.round(audit.shopping)} | ${Math.round(audit.leave)} | ${Math.round(audit.cash)} | ${Math.round(audit.toVault)} |`,
      );
    }
    out();
    const office = OFFICE_ROOMS.reduce((sum, room) => sum + area(room), 0);
    const shift = officeShift(layout8State({}));
    out(
      `Office building (present from the start): ${k(800 * 860)} units² at x ${OFFICE.bounds.left + shift} … ${OFFICE.bounds.right + shift}, y ${OFFICE.bounds.top} … ${OFFICE.bounds.bottom}, outside the hall (four rooms ${k(office)}). Its door on the hall's west wall (x ${AP4_HALL.left}) opens with the market wing; before that the way in runs outdoors.`,
    );
    out();
    out('## Proposal by stage (same purchases, same measures)');
    out();
    out(
      'The office annex is bought late in the proposal: it appears in the last row only. Queue slots off the floor counts snake slots the stage can need (15 before expansion 1, 50 after) that do not lie on open floor; it must be 0.',
    );
    out();
    out(
      '| Stage | Stands | Hall | Receiving | Sales floor | Free floor | Hall per stand | Supply mean / max | Shopping | Leave | Cash walk | Vault walk | Office | Queue slots off the floor |',
    );
    out(
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    );
    const proposalStates: Array<{ title: string; state: ProposalState }> = [
      ...LAYOUT8_STAGES.map((stage) => ({
        title: stage.title,
        state: proposalStateOf(stage.upgrades, false),
      })),
      {
        title: 'Expansion 4 and the office annex bought',
        state: proposalStateOf(LAYOUT8_STAGES.at(-1)!.upgrades, true),
      },
    ];
    const problems: string[] = [];
    for (const { title, state } of proposalStates) {
      const audit = proposalAudit(state);
      problems.push(...proposalProblems(state).map((problem) => `${title}: ${problem}`));
      out(
        `| ${title} | ${audit.listed} | ${k(audit.hall)} | ${k(audit.receiving)} | ${k(audit.salesFloor)} | ${k(audit.free)} (${Math.round((audit.free / audit.salesFloor) * 100)} %) | ${k(audit.perStand)} | ${Math.round(audit.supply)} / ${Math.round(audit.supplyMax)} | ${Math.round(audit.shopping)} | ${Math.round(audit.leave)} | ${Math.round(audit.cash)} | ${audit.toVault === null ? '—' : Math.round(audit.toVault)} | ${audit.office ? k(audit.office) : '—'} | ${audit.queueOutside} |`,
      );
    }
    out();
    out(`Consistency problems: ${problems.length ? problems.join('; ') : 'none'}.`);
    out();
    out('## Proposal against layout 8');
    out();
    out('| Stage | Hall: layout 8 → proposal | Supply mean | Shopping | Cash walk |');
    out('| --- | ---: | ---: | ---: | ---: |');
    for (const stage of LAYOUT8_STAGES) {
      const before = layout8Audit(layout8State(stage.upgrades));
      const after = proposalAudit(proposalStateOf(stage.upgrades, false));
      const ratio = (a: number, b: number) =>
        `${Math.round(a)} → ${Math.round(b)} (${(b / a).toFixed(2)}×)`;
      out(
        `| ${stage.title} | ${k(before.hall)} → ${k(after.hall)} (${(after.hall / before.hall).toFixed(2)}×) | ${ratio(before.supply, after.supply)} | ${ratio(before.shopping, after.shopping)} | ${ratio(before.cash, after.cash)} |`,
      );
    }
    out();
    // The route search of the proposal is Navigation's: on layout 8's solids it must agree.
    const check = layout8State(LAYOUT8_STAGES.at(-1)!.upgrades);
    let worst = 0;
    for (const id of check.unlockedProducts) {
      const engine = len(
        AP4_PICKS[id],
        walkRoute(check, AP4_PICKS[id], standSpot(check, id), 'manager'),
      );
      const ours = proposalRoute(layoutSolids(check, 'staff'), AP4_PICKS[id], standSpot(check, id));
      worst = Math.max(worst, Math.abs(engine - ours));
    }
    out(
      `Route search check: on layout 8 (expansion 4) the proposal's route search and the engine's walkRoute differ by at most ${worst.toFixed(1)} units over the 15 supply routes.`,
    );
    out();
    expect(problems).toEqual([]);
    expect(worst).toBeLessThan(1);
    const dir = process.env.AP4GA_SVG;
    if (dir) {
      mkdirSync(dir, { recursive: true });
      const window = { left: -800, right: 2140, top: 200, bottom: 1120 };
      writeFileSync(
        `${dir}/layout8-stages.svg`,
        svgPanels(
          'Layout 8 (production): floor by stage',
          LAYOUT8_STAGES.map((stage) => layout8Panel(stage.title, layout8State(stage.upgrades))),
          window,
          0.2,
        ),
      );
      writeFileSync(
        `${dir}/proposal-stages.svg`,
        svgPanels(
          'Proposal (layout 9 draft): floor by stage',
          proposalStates.slice(0, 6).map(({ title, state }) => proposalPanel(title, state)),
          window,
          0.2,
        ),
      );
      writeFileSync(
        `${dir}/proposal-final.svg`,
        svgPanels(
          'Proposal: all 15 products, second checkout and office annex',
          [proposalPanel(proposalStates.at(-1)!.title, proposalStates.at(-1)!.state)],
          { left: 240, right: 2140, top: 260, bottom: 1120 },
          0.5,
          1,
        ),
      );
    }
  });
});

/** The proposal state that stands for a set of layout-8 purchases. */
function proposalStateOf(
  upgrades: Partial<Record<UpgradeId, number>>,
  office: boolean,
): ProposalState {
  return { upgrades, listed: layout8State(upgrades).unlockedProducts, office };
}

const DEPARTMENT_COLOURS: Record<string, string> = {
  tomato: '#e8705e',
  egg: '#f3d36b',
  corn: '#e9b44c',
  coffee: '#a8805f',
  berry: '#d4789b',
  garden: '#f2a35e',
  bakery: '#d6b27c',
  dairy: '#8fbde3',
};
const LABELS: Record<ProductId, string> = {
  tomato: 'Tomato',
  tomatoPaste: 'Cans',
  egg: 'Eggs',
  corn: 'Corn',
  grilledCorn: 'Grill',
  coffee: 'Coffee',
  groundCoffee: 'Ground',
  strawberry: 'Berries',
  jam: 'Jam',
  carrot: 'Carrot',
  carrotJuice: 'Juice',
  wheat: 'Wheat',
  bread: 'Bread',
  milk: 'Milk',
  cheese: 'Cheese',
};
const standShape = (id: ProductId, at: Vec2): Shape => ({
  kind: 'stand',
  rect: { left: at.x - 78, right: at.x + 78, top: at.y - 44, bottom: at.y + 44 },
  fill: DEPARTMENT_COLOURS[departmentOfProduct(id)?.id ?? 'tomato'],
  label: LABELS[id],
});
const doorLine = (door: {
  axis: 'horizontal' | 'vertical';
  line: number;
  from: number;
  to: number;
}) =>
  door.axis === 'horizontal'
    ? { from: { x: door.from, y: door.line }, to: { x: door.to, y: door.line } }
    : { from: { x: door.line, y: door.from }, to: { x: door.line, y: door.to } };

function layout8Panel(title: string, state: GameState): Panel {
  const audit = layout8Audit(state);
  const shift = officeShift(state);
  const shapes: Shape[] = [
    ...AP4_ZONES.flatMap((zone) => zone.rects.map((rect) => ({ kind: 'future' as const, rect }))),
    ...AP4_ZONES.filter((zone) => ap4ZoneOpen(state, zone.id)).flatMap((zone) =>
      zone.rects.map((rect) => ({ kind: 'floor' as const, rect })),
    ),
    {
      kind: 'receiving',
      rect: { ...AP4_RECEIVING.room, left: ap4ReceivingLeft(state) },
    },
    {
      kind: 'office',
      rect: {
        ...OFFICE.bounds,
        left: OFFICE.bounds.left + shift,
        right: OFFICE.bounds.right + shift,
      },
    },
    ...OFFICE_ROOMS.filter((room) => room.id === 'vault').map((room) => ({
      kind: 'vault' as const,
      rect: {
        left: room.left + shift,
        right: room.right + shift,
        top: room.top,
        bottom: room.bottom,
      },
    })),
    ...ap4ReceivingSolids(state).racks.map((rect) => ({ kind: 'rack' as const, rect })),
    ...[...storeWalls(state), ...ap4ReceivingSolids(state).walls, ...officeWallsAt(state)].map(
      (rect) => ({ kind: 'wall' as const, rect }),
    ),
    ...state.unlockedProducts.map((id) => standShape(id, AP4_SHELVES[id])),
    ...openCheckoutLanes(state).map((lane) => ({
      kind: 'counter' as const,
      rect: {
        left: lane.counter.x - 37,
        right: lane.counter.x + 37,
        top: lane.counter.y - 53,
        bottom: lane.counter.y + 35,
      },
    })),
  ];
  if (ap4BakeStationBuilt(state))
    shapes.push({
      kind: 'bake',
      rect: {
        left: AP4_BAKE_STATION.x - 78,
        right: AP4_BAKE_STATION.x + 78,
        top: AP4_BAKE_STATION.y - 44,
        bottom: AP4_BAKE_STATION.y + 44,
      },
      label: 'Bake st.',
    });
  const slots = state.upgrades.expansion >= 1 ? GAME_CONFIG.customerMax : 15;
  return {
    title,
    subtitle: `hall ${k(audit.hall)} units² + office ${k(800 * 860)}; ${audit.listed} stands; supply ${Math.round(audit.supply)}, shopping ${Math.round(audit.shopping)}`,
    shapes,
    dots: Array.from({ length: slots }, (_, index) => queueSlot(state, index)),
    picks: state.unlockedProducts.map((id) => AP4_PICKS[id]),
    doors: AP4_DOORS.filter((door) => ap4ZoneOpen(state, door.zone)).map(doorLine),
  };
}

function proposalPanel(title: string, state: ProposalState): Panel {
  const stage = proposalStage(state);
  const audit = proposalAudit(state);
  const shapes: Shape[] = [
    ...PROPOSAL.modules.map((module) => ({ kind: 'future' as const, rect: module.rect })),
    ...stage.modules.map((module) => ({
      kind: module.id === 'office' ? ('office' as const) : ('floor' as const),
      rect: module.rect,
    })),
    ...stage.modules
      .filter((module) => module.receiving)
      .map((module) => ({ kind: 'receiving' as const, rect: module.receiving! })),
    ...(state.office ? [{ kind: 'vault' as const, rect: PROPOSAL.office.vault }] : []),
    { kind: 'rack', rect: stage.racks },
    ...stage.walls.map((rect) => ({ kind: 'wall' as const, rect })),
    ...stage.stands.map((id) => standShape(id, PROPOSAL.stands[id])),
    ...stage.counters.map((counter) => ({
      kind: 'counter' as const,
      rect: {
        left: counter.x - 37,
        right: counter.x + 37,
        top: counter.y - 53,
        bottom: counter.y + 35,
      },
    })),
  ];
  return {
    title,
    subtitle: `hall ${k(audit.hall)} units²${audit.office ? ` + office ${k(audit.office)}` : ', no office'}; ${audit.listed} stands; supply ${Math.round(audit.supply)}, shopping ${Math.round(audit.shopping)}`,
    shapes,
    dots: stage.queueSlots,
    picks: stage.stands.map((id) => proposalPick(id)),
    doors: PROPOSAL.doors
      .filter((door) => stage.modules.some((module) => module.opens === door.opens))
      .map(doorLine),
  };
}
