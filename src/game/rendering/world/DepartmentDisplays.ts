import { Group, Vector3, type Mesh, type MeshBasicMaterial, type Object3D } from 'three';
import {
  departmentCondition,
  departmentCopy,
  type DepartmentLocale,
  type DepartmentView,
} from '../../ui/DepartmentPresentation';
import { createCharacter, createProduce, type CharacterModel } from '../Models';
import { block, label, material, PALETTE as C, ring, type WorldLabel } from './WorldKit';

const STOCK_MODELS = 6;
const SELLER_MODELS = 3;
const STAGE_COLORS = [0x328768, 0x275f82, 0x815eab] as const;
type Point = DepartmentView['position'];
type Locate = (point: Point, height?: number) => Vector3;

interface DisplayOptions {
  lowPower: boolean;
  reducedMotion: boolean;
}

interface Stand {
  root: Group;
  service: Group;
  trim: Mesh;
  extension: Group;
  stock: Group[];
  staff: CharacterModel[];
  heading: WorldLabel;
  queue: WorldLabel;
  prompt: WorldLabel;
  serviceRing: Mesh;
  stage: number;
  developedAt: number;
}

export class DepartmentDisplays {
  private stand?: Stand;
  private readonly copy;

  constructor(
    private readonly parent: Object3D,
    private readonly locate: Locate,
    locale: DepartmentLocale = 'en',
  ) {
    this.copy = departmentCopy[locale];
  }

  update(views: readonly DepartmentView[], time: number, options: DisplayOptions): void {
    const view = views.find(({ id }) => id === 'tomato');
    if (!view) {
      if (this.stand) this.stand.root.visible = this.stand.service.visible = false;
      return;
    }
    const stand = (this.stand ??= this.create(view.developmentStage));
    stand.root.visible = true;
    stand.root.position.copy(this.locate(view.position));
    stand.service.position.copy(this.locate(view.servicePosition));

    if (stand.stage !== view.developmentStage) {
      if (view.developmentStage > stand.stage) stand.developedAt = time;
      stand.stage = view.developmentStage;
    }
    const stage = Math.min(STAGE_COLORS.length - 1, Math.max(0, view.developmentStage - 1));
    stand.trim.material = material(STAGE_COLORS[stage]);
    stand.extension.visible = stage > 0;
    const age = (time - stand.developedAt) / 320;
    stand.trim.scale.y =
      !options.reducedMotion && age < 1 ? 0.12 + Math.sin(age * Math.PI) * 0.035 : 0.12;

    const stockLimit = options.lowPower ? 3 : STOCK_MODELS;
    const shown = Math.min(
      stockLimit,
      Math.ceil((view.stock / Math.max(1, view.stockCapacity)) * stockLimit),
    );
    stand.stock.forEach((product, index) => {
      product.visible = index < shown;
    });

    const sellers = Math.min(view.staffCount, options.lowPower ? 2 : SELLER_MODELS);
    for (let index = stand.staff.length; index < sellers; index++) {
      const seller = createCharacter('cashier', 0x428e76);
      seller.group.name = 'department-seller';
      seller.setFacing(0, 1);
      stand.root.add(seller.group);
      stand.staff.push(seller);
    }
    stand.staff.forEach((seller, index) => {
      seller.group.visible = index < sellers;
      if (!seller.group.visible) return;
      seller.group.position.set((index - (sellers - 1) / 2) * 0.47, 0, -0.65);
      seller.animate(options.reducedMotion ? 0 : time + index * 190, false);
    });

    const condition = departmentCondition(view);
    stand.queue.object.visible = view.waitingCustomers > 0 || view.activeServices > 0;
    stand.heading.object.visible = !stand.queue.object.visible || condition === 'restock';
    if (stand.queue.object.visible) {
      const queue = [
        view.waitingCustomers ? this.copy.waiting(view.waitingCustomers) : '',
        view.activeServices ? this.copy.serving(view.activeServices) : '',
      ]
        .filter(Boolean)
        .join(' · ');
      stand.queue.setText(queue, '#ffffff', view.stock === 0 ? '#923c26' : '#27614c');
    }
    stand.service.visible = condition === 'serve' || condition === 'help';
    stand.prompt.object.visible = condition !== 'ready';
    if (stand.service.visible) stand.prompt.setText(this.copy[condition]);
    if (condition === 'restock') stand.heading.setText(this.copy.restock, '#fffdf5', '#923c26');
    else stand.heading.setText(this.copy.title);
    const pulse =
      view.activeServices && !options.lowPower && !options.reducedMotion
        ? 0.12 * Math.sin(time / 155)
        : 0;
    (stand.serviceRing.material as MeshBasicMaterial).opacity = 0.8 + pulse;
  }

  dispose(): void {
    const stand = this.stand;
    if (!stand) return;
    stand.root.removeFromParent();
    stand.service.removeFromParent();
    for (const { object } of [stand.heading, stand.queue, stand.prompt]) {
      const surface = object.material as MeshBasicMaterial;
      surface.map?.dispose();
      surface.dispose();
    }
    stand.serviceRing.geometry.dispose();
    (stand.serviceRing.material as MeshBasicMaterial).dispose();
    this.stand = undefined;
  }

  private create(stage: number): Stand {
    const root = new Group();
    const service = new Group();
    root.name = 'department:tomato';
    service.name = 'department:tomato:service';
    this.parent.add(root, service);
    block(root, 0, 0.24, 0, 1.45, 0.48, 0.72, C.wood);
    block(root, 0, 0.5, 0, 1.55, 0.1, 0.77, C.cream);
    const trim = block(root, 0, 0.37, 0.36, 1.46, 0.12, 0.055, STAGE_COLORS[0]);
    const extension = new Group();
    root.add(extension);
    block(extension, -0.61, 0.62, -0.21, 0.19, 0.14, 0.3, C.wood);
    block(extension, 0.61, 0.62, -0.21, 0.19, 0.14, 0.3, C.wood);
    const stock = Array.from({ length: STOCK_MODELS }, (_, index) => {
      const item = createProduce('tomato');
      item.name = 'department-stock-item';
      const column = index % 3;
      item.position.set(
        (column - 1) * 0.28,
        0.62 + Number(index >= 3) * 0.09,
        index < 3 ? 0.15 : -0.14,
      );
      item.scale.setScalar(1.05);
      root.add(item);
      return item;
    });
    const heading = label(root, this.copy.title, 1.45, 0.22, {
      id: 'department:tomato:heading',
      kind: 'object',
      mount: 'billboard',
      background: '#fffaf0',
      foreground: '#234c3b',
    });
    heading.object.position.set(0, 1.09, -0.19);
    const queue = label(root, '', 1.96, 0.21, {
      id: 'department:tomato:queue',
      kind: 'status',
      mount: 'billboard',
    });
    queue.object.position.set(0, 1.49, -0.29);
    const prompt = label(service, '', 1.24, 0.2, {
      id: 'department:tomato:prompt',
      kind: 'action',
      mount: 'billboard',
      background: '#fff0bd',
      foreground: '#684814',
    });
    prompt.object.position.y = 0.17;
    const serviceRing = ring(service, 0.31, C.gold);
    serviceRing.name = 'department-service-ring';
    return {
      root,
      service,
      trim,
      extension,
      stock,
      staff: [],
      heading,
      queue,
      prompt,
      serviceRing,
      stage,
      developedAt: -Infinity,
    };
  }
}
