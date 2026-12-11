import { laneShoppers, orderedQueue } from '../systems/CustomerSystem';
import { OfficeDisplays } from './world/OfficeDisplays';
import { officeAt, officePoint } from '../data/office';
import type { Ap4LayoutView } from '../data/ap4Layout';
import type { Layout9View } from '../data/layout9View';
import type { CashLedgerView } from '../data/cashLedger';
import type { OfficeOfferView } from '../systems/PurchasePadSystem';
import { OfficeAnnexDisplay } from './world/OfficeAnnexDisplay';
import { ShopperBatches } from './world/ShopperBatches';
import { checkoutCartPoses } from './world/CheckoutCartPose';
import type { PatienceView } from '../data/ap4Economy';
import type { DeliveryView, PalletView } from '../systems/SupplySystem';
import { ReceivingDisplays } from './world/ReceivingDisplays';
import { Ap4Parking } from './world/Ap4Parking';
import { ap4Canopy, ap4Material } from './world/Ap4MarketArt';
import { t } from '../../i18n';
import {
  AmbientLight,
  Color,
  ConeGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector3,
  Vector2,
  WebGLRenderer,
} from 'three';
import type { BufferGeometry, Material, Texture } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ap1Enabled,
  DEPARTMENT_SERVICE_RADIUS,
  type DepartmentView,
  type DepartmentStandView,
} from '../data/departments';
import { guidanceTarget } from '../systems/BusinessInsights';
import { DepartmentDisplays } from './world/DepartmentDisplays';
import { CheckoutQueueCue } from './world/CheckoutQueueCue';
import { CheckoutDisplay } from './world/ap3c/CheckoutDisplay';
import { liveParkingLayout, liveParkingView } from './world/ap3c/LiveParking';
import { ParkingDisplay } from './world/ap3c/ParkingDisplay';
import type { LaneOffer, LaneId } from './world/ap3c/Presentation';
import type { CheckoutLaneView } from '../systems/CheckoutSystem';
import type { ParkingView } from '../data/demandEconomy';
import { GAME_CONFIG } from '../data/gameConfig';
import { REGULARS, SHOP_STYLES } from '../data/career';
import { CAMERA_ZOOM, clampCameraZoom } from '../data/cameraConfig';
import { PRODUCTS, emptyItems } from '../data/products';
import { cartCapacity, checkoutDuration } from '../data/upgrades';
import {
  compactLayout,
  plotAt,
  queueSlot,
  standSpot,
  storeWalls,
  trashPosition,
} from '../data/layout';
import { remainingCustomerNeed } from '../systems/CustomerSystem';
import { customerEmoji } from '../systems/CustomerReactions';
import type { GameEvent, GameState, ItemCounts, ProductId, Vec2 } from '../types';
import { driveThroughRemaining } from '../systems/DriveThroughSystem';
import { createCharacter, createProduce, createTree } from './Models';
import { CartWalk, loadCartWalk, PUSH_CART } from './CartWalk';
import { addMarketProp } from './MarketArt';
import { GrowingMarket } from './world/GrowingMarket';
import { StoreDisplays } from './world/StoreDisplays';
import { CashSecurityDisplays } from './world/CashSecurityDisplays';
import { PurchasePadDisplays } from './world/PurchasePadDisplays';
import { purchasePadViews, type PurchasePadView } from '../data/purchasePads';
import { CHECKOUT_TRAY_HEIGHT, VAULT_CASH_STACK } from './world/CashVisuals';
import { RewardEffects } from './world/RewardEffects';
import { PlayerCash } from './world/PlayerCash';
import { CASH_POINTS, cashPosition } from '../data/cashPoints';
import type { CharacterModel } from './Models';
import { block, disc, label, material, PALETTE as C, ring, sphere } from './world/WorldKit';
import type { WorldLabel } from './world/WorldKit';

interface CustomerVisual {
  model: CharacterModel;
  walk: CartWalk;
  cart: ShoppingCartVisual;
  id: number;
  previous: Vec2;
  bubble: Group;
  item?: Group;
  legacyOrderItems?: Map<ProductId, Group>;
  need?: ProductId;
  quantity: WorldLabel;
  mood: WorldLabel;
  introduction?: WorldLabel;
}
interface ShoppingCartVisual {
  group: Group;
  setInventory(items: Partial<ItemCounts>): void;
}
interface Transfer {
  group: Group;
  from: Vector3;
  to: Vector3;
  started: number;
  harvest?: { product: ProductId; amount: number };
  palletPickup?: { product: ProductId; amount: number };
  receivingCustomer?: number;
}
interface DriveVehicleVisual {
  group: Group;
  car: Group;
  bike: Group;
  board: Group;
  status: WorldLabel;
  id: number;
  slots: Array<{ item: Record<ProductId, Group>; quantity: WorldLabel }>;
}
const toWorld = (point: Vec2, elevation = 0, target = new Vector3()): Vector3 =>
  target.set((point.x - 640) / 100, elevation, (point.y - 390) / 100);
const YAW = (20 * Math.PI) / 180;
const DRIVE_ORDER_WIDTH = 1.34;
const PLAYER_RENDER_SCALE = 1.55;
const PLAYER_HAND_HEIGHT = 0.55;
const TRANSFER_MS = 350;
const PALLET_FLIGHT_MS = 420;

const transferDuration = (flight: Transfer) =>
  flight.palletPickup ? PALLET_FLIGHT_MS : TRANSFER_MS;

function createShoppingCart(name: string): ShoppingCartVisual {
  const group = new Group();
  group.name = name;
  group.position.set(0, 0, 0.43);
  if (addMarketProp(group, 'cart')) {
    const grip = new Group();
    grip.name = 'cart-grip';
    grip.position.set(0, PUSH_CART.handleY, PUSH_CART.handleZ);
    group.add(grip);
  } else {
    const basket = new Group();
    group.add(basket);
    block(basket, 0, 0.25, 0.03, 0.4, 0.055, 0.5, C.green);
    [-0.2, 0.2].forEach((x) => block(basket, x, 0.43, 0.03, 0.035, 0.34, 0.5, C.green));
    [-0.21, 0.27].forEach((z) => block(basket, 0, 0.43, z, 0.43, 0.34, 0.035, C.green));
    [-0.16, 0.16].forEach((x) => {
      block(group, x, 0.47, -0.35, 0.035, 0.46, 0.035, C.green);
      sphere(group, x, 0.08, -0.16, 0.055, 0x4b5b54);
      sphere(group, x, 0.08, 0.21, 0.055, 0x4b5b54);
    });
    block(group, 0, PUSH_CART.handleY, PUSH_CART.handleZ, 0.43, 0.045, 0.045, C.wood).name =
      'cart-grip';
  }
  const cargo = new Group();
  cargo.name = `${name}:inventory`;
  cargo.position.set(0, 0.31, 0.02);
  group.add(cargo);
  let first: ProductId | undefined;
  let second: ProductId | undefined;
  const models = [new Map<ProductId, Group>(), new Map<ProductId, Group>()];
  return {
    group,
    setInventory(items) {
      let nextFirst: ProductId | undefined;
      let nextSecond: ProductId | undefined;
      for (const { id } of PRODUCTS) {
        const count = items[id] ?? 0;
        if (!(count >= 1)) continue;
        if (nextFirst) nextSecond = id;
        else {
          nextFirst = id;
          if (count >= 2) nextSecond = id;
        }
        if (nextSecond) break;
      }
      if (first === nextFirst && second === nextSecond) return;
      first = nextFirst;
      second = nextSecond;
      cargo.clear();
      [first, second].forEach((id, index) => {
        if (!id) return;
        let product = models[index].get(id);
        if (!product) {
          product = createProduce(id);
          product.scale.setScalar(0.72);
          product.position.set(index ? 0.11 : -0.11, 0.08, 0);
          product.rotation.y = index * 1.4;
          models[index].set(id, product);
        }
        cargo.add(product);
      });
    },
  };
}

/** Render-only presentation: game rules and existing saves stay in GameEngine. */
export class WorldRenderer {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera();
  private readonly player: CharacterModel;
  private playerCash?: PlayerCash;
  private readonly playerTray: ReturnType<Group['getObjectByName']>;
  private readonly cashier?: CharacterModel;
  private readonly parking?: ParkingDisplay;
  private readonly ap4Parking?: Ap4Parking;
  private readonly receiving?: ReceivingDisplays;
  private ap4View?: {
    layout: Ap4LayoutView | Layout9View;
    office: OfficeOfferView | null;
    ledger: CashLedgerView;
    pallets: readonly PalletView[];
    delivery: DeliveryView;
  };
  private readonly liveCheckouts?: CheckoutDisplay;
  private liveMarket?: {
    parking: ParkingView;
    lanes: readonly CheckoutLaneView[];
    offer: LaneOffer | null;
  };
  private readonly scanCues = new Map<LaneId, string>();
  private readonly customers: CustomerVisual[] = [];
  private readonly shopperBatches?: ShopperBatches;
  private mainQueueMarks?: readonly Vec2[];
  private readonly walkouts = new Set<number>();
  private readonly previousDepartmentStops = new Map<
    number,
    { product: ProductId; count: number }
  >();
  private departmentViews: readonly DepartmentView[] = [];
  private departmentStands = new Map<ProductId, DepartmentStandView>();
  private readonly departmentDisplays = new DepartmentDisplays(this.scene, toWorld);
  private readonly checkoutCue = new CheckoutQueueCue(
    this.scene,
    toWorld(GAME_CONFIG.cashierSpot, 0.23),
  );
  private departmentReducedMotion = false;
  private readonly regularGreetings = new Map<number, number>();
  private readonly displays?: StoreDisplays;
  private readonly cashDisplays: CashSecurityDisplays;
  private secondCheckout?: {
    counter: Group;
    spot: Group;
    ring: Mesh;
    progress: Mesh;
    label: WorldLabel;
    cashier: CharacterModel;
  };
  private readonly workers: { model: CharacterModel; previous: Vec2 }[] = [];
  private readonly officeDisplays?: OfficeDisplays;
  private annex?: OfficeAnnexDisplay;
  private layout9?: Layout9View;
  private checkoutCarts?: ReturnType<typeof checkoutCartPoses>;
  private sections = new Map<ProductId, Layout9View['counters'][number]['sections'][number]>();
  private readonly purchasePads: PurchasePadDisplays;
  private readonly transfers: Transfer[] = [];
  private readonly rewards: RewardEffects;
  private readonly cashTarget = new Vector3();
  private readonly harvestTarget = new Vector3();
  private readonly carriedItems = emptyItems();
  private readonly cameraTarget = new Vector3();
  private readonly standRay = new Raycaster();
  private readonly tapNdc = new Vector2();
  private readonly followTarget = new Vector3();
  private readonly focusPoint = new Vector3();
  private readonly cameraRight = new Vector3(Math.cos(YAW), 0, -Math.sin(YAW));
  private readonly cameraOffset = new Vector3(Math.sin(YAW) * 18, 25.7, Math.cos(YAW) * 18);
  private readonly firstCheckout?: ReturnType<WorldRenderer['drawCheckout']>;
  private readonly trashProgress?: Mesh;
  private readonly storeDoorLeft: Group;
  private readonly storeDoorRight: Group;
  private readonly cartStationLabel: WorldLabel;
  private readonly parkedCarts: Group[];
  private readonly driveArea: Group;
  private readonly driveSpot: Group;
  private readonly driveProgress: Mesh;
  private readonly driveStatus: WorldLabel;
  private readonly driveVehicles: DriveVehicleVisual[] = [];
  private readonly driveRunner: CharacterModel;
  private readonly driveCashier: CharacterModel;
  private readonly objective = new Group();
  private previousPlayer = { ...GAME_CONFIG.playerStart } as Vec2;
  private width = 1;
  private height = 1;
  private initialized = false;
  private lastState: GameState | null = null;
  private storeDoorOpen = 0;
  private readonly entrancePosition: Vec2;
  private readonly ap4Opening?: number;
  private entranceCanopy?: Mesh;
  private lowPower = false;
  private queueSlots?: InstancedMesh;
  private queueAppearance = '';
  private readonly queueColor = new Color();
  private brand?: WorldLabel;
  private growingMarket?: GrowingMarket;

  constructor(
    private readonly host: HTMLElement,
    state: GameState,
    ap4?: Ap4LayoutView | Layout9View,
  ) {
    const compact = compactLayout(state);
    if (ap4 && 'modules' in ap4) {
      this.layout9 = ap4;
      this.shopperBatches = new ShopperBatches(this.scene, this.camera, this.standRay);
    }
    this.renderer = new WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'default',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.setAttribute('aria-label', t('Three dimensional mini market game'));
    this.renderer.domElement.style.display = 'block';
    host.appendChild(this.renderer.domElement);
    this.scene.background = new Color(ap4 ? ap4Material.turf : C.grass);
    this.scene.add(
      new HemisphereLight(ap4 ? 0xfff0d7 : 0xffffff, ap4 ? 0x819f9c : 0x91a377, ap4 ? 1.45 : 1.6),
    );
    this.scene.add(new AmbientLight(0xffffff, 0.18));
    const sun = new DirectionalLight(0xfff6df, 2.3);
    sun.position.set(-6, 14, 7);
    sun.castShadow = false;
    this.scene.add(sun);
    this.drawEnvironment(compact, Boolean(ap4));
    if (!compact) this.drawMarket(state);
    if (!ap4) this.trashProgress = this.drawTrashBin(trashPosition(state));
    this.batchStaticWorld();
    const front = ap4?.doors.find(({ id }) => id === 'entrance');
    this.ap4Opening = front && (front.to - front.from) / 100;
    this.entrancePosition = front
      ? { x: (front.from + front.to) / 2, y: front.line }
      : GAME_CONFIG.entrance;
    if (compact) {
      this.growingMarket = new GrowingMarket(this.scene, toWorld);
      const entrance = this.drawBrand(this.entrancePosition, 1.48);
      entrance.scale.setScalar(0.55);
    }
    this.rewards = new RewardEffects(this.scene, Boolean(this.layout9));
    const storeEntrance = this.drawStoreEntrance();
    this.storeDoorLeft = storeEntrance.left;
    this.storeDoorRight = storeEntrance.right;
    const cartStation = this.drawCartStation(ap4?.lot.corral);
    this.cartStationLabel = cartStation.label;
    this.parkedCarts = cartStation.carts;
    if (!this.layout9) this.displays = new StoreDisplays(this.scene, state);
    if (!this.layout9)
      this.officeDisplays = new OfficeDisplays(
        this.scene,
        ap4 && 'zones' in ap4 ? ap4.office.shift : 0,
        Boolean(ap4),
      );
    this.purchasePads = new PurchasePadDisplays(this.scene, state);
    if (state.ap2) {
      this.liveCheckouts = new CheckoutDisplay(
        this.scene,
        'en',
        false,
        Boolean(ap4),
        Boolean(this.layout9),
      );
      if (ap4) {
        this.ap4Parking = new Ap4Parking(
          this.scene,
          ap4.lot,
          'footprint' in ap4 ? ap4.footprint : ap4.hall,
        );
        this.receiving = new ReceivingDisplays(this.scene, ap4);
      } else {
        this.parking = new ParkingDisplay(this.scene, liveParkingLayout);
        this.drawParkingApproach();
      }
    } else {
      this.firstCheckout = this.drawCheckout(state);
    }
    const driveThrough = this.drawDriveThrough();
    this.driveArea = driveThrough.area;
    this.driveSpot = driveThrough.spot;
    this.driveProgress = driveThrough.progress;
    this.driveStatus = driveThrough.status;
    this.driveRunner = driveThrough.runner;
    this.driveCashier = driveThrough.cashier;
    const arrow = new Mesh(
      new ConeGeometry(0.12, 0.22, 4),
      new MeshBasicMaterial({ color: C.gold }),
    );
    arrow.rotation.z = Math.PI;
    this.objective.add(arrow);
    block(this.objective, 0, 0.16, 0, 0.075, 0.2, 0.075, C.gold);
    this.scene.add(this.objective);
    this.player = createCharacter('player', C.green);
    this.playerTray = this.player.group.getObjectByName('carried-produce');
    this.player.group.scale.setScalar(ap4 ? 1.65 : PLAYER_RENDER_SCALE);
    this.player.group.position.copy(toWorld(GAME_CONFIG.playerStart));
    this.scene.add(this.player.group);
    this.cashDisplays = new CashSecurityDisplays(this.scene, this.player.group);
    const playerMarker = ring(this.scene, 0.28, C.white, 0.03);
    playerMarker.name = 'player-marker';
    if (this.firstCheckout) {
      this.cashier = createCharacter('cashier', C.peach);
      this.cashier.group.position.copy(toWorld(GAME_CONFIG.cashierSpot));
      this.cashier.setFacing(-1, 0);
      this.cashier.group.visible = false;
      this.scene.add(this.cashier.group);
    }
    for (let index = 0; index < GAME_CONFIG.driveThroughMax; index += 1)
      this.driveVehicles.push(this.createDriveVehicle(index));
    this.setZoom(CAMERA_ZOOM.default);
    this.resize();
  }

  // Extra carts must not increase every new player's initial graphics/memory load.
  private ensureCustomerVisuals(count: number): void {
    for (let index = this.customers.length; index < count; index += 1) {
      const model = createCharacter('customer', undefined, true);
      if (this.receiving) model.group.scale.setScalar(1.05);
      loadCartWalk();
      const cart = createShoppingCart(`customer:${index}:cart`);
      cart.group.scale.setScalar(PUSH_CART.scale);
      cart.group.position.z = PUSH_CART.offset;
      model.group.add(cart.group);
      model.group.visible = false;
      this.scene.add(model.group);
      this.shopperBatches?.add(model.group);
      const bubble = new Group();
      bubble.name = `customer:${index}:thought`;
      const background = sphere(bubble, 0, 0, 0, 0.2, C.white);
      background.scale.x *= 1.5;
      background.scale.y *= 1.05;
      background.scale.z *= 0.5;
      const nearThought = sphere(bubble, -0.16, -0.18, 0, 0.055, C.white);
      nearThought.scale.z *= 0.55;
      const farThought = sphere(bubble, -0.22, -0.27, 0, 0.032, C.white);
      farThought.scale.z *= 0.55;
      const legacyOrderItems = this.layout9
        ? undefined
        : new Map(PRODUCTS.map(({ id }) => [id, this.orderBubbleItem(bubble, index, id)]));
      const quantity = label(bubble, '×1', 0.22, 0.18, {
        id: `customer:${index}:need-quantity`,
        kind: 'status',
        mount: 'surface',
        foreground: '#17694b',
        border: false,
      });
      quantity.object.position.set(0.115, 0.055, 0.13);
      bubble.visible = false;
      this.scene.add(bubble);
      const mood = label(this.scene, '', 0.14, 0.14, {
        id: `customer:${index}:patience`,
        kind: 'status',
        mount: 'billboard',
        border: false,
      });
      mood.object.visible = false;
      this.customers.push({
        model,
        walk: new CartWalk(model.group),
        cart,
        id: -1,
        previous: { x: 0, y: 0 },
        bubble,
        legacyOrderItems,
        quantity,
        mood,
      });
    }
  }

  private orderBubbleItem(bubble: Group, index: number, product: ProductId): Group {
    const item = createProduce(product);
    item.name = `customer:${index}:need:${product}`;
    item.scale.setScalar(0.58);
    item.position.set(-0.085, 0.055, 0.12);
    bubble.add(item);
    return item;
  }

  setZoom(value: number): void {
    const zoom = clampCameraZoom(value);
    if (this.camera.zoom === zoom) return;
    this.camera.zoom = zoom;
    this.camera.updateProjectionMatrix();
  }

  resize(): void {
    this.width = Math.max(1, this.host.clientWidth);
    this.height = Math.max(1, this.host.clientHeight);
    const aspect = this.width / this.height;
    // A close following view keeps the miniature world tactile on phone and desktop.
    const span =
      aspect < 0.8
        ? this.layout9
          ? 14.5
          : this.receiving
            ? 9.65
            : 10.8
        : aspect < 1.25
          ? 11
          : this.height < 460
            ? 5
            : 11.8;
    this.camera.left = (-span * aspect) / 2;
    this.camera.right = (span * aspect) / 2;
    this.camera.top = span / 2;
    this.camera.bottom = -span / 2;
    this.camera.near = 0.1;
    this.camera.far = 100;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.displays?.setCompactLabels(this.width < 620 || this.height < 460);
    this.purchasePads.setCompactLabels(this.width < 620 || this.height < 460);
    this.updateCamera(0);
  }

  screenPosition(x: number, y: number, elevation = 0): { x: number; y: number; visible: boolean } {
    const projected = toWorld({ x, y }, elevation).project(this.camera);
    return {
      x: ((projected.x + 1) / 2) * this.width,
      y: ((1 - projected.y) / 2) * this.height,
      visible: Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && Math.abs(projected.z) < 1,
    };
  }

  screenToWorldInput(input: Vec2): Vec2 {
    return {
      x: input.x * Math.cos(YAW) + input.y * Math.sin(YAW),
      y: -input.x * Math.sin(YAW) + input.y * Math.cos(YAW),
    };
  }

  /** Resolve the actual front-most visible mesh. A stand behind a shopper or wall is not tapped. */
  departmentAt(clientX: number, clientY: number): ProductId | undefined {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    this.standRay.setFromCamera(this.tapNdc.set(x * 2 - 1, 1 - y * 2), this.camera);
    for (const { object } of this.standRay.intersectObjects(this.scene.children)) {
      if (object.userData.worldLabel && !object.userData.standUpgrade) continue;
      if (
        object instanceof Mesh &&
        (Array.isArray(object.material)
          ? object.material.every((m) => m.transparent || !m.visible)
          : object.material.transparent || !object.material.visible)
      )
        continue;
      let visible = true;
      let product: ProductId | undefined;
      for (let node: typeof object | null = object; node; node = node.parent) {
        if (!node.visible) {
          visible = false;
          break;
        }
        product ??= node.userData.departmentProduct as ProductId | undefined;
      }
      if (visible) return product;
    }
  }

  setDepartmentViews(views: readonly DepartmentView[], reducedMotion: boolean): void {
    this.departmentViews = views;
    this.departmentStands.clear();
    for (const view of views)
      for (const stand of view.stands) this.departmentStands.set(stand.productId, stand);
    this.departmentReducedMotion = reducedMotion;
  }

  setLiveMarket(
    parking: ParkingView,
    lanes: readonly CheckoutLaneView[],
    offer: LaneOffer | null,
  ): void {
    this.liveMarket = { parking, lanes, offer };
  }

  setAp4Supply(
    layout: Ap4LayoutView | Layout9View,
    pallets: readonly PalletView[],
    delivery: DeliveryView,
    office: OfficeOfferView | null,
    ledger: CashLedgerView,
  ): void {
    if ('modules' in layout && (layout !== this.layout9 || !this.sections.size)) {
      this.layout9 = layout;
      this.checkoutCarts = checkoutCartPoses(layout);
      this.mainQueueMarks = layout.queue.slots.slice(1, layout.queue.open);
      this.sections = new Map(
        layout.counters.flatMap(({ sections }) =>
          sections.map((section) => [section.product, section] as const),
        ),
      );
    }
    this.ap4View = { layout, pallets, delivery, office, ledger };
  }

  private drawParkingApproach(): void {
    const { footpath, access, area } = liveParkingLayout;
    const entrance = GAME_CONFIG.entranceOutside;
    const walk = toWorld({ x: (footpath.x + entrance.x) / 2, y: footpath.y });
    block(
      this.scene,
      walk.x,
      -0.02,
      walk.z,
      (entrance.x - footpath.x) / 100,
      0.06,
      0.54,
      0xe8dfc7,
      false,
    );
    const road = toWorld(access);
    block(
      this.scene,
      road.x,
      -0.032,
      road.z,
      ((area.right - area.left) * 3) / 100,
      0.035,
      0.8,
      0x586e74,
      false,
    );
  }

  private updateLiveMarket(state: GameState, time: number): void {
    const live = this.liveMarket;
    if (!live || !this.liveCheckouts) return;
    const options = { lowPower: state.lowPower, reducedMotion: this.departmentReducedMotion };
    if (this.ap4View && this.ap4Parking)
      this.ap4Parking.update(this.ap4View.layout, live.parking, state.elapsed, options);
    else this.parking?.update(liveParkingView(live.parking, state.elapsed), state.elapsed, options);
    const lanes = live.lanes.map((lane) =>
      lane.id === 1
        ? {
            ...lane,
            next:
              this.mainQueueMarks ??
              Array.from({ length: GAME_CONFIG.customerMax - 1 }, (_, index) =>
                queueSlot(state, index + 1),
              ),
          }
        : lane,
    );
    this.liveCheckouts.update({ lanes, offer: live.offer }, time, options);
    for (const lane of live.lanes) {
      const shopper = lane.servingCustomerId;
      const item = lane.item;
      if (!item || shopper === null) {
        this.scanCues.delete(lane.id);
        continue;
      }
      const key = `${shopper}:${item.index}:${item.startedAt}`;
      if (this.scanCues.get(lane.id) === key) continue;
      this.scanCues.set(lane.id, key);
      if (!options.reducedMotion)
        this.liveCheckouts.scan({
          lane: lane.id,
          customerId: shopper,
          product: item.product,
          startedAt: time - Math.max(0, state.elapsed - item.startedAt),
        });
    }
  }

  update(
    state: GameState,
    timeMs: number,
    deltaMs: number,
    trashProgress = 0,
    pads: readonly PurchasePadView[] = purchasePadViews(state),
    patience: PatienceView | null = null,
  ): void {
    this.lastState = state;
    const prototype = ap1Enabled(state);
    this.growingMarket?.update(state, timeMs, this.departmentReducedMotion, this.ap4View?.layout);
    if (this.ap4View)
      this.receiving?.update(
        this.ap4View.layout,
        this.ap4View.pallets,
        this.ap4View.delivery,
        state,
        trashProgress,
      );
    const tomato = this.departmentStands.get('tomato');
    const atService = Boolean(
      tomato &&
      Math.hypot(
        state.player.x - tomato.servicePosition.x,
        state.player.y - tomato.servicePosition.y,
      ) <= DEPARTMENT_SERVICE_RADIUS,
    );
    const hasDepartments = this.departmentStands.size > 0;
    this.departmentDisplays.update(this.departmentViews, timeMs, {
      lowPower: state.lowPower,
      reducedMotion: this.departmentReducedMotion,
      compact: compactLayout(state),
      tapToUpgrade: Boolean(state.supply),
      nearUpgrade: state.supply ? this.nearestVisibleStand(state.player) : undefined,
      atService,
      layout9: this.layout9,
      carried: this.layout9 ? state.inventory : undefined,
    });
    this.updateLiveMarket(state, timeMs);
    if (this.firstCheckout)
      this.checkoutCue.update(
        state.customers,
        hasDepartments,
        state.cashier &&
          Math.hypot(
            state.player.x - GAME_CONFIG.cashierSpot.x,
            state.player.y - GAME_CONFIG.cashierSpot.y,
          ) <= GAME_CONFIG.interactionRadius,
      );
    if (this.lowPower !== state.lowPower) {
      this.lowPower = state.lowPower;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.lowPower ? 1 : 1.5));
      this.resize();
    }
    const style = SHOP_STYLES.find((s) => s.id === state.career.style)!;
    this.brand?.setText(style.sign, '#ffffff', style.color);
    const dx = state.player.x - this.previousPlayer.x;
    const dy = state.player.y - this.previousPlayer.y;
    const moving = Math.hypot(dx, dy) > 0.03;
    this.player.group.position.copy(toWorld(state.player));
    if (moving) this.player.setFacing(dx, dy);
    if (this.departmentReducedMotion) this.cancelPalletPickups();
    this.player.setInventory(
      this.visibleInventory(state.inventory, timeMs),
      prototype
        ? {
            lowPower: state.lowPower,
            reducedMotion: this.departmentReducedMotion,
            ap4: Boolean(state.supply),
            layout9: Boolean(this.layout9),
          }
        : undefined,
    );
    this.player.animate(timeMs, moving);
    this.previousPlayer = { ...state.player };
    const marker = this.scene.getObjectByName('player-marker')!;
    marker.position.set(this.player.group.position.x, 0.079, this.player.group.position.z);
    if (this.cashier) {
      this.cashier.group.visible = state.cashier;
      this.cashier.animate(timeMs, false);
    }
    const cash = prototype
      ? (this.playerCash ??= new PlayerCash(
          this.player.group,
          this.layout9 ? 0.5 : state.ap2 ? 0.66 : 1,
          Boolean(state.supply),
          this.layout9 ? 0.34 : undefined,
        ))
      : undefined;
    if (cash) cash.target(this.cashTarget);
    else {
      this.cashTarget.copy(this.player.group.position);
      this.cashTarget.y += PLAYER_HAND_HEIGHT;
    }
    this.rewards.update(
      timeMs,
      this.cashTarget,
      state.cashStacks,
      prototype && this.departmentReducedMotion,
    );
    cash?.update(
      Math.max(0, state.money - this.rewards.pendingPickupAmount()),
      timeMs,
      state.lowPower,
      this.departmentReducedMotion,
    );
    this.cashDisplays.update(state, timeMs, this.rewards, this.layout9?.checkout.cash);
    if (this.firstCheckout && state.upgrades.secondCashier && !this.secondCheckout) {
      const checkout = this.drawCheckout(state, true);
      const cashier = createCharacter('cashier', C.peach);
      cashier.group.position.copy(toWorld(GAME_CONFIG.secondCashierSpot));
      cashier.setFacing(-1, 0);
      this.scene.add(cashier.group);
      this.secondCheckout = { ...checkout, cashier };
    }
    if (this.secondCheckout) {
      const checkout = this.secondCheckout;
      checkout.counter.visible = checkout.cashier.group.visible = Boolean(
        state.upgrades.secondCashier,
      );
      checkout.ring.visible = false;
      checkout.progress.visible = state.secondCheckoutProgress > 0;
      checkout.progress.geometry.setDrawRange(
        0,
        Math.floor(Math.min(1, state.secondCheckoutProgress / checkoutDuration(state)) * 64) * 6,
      );
      checkout.label.setText('CHECKOUT 2', '#ffffff', '#168a65');
      checkout.cashier.animate(timeMs, false);
    }
    this.ensureCustomerVisuals(state.customers.length);
    const shopperIds = new Set(state.customers.map(({ id }) => id));
    for (const id of this.regularGreetings.keys())
      if (!shopperIds.has(id)) this.regularGreetings.delete(id);
    for (const id of this.previousDepartmentStops.keys())
      if (!shopperIds.has(id)) this.previousDepartmentStops.delete(id);
    for (const id of this.walkouts) if (!shopperIds.has(id)) this.walkouts.delete(id);
    const warnings = new Set<number>();
    for (const customer of patience?.customers ?? []) {
      if (customer.warning) warnings.add(customer.customerId);
    }
    const queueRanks = new Map<number, number>();
    if (this.layout9) {
      for (const lane of this.layout9.checkout.lanes) {
        if (!lane.open) continue;
        const line = lane.id === 1 ? orderedQueue(state) : laneShoppers(state, lane.id);
        for (const [rank, shopper] of line.entries()) queueRanks.set(shopper.id, rank);
      }
    }
    let nearbyOrder: { visual: CustomerVisual; distance: number } | undefined;
    this.customers.forEach((visual, index) => {
      const customer = state.customers[index];
      visual.model.group.visible = Boolean(customer);
      visual.bubble.visible = false;
      visual.mood.object.visible = false;
      if (visual.introduction) visual.introduction.object.visible = false;
      if (!customer) return;
      const position = this.ap4Parking
        ? this.ap4Parking.customerPose(customer, state.elapsed, !this.departmentReducedMotion)
        : customer;
      if (!position) {
        visual.model.group.visible = false;
        return;
      }
      visual.model.group.name = `shopper:${customer.id}`;
      const regular = customer.regularId
        ? REGULARS.find((r) => r.id === customer.regularId)
        : undefined;
      if (visual.id !== customer.id) {
        visual.id = customer.id;
        visual.walk.reset();
        visual.previous = { x: position.x, y: position.y };
        visual.model.setColor(customer.color);
        visual.model.setRegularApron(regular?.apron ?? null);
      }
      const customerDx = position.x - visual.previous.x;
      const customerDy = position.y - visual.previous.y;
      const customerMoving = Math.hypot(customerDx, customerDy) > 0.01;
      visual.model.group.position.copy(toWorld(position));
      const layout9 = this.layout9;
      const isPaying = customer.state === 'PAYING' || customer.state === 'SECOND_PAYING';
      const waiting = customer.state === 'WAITING_FOR_PRODUCT';
      const queued = customer.state === 'QUEUEING' || customer.state === 'SECOND_QUEUEING';
      const laneId = customer.lane ?? (customer.state.startsWith('SECOND_') ? 2 : 1);
      const entry =
        this.checkoutCarts?.get(laneId)?.[isPaying ? 0 : (queueRanks.get(customer.id) ?? -1)];
      const queueFacing =
        layout9 && queued && entry
          ? { x: Math.sin(entry.heading), y: Math.cos(entry.heading) }
          : undefined;
      const facing = isPaying ? { x: 1, y: 0 } : waiting ? { x: 0, y: -1 } : queueFacing;
      if (layout9 && facing) visual.model.setFacing(facing.x, facing.y);
      else if (customerMoving) visual.model.setFacing(customerDx, customerDy);
      else if (facing) visual.model.setFacing(facing.x, facing.y);
      visual.cart.group.visible = this.ap4Parking?.hasCart(customer) ?? true;
      visual.cart.setInventory(customer.basket);
      if (layout9) {
        const cart = visual.cart.group;
        const pose = isPaying || queued ? entry?.pose : undefined;
        const depth = pose?.depthScale ?? 1;
        const yaw = pose?.yaw ?? 0;
        if ((isPaying || queued) && entry && !pose) cart.visible = false;
        const shopperScale = visual.model.group.scale.z;
        cart.rotation.y = yaw;
        cart.scale.set(PUSH_CART.scale, PUSH_CART.scale, PUSH_CART.scale * depth);
        cart.position.set(
          (pose?.offset.x ?? 0) / (100 * shopperScale) + Math.sin(yaw) * PUSH_CART.offset * depth,
          0,
          (pose?.offset.y ?? 0) / (100 * shopperScale) + Math.cos(yaw) * PUSH_CART.offset * depth,
        );
      }
      const walking = !(layout9 && (this.departmentReducedMotion || facing)) && customerMoving;
      visual.walk.step(walking ? Math.hypot(customerDx, customerDy) / 100 : 0, deltaMs);
      visual.model.animate(
        this.departmentReducedMotion && layout9 ? 0 : timeMs + customer.id * 131,
        walking,
        visual.walk.usingClip && visual.cart.group.visible && !(layout9 && isPaying),
      );
      if (layout9 && facing) visual.model.group.rotation.y = Math.atan2(facing.x, facing.y);
      visual.previous = { x: position.x, y: position.y };
      const department = this.departmentStands.get(customer.targetProduct);
      const atStand = department && customer.state === 'WAITING_FOR_PRODUCT';
      const previous = this.previousDepartmentStops.get(customer.id);
      // A shopper can receive their last item and route to another stand in the same tick.
      if (previous && customer.basket[previous.product] > previous.count) {
        const source = this.departmentStands.get(previous.product);
        if (source) this.showDepartmentHandoff(source, visual, timeMs, state.lowPower);
      }
      if (atStand) {
        const count = customer.basket[customer.targetProduct];
        if (previous?.product !== customer.targetProduct || previous.count !== count)
          this.previousDepartmentStops.set(customer.id, { product: customer.targetProduct, count });
      } else if (previous) this.previousDepartmentStops.delete(customer.id);
      if (regular) {
        if (
          !this.regularGreetings.has(customer.id) &&
          customer.state === 'ENTERING' &&
          Math.hypot(customer.x - this.entrancePosition.x, customer.y - this.entrancePosition.y) <
            65
        )
          this.regularGreetings.set(customer.id, timeMs + 2600);
        if ((this.regularGreetings.get(customer.id) ?? -1) > timeMs) {
          visual.introduction ??= label(visual.model.group, '', 1.6, 0.22, {
            id: `customer:${index}:regular-intro`,
            kind: 'status',
            mount: 'billboard',
            foreground: '#fff9e9',
            background: '#28664f',
          });
          visual.introduction.setText(`${regular.name} · ${regular.badge}`);
          visual.introduction.object.position.set(0, 1.52, 0);
          visual.introduction.object.visible = true;
        }
      }
      const warning = warnings.has(customer.id);
      const leaving = customer.state === 'LEAVING' && this.walkouts.has(customer.id);
      const notice = warning || leaving;
      const emoji = warning
        ? '!'
        : leaving
          ? '↪'
          : !patience || customer.state === 'LEAVING'
            ? customerEmoji(state, customer)
            : '';
      visual.mood.object.visible = Boolean(emoji);
      visual.mood.object.position.copy(toWorld(position, 0.91));
      const badgeSize = notice ? (this.layout9 ? 0.16 : 0.22) : 0.14;
      visual.mood.object.scale.set(badgeSize, badgeSize, 1);
      if (warning) visual.mood.setText(emoji, '#42260d', '#ffd669');
      else if (leaving) visual.mood.setText(emoji, '#ffffff', '#9c3e30');
      else visual.mood.setText(emoji);
      if (notice && visual.introduction) visual.introduction.object.visible = false;
      const distance = this.receiving
        ? Math.hypot(position.x - state.player.x, position.y - state.player.y)
        : 0;
      if (
        !notice &&
        !atStand &&
        distance <= (layout9 ? 96 : 135) &&
        (!layout9 || !state.lowPower) &&
        (!this.ap4Parking || visual.cart.group.visible) &&
        ['ENTERING', 'MOVING_TO_SHELF', 'WAITING_FOR_PRODUCT'].includes(customer.state)
      ) {
        if (layout9) {
          if (nearbyOrder && distance >= nearbyOrder.distance) return;
          if (nearbyOrder) nearbyOrder.visual.bubble.visible = false;
          nearbyOrder = { visual, distance };
        }
        visual.bubble.visible = true;
        visual.bubble.position.copy(
          toWorld(
            position,
            1.18 + (this.departmentReducedMotion ? 0 : Math.sin(timeMs / 500) * 0.025),
          ),
        );
        visual.bubble.quaternion.copy(this.camera.quaternion);
        // Missing-stock reactions fit below the item without adding a second bubble.
        visual.mood.object.scale.set(0.12, 0.12, 1);
        visual.mood.object.position
          .set(0, -0.105, 0.15)
          .applyQuaternion(this.camera.quaternion)
          .add(visual.bubble.position);
        if (visual.need !== customer.targetProduct) {
          visual.need = customer.targetProduct;
          if (visual.legacyOrderItems) {
            for (const [product, item] of visual.legacyOrderItems)
              item.visible = product === visual.need;
          } else {
            visual.item?.removeFromParent();
            visual.item = this.orderBubbleItem(visual.bubble, index, visual.need);
          }
        }
        visual.quantity.setText(`×${Math.max(1, remainingCustomerNeed(customer))}`);
      }
    });
    const totalCarts = cartCapacity(state);
    const availableCarts = Math.max(0, totalCarts - state.customers.length);
    if (this.parkedCarts.length < Math.min(15, totalCarts)) {
      const station = this.scene.getObjectByName('cart-station')!;
      while (this.parkedCarts.length < Math.min(15, totalCarts))
        this.parkedCarts.push(this.createParkedCart(station, this.parkedCarts.length));
    }
    this.cartStationLabel.setText(
      `CARTS ${availableCarts}/${totalCarts}`,
      availableCarts ? '#17694b' : '#ffffff',
      availableCarts ? '#ffffff' : '#cc765e',
    );
    this.parkedCarts.forEach((cart, index) => {
      cart.visible = index < availableCarts;
    });
    const doorNeeded =
      [state.player, ...state.workers, state.security.thief, state.security.police].some(
        (actor) =>
          actor &&
          Math.hypot(actor.x - this.entrancePosition.x, actor.y - this.entrancePosition.y) < 145,
      ) ||
      state.customers.some(
        (customer) =>
          ['ENTERING', 'LEAVING'].includes(customer.state) &&
          Math.min(
            Math.hypot(customer.x - this.entrancePosition.x, customer.y - this.entrancePosition.y),
            Math.hypot(
              customer.x - GAME_CONFIG.entranceOutside.x,
              customer.y - GAME_CONFIG.entranceOutside.y,
            ),
          ) < 145,
      );
    this.storeDoorOpen +=
      (Number(doorNeeded) - this.storeDoorOpen) *
      (1 - Math.exp(-Math.min(100, Math.max(0, deltaMs)) / 120));
    this.storeDoorLeft.position.x = -0.34 - this.storeDoorOpen * 0.62;
    this.storeDoorRight.position.x = 0.34 + this.storeDoorOpen * 0.62;
    if (this.entranceCanopy && this.ap4Opening) {
      // Cut away overhead fabric while the player passes below it or just inside.
      const { x, y } = this.entrancePosition;
      this.entranceCanopy.visible =
        Math.abs(state.player.x - x) > this.ap4Opening * 56 ||
        state.player.y < y - 100 ||
        state.player.y > y + 34;
    }
    this.displays?.update(state, timeMs, this.departmentStands, this.departmentReducedMotion);
    this.purchasePads.update(
      state,
      pads,
      deltaMs,
      this.departmentReducedMotion,
      this.ap4View?.office,
    );
    while (this.workers.length < state.workers.length) {
      const model = createCharacter(
        'cashier',
        [0x659ec0, 0xba85b2, 0xe5a44e][this.workers.length % 3],
      );
      model.group.name = state.supply ? 'ap4-stock-worker' : model.group.name;
      this.scene.add(model.group);
      this.workers.push({ model, previous: { ...state.workers[this.workers.length] } });
    }
    this.workers.forEach((visual, index) => {
      const worker = state.workers[index];
      visual.model.group.visible = Boolean(worker);
      if (!worker) return;
      const dx = worker.x - visual.previous.x;
      const dy = worker.y - visual.previous.y;
      const moving = Math.hypot(dx, dy) > 0.01;
      visual.model.group.position.copy(toWorld(worker));
      const stock = worker.product && this.sections.get(worker.product);
      if (this.layout9 && !moving && worker.task === 'stock' && stock)
        visual.model.setFacing(
          stock.stockFacing === 'west' ? -1 : 0,
          stock.stockFacing === 'west' ? 0 : -1,
        );
      else if (this.layout9 && !moving && worker.task === 'idle') visual.model.setFacing(1, 0);
      else if (moving) visual.model.setFacing(dx, dy);
      visual.model.group.scale.z = this.layout9 && !moving && worker.task === 'idle' ? 0.85 : 1;
      visual.model.setInventory(worker.basket);
      visual.model.animate(timeMs + worker.id * 113, moving);
      visual.previous = { x: worker.x, y: worker.y };
    });
    this.officeDisplays?.update(state, timeMs);
    if (this.layout9 && this.ap4View) {
      const office = this.layout9.office;
      if (office.owned) this.annex ??= new OfficeAnnexDisplay(this.scene, office);
      this.annex?.update(state, office, this.ap4View.ledger, timeMs, this.departmentReducedMotion);
    }
    const driveOpen = state.upgrades.driveThrough > 0;
    this.driveArea.visible = driveOpen;
    this.driveSpot.visible = driveOpen;
    this.driveRunner.group.visible = driveOpen && state.upgrades.driveRunner > 0;
    this.driveCashier.group.visible = driveOpen && state.upgrades.driveCashier > 0;
    this.driveRunner.animate(timeMs, state.driveThroughHandoffProgress > 0);
    this.driveCashier.animate(timeMs, state.driveThroughCheckoutProgress > 0);
    const activeDrive = state.driveThroughOrders.find((order) => order.state !== 'LEAVING');
    this.driveVehicles.forEach((visual, index) => {
      const order = state.driveThroughOrders[index];
      visual.group.visible = driveOpen && Boolean(order);
      visual.board.visible = false;
      if (!order) return;
      visual.group.position.copy(toWorld(order));
      visual.car.visible = order.vehicle === 'car';
      visual.bike.visible = order.vehicle === 'bike';
      if (visual.id !== order.id) {
        visual.id = order.id;
        visual.car.traverse((part) => {
          if (part instanceof Mesh && part.userData.paint) part.material = material(order.color);
        });
      }
      // Only the vehicle at the window needs a detailed order card. Queued
      // vehicles stay visible instead of being buried under overlapping panels.
      if (driveOpen && order === activeDrive && order.state !== 'ARRIVING') {
        visual.board.visible = true;
        visual.board.position.copy(toWorld({ x: order.x + 20, y: order.y + 12 }, 1.32));
        visual.board.quaternion.copy(this.camera.quaternion);
        const products = PRODUCTS.filter(({ id }) => order.requested[id] > 0).slice(0, 3);
        visual.slots.forEach((slot, slotIndex) => {
          const product = products[slotIndex];
          Object.entries(slot.item).forEach(([id, model]) => {
            model.visible = Boolean(product) && id === product.id;
          });
          slot.quantity.object.visible = Boolean(product);
          if (product)
            slot.quantity.setText(
              `${order.delivered[product.id]}/${order.requested[product.id]}`,
              driveThroughRemaining(order, product.id) ? '#17694b' : '#ffffff',
              driveThroughRemaining(order, product.id) ? '#ffffff' : '#168a65',
            );
        });
        visual.status.setText(
          ['READY_TO_PAY', 'PAYING'].includes(order.state) ? 'PAY' : 'ORDER',
          '#ffffff',
          ['READY_TO_PAY', 'PAYING'].includes(order.state) ? '#d58b31' : '#168a65',
        );
      }
    });
    const drivePaying = activeDrive && ['READY_TO_PAY', 'PAYING'].includes(activeDrive.state);
    const driveProgress = drivePaying
      ? state.driveThroughCheckoutProgress / GAME_CONFIG.driveThroughCheckoutTime
      : state.driveThroughHandoffProgress / GAME_CONFIG.driveThroughHandoffTime;
    this.driveProgress.visible = driveOpen && driveProgress > 0;
    this.driveProgress.geometry.setDrawRange(0, Math.floor(Math.min(1, driveProgress) * 64) * 6);
    (this.driveProgress.material as MeshBasicMaterial).color.set(drivePaying ? C.gold : C.green);
    this.driveStatus.setText(
      !activeDrive
        ? 'OPEN'
        : activeDrive.state === 'ARRIVING'
          ? 'ARRIVING'
          : drivePaying
            ? 'PAYMENT'
            : 'LOAD',
      '#ffffff',
      drivePaying ? '#c77e26' : '#168a65',
    );
    if (this.firstCheckout) {
      const queue = state.customers.filter(
        (customer) => customer.state === 'QUEUEING' || customer.state === 'PAYING',
      );
      if (prototype && this.queueSlots) {
        const appearances = orderedQueue(state).map(({ state }) =>
          state === 'MOVING_TO_CHECKOUT' ? 1 : 2,
        );
        const key = appearances.join('');
        if (key !== this.queueAppearance || !this.queueSlots.instanceColor) {
          this.queueAppearance = key;
          for (let index = 0; index < this.queueSlots.count; index++) {
            const color =
              appearances[index] === 2 ? 0x8abc9c : appearances[index] === 1 ? 0xc5c282 : 0xf3eddf;
            this.queueSlots.setColorAt(index, this.queueColor.setHex(color));
          }
          this.queueSlots.instanceColor!.needsUpdate = true;
        }
      }
      const paying = state.customers.some((customer) => customer.state === 'PAYING');
      this.firstCheckout.ring.visible = queue.length > 0 && (!state.cashier || hasDepartments);
      this.firstCheckout.ring.scale.setScalar(1 + Math.sin(timeMs / 250) * 0.04);
      this.firstCheckout.progress.visible = paying;
      this.firstCheckout.progress.geometry.setDrawRange(
        0,
        Math.floor(Math.min(1, state.checkoutProgress / checkoutDuration(state)) * 64) * 6,
      );
      this.firstCheckout.label.setText('CHECKOUT', '#ffffff', '#168a65');
    }
    if (this.trashProgress) {
      this.trashProgress.visible = trashProgress > 0;
      this.trashProgress.geometry.setDrawRange(0, Math.floor(Math.min(1, trashProgress) * 64) * 6);
    }
    if (this.transfers.some(({ harvest, palletPickup }) => harvest || palletPickup)) {
      if (this.playerTray) {
        this.playerTray.getWorldPosition(this.harvestTarget);
        this.harvestTarget.y += 0.18;
      } else {
        this.harvestTarget.copy(this.player.group.position);
        this.harvestTarget.y += PLAYER_HAND_HEIGHT;
      }
    }
    this.updateTransfers(timeMs);
    this.updateObjective(state, timeMs);
    this.updateCamera(deltaMs);
    this.shopperBatches?.update(this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  private showDepartmentHandoff(
    view: DepartmentStandView,
    customer: CustomerVisual,
    time: number,
    lowPower: boolean,
  ): void {
    if (this.departmentReducedMotion || this.transfers.length >= (lowPower ? 4 : 8)) return;
    const from = toWorld(view.position, 0.63);
    const to = customer.cart.group.getWorldPosition(new Vector3());
    to.y += 0.28;
    const group = createProduce(view.productId);
    group.name = 'department-handoff';
    group.position.copy(from);
    this.scene.add(group);
    this.transfers.push({ group, from, to, started: time, receivingCustomer: customer.id });
  }

  showDepartmentDevelopment(
    event: NonNullable<GameEvent['departmentMilestone']>,
    product?: ProductId,
  ): void {
    this.departmentDisplays.develop(event, product);
  }

  showEvent(event: GameEvent, time: number, lowPower: boolean, reducedMotion: boolean): boolean {
    if (!this.lastState) return false;
    if (this.ap4View && event.handoff?.actor === 'player' && event.handoff.action !== 'take')
      this.cancelPalletPickups(event.handoff.product);
    if (event.walkout) this.walkouts.add(event.walkout.customerId);
    if (event.walkHarvest) {
      const harvest = event.walkHarvest;
      const room = (lowPower ? 4 : 8) - this.transfers.length;
      const budget = reducedMotion ? 0 : Math.max(0, Math.min(room, lowPower ? 2 : 3));
      const origins = this.displays?.takeWalkHarvest(
        harvest,
        time,
        reducedMotion ? time : time + TRANSFER_MS,
        budget,
      );
      origins?.forEach((from, index) => {
        const group = createProduce(harvest.product);
        group.name = 'walk-harvest-flight';
        group.position.copy(from);
        this.scene.add(group);
        this.transfers.push({
          group,
          from,
          to: this.harvestTarget,
          started: time,
          harvest: { product: harvest.product, amount: index === 0 ? harvest.amount : 0 },
        });
      });
      return false;
    }
    if (event.sale) {
      this.rewards.deposit(
        event.sale,
        toWorld(event, 0.93),
        toWorld(
          event.sale.cashPoint !== 'drive' && this.layout9
            ? this.layout9.checkout.cash[event.sale.cashPoint]
            : cashPosition(event.sale.cashPoint),
          CHECKOUT_TRAY_HEIGHT + 0.06,
        ),
        time,
        lowPower,
        reducedMotion,
      );
      if (!reducedMotion) this.rewards.celebrate('checkout', toWorld(event, 0.9), time, lowPower);
      return false;
    }
    if (event.cashPickup?.source === 'register')
      this.rewards.clearDeposits(event.cashPickup.cashPoint);
    if (reducedMotion) return false;
    const purchaseAmount = event.padPurchase?.amount ?? event.department?.cost;
    if (purchaseAmount !== undefined && ap1Enabled(this.lastState) && this.playerCash) {
      const from = this.playerCash.target(new Vector3());
      // An upgrade can relocate a player who stood inside newly constructed scenery.
      const position = toWorld(this.lastState.player);
      from.x += position.x - this.player.group.position.x;
      from.z += position.z - this.player.group.position.z;
      this.rewards.purchase(
        purchaseAmount,
        from,
        toWorld(event, event.department ? 0.58 : 0.18),
        time,
        lowPower,
      );
      return false;
    }
    if (event.cashPickup) {
      const vault = event.cashPickup.source === 'vault';
      return this.rewards.fly(
        event.cashPickup.amount,
        toWorld(
          vault ? this.vaultCashPosition(this.lastState) : event,
          event.cashPickup.amount >= 1000 ? 0.46 : 0.28,
        ),
        time,
        lowPower,
        vault && Boolean(this.ap4View),
      );
    }
    if (event.handoff) {
      const { actor, product, action, kind, amount } = event.handoff;
      const index = this.lastState.workers.findIndex((w) => w.id === actor);
      const person = actor === 'player' ? this.player : this.workers[index]?.model;
      const position = actor === 'player' ? this.lastState.player : this.lastState.workers[index];
      if (!position) return false;
      const target = event.handoff.station ?? event;
      const spot =
        kind === 'pick' || kind === 'return'
          ? (this.receiving?.transferOrigin(product, target) ?? target)
          : target;
      person?.setFacing(spot.x - position.x, spot.y - position.y);
      person?.reach(action);
      const palletPickup = Boolean(
        this.ap4View && kind === 'pick' && actor === 'player' && action === 'take',
      );
      const budget =
        (lowPower ? 4 : 8) - this.transfers.length - Number(Boolean(this.ap4View) && !palletPickup);
      const count = Math.min(budget, kind ? Math.min(amount ?? 1, lowPower ? 1 : 3) : 1);
      const station = toWorld(
        spot,
        kind === 'pick' || kind === 'return' ? 0.6 : event.type === 'harvest' ? 0.45 : 0.72,
      );
      const hand = toWorld(position, actor === 'player' ? PLAYER_HAND_HEIGHT : 0.42);
      for (let i = 0; i < count; i++) {
        const group = createProduce(product);
        group.name = palletPickup ? 'ap4-pallet-pickup' : 'reward-handoff';
        group.scale.setScalar(kind ? 1.28 : 1.1);
        const source = station.clone().add(new Vector3((i - (count - 1) / 2) * 0.12, i * 0.055, 0));
        const destination = hand.clone().add(new Vector3(0, i * 0.08, 0));
        const from = action === 'take' ? source : destination;
        const to = palletPickup ? this.harvestTarget : action === 'take' ? destination : source;
        group.position.copy(from);
        group.visible = !palletPickup || i === 0;
        this.scene.add(group);
        const quantity = amount ?? 1;
        this.transfers.push({
          group,
          from,
          to,
          started: time + (palletPickup ? i * 48 : 0),
          palletPickup: palletPickup
            ? {
                product,
                amount:
                  Math.floor((quantity * (i + 1)) / count) - Math.floor((quantity * i) / count),
              }
            : undefined,
        });
      }
    } else if (event.type === 'money' || event.type === 'checkout' || event.type === 'upgrade') {
      this.rewards.celebrate(event.type, toWorld(event, 0.5), time, lowPower);
    }
    return false;
  }

  finishCashDeposits(): void {
    this.rewards.clearDeposits();
  }

  dispose(): void {
    this.growingMarket?.dispose();
    this.departmentDisplays.dispose();
    this.checkoutCue.dispose();
    this.parking?.dispose();
    this.ap4Parking?.display.dispose();
    this.player.dispose?.();
    this.customers.forEach(({ walk }) => walk.dispose());
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    const textures = new Set<Texture>();
    this.scene.traverse((object) => {
      if (!('material' in object)) return;
      const mesh = object as Mesh;
      if (mesh instanceof InstancedMesh) mesh.dispose();
      if (mesh.geometry) geometries.add(mesh.geometry);
      const meshMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      meshMaterials.forEach((entry) => {
        materials.add(entry);
        if ('map' in entry && entry.map) textures.add(entry.map as Texture);
      });
    });
    geometries.forEach((entry) => entry.dispose());
    materials.forEach((entry) => entry.dispose());
    textures.forEach((entry) => entry.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private updateCamera(deltaMs: number): void {
    if (!this.lastState) return;
    const player = this.lastState.player;
    const target = toWorld(player, 0.5, this.followTarget);
    const board = this.driveVehicles.find(({ board }) => board.visible)?.board;
    const weightNear = (spot: Vec2, range: number) =>
      Math.min(1, Math.max(0, 2 - Math.hypot(player.x - spot.x, player.y - spot.y) / range));
    const driveWeight = board
      ? weightNear(GAME_CONFIG.driveThroughPlayerSpot, GAME_CONFIG.interactionRadius)
      : 0;
    if (board && driveWeight) {
      this.fitCameraSubject(target, board.position, DRIVE_ORDER_WIDTH / 2, driveWeight);
    } else {
      const collect = this.layout9
        ? this.layout9.office.owned && this.layout9.office.vaultCollect
        : officeAt(this.lastState).vaultCollect;
      const vaultWeight = collect ? weightNear(collect, GAME_CONFIG.cashCollectRadius) : 0;
      if (vaultWeight)
        this.fitCameraSubject(
          target,
          toWorld(this.vaultCashPosition(this.lastState), 0, this.focusPoint),
          0.24,
          vaultWeight,
        );
    }
    if (!this.initialized) {
      this.cameraTarget.copy(target);
      this.initialized = true;
    } else {
      this.cameraTarget.lerp(target, 1 - Math.exp(-Math.min(100, deltaMs) / 150));
      // Keep the player inside the central view during sprints, restores and narrow viewports.
      const maxLag = (Math.min(this.camera.right, this.camera.top) * 0.45) / this.camera.zoom;
      const lag = this.cameraTarget.distanceTo(target);
      if (lag > maxLag) this.cameraTarget.lerp(target, 1 - maxLag / lag);
    }
    this.camera.position.copy(this.cameraTarget).add(this.cameraOffset);
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateMatrixWorld();
  }

  private vaultCashPosition(state: GameState): Vec2 {
    return this.layout9?.office.vaultDeposit ?? officePoint(state, VAULT_CASH_STACK);
  }

  private nearestVisibleStand(player: Vec2): ProductId | undefined {
    let nearest: ProductId | undefined;
    let best = 220;
    for (const stand of this.departmentStands.values()) {
      const { x, y } = stand.position;
      const distance = Math.hypot(x - player.x, y - player.y);
      if (distance >= best) continue;
      const half = this.sections.get(stand.productId)?.half;
      const screen = this.screenPosition(
        x + (half ? half.x / 1.75 : 44),
        y + (half ? half.y + 2.5 : 46),
        0.63,
      );
      if (
        !screen.visible ||
        screen.x < 18 ||
        screen.x > this.width - 18 ||
        screen.y < 48 ||
        screen.y > this.height - 70
      )
        continue;
      nearest = stand.productId;
      best = distance;
    }
    return nearest;
  }

  // Shift only when the current crop would cut off the order or the start of a vault pickup.
  private fitCameraSubject(
    target: Vector3,
    subject: Vector3,
    extent: number,
    weight: number,
  ): void {
    const halfWidth = this.camera.right / this.camera.zoom;
    const available = Math.max(0, halfWidth - extent - 0.1);
    const offset =
      (subject.x - target.x) * this.cameraRight.x + (subject.z - target.z) * this.cameraRight.z;
    const overflow = offset - Math.max(-available, Math.min(available, offset));
    const maxCorrection = halfWidth * 0.75;
    const correction = Math.max(-maxCorrection, Math.min(maxCorrection, overflow));
    target.addScaledVector(this.cameraRight, correction * weight);
  }

  private visibleInventory(inventory: ItemCounts, time: number): ItemCounts {
    let shown = inventory;
    for (const flight of this.transfers) {
      const pending = flight.palletPickup ?? flight.harvest;
      if (!pending?.amount || time - flight.started >= transferDuration(flight)) continue;
      if (shown === inventory) shown = Object.assign(this.carriedItems, inventory);
      shown[pending.product] = Math.max(0, shown[pending.product] - pending.amount);
    }
    return shown;
  }

  private cancelPalletPickups(product?: ProductId): void {
    for (let index = this.transfers.length - 1; index >= 0; index--) {
      const { group, palletPickup } = this.transfers[index];
      if (palletPickup && (product === undefined || palletPickup.product === product)) {
        group.removeFromParent();
        this.transfers.splice(index, 1);
      }
    }
  }

  private updateTransfers(time: number): void {
    for (let index = this.transfers.length - 1; index >= 0; index--) {
      const flight = this.transfers[index];
      const { group, from, to, started, harvest, palletPickup, receivingCustomer } = flight;
      const progress = (time - started) / transferDuration(flight);
      if (progress < 0) continue;
      if (progress >= 1) {
        this.scene.remove(group);
        this.transfers.splice(index, 1);
        continue;
      }
      group.visible = true;
      if (receivingCustomer !== undefined) {
        const customer = this.customers.find(
          ({ id, model }) => id === receivingCustomer && model.group.visible,
        );
        if (customer) {
          customer.cart.group.getWorldPosition(to);
          to.y += 0.28;
        }
      }
      const ease = progress * progress * (3 - 2 * progress);
      const arc = Math.sin(progress * Math.PI);
      group.position.lerpVectors(from, to, ease);
      group.position.y += arc * (palletPickup ? 0.65 : harvest ? 0.48 : 0.36);
      group.rotation.y = ease * 1.65;
      group.scale.setScalar(1.3 + arc * 0.27 - progress ** 4 * 0.45);
    }
  }

  private updateObjective(state: GameState, timeMs: number): void {
    let destination: Vec2 | undefined;
    if (state.tutorialStep <= 1 && !state.supply) destination = plotAt(state, 'tomato', 0);
    else if (state.tutorialStep === 2) destination = standSpot(state, PRODUCTS[0], 61);
    else if (state.tutorialStep <= 4)
      destination = this.departmentViews.length
        ? guidanceTarget(state)?.position
        : GAME_CONFIG.cashierSpot;
    const uncollected = CASH_POINTS.find(({ id }) => state.cashStacks[id].amount > 0);
    if (uncollected && state.tutorialStep >= 5) destination = uncollected.position;
    if (state.office.vault > 0) destination = officeAt(state).vaultCollect;
    if (ap1Enabled(state)) destination = undefined;
    if (
      state.security.thief &&
      ['APPROACHING', 'STEALING', 'FLEEING'].includes(state.security.thief.phase)
    )
      destination = state.security.thief;
    this.objective.visible = Boolean(destination);
    if (destination) {
      this.objective.position.copy(toWorld(destination, 1.25 + Math.sin(timeMs / 300) * 0.07));
      this.objective.rotation.y = timeMs / 1000;
    }
  }

  private drawEnvironment(compact: boolean, ap4: boolean): void {
    block(this.scene, 0, -0.14, 0, 60, 0.2, 60, ap4 ? ap4Material.turf : C.grass, false);
    const path = (x: number, y: number, width: number, depth: number) => {
      const p = toWorld({ x, y });
      block(this.scene, p.x, -0.015, p.z, width / 100, 0.06, depth / 100, 0xe8dfc7);
    };
    if (!ap4) path(1100, 1155, 2060, 90);
    if (!compact) {
      // A protected main route: no harvest or machine interaction circles touch it.
      path(1100, 1770, 220, 1240);
      for (const y of [1450, 1740, 2030, 2320]) path(1100, y, 2040, 90);
      path(525, 1770, 90, 1240);
      path(1750, 1770, 100, 1240);
      for (const x of [65, 2225]) {
        for (let y = 1220; y < 2320; y += 70) {
          if ([1450, 1740, 2030, 2320].some((cross) => Math.abs(y - cross) < 70)) continue;
          const p = toWorld({ x, y });
          block(this.scene, p.x, 0.2, p.z, 0.06, 0.4, 0.06, C.cream);
          block(this.scene, p.x, 0.24, p.z + 0.25, 0.045, 0.045, 0.5, C.cream);
        }
      }
    }
    for (const [x, y, scale] of [
      [-900, 250, 1.2],
      [2300, 160, 1.2],
      [2300, 650, 1],
      [-60, 1300, 1],
      [2300, 1900, 1.2],
      [300, 50, 1],
      [1100, 20, 1.2],
    ]) {
      const tree = createTree();
      tree.position.copy(toWorld({ x, y }));
      tree.scale.setScalar(scale);
      this.scene.add(tree);
    }
  }

  /** Static scenery shares one draw call per material, instead of one per fence, tile, or leaf. */
  private batchStaticWorld(): void {
    this.scene.updateMatrixWorld(true);
    const batches = new Map<
      string,
      { geometry: BufferGeometry[]; material: Material; castShadow: boolean }
    >();
    const original: Mesh[] = [];
    this.scene.traverse((object) => {
      if (
        !(object instanceof Mesh) ||
        Array.isArray(object.material) ||
        object.material.transparent
      )
        return;
      const key = `${object.material.uuid}:${object.castShadow}`;
      let batch = batches.get(key);
      if (!batch) {
        batch = { geometry: [], material: object.material, castShadow: object.castShadow };
        batches.set(key, batch);
      }
      const geometry = object.geometry.index
        ? object.geometry.toNonIndexed()
        : object.geometry.clone();
      geometry.applyMatrix4(object.matrixWorld);
      batch.geometry.push(geometry);
      original.push(object);
    });
    original.forEach((mesh) => mesh.removeFromParent());
    batches.forEach((batch) => {
      const geometry = mergeGeometries(batch.geometry, false);
      batch.geometry.forEach((part) => part.dispose());
      if (!geometry) return;
      const merged = new Mesh(geometry, batch.material);
      merged.name = 'static-scenery';
      merged.castShadow = false;
      merged.receiveShadow = false;
      this.scene.add(merged);
    });
  }

  private drawMarket(state: GameState): void {
    const bounds = GAME_CONFIG.storeBounds;
    const center = toWorld({
      x: (bounds.left + bounds.right) / 2,
      y: (bounds.top + bounds.bottom) / 2,
    });
    block(this.scene, center.x, -0.015, center.z, 20, 0.12, 9.7, C.cream).name =
      'compact-store-floor';
    block(this.scene, center.x, 0.05, center.z, 19.8, 0.015, 9.5, C.tile);
    const grout = ap1Enabled(state) ? 0xebe7db : C.grout;
    for (let x = 130; x < 2090; x += 55) {
      const p = toWorld({ x, y: 615 });
      block(this.scene, p.x, 0.062, p.z, 0.01, 0.009, 9.45, grout, false);
    }
    for (let y = 150; y < 1090; y += 55) {
      const p = toWorld({ x: 1100, y });
      block(this.scene, p.x, 0.062, p.z, 19.8, 0.009, 0.01, grout, false);
    }
    for (const wall of storeWalls(state)) {
      const p = toWorld({ x: (wall.left + wall.right) / 2, y: (wall.top + wall.bottom) / 2 });
      const back = wall.top === 120;
      const height = back ? 0.95 : wall.top === 1090 ? 0.19 : 0.38;
      block(
        this.scene,
        p.x,
        height / 2,
        p.z,
        (wall.right - wall.left) / 100,
        height,
        (wall.bottom - wall.top) / 100,
        C.cream,
      );
      block(
        this.scene,
        p.x,
        height,
        p.z,
        (wall.right - wall.left) / 100,
        0.045,
        (wall.bottom - wall.top) / 100,
        C.green,
      );
    }
    this.drawBrand({ x: 1100, y: 137 }, 1.15);
    // Keep the work area and queue visibly distinct without oversized floating signs.
    const checkout = toWorld({ x: 1700, y: 930 });
    block(this.scene, checkout.x, 0.075, checkout.z, 6.2, 0.012, 2.7, 0xe3edd8);
    const service = new Group();
    service.position.copy(toWorld(GAME_CONFIG.serviceDoor));
    this.scene.add(service);
    block(service, 0, 0.035, 0, 0.7, 0.025, 1.05, 0xb6d7b8);
  }

  private drawBrand(position: Vec2, height: number): Group {
    const sign = new Group();
    sign.position.copy(toWorld(position, height));
    this.scene.add(sign);
    block(sign, 0, 0, 0, 3.4, 0.45, 0.09, C.green);
    const brand = label(sign, 'MINI MARKET', 3.05, 0.34, {
      id: 'store:brand',
      kind: 'brand',
      foreground: '#ffffff',
      mount: 'surface',
    });
    this.brand = brand;
    brand.object.position.set(0, 0, 0.052);
    return sign;
  }

  private drawTrashBin(position: Vec2): Mesh {
    const bin = new Group();
    bin.position.copy(toWorld(position));
    bin.name = 'trash-bin';
    this.scene.add(bin);
    if (!addMarketProp(bin, 'bin')) {
      block(bin, 0, 0.34, 0, 0.52, 0.62, 0.5, C.darkGreen);
      block(bin, 0, 0.68, -0.015, 0.59, 0.1, 0.57, C.green);
      block(bin, 0, 0.75, 0.03, 0.18, 0.08, 0.1, C.cream);
    }
    block(bin, 0, 0.4, 0.258, 0.74, 0.4, 0.025, C.cream);
    const title = label(bin, 'TRASH', 0.68, 0.34, {
      id: 'trash:title',
      kind: 'object',
      mount: 'surface',
      foreground: '#ffffff',
      background: '#117054',
      border: false,
    });
    title.object.position.set(0, 0.4, 0.274);
    const outline = ring(bin, 0.47, C.gold, 0.035);
    outline.position.y = 0.095;
    const progress = ring(bin, 0.4, C.peach, 0.065);
    progress.position.y = 0.102;
    progress.visible = false;
    return progress;
  }

  private drawStoreEntrance(): { left: Group; right: Group } {
    const entrance = new Group();
    entrance.name = 'store-entrance';
    entrance.position.copy(toWorld(this.entrancePosition));
    this.scene.add(entrance);
    const width = this.ap4Opening ?? 1.65;
    block(entrance, 0, 0.035, 0.2, width, 0.04, 0.7, this.ap4Opening ? ap4Material.frame : C.green);
    const jamb = this.ap4Opening ? width / 2 + 0.045 : 0.9;
    [-jamb, jamb].forEach((x) =>
      block(entrance, x, 0.7, 0, 0.14, 1.4, 0.18, this.ap4Opening ? ap4Material.clay : C.cream),
    );
    block(
      entrance,
      0,
      1.45,
      0,
      this.ap4Opening ? width + 0.18 : 1.94,
      0.23,
      0.22,
      this.ap4Opening ? ap4Material.frame : C.green,
    );
    if (this.ap4Opening) {
      this.entranceCanopy = ap4Canopy(width);
      entrance.add(this.entranceCanopy);
    } else if (!addMarketProp(entrance, 'awning'))
      block(entrance, 0, 1.53, 0.22, 2.18, 0.12, 0.65, C.green);
    const sign = label(entrance, 'ENTRANCE / EXIT', 1.85, 0.25, {
      id: 'store:entrance',
      kind: 'area',
      foreground: '#ffffff',
      background: '#168a65',
      mount: 'surface',
      border: false,
    });
    sign.object.position.set(0, 1.46, 0.56);
    sign.object.visible = !this.ap4Opening;
    const left = new Group();
    const right = new Group();
    entrance.add(left, right);
    for (const [index, door] of [left, right].entries()) {
      door.position.set(index ? 0.34 : -0.34, 0.7, 0);
      door.name = index ? 'store-door:right' : 'store-door:left';
      const glass = block(door, 0, 0, 0, 0.65, 1.2, 0.035, 0xa5d8df);
      glass.material = new MeshBasicMaterial({
        color: 0x91cdd6,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
      for (const x of [-0.31, 0.31]) block(door, x, 0, 0, 0.025, 1.2, 0.055, C.green);
      for (const y of [-0.6, 0.6]) block(door, 0, y, 0, 0.65, 0.035, 0.055, C.green);
      block(door, index ? -0.23 : 0.23, 0, 0.045, 0.035, 0.28, 0.035, C.gold);
    }
    return { left, right };
  }

  private drawCartStation(at: Vec2 = GAME_CONFIG.cartStation): {
    label: WorldLabel;
    carts: Group[];
  } {
    const station = new Group();
    station.name = 'cart-station';
    station.position.copy(toWorld(at));
    this.scene.add(station);
    block(station, 0, 0.025, 0, 1.34, 0.045, 0.82, C.cream);
    [-0.65, 0.65].forEach((x) => block(station, x, 0.21, 0, 0.045, 0.38, 0.82, C.green));
    block(station, 0, 0.64, -0.38, 1.36, 0.3, 0.055, C.green);
    block(station, 0, 0.39, -0.38, 0.045, 0.36, 0.045, C.green);
    const count = label(station, 'CARTS 3/3', 1.25, 0.25, {
      id: 'store:carts:count',
      kind: 'status',
      mount: 'surface',
      foreground: '#17694b',
      background: '#ffffff',
      border: false,
    });
    count.object.position.set(0, 0.64, -0.348);
    const carts = Array.from({ length: GAME_CONFIG.customerStartCarts }, (_, index) =>
      this.createParkedCart(station, index),
    );
    return { label: count, carts };
  }

  private createParkedCart(station: import('three').Object3D, index: number): Group {
    const cart = createShoppingCart(`cart-station:${index}`).group;
    cart.scale.setScalar(0.3);
    cart.position.set(-0.47 + (index % 5) * 0.235, 0.025, -0.24 + Math.floor(index / 5) * 0.24);
    station.add(cart);
    return cart;
  }

  private drawDriveThrough(): {
    area: Group;
    spot: Group;
    progress: Mesh;
    status: WorldLabel;
    runner: CharacterModel;
    cashier: CharacterModel;
  } {
    const area = new Group();
    area.position.copy(toWorld(GAME_CONFIG.driveThroughWindow));
    area.name = 'drive-through';
    this.scene.add(area);
    const laneZ = (GAME_CONFIG.driveThroughVehicleSpot.y - GAME_CONFIG.driveThroughWindow.y) / 100;
    // Continue beyond the camera on both sides so cars enter and leave on a road,
    // rather than appearing on the ends of a small floating asphalt slab.
    const roadStart = GAME_CONFIG.driveThroughRoadStartX;
    const roadEnd = GAME_CONFIG.driveThroughRoadEndX;
    const roadCenter = (roadStart + roadEnd - 2 * GAME_CONFIG.driveThroughWindow.x) / 200;
    const roadLength = (roadEnd - roadStart) / 100;
    block(area, roadCenter, 0.009, laneZ, roadLength, 0.025, 1.48, 0xb5c5ac).name =
      'drive-through:shoulder';
    block(area, roadCenter, 0.031, laneZ, roadLength, 0.05, 1.2, 0x62726c).name =
      'drive-through:lane';
    block(area, roadCenter, 0.066, laneZ - 0.61, roadLength, 0.07, 0.08, C.cream).name =
      'drive-through:curb';
    block(area, roadCenter, 0.059, laneZ + 0.56, roadLength, 0.014, 0.035, C.cream);
    // A marked pickup bay aligns with the only place where a vehicle stops.
    [laneZ - 0.47, laneZ + 0.47].forEach((edge) =>
      block(area, 1.16, 0.061, edge, 1.08, 0.016, 0.035, C.gold),
    );
    block(area, 0.61, 0.062, laneZ, 0.045, 0.018, 0.94, C.cream);
    // Sparse painted arrows show the one-way flow without adding more signs.
    [3.35, 6.15].forEach((x) => {
      block(area, x + 0.06, 0.062, laneZ, 0.42, 0.016, 0.045, C.cream);
      const upper = block(area, x - 0.15, 0.062, laneZ - 0.085, 0.27, 0.016, 0.045, C.cream);
      const lower = block(area, x - 0.15, 0.062, laneZ + 0.085, 0.27, 0.016, 0.045, C.cream);
      upper.rotation.y = 0.58;
      lower.rotation.y = -0.58;
    });
    block(area, -0.08, 0.025, -0.13, 1.15, 0.05, 1.2, C.tile);
    block(area, 0, 0.44, 0, 0.54, 0.82, 0.76, C.green);
    block(area, 0, 0.88, 0, 0.66, 0.09, 0.86, C.cream);
    block(area, 0.05, 0.92, -0.17, 0.3, 0.1, 0.26, 0x656e61);
    block(area, 0, 1.22, -0.25, 1.38, 0.33, 0.07, C.green).name = 'drive-through:sign';
    [-0.52, 0.52].forEach((x) => block(area, x, 0.99, -0.25, 0.045, 0.3, 0.045, C.green));
    const title = label(area, 'DRIVE-THRU', 1.23, 0.27, {
      id: 'drive-through:title',
      kind: 'area',
      foreground: '#ffffff',
      background: '#168a65',
      mount: 'surface',
      border: false,
    });
    title.object.position.set(0, 1.22, -0.209);
    block(area, 0, 0.57, 0.397, 1.0, 0.28, 0.04, C.green);
    const status = label(area, 'OPEN', 0.95, 0.25, {
      id: 'drive-through:status',
      kind: 'action',
      foreground: '#ffffff',
      background: '#168a65',
      mount: 'surface',
      border: false,
    });
    status.object.position.set(0, 0.57, 0.423);
    const playerSpot = new Group();
    playerSpot.position.copy(toWorld(GAME_CONFIG.driveThroughPlayerSpot));
    this.scene.add(playerSpot);
    const outline = ring(playerSpot, 0.36, C.gold, 0.04);
    outline.name = 'drive-through-player-spot';
    outline.position.y = 0.095;
    const progress = ring(playerSpot, 0.43, C.green, 0.065);
    progress.position.y = 0.102;
    progress.visible = false;
    const runner = createCharacter('cashier', 0x659ec0);
    runner.group.position.copy(
      toWorld({ x: GAME_CONFIG.driveThroughWindow.x - 80, y: GAME_CONFIG.driveThroughWindow.y }),
    );
    runner.group.visible = false;
    runner.setFacing(1, 0);
    runner.group.name = 'drive-through-runner';
    this.scene.add(runner.group);
    const cashier = createCharacter('cashier', C.peach);
    cashier.group.position.copy(
      toWorld({ x: GAME_CONFIG.driveThroughWindow.x, y: GAME_CONFIG.driveThroughWindow.y - 55 }),
    );
    cashier.group.visible = false;
    cashier.setFacing(1, 0);
    cashier.group.name = 'drive-through-cashier';
    this.scene.add(cashier.group);
    area.visible = false;
    playerSpot.visible = false;
    return { area, spot: playerSpot, progress, status, runner, cashier };
  }

  private createDriveVehicle(index: number): DriveVehicleVisual {
    const group = new Group();
    group.name = `drive:${index}:vehicle`;
    group.visible = false;
    group.scale.setScalar(0.82);
    this.scene.add(group);
    const car = new Group();
    car.name = `drive:${index}:car`;
    group.add(car);
    const shell = addMarketProp(car, 'car_paint');
    if (shell) {
      shell.userData.paint = true;
      shell.material = material(0xe7775e);
      addMarketProp(car, 'car_trim');
    } else {
      block(car, 0, 0.32, 0, 1.05, 0.38, 0.62, 0xe7775e).userData.paint = true;
      block(car, -0.05, 0.59, 0, 0.58, 0.25, 0.54, 0xe7775e).userData.paint = true;
      [-0.28, 0.28].forEach((z) => {
        block(car, -0.05, 0.61, z, 0.42, 0.16, 0.025, 0xb9e2df);
        block(car, -0.06, 0.61, z, 0.025, 0.17, 0.03, 0x48534c);
        [-0.35, 0.35].forEach((x) => {
          const wheel = disc(car, x, 0.16, z * 1.14, 0.14, 0.08, 0x48534c);
          wheel.rotation.x = Math.PI / 2;
        });
      });
      [-0.2, 0.2].forEach((z) => block(car, -0.53, 0.36, z, 0.025, 0.09, 0.12, C.cream));
      block(car, 0.248, 0.6, 0, 0.025, 0.15, 0.42, 0xb9e2df);
      block(car, -0.347, 0.6, 0, 0.025, 0.15, 0.42, 0xb9e2df);
    }
    const bike = new Group();
    bike.name = `drive:${index}:bike`;
    group.add(bike);
    if (!addMarketProp(bike, 'bike')) {
      [-0.28, 0.28].forEach((x) => {
        const wheel = disc(bike, x, 0.16, 0, 0.17, 0.045, 0x48534c);
        wheel.rotation.x = Math.PI / 2;
      });
      block(bike, 0, 0.3, 0, 0.62, 0.08, 0.08, 0x5f9fc4);
      block(bike, 0.12, 0.48, 0, 0.12, 0.34, 0.12, 0x5f9fc4);
      block(bike, 0.08, 0.6, 0, 0.2, 0.27, 0.22, C.peach);
      block(bike, -0.22, 0.48, 0, 0.045, 0.2, 0.27, 0x48534c);
      sphere(bike, 0.08, 0.83, 0, 0.12, C.cream);
      sphere(bike, 0.08, 0.9, 0, 0.125, 0x5f9fc4);
    }
    const board = new Group();
    board.name = `drive:${index}:order`;
    block(board, 0, 0, 0, DRIVE_ORDER_WIDTH, 0.67, 0.055, C.white);
    const status = label(board, 'ORDER', 0.48, 0.17, {
      id: `drive:${index}:status`,
      kind: 'status',
      foreground: '#ffffff',
      background: '#168a65',
      mount: 'surface',
      border: false,
    });
    status.object.position.set(0, 0.255, 0.04);
    const slots = [-0.42, 0, 0.42].map((x, slotIndex) => {
      const item = Object.fromEntries(PRODUCTS.map(({ id }) => [id, createProduce(id)])) as Record<
        ProductId,
        Group
      >;
      Object.entries(item).forEach(([id, produce]) => {
        produce.name = `drive:${index}:item:${slotIndex}:${id}`;
        produce.scale.setScalar(0.56);
        produce.position.set(x, 0.03, 0.07);
        produce.visible = false;
        board.add(produce);
      });
      const quantity = label(board, '0/0', 0.34, 0.16, {
        id: `drive:${index}:quantity:${slotIndex}`,
        kind: 'status',
        foreground: '#17694b',
        background: '#ffffff',
        mount: 'surface',
        border: false,
      });
      quantity.object.position.set(x, -0.225, 0.045);
      return { item, quantity };
    });
    board.visible = false;
    this.scene.add(board);
    return { group, car, bike, board, status, id: -1, slots };
  }

  private drawCheckout(
    state: GameState,
    second = false,
  ): {
    ring: Mesh;
    progress: Mesh;
    label: WorldLabel;
    counter: Group;
    spot: Group;
  } {
    const counter = new Group();
    counter.name = second ? 'second-checkout' : 'checkout-counter';
    counter.position.copy(toWorld(second ? GAME_CONFIG.secondCheckout : GAME_CONFIG.checkout));
    this.scene.add(counter);
    if (!addMarketProp(counter, 'till')) {
      block(counter, 0, 0.35, -0.08, 0.68, 0.69, 0.84, C.green);
      block(counter, 0, 0.74, -0.08, 0.81, 0.12, 0.95, C.cream);
      block(counter, 0, 0.812, 0.11, 0.56, 0.035, 0.43, 0x656e61);
      block(counter, 0.1, 0.84, -0.29, 0.37, 0.09, 0.27, C.peach);
      const screen = block(counter, 0.13, 0.985, -0.33, 0.09, 0.25, 0.27, 0x286856);
      screen.rotation.z = -0.2;
      block(counter, 0.185, 0.99, -0.33, 0.015, 0.16, 0.2, 0xb0f0bd);
    }
    block(counter, 0, 1.22, -0.2, 1.14, 0.32, 0.07, C.green);
    const checkoutLabel = label(counter, 'CHECKOUT', 1, 0.27, {
      id: second ? 'checkout:second:title' : 'checkout:title',
      kind: 'object',
      foreground: '#ffffff',
      background: '#168a65',
      mount: 'surface',
      border: false,
    });
    checkoutLabel.object.position.set(0, 1.22, -0.16);
    const spot = new Group();
    spot.position.copy(toWorld(second ? GAME_CONFIG.secondCashierSpot : GAME_CONFIG.cashierSpot));
    this.scene.add(spot);
    const highlight = ring(spot, 0.34, C.gold, 0.045);
    highlight.position.y = 0.095;
    const progress = ring(spot, 0.4, C.green, 0.064);
    progress.position.y = 0.102;
    if (!second) {
      const strip = block(
        new Group(),
        0,
        0,
        0,
        0.27,
        0.012,
        0.055,
        ap1Enabled(state) ? 0xffffff : 0xd1c8ad,
      );
      const slots = new InstancedMesh(strip.geometry, strip.material, GAME_CONFIG.customerMax);
      const matrix = new Matrix4().makeScale(0.27, 0.012, 0.055);
      slots.name = 'checkout-queue-slots';
      this.queueSlots = slots;
      for (let index = 0; index < slots.count; index++)
        slots.setMatrixAt(index, matrix.setPosition(toWorld(queueSlot(state, index), 0.077)));
      this.scene.add(slots);
    }
    return { ring: highlight, progress, label: checkoutLabel, counter, spot };
  }
}
