import { getLanguage } from '../../../i18n';
import { productById } from '../../data/products';
import type { Rect } from '../../data/worldLayout';
import { AP4_SHELF_HALF } from '../../data/ap4Layout';
import type { Layout9View } from '../../data/layout9View';
import type { GameEvent, ItemCounts, ProductId } from '../../types';
import { DepartmentStageDisplay } from './DepartmentStageDisplay';
import { departmentFinishes } from './DepartmentStandArt';
import { referenceStand } from './DepartmentReferenceArt';
import type { DepartmentStandView, DepartmentView } from '../../data/departments';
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

type Counter = Layout9View['counters'][number];
type Section = Counter['sections'][number];

interface DisplayOptions {
  lowPower: boolean;
  reducedMotion: boolean;
  atService?: boolean;
  compact?: boolean;
  tapToUpgrade?: boolean;
  nearUpgrade?: ProductId;
  layout9?: Layout9View;
  carried?: ItemCounts;
}

interface Stand {
  root: Group;
  service: Group;
  legacy?: { trim: Mesh; extensions: Group[] };
  stock: StockPile;
  stockCount: WorldLabel;
  staff: CharacterModel[];
  heading: WorldLabel;
  upgradeMarker?: WorldLabel;
  queue: WorldLabel;
  staffCount: WorldLabel;
  prompt: WorldLabel;
  serviceRing: Mesh;
  stage: number;
  developedAt: number;
  ap2Stage?: DepartmentStageDisplay;
}

export class DepartmentDisplays {
  private readonly stands = new Map<ProductId, Stand>();
  private readonly milestones = new Map<
    DepartmentView['id'],
    {
      event: NonNullable<GameEvent['departmentMilestone']>;
      product?: ProductId;
    }
  >();
  private readonly copy;

  constructor(
    private readonly parent: Object3D,
    private readonly locate: Locate,
    locale: DepartmentLocale = 'en',
  ) {
    this.copy = departmentCopy[locale];
  }

  update(views: readonly DepartmentView[], time: number, options: DisplayOptions): void {
    const active = new Set<ProductId>();
    for (const family of views) {
      for (const stand of family.stands) {
        const counter = options.layout9?.counters.find(
          ({ department }) => department === family.id,
        );
        const section = counter?.sections.find(({ product }) => product === stand.productId);
        if (options.layout9 && !section?.built) continue;
        active.add(stand.productId);
        this.updateStand(family, stand, time, options, section, counter?.oven);
      }
    }
    for (const [product, stand] of this.stands) {
      if (!active.has(product)) stand.root.visible = stand.service.visible = false;
    }
    this.milestones.clear();
  }

  develop(event: NonNullable<GameEvent['departmentMilestone']>, product?: ProductId): void {
    this.milestones.set(event.id, { event, product });
  }

  private updateStand(
    family: DepartmentView,
    counter: DepartmentStandView,
    time: number,
    options: DisplayOptions,
    section?: Section,
    oven?: Counter['oven'],
  ): void {
    const { productId } = counter;
    const ap2 = family.economy === 'ap2';
    let stand = this.stands.get(productId);
    if (!stand) {
      stand = this.create(
        productId,
        family,
        Boolean(options.tapToUpgrade),
        section,
        section?.product === 'bread' && oven?.built ? oven.rect : undefined,
        options.layout9?.figures.staff,
      );
      this.stands.set(productId, stand);
    }
    const view = {
      ...counter,
      staffCount: counter.sellers,
      developmentStage: family.developmentStage,
    };
    stand.root.visible = true;
    stand.root.position.copy(this.locate(section?.at ?? view.position));
    stand.service.position.copy(this.locate(section?.serviceSpot ?? view.servicePosition));

    stand.root.userData.developmentStage = view.developmentStage;
    if (stand.ap2Stage) {
      const milestone = this.milestones.get(family.id);
      if (milestone && productId === (milestone.product ?? family.stands[0]?.productId)) {
        const { oldStage, newStage } = milestone.event;
        stand.ap2Stage.develop(oldStage, newStage, time, options);
      }
      stand.ap2Stage.update(view.developmentStage, counter, time, options);
      const heading = stand.heading.object;
      const half = section?.half ?? AP4_SHELF_HALF;
      if (options.tapToUpgrade) {
        heading.position.set(0, 0.217, (half.y / 100) * (section ? 0.96 : 1) + 0.017);
        heading.scale.set(0.6, 0.094, 1);
      } else this.positionHeading(heading, productId, view.developmentStage);
      if (stand.upgradeMarker) {
        const marker = stand.upgradeMarker.object;
        marker.position.set(half.x / 175, 0.63, half.y / 100 + 0.025);
        marker.visible = options.nearUpgrade === productId;
      }
    } else if (stand.legacy) {
      if (stand.stage !== view.developmentStage) {
        if (view.developmentStage > stand.stage) stand.developedAt = time;
        stand.stage = view.developmentStage;
      }
      const stage = Math.min(STAGE_COLORS.length - 1, Math.max(0, view.developmentStage - 1));
      stand.legacy.trim.material = material(STAGE_COLORS[stage]);
      stand.legacy.extensions.forEach((group, index) => {
        group.visible = stage > index;
      });
      const age = (time - stand.developedAt) / 320;
      stand.legacy.trim.scale.y =
        !options.reducedMotion && age < 1 ? 0.12 + Math.sin(age * Math.PI) * 0.035 : 0.12;
    }

    stand.stock.update(
      view.stock,
      time,
      options.lowPower,
      options.reducedMotion,
      ap2
        ? {
            stage: view.developmentStage,
            capacity: view.stockCapacity,
            spots: stand.ap2Stage?.stockSpots,
          }
        : undefined,
    );
    stand.stockCount.object.visible = options.tapToUpgrade
      ? !view.stock && view.waitingCustomers > 0
      : view.stock > 0 || (ap2 && view.waitingCustomers > 0);
    const full = view.stock >= view.stockCapacity;
    if (stand.stockCount.object.visible)
      stand.stockCount.setText(
        `${view.stock}/${view.stockCapacity}`,
        full ? '#634008' : view.stock ? '#154e37' : '#782f23',
        full ? '#ffda72' : view.stock ? '#fff6db' : '#ffdbc5',
      );

    if (!ap2) this.updateLegacySellers(stand, view.staffCount, time, options);

    const condition = departmentCondition(view);
    stand.queue.object.visible = options.tapToUpgrade
      ? false
      : view.waitingCustomers > 0 || (!ap2 && view.activeServices > 0);
    stand.heading.object.visible =
      ap2 || !stand.queue.object.visible || (!options.compact && condition === 'restock');
    if (stand.queue.object.visible) {
      const copy = options.tapToUpgrade && getLanguage() === 'de' ? departmentCopy.de : this.copy;
      const queue = ap2
        ? copy.waiting(view.waitingCustomers)
        : [
            view.waitingCustomers ? copy.waiting(view.waitingCustomers) : '',
            view.activeServices ? this.copy.serving(view.activeServices) : '',
          ]
            .filter(Boolean)
            .join(' · ');
      stand.queue.setText(queue, '#ffffff', view.stock === 0 ? '#923c26' : '#27614c');
    }
    stand.staffCount.object.visible = view.staffCount > (ap2 ? 4 : 0);
    if (view.staffCount)
      stand.staffCount.setText(ap2 ? `×${view.staffCount}` : this.copy.staff(view.staffCount));

    const restocking = Boolean(options.carried?.[productId] && view.stock < view.stockCapacity);
    stand.service.visible =
      restocking || Boolean(view.stock && (view.waitingCustomers || view.activeServices));
    stand.prompt.object.visible = !options.compact && !restocking;
    if (stand.prompt.object.visible && stand.service.visible) {
      const assisting = (ap2 ? view.playerServing : options.atService) && view.activeServices > 0;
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
    const title = ap2 ? productById(productId)!.name : this.copy.title;
    if (!ap2 && condition === 'restock')
      stand.heading.setText(this.copy.restock, '#fffdf5', '#923c26');
    else stand.heading.setText(title);
    const pulse =
      view.activeServices && !options.lowPower && !options.reducedMotion
        ? 0.12 * Math.sin(time / 155)
        : 0;
    (stand.serviceRing.material as MeshBasicMaterial).opacity = 0.8 + pulse;
  }

  private positionHeading(heading: Object3D, product: ProductId, stage: number) {
    const reference = referenceStand(product);
    if (reference) {
      if (reference === 'bakery' && stage >= 10) {
        heading.position.set(0, 1.499, -0.167);
        heading.scale.set(0.43, 0.068, 1);
      } else if (reference === 'tomato' && stage >= 4) {
        heading.position.set(0, stage >= 10 ? 1.486 : 1.202, stage >= 10 ? -0.071 : -0.134);
        heading.scale.set(0.62, 0.092, 1);
      } else {
        heading.position.set(0, reference === 'bakery' ? 0.208 : 0.207, 0.429);
        heading.scale.set(0.63, 0.105, 1);
      }
    } else {
      if (stage >= 7) {
        heading.position.set(0, stage >= 10 ? 1.46 : 1.12, stage >= 10 ? -0.121 : -0.141);
        heading.scale.set(0.73, 0.083, 1);
      } else {
        heading.position.set(0.16, 0.2, 0.429);
        heading.scale.set(0.6, 0.1, 1);
      }
    }
  }

  private updateLegacySellers(stand: Stand, count: number, time: number, options: DisplayOptions) {
    const sellers = Math.min(count, options.lowPower ? 2 : SELLER_MODELS);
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
  }

  dispose(): void {
    for (const stand of this.stands.values()) {
      stand.stock.dispose();
      stand.ap2Stage?.dispose();
      stand.root.removeFromParent();
      stand.service.removeFromParent();
      for (const { object } of [
        stand.heading,
        ...(stand.upgradeMarker ? [stand.upgradeMarker] : []),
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
    }
    this.stands.clear();
  }

  private create(
    productId: ProductId,
    family: DepartmentView,
    tapToUpgrade: boolean,
    section?: Section,
    oven?: Rect,
    staff?: Layout9View['figures']['staff'],
  ): Stand {
    const ap2 = family.economy === 'ap2';
    const reference = ap2 ? referenceStand(productId) : undefined;
    const root = new Group();
    const service = new Group();
    root.name = `department:${productId}`;
    root.userData.departmentProduct = productId;
    service.name = `department:${productId}:service`;
    this.parent.add(root, service);
    const legacy = ap2 ? undefined : this.createLegacyCounter(root, productId);
    const stock = new StockPile(
      root,
      productId,
      `stock:department:${productId}`,
      ap2 ? 0 : -0.47,
      ap2 ? 0 : 0.55,
      ap2 ? 0 : 0.11,
      reference,
      tapToUpgrade,
    );
    const stockCount = label(root, '', reference ? 0.3 : 0.41, reference ? 0.111 : 0.155, {
      id: `department:${productId}:stock`,
      kind: 'status',
      mount: ap2 ? 'surface' : 'billboard',
    });
    stockCount.object.position.set(ap2 ? -0.472 : -0.49, ap2 ? 0.235 : 0.45, ap2 ? 0.431 : 0.43);
    const heading = label(root, this.copy.title, ap2 ? 1.05 : 1.45, ap2 ? 0.17 : 0.22, {
      id: `department:${productId}:heading`,
      kind: 'object',
      mount: ap2 ? 'surface' : 'billboard',
      background: ap2
        ? `#${departmentFinishes[family.id].trim.toString(16).padStart(6, '0')}`
        : '#fffaf0',
      foreground: ap2 ? '#fff3d6' : '#234c3b',
    });
    heading.object.position.set(0, ap2 ? 0.28 : 1.09, ap2 ? 0.47 : -0.19);
    const queue = label(
      root,
      '',
      reference ? 0.66 : ap2 ? 0.86 : 1.96,
      reference ? 0.125 : ap2 ? 0.16 : 0.21,
      {
        id: `department:${productId}:queue`,
        kind: 'status',
        mount: 'billboard',
      },
    );
    queue.object.position.set(
      ap2 ? 0.54 : 0,
      reference ? 0.83 : ap2 ? 1.04 : 1.49,
      reference ? 0.42 : ap2 ? 0.62 : -0.29,
    );
    const prompt = label(service, '', 1.24, 0.2, {
      id: `department:${productId}:prompt`,
      kind: 'action',
      mount: 'billboard',
      background: '#fff0bd',
      foreground: '#684814',
    });
    prompt.object.position.set(0.71, 0.25, 0.04);
    const staffCount = label(root, '', ap2 ? 0.36 : 0.91, 0.15, {
      id: `department:${productId}:staff-count`,
      kind: 'status',
      mount: 'billboard',
      background: '#fffaf0',
      foreground: '#234c3b',
    });
    staffCount.object.position.set(ap2 ? -0.54 : 0.66, ap2 ? 1.13 : 1.14, -0.32);
    const upgradeMarker = tapToUpgrade
      ? label(root, '↑', 0.15, 0.15, {
          id: `department:${productId}:upgrade`,
          kind: 'action',
          mount: 'billboard',
          background: '#27614c',
          foreground: '#fffaf0',
          border: false,
        })
      : undefined;
    if (upgradeMarker) upgradeMarker.object.userData.standUpgrade = true;
    const serviceRing = ring(service, 0.31, C.gold);
    serviceRing.name = 'department-service-ring';
    return {
      ap2Stage: ap2
        ? new DepartmentStageDisplay(
            root,
            family.id,
            productId,
            section?.half ?? (tapToUpgrade ? AP4_SHELF_HALF : undefined),
            section && staff
              ? {
                  spots: section.sellerSpots.map((point) => ({
                    x: point.x - section.at.x,
                    y: point.y - section.at.y,
                  })),
                  envelope: staff,
                }
              : undefined,
            section && oven
              ? {
                  left: oven.left - section.at.x,
                  right: oven.right - section.at.x,
                  top: oven.top - section.at.y,
                  bottom: oven.bottom - section.at.y,
                }
              : undefined,
          )
        : undefined,
      root,
      service,
      legacy,
      stock,
      stockCount,
      staff: [],
      heading,
      upgradeMarker,
      queue,
      staffCount,
      prompt,
      serviceRing,
      stage: family.developmentStage,
      developedAt: -Infinity,
    };
  }

  private createLegacyCounter(root: Group, productId: ProductId) {
    block(root, 0, 0.24, 0, 1.45, 0.48, 0.72, C.wood);
    block(root, 0, 0.5, 0, 1.55, 0.1, 0.77, C.cream);
    const trim = block(root, 0, 0.37, 0.36, 1.46, 0.12, 0.055, STAGE_COLORS[0]);
    const extensions = [new Group(), new Group(), new Group()];
    extensions.forEach((group, index) => {
      group.name = `department-${productId}-stage-${index + 2}`;
      root.add(group);
    });
    const [trays, raisedDisplay, counterPanels] = extensions;
    block(trays, -0.61, 0.62, -0.21, 0.19, 0.14, 0.3, C.wood);
    block(trays, 0.61, 0.62, -0.21, 0.19, 0.14, 0.3, C.wood);
    block(raisedDisplay, 0, 0.63, -0.2, 0.84, 0.12, 0.27, C.wood);
    block(raisedDisplay, 0, 0.7, -0.31, 0.84, 0.1, 0.06, STAGE_COLORS[2]);
    for (const x of [-0.48, 0, 0.48])
      block(counterPanels, x, 0.22, 0.363, 0.37, 0.23, 0.04, STAGE_COLORS[3]);
    return { trim, extensions };
  }
}
