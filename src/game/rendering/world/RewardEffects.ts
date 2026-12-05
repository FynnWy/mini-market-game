import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  OctahedronGeometry,
  type Object3D,
  Vector3,
} from 'three';
import { moneyTier, type MoneyTier } from '../../data/currency';
import type { CashPointId, GameState, GameEvent } from '../../types';
import { CashModels } from './CashVisuals';

export const CASH_FLIGHT_MS = 480;
const MAX_FLIGHTS = 8;
const MAX_SPARKS = 12;
const DEPOSIT_FLIGHT_MS = 330;
const BILL_DELAY_MS = 32;
const DEPOSIT_BOUNCE_MS = 140;

interface Flight {
  from: Vector3;
  tier: MoneyTier;
  started: number;
  count: number;
  deposit?: { id: CashPointId; to: Vector3; amount: number; landed: number };
}

interface Spark {
  origin: Vector3;
  started: number;
  bearing: number;
  color: number;
}

/** Bounded render-only effects. The same animation clock drives the HUD. */
export class RewardEffects {
  private readonly cash: CashModels;
  private readonly sparks = new InstancedMesh(
    new OctahedronGeometry(1),
    new MeshBasicMaterial({ color: 0xffffff }),
    MAX_SPARKS,
  );
  private readonly matrix = new Matrix4();
  private readonly color = new Color();
  private readonly flights: Flight[] = [];
  private readonly bursts: Spark[] = [];
  private readonly expectedCash = new Map<CashPointId, number>();
  private readonly lastDepositLanding = new Map<CashPointId, number>();
  private lastSale = -Infinity;
  private lastReward = -Infinity;
  private hadCash = false;
  private hadSparks = false;

  constructor(parent: Object3D) {
    this.cash = new CashModels(parent, 'cash-in-flight', MAX_FLIGHTS, true);
    this.sparks.name = 'reward-sparks';
    this.sparks.count = 0;
    this.sparks.visible = false;
    this.sparks.frustumCulled = false;
    parent.add(this.sparks);
  }

  fly(amount: number, from: Vector3, time: number, lowPower: boolean): boolean {
    const count = Math.min(
      this.room(lowPower ? 4 : MAX_FLIGHTS),
      lowPower ? 2 : amount >= 1000 ? 4 : 3,
    );
    if (count <= 0) return false;
    this.flights.push({ from, tier: moneyTier(amount), started: time, count });
    return true;
  }

  deposit(
    sale: NonNullable<GameEvent['sale']>,
    from: Vector3,
    to: Vector3,
    time: number,
    lowPower: boolean,
    reducedMotion: boolean,
  ): void {
    const { cashPoint: id, amount, stackBefore } = sale;
    if (stackBefore < (this.expectedCash.get(id) ?? 0)) this.clearDeposits(id);
    this.expectedCash.set(id, stackBefore + amount);
    // Three checkouts can finish in the same frame. Allow two bills each on low power.
    const count = reducedMotion
      ? 0
      : Math.min(this.room(lowPower ? 6 : MAX_FLIGHTS), lowPower ? 2 : 3);
    if (count <= 0) return;
    this.flights.push({
      from,
      tier: moneyTier(amount),
      started: time,
      count,
      deposit: { id, to, amount, landed: 0 },
    });
  }

  clearDeposits(id?: CashPointId): void {
    for (let index = this.flights.length - 1; index >= 0; index--) {
      const deposit = this.flights[index].deposit;
      if (deposit && (!id || id === deposit.id)) this.flights.splice(index, 1);
    }
    if (id) {
      this.expectedCash.delete(id);
      this.lastDepositLanding.delete(id);
    } else {
      this.expectedCash.clear();
      this.lastDepositLanding.clear();
    }
  }

  pile(id: CashPointId, amount: number, time: number): { amount: number; lift: number } {
    let pending = 0;
    for (const { count, deposit } of this.flights) {
      if (deposit?.id !== id) continue;
      // Split safe integer revenue without multiplying the whole amount by the bill count.
      pending +=
        deposit.amount -
        Math.floor(deposit.amount / count) * deposit.landed -
        Math.min(deposit.amount % count, deposit.landed);
    }
    const age = (time - (this.lastDepositLanding.get(id) ?? -Infinity)) / DEPOSIT_BOUNCE_MS;
    return {
      amount: Math.max(0, amount - pending),
      lift: age >= 0 && age < 1 ? Math.sin(age * Math.PI) * (1 - age) * 0.14 : 0,
    };
  }

  private room(limit: number): number {
    return (
      limit -
      this.flights.reduce((sum, flight) => sum + flight.count - (flight.deposit?.landed ?? 0), 0)
    );
  }

  celebrate(
    type: 'checkout' | 'upgrade' | 'money',
    origin: Vector3,
    time: number,
    lowPower: boolean,
  ): void {
    const last = type === 'checkout' ? this.lastSale : this.lastReward;
    if (time - last < 130) return;
    if (type === 'checkout') this.lastSale = time;
    else this.lastReward = time;
    const room = (lowPower ? 5 : MAX_SPARKS) - this.bursts.length;
    const count = Math.min(room, lowPower ? 3 : type === 'upgrade' ? 6 : 4);
    const color = type === 'upgrade' ? 0xffc86a : type === 'checkout' ? 0xabe17a : 0xffda80;
    for (let index = 0; index < count; index++) {
      const bearing = time * 0.008 + index * 2.4;
      this.bursts.push({ origin, started: time, bearing, color });
    }
  }

  update(time: number, target: Vector3, stacks: GameState['cashStacks']): void {
    for (const [id, previous] of this.expectedCash) {
      // The accountant, thief and collector can all remove cash before a flight lands.
      if (stacks[id].amount < previous) this.clearDeposits(id);
      else this.expectedCash.set(id, stacks[id].amount);
    }
    this.updateCash(time, target);
    let count = 0;
    for (let index = this.bursts.length - 1; index >= 0; index--) {
      const spark = this.bursts[index];
      const age = Math.max(0, (time - spark.started) / 390);
      if (age >= 1) {
        this.bursts.splice(index, 1);
        continue;
      }
      const spread = 0.55 * (1 - (1 - age) ** 2);
      const size = 0.068 * (1 - age);
      this.matrix
        .makeScale(size, size, size)
        .setPosition(
          spark.origin.x + Math.cos(spark.bearing) * spread,
          spark.origin.y + 0.46 * Math.sin(age * Math.PI * 0.8),
          spark.origin.z + Math.sin(spark.bearing) * spread,
        );
      this.sparks.setMatrixAt(count, this.matrix);
      this.sparks.setColorAt(count++, this.color.setHex(spark.color));
    }
    if (count || this.hadSparks) {
      this.sparks.count = count;
      this.sparks.visible = count > 0;
      this.sparks.instanceMatrix.needsUpdate = true;
      if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true;
    }
    this.hadSparks = count > 0;
  }

  private updateCash(time: number, target: Vector3): void {
    let count = 0;
    for (let index = this.flights.length - 1; index >= 0; index--) {
      const flight = this.flights[index];
      const age = time - flight.started;
      const deposit = flight.deposit;
      const destination = deposit?.to ?? target;
      for (let bill = deposit?.landed ?? 0; bill < flight.count; bill++) {
        const delay = bill * BILL_DELAY_MS;
        if (age < delay) break;
        const duration = deposit ? DEPOSIT_FLIGHT_MS : CASH_FLIGHT_MS - delay;
        const progress = (age - delay) / duration;
        if (progress >= 1) {
          if (deposit) {
            deposit.landed++;
            const landedAt = flight.started + delay + duration;
            this.lastDepositLanding.set(
              deposit.id,
              Math.max(this.lastDepositLanding.get(deposit.id) ?? -Infinity, landedAt),
            );
          }
          continue;
        }
        const ease = progress * progress * (3 - 2 * progress);
        const arc = Math.sin(progress * Math.PI);
        const fan = arc * (bill - (flight.count - 1) / 2) * 0.22;
        const x = flight.from.x + (destination.x - flight.from.x) * ease + fan;
        const y =
          flight.from.y +
          (destination.y - flight.from.y) * ease +
          arc * ((deposit ? 0.38 : 0.63) + bill * 0.08);
        const z = flight.from.z + (destination.z - flight.from.z) * ease - fan * 0.38;
        const scale = (flight.tier.id !== 'base' ? 1.72 : 1.4) * (1 - 0.21 * progress ** 6);
        this.cash.write(count++, flight.tier, x, y, z, scale, bill * 0.29 + progress * 2.2);
      }
      if (deposit ? deposit.landed === flight.count : age >= CASH_FLIGHT_MS) {
        this.flights.splice(index, 1);
        if (!deposit) {
          this.celebrate(
            'money',
            target.clone(),
            flight.started + CASH_FLIGHT_MS,
            flight.count < 3,
          );
        }
      }
    }
    if (count || this.hadCash) this.cash.present(count);
    this.hadCash = count > 0;
  }
}
