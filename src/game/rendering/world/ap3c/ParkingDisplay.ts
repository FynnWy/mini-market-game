import { Color, Group, InstancedMesh, Mesh, Object3D } from 'three';
import { marketGeometry } from '../../MarketArt';
import { departmentArtMaterial, Shapes } from '../DepartmentStandArt';
import { material } from '../WorldKit';
import {
  type ParkingBay,
  type ParkingLayout,
  type ParkingPose,
  type ParkingVehicle,
  type ParkingView,
  type VisualOptions,
  worldPosition,
} from './Presentation';

export const PARKING_DECK_ELEVATION = 1.04;
const MAX_BAYS = 50;
const MAX_MOVING = 6;
const bodyColors = [0xc35f4f, 0x4ca49a, 0xe7a652, 0x638cc0, 0xe4dbba, 0x947cad];

export function parkedPose(bay: ParkingBay): ParkingPose {
  const { x, y, side, level } = bay;
  return { x, y, elevation: level * PARKING_DECK_ELEVATION, yaw: side < 0 ? Math.PI : 0 };
}

/** A trip is drawn only from its supplied route. In particular a miss has no bay or shopper. */
export function parkingPose(
  vehicle: ParkingVehicle,
  bay: ParkingBay | undefined,
  time: number,
  motion: boolean,
): ParkingPose | undefined {
  if (vehicle.phase !== 'passing' && !bay) return;
  if (vehicle.phase === 'parked') return parkedPose(bay!);
  const elapsed = time - vehicle.startedAt;
  if (elapsed < 0) return;
  const route = vehicle.route;
  if (!motion || !route.length || elapsed >= route[route.length - 1].at)
    return vehicle.phase === 'arriving' ? parkedPose(bay!) : undefined;
  let from = route[0];
  for (let index = 1; index < route.length; index++) {
    const to = route[index];
    if (elapsed < to.at) {
      const progress = Math.max(0, (elapsed - from.at) / (to.at - from.at));
      const delta = to.yaw - from.yaw;
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
      return {
        x: from.x + (to.x - from.x) * progress,
        y: from.y + (to.y - from.y) * progress,
        elevation: from.elevation + (to.elevation - from.elevation) * progress,
        yaw: from.yaw + turn * progress,
      };
    }
    from = to;
  }
  return from;
}

function lotGeometry(layout: ParkingLayout, bays: readonly ParkingBay[], lowPower: boolean) {
  const art = new Shapes(false, lowPower);
  const { left, right, top, bottom } = layout.area;
  const width = (right - left) / 100;
  const { x: center, z: front } = worldPosition({ x: (left + right) / 2, y: top });
  const aisle = worldPosition(layout.footpath).x;
  const edge = 0x82aa93;
  const paint = 0xe8edcf;
  const asphalt = 0x586e74;
  for (const level of [0, 1]) {
    const floor = bays.filter((bay) => bay.level === level);
    if (!floor.length) continue;
    const elevation = level * PARKING_DECK_ELEVATION;
    const last = Math.min(bottom, Math.max(...floor.map((bay) => bay.y)) + layout.bay.width / 2);
    const depth = (last - top) / 100;
    const z = front + depth / 2;
    art.box(center, elevation - 0.051, z, width, 0.1, depth, asphalt);
    for (const side of [-1, 1]) {
      const x = center + side * (width / 2 - 0.037);
      art.box(x, elevation + 0.045, z, 0.073, 0.11, depth, edge);
      if (level) {
        art.box(x, elevation + 0.24, z, 0.062, 0.055, depth, edge);
        for (const fraction of [0.07, 0.34, 0.65, 0.93]) {
          art.box(x - side * 0.05, 0.49, front + fraction * depth, 0.14, 1.53, 0.14, edge);
        }
      }
    }
    for (const bay of floor) {
      const { x, z } = worldPosition(bay);
      const bayWidth = layout.bay.width / 100;
      const bayDepth = layout.bay.depth / 100;
      art.box(x, elevation + 0.007, z, bayDepth * 0.92, 0.015, bayWidth * 0.84, 0x657980);
      art.box(x, elevation + 0.019, z - bayWidth * 0.47, bayDepth, 0.012, 0.026, paint);
      art.box(x, elevation + 0.019, z + bayWidth * 0.47, bayDepth, 0.012, 0.026, paint);
      art.box(
        x + bay.side * bayDepth * 0.42,
        elevation + 0.042,
        z,
        0.09,
        0.08,
        bayWidth * 0.7,
        edge,
      );
    }
    for (let d = 0.61; d < depth - 0.26; d += 0.78)
      art.box(aisle, elevation + 0.012, front + d, 0.026, 0.017, 0.29, 0xecc56d);
  }
  // The access surface continues to the shared road, even at the smallest open lot.
  const entrance = worldPosition(layout.access);
  const length = Math.abs(entrance.z - front);
  art.box(
    aisle,
    -0.079,
    (front + entrance.z) / 2,
    layout.aisle.width / 100,
    0.115,
    length,
    asphalt,
  );
  if (bays.some(({ level }) => level === 1) && layout.deckRamp) {
    const { entrance: rampEntrance, deck } = layout.deckRamp;
    const start = worldPosition(rampEntrance);
    const end = worldPosition(deck);
    const lastOpen = Math.max(...bays.filter((bay) => bay.level === 1).map((bay) => bay.y));
    const section = worldPosition({ x: layout.aisle.x, y: lastOpen + layout.bay.width / 2 });
    const deckConnector = end.z - section.z;
    if (deckConnector > 0) {
      const z = (end.z + section.z) / 2;
      const width = layout.aisle.width / 100;
      art.box(aisle, PARKING_DECK_ELEVATION - 0.051, z, width, 0.1, deckConnector, asphalt);
      for (const side of [-1, 1]) {
        const x = aisle + side * (width / 2 - 0.04);
        art.box(x, PARKING_DECK_ELEVATION + 0.06, z, 0.06, 0.13, deckConnector, edge);
        art.box(
          x,
          PARKING_DECK_ELEVATION / 2,
          section.z + deckConnector * 0.58,
          0.09,
          PARKING_DECK_ELEVATION,
          0.12,
          edge,
        );
      }
    }
    const dz = start.z - end.z;
    const elevation = PARKING_DECK_ELEVATION;
    const rampDepth = Math.hypot(dz, elevation);
    const tilt = Math.atan2(elevation, dz);
    for (const [x, y, w, h, color] of [
      [aisle, elevation / 2 - 0.045, 1.15, 0.095, asphalt],
      [aisle - 0.55, elevation / 2 + 0.065, 0.065, 0.11, edge],
      [aisle + 0.55, elevation / 2 + 0.065, 0.065, 0.11, edge],
    ])
      art.bevel(x, y, (start.z + end.z) / 2, w, h, rampDepth, color, tilt);
  }
  const sign = aisle - 0.83;
  art.box(sign, 0.37, front - 0.085, 0.055, 0.73, 0.058, edge);
  art.box(sign, 0.79, front - 0.085, 0.39, 0.36, 0.063, 0x387a9b);
  for (const z of [-0.126, -0.044]) {
    art.box(sign - 0.063, 0.79, front + z, 0.043, 0.229, 0.021, paint);
    art.box(sign + 0.001, 0.88, front + z, 0.12, 0.042, 0.021, paint);
    art.box(sign + 0.001, 0.801, front + z, 0.12, 0.038, 0.021, paint);
    art.box(sign + 0.047, 0.84, front + z, 0.038, 0.071, 0.021, paint);
  }
  for (let i = -2; i <= 2; i++)
    art.box(aisle + i * 0.19, 0.014, front + 0.18, 0.105, 0.019, 0.285, paint);
  return art.finish();
}

/** One body batch and one trim batch for every visible parked or travelling car. */
export class ParkingDisplay {
  readonly root = new Group();
  private readonly ground = new Mesh(undefined, departmentArtMaterial);
  private readonly cars: InstancedMesh;
  private readonly trim: InstancedMesh;
  private readonly stamp = new Object3D();
  private readonly color = new Color();
  private readonly bays: ReadonlyMap<number, ParkingBay>;
  private openKey?: string;
  private open = new Set<number>();
  private readonly ownedGeometry = new Set<InstancedMesh>();

  constructor(
    parent: Object3D,
    private readonly layout: ParkingLayout,
    private readonly drawGround = lotGeometry,
  ) {
    this.root.name = 'ap3c-parking';
    this.ground.name = 'parking-pavement';
    this.bays = new Map(layout.bays.map((bay) => [bay.index, bay]));
    this.cars = this.batch('car_paint', 'parking-car-body');
    this.trim = this.batch('car_trim', 'parking-car-trim');
    this.root.add(this.ground, this.cars, this.trim);
    parent.add(this.root);
  }

  update(view: ParkingView, time: number, options: VisualOptions): void {
    const key = `${options.lowPower}:${view.openBays.join(',')}`;
    if (key !== this.openKey) {
      this.openKey = key;
      this.open = new Set(view.openBays);
      const bays = this.layout.bays.filter(({ index }) => this.open.has(index));
      this.ground.geometry.dispose();
      this.ground.geometry = this.drawGround(this.layout, bays, options.lowPower);
      this.ground.visible = bays.length > 0;
    }
    let count = 0;
    let moving = 0;
    const seen = new Set<number>();
    for (const vehicle of view.vehicles) {
      if (count === MAX_BAYS + MAX_MOVING) break;
      const passing = vehicle.phase === 'passing';
      const bay = passing || !this.open.has(vehicle.bay) ? undefined : this.bays.get(vehicle.bay);
      const move = !options.reducedMotion && moving < (options.lowPower ? 3 : MAX_MOVING);
      const pose = parkingPose(vehicle, bay, time, move);
      if (!pose) continue;
      if (!passing) {
        if (seen.has(vehicle.visitId)) continue;
        seen.add(vehicle.visitId);
      }
      if (move && vehicle.phase !== 'parked') moving++;
      this.stamp.position.copy(worldPosition(pose, pose.elevation));
      this.stamp.rotation.y = pose.yaw;
      this.stamp.scale.setScalar(0.71);
      this.stamp.updateMatrix();
      this.cars.setMatrixAt(count, this.stamp.matrix);
      this.trim.setMatrixAt(count, this.stamp.matrix);
      const id = passing ? vehicle.missId : vehicle.visitId;
      this.cars.setColorAt(
        count++,
        this.color.setHex(bodyColors[Math.abs(id) % bodyColors.length]),
      );
    }
    for (const mesh of [this.cars, this.trim]) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.boundingSphere = null;
    }
  }

  dispose(): void {
    this.ground.geometry.dispose();
    for (const mesh of [this.cars, this.trim]) {
      mesh.dispose();
      if (this.ownedGeometry.has(mesh)) mesh.geometry.dispose();
    }
    this.root.removeFromParent();
  }

  private batch(asset: string, name: string): InstancedMesh {
    const paint = asset === 'car_paint';
    const authored = marketGeometry(asset);
    const fallback = new Shapes(false, true);
    if (!authored) {
      if (paint) {
        fallback.box(0, 0.29, 0, 1.05, 0.29, 0.61, 0xffffff);
        fallback.box(0.02, 0.48, 0, 0.55, 0.24, 0.52, 0xffffff);
      } else {
        for (const z of [-0.26, 0.26]) {
          fallback.box(0, 0.48, z, 0.4, 0.12, 0.035, 0x9bd5d3);
          for (const x of [-0.34, 0.34]) {
            fallback.round(x, 0.139, z * 1.18, 0.27, 0.27, 0.114, 0x283743);
          }
        }
      }
    }
    const mesh = new InstancedMesh(
      authored ?? fallback.finish(),
      paint ? material(0xffffff) : departmentArtMaterial,
      MAX_BAYS + MAX_MOVING,
    );
    if (!authored) this.ownedGeometry.add(mesh);
    mesh.name = name;
    mesh.count = 0;
    return mesh;
  }
}
