import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, Object3D, Vector3 } from 'three';
import { formatMoney } from '../../../data/currency';
import type { CashPointId, GameEvent, ProductId } from '../../../types';
import { addMarketProp } from '../../MarketArt';
import { createProduce } from '../../Models';
import { CashPile, CHECKOUT_TRAY_HEIGHT } from '../CashVisuals';
import { departmentArtMaterial, departmentSellerGeometry } from '../DepartmentStandArt';
import { ap4CheckoutCounter } from '../Ap4MarketArt';
import { RewardEffects } from '../RewardEffects';
import { block, label, material, PALETTE as C, ring } from '../WorldKit';
import {
  type CheckoutItemCue,
  type CheckoutView,
  type LaneId,
  type LaneOffer,
  type LaneView,
  type VisualOptions,
  worldPosition,
} from './Presentation';

const laneColors = [0x318e73, 0x507fa3, 0xb2824a, 0x876b9e];
const quietMark = material(0xdcdccb);
const queueMarks = [0x9ecbb9, 0x92b9d0, 0xd5b47f, 0xbea6c8].map(material);
const scanOn = material(0xa2e87a);
const scanOff = material(0x456257);
const HANDOFF_MS = 370;

export const laneScanning = ({ servingCustomerId, staffed, playerServing, progress }: LaneView) =>
  servingCustomerId !== null && (staffed || playerServing) && progress > 0;

export function activateLaneOffer(offer: LaneOffer | null, purchase: (lane: LaneId) => void): void {
  if (offer?.available) purchase(offer.lane);
}

class LaneDisplay {
  readonly root = new Group();
  readonly handoff = new Group();
  private readonly cashier: Mesh;
  private readonly progress: Mesh;
  private readonly scanner: Mesh;
  private readonly queue: InstancedMesh;
  private appearance?: string;
  private queueCount = -1;
  private readonly ink = new Color();
  private readonly assistLight: Mesh;
  private readonly assistSpot: Mesh;
  private readonly items = new Map<ProductId, Group>();
  private cue?: CheckoutItemCue;

  constructor(
    parent: Object3D,
    lane: LaneView,
    private readonly ap4: boolean,
    private readonly layout9: boolean,
  ) {
    this.root.name = `ap3c-checkout:${lane.id}`;
    const counter = new Group();
    counter.position.copy(worldPosition(lane.counter));
    this.root.add(counter, this.handoff);
    const color = laneColors[lane.id - 1];
    if (ap4) counter.add(ap4CheckoutCounter(color));
    else if (!addMarketProp(counter, 'till')) {
      block(counter, 0, 0.33, 0, 0.68, 0.64, 0.81, color);
      block(counter, 0, 0.68, 0, 0.74, 0.09, 0.91, C.cream);
      block(counter, 0.17, 0.77, -0.22, 0.19, 0.19, 0.24, 0x314b50);
    }
    // A small number and a color stripe connect a counter to its queue marks.
    if (!layout9) block(counter, 0, 0.32, 0.426, 0.57, 0.15, 0.045, color, false);
    const number = label(counter, String(lane.id), 0.27, 0.19, {
      id: `ap3c-till-${lane.id}`,
      kind: 'object',
      mount: 'billboard',
      background: '#255142',
      foreground: '#fff9e6',
    });
    number.object.position.set(0, 1.07, 0.09);
    this.scanner = block(
      counter,
      -0.21,
      0.824,
      this.layout9 ? 0.22 : 0.08,
      0.16,
      0.015,
      0.22,
      0x456257,
      false,
    );
    this.progress = block(
      counter,
      0,
      0.79,
      this.layout9 ? 0.424 : 0.455,
      0.52,
      0.038,
      0.025,
      color,
      false,
    );
    this.assistLight = block(counter, 0.3, 0.79, 0.33, 0.052, 0.057, 0.052, color, false);

    this.cashier = new Mesh(departmentSellerGeometry('dairy', false), departmentArtMaterial);
    this.cashier.name = `cashier:${lane.id}`;
    this.root.add(this.cashier);
    this.cashier.position.copy(worldPosition(lane.cashier));
    this.cashier.rotation.y = Math.atan2(lane.pay.x - lane.cashier.x, lane.pay.y - lane.cashier.y);
    this.cashier.scale.set(0.94, 1.04, 0.92);
    this.assistSpot = ring(this.root, 0.3, C.gold, 0.036);
    this.assistSpot.position.copy(worldPosition(lane.cashier, 0.057));
    this.assistSpot.name = `register-assist:${lane.id}`;

    // One subdued batch per lane; the existing shopper models show actual occupancy.
    const marks = [lane.pay, ...lane.next];
    this.queue = new InstancedMesh(
      new BoxGeometry(0.25, 0.017, 0.075),
      material(0xffffff),
      layout9 && lane.id === 1 ? 50 : marks.length,
    );
    this.queue.name = `checkout-line:${lane.id}`;
    this.placeMarks(lane);
    this.root.add(this.queue);
    parent.add(this.root);
  }

  private placeMarks(lane: LaneView): void {
    this.queueCount = this.queue.count = lane.next.length + 1;
    const matrix = new Matrix4();
    for (const [index, point] of [lane.pay, ...lane.next].entries())
      this.queue.setMatrixAt(
        index,
        matrix.setPosition(worldPosition(point, this.layout9 ? 0.067 : 0.03)),
      );
    this.queue.instanceMatrix.needsUpdate = true;
    this.queue.boundingSphere = null;
  }

  update(lane: LaneView, time: number, options: VisualOptions): void {
    if (lane.next.length + 1 !== this.queueCount) {
      this.placeMarks(lane);
      this.appearance = undefined;
    }
    const scanning = laneScanning(lane);
    this.cashier.visible = lane.staffed;
    const geometry = departmentSellerGeometry('dairy', scanning && lane.staffed);
    if (this.cashier.geometry !== geometry) this.cashier.geometry = geometry;
    this.scanner.material = scanning ? scanOn : scanOff;
    this.progress.visible = scanning;
    this.progress.scale.x = 0.52 * Math.min(1, Math.max(0, lane.progress));
    this.assistLight.visible = lane.playerServing;
    this.assistSpot.visible = !lane.staffed || (lane.playerServing && lane.waiting > 0);
    const paying = lane.servingCustomerId !== null;
    const appearance = `${paying}:${lane.queued > 0}`;
    if (appearance !== this.appearance) {
      this.appearance = appearance;
      const color = lane.queued > 0 ? queueMarks[lane.id - 1].color : quietMark.color;
      for (let index = 0; index < this.queue.count; index++)
        this.queue.setColorAt(index, this.ink.copy(index === 0 && paying ? scanOn.color : color));
      this.queue.instanceColor!.needsUpdate = true;
    }
    this.handoff.visible = false;
    const cue = this.cue;
    if (!cue) return;
    if (options.reducedMotion || lane.servingCustomerId !== cue.customerId) {
      this.cue = undefined;
      return;
    }
    const progress = (time - cue.startedAt) / HANDOFF_MS;
    if (progress >= 1) this.cue = undefined;
    if (progress < 0 || progress >= 1 || !scanning) return;
    const scanner = worldPosition(
      { x: lane.counter.x - 21, y: lane.counter.y + (this.layout9 ? 22 : 8) },
      0.86,
    );
    const shopper = worldPosition(lane.pay, 0.43);
    if (this.ap4 && progress < 0.55) {
      this.handoff.position.copy(scanner);
      this.handoff.position.x += 0.21 * (1 - progress / 0.55);
      this.handoff.position.z -= 0.44 * (1 - progress / 0.55);
    } else {
      const step = this.ap4 ? (progress - 0.55) / 0.45 : progress;
      this.handoff.position.copy(scanner).lerp(shopper, step);
      this.handoff.position.y += (options.lowPower ? 0.09 : 0.23) * Math.sin(step * Math.PI);
    }
    this.handoff.rotation.y = options.lowPower ? 0 : progress * 0.65;
    this.handoff.visible = true;
  }

  scan(cue: CheckoutItemCue): void {
    for (const model of this.items.values()) model.visible = false;
    let item = this.items.get(cue.product);
    if (!item) {
      item = createProduce(cue.product);
      item.scale.setScalar(1.05);
      this.handoff.add(item);
      this.items.set(cue.product, item);
    }
    item.visible = true;
    this.cue = cue;
  }
}

/** Only sold lane views produce counters. Offers and events are forwarded, never booked here. */
export class CheckoutDisplay {
  readonly root = new Group();
  private readonly lanes = new Map<LaneId, LaneDisplay>();
  private readonly points = new Map<CashPointId, { root: Group; pile: CashPile }>();
  private readonly rewards?: RewardEffects;
  private readonly saleOrigin = new Vector3();
  private readonly offerPad = new Group();
  private readonly padFace: Mesh;
  private readonly price;
  private offer: LaneOffer | null = null;
  private lastReducedMotion = false;

  constructor(
    parent: Object3D,
    locale: 'de' | 'en' = 'en',
    fixtureCash = false,
    private readonly ap4 = false,
    private readonly layout9 = false,
  ) {
    this.root.name = 'ap3c-checkouts';
    this.root.add(this.offerPad);
    this.offerPad.name = 'ap3c-checkout-offer';
    block(this.offerPad, 0, 0.04, 0, 0.82, 0.08, 0.62, 0x2d594d);
    this.padFace = block(this.offerPad, 0, 0.08, 0, 0.73, 0.052, 0.53, C.green);
    block(this.offerPad, 0, 0.118, -0.138, 0.19, 0.022, 0.145, C.cream);
    block(this.offerPad, 0.03, 0.153, -0.148, 0.135, 0.074, 0.083, 0x36554f);
    this.price = label(this.offerPad, locale === 'de' ? 'Kasse' : 'Till', 0.62, 0.177, {
      id: 'ap3c-checkout-price',
      kind: 'action',
      mount: 'surface',
    });
    this.price.object.position.set(0, 0.115, 0.102);
    this.price.object.rotation.x = -Math.PI / 2;
    this.offerPad.visible = false;
    if (fixtureCash) this.rewards = new RewardEffects(this.root);
    parent.add(this.root);
  }

  update(
    view: Pick<CheckoutView, 'lanes' | 'offer'> &
      Partial<Pick<CheckoutView, 'cashPoints' | 'cashStacks'>>,
    time: number,
    options: VisualOptions,
  ): void {
    const open = new Set(view.lanes.map(({ id }) => id));
    for (const [id, lane] of this.lanes) {
      if (open.has(id)) continue;
      lane.root.visible = false;
    }
    for (const lane of view.lanes) {
      let display = this.lanes.get(lane.id);
      if (!display) {
        display = new LaneDisplay(this.root, lane, this.ap4, this.layout9);
        this.lanes.set(lane.id, display);
      }
      display.root.visible = true;
      display.update(lane, time, options);
    }
    if (this.rewards && view.cashPoints && view.cashStacks)
      this.updateFixtureCash(
        this.rewards,
        { ...view, cashPoints: view.cashPoints, cashStacks: view.cashStacks },
        time,
        options,
      );
    this.offer = view.offer;
    this.offerPad.visible = !!this.offer;
    if (this.offer) {
      this.offerPad.position.copy(worldPosition(this.offer.position));
      this.padFace.material = material(this.offer.available ? 0x42ae74 : 0x987e5a);
      this.price.setText(formatMoney(this.offer.cost), '#fff9e6', '#244239');
    }
  }

  private updateFixtureCash(
    rewards: RewardEffects,
    view: CheckoutView,
    time: number,
    options: VisualOptions,
  ): void {
    if (options.reducedMotion && !this.lastReducedMotion) rewards.clearDeposits();
    this.lastReducedMotion = options.reducedMotion;
    const activePoints = new Set(view.cashPoints.map(({ id }) => id));
    for (const [id, point] of this.points) {
      if (activePoints.has(id)) continue;
      if (point.root.visible) rewards.clearDeposits(id);
      point.root.visible = false;
    }
    for (const { id, position } of view.cashPoints) {
      let point = this.points.get(id);
      if (!point) {
        const root = new Group();
        root.name = `checkout-cash:${id}`;
        block(root, 0, 0.06, 0, 0.74, 0.11, 0.57, 0x69847a);
        const pile = new CashPile(root, `checkout-cash-stack:${id}`, {
          base: CHECKOUT_TRAY_HEIGHT - 0.015,
          capacity: 18,
          columns: 2,
          rows: 1,
          growthUnit: 8,
          minimumNotes: 3,
          scale: 1.04,
        });
        point = { root, pile };
        this.points.set(id, point);
        this.root.add(root);
      }
      point.root.position.copy(worldPosition(position));
      point.root.visible = true;
    }

    rewards.update(time, this.saleOrigin, view.cashStacks, options.reducedMotion);
    for (const [id, point] of this.points) {
      if (!point.root.visible) continue;
      const { amount, lift } = rewards.pile(id, view.cashStacks[id].amount, time);
      point.pile.update(amount, options.reducedMotion ? 0 : lift, options.lowPower ? 10 : 18);
    }
  }

  buy(purchase: (lane: LaneId) => void): void {
    activateLaneOffer(this.offer, purchase);
  }

  scan(item: CheckoutItemCue): void {
    const lane = this.lanes.get(item.lane);
    if (lane?.root.visible) lane.scan(item);
  }

  sale(event: GameEvent, time: number, options: VisualOptions): void {
    if (event.type !== 'checkout' || !event.sale || event.sale.amount <= 0) return;
    const point = this.points.get(event.sale.cashPoint);
    if (!point?.root.visible) return;
    const from = worldPosition(event, 0.91);
    const to = point.root.position.clone().add(new Vector3(0, CHECKOUT_TRAY_HEIGHT, 0));
    this.rewards?.deposit(event.sale, from, to, time, options.lowPower, options.reducedMotion);
  }
}
