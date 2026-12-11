import type { ControlBindings } from './data/movement';
import type {
  DepartmentId,
  DepartmentUpgrade,
  DepartmentsState,
  EngineFeatures,
} from './data/departments';
import type { Ap2State, BulkMode } from './data/departmentEconomy';
import type { PatiencePhase, WaitCause } from './data/ap4Economy';
export type ProductId =
  | 'tomato'
  | 'egg'
  | 'corn'
  | 'coffee'
  | 'carrot'
  | 'milk'
  | 'tomatoPaste'
  | 'groundCoffee'
  | 'grilledCorn'
  | 'cheese'
  | 'strawberry'
  | 'wheat'
  | 'jam'
  | 'bread'
  | 'carrotJuice';
export type MachineId = 'paste' | 'coffee' | 'dairy' | 'grill' | 'kettle' | 'oven' | 'press';
export type UpgradeId =
  | 'sprint'
  | 'shelf'
  | 'inventory'
  | 'carts'
  | 'customers'
  | 'corn'
  | 'cashier'
  | 'secondCashier'
  | 'expansion'
  | 'tomatoPlots'
  | 'eggPlots'
  | 'cornPlots'
  | 'coffeePlots'
  | 'carrotPlots'
  | 'cowPlots'
  | 'pasteMachine'
  | 'coffeeMachine'
  | 'dairyMachine'
  | 'grillMachine'
  | 'strawberryBeds'
  | 'wheatPlots'
  | 'jamKettle'
  | 'breadOven'
  | 'juicePress'
  | 'machineSpeed'
  | 'helpers'
  | 'helperCapacity'
  | 'helperSpeed'
  | 'accountant'
  | 'driveThrough'
  | 'driveRunner'
  | 'driveCashier'
  | 'brand';
export interface Vec2 {
  x: number;
  y: number;
}
export interface PlayerInput extends Vec2 {
  sprint?: boolean;
}
export type CashPointId = 'store' | 'second' | 'drive';
export interface CashStack {
  amount: number;
  unattendedMs: number;
  collectionArmed: boolean;
}
export type ThiefPhase = 'APPROACHING' | 'STEALING' | 'FLEEING' | 'CAUGHT' | 'ESCORTED';
export interface ThiefData extends Vec2 {
  phase: ThiefPhase;
  target: CashPointId;
  stolen: number;
  elapsed: number;
  path: Vec2[];
}
export interface SecurityState {
  thief: ThiefData | null;
  police: (Vec2 & { path: Vec2[] }) | null;
  guardId: number | null;
  cooldownMs: number;
  lost: number;
  recovered: number;
}
export type ItemCounts = Record<ProductId, number>;
export type WorkerPriority = 'balanced' | 'shelves' | 'machines' | ProductId;
export type ShopStyle = 'classic' | 'sunflower' | 'lavender';
export interface BusinessContract {
  kind: 'produce' | 'variety' | 'drive';
  goals: ItemCounts;
  baseline: ItemCounts;
  ordersAtStart: number;
  targetOrders: number;
  rewardMoney: number;
  rewardXp: number;
}
export interface CareerState {
  version: 1;
  sold: ItemCounts;
  claimed: string[];
  contractsCompleted: number;
  contract: BusinessContract | null;
  regularVisits: Record<string, number>;
  accountantCheckpoint: number;
  cashierAwaySales: number;
  cashierStockLesson: boolean;
  pinnedGoal: string | null;
  stockTargets: ItemCounts;
  machinePolicies: Record<MachineId, 'balanced' | 'shelf-first' | 'processing-first' | 'paused'>;
  batchModes: Record<MachineId, 'quick' | 'full'>;
  style: ShopStyle;
  firstActions: Record<string, number>;
}
export interface ProductDefinition {
  id: ProductId;
  name: string;
  plural: string;
  icon: string;
  productionTime: number;
  sellingPrice: number;
  shelfCapacity: number;
  unlockCost: number;
  sprite: string;
  color: number;
  shelf: Vec2 & { facing?: 'east' | 'west' };
  farm: Vec2;
  kind: 'farm' | 'processed';
  area: number;
  maxPlots: number;
  yieldPerPlot: number;
  plotUpgrade?: UpgradeId;
  unlockUpgrade?: UpgradeId;
  buildOnPurchase?: boolean;
}
export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  description: string;
  cost: number;
  type: string;
  maxLevel: number;
  position: Vec2;
  icon: string;
  category: 'farms' | 'machines' | 'staff' | 'store';
  costGrowth: number;
  requires?: Partial<Record<UpgradeId, number>>;
  /** Purchased upgrade level → minimum player level. Omitted tiers are available from level 1. */
  playerLevels?: Record<number, number>;
  /** Lifetime fulfilled orders required for each newly purchased tier. */
  ordersRequired?: Record<number, number>;
}
export interface FarmPlotState {
  ready: number;
  elapsed: number;
}
export interface FarmState {
  ready: number;
  elapsed: number;
  plots: FarmPlotState[];
}
export interface MachineDefinition {
  id: MachineId;
  name: string;
  recipe: string;
  outputUnit: string;
  input: ProductId;
  output: ProductId;
  position: Vec2;
  upgrade: UpgradeId;
  batchMs: number;
  bufferCapacity: number;
  area: number;
}
export interface MachineState {
  input: number;
  output: number;
  processing: number;
  elapsed: number;
}
export interface WorkerData {
  id: number;
  x: number;
  y: number;
  basket: ItemCounts;
  /** AP4 markets: 'pick' at a pallet, 'stock' at a stand, 'return' to a pallet (LogisticsSystem). */
  task: 'idle' | 'harvest' | 'stock' | 'supply' | 'collect' | 'pick' | 'return';
  product: ProductId | null;
  /** AP4 'pick': the planned amount, reserved on the pallet and at the stand until picked. */
  amount?: number;
  target: Vec2;
  plotIndex?: number;
  machine?: MachineId;
  path: Vec2[];
  actionElapsed: number;
  priority?: WorkerPriority;
}
export type CustomerState =
  | 'ENTERING'
  | 'MOVING_TO_SHELF'
  | 'WAITING_FOR_PRODUCT'
  | 'MOVING_TO_CHECKOUT'
  | 'QUEUEING'
  | 'PAYING'
  | 'MOVING_TO_SECOND_CHECKOUT'
  | 'SECOND_QUEUEING'
  | 'SECOND_PAYING'
  | 'LEAVING';
export interface CustomerData {
  id: number;
  x: number;
  y: number;
  state: CustomerState;
  targetProduct: ProductId;
  targetQuantity: number;
  queueOrder?: number;
  basket: ItemCounts;
  color: number;
  waitTime: number;
  /** Only time spent waiting for stock or in a stationary checkout queue. */
  patienceElapsed?: number;
  /** Stationary checkout waiting only; shelf waits do not trigger the queue reaction. */
  checkoutWaitElapsed?: number;
  /**
   * AP4E (AP4 markets only): patience used this visit, in ms, per budget (`AP4_ECONOMY.patience`).
   * AP4 markets use these instead of `patienceElapsed`.
   */
  waited?: { stand: number; checkout: number };
  unhappy?: boolean;
  basketCapacity?: number;
  regularId?: string;
  /** AP3C (AP2 markets): the parking bay this visitor holds, 0-based (layout parkingBay). */
  bay?: number;
  /** AP3C (AP2 markets): the checkout lane (2–4) a shopper in a SECOND_* state walks to or pays at. */
  lane?: number;
  path: Vec2[];
}
export type DriveThroughState =
  'ARRIVING' | 'WAITING_FOR_ITEMS' | 'READY_TO_PAY' | 'PAYING' | 'LEAVING';
export interface DriveThroughOrder {
  id: number;
  vehicle: 'car' | 'bike';
  state: DriveThroughState;
  x: number;
  y: number;
  color: number;
  requested: ItemCounts;
  delivered: ItemCounts;
}
export type AccountantPhase =
  'DESK' | 'TO_CASH' | 'PICKUP' | 'TO_DESK' | 'PAPERWORK' | 'TO_VAULT' | 'DEPOSIT' | 'RETURNING';
export interface OfficeState {
  vault: number;
  doorOpen: number;
  collectionArmed: boolean;
  accountant: Vec2 & {
    phase: AccountantPhase;
    carrying: number;
    target: CashPointId | null;
    lastTarget: CashPointId | null;
    path: Vec2[];
    elapsed: number;
  };
}
/**
 * AP4G-C2: how a market came to own its office annex. `paid` is the amount debited for it: the
 * price at purchase, 0 for a grant. AP4G-C3's rollback refunds exactly `paid`, once.
 */
export interface OfficeAnnex {
  source: 'purchase' | 'grant';
  paid: number;
  /** Game time of the purchase or grant (`state.elapsed`, ms). */
  at: number;
}
/** One converted upgrade level range in an AP2 → AP4 import (SupplyState.conversion). */
export interface Ap4LevelCredit {
  id: UpgradeId;
  /** Level in the AP2 market, and the level the AP4 market keeps. */
  from: number;
  to: number;
  /** Money credited for the retired levels (to + 1 … from). */
  amount: number;
}
/** Goods that changed place in an AP2 → AP4 import. */
export interface Ap4GoodsMove {
  /**
   * Where they were: a farm's plots, or a processor's input, running batch (finished 1:1) or
   * output. Baskets, stands and carts keep their goods and are not listed.
   */
  from: 'farm' | 'machineInput' | 'machineBatch' | 'machineOutput';
  machine?: MachineId;
  product: ProductId;
  amount: number;
}
/**
 * The one-time conversion summary of an AP4 market made from an AP2 market (docs/AP4A §7.3).
 * Credits are reconstructed from the old cost function, level by level: a save has no purchase
 * history, so they are not the amounts actually paid.
 */
export interface Ap4Conversion {
  source: 'ap2';
  /** Elapsed game time of the source market when it was copied. */
  sourceElapsed: number;
  credit: number;
  creditBasis: 'reconstructed-from-cost-function';
  levels: Ap4LevelCredit[];
  goods: Ap4GoodsMove[];
}
/** AP4 markets only: the central receiving room's pallets (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §4). */
export interface SupplyState {
  /** Real goods on each product's pallet. Above capacity only after a return or an import. */
  stock: ItemCounts;
  /** Delivery progress toward each product's next item, in [0, 1). */
  refill: Record<ProductId, number>;
  /** Items delivered since the market became an AP4 market. */
  delivered: number;
  conversion?: Ap4Conversion;
}
export interface GameState {
  /**
   * 2: Flight Edition and AP1 markets. 3: AP2 markets (department economy). 4: AP4 markets
   * (the AP2 economy on layout 8 with central supply).
   */
  version: 2 | 3 | 4;
  /** Versions 3 and 4: the market runs the AP2 department economy; 'ap4' adds central supply. */
  economy?: 'ap2' | 'ap4';
  /** Versions 3 and 4: curve revision the market was last saved with (ECONOMY_REVISION). */
  economyRevision?: number;
  /**
   * 6: Flight Edition and AP1C map. 7: AP1 compact growth map. 8: AP4 compact supermarket
   * (see data/layout.ts and data/ap4Layout.ts). 9: AP4G production geometry (data/layout9.ts),
   * opt-in engines only until the coordinated switch.
   */
  layoutVersion: 6 | 7 | 8 | 9;
  money: number;
  inventory: ItemCounts;
  inventoryCapacity: number;
  shelves: ItemCounts;
  shelfCapacities: ItemCounts;
  farms: Record<ProductId, FarmState>;
  unlockedProducts: ProductId[];
  upgrades: Record<UpgradeId, number>;
  cashier: boolean;
  player: Vec2;
  customers: CustomerData[];
  checkoutProgress: number;
  secondCheckoutProgress: number;
  cashStacks: Record<CashPointId, CashStack>;
  security: SecurityState;
  sprintEnergy: number;
  sprintExhausted: boolean;
  sprinting: boolean;
  netReady: boolean;
  upgradeProgress: number;
  activeUpgrade: UpgradeId | null;
  tutorialStep: number;
  totalEarned: number;
  totalServed: number;
  totalHarvested: number;
  elapsed: number;
  soundEnabled: boolean;
  effectsVolume: number;
  musicVolume: number;
  cameraZoom: number;
  walkSpeed: number;
  controls: ControlBindings;
  lowPower: boolean;
  safePause: boolean;
  career: CareerState;
  returnedStock: ItemCounts;
  totalWalkouts: number;
  rush: {
    remainingMs: number;
    cooldownMs: number;
    servedAtStart: number;
    completed: number;
    result: 'none' | 'won' | 'missed';
    tier: 'gentle' | 'busy' | 'festival';
    goal: number;
    rewardXp: number;
  };
  machines: Record<MachineId, MachineState>;
  workers: WorkerData[];
  xp: number;
  accountantElapsed: number;
  office: OfficeState;
  driveThroughOrders: DriveThroughOrder[];
  driveThroughSpawnElapsed: number;
  driveThroughHandoffProgress: number;
  driveThroughCheckoutProgress: number;
  driveThroughServed: number;
  /** AP1 department levels and in-flight services. Defaults keep Flight Edition behavior. */
  departments: DepartmentsState;
  /** AP2 and AP4 markets: department levels and in-flight services per stand. */
  ap2?: Ap2State;
  /** AP4 markets only: pallets and delivery. Its presence makes the market an AP4 market. */
  supply?: SupplyState;
  /**
   * AP4G-C2: the office annex of an AP4 market on layout 9, once the market owns it (bought, or
   * granted by the AP4G-C3 migration). Absent everywhere else, so no other save changes.
   */
  officeAnnex?: OfficeAnnex;
  /** Engine feature gates, set by GameEngine options; never read from a save. */
  features?: Readonly<EngineFeatures>;
}
export interface WalkHarvestEvent {
  product: ProductId;
  plotIndex: number;
  amount: number;
  remaining: number;
}

export interface GameEvent {
  walkHarvest?: WalkHarvestEvent;
  sale?: { amount: number; cashPoint: CashPointId; stackBefore: number };
  /** Amount already debited for a successful walk-on purchase, at the event position. */
  padPurchase?: { amount: number };
  /** Committed AP1 department upgrade, on an `upgrade` event. */
  /**
   * Exactly one per successful department purchase. AP2 adds what was bought: the bulk mode,
   * the number of levels, the level before and after and the exact cost debited.
   */
  department?: {
    id: DepartmentId;
    kind: DepartmentUpgrade;
    oldStage: number;
    newStage: number;
    mode?: BulkMode;
    levels?: number;
    fromLevel?: number;
    toLevel?: number;
    cost?: number;
  };
  /**
   * AP2: exactly one per purchase that crossed at least one milestone, right after that
   * purchase's `department` event. `milestones` lists every quality milestone crossed, in order.
   */
  departmentMilestone?: {
    id: DepartmentId;
    oldStage: number;
    newStage: number;
    milestones: readonly number[];
  };
  /**
   * AP4E: on the notice of a shopper who walked out of an AP4 market: who, which budget ran out,
   * why it waited at that moment and how long it waited in that phase (ms). Its goods went back to
   * the stands; nothing was booked.
   */
  walkout?: { customerId: number; phase: PatiencePhase; cause: WaitCause; waitedMs: number };
  cashPickup?:
    | { amount: number; source: 'register'; cashPoint: CashPointId }
    | { amount: number; source: 'vault' };
  handoff?: {
    actor: 'player' | number;
    product: ProductId;
    action: 'take' | 'place';
    station?: Vec2;
    /**
     * AP4: 'pick' (take from a pallet) and 'return' (place on a pallet) at a pallet place, with
     * the amount moved; 'stock' at a stand. Other markets leave it out.
     */
    kind?: 'pick' | 'return' | 'stock';
    amount?: number;
  };
  type: 'harvest' | 'stock' | 'money' | 'upgrade' | 'notice' | 'checkout' | 'discard';
  text: string;
  x: number;
  y: number;
}
export interface SaveRepository {
  read(): string | null;
  write(value: string): void;
  clear(): void;
  backup?(value: string): void;
  readBackup?(): string | null;
  backupRecovery?(value: string): void;
  readRecovery?(): string | null;
  /** AP4: the AP2 market an AP4 market was copied from, kept as it was for rollback. */
  writeImportSource?(value: string): void;
  readImportSource?(): string | null;
  /**
   * AP4G-C3: the byte-exact layout-8 original, copied once before the first layout-9 write
   * (`<key>.pre-layout9`), and its metadata (`<key>.pre-layout9.meta`). A layout-9 build
   * without them never migrates (Layout9Migration.preLayout9Storage provides them).
   */
  readPreLayout9?(): string | null;
  writePreLayout9?(value: string): void;
  readPreLayout9Meta?(): string | null;
  writePreLayout9Meta?(value: string): void;
}
