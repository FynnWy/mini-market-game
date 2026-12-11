import {
  BufferGeometry,
  Group,
  InstancedMesh,
  Mesh,
  type MeshBasicMaterial,
  Object3D,
} from 'three';
import type { DepartmentId } from '../../data/departments';
import type { Rect } from '../../data/worldLayout';
import type { Layout9View } from '../../data/layout9View';
import type { ProductId, Vec2 } from '../../types';
import { referenceFurniture, referenceStand, type ProduceSpot } from './DepartmentReferenceArt';
import { ap4CounterArt } from './Ap4CounterArt';
import { familyFurniture } from './DepartmentFamilyArt';
import { departmentArtMaterial, departmentSellerGeometry } from './DepartmentStandArt';
import { PALETTE as C, ring } from './WorldKit';

const SELLER_LIMIT = 6;
const EFFECT_MS = 560;

interface StaffDisplay {
  sellers: number;
  activeServices: number;
  activeSellers?: number;
  slots?: readonly { seller: number | null; advancing: boolean }[];
}

interface DisplayOptions {
  lowPower: boolean;
  reducedMotion: boolean;
}

/** Batched furniture and paid staff, driven entirely by the existing AP2 views. */
export class DepartmentStageDisplay {
  readonly root = new Group();
  readonly furniture = new Mesh(new BufferGeometry(), departmentArtMaterial);
  stockSpots?: readonly ProduceSpot[];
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
    private readonly product: ProductId,
    private readonly sectionHalf?: Vec2,
    private readonly layout9?: { spots: Vec2[]; envelope: Layout9View['figures']['staff'] },
    private readonly oven?: Rect,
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
      const product = this.product;
      const design =
        this.sectionHalf &&
        ap4CounterArt(product, this.sectionHalf, stage, options.lowPower, this.oven);
      this.stockSpots = design ? design.spots : undefined;
      this.furniture.geometry = design
        ? design.geometry
        : product === 'bread' || product === 'tomato'
          ? referenceFurniture(product === 'bread' ? 'bakery' : 'tomato', stage, options.lowPower)
          : familyFurniture(product, stage, options.lowPower);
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
      departmentSellerGeometry(this.family, serving),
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
    const sellers = Math.min(this.layout9?.spots.length ?? SELLER_LIMIT, staff.sellers);
    // AP2 revision 1 supplies only a count. AP3C supplies the actual seller for each slot.
    let active = staff.slots === undefined ? (1 << Math.min(sellers, staff.activeServices)) - 1 : 0;
    if (staff.slots && staff.activeSellers !== 0) {
      for (const { seller, advancing } of staff.slots) {
        if (advancing && seller !== null && seller >= 0 && seller < sellers) active |= 1 << seller;
      }
    }
    if (this.sellers === sellers && this.active === active) return;
    this.sellers = sellers;
    this.active = active;
    this.serving.count = this.idle.count = 0;
    const stamp = this.stamp;
    const front = Math.min(4, sellers);
    for (let index = 0; index < sellers; index++) {
      const rear = index >= front;
      const x = rear
        ? (index - front - (sellers - front - 1) / 2) * 0.25
        : (index - (front - 1) / 2) * 0.223;
      const mat = this.reference === 'bakery' ? 0.153 : this.reference === 'tomato' ? 0.142 : 0.146;
      const group = active & (1 << index) ? this.serving : this.idle;
      if (this.layout9) {
        const { spots, envelope } = this.layout9;
        if (!group.geometry.boundingBox) group.geometry.computeBoundingBox();
        const { min, max } = group.geometry.boundingBox!;
        stamp.position.set(spots[index].x / 100, 0.062, spots[index].y / 100);
        stamp.rotation.y = 0;
        stamp.scale.set(
          Math.min(1, envelope.half / (100 * Math.max(-min.x, max.x))),
          1.13,
          Math.min(1, envelope.back / (-100 * min.z), envelope.front / (100 * max.z)),
        );
      } else {
        if (this.sectionHalf) {
          stamp.position.set(
            x * (this.sectionHalf.x / 78),
            0.06,
            -(this.sectionHalf.y / 100) + (rear ? 0.04 : 0.14 + (index % 2) * 0.04),
          );
        } else stamp.position.set(x, mat, rear ? -0.276 : -0.041 - (index % 2) * 0.035);
        stamp.rotation.y = -x * 0.44;
        stamp.scale.set(0.78, this.sectionHalf ? 1.13 : rear ? 1.15 : 1.02, 0.76);
        stamp.updateMatrix();
      }
      group.setMatrixAt(group.count++, stamp.matrix);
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
