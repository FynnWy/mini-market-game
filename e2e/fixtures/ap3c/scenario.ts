import { CASH_POINTS } from '../../../src/game/data/cashPoints';
import { GAME_CONFIG } from '../../../src/game/data/gameConfig';
import { queueSlot } from '../../../src/game/data/layout';
import {
  PARKING_DECK_ELEVATION,
  parkedPose,
} from '../../../src/game/rendering/world/ap3c/ParkingDisplay';
import type {
  CheckoutView,
  LaneView,
  ParkingBay,
  ParkingKeyframe,
  ParkingLayout,
  ParkingVehicle,
} from '../../../src/game/rendering/world/ap3c/Presentation';
import type { CashPointId, Vec2 } from '../../../src/game/types';

// Values in this fixture mirror the reviewed PR #26 layouts. The live adapter imports layout.ts.
const bays: ParkingBay[] = Array.from({ length: 50 }, (_, index) => {
  const local = index < 24 ? index : index - 24;
  const side = local % 2 === 0 ? -1 : 1;
  return {
    index,
    side,
    level: index < 24 ? 0 : 1,
    x: -640 + side * 110,
    y: 1185 + Math.floor(local / 2) * 50,
  };
});

export const lot: ParkingLayout = {
  area: { left: -800, right: -480, top: 1160, bottom: 1810 },
  aisle: { x: -640, width: 120 },
  bay: { width: 50, depth: 100 },
  footpath: { x: -640, y: 1150 },
  access: { x: -640, y: 2400 },
  deckRamp: { entrance: { x: -640, y: 2015 }, deck: { x: -640, y: 1810 } },
  bays,
};

export const arrivingBay = bays[5];
export const ARRIVAL_END = 5700;
export const DEPARTURE_START = 12400;
const original = bays[0];
export const originalBay = original;

const line = (x: number) => [953, 991, 1029, 1067].map((y) => ({ x, y }));
export const lanes: (LaneView & { cashPoint: CashPointId })[] = [
  {
    id: 1,
    counter: GAME_CONFIG.checkout,
    cashier: GAME_CONFIG.cashierSpot,
    pay: GAME_CONFIG.queueStart,
    next: Array.from({ length: 6 }, (_, index) => queueSlot({ layoutVersion: 7 }, index + 1)),
    cashPoint: 'store',
  },
  {
    id: 2,
    counter: GAME_CONFIG.secondCheckout,
    cashier: GAME_CONFIG.secondCashierSpot,
    pay: GAME_CONFIG.secondQueueStart,
    next: line(1773),
    cashPoint: 'second',
  },
  {
    id: 3,
    counter: { x: 1960, y: 880 },
    cashier: { x: 2010, y: 880 },
    pay: { x: 1903, y: 915 },
    next: line(1903),
    cashPoint: 'second',
  },
  {
    id: 4,
    counter: { x: 1640, y: 880 },
    cashier: { x: 1690, y: 880 },
    pay: { x: 1583, y: 915 },
    next: line(1583),
    cashPoint: 'store',
  },
].map((lane) => ({
  ...lane,
  staffed: true,
  playerServing: false,
  servingCustomerId: null,
  progress: 0,
  queued: 0,
  waiting: 0,
})) as (LaneView & { cashPoint: CashPointId })[];

export function laneView(open: number, time: number): CheckoutView['lanes'] {
  return lanes.slice(0, open).map((lane, i) => {
    const elapsed = (time + i * 570) % 3100;
    return {
      ...lane,
      playerServing: i === 3 && elapsed > 1200,
      servingCustomerId: elapsed < 2510 ? 200 + i : null,
      progress: elapsed < 2510 ? elapsed / 2510 : 0,
      waiting: i > 1 ? 2 : 3,
      queued: i > 1 ? 2 : 3,
    };
  });
}

function pathFrame({ x, y }: Vec2, yaw: number, at: number, elevation = 0): ParkingKeyframe {
  return { x, y, yaw, at, elevation };
}

export function parkingFixture(open: number, time: number): ParkingVehicle[] {
  const vehicles: ParkingVehicle[] = bays
    .slice(0, open)
    .filter(({ index }) => index % 4 !== 2 && index !== arrivingBay.index)
    .map(({ index }) => ({ visitId: index + 1, phase: 'parked', bay: index }));
  if (time >= DEPARTURE_START) {
    vehicles.shift();
    vehicles.push({
      phase: 'departing',
      bay: original.index,
      visitId: 1,
      startedAt: DEPARTURE_START,
      route: [
        { ...parkedPose(original), at: 0 },
        pathFrame({ x: -640, y: original.y + 48 }, Math.PI / 2, 1300),
        pathFrame(lot.access, Math.PI / 2, 5800),
      ],
    });
  }

  if (time >= 1200 && time < ARRIVAL_END) {
    vehicles.push({
      phase: 'arriving',
      visitId: 6,
      bay: arrivingBay.index,
      startedAt: 1200,
      route: [
        pathFrame(lot.access, -Math.PI / 2, 0),
        pathFrame({ x: -640, y: 1470 }, -Math.PI / 2, 2900),
        pathFrame({ x: -640, y: arrivingBay.y + 27 }, -Math.PI, 3600),
        { ...parkedPose(arrivingBay), at: ARRIVAL_END - 1200 },
      ],
    });
  } else if (time >= ARRIVAL_END) {
    vehicles.push({ phase: 'parked', visitId: 6, bay: arrivingBay.index });
  }

  if (time >= 5100 && time < 10500) {
    vehicles.push({
      phase: 'passing',
      missId: 78,
      startedAt: 5100,
      route: [
        pathFrame({ x: -455, y: 1870 }, -Math.PI / 2, 0),
        pathFrame({ x: -455, y: 1100 }, -Math.PI / 2, 5400),
      ],
    });
  }
  if (open > 24) {
    const deckBay = bays[27];
    vehicles.push({
      phase: 'arriving',
      bay: deckBay.index,
      visitId: 28,
      startedAt: 15700,
      route: [
        pathFrame({ x: -640, y: 2080 }, -Math.PI / 2, 0),
        pathFrame(lot.deckRamp!.entrance, -Math.PI / 2, 350),
        pathFrame(lot.deckRamp!.deck, -Math.PI / 2, 2100, PARKING_DECK_ELEVATION),
        pathFrame({ x: -640, y: deckBay.y + 55 }, -Math.PI, 4600, PARKING_DECK_ELEVATION),
        { ...parkedPose(deckBay), at: 5600 },
      ],
    });
    const parked = vehicles.findIndex(
      (vehicle) => vehicle.phase === 'parked' && vehicle.bay === 27,
    );
    if (parked >= 0) vehicles.splice(parked, 1);
  }
  return vehicles;
}

export const cashPoints = CASH_POINTS.filter(({ id }) => id !== 'drive');
