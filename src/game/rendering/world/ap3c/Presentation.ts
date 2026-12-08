import { Vector3 } from 'three';
import type { CashPointId, GameState, ProductId, Vec2 } from '../../../types';

export interface VisualOptions {
  lowPower: boolean;
  reducedMotion: boolean;
}

export type LaneId = 1 | 2 | 3 | 4;

// The engine view supplies the people and progress. The adapter supplies floor marks for
// lane 1's snake and takes cash targets from the shared layout and cash-point registry.
export interface LaneView {
  id: LaneId;
  counter: Vec2;
  cashier: Vec2;
  pay: Vec2;
  next: readonly Vec2[];
  staffed: boolean;
  playerServing: boolean;
  servingCustomerId: number | null;
  progress: number;
  waiting: number;
  queued: number;
}

export interface LaneOffer {
  lane: LaneId;
  cost: number;
  available: boolean;
  reason?: string;
  position: Vec2;
}

export interface CheckoutView {
  lanes: readonly LaneView[];
  offer: LaneOffer | null;
  cashPoints: readonly { id: CashPointId; position: Vec2 }[];
  cashStacks: GameState['cashStacks'];
}

/** Optional item cue. The lane progress view alone cannot identify a scanned product. */
export interface CheckoutItemCue {
  lane: LaneId;
  customerId: number;
  product: ProductId;
  startedAt: number;
}

export interface ParkingBay extends Vec2 {
  index: number;
  side: -1 | 1;
  level: 0 | 1;
}

export interface ParkingLayout {
  area: { left: number; right: number; top: number; bottom: number };
  aisle: { x: number; width: number };
  bay: { width: number; depth: number };
  footpath: Vec2;
  access: Vec2;
  /** Optional straight ramp on the aisle axis, when provided by the layout. */
  deckRamp?: { entrance: Vec2; deck: Vec2 };
  bays: readonly ParkingBay[];
}

export interface ParkingPose extends Vec2 {
  elevation: number;
  yaw: number;
}

export interface ParkingKeyframe extends ParkingPose {
  /** Elapsed milliseconds relative to the motion's start. Supplied by the adapter. */
  at: number;
}

export type ParkingVehicle =
  | { visitId: number; phase: 'parked'; bay: number }
  | {
      visitId: number;
      phase: 'arriving' | 'departing';
      bay: number;
      startedAt: number;
      route: readonly ParkingKeyframe[];
    }
  | {
      missId: number;
      phase: 'passing';
      startedAt: number;
      route: readonly ParkingKeyframe[];
    };

export interface ParkingView {
  openBays: readonly number[];
  vehicles: readonly ParkingVehicle[];
}

export function worldPosition({ x, y }: Vec2, elevation = 0): Vector3 {
  return new Vector3((x - 640) / 100, elevation, (y - 390) / 100);
}
