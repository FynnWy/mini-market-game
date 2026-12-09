import type { ParkingTransition, ParkingView as EngineParking } from '../../../data/demandEconomy';
import { PARKING_BAYS, PARKING_LOT, parkingBay } from '../../../data/layout';
import type { Vec2 } from '../../../types';
import { parkedPose } from './ParkingDisplay';
import type { ParkingBay, ParkingKeyframe, ParkingVehicle, ParkingView } from './Presentation';

const bays: ParkingBay[] = Array.from({ length: PARKING_BAYS }, (_, index) => {
  const bay = parkingBay(index);
  return { ...bay, level: bay.level === 0 ? 0 : 1 };
});

export const liveParkingLayout = {
  ...PARKING_LOT,
  bays,
};

const TRIP_MS = 2900;
const PASS_MS = 2400;
const INBOUND = -Math.PI / 2;
const OUTBOUND = Math.PI / 2;
const frame = ({ x, y }: Vec2, yaw: number, at: number, elevation = 0): ParkingKeyframe => ({
  x,
  y,
  yaw,
  at,
  elevation,
});

function arrivalRoute(bayIndex: number): ParkingKeyframe[] {
  const bay = bays[bayIndex];
  const { access, aisle, bay: size, deckRamp } = PARKING_LOT;
  const { elevation, yaw } = parkedPose(bay);
  const merge = { x: aisle.x, y: bay.y + size.width * 0.6 };
  const entry = frame(access, INBOUND, 0);
  const ramp = bay.level
    ? [frame(deckRamp.entrance, INBOUND, 550), frame(deckRamp.deck, INBOUND, 1150, elevation)]
    : [];
  return [
    entry,
    ...ramp,
    frame(merge, INBOUND, 2120, elevation),
    frame({ x: aisle.x, y: bay.y }, yaw, 2480, elevation),
    frame(bay, yaw, TRIP_MS, elevation),
  ];
}

function trip(event: ParkingTransition): ParkingVehicle {
  const arrival = arrivalRoute(event.bay);
  return {
    visitId: event.visitId,
    bay: event.bay,
    phase: event.kind === 'arrive' ? 'arriving' : 'departing',
    startedAt: event.at,
    // Pull nose-first into the aisle and turn onto the same access road used on arrival.
    route:
      event.kind === 'arrive'
        ? arrival
        : arrival.reverse().map((key, index) => ({
            ...key,
            yaw: index < 2 ? arrival[0].yaw : OUTBOUND,
            at: TRIP_MS - key.at,
          })),
  };
}

/** A save starts with a snapshot of parked cars. Only a logged transition can move one. */
export function liveParkingView(view: EngineParking, now: number): ParkingView {
  const active = view.transitions.filter(({ at }) => at <= now && now - at < TRIP_MS);
  const arrivals = new Map(
    active.filter(({ kind }) => kind === 'arrive').map((event) => [event.visitId, event]),
  );
  const occupied = new Set(view.visits.map(({ bay }) => bay));
  const vehicles: ParkingVehicle[] = view.visits.map(({ visitId, bay }) => {
    const event = arrivals.get(visitId);
    return event?.bay === bay ? trip(event) : { visitId, phase: 'parked', bay };
  });
  for (const event of active) {
    // At saturation the same bay can be reassigned before the departure finishes.
    if (event.kind === 'depart' && !occupied.has(event.bay)) {
      vehicles.push(trip(event));
      occupied.add(event.bay);
    }
  }
  const { access, area } = PARKING_LOT;
  for (const { missId, at } of view.missed) {
    if (at > now || now - at >= PASS_MS) continue;
    const run = area.right - area.left;
    vehicles.push({
      phase: 'passing',
      missId,
      startedAt: at,
      route: [
        frame({ x: area.left - run, y: access.y }, Math.PI, 0),
        frame({ x: area.right + run, y: access.y }, Math.PI, PASS_MS),
      ],
    });
  }
  return {
    openBays: Array.from({ length: view.openBays }, (_, index) => index),
    vehicles,
  };
}
