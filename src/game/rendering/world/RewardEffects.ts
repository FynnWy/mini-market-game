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
import { CashModels, cashModelCount } from './CashVisuals';

export const CASH_FLIGHT_MS = 480;
const MAX_FLIGHTS = 8;
const MAX_SPARKS = 12;

interface Flight {
  from: Vector3;
  tier: MoneyTier;
  started: number;
  count: number;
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
    const limit = lowPower ? 4 : MAX_FLIGHTS;
    const used = this.flights.reduce((sum, flight) => sum + flight.count, 0);
    const count = Math.min(limit - used, cashModelCount(amount, lowPower ? 2 : 4, 40));
    if (count <= 0) return false;
    this.flights.push({ from, tier: moneyTier(amount), started: time, count });
    return true;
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

  update(time: number, player: Vector3): void {
    this.updateCash(time, player);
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

  private updateCash(time: number, player: Vector3): void {
    let count = 0;
    for (let index = this.flights.length - 1; index >= 0; index--) {
      const flight = this.flights[index];
      const age = time - flight.started;
      if (age >= CASH_FLIGHT_MS) {
        this.flights.splice(index, 1);
        continue;
      }
      for (let bill = 0; bill < flight.count; bill++) {
        const delay = bill * 28;
        const progress = Math.max(0, (age - delay) / (CASH_FLIGHT_MS - delay));
        const ease = progress * progress * (3 - 2 * progress);
        const fan = Math.sin(progress * Math.PI) * (bill - (flight.count - 1) / 2) * 0.16;
        const x = flight.from.x + (player.x - flight.from.x) * ease + fan;
        const y =
          flight.from.y +
          (player.y + 0.43 - flight.from.y) * ease +
          Math.sin(progress * Math.PI) * (0.52 + bill * 0.08);
        const z = flight.from.z + (player.z - flight.from.z) * ease - fan * 0.35;
        const scale = (flight.tier.id !== 'base' ? 1.18 : 1.08) * (1 - 0.48 * progress ** 3);
        this.cash.write(count++, flight.tier, x, y, z, scale, bill * 0.29 + progress * 2.2);
      }
    }
    if (count || this.hadCash) this.cash.present(count);
    this.hadCash = count > 0;
  }
}
