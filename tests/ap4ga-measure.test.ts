/**
 * AP4G-A / AP4G-A2 layout measurements (docs/AP4G_PRODUCT_QUALITY.md, AP4G-A): an audit of
 * layout 8 on the production engine, and the candidate plans of tests/ap4ga/proposal.ts as
 * isolated data with the engine's wall rule and route search.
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
  PLAN_A,
  PLAN_B2,
  PLAN_D,
  PLANS,
  halfOf,
  planAudit,
  planProblems,
  planRoute,
  planStage,
  standSolid,
  type Plan,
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
  id: string;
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
  it('layout 8 and the plans: floor, routes, queue and clearance by stage', () => {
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
    out('## Plan A (PR #40 draft) by stage (same purchases, same measures)');
    out();
    out(
      'The office annex is bought late in plan A: it appears in the last row only. Queue slots off the floor counts snake slots the stage can need (15 before expansion 1, 50 after) that do not lie on open floor; it must be 0.',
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
      const audit = planAudit(PLAN_A, state);
      const cash = planRoute(
        planStage(PLAN_A, state).solids.manager,
        staffSpotOf(PLAN_A, 'tomato'),
        GAME_CONFIG.storeCash,
      );
      out(
        `| ${title} | ${audit.listed} | ${k(audit.hall)} | ${k(audit.receiving)} | ${k(audit.salesFloor)} | ${k(audit.free)} (${Math.round((audit.free / audit.salesFloor) * 100)} %) | ${k(audit.hall / Math.max(1, audit.listed))} | ${Math.round(audit.supply)} / ${Math.round(audit.supplyMax)} | ${Math.round(audit.shopping)} | ${Math.round(audit.leave)} | ${Math.round(cash)} | ${audit.toVault === null ? '—' : Math.round(audit.toVault)} | ${audit.office ? k(audit.office) : '—'} | ${audit.queueOutside} |`,
      );
    }
    out();
    out('## Plan A against layout 8');
    out();
    out('| Stage | Hall: layout 8 → plan A | Supply mean | Shopping | Cash walk |');
    out('| --- | ---: | ---: | ---: | ---: |');
    for (const stage of LAYOUT8_STAGES) {
      const before = layout8Audit(layout8State(stage.upgrades));
      const state = proposalStateOf(stage.upgrades, false);
      const after = planAudit(PLAN_A, state);
      const cash = planRoute(
        planStage(PLAN_A, state).solids.manager,
        staffSpotOf(PLAN_A, 'tomato'),
        GAME_CONFIG.storeCash,
      );
      const ratio = (a: number, b: number) =>
        `${Math.round(a)} → ${Math.round(b)} (${(b / a).toFixed(2)}×)`;
      out(
        `| ${stage.title} | ${k(before.hall)} → ${k(after.hall)} (${(after.hall / before.hall).toFixed(2)}×) | ${ratio(before.supply, after.supply)} | ${ratio(before.shopping, after.shopping)} | ${ratio(before.cash, cash)} |`,
      );
    }
    out();

    // ------------------------------------------------------------------------------------------
    out('## AP4G-A2: plan variants');
    out();
    out(
      'Plans (coordinates in `tests/ap4ga/proposal.ts`): ' +
        PLANS.map((plan) => `**${plan.title}**`).join('; ') +
        '. The bake station is inside the bread stand or bakery counter in every plan (layout 8: its own solid).',
    );
    out();
    out(
      'Stages follow the purchase order of the AP4D/E bot runs, with expansion 3, the bakery and the second checkout as separate steps (the A5 candidate puts the second checkout after expansion 4).',
    );
    out();
    out('### Floor added by each purchase');
    out();
    out(
      'Hall plus receiving plus office, in purchase order. Only purchases that add floor are listed. "Largest step" is the biggest single addition; "expansion 3 step" is the floor that expansion 3 itself adds.',
    );
    out();
    out('| Plan | Steps | Largest step | Expansion 3 step | Final (with office) |');
    out('| --- | --- | ---: | ---: | ---: |');
    const layout8Steps = purchaseSteps((upgrades, office) => {
      const audit = layout8Audit(layout8State(upgrades));
      return audit.hall + (office ? 800 * 860 : 0);
    }, true);
    out(
      `| Layout 8 (office from the start, 688k) | ${layout8Steps.text} | ${k(layout8Steps.largest)} | ${k(layout8Steps.expansion3)} | ${k(layout8Steps.final)} |`,
    );
    for (const plan of PLANS) {
      const steps = purchaseSteps((upgrades, office) => {
        const audit = planAudit(plan, stateOf(upgrades, office));
        return audit.hall + audit.office;
      });
      out(
        `| ${plan.id} | ${steps.text} | ${k(steps.largest)} | ${k(steps.expansion3)} | ${k(steps.final)} |`,
      );
    }
    out();
    out('### Hall by stage (prepared empty product places in brackets)');
    out();
    out(`| Plan | ${REFINED_STAGES.map((stage) => stage.short).join(' | ')} |`);
    out(`| --- |${REFINED_STAGES.map(() => ' ---: |').join('')}`);
    out(
      `| Layout 8 | ${REFINED_STAGES.map((stage) => k(layout8Audit(layout8State(stage.upgrades)).hall)).join(' | ')} |`,
    );
    for (const plan of PLANS)
      out(
        `| ${plan.id} | ${REFINED_STAGES.map((stage) => {
          const audit = planAudit(plan, stateOf(stage.upgrades, stage.office));
          return `${k(audit.hall)} (${audit.emptyPlaces})`;
        }).join(' | ')} |`,
      );
    out();
    out('### Shopper walk by stage (mean over listed stands: entrance → stand → snake head)');
    out();
    out(`| Plan | ${REFINED_STAGES.map((stage) => stage.short).join(' | ')} |`);
    out(`| --- |${REFINED_STAGES.map(() => ' ---: |').join('')}`);
    out(
      `| Layout 8 | ${REFINED_STAGES.map((stage) => Math.round(layout8Audit(layout8State(stage.upgrades)).shopping)).join(' | ')} |`,
    );
    for (const plan of PLANS)
      out(
        `| ${plan.id} | ${REFINED_STAGES.map((stage) => Math.round(planAudit(plan, stateOf(stage.upgrades, stage.office)).shopping)).join(' | ')} |`,
      );
    out();
    out('### Supply walk by stage (mean over listed stands: pallet → staff spot)');
    out();
    out(`| Plan | ${REFINED_STAGES.map((stage) => stage.short).join(' | ')} |`);
    out(`| --- |${REFINED_STAGES.map(() => ' ---: |').join('')}`);
    out(
      `| Layout 8 | ${REFINED_STAGES.map((stage) => Math.round(layout8Audit(layout8State(stage.upgrades)).supply)).join(' | ')} |`,
    );
    for (const plan of PLANS)
      out(
        `| ${plan.id} | ${REFINED_STAGES.map((stage) => Math.round(planAudit(plan, stateOf(stage.upgrades, stage.office)).supply)).join(' | ')} |`,
      );
    out();
    out('### Full store (all 15 products, second checkout, office)');
    out();
    out(
      "Loop: the player's opening loop pallet → tomato stand → till → cash pile → pallet (start stage). Checkout block: front block, queue hall and east wing. Snake pairs too close: pairs of the 50 slots closer than 38 (next in line) or 50 (side by side; AP4G-B figures span 0.46 m). Front aisle: the smallest depth in front of a stand down to the next solid or snake slot (pocket row and a passing figure need 100). Narrow routes: measured routes (supply, shopper, loop) that pass a gap narrower than a figure (50), with the narrowest gap.",
    );
    out();
    out(
      '| Plan | Hall | Office | Free sales floor | Supply mean / max | Shopping mean / max | Leave | Loop | Vault walk | Checkout block | Snake pairs too close | Front aisle (min) | Narrow routes (narrowest) |',
    );
    out(
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    );
    const final = REFINED_STAGES.at(-1)!;
    for (const plan of PLANS) {
      const state = stateOf(final.upgrades, true);
      const audit = planAudit(plan, state);
      const start = planAudit(plan, stateOf({}, false));
      const stage = planStage(plan, state);
      const block = stage.modules
        .filter((module) => ['front', 'queue', 'checkouts'].includes(module.id))
        .reduce((total, module) => total + module.rects.reduce((s2, r) => s2 + area(r), 0), 0);
      const aisle = REFINED_STAGES.slice(1).reduce(
        (min, s2) => Math.min(min, planAudit(plan, stateOf(s2.upgrades, s2.office)).frontAisle),
        Infinity,
      );
      const narrow = REFINED_STAGES.map((s2) => planAudit(plan, stateOf(s2.upgrades, s2.office)));
      const narrowCount = Math.max(...narrow.map((a) => a.narrowRoutes));
      const narrowest = narrow.reduce<number | null>(
        (min, a) =>
          a.narrowest === null ? min : min === null ? a.narrowest : Math.min(min, a.narrowest),
        null,
      );
      out(
        `| ${plan.id} | ${k(audit.hall)} | ${k(audit.office)} | ${Math.round((audit.free / audit.salesFloor) * 100)} % | ${Math.round(audit.supply)} / ${Math.round(audit.supplyMax)} | ${Math.round(audit.shopping)} / ${Math.round(audit.shoppingMax)} | ${Math.round(audit.leave)} | ${Math.round(start.loop)} | ${Math.round(audit.toVault ?? 0)} | ${k(block)} | ${audit.queueTight} | ${aisle} | ${narrowCount ? `${narrowCount} (${narrowest})` : '0'} |`,
      );
      for (const s2 of REFINED_STAGES)
        problems.push(
          ...planProblems(plan, stateOf(s2.upgrades, s2.office)).map(
            (problem) => `${plan.id}, ${s2.short}: ${problem}`,
          ),
        );
    }
    out();
    out('### Cash collection round (full store, from the lane 1 till)');
    out();
    out(
      "Piles: till → cash pile 1 → cash pile 2 → till, the player's round without an accountant. Vault: till → vault collection point → till, the player's round once the accountant consolidates both piles in the vault. Manager routes.",
    );
    out();
    out('| Plan | Piles round | Vault round | Vault / piles |');
    out('| --- | ---: | ---: | ---: |');
    const till: Vec2 = { x: 1560, y: 880 };
    const piles = [till, GAME_CONFIG.storeCash, GAME_CONFIG.secondCash, till];
    const round = (route: (a: Vec2, b: Vec2) => number, points: Vec2[]) =>
      points.slice(1).reduce((sum, point, index) => sum + route(points[index]!, point), 0);
    const l8 = layout8State(LAYOUT8_STAGES.at(-1)!.upgrades);
    const l8Route = (a: Vec2, b: Vec2) => len(a, walkRoute(l8, a, b, 'manager'));
    const l8Piles = round(l8Route, piles);
    const l8Vault = round(l8Route, [till, officeAt(l8).vaultCollect, till]);
    out(
      `| Layout 8 | ${Math.round(l8Piles)} | ${Math.round(l8Vault)} | ${(l8Vault / l8Piles).toFixed(2)}× |`,
    );
    for (const plan of PLANS) {
      const solids = planStage(plan, stateOf(final.upgrades, true)).solids.manager;
      const route = (a: Vec2, b: Vec2) => planRoute(solids, a, b);
      const pilesRound = round(route, piles);
      const vaultRound = round(route, [till, plan.vaultCollect, till]);
      out(
        `| ${plan.id} | ${Math.round(pilesRound)} | ${Math.round(vaultRound)} | ${(vaultRound / pilesRound).toFixed(2)}× |`,
      );
    }
    out();
    out(
      'Stand footprints: engine stand 156 × 88 (A, A1, B, B2); AP4G-B department counter 270 × 150 in two product sections of 135 × 150, bakery counter 280 × 180 with its oven (C, D). AP4G-B prototype solids for comparison: produce display 291 × 195 with floor crates, bakery 286 × 176 (developed 329 × 176 plus a rear shelf), register with belt 168 × 259.',
    );
    out();
    out(
      `Consistency problems (every plan and stage above): ${problems.length ? problems.join('; ') : 'none'}.`,
    );
    out();
    // The route search of the plans is Navigation's: on layout 8's solids it must agree.
    const check = layout8State(LAYOUT8_STAGES.at(-1)!.upgrades);
    let worst = 0;
    for (const id of check.unlockedProducts) {
      const engine = len(
        AP4_PICKS[id],
        walkRoute(check, AP4_PICKS[id], standSpot(check, id), 'manager'),
      );
      const ours = planRoute(layoutSolids(check, 'staff'), AP4_PICKS[id], standSpot(check, id));
      worst = Math.max(worst, Math.abs(engine - ours));
    }
    out(
      `Route search check: on layout 8 (expansion 4) the plans' route search and the engine's walkRoute differ by at most ${worst.toFixed(1)} units over the 15 supply routes.`,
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
          'Plan A (PR #40 draft): floor by stage',
          proposalStates.slice(0, 6).map(({ title, state }) => planPanel(PLAN_A, title, state)),
          window,
          0.2,
        ),
      );
      writeFileSync(
        `${dir}/proposal-final.svg`,
        svgPanels(
          'Plan A: all 15 products, second checkout and office annex',
          [planPanel(PLAN_A, proposalStates.at(-1)!.title, proposalStates.at(-1)!.state)],
          { left: 240, right: 2140, top: 260, bottom: 1120 },
          0.5,
          1,
        ),
      );
      const wide = { left: -140, right: 2220, top: 160, bottom: 1120 };
      writeFileSync(
        `${dir}/plans-final.svg`,
        svgPanels(
          'AP4G-A2 plan variants: all 15 products, second checkout and office',
          PLANS.map((plan) => planPanel(plan, plan.title, stateOf(final.upgrades, true))),
          wide,
          0.24,
        ),
      );
      for (const plan of [PLAN_B2, PLAN_D])
        writeFileSync(
          `${dir}/plan-${plan.id}-stages.svg`,
          svgPanels(
            `${plan.title}: floor by stage`,
            REFINED_STAGES.map((stage) =>
              planPanel(plan, stage.title, stateOf(stage.upgrades, stage.office)),
            ),
            wide,
            0.2,
          ),
        );
    }
  }, 600_000);
});

/** AP4G-A2 stages: the bot's purchase order, with the bakery and the second checkout apart. */
const STAGE_E1 = { eggPlots: 1, corn: 1, cashier: 1, expansion: 1, pasteMachine: 1 };
const STAGE_E2 = { ...STAGE_E1, expansion: 2, coffeeMachine: 1, strawberryBeds: 1, jamKettle: 1 };
const STAGE_E3 = { ...STAGE_E2, expansion: 3, juicePress: 1, grillMachine: 1 };
const STAGE_BAKERY = { ...STAGE_E3, wheatPlots: 1, breadOven: 1 };
const STAGE_E4 = { ...STAGE_BAKERY, expansion: 4, dairyMachine: 1 };
const STAGE_CHECKOUT = { ...STAGE_E4, secondCashier: 1 };
export const REFINED_STAGES: Array<{
  short: string;
  title: string;
  upgrades: Partial<Record<UpgradeId, number>>;
  office: boolean;
}> = [
  { short: 'Start', title: 'Start: tomatoes', upgrades: {}, office: false },
  { short: 'Eggs', title: 'Eggs listed', upgrades: { eggPlots: 1 }, office: false },
  { short: 'Exp 1', title: 'Corn, cashier, expansion 1, cans', upgrades: STAGE_E1, office: false },
  { short: 'Exp 2', title: 'Expansion 2: coffee, berries, jam', upgrades: STAGE_E2, office: false },
  {
    short: 'Exp 3',
    title: 'Expansion 3: carrots, juice, grill',
    upgrades: STAGE_E3,
    office: false,
  },
  { short: 'Bakery', title: 'Bakery: wheat, bread', upgrades: STAGE_BAKERY, office: false },
  { short: 'Exp 4', title: 'Expansion 4: dairy', upgrades: STAGE_E4, office: false },
  { short: '2nd checkout', title: 'Second checkout', upgrades: STAGE_CHECKOUT, office: false },
  { short: 'Office', title: 'Office annex', upgrades: STAGE_CHECKOUT, office: true },
];
/** The purchases one by one, in the order of the stages above. */
const PURCHASES: UpgradeId[] = [
  'eggPlots',
  'corn',
  'cashier',
  'expansion',
  'pasteMachine',
  'expansion',
  'coffeeMachine',
  'strawberryBeds',
  'jamKettle',
  'expansion',
  'juicePress',
  'grillMachine',
  'wheatPlots',
  'breadOven',
  'expansion',
  'dairyMachine',
  'secondCashier',
];
function purchaseSteps(
  floor: (upgrades: Partial<Record<UpgradeId, number>>, office: boolean) => number,
  officeFromStart = false,
) {
  const upgrades: Partial<Record<UpgradeId, number>> = {};
  let previous = floor({}, officeFromStart);
  const steps: string[] = [];
  let largest = 0;
  let expansion3 = 0;
  for (const id of [...PURCHASES, null]) {
    if (id) upgrades[id] = (upgrades[id] ?? 0) + 1;
    const now = floor({ ...upgrades }, officeFromStart || id === null);
    const step = now - previous;
    if (step > 0) {
      const name =
        id === null ? 'office' : id === 'expansion' ? `expansion ${upgrades.expansion}` : id;
      steps.push(`${name} +${k(step)}`);
      largest = Math.max(largest, step);
      if (id === 'expansion' && upgrades.expansion === 3) expansion3 = step;
    }
    previous = now;
  }
  return { text: steps.join(', '), largest, expansion3, final: previous };
}
const stateOf = (upgrades: Partial<Record<UpgradeId, number>>, office: boolean): ProposalState => ({
  upgrades,
  listed: layout8State(upgrades).unlockedProducts,
  office,
});
const staffSpotOf = (plan: Plan, id: ProductId): Vec2 => ({
  x: plan.stands[id].x,
  y: plan.stands[id].y + halfOf(plan, id).y + 6,
});

/** The plan state that stands for a set of layout-8 purchases. */
const proposalStateOf = (upgrades: Partial<Record<UpgradeId, number>>, office: boolean) =>
  stateOf(upgrades, office);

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

function planPanel(plan: Plan, title: string, state: ProposalState): Panel {
  const stage = planStage(plan, state);
  const audit = planAudit(plan, state);
  const kindOf = (module: Plan['modules'][number]) =>
    module.kind === 'hall' ? ('floor' as const) : module.kind;
  const shapes: Shape[] = [
    ...plan.modules.flatMap((module) =>
      module.rects.map((rect) => ({ kind: 'future' as const, rect })),
    ),
    ...stage.modules.flatMap((module) =>
      module.rects.map((rect) => ({ kind: kindOf(module), rect })),
    ),
    ...stage.racks.map((rect) => ({ kind: 'rack' as const, rect })),
    ...stage.walls.map((rect) => ({ kind: 'wall' as const, rect })),
    ...stage.stands.map((id) => ({
      ...standShape(id, plan.stands[id]),
      rect: standSolid(plan, id),
    })),
    ...(stage.stands.includes('bread')
      ? [
          {
            kind: 'bake' as const,
            rect: {
              left: plan.stands.bread.x + plan.oven.left,
              right: plan.stands.bread.x + plan.oven.right,
              top: plan.stands.bread.y + plan.oven.top,
              bottom: plan.stands.bread.y + plan.oven.bottom,
            },
          },
        ]
      : []),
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
    subtitle: `hall ${k(audit.hall)}${audit.office ? ` + office ${k(audit.office)}` : ''}; ${audit.listed} stands; supply ${Math.round(audit.supply)}, shopping ${Math.round(audit.shopping)}`,
    shapes,
    dots: stage.queueSlots,
    picks: stage.stands.map((id) => plan.picks[id]),
    doors: stage.doors.map(doorLine),
  };
}
