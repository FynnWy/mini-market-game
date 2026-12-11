import { Group, type Object3D } from 'three';
import type { Ap4LayoutView, Ap4Bay } from '../../data/ap4Layout';
import { AP4_LOT } from '../../data/ap4Layout';
import type { ParkingView as EngineParking } from '../../data/demandEconomy';
import type { Rect } from '../../data/worldLayout';
import type { CustomerData, Vec2 } from '../../types';
import { addMarketProp } from '../MarketArt';
import { Shapes } from './DepartmentStandArt';
import { ap4Material } from './Ap4MarketArt';
import { block, label } from './WorldKit';
import { parkedPose, ParkingDisplay } from './ap3c/ParkingDisplay';
import {
  worldPosition,
  type ParkingKeyframe,
  type ParkingView,
  type VisualOptions,
} from './ap3c/Presentation';

type Lot = Ap4LayoutView['lot'];
const ARRIVE_MS = 640;
const DEPART_MS = 1900;
const PASS_MS = 2400;
const middle = (left: number, right: number) => (left + right) / 2;
const frame = ({ x, y }: Vec2, yaw: number, at: number): ParkingKeyframe => ({
  x,
  y,
  yaw,
  at,
  elevation: 0,
});
const aisleOf = (bay: Ap4Bay, lot: Lot) =>
  lot.aisles.find(({ left, right }) => bay.curb.x > left && bay.curb.x < right)!;
const baysIn = (module: Rect, bays: readonly Ap4Bay[]) =>
  bays.filter(({ x }) => x > module.left && x < module.right);

export function ap4ParkingView(lot: Lot, view: EngineParking, now: number): ParkingView {
  const available = lot.bays.filter(({ open }) => open);
  const bays = new Map(available.map((bay) => [bay.index, bay]));
  const arrivals = new Map(
    view.transitions
      .filter(({ kind, at }) => kind === 'arrive' && now >= at && now - at < ARRIVE_MS)
      .map((arrival) => [arrival.visitId, arrival]),
  );
  const vehicles: ParkingView['vehicles'][number][] = [];
  const occupied = new Set<number>();
  for (const visit of view.visits) {
    const bay = bays.get(visit.bay);
    if (!bay) continue;
    occupied.add(bay.index);
    const arrival = arrivals.get(visit.visitId);
    if (!arrival || arrival.bay !== bay.index) {
      vehicles.push({ visitId: visit.visitId, phase: 'parked', bay: bay.index });
      continue;
    }
    const aisle = aisleOf(bay, lot);
    const x = middle(aisle.left, aisle.right);
    const yaw = parkedPose({ ...bay, level: 0 }).yaw;
    vehicles.push({
      visitId: visit.visitId,
      bay: bay.index,
      phase: 'arriving',
      startedAt: arrival.at,
      route: [
        frame({ x, y: Math.min(aisle.bottom, bay.y + AP4_LOT.bay.width * 1.4) }, -Math.PI / 2, 0),
        frame({ x, y: bay.y }, yaw, ARRIVE_MS * 0.62),
        frame(bay, yaw, ARRIVE_MS),
      ],
    });
  }
  for (const departure of view.transitions) {
    if (
      departure.kind !== 'depart' ||
      now < departure.at ||
      now - departure.at >= DEPART_MS ||
      occupied.has(departure.bay)
    )
      continue;
    const bay = bays.get(departure.bay);
    if (!bay) continue;
    occupied.add(bay.index);
    const aisle = aisleOf(bay, lot);
    const x = middle(aisle.left, aisle.right);
    const yaw = parkedPose({ ...bay, level: 0 }).yaw;
    vehicles.push({
      visitId: departure.visitId,
      bay: bay.index,
      phase: 'departing',
      startedAt: departure.at,
      route: [
        frame(bay, yaw, 0),
        frame({ x, y: bay.y }, yaw, 420),
        frame({ x, y: Math.min(bay.y + 35, aisle.bottom) }, Math.PI / 2, 620),
        frame({ x, y: aisle.bottom + AP4_LOT.bay.width }, Math.PI / 2, DEPART_MS),
      ],
    });
  }
  for (const { missId, at } of view.missed) {
    if (now < at || now - at >= PASS_MS) continue;
    const { left, right, bottom } = lot.modules[0];
    const y = bottom + AP4_LOT.bay.width / 2;
    vehicles.push({
      missId,
      phase: 'passing',
      startedAt: at,
      route: [
        frame({ x: left - (right - left) / 2, y }, 0, 0),
        frame({ x: lot.sidewalk.right + (right - left) / 2, y }, 0, PASS_MS),
      ],
    });
  }
  return { openBays: available.map(({ index }) => index), vehicles };
}

/** The engine spawns the shopper at the curb. Ease just the exit from the car into their real walk. */
export function ap4ArrivalPose(
  customer: CustomerData,
  event: EngineParking['transitions'][number] | undefined,
  now: number,
  motion: boolean,
): Vec2 | null {
  if (!motion || !event || customer.state !== 'ENTERING') return customer;
  const age = now - event.at;
  if (age < ARRIVE_MS) return null;
  const blend = Math.min(1, (age - ARRIVE_MS) / 420);
  return {
    x: event.point.x + (customer.x - event.point.x) * blend,
    y: event.point.y + (customer.y - event.point.y) * blend,
  };
}

export function ap4CustomerHasCart(lot: Lot, customer: CustomerData): boolean {
  const bay = customer.bay === undefined ? undefined : lot.bays[customer.bay];
  if (!bay) return true;
  if (customer.state === 'ENTERING')
    return !customer.path.some((at) => at.x === lot.corral.x && at.y === lot.corral.y);
  if (customer.state === 'LEAVING' && customer.path.length)
    return customer.path.some((at) => at.x === bay.aisleHead.x && at.y === bay.aisleHead.y);
  return true;
}

export class Ap4Parking {
  readonly display: ParkingDisplay;
  private readonly returns: Array<{ index: number; group: Group }> = [];
  private readonly arrivals = new Map<number, EngineParking['transitions'][number]>();
  private visibilityKey = '';

  constructor(
    parent: Object3D,
    private readonly lot: Lot,
    hall: Rect,
  ) {
    const { modules, aisles, sidewalk, bays, corral } = lot;
    const root = new Group();
    root.name = 'ap4-parking';
    parent.add(root);
    for (const [index, aisle] of aisles.entries()) {
      const group = new Group();
      group.name = 'ap4-cart-return';
      group.position.copy(
        worldPosition({
          x: middle(aisle.left, aisle.right),
          y: middle(sidewalk.top, sidewalk.bottom),
        }),
      );
      block(group, 0, 0.021, 0, 0.43, 0.035, 0.29, 0xc5cdb1, false);
      block(group, 0, 0.065, -0.16, 0.48, 0.08, 0.033, 0x468672, false);
      const cart = addMarketProp(group, 'cart');
      if (cart) cart.scale.setScalar(0.39);
      const sign = label(group, '↩', 0.2, 0.14, {
        id: `ap4:cart-return:${index}`,
        kind: 'object',
        mount: 'billboard',
      });
      sign.object.position.set(0, 0.41, 0.03);
      group.visible = false;
      root.add(group);
      this.returns.push({ index, group });
    }
    this.display = new ParkingDisplay(
      root,
      {
        area: { ...sidewalk, top: modules[0].top, bottom: modules[0].bottom },
        footpath: corral,
        aisle: { x: corral.x, width: AP4_LOT.aisle },
        access: { x: corral.x, y: modules[0].bottom },
        bay: AP4_LOT.bay,
        bays: bays.map((bay) => ({ ...bay, level: 0 })),
      },
      (_layout, open, lowPower) => {
        const active = bays.filter(({ index }) => open.some((bay) => bay.index === index));
        const art = new Shapes(false, lowPower);
        const asphalt = ap4Material.road;
        const paint = 0xe9efd9;
        const slab = (rect: Rect, y: number, height: number, color: number) => {
          const p = worldPosition({
            x: middle(rect.left, rect.right),
            y: middle(rect.top, rect.bottom),
          });
          art.box(
            p.x,
            y,
            p.z,
            (rect.right - rect.left) / 100,
            height,
            (rect.bottom - rect.top) / 100,
            color,
          );
        };
        // The sidewalk continues past the lot to both exit aprons.
        slab(
          {
            ...sidewalk,
            left: Math.min(hall.left, sidewalk.left),
            right: Math.max(hall.right, sidewalk.right),
          },
          0.016,
          0.055,
          ap4Material.concrete,
        );
        slab(
          {
            left: Math.min(hall.left, sidewalk.left),
            right: Math.max(hall.right, sidewalk.right),
            top: hall.bottom,
            bottom: sidewalk.top,
          },
          0.013,
          0.046,
          ap4Material.concrete,
        );
        for (const [index, aisle] of aisles.entries()) {
          const module = modules[index];
          const installed = baysIn(module, active);
          if (!installed.length) continue;
          slab(aisle, -0.022, 0.04, asphalt);
          const roadHeight = AP4_LOT.bay.width;
          slab(
            { ...module, top: module.bottom, bottom: module.bottom + roadHeight },
            -0.022,
            0.04,
            asphalt,
          );
          for (const side of [-1, 1]) {
            const line =
              middle(aisle.left, aisle.right) + side * 0.375 * (aisle.right - aisle.left);
            const last = Math.max(...installed.map(({ y }) => y)) + AP4_LOT.bay.width / 2;
            slab(
              { left: line - 8, right: line + 8, top: sidewalk.top + 6, bottom: last },
              0.008,
              0.022,
              0x83998c,
            );
            for (let y = aisle.top + 8; y < last; y += 42)
              slab(
                { left: line - 6, right: line + 6, top: y, bottom: Math.min(y + 15, last) },
                0.022,
                0.01,
                paint,
              );
          }
        }
        const { width, depth } = AP4_LOT.bay;
        for (const bay of active) {
          const { x, y } = bay;
          const rect = {
            left: x - depth / 2,
            right: x + depth / 2,
            top: y - width / 2,
            bottom: y + width / 2,
          };
          slab(rect, -0.014, 0.043, 0x6d8388);
          for (const edge of [rect.top + 1, rect.bottom - 1])
            slab({ ...rect, top: edge - 0.9, bottom: edge + 0.9 }, 0.018, 0.012, paint);
        }
        return art.finish();
      },
    );
  }

  update(
    layout: Pick<Ap4LayoutView, 'lot'>,
    parking: EngineParking,
    time: number,
    options: VisualOptions,
  ): void {
    const view = ap4ParkingView(layout.lot, parking, time);
    const key = view.openBays.join(',');
    if (key !== this.visibilityKey) {
      const open = layout.lot.bays.filter(({ open }) => open);
      for (const { index, group } of this.returns)
        group.visible = baysIn(this.lot.modules[index], open).length > 0;
      this.visibilityKey = key;
    }
    this.arrivals.clear();
    for (const event of parking.transitions)
      if (event.kind === 'arrive' && time - event.at < ARRIVE_MS + 420)
        this.arrivals.set(event.visitId, event);
    this.display.update(view, time, options);
    this.display.root.userData.visits = parking.visits.map(({ visitId, bay }) => ({
      visitId,
      bay,
    }));
  }

  customerPose(customer: CustomerData, now: number, motion: boolean): Vec2 | null {
    return ap4ArrivalPose(customer, this.arrivals.get(customer.id), now, motion);
  }
  hasCart(customer: CustomerData): boolean {
    return ap4CustomerHasCart(this.lot, customer);
  }
}
