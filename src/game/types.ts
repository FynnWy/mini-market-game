import type { ControlBindings } from './data/movement';
import type {
  DepartmentId,
  DepartmentUpgrade,
  DepartmentsState,
  EngineFeatures,
} from './data/departments';
import type { Ap2State, BulkMode } from './data/departmentEconomy';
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
  task: 'idle' | 'harvest' | 'stock' | 'supply' | 'collect';
  product: ProductId | null;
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
export interface GameState {
  /** 2: Flight Edition and AP1 markets. 3: AP2 markets (department economy). */
  version: 2 | 3;
  /** Version 3 only: the market runs the AP2 department economy. */
  economy?: 'ap2';
  /** Version 3 only: curve revision the market was last saved with (ECONOMY_REVISION). */
  economyRevision?: number;
  /** 6: Flight Edition and AP1C map. 7: AP1 compact growth map (see data/layout.ts). */
  layoutVersion: 6 | 7;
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
  /** AP2 markets only: department levels and in-flight services per stand. */
  ap2?: Ap2State;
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
  cashPickup?:
    | { amount: number; source: 'register'; cashPoint: CashPointId }
    | { amount: number; source: 'vault' };
  handoff?: {
    actor: 'player' | number;
    product: ProductId;
    action: 'take' | 'place';
    station?: Vec2;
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
}
