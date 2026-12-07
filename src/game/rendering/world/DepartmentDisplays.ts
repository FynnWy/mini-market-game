import type { DepartmentView } from '../../data/departments';
import { Group, Vector3, type Mesh, type MeshBasicMaterial, type Object3D } from 'three';
import {
  departmentCondition,
  departmentCopy,
  type DepartmentLocale,
} from '../../ui/DepartmentPresentation';
import { createCharacter, type CharacterModel } from '../Models';
import { StockPile } from './StockPile';
import { block, label, material, PALETTE as C, ring, type WorldLabel } from './WorldKit';

const SELLER_MODELS = 3;
const STAGE_COLORS = [0x328768, 0x275f82, 0x815eab, 0xb8762f] as const;
type Point = DepartmentView['position'];
type Locate = (point: Point, height?: number) => Vector3;

interface DisplayOptions {
  lowPower: boolean;
  reducedMotion: boolean;
  atService?: boolean;
  compact?: boolean;
}

interface Stand {
  root: Group;
  service: Group;
  trim: Mesh;
  extensions: Group[];
  stock: StockPile;
  stockCount: WorldLabel;
  staff: CharacterModel[];
  heading: WorldLabel;
  queue: WorldLabel;
  staffCount: WorldLabel;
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
    stand.root.userData.developmentStage = view.developmentStage;
    stand.extensions.forEach((group, index) => {
      group.visible = stage > index;
    });
    const age = (time - stand.developedAt) / 320;
    stand.trim.scale.y =
      !options.reducedMotion && age < 1 ? 0.12 + Math.sin(age * Math.PI) * 0.035 : 0.12;

    stand.stock.update(view.stock, time, options.lowPower, options.reducedMotion);
    stand.stockCount.object.visible = view.stock > 0;
    const full = view.stock >= view.stockCapacity;
    if (view.stock)
      stand.stockCount.setText(
        `${view.stock}/${view.stockCapacity}`,
        full ? '#634008' : '#154e37',
        full ? '#ffda72' : '#fff6db',
      );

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
    stand.heading.object.visible =
      !stand.queue.object.visible || (!options.compact && condition === 'restock');
    if (stand.queue.object.visible) {
      const queue = [
        view.waitingCustomers ? this.copy.waiting(view.waitingCustomers) : '',
        view.activeServices ? this.copy.serving(view.activeServices) : '',
      ]
        .filter(Boolean)
        .join(' · ');
      stand.queue.setText(queue, '#ffffff', view.stock === 0 ? '#923c26' : '#27614c');
    }
    stand.staffCount.object.visible = view.staffCount > 0;
    if (view.staffCount) stand.staffCount.setText(this.copy.staff(view.staffCount));

    stand.service.visible = Boolean(view.stock && (view.waitingCustomers || view.activeServices));
    stand.prompt.object.visible = !options.compact;
    if (stand.service.visible && !options.compact) {
      const assisting = options.atService && view.activeServices > 0;
      const prompt = view.staffCount
        ? assisting
          ? this.copy.helpingHere
          : this.copy.help
        : assisting
          ? this.copy.servingHere
          : this.copy.serve;
      stand.prompt.setText(
        prompt,
        assisting ? '#fffdf5' : '#684814',
        assisting ? '#27614c' : '#fff0bd',
      );
    }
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
    stand.stock.dispose();
    stand.root.removeFromParent();
    stand.service.removeFromParent();
    for (const { object } of [
      stand.heading,
      stand.queue,
      stand.staffCount,
      stand.stockCount,
      stand.prompt,
    ]) {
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
    const extensions = [new Group(), new Group(), new Group()];
    extensions.forEach((group, index) => {
      group.name = `department-tomato-stage-${index + 2}`;
      root.add(group);
    });
    const [trays, raisedDisplay, counterPanels] = extensions;
    block(trays, -0.61, 0.62, -0.21, 0.19, 0.14, 0.3, C.wood);
    block(trays, 0.61, 0.62, -0.21, 0.19, 0.14, 0.3, C.wood);
    block(raisedDisplay, 0, 0.63, -0.2, 0.84, 0.12, 0.27, C.wood);
    block(raisedDisplay, 0, 0.7, -0.31, 0.84, 0.1, 0.06, STAGE_COLORS[2]);
    for (const x of [-0.48, 0, 0.48])
      block(counterPanels, x, 0.22, 0.363, 0.37, 0.23, 0.04, STAGE_COLORS[3]);
    const stock = new StockPile(root, 'tomato', 'stock:department:tomato', -0.47, 0.55, 0.11);
    const stockCount = label(root, '', 0.41, 0.155, {
      id: 'department:tomato:stock',
      kind: 'status',
      mount: 'billboard',
    });
    stockCount.object.position.set(-0.49, 0.45, 0.43);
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
    prompt.object.position.set(0.71, 0.25, 0.04);
    const staffCount = label(root, '', 0.91, 0.15, {
      id: 'department:tomato:staff-count',
      kind: 'status',
      mount: 'billboard',
      background: '#fffaf0',
      foreground: '#234c3b',
    });
    staffCount.object.position.set(0.66, 1.14, -0.32);
    const serviceRing = ring(service, 0.31, C.gold);
    serviceRing.name = 'department-service-ring';
    return {
      root,
      service,
      trim,
      extensions,
      stock,
      stockCount,
      staff: [],
      heading,
      queue,
      staffCount,
      prompt,
      serviceRing,
      stage,
      developedAt: -Infinity,
    };
  }
}
