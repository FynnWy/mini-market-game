import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { cashPosition } from '../src/game/data/cashPoints';
import { openCheckoutLanes } from '../src/game/data/layout';
import { officeAt } from '../src/game/data/office';
import { playAp2Market } from './sim/ap2/ap2Bot';
import { upgradeCost } from '../src/game/data/upgrades';
import { describe, expect, it } from 'vitest';
import {
  ap4ArrivalPose,
  ap4CustomerHasCart,
  ap4ParkingView,
} from '../src/game/rendering/world/Ap4Parking';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { GameEngine } from '../src/game/systems/GameEngine';
import type { CustomerData, GameEvent } from '../src/game/types';
import { AP4_PICKS } from '../src/game/data/ap4Layout';
import { guidanceTarget } from '../src/game/systems/BusinessInsights';

describe('AP4 live presentation contract', () => {
  it('guides AP4 players to actual open lane cash points, drive-through and vault', () => {
    const state = createInitialState('ap4');
    state.tutorialStep = 5;
    const second = state.cashStacks.second;
    second.amount = 25;
    expect(guidanceTarget(state)?.position).not.toEqual(cashPosition('second'));
    state.upgrades.secondCashier = 1;
    state.ap2!.checkoutLanes = 2;
    expect(openCheckoutLanes(state).map(({ cash }) => cash)).toEqual([
      'store',
      'second',
      'second',
      'store',
    ]);
    expect(guidanceTarget(state)).toEqual({
      position: cashPosition('second'),
      label: 'Collect cash',
    });
    second.amount = 0;
    state.cashStacks.store.amount = 40;
    expect(guidanceTarget(state)?.position).toEqual(cashPosition('store'));
    state.cashStacks.store.amount = 0;
    state.upgrades.driveThrough = 1;
    state.cashStacks.drive.amount = 20;
    expect(guidanceTarget(state)?.position).toEqual(cashPosition('drive'));
    state.cashStacks.drive.amount = 0;
    state.office.vault = 90;
    expect(guidanceTarget(state)).toEqual({
      position: officeAt(state).vaultCollect,
      label: 'Collect vault cash',
    });
  });

  it('uses the same handoff event for real pick, player stock and return', () => {
    const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
    const { state } = engine;
    const handoffs: GameEvent['handoff'][] = [];
    const update = (ms: number) => {
      engine.update(ms);
      handoffs.push(...engine.drainEvents().flatMap(({ handoff }) => (handoff ? [handoff] : [])));
    };
    expect(guidanceTarget(state)?.position).toEqual(engine.getPalletViews()[0].pick);
    state.player = { ...AP4_PICKS.tomato };
    update(150);
    expect(handoffs).toEqual([]);
    update(100);
    state.player = engine.departments.servicePosition('tomato');
    update(50);
    state.player = engine.getAp4Layout()!.receiving.returnPoint;
    update(1000);
    expect(handoffs).toMatchObject([
      { actor: 'player', kind: 'pick', amount: state.inventoryCapacity, station: AP4_PICKS.tomato },
      { actor: 'player', kind: 'stock', amount: 1, station: engine.getAp4Layout()!.stands.tomato },
      {
        actor: 'player',
        kind: 'return',
        amount: state.inventoryCapacity - 1,
        station: AP4_PICKS.tomato,
      },
    ]);
    expect(state.inventory.tomato).toBe(0);
  });

  it('hires its first stock worker with proceeds earned by a new market', () => {
    const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
    const cost = upgradeCost(engine.state, 'helpers');
    playAp2Market({
      engine,
      durationMs: 300_000,
      mode: 'active',
      invest: false,
      onStep: () => {
        if (engine.state.money >= cost || engine.state.cashStacks.store.amount < cost) return;
        const previous = engine.state.player;
        engine.state.player = { ...GAME_CONFIG.storeCash };
        engine.update(50);
        engine.state.player = previous;
      },
    });
    const money = engine.state.money;
    expect(engine.state.totalServed).toBeGreaterThan(0);
    expect(money).toBeGreaterThanOrEqual(cost);
    expect(engine.purchaseUpgrade('helpers')).toBe(true);
    expect(engine.state.money).toBe(money - cost);
    expect(engine.state.workers).toHaveLength(1);
  });

  it('connects each arrival and missed car to its real transition and puts carts on the real route', () => {
    const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
    for (let i = 0; i < 80 && !engine.state.customers.length; i++) engine.update(50);
    const lot = engine.getAp4Layout()!.lot;
    const state = engine.getParkingView()!;
    const customer = engine.state.customers[0];
    const event = state.transitions.find(({ visitId }) => visitId === customer.id)!;
    const visit = state.visits[0];
    const bay = lot.bays[visit.bay];
    expect(event.point).toEqual(bay.curb);
    expect(ap4ArrivalPose(customer, event, event.at, true)).toBeNull();
    expect(ap4ArrivalPose(customer, event, event.at, false)).toBe(customer);
    expect(ap4ArrivalPose(customer, event, event.at + 640, true)).toEqual(bay.curb);
    expect(ap4CustomerHasCart(lot, customer)).toBe(false);
    expect(ap4CustomerHasCart(lot, { ...customer, path: [] } as CustomerData)).toBe(true);
    const entering = ap4ParkingView(lot, state, event.at);
    expect(entering.openBays).toHaveLength(8);
    expect(entering.vehicles).toEqual([
      expect.objectContaining({ visitId: customer.id, bay: visit.bay, phase: 'arriving' }),
    ]);
    const leaving = ap4ParkingView(
      lot,
      {
        ...state,
        visits: [],
        transitions: [{ ...event, kind: 'depart' }],
      },
      event.at,
    );
    expect(leaving.vehicles).toEqual([
      expect.objectContaining({ visitId: customer.id, bay: visit.bay, phase: 'departing' }),
    ]);
  });
});
