import { OfficeSystem } from './OfficeSystem';
import { sprintDuration } from '../data/movement';
import { GAME_CONFIG } from '../data/gameConfig';
import { PRODUCTS, plotCount, productById } from '../data/products';
import {
  COMPACT_LAYOUT,
  FLIGHT_LAYOUT,
  AP4G_LAYOUT,
  PARKING_BAYS,
  compactLayout,
  layoutVersionOf,
  machineLoadingSpot,
  machinePosition,
  plotAt,
  shelfPosition,
  stockReachAnchor,
  trashPosition,
  type LayoutVersion,
} from '../data/layout';
import { layout9View, type Layout9View } from '../data/layout9View';
import { MACHINES } from '../data/machines';
import { cartCapacity } from '../data/upgrades';
import { AP4_LAYOUT, ap4LayoutView, type Ap4LayoutView } from '../data/ap4Layout';
import { crossedCrop, walkThroughCrop } from '../data/walkThroughCrops';
import type {
  GameEvent,
  GameState,
  UpgradeId,
  Vec2,
  PlayerInput,
  ProductDefinition,
} from '../types';
import { CheckoutSystem, type CheckoutLaneOffer, type CheckoutLaneView } from './CheckoutSystem';
import { CustomerSystem, distance } from './CustomerSystem';
import { EconomySystem } from './EconomySystem';
import { FarmingSystem } from './FarmingSystem';
import { InventorySystem } from './InventorySystem';
import { createInitialState } from './SaveSystem';
import { UpgradeSystem, type OfficePurchaseResult } from './UpgradeSystem';
import { MachineSystem } from './MachineSystem';
import { WorkerSystem } from './WorkerSystem';
import { ProgressionSystem } from './ProgressionSystem';
import { DriveThroughSystem } from './DriveThroughSystem';
import { CashCollectionSystem } from './CashCollectionSystem';
import { SecuritySystem } from './SecuritySystem';
import { RushHourSystem } from './RushHourSystem';
import { PatienceSystem } from './PatienceSystem';
import { DemandMonitor } from './DemandMonitor';
import type { DemandView, ParkingView } from '../data/demandEconomy';
import { CareerSystem } from './CareerSystem';
import { PurchasePadSystem, type OfficeOfferView } from './PurchasePadSystem';
import { cashLedger, type CashLedgerView } from '../data/cashLedger';
import { DepartmentSystem } from './DepartmentSystem';
import type {
  DepartmentCommandResult,
  DepartmentId,
  DepartmentOfferPreview,
  DepartmentOfferQuote,
  DepartmentUpgrade,
  DepartmentView,
} from '../data/departments';
import type { BulkMode } from '../data/departmentEconomy';
import type { PatienceView } from '../data/ap4Economy';
import type { IncomeRateView } from './IncomeMeter';
import {
  canStand,
  clearMovement,
  nearestStandable,
  repairWalk,
  secureVaultVisitors,
} from './Navigation';
import { relayout } from './migrateLayout';
import { SupplySystem, type DeliveryView, type PalletView } from './SupplySystem';
import { LogisticsSystem } from './LogisticsSystem';

type PlayerTravel = { from: Vec2; to: Vec2 };
export interface GameEngineOptions {
  /** AP1 department prototype with active demand (default off: Flight Edition behavior). */
  ap1?: boolean;
  /**
   * AP1 only: the world layout. 6 (the AP1C map, which the renderer draws) is the default;
   * layout 7 (compact growth) runs only when asked for explicitly, until the renderer draws it.
   * Flight Edition engines always use layout 6. A save in the other layout is moved once, here,
   * keeping its economy; see migrateLayout.ts.
   *
   * AP4 only: `9` runs the AP4G production geometry (data/layout9.ts) instead of layout 8. It
   * is an explicit opt-in until the coordinated switch after AP4G-C/D. Saves stay on layout 8
   * unless the SaveSystem is built with `{ layout: 9 }` (AP4G-C3, docs/AP4GC_SAVES.md).
   */
  layout?: LayoutVersion;
  /**
   * AP2 department economy (docs/AP2A_DEPARTMENT_ECONOMY.md). It includes AP1's active demand
   * and always runs on layout 7, whatever `ap1` and `layout` say. It needs an AP2 market state
   * (`createInitialState('ap2')` or an AP2 save); other states are refused, and an engine
   * without it refuses an AP2 state, so no market changes economy silently.
   *
   * `'ap4'` (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md): the AP2 economy without fields and machines,
   * on layout 8 with central supply and logistics workers. It needs an AP4 market
   * (`createInitialState('ap4')`, an AP4 save or an explicit AP2 import); every other engine
   * refuses an AP4 market. Nothing activates it automatically.
   */
  economy?: 'ap2' | 'ap4';
}
/**
 * The layout an engine with these options runs on: 8 for the AP4 economy (9 with
 * `{ economy: 'ap4', layout: 9 }`), 7 for the AP2 economy and for `{ ap1: true, layout: 7 }`,
 * otherwise 6.
 */
export const engineLayout = (options: GameEngineOptions = {}): LayoutVersion =>
  options.economy === 'ap4'
    ? options.layout === AP4G_LAYOUT
      ? AP4G_LAYOUT
      : AP4_LAYOUT
    : options.economy === 'ap2' || (options.ap1 && options.layout === COMPACT_LAYOUT)
      ? COMPACT_LAYOUT
      : FLIGHT_LAYOUT;
type BlockedInteraction = GameEvent & { zone: string };

/** The renderer owns no game rules. This headless simulation runs in browser and tests. */
export class GameEngine {
  readonly economy: EconomySystem;
  readonly inventory: InventorySystem;
  readonly farming: FarmingSystem;
  readonly customers: CustomerSystem;
  readonly checkout: CheckoutSystem;
  readonly upgrades: UpgradeSystem;
  readonly machines: MachineSystem;
  readonly workers: WorkerSystem;
  readonly progression: ProgressionSystem;
  readonly office: OfficeSystem;
  readonly driveThrough: DriveThroughSystem;
  readonly cashCollection: CashCollectionSystem;
  readonly security: SecuritySystem;
  readonly rush: RushHourSystem;
  readonly patience: PatienceSystem;
  /** AP2 (AP3C §4.8): bottleneck measurement, data only. */
  private readonly demand: DemandMonitor;
  readonly career: CareerSystem;
  /** Walk-on price pads for early upgrades; Manage stays a full alternative. */
  readonly pads: PurchasePadSystem;
  /** AP1 staffed tomato stand; idle while the feature gate is off. */
  readonly departments: DepartmentSystem;
  /** AP4: pallets, delivery, the player's pick and return. Idle (no supply) in other markets. */
  readonly supply: SupplySystem;
  /** AP4: logistics workers (pick, stock, return). Other markets run `workers`. */
  readonly logistics: LogisticsSystem;
  /** Menus keep commerce running, but cannot cost the player a thief encounter. */
  securityProtected = false;
  private events: GameEvent[] = [];
  private harvestElapsed: number = GAME_CONFIG.harvestInterval;
  private stockElapsed: number = GAME_CONFIG.stockInterval;
  private machineElapsed: number = GAME_CONFIG.harvestInterval;
  private lastBlockedZone: string | null = null;
  private nextBlockedNotice = 0;
  private harvestStillMs = 0;
  private trashElapsed = 0;
  private trashUsedThisVisit = false;

  constructor(
    readonly state: GameState = createInitialState(),
    options: GameEngineOptions = {},
  ) {
    const ap4 = options.economy === 'ap4';
    const ap2 = options.economy === 'ap2' || ap4;
    // A market keeps its economy: no engine converts a Flight/AP1, AP2 or AP4 market.
    if (ap4 !== Boolean(state.supply))
      throw new Error(
        ap4
          ? 'The AP4 economy needs an AP4 market (save version 4).'
          : 'An AP4 market needs the AP4 economy engine option.',
      );
    if (ap2 !== Boolean(state.ap2))
      throw new Error(
        ap2
          ? 'The AP2 economy needs an AP2 market (save version 3).'
          : 'An AP2 market needs the AP2 economy engine option.',
      );
    // The gate belongs to this engine, never to a save; prototype tests enable it explicitly.
    if (ap2) state.features = { ap1: true, economy: 'ap2' };
    else if (options.ap1) state.features = { ap1: true };
    else delete state.features;
    if (layoutVersionOf(state) !== engineLayout(options)) relayout(state, engineLayout(options));
    secureVaultVisitors(state);
    if (!this.canWalk(state.player)) state.player = { ...GAME_CONFIG.playerStart };
    const emit = (event: GameEvent) => this.events.push(event);
    this.economy = new EconomySystem(state);
    this.career = new CareerSystem(state, this.economy, emit);
    this.inventory = new InventorySystem(state);
    this.rush = new RushHourSystem(state, emit);
    this.patience = new PatienceSystem(
      state,
      this.inventory,
      emit,
      () => this.departments.servedShoppers(),
      () => this.checkout.scanned(),
    );
    this.farming = new FarmingSystem(state);
    this.customers = new CustomerSystem(state, this.inventory);
    this.checkout = new CheckoutSystem(state, this.economy, emit);
    this.upgrades = new UpgradeSystem(state, this.economy, emit);
    this.machines = new MachineSystem(state, this.inventory, emit);
    this.workers = new WorkerSystem(state, this.inventory, this.machines, emit);
    this.progression = new ProgressionSystem(state, emit);
    this.office = new OfficeSystem(state, emit);
    this.driveThrough = new DriveThroughSystem(state, this.inventory, this.economy, emit);
    this.cashCollection = new CashCollectionSystem(state, this.economy, emit);
    this.pads = new PurchasePadSystem(
      state,
      (id, at) => this.purchaseUpgrade(id, at),
      (at, quote) => this.purchaseOffice(at, quote).ok,
    );
    this.departments = new DepartmentSystem(state, this.inventory, this.economy, emit);
    this.supply = new SupplySystem(state, this.inventory, emit);
    this.logistics = new LogisticsSystem(state, this.inventory, this.supply, emit);
    this.demand = new DemandMonitor(state, this.customers, this.departments, this.checkout);
    this.security = new SecuritySystem(state, this.economy, emit, (from, to) => {
      for (let part = 0; part <= 8; part++)
        if (
          !this.canWalk({
            x: from.x + ((to.x - from.x) * part) / 8,
            y: from.y + ((to.y - from.y) * part) / 8,
          })
        )
          return false;
      return true;
    });
  }

  purchaseUpgrade(id: UpgradeId, at?: Vec2): boolean {
    const purchased = this.upgrades.purchase(id, at);
    if (purchased) this.afterBuild(id);
    return purchased;
  }
  /**
   * AP4G-C2: buys the office annex of an AP4 market on layout 9 (contract §3). `quote` is the
   * price the caller showed (`getOfficeOffer().price`): the purchase happens only at that price.
   * The annex's walls appear at once; anyone standing in them steps aside.
   */
  purchaseOffice(at?: Vec2, quote?: number): OfficePurchaseResult {
    const result = this.upgrades.purchaseOffice(at, quote);
    if (result.ok) this.afterBuild(null);
    return result;
  }
  /**
   * AP4G-C2: the office annex for sale, read-only: price now (2.5 income minutes at the player's
   * level), the gate still missing, the pad and its hold. Null while the market cannot buy one
   * (not an AP4 market on layout 9, or the annex is owned); `visible` is false before expansion 3.
   */
  getOfficeOffer(): OfficeOfferView | null {
    return this.pads.officeView();
  }
  /**
   * AP4G-C2: every holder of the market's money (balance, cash piles, the accountant's bag, the
   * vault, a running thief) and their sum. Read-only, for the cash feedback and for tests: the
   * sum changes only by sales and purchases (and a thief's escape).
   */
  getCashLedger(): CashLedgerView {
    return cashLedger(this.state);
  }
  /** New walls of a purchase: the player and every walker step out of them. */
  private afterBuild(id: UpgradeId | null): void {
    // Management can construct a processor where the player is standing.
    // Place them at its loading side instead of trapping them inside new collision geometry.
    if (!this.canWalk(this.state.player)) {
      // AP4 builds no processors: its unlock ids list a product at the stand.
      const machine =
        id !== null && !this.state.supply && MACHINES.find((entry) => entry.upgrade === id);
      const loadingSide = machine && machineLoadingSpot(this.state, machine);
      // Layout 7: a zone's new wall or stand moves the player one step aside, not to the start.
      const aside = compactLayout(this.state)
        ? nearestStandable(this.state, this.state.player, 'manager')
        : null;
      this.state.player =
        loadingSide && this.canWalk(loadingSide)
          ? loadingSide
          : (aside ?? { ...GAME_CONFIG.playerStart });
    }
    {
      const { customers, workers, security } = this.state;
      for (const actor of [
        ...customers,
        ...[security.thief, security.police].filter(
          (entry): entry is NonNullable<typeof entry> => entry !== null,
        ),
      ])
        repairWalk(this.state, actor);
      // Workers walk as staff: in layout 8 they may stand in the receiving room.
      for (const worker of workers) repairWalk(this.state, worker, 'staff');
      repairWalk(this.state, this.state.office.accountant, 'accountant');
    }
  }
  /**
   * Read-only department views for the UI (contract v2). AP1: the tomato stand; AP2: every
   * open department, tomato first; empty while the AP1 gate is off.
   */
  getDepartmentViews(): readonly DepartmentView[] {
    return this.departments.views();
  }
  /**
   * Validates fresh state and books through the ledger; rejected while the gate is off. `mode`
   * 10 and 'max' need the AP2 economy; AP1 sells one level at a time. AP4E BAL-05: with the
   * `quote` of a preview, buys exactly that offer or refuses with 'The offer changed'.
   */
  purchaseDepartmentUpgrade(
    id: DepartmentId,
    kind: DepartmentUpgrade,
    mode: BulkMode = 1,
    quote?: DepartmentOfferQuote,
  ): DepartmentCommandResult {
    return this.departments.purchase(id, kind, mode, quote);
  }
  /**
   * AP4E BAL-05: what one purchase button (x1, x10 or MAX) of a department upgrade would buy and
   * change, computed from the current state: cost, levels, limits, milestones, prices of every
   * product of the department, service time, sellers and stand space, before and after. Null
   * outside AP2 and AP4 markets. Read-only; the UI shows it and never computes these values.
   */
  previewDepartmentUpgrade(
    id: DepartmentId,
    kind: DepartmentUpgrade,
    mode: BulkMode = 1,
  ): DepartmentOfferPreview | null {
    return this.departments.preview(id, kind, mode);
  }
  /**
   * AP2 (AP3C): the next checkout lane for sale, or null. The game offers lanes 3 and 4 once
   * the renderer draws them (AP3C-C); the engine and the simulation bot can buy them now.
   */
  getCheckoutLaneOffer(): CheckoutLaneOffer | null {
    return this.checkout.laneOffer();
  }
  /** AP2 (AP3C): buys checkout lane 3 or 4. Its counter blocks walking from now on. */
  purchaseCheckoutLane(): ReturnType<CheckoutSystem['buyLane']> {
    const result = this.checkout.buyLane();
    if (result.ok) {
      if (!this.canWalk(this.state.player))
        this.state.player = nearestStandable(this.state, this.state.player, 'manager') ?? {
          ...GAME_CONFIG.playerStart,
        };
      for (const actor of this.state.customers) repairWalk(this.state, actor);
      for (const worker of this.state.workers) repairWalk(this.state, worker, 'staff');
    }
    return result;
  }
  /** AP2 (AP3C): every open checkout lane, lane 1 first; empty outside AP2 markets. */
  getCheckoutLaneViews(): readonly CheckoutLaneView[] {
    return this.state.ap2 ? this.checkout.laneViews() : [];
  }
  /**
   * AP2 (AP3C §4.8): demand, missed cars, bays, lanes and the limiting stage over the last
   * minute; null outside AP2 markets. Read-only: the UI and the bot may show or act on it.
   */
  getDemandView(): DemandView | null {
    return this.demand.view();
  }
  /**
   * AP2 (AP3C-C): the parking lot for the renderer: visits by bay (visit id = shopper id), the
   * last seconds' arrivals and departures with time and handover point, and drive-pasts with
   * their reason. Null outside AP2 markets. Read-only; the engine never waits for a car.
   */
  getParkingView(): ParkingView | null {
    return this.state.ap2 ? this.customers.parkingView() : null;
  }
  /**
   * AP4 (contract §8): layout 8 as the renderer draws it, with what is open now. Null outside
   * AP4 markets. Read-only. A layout-9 engine still answers it for compatibility (its lot is
   * layout 9's lot; everything else is layout 8's): draw layout 9 from getLayout9().
   */
  getAp4Layout(): Ap4LayoutView | null {
    return this.state.supply
      ? ap4LayoutView(this.state, Math.min(PARKING_BAYS, cartCapacity(this.state)))
      : null;
  }
  /**
   * AP4G-C1 (docs/AP4GC_LAYOUT9.md): layout 9 as the renderer draws it, with what is open now:
   * modules, walls, doors, counters and their spots, pallets, lanes, the 50-slot snake, lot,
   * office annex and pad places. Null unless this engine runs layout 9. Read-only.
   */
  getLayout9(): Layout9View | null {
    return this.state.supply && this.state.layoutVersion === AP4G_LAYOUT
      ? layout9View(this.state, Math.min(PARKING_BAYS, cartCapacity(this.state)))
      : null;
  }
  /** AP4: one view per listed product's pallet; empty outside AP4 markets. */
  getPalletViews(): readonly PalletView[] {
    return this.supply.palletViews();
  }
  /** AP4: the delivery stream; null outside AP4 markets. */
  getDeliveryView(): DeliveryView | null {
    return this.state.supply ? this.supply.deliveryView() : null;
  }
  /**
   * AP4E BAL-01: every shopper's patience (budget, use, warning) for a small cue in the world;
   * null outside AP4 markets. Read-only.
   */
  getPatienceView(): PatienceView | null {
    return this.patience.view();
  }
  /** Income per minute of booked sales (IncomeMeter.ts); read-only, every economy. */
  getIncomeRate(): IncomeRateView {
    return this.economy.income.view(this.state.elapsed);
  }
  snapshot(): GameState {
    return structuredClone(this.state);
  }
  drainEvents(): GameEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }
  /** Hold progress at the trash, or at the return point in AP4. */
  get trashProgress(): number {
    if (this.state.supply) return this.supply.returnProgress;
    return Math.min(1, this.trashElapsed / GAME_CONFIG.trashHoldTime);
  }

  private canWalk(point: Vec2): boolean {
    return canStand(this.state, point, 'manager');
  }

  private updateTrash(deltaMs: number): void {
    const trash = trashPosition(this.state);
    const nearby = distance(this.state.player, trash) <= GAME_CONFIG.interactionRadius;
    if (!nearby) {
      this.trashElapsed = 0;
      this.trashUsedThisVisit = false;
      return;
    }
    if (this.trashUsedThisVisit || this.inventory.total === 0) {
      this.trashElapsed = 0;
      return;
    }
    this.trashElapsed = Math.min(GAME_CONFIG.trashHoldTime, this.trashElapsed + deltaMs);
    if (this.trashElapsed < GAME_CONFIG.trashHoldTime) return;
    const discarded = this.inventory.discardAll();
    this.trashElapsed = 0;
    this.trashUsedThisVisit = true;
    this.events.push({
      type: 'discard',
      text: `Discarded ${discarded} item${discarded === 1 ? '' : 's'}`,
      ...trash,
    });
  }

  private movePlayer(deltaMs: number, input: PlayerInput): void {
    const magnitude = Math.hypot(input.x, input.y);
    this.harvestStillMs = magnitude === 0 ? Math.min(200, this.harvestStillMs + deltaMs) : 0;
    const wantsSprint = Boolean(input.sprint) && Number.isFinite(magnitude) && magnitude > 0;
    this.state.sprinting =
      wantsSprint && !this.state.sprintExhausted && this.state.sprintEnergy > 0;
    if (this.state.sprinting) {
      this.state.sprintEnergy = Math.max(
        0,
        this.state.sprintEnergy - deltaMs / sprintDuration(this.state),
      );
      if (!this.state.sprintEnergy) this.state.sprintExhausted = true;
    } else {
      this.state.sprintEnergy = Math.min(
        1,
        this.state.sprintEnergy + deltaMs / GAME_CONFIG.sprintRecovery,
      );
      if (!wantsSprint && this.state.sprintEnergy >= 0.35) this.state.sprintExhausted = false;
    }
    if (!Number.isFinite(magnitude) || magnitude === 0) return;
    const scale =
      (GAME_CONFIG.playerSpeed *
        this.state.walkSpeed *
        (this.state.sprinting ? GAME_CONFIG.sprintMultiplier : 1) *
        deltaMs) /
      1000 /
      Math.max(1, magnitude);
    const bounds = GAME_CONFIG.bounds;
    const x = Math.min(
      GAME_CONFIG.areaBounds[this.state.upgrades.expansion],
      Math.max(bounds.left, this.state.player.x + input.x * scale),
    );
    const y = Math.min(bounds.bottom, Math.max(bounds.top, this.state.player.y + input.y * scale));
    if (
      this.canWalk({ x, y: this.state.player.y }) &&
      clearMovement(this.state, this.state.player, { x, y: this.state.player.y }, 'manager')
    )
      this.state.player.x = x;
    if (
      this.canWalk({ x: this.state.player.x, y }) &&
      clearMovement(this.state, this.state.player, { x: this.state.player.x, y }, 'manager')
    )
      this.state.player.y = y;
  }

  private harvestPlot(
    product: ProductDefinition,
    plotIndex: number,
    position: Vec2,
    walked: boolean,
  ): BlockedInteraction | null {
    const plot = this.state.farms[product.id].plots[plotIndex];
    this.state.tutorialStep = Math.max(this.state.tutorialStep, 1);
    const amount =
      this.inventory.room > 0 &&
      plot.ready > 0 &&
      (walked || this.harvestElapsed >= GAME_CONFIG.harvestInterval)
        ? this.inventory.harvest(product.id, walked ? plot.ready : 1, plotIndex)
        : 0;
    if (amount > 0) {
      this.harvestElapsed = 0;
      this.state.tutorialStep = Math.max(this.state.tutorialStep, 2);
      this.state.career.firstActions.harvest ??= this.state.elapsed;
      const event: GameEvent = { type: 'harvest', text: `+${amount} ${product.name}`, ...position };
      if (walked)
        event.walkHarvest = { product: product.id, plotIndex, amount, remaining: plot.ready };
      else event.handoff = { actor: 'player', product: product.id, action: 'take' };
      this.events.push(event);
    }
    return this.inventory.room === 0 && plot.ready > 0
      ? {
          type: 'notice',
          text: 'Basket full — stock a shelf',
          ...position,
          zone: `farm:${product.id}`,
        }
      : null;
  }

  private interact(deltaMs: number, travel: PlayerTravel | null): void {
    let blocked: BlockedInteraction | null = null;
    this.harvestElapsed = Math.min(GAME_CONFIG.harvestInterval, this.harvestElapsed + deltaMs);
    this.stockElapsed = Math.min(GAME_CONFIG.stockInterval, this.stockElapsed + deltaMs);
    this.machineElapsed = Math.min(GAME_CONFIG.harvestInterval, this.machineElapsed + deltaMs);
    // AP4: pallets and the return point replace fields, machines and the trash.
    const ap4 = Boolean(this.state.supply);
    if (ap4) blocked = this.supply.interactPlayer(deltaMs, this.harvestStillMs);
    else this.updateTrash(deltaMs);
    for (const product of PRODUCTS) {
      if (!this.state.unlockedProducts.includes(product.id)) continue;
      const walking = !ap4 && travel && walkThroughCrop(product.id) ? travel : null;
      if (!ap4 && (walking || this.harvestStillMs >= 200)) {
        const count = plotCount(this.state, product.id);
        for (let index = 0; index < count; index++) {
          const position = plotAt(this.state, product.id, index);
          const inReach = walking
            ? crossedCrop(product.id, position, walking.from, walking.to)
            : distance(this.state.player, position) <= 55;
          if (!inReach) continue;
          blocked = this.harvestPlot(product, index, position, Boolean(walking)) ?? blocked;
          if (!walking) break;
        }
      }
      const shelf = shelfPosition(this.state, product);
      // Layout 9: reach is measured from a point in front of the section (layout9StockAnchor).
      const reach = stockReachAnchor(this.state, product);
      if (
        distance(this.state.player, reach) <= GAME_CONFIG.interactionRadius &&
        this.stockElapsed >= GAME_CONFIG.stockInterval &&
        this.inventory.stock(product.id)
      ) {
        this.stockElapsed = 0;
        this.state.tutorialStep = Math.max(this.state.tutorialStep, 3);
        this.state.career.firstActions.stock ??= this.state.elapsed;
        this.state.career.cashierStockLesson = false;
        this.events.push({
          type: 'stock',
          text: `+1 ${product.name}`,
          ...shelf,
          handoff: {
            actor: 'player',
            product: product.id,
            action: 'place',
            ...(ap4 ? { kind: 'stock', amount: 1, station: { ...shelf } } : {}),
          },
        });
      }
      if (
        distance(this.state.player, reach) <= GAME_CONFIG.interactionRadius &&
        this.state.inventory[product.id] > 0 &&
        this.state.shelves[product.id] >= this.state.shelfCapacities[product.id]
      ) {
        blocked = {
          type: 'notice',
          text: `${product.name} shelf full`,
          ...shelf,
          zone: `shelf:${product.id}`,
        };
      }
    }
    if (!ap4 && this.machineElapsed >= GAME_CONFIG.harvestInterval) {
      for (const machine of MACHINES) {
        const position = machinePosition(this.state, machine);
        if (
          !this.machines.isUnlocked(machine.id) ||
          distance(this.state.player, position) > GAME_CONFIG.interactionRadius
        )
          continue;
        const supplied = this.machines.supply(machine.id, this.state.inventory, 1);
        const collected = this.machines.collect(
          machine.id,
          this.state.inventory,
          this.state.inventoryCapacity,
          1,
        );
        if (supplied || collected) {
          this.machineElapsed = 0;
          this.events.push({
            type: 'stock',
            text: collected ? `+${collected} ${productById(machine.output)!.name}` : 'Input loaded',
            handoff: {
              actor: 'player',
              product: collected ? machine.output : machine.input,
              action: collected ? 'take' : 'place',
            },
            ...position,
          });
        }
      }
    }
    if (
      blocked &&
      (blocked.zone !== this.lastBlockedZone || this.state.elapsed >= this.nextBlockedNotice)
    ) {
      this.events.push({ type: blocked.type, text: blocked.text, x: blocked.x, y: blocked.y });
      this.nextBlockedNotice = this.state.elapsed + 3000;
    }
    this.lastBlockedZone = blocked?.zone ?? null;
  }

  update(deltaMs: number, input: PlayerInput = { x: 0, y: 0 }): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    // Bound catch-up after a suspended tab; tiny substeps prevent obstacle tunneling.
    let remaining = Math.min(deltaMs, 1000);
    while (remaining > 0) {
      const step = Math.min(50, remaining);
      this.state.elapsed += step;
      const from = { ...this.state.player };
      this.movePlayer(step, input);
      const to = this.state.player;
      const travel = from.x !== to.x || from.y !== to.y ? { from, to: { ...to } } : null;
      this.cashCollection.update(step);
      this.pads.update(step);
      if (this.state.supply) this.supply.update(step);
      else this.farming.update(step);
      this.interact(step, travel);
      this.customers.update(step);
      this.departments.update(step);
      this.checkout.update(step);
      this.patience.update(step);
      if (this.state.supply) this.logistics.update(step);
      else {
        this.machines.update(step);
        this.workers.update(step);
      }
      this.progression.update(step);
      this.office.update(step);
      this.driveThrough.update(step);
      this.rush.update(step);
      if (!this.securityProtected) this.security.update(step);
      this.demand.update(step);
      remaining -= step;
    }
  }
}
