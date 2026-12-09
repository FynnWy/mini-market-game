/**
 * AP4B layout 8 on the real engine (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §2.3, §9 criterion 7):
 * every purchase order opens valid walls, every listed pallet is reachable by staff and never
 * by shoppers, every stand, pad, lane exit and bay works, the office moved as a whole, and
 * shoppers and staff use separate navigation.
 */
import { describe, expect, it } from 'vitest';
import {
  AP4_BAYS,
  AP4_HELPER_HUB,
  AP4_INSIDE,
  AP4_PICKS,
  AP4_PICK_RADIUS,
  AP4_RECEIVING,
  AP4_RETURN_POINT,
  AP4_RETURN_RADIUS,
  ap4ArrivalPath,
  ap4Door,
  ap4LeaveDoor,
  ap4PickOpen,
} from '../src/game/data/ap4Layout';
import { CASH_POINTS, cashPointOpen, cashPosition } from '../src/game/data/cashPoints';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import {
  layoutSolids,
  openCheckoutLanes,
  shelfPosition,
  shopperSpot,
  standSpot,
} from '../src/game/data/layout';
import { OFFICE, officeAt } from '../src/game/data/office';
import { purchasePadViews } from '../src/game/data/purchasePads';
import { cartCapacity } from '../src/game/data/upgrades';
import { GameEngine } from '../src/game/systems/GameEngine';
import { canStand, clearWalk, leaveRoute, walkRoute } from '../src/game/systems/Navigation';
import { createInitialState } from '../src/game/systems/SaveSystem';
import type { CustomerData, GameState, UpgradeId, Vec2 } from '../src/game/types';
import type { VaultAccess } from '../src/game/data/office';

const reach = (state: GameState, from: Vec2, to: Vec2, access: VaultAccess): boolean =>
  canStand(state, to, access) &&
  (clearWalk(state, from, to, access) || walkRoute(state, from, to, access).length > 0);
const pathClear = (state: GameState, from: Vec2, path: Vec2[], access: VaultAccess): boolean =>
  path.every((point, index) => clearWalk(state, index ? path[index - 1] : from, point, access));

type Step = UpgradeId | 'checkoutLane';
const LATER: Step[] = [
  'wheatPlots',
  'breadOven',
  'grillMachine',
  'juicePress',
  'pasteMachine',
  'coffeeMachine',
  'expansion',
  'dairyMachine',
];
const ORDERS: Record<string, Step[]> = {
  'egg first': [
    'eggPlots',
    'cashier',
    'helpers',
    'expansion',
    'corn',
    'expansion',
    'strawberryBeds',
    'jamKettle',
    'expansion',
    ...LATER,
    'secondCashier',
    'checkoutLane',
    'checkoutLane',
  ],
  'corn first': [
    'corn',
    'cashier',
    'eggPlots',
    'expansion',
    'expansion',
    'strawberryBeds',
    'jamKettle',
    'expansion',
    ...LATER,
    'secondCashier',
    'checkoutLane',
    'checkoutLane',
  ],
  'strawberries before eggs and corn': [
    'cashier',
    'expansion',
    'expansion',
    'strawberryBeds',
    'jamKettle',
    'eggPlots',
    'corn',
    'expansion',
    ...LATER,
    'secondCashier',
  ],
  // Lanes 3 and 4 wait for their expansion (AP3C), so they come last.
  'second checkout before expansion': [
    'cashier',
    'secondCashier',
    'expansion',
    'eggPlots',
    'expansion',
    'corn',
    'strawberryBeds',
    'expansion',
    ...LATER,
    'checkoutLane',
    'checkoutLane',
  ],
  'expansions 1–4 in turn first': [
    'expansion',
    'expansion',
    'expansion',
    'cashier',
    'eggPlots',
    'corn',
    'strawberryBeds',
    'jamKettle',
    ...LATER,
    'secondCashier',
  ],
};

function richEngine(): GameEngine {
  const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
  Object.assign(engine.state, { money: 1e12, xp: 1e9, totalServed: 100_000 });
  return engine;
}
function buy(engine: GameEngine, step: Step): void {
  if (step === 'checkoutLane') expect(engine.purchaseCheckoutLane().ok, step).toBe(true);
  else expect(engine.purchaseUpgrade(step), step).toBe(true);
}

/** Every rule of criterion 7 that depends on what is open now. */
function checkState(state: GameState, label: string): void {
  const start = GAME_CONFIG.playerStart;
  for (const id of state.unlockedProducts) {
    const pick = AP4_PICKS[id];
    expect(ap4PickOpen(state, id), `${label}: ${id} pallet open`).toBe(true);
    expect(reach(state, AP4_HELPER_HUB, pick, 'staff'), `${label}: staff reach ${id} pallet`).toBe(
      true,
    );
    expect(
      reach(state, pick, standSpot(state, id, 65), 'staff'),
      `${label}: staff carry ${id}`,
    ).toBe(true);
    expect(reach(state, start, pick, 'manager'), `${label}: player reaches ${id} pallet`).toBe(
      true,
    );
    expect(
      reach(state, pick, standSpot(state, id), 'manager'),
      `${label}: player stocks ${id}`,
    ).toBe(true);
    expect(canStand(state, pick, 'public'), `${label}: shoppers never at ${id} pallet`).toBe(false);
    for (let slot = 0; slot < 3; slot++)
      expect(
        reach(state, AP4_INSIDE, shopperSpot(state, id, slot), 'public'),
        `${label}: shoppers reach ${id} slot ${slot}`,
      ).toBe(true);
  }
  for (const pad of purchasePadViews(state))
    expect(reach(state, start, pad.position, 'manager'), `${label}: pad ${pad.id}`).toBe(true);
  expect(reach(state, start, AP4_RETURN_POINT, 'manager'), `${label}: return point`).toBe(true);
  for (const lane of openCheckoutLanes(state)) {
    expect(reach(state, AP4_INSIDE, lane.pay, 'public'), `${label}: lane ${lane.id} pay`).toBe(
      true,
    );
    const shopper = { ...lane.pay, bay: 0 } as CustomerData;
    const path = leaveRoute(state, shopper, lane.id);
    const door = ap4LeaveDoor(lane.id);
    expect(pathClear(state, lane.pay, path, 'public'), `${label}: lane ${lane.id} exit`).toBe(true);
    // Out through the lane's own door, then to the bay's curb.
    expect(
      path.some((p) => Math.abs(p.y - door.line) < 1 && p.x > door.from && p.x < door.to),
      `${label}: lane ${lane.id} leaves by ${door.id}`,
    ).toBe(true);
    expect(path.at(-1)).toEqual(AP4_BAYS[0].curb);
  }
  const office = officeAt(state);
  expect(reach(state, start, office.vaultCollect, 'manager'), `${label}: vault`).toBe(true);
  for (const { id } of CASH_POINTS)
    if (cashPointOpen(state, id))
      expect(
        reach(state, cashPosition(id), office.accountantSeat, 'accountant'),
        `${label}: accountant from ${id}`,
      ).toBe(true);
  for (let bay = 0; bay < cartCapacity(state); bay++)
    expect(pathClear(state, AP4_BAYS[bay].curb, ap4ArrivalPath(bay), 'public')).toBe(true);
}

describe('AP4B layout 8: purchase orders on the engine', () => {
  for (const [name, order] of Object.entries(ORDERS))
    it(name, () => {
      const engine = richEngine();
      checkState(engine.state, `${name} · start`);
      order.forEach((step, index) => {
        buy(engine, step);
        // A few steps of play: purchases repair walkers, nobody may end up inside a solid.
        engine.update(200);
        checkState(engine.state, `${name} · ${index + 1}. ${step}`);
        expect(canStand(engine.state, engine.state.player, 'manager')).toBe(true);
        for (const worker of engine.state.workers)
          expect(canStand(engine.state, worker, 'staff'), `worker ${worker.id}`).toBe(true);
      });
    });

  it('a full build opens all 15 pallets and lists all 15 products', () => {
    const engine = richEngine();
    for (const step of ORDERS['egg first']) buy(engine, step);
    expect(engine.state.unlockedProducts).toHaveLength(15);
    expect(engine.getPalletViews()).toHaveLength(15);
    expect(engine.getAp4Layout()!.pallets).toBeDefined();
  });
});

describe('AP4B layout 8: lot, exits and navigation', () => {
  const built = () => {
    const engine = richEngine();
    for (const step of ORDERS['egg first']) buy(engine, step);
    engine.state.upgrades.carts = 99;
    return engine.state;
  };

  it('all 50 bays: arrival and departure by each of the four lanes and the entrance', () => {
    const state = built();
    expect(AP4_BAYS).toHaveLength(50);
    expect(openCheckoutLanes(state).map((lane) => lane.id)).toEqual([1, 2, 3, 4]);
    for (const bay of AP4_BAYS) {
      expect(pathClear(state, bay.curb, ap4ArrivalPath(bay.index), 'public')).toBe(true);
      for (const lane of [...openCheckoutLanes(state), null]) {
        const from = lane ? lane.pay : AP4_INSIDE;
        const shopper = { ...from, bay: bay.index } as CustomerData;
        const path = leaveRoute(state, shopper, lane?.id ?? null);
        expect(pathClear(state, from, path, 'public'), `bay ${bay.index}`).toBe(true);
        expect(path.at(-1)).toEqual(bay.curb);
      }
    }
    // Bays never overlap one another or the hall.
    for (const a of AP4_BAYS) {
      expect(a.y).toBeGreaterThan(1160);
      for (const b of AP4_BAYS)
        if (a !== b) expect(Math.abs(a.x - b.x) >= 100 || Math.abs(a.y - b.y) >= 50).toBe(true);
    }
  });

  it('each lane leaves by its own exit: lanes 1 and 4 west, lanes 2 and 3 east', () => {
    expect(ap4LeaveDoor(1).id).toBe('exitWest');
    expect(ap4LeaveDoor(4).id).toBe('exitWest');
    expect(ap4LeaveDoor(2).id).toBe('exitEast');
    expect(ap4LeaveDoor(3).id).toBe('exitEast');
    expect(ap4LeaveDoor(null).id).toBe('entrance');
    expect(ap4Door('exitEast').from).toBeGreaterThan(ap4Door('exitWest').to);
  });

  it('shoppers and staff use separate navigation; only staff enter receiving', () => {
    const state = built();
    const room = AP4_RECEIVING.room;
    const inRoom = { x: (room.left + room.right) / 2, y: 470 };
    expect(canStand(state, inRoom, 'staff')).toBe(true);
    expect(canStand(state, inRoom, 'public')).toBe(false);
    expect(walkRoute(state, AP4_INSIDE, AP4_HELPER_HUB, 'public')).toEqual([]);
    expect(walkRoute(state, AP4_INSIDE, AP4_HELPER_HUB, 'staff').length).toBeGreaterThan(0);
    expect(layoutSolids(state, 'customers').length).not.toBe(layoutSolids(state, 'staff').length);
    // The pick and return areas never overlap, and picks stay apart.
    for (const pick of Object.values(AP4_PICKS))
      expect(Math.hypot(pick.x - AP4_RETURN_POINT.x, pick.y - AP4_RETURN_POINT.y)).toBeGreaterThan(
        AP4_PICK_RADIUS + AP4_RETURN_RADIUS,
      );
  });

  it('layouts 6 and 7 keep one graph for shoppers and staff', () => {
    for (const economy of ['flight', 'ap2'] as const) {
      const state = createInitialState(economy);
      expect(layoutSolids(state, 'customers')).toEqual(layoutSolids(state, 'staff'));
    }
  });

  it('the office moves as a whole: +240 on every coordinate', () => {
    const state = built();
    const office = officeAt(state);
    expect(office.bounds.left - OFFICE.bounds.left).toBe(240);
    expect(office.accountantSeat.x - OFFICE.accountantSeat.x).toBe(240);
    expect(office.vaultCollect.x - OFFICE.vaultCollect.x).toBe(240);
    expect(office.accountantSeat.y).toBe(OFFICE.accountantSeat.y);
  });

  it('stands face south with the staff spot on their own side', () => {
    const state = built();
    for (const id of state.unlockedProducts) {
      const stand = shelfPosition(state, id);
      expect(standSpot(state, id, 65)).toEqual({ x: stand.x, y: stand.y + 65 });
    }
  });
});
