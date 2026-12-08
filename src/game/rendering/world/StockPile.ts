import { Group, Matrix4, Vector3, InstancedMesh, type Object3D } from 'three';
import type { ProductId } from '../../types';
import { marketInstances } from '../MarketArt';
import { createProduce } from '../Models';
import { compactCounterDepth, compactCounterX, departmentArtMaterial } from './DepartmentStandArt';
import {
  referenceProduceGeometry,
  referenceProduceSpots,
  type ReferenceStand,
} from './DepartmentReferenceArt';

const MAX_MODELS = 8;
const LOW_POWER_MODELS = 5;
const SETTLE_MS = 185;

export function stockPileShape(amount: number, lowPower: boolean) {
  const count = Math.min(lowPower ? LOW_POWER_MODELS : MAX_MODELS, Math.ceil(Math.max(0, amount)));
  // Early items form distinct layers. A larger inventory still gets taller above the model cap.
  const height = amount > 0 ? Math.min(1.52, 0.08 + 0.315 * Math.log2(1 + amount / 2.5)) : 0;
  return { count, height };
}

/** A read-only sample of station stock. Authored produce shares one draw call per pile. */
export class StockPile {
  readonly root = new Group();
  private readonly models?: InstancedMesh;
  private readonly fallback: Group[] = [];
  private readonly matrix = new Matrix4();
  private readonly size = new Vector3();
  private readonly centers: Vector3[] = [];
  private shown = 0;
  private from = 0;
  private to?: number;
  private started = 0;
  private lowPower?: boolean;
  private reducedMotion?: boolean;
  private dirty = true;
  private counterStage = 0;
  private counterCapacity = 0;

  constructor(
    parent: Object3D,
    private readonly product: ProductId,
    name: string,
    x: number,
    y: number,
    z: number,
    private readonly reference?: ReferenceStand,
  ) {
    this.root.name = name;
    this.root.position.set(x, y, z);
    this.root.visible = false;
    parent.add(this.root);
    this.models = reference
      ? new InstancedMesh(referenceProduceGeometry(reference), departmentArtMaterial, MAX_MODELS)
      : marketInstances(product, MAX_MODELS);
    if (this.models) {
      this.models.name = `produce-${product}`;
      this.models.count = 0;
      this.root.add(this.models);
    }
  }

  update(
    amount: number,
    time: number,
    lowPower: boolean,
    reducedMotion: boolean,
    counter?: { stage: number; capacity: number },
  ): void {
    const stage = counter?.stage ?? 0;
    const capacity = counter?.capacity ?? 0;
    if (
      amount !== this.to ||
      lowPower !== this.lowPower ||
      reducedMotion !== this.reducedMotion ||
      stage !== this.counterStage ||
      capacity !== this.counterCapacity
    ) {
      this.counterStage = stage;
      this.counterCapacity = capacity;
      this.from = this.to === undefined || reducedMotion ? amount : this.shown;
      this.to = amount;
      this.started = time;
      this.lowPower = lowPower;
      this.reducedMotion = reducedMotion;
      this.dirty = true;
    }
    const progress = reducedMotion
      ? 1
      : Math.min(1, Math.max(0, (time - this.started) / SETTLE_MS));
    if (!this.dirty && this.shown === amount) return;
    this.dirty = false;
    const ease = 1 - (1 - progress) ** 3;
    this.shown = this.from + (amount - this.from) * ease;
    const { count: pileCount, height } = stockPileShape(this.shown, lowPower);
    const count = stage
      ? Math.ceil(
          Math.min(1, this.shown / Math.max(1, capacity)) *
            (lowPower ? LOW_POWER_MODELS : MAX_MODELS),
        )
      : pileCount;
    this.root.visible = count > 0;
    const span = Math.max(0, height * (lowPower ? 0.83 : 1) - 0.18);
    const bounce = amount > this.from ? Math.sin(progress * Math.PI) * (1 - progress) * 0.13 : 0;
    const spots =
      this.reference && stage ? referenceProduceSpots(this.reference, stage) : undefined;
    for (let index = 0; index < count; index++) {
      const row = index % 2 === 0 ? -1 : 1;
      const y = 0.09 + ((span + bounce) * index) / Math.max(1, count - 1);
      const center = (this.centers[index] ??= new Vector3());
      const rear = stage && index >= (lowPower ? 3 : 4);
      const spot = spots?.[index];
      if (spot) {
        center.set(spot.x, spot.y + bounce * 0.75, spot.z);
      } else if (stage) {
        const column = index % (lowPower ? 3 : 4);
        const x = lowPower ? [0, -0.4, 0.4][column] : [-0.18, 0.18, -0.54, 0.54][column];
        center.set(
          compactCounterX(x),
          (rear && stage >= 2 ? 0.939 : 0.678) + bounce,
          compactCounterDepth(rear ? -0.064 : 0.235),
        );
      } else center.set(row * 0.042, y, row * 0.025);
      const scale = stage ? 1.06 : 1.42 * Math.min(1, 0.18 + this.shown - index);
      const angle = spot?.angle ?? (stage ? row * 0.23 : index * 0.51);
      if (this.models) {
        this.matrix.makeRotationY(angle).scale(this.size.setScalar(scale)).setPosition(center);
        this.models.setMatrixAt(index, this.matrix);
      } else {
        const item = (this.fallback[index] ??= createProduce(this.product));
        if (!item.parent) this.root.add(item);
        item.position.copy(center);
        item.rotation.y = angle;
        item.scale.setScalar(scale);
        item.visible = true;
      }
    }
    if (this.models) {
      this.models.count = count;
      this.models.visible = count > 0;
      this.models.instanceMatrix.needsUpdate = true;
      this.models.boundingSphere = null;
    } else {
      this.fallback.slice(count).forEach((item) => (item.visible = false));
    }
  }

  dispose(): void {
    this.models?.dispose();
  }

  harvest(remaining: number, time: number, budget: number): Vector3[] {
    const { count } = stockPileShape(this.shown, this.lowPower ?? false);
    const origins = this.centers
      .slice(Math.max(0, count - budget), count)
      .map((center) => this.root.localToWorld(center.clone()));
    // A crop can ripen and be picked on the same engine tick, before its first draw.
    if (!origins.length) {
      for (let index = 0; index < budget; index++)
        origins.push(this.root.localToWorld(new Vector3(0, 0.1 + index * 0.13, 0)));
    }
    // The fruit flown from a plot is removed before the next scene frame.
    this.update(remaining, time, this.lowPower ?? false, true);
    return origins;
  }
}
