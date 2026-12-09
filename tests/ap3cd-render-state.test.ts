import { expect, it } from 'vitest';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { cartCapacity, upgradeCost, xpForLevel } from '../src/game/data/upgrades';
import { liveParkingView } from '../src/game/rendering/world/ap3c/LiveParking';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';

it('projects only real visits and misses, including a return trip to the same bay', () => {
  const engine = new GameEngine(createInitialState('ap2'), { economy: 'ap2' });
  const { state } = engine;
  expect(state.economyRevision).toBe(2);
  const oldCapacity = cartCapacity(state);
  const cost = upgradeCost(state, 'carts');
  state.xp = xpForLevel(120);
  state.money = cost;
  expect(engine.purchaseUpgrade('carts')).toBe(true);
  expect(state.money).toBe(0);
  expect(engine.getParkingView()?.openBays).toBe(oldCapacity + 1);
  state.upgrades.cashier = 1;
  state.ap2!.departments.tomato.staff = 1;
  applyUpgradeEffects(state);
  state.shelves.tomato = state.shelfCapacities.tomato;
  state.player = { ...GAME_CONFIG.playerStart };

  const arrivals = new Map<number, number>();
  let departure = false;
  let missed = false;
  let booked = false;
  for (let tick = 0; tick < 4200 && !(departure && missed && booked); tick++) {
    engine.update(50);
    const view = engine.getParkingView()!;
    const cars = liveParkingView(view, state.elapsed);
    expect(
      new Set(cars.vehicles.flatMap((car) => (car.phase === 'passing' ? [] : [car.bay]))).size,
    ).toBe(cars.vehicles.filter((car) => car.phase !== 'passing').length);
    for (const car of cars.vehicles) {
      if (car.phase === 'arriving') {
        expect(view.visits.find(({ visitId }) => visitId === car.visitId)?.bay).toBe(car.bay);
        arrivals.set(car.visitId, car.bay);
      }
      if (car.phase === 'departing') {
        expect(arrivals.get(car.visitId)).toBe(car.bay);
        expect(state.customers.some(({ id }) => id === car.visitId)).toBe(false);
        departure = true;
      }
      if (car.phase === 'passing') {
        expect(view.missed.some(({ missId }) => missId === car.missId)).toBe(true);
        missed = true;
      }
    }
    booked ||= engine.drainEvents().some(({ sale }) => sale?.cashPoint === 'store');
  }
  expect({ departure, missed, booked }).toEqual({ departure: true, missed: true, booked: true });
});

it('does not duplicate a car when the last free bay is reassigned', () => {
  const point = GAME_CONFIG.customerSpawn;
  const view = liveParkingView(
    {
      openBays: 8,
      visits: [{ visitId: 2, bay: 0, phase: 'arriving' }],
      transitions: [
        { kind: 'depart', visitId: 1, bay: 0, at: 100, point },
        { kind: 'arrive', visitId: 2, bay: 0, at: 110, point },
      ],
      missed: [],
    },
    125,
  );
  expect(view.vehicles).toMatchObject([{ visitId: 2, bay: 0, phase: 'arriving' }]);
});
