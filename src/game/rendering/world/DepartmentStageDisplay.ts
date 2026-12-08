import {
  BufferGeometry,
  Group,
  InstancedMesh,
  Mesh,
  type MeshBasicMaterial,
  Object3D,
} from 'three';
import type { DepartmentId } from '../../data/departments';
import type { ProductId } from '../../types';
import { referenceFurniture, referenceStand } from './DepartmentReferenceArt';
import {
  compactCounterDepth,
  compactCounterX,
  createDepartmentFurniture,
  departmentArtMaterial,
  departmentSellerGeometry,
} from './DepartmentStandArt';
import { PALETTE as C, ring } from './WorldKit';

const SELLER_LIMIT = 6;
const EFFECT_MS = 560;

interface StaffDisplay {
  sellers: number;
  activeServices: number;
}

interface DisplayOptions {
  lowPower: boolean;
  reducedMotion: boolean;
}

/** Batched furniture and paid staff, driven entirely by the existing AP2 views. */
export class DepartmentStageDisplay {
  readonly root = new Group();
  readonly furniture = new Mesh(new BufferGeometry(), departmentArtMaterial);
  private readonly idle: InstancedMesh;
  private readonly serving: InstancedMesh;
  private readonly stamp = new Object3D();
  private readonly wave = ring(this.root, 0.96, C.gold, 0.095);
  private readonly wavePaint = this.wave.material as MeshBasicMaterial;
  private started = -Infinity;
  private stage = 0;
  private lowPower?: boolean;
  private sellers = -1;
  private active = -1;
  private readonly reference;

  constructor(
    parent: Object3D,
    private readonly family: DepartmentId,
    product: ProductId,
  ) {
    this.reference = referenceStand(product);
    this.root.name = 'department-stage-modules';
    this.furniture.name = 'department-furniture';
    this.idle = this.createSellers(false);
    this.serving = this.createSellers(true);
    this.wave.name = 'department-build-wave';
    this.wave.visible = false;
    this.root.add(this.furniture, this.idle, this.serving);
    parent.add(this.root);
  }

  develop(oldStage: number, newStage: number, time: number, options: DisplayOptions): void {
    if (newStage > oldStage && !options.reducedMotion && !options.lowPower) this.started = time;
  }

  update(stage: number, staff: StaffDisplay, time: number, options: DisplayOptions): void {
    if (this.stage !== stage || this.lowPower !== options.lowPower) {
      this.furniture.geometry.dispose();
      this.furniture.geometry = this.reference
        ? referenceFurniture(this.reference, stage, options.lowPower)
        : createDepartmentFurniture(this.family, stage, options.lowPower);
      this.stage = stage;
      this.lowPower = options.lowPower;
    }
    if (options.reducedMotion || options.lowPower) this.started = -Infinity;
    const age = Math.max(0, (time - this.started) / EFFECT_MS);
    this.wave.visible = age < 1;
    this.wave.scale.setScalar(0.93 + 0.5 * Math.min(age, 1));
    this.wavePaint.opacity = age < 1 ? 0.65 * (1 - age) : 0;
    this.furniture.scale.y =
      age < 1 ? 1 - 0.17 * (1 - age) ** 2 + 0.08 * Math.sin(age * Math.PI) : 1;
    this.updateSellers(staff);
  }

  private createSellers(serving: boolean): InstancedMesh {
    const group = new InstancedMesh(
      departmentSellerGeometry(this.family, serving, Boolean(this.reference)),
      departmentArtMaterial,
      SELLER_LIMIT,
    );
    group.name = 'department-seller';
    group.userData.serving = serving;
    group.count = 0;
    group.visible = false;
    return group;
  }

  private updateSellers(staff: StaffDisplay): void {
    const sellers = Math.min(SELLER_LIMIT, staff.sellers);
    // The first service uses the player when alone, or the first seller when accompanied.
    const active = Math.min(sellers, staff.activeServices);
    if (this.sellers === sellers && this.active === active) return;
    this.sellers = sellers;
    this.active = active;
    this.serving.count = active;
    this.idle.count = sellers - active;
    const stamp = this.stamp;
    const gap = Math.min(0.38, 1.49 / Math.max(1, sellers - 1));
    const front = Math.min(4, sellers);
    for (let index = 0; index < sellers; index++) {
      if (this.reference) {
        const rear = index >= front;
        const x = rear
          ? (index - front - (sellers - front - 1) / 2) * 0.25
          : (index - (front - 1) / 2) * 0.223;
        stamp.position.set(
          x,
          this.reference === 'bakery' ? 0.153 : 0.142,
          rear ? -0.276 : -0.041 - (index % 2) * 0.035,
        );
        stamp.rotation.y = -x * 0.44;
        stamp.scale.set(0.78, rear ? 1.15 : 1.02, 0.76);
      } else {
        const x = (index - (sellers - 1) / 2) * gap;
        stamp.position.set(compactCounterX(x), 0, compactCounterDepth(-0.43 - (index % 2) * 0.1));
        stamp.rotation.y = -x * 0.11;
        const width = sellers >= 5 ? 0.78 : 0.88;
        stamp.scale.set(width, 1.14, width);
      }
      stamp.updateMatrix();
      if (index < active) this.serving.setMatrixAt(index, stamp.matrix);
      else this.idle.setMatrixAt(index - active, stamp.matrix);
    }
    for (const group of [this.idle, this.serving]) {
      group.visible = group.count > 0;
      group.instanceMatrix.needsUpdate = true;
      group.boundingSphere = null;
    }
  }

  dispose(): void {
    this.furniture.geometry.dispose();
    this.idle.dispose();
    this.serving.dispose();
    this.wave.geometry.dispose();
    this.wavePaint.dispose();
    this.root.removeFromParent();
  }
}
