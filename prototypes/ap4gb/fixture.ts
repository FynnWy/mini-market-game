import { GameEngine } from '../../src/game/systems/GameEngine';
import { createInitialState } from '../../src/game/systems/SaveSystem';
import type { BulkMode } from '../../src/game/data/departmentEconomy';
import type { DepartmentOfferPreview, DepartmentUpgrade } from '../../src/game/data/departments';
import { collectPoint, pickPoint, stockPoint } from './art';

export type Stand = 'tomato' | 'bakery';
export type Point = { x: number; z: number };
export const returnPoint = { x: -0.35, z: -3.86 };
export const capacity = 6;
export type MarketEvent =
  | { kind: 'pick' | 'restock' | 'return'; count: number }
  | { kind: 'handoff'; stand: Stand; shopper: number }
  | { kind: 'sale' | 'cash'; amount: number };
export interface Shopper extends Point {
  id: number;
  heading: number;
  moving: boolean;
  phase: Stand | 'checkout' | 'leaving' | 'entering';
  product: Stand;
  bag: boolean;
  route: Point[];
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const at = (x: number, z: number): Point => ({ x, z });
const points = {
  tomato: (i: number) => at(-2.64 + i * 0.12, 1.12 + i * 0.49),
  bakery: (i: number) => at(1.13, -1.12 + i * 0.47),
  checkout: (i: number) => at(0.98, 2.77 - i * 0.56),
};

/** Only staging coordinates for this room. The AP4 layout and navigation are not imported here. */
export function freePosition({ x, z }: Point, developed: boolean) {
  if (x < -4.81 || x > 4.82 || z < -4.19 || z > 5.38) return false;
  if (z > 4.27 && Math.abs(x) > 1.01 && z < 4.73) return false;
  const solids = [
    [-4.25, -1.34, -0.88, 1.07],
    [-4.05, -3.34, 1.02, 1.23],
    [-2.24, -1.52, 1.02, 1.23],
    [1.36, developed ? 4.65 : 4.22, -2.14, -0.38],
    ...(developed ? [[1.34, 3.42, -3.53, -2.92]] : []),
    [1.67, 3.35, 0.76, 3.35],
    [-2.29, -0.94, -3.9, -2.69],
    [-4.86, -2.51, -4.2, -2.96],
    [2.35, 4.87, -3.98, -2.31],
    [0.43, 0.66, 0.45, 2.8],
    [1.33, 1.54, 0.45, 2.8],
  ];
  return !solids.some(([l, r, t, b]) => x > l && x < r && z > t && z < b);
}

/** The fixture owns merchandise and cash events. It uses the AP4 engine for quote validation in memory. */
export class FixtureMarket {
  engine!: GameEngine;
  developed = false;
  player: Point = at(-0.37, 3.56);
  heading = Math.PI;
  carry = 0;
  pallet = 12;
  stock = { tomato: 17, bakery: 10 };
  cash = 0;
  scan = 0;
  sales = 0;
  deliveries = 0;
  readonly shoppers: Shopper[] = [];
  readonly events: MarketEvent[] = [];
  readonly service = { tomato: 0, bakery: 0 };
  private readonly serviceSeconds = { tomato: 0, bakery: 0 };
  private pickupWait = 0;
  private returnWait = 0;
  private shelfWait = 0;
  private deliveryWait = 0;

  constructor() {
    this.reset(false);
  }
  private makeEngine(developed: boolean) {
    const s = createInitialState('ap4');
    s.money = developed ? 5210 : 1690;
    s.upgrades.wheatPlots = 1;
    s.upgrades.breadOven = 1;
    s.unlockedProducts.push('wheat', 'bread');
    const { tomato, bakery } = s.ap2!.departments;
    tomato.quality = developed ? 26 : 4;
    bakery.quality = developed ? 25 : 5;
    tomato.staff = developed ? 2 : 1;
    bakery.staff = developed ? 2 : 1;
    return new GameEngine(s, { economy: 'ap4' });
  }
  reset(developed: boolean) {
    this.developed = developed;
    this.engine = this.makeEngine(developed);
    for (const stand of ['tomato', 'bakery'] as const) this.refreshServiceSeconds(stand);
    this.player = at(-0.37, 3.56);
    this.heading = Math.PI;
    this.carry = 0;
    this.pallet = 12;
    this.cash = 0;
    this.scan = 0;
    this.sales = 0;
    this.deliveries = 0;
    this.stock = { tomato: developed ? 24 : 17, bakery: developed ? 20 : 10 };
    this.events.length = 0;
    this.shoppers.length = 0;
    this.service.tomato = 0;
    this.service.bakery = 0;
    this.pickupWait = 0;
    this.returnWait = 0;
    this.shelfWait = 0;
    this.deliveryWait = 0;
    for (const phase of ['tomato', 'bakery', 'checkout'] as const) {
      for (let i = 0; i < (developed ? 3 : 2); i++) {
        const product = phase === 'checkout' ? (i % 2 ? 'bakery' : 'tomato') : phase;
        this.shoppers.push({
          id: this.shoppers.length,
          ...points[phase](i),
          heading: Math.PI,
          moving: false,
          phase,
          product,
          bag: phase === 'checkout',
          route: [],
        });
      }
    }
  }
  get money() {
    return this.engine.state.money;
  }
  sellerCount(stand: Stand) {
    return this.engine.state.ap2!.departments[stand].staff;
  }
  private refreshServiceSeconds(stand: Stand) {
    this.serviceSeconds[stand] = this.offer(stand, 'speed', 1).itemServiceMs.from / 1000;
  }
  offer(stand: Stand, kind: DepartmentUpgrade, mode: BulkMode): DepartmentOfferPreview {
    return this.engine.previewDepartmentUpgrade(stand, kind, mode)!;
  }
  purchase(offer: DepartmentOfferPreview) {
    if (!offer.quote || !offer.available)
      return { ok: false, reason: offer.reason ?? 'Unavailable' } as const;
    const result = this.engine.purchaseDepartmentUpgrade(
      offer.id,
      offer.kind,
      offer.mode,
      offer.quote,
    );
    if (result.ok && offer.kind === 'speed') this.refreshServiceSeconds(offer.id as Stand);
    return result;
  }
  step(dt: number, x: number, z: number, modal: boolean) {
    // Keyboard and touch use the same local collisions and do not interact behind a modal.
    if (!modal) {
      if (Math.hypot(x, z) > 0.05) {
        this.heading = Math.atan2(x, z);
        const nx = this.player.x + x * dt * 2.7;
        const nz = this.player.z + z * dt * 2.7;
        if (freePosition(at(nx, this.player.z), this.developed)) this.player.x = nx;
        if (freePosition(at(this.player.x, nz), this.developed)) this.player.z = nz;
      }
      this.action(dt);
    }
    this.commerce(dt);
  }
  private action(dt: number) {
    this.pickupWait = distance(this.player, pickPoint) < 0.51 ? this.pickupWait + dt : 0;
    this.returnWait = distance(this.player, returnPoint) < 0.47 ? this.returnWait + dt : 0;
    this.shelfWait = distance(this.player, stockPoint) < 0.46 ? this.shelfWait + dt : 0;
    if (this.pickupWait > 0.2 && this.carry === 0 && this.pallet) {
      const count = Math.min(capacity, this.pallet);
      this.pallet -= count;
      this.carry = count;
      this.events.push({ kind: 'pick', count });
    }
    if (this.returnWait > 0.33 && this.carry) {
      const count = this.carry;
      this.carry = 0;
      this.pallet += count;
      this.events.push({ kind: 'return', count });
    }
    if (this.shelfWait > 0.22 && this.carry && this.stock.tomato < 24) {
      const count = Math.min(this.carry, 24 - this.stock.tomato);
      this.carry -= count;
      this.stock.tomato += count;
      this.events.push({ kind: 'restock', count });
    }
    if (distance(this.player, collectPoint) < 0.55 && this.cash) {
      const amount = this.cash;
      this.cash = 0;
      this.engine.state.money += amount;
      this.events.push({ kind: 'cash', amount });
    }
  }
  private commerce(dt: number) {
    this.deliveryWait += dt;
    if (this.deliveryWait >= 8) {
      this.deliveryWait = 0;
      if (this.pallet < 12) {
        this.pallet = Math.min(12, this.pallet + 3);
        this.deliveries++;
      }
      if (this.stock.bakery < 10) this.stock.bakery += 3;
    }
    const queues = {
      tomato: this.line('tomato'),
      bakery: this.line('bakery'),
      checkout: this.line('checkout'),
    };
    for (const stand of ['tomato', 'bakery'] as const) {
      const customer = queues[stand][0];
      if (
        !customer ||
        customer.route.length ||
        !this.stock[stand] ||
        distance(customer, points[stand](0)) > 0.12
      ) {
        this.service[stand] = 0;
        continue;
      }
      this.service[stand] += dt;
      const time = this.serviceSeconds[stand];
      if (this.service[stand] >= time) {
        this.service[stand] = 0;
        this.stock[stand]--;
        customer.bag = true;
        customer.phase = 'checkout';
        customer.route =
          stand === 'tomato'
            ? [at(-0.17, 1.13), at(-0.17, 3.04), at(0.98, 3.03)]
            : [at(1.02, -0.2), at(-0.17, 0.23), at(-0.17, 3.04), at(0.98, 3.03)];
        this.events.push({ kind: 'handoff', stand, shopper: customer.id });
      }
    }
    const payer = queues.checkout[0];
    if (payer && !payer.route.length && distance(payer, points.checkout(0)) < 0.13) {
      this.scan += dt / 3.65;
      if (this.scan >= 1) {
        this.scan = 0;
        this.sales++;
        const product = payer.product === 'tomato' ? 'tomato' : 'bread';
        const amount = this.offer(payer.product, 'quality', 1).products.find(
          (p) => p.productId === product,
        )!.price.from;
        this.cash += amount;
        payer.phase = 'leaving';
        payer.bag = false;
        payer.route = [at(0.98, 3.48), at(0.05, 3.71), at(0.05, 5.08)];
        this.events.push({ kind: 'sale', amount });
      }
    } else this.scan = 0;
    for (const shopper of this.shoppers) {
      const route = shopper.route;
      if (!route.length && shopper.phase === 'leaving') {
        shopper.phase = 'entering';
        shopper.product = shopper.product === 'tomato' ? 'bakery' : 'tomato';
        route.push(at(0.1, 3.75), at(-0.26, 0.18));
      } else if (!route.length && shopper.phase === 'entering') shopper.phase = shopper.product;
      const phase = shopper.phase;
      const place =
        phase === 'leaving' || phase === 'entering' ? undefined : queues[phase].indexOf(shopper);
      const target =
        route[0] ??
        (place !== undefined && place >= 0
          ? points[phase as keyof typeof points](Math.min(3, place))
          : undefined);
      const length = target ? distance(shopper, target) : 0;
      shopper.moving = length > 0.027;
      if (target && length > 0.027) {
        const speed = Math.min(length, dt * 1.55) / length;
        shopper.heading = Math.atan2(target.x - shopper.x, target.z - shopper.z);
        shopper.x += (target.x - shopper.x) * speed;
        shopper.z += (target.z - shopper.z) * speed;
      } else if (route.length) route.shift();
      else if (phase === 'bakery' || phase === 'checkout') shopper.heading = Math.PI / 2;
      else shopper.heading = Math.PI;
    }
  }
  private line(phase: keyof typeof points) {
    const list = this.shoppers.filter((shopper) => shopper.phase === phase);
    const target = points[phase](0);
    return list.sort((a, b) => {
      return (
        Number(Boolean(a.route.length)) - Number(Boolean(b.route.length)) ||
        distance(a, target) - distance(b, target)
      );
    });
  }
}
