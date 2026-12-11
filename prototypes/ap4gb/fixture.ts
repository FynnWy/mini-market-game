import { GameEngine } from '../../src/game/systems/GameEngine';
import { createInitialState } from '../../src/game/systems/SaveSystem';
import type { BulkMode } from '../../src/game/data/departmentEconomy';
import type { DepartmentOfferPreview, DepartmentUpgrade } from '../../src/game/data/departments';
import { collectPoint, pickPoint, stockPoint } from './art';

export type Stand = 'tomato' | 'bakery';
export type Point = { x: number; z: number };
export const returnPoint = { x: -0.35, z: -3.86 };
export const capacity = 6;
export const shopperLimit = 12;
export const shelfCapacity = { tomato: 30, bakery: 27 };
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
  ticket: number;
  purchases: number;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const at = (x: number, z: number): Point => ({ x, z });
const checkin = at(0.98, 0.24);
const produceJunction = at(-0.74, 1.47);
const bakeryJunction = at(1.72, 0.02);
const entrance = at(-0.29, 4.93);
const exit = at(0.69, 4.93);
const lines = {
  tomato: [
    at(-2.62, 1.47),
    at(-3.23, 1.47),
    at(-3.85, 1.47),
    at(-4.46, 1.47),
    ...Array.from({ length: 8 }, (_, i) => at(-4.46 + i * 0.47, 2.12 + Number(i > 1) * 0.67)),
  ],
  bakery: [
    at(2.57, -0.23),
    at(3.2, -0.23),
    at(3.84, -0.23),
    at(4.47, -0.23),
    ...Array.from({ length: 8 }, (_, i) =>
      at(i < 6 ? 4.47 : 4.47 - (i - 5) * 0.61, Math.min(3.83, 0.4 + i * 0.63)),
    ),
  ],
  checkout: Array.from({ length: 5 }, (_, i) => at(0.98, 2.79 - i * 0.56)),
};
const stands = ['tomato', 'bakery'] as const;
const solids = [
  [-4.25, -1.34, -0.88, 1.07],
  [-4.05, -3.34, 1.02, 1.23],
  [-2.24, -1.52, 1.02, 1.23],
  [1.36, 4.22, -2.14, -0.38],
  [1.67, 3.35, 0.76, 3.35],
  [-2.29, -0.94, -3.9, -2.69],
  [-4.86, -2.51, -4.2, -2.96],
  [2.35, 4.87, -3.98, -2.31],
  [0.43, 0.66, 0.45, 2.8],
  [1.33, 1.54, 0.45, 2.8],
];
const expandedSolids = [...solids, [4.22, 4.65, -2.14, -0.38], [1.34, 3.42, -3.53, -2.92]];

/** Only staging coordinates for this room. The AP4 layout and navigation are not imported here. */
export function freePosition({ x, z }: Point, developed: boolean) {
  if (x < -4.81 || x > 4.82 || z < -4.19 || z > 5.38) return false;
  if (z > 4.27 && Math.abs(x) > 1.01 && z < 4.73) return false;
  return !(developed ? expandedSolids : solids).some(
    ([l, r, t, b]) => x > l && x < r && z > t && z < b,
  );
}

/** The fixture owns merchandise and cash events. It uses the AP4 engine for quote validation in memory. */
export class FixtureMarket {
  engine!: GameEngine;
  developed = false;
  player: Point = at(-0.37, 3.56);
  heading = Math.PI;
  carry = 0;
  pallet = 12;
  stock = { tomato: 24, bakery: 15 };
  cash = 0;
  scan = 0;
  scanProduct: Stand = 'tomato';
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
  private nextTicket = 0;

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
    for (const stand of stands) this.refreshServiceSeconds(stand);
    this.player = at(-0.37, 3.56);
    this.heading = Math.PI;
    this.carry = 0;
    this.pallet = 12;
    this.cash = 0;
    this.scan = 0;
    this.sales = 0;
    this.deliveries = 0;
    this.stock = developed ? { ...shelfCapacity } : { tomato: 24, bakery: 15 };
    this.events.length = 0;
    this.shoppers.length = 0;
    this.service.tomato = 0;
    this.service.bakery = 0;
    this.pickupWait = 0;
    this.returnWait = 0;
    this.shelfWait = 0;
    this.deliveryWait = 0;
    this.nextTicket = 0;
    for (const phase of ['tomato', 'bakery', 'checkout'] as const) {
      for (let i = 0; i < (developed ? 4 : phase === 'checkout' ? 3 : 2); i++) {
        const product = phase === 'checkout' ? (i % 2 ? 'bakery' : 'tomato') : phase;
        this.shoppers.push({
          id: this.shoppers.length,
          ...lines[phase][i],
          heading: phase === 'checkout' ? Math.PI / 2 : Math.PI,
          moving: false,
          phase,
          product,
          bag: phase === 'checkout',
          route: [],
          ticket: this.nextTicket++,
          purchases: 0,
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
  workProgress(stand: Stand) {
    return this.service[stand] / this.serviceSeconds[stand];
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
    if (this.shelfWait > 0.22 && this.carry && this.stock.tomato < shelfCapacity.tomato) {
      const count = Math.min(this.carry, shelfCapacity.tomato - this.stock.tomato);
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
    if (this.deliveryWait >= 7) {
      this.deliveryWait = 0;
      if (this.pallet < 12) {
        this.pallet = Math.min(12, this.pallet + 3);
        this.deliveries++;
      }
      this.stock.bakery = Math.min(
        this.developed ? shelfCapacity.bakery : 18,
        this.stock.bakery + 3,
      );
    }
    const queues = {
      tomato: this.line('tomato'),
      bakery: this.line('bakery'),
      checkout: this.line('checkout'),
    };
    let checkoutPlaces = lines.checkout.length - queues.checkout.length;
    for (const stand of stands) {
      const customer = queues[stand][0];
      if (
        !customer ||
        customer.route.length ||
        !this.stock[stand] ||
        distance(customer, lines[stand][0]) > 0.1
      ) {
        this.service[stand] = 0;
        continue;
      }
      const time = this.serviceSeconds[stand];
      this.service[stand] = Math.min(time, this.service[stand] + dt);
      if (checkoutPlaces > 0 && this.service[stand] >= time) {
        checkoutPlaces--;
        this.service[stand] = 0;
        this.stock[stand]--;
        customer.bag = true;
        customer.phase = 'checkout';
        customer.ticket = this.nextTicket++;
        customer.route =
          stand === 'tomato'
            ? [produceJunction, at(-0.74, 0.21), checkin]
            : [bakeryJunction, checkin];
        this.events.push({ kind: 'handoff', stand, shopper: customer.id });
      }
    }
    const payer = queues.checkout[0];
    if (payer && !payer.route.length && distance(payer, lines.checkout[0]) < 0.13) {
      this.scanProduct = payer.product;
      this.scan += dt / 3.4;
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
        payer.purchases++;
        payer.route = [at(0.97, 3.59), exit];
        this.events.push({ kind: 'sale', amount });
      }
    } else this.scan = 0;
    for (const shopper of this.shoppers) {
      const route = shopper.route;
      if (!route.length && shopper.phase === 'leaving') {
        shopper.phase = 'entering';
        shopper.product = shopper.product === 'tomato' ? 'bakery' : 'tomato';
        if (shopper.product === 'tomato')
          route.push(entrance, at(-0.61, 3.5), at(-4.65, 3.14), at(-4.65, 2.45));
        else route.push(entrance, at(0.06, 3.78), at(4.62, 3.77), at(4.62, 0.52));
      } else if (!route.length && shopper.phase === 'entering') {
        shopper.phase = shopper.product;
        shopper.ticket = this.nextTicket++;
      }
      const phase = shopper.phase;
      const place =
        phase === 'leaving' || phase === 'entering' ? undefined : queues[phase].indexOf(shopper);
      const target =
        route[0] ??
        (place !== undefined && place >= 0 ? lines[phase as keyof typeof lines][place] : undefined);
      const length = target ? distance(shopper, target) : 0;
      shopper.moving = length > 0.035;
      if (target && length > 0.027) {
        const speed = Math.min(length, dt * 1.59) / length;
        const x = shopper.x + (target.x - shopper.x) * speed;
        const z = shopper.z + (target.z - shopper.z) * speed;
        const blocked = this.shoppers.some(
          (other) =>
            other !== shopper &&
            other.phase === phase &&
            !other.route.length &&
            other.ticket < shopper.ticket &&
            Math.hypot(other.x - x, other.z - z) < 0.37 &&
            Math.hypot(other.x - x, other.z - z) < distance(other, shopper),
        );
        if (blocked) shopper.moving = false;
        else {
          shopper.heading = Math.atan2(target.x - shopper.x, target.z - shopper.z);
          if (freePosition(at(x, z), this.developed)) {
            shopper.x = x;
            shopper.z = z;
          } else shopper.moving = false;
        }
      } else if (route.length) route.shift();
      else shopper.heading = phase === 'checkout' ? Math.PI / 2 : Math.PI;
    }
  }
  private line(phase: keyof typeof lines) {
    return this.shoppers
      .filter((shopper) => shopper.phase === phase)
      .sort((a, b) => a.ticket - b.ticket);
  }
}
