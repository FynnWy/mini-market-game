import { describe, expect, it, vi } from 'vitest';
import { Group, InstancedMesh, Matrix4, Vector3 } from 'three';
import { DepartmentStageDisplay } from '../src/game/rendering/world/DepartmentStageDisplay';
import { activateLaneOffer, laneScanning } from '../src/game/rendering/world/ap3c/CheckoutDisplay';
import {
  parkedPose,
  parkingPose,
  ParkingDisplay,
} from '../src/game/rendering/world/ap3c/ParkingDisplay';
import type {
  LaneView,
  ParkingBay,
  ParkingVehicle,
} from '../src/game/rendering/world/ap3c/Presentation';

const bay: ParkingBay = { index: 0, x: -770, y: 1250, level: 0, side: -1 };
const route = [
  { x: -640, y: 1600, elevation: 0, yaw: Math.PI - 0.1, at: 0 },
  { ...parkedPose(bay), yaw: -Math.PI + 0.1, at: 1000 },
];
const arriving: ParkingVehicle = {
  visitId: 7,
  phase: 'arriving',
  bay: 0,
  startedAt: 2000,
  route,
};
const normal = { lowPower: false, reducedMotion: false };
const quiet = { lowPower: true, reducedMotion: true };

describe('AP3C isolated presentation', () => {
  it('uses the specific arrival route, short turns and the matching bay', () => {
    expect(parkingPose(arriving, bay, 1999, true)).toBeUndefined();
    const middle = parkingPose(arriving, bay, 2500, true)!;
    expect(middle.x).toBe(-705);
    expect(middle.y).toBe(1425);
    expect(middle.yaw).toBeCloseTo(Math.PI);
    expect(parkingPose(arriving, bay, 3000, true)).toEqual(parkedPose(bay));
    expect(parkingPose(arriving, bay, 2500, false)).toEqual(parkedPose(bay));
    expect(parkingPose(arriving, undefined, 2500, true)).toBeUndefined();
  });

  it('renders only the supplied vehicles and suppresses travel under Reduced Motion', () => {
    const lot = new ParkingDisplay(new Group(), {
      area: { left: -825, top: 1225, right: -455, bottom: 1810 },
      aisle: { x: -640, width: 120 },
      bay: { width: 50, depth: 100 },
      access: { x: -640, y: 2400 },
      footpath: { x: -640, y: 1150 },
      bays: [bay, { ...bay, index: 1, level: 1 }],
    });
    const pass: ParkingVehicle = { missId: 2, phase: 'passing', startedAt: 2000, route };
    const body = lot.root.getObjectByName('parking-car-body') as InstancedMesh;
    const occupied: ParkingVehicle = { visitId: 9, phase: 'parked', bay: 1 };
    lot.update({ openBays: [0], vehicles: [arriving, arriving, occupied, pass] }, 2500, normal);
    expect(body.count).toBe(2);
    lot.update({ openBays: [0, 1], vehicles: [arriving, occupied, pass] }, 2500, quiet);
    expect(body.count).toBe(2);
    const matrix = new Matrix4();
    body.getMatrixAt(1, matrix);
    expect(new Vector3().setFromMatrixPosition(matrix).y).toBeCloseTo(1.04);
    lot.update({ openBays: [0, 1], vehicles: [] }, 3500, quiet);
    expect(body.count).toBe(0);
    lot.dispose();
  });

  it('runs the scanner only for a real paying shopper and forwards only available offers', () => {
    const lane: LaneView = {
      id: 4,
      staffed: true,
      servingCustomerId: 3,
      playerServing: false,
      counter: { x: 0, y: 0 },
      cashier: { x: 1, y: 0 },
      pay: { x: 0, y: 1 },
      next: [],
      progress: 0.42,
      waiting: 2,
      queued: 1,
    };
    expect(laneScanning(lane)).toBe(true);
    expect(laneScanning({ ...lane, servingCustomerId: null })).toBe(false);
    expect(laneScanning({ ...lane, staffed: false })).toBe(false);
    expect(laneScanning({ ...lane, staffed: false, playerServing: true })).toBe(true);
    const request = vi.fn();
    const offer = { lane: 3 as const, cost: 222, position: lane.counter, available: false };
    activateLaneOffer(offer, request);
    activateLaneOffer(null, request);
    expect(request).not.toHaveBeenCalled();
    activateLaneOffer({ ...offer, available: true }, request);
    expect(request).toHaveBeenCalledExactlyOnceWith(3);
  });

  it('poses the actual advancing seller, including the rear row and non-first slot', () => {
    const display = new DepartmentStageDisplay(new Group(), 'bakery', 'bread');
    const slots = [
      { seller: 4, advancing: true },
      { seller: 4, advancing: true },
      { seller: 2, advancing: false },
      { seller: null, advancing: true },
    ];
    display.update(7, { sellers: 6, activeServices: 2, activeSellers: 1, slots }, 400, normal);
    const served = display.root.children.find((part) => part.userData.serving) as InstancedMesh;
    const idle = display.root.children.find(
      (part) => part.userData.serving === false,
    ) as InstancedMesh;
    expect(served.count).toBe(1);
    expect(idle.count).toBe(5);
    const matrix = new Matrix4();
    served.getMatrixAt(0, matrix);
    const rear = new Vector3().setFromMatrixPosition(matrix);
    expect(rear.x).toBeCloseTo(-0.125);
    expect(rear.z).toBeCloseTo(-0.276);
    display.update(
      7,
      {
        sellers: 6,
        activeServices: 2,
        activeSellers: 1,
        slots: [{ seller: 3, advancing: true }],
      },
      420,
      quiet,
    );
    expect(served.count).toBe(1);
    served.getMatrixAt(0, matrix);
    expect(new Vector3().setFromMatrixPosition(matrix).x).toBeCloseTo(0.3345);
    display.dispose();
  });
});
