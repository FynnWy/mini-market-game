import { createOfficeState } from '../data/office';
import { AP1_ENGAGEMENT, createDepartments } from '../data/departments';
import { ECONOMY_REVISION, createAp2State } from '../data/departmentEconomy';
import { AP3C_CURVES } from '../data/demandEconomy';
import {
  restoreAp2Levels,
  restoreAp2Services,
  restoreDepartmentLevels,
  restoreDepartmentServices,
} from './DepartmentSystem';
import { restoreOffice } from './OfficeSystem';
import { DEFAULT_BINDINGS, WALK_SPEED, clampWalkSpeed, validateBindings } from '../data/movement';
import { GAME_CONFIG } from '../data/gameConfig';
import { CAMERA_ZOOM, clampCameraZoom } from '../data/cameraConfig';
import { PRODUCTS, emptyItems, plotCount } from '../data/products';
import { MACHINES } from '../data/machines';
import { CASH_POINTS, cashPointOpen } from '../data/cashPoints';
import { UPGRADES, checkoutDuration, upgradeById, upgradePrerequisitesMet } from '../data/upgrades';
import type {
  Ap4Conversion,
  Ap4GoodsMove,
  Ap4LevelCredit,
  MachineId,
  ProductId,
  CustomerData,
  CustomerState,
  DriveThroughOrder,
  DriveThroughState,
  GameState,
  ItemCounts,
  SaveRepository,
  Vec2,
  UpgradeId,
  WorkerData,
  CashPointId,
  ThiefPhase,
} from '../types';
import { applyUpgradeEffects } from './UpgradeSystem';
import { RUSH } from './RushHourSystem';
import { CUSTOMER_PATIENCE_MS, patienceLimit } from './PatienceSystem';
import { LAYOUT_VERSION } from '../data/worldLayout';
import {
  AP4G_LAYOUT,
  COMPACT_LAYOUT,
  FLIGHT_LAYOUT,
  PARKING_BAYS,
  helperHome,
  helperHubPosition,
  openCheckoutLanes,
  supermarketLayout,
} from '../data/layout';
import { AP4_LAYOUT, ap4UpgradeLimit } from '../data/ap4Layout';
import { createSupplyState, palletCapacity } from '../data/supplyEconomy';
import { migrateLayout } from './migrateLayout';
import { createCareer, REGULARS } from '../data/career';
import { importAp2Market } from './Ap4Import';
import { validateCareer, workerPriority } from './validateCareer';
import { cashLedger } from '../data/cashLedger';
import {
  layout9MigrationProblems,
  migrateToLayout9,
  layout8RollbackProblems,
  preLayout9Intact,
  preLayout9Meta,
  readPreLayout9Meta,
  rollbackToLayout8,
  stateDifferences,
  type PreLayout9Meta,
} from './Layout9Migration';

/**
 * Which saves a SaveSystem and validateSave accept: Flight/AP1 (versions 1–2), AP2 (3) or
 * AP4 (4).
 */
export type SaveEconomy = 'flight' | 'ap2' | 'ap4';
/** The layout of the AP4 saves a build reads and writes: 8, or 9 in a layout-9 build (AP4G-C3). */
export type Ap4SaveLayout = typeof AP4_LAYOUT | typeof AP4G_LAYOUT;
/**
 * The AP4 test build's storage key (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §7.1), with `.backup`,
 * `.recovery` and `.import-source` beside it. The AP4 test build uses this key exclusively.
 */
export const AP4_SAVE_KEY = 'mini-market-manager.save.v1.ap4';

/**
 * A new market. `'ap2'` makes an AP2 market: save version 3 with the department economy, its
 * departments at quality 1 and no Premium brand. It must run on an AP2 engine. `'ap4'` makes
 * an AP4 market: save version 4, the AP2 economy on layout 8 with central supply, no fields
 * and no machines, and a full tomato pallet. It must run on an AP4 engine.
 */
export function createInitialState(economy: SaveEconomy = 'flight'): GameState {
  const state: GameState = {
    version: 2,
    layoutVersion: LAYOUT_VERSION,
    money: 0,
    inventory: emptyItems(),
    inventoryCapacity: GAME_CONFIG.playerStartCapacity,
    shelves: emptyItems(),
    shelfCapacities: emptyItems(),
    farms: Object.fromEntries(
      PRODUCTS.map((product) => [
        product.id,
        {
          ready: product.id === 'tomato' ? 3 : 0,
          elapsed: 0,
          plots: Array.from({ length: product.maxPlots }, (_, index) => ({
            ready: index === 0 && product.id === 'tomato' ? 3 : 0,
            elapsed: 0,
          })),
        },
      ]),
    ) as GameState['farms'],
    unlockedProducts: ['tomato'],
    upgrades: Object.fromEntries(UPGRADES.map((upgrade) => [upgrade.id, 0])) as Record<
      UpgradeId,
      number
    >,
    cashier: false,
    player: { ...GAME_CONFIG.playerStart },
    customers: [],
    checkoutProgress: 0,
    secondCheckoutProgress: 0,
    cashStacks: {
      store: { amount: 0, unattendedMs: 0, collectionArmed: true },
      second: { amount: 0, unattendedMs: 0, collectionArmed: true },
      drive: { amount: 0, unattendedMs: 0, collectionArmed: true },
    },
    security: { thief: null, police: null, guardId: null, cooldownMs: 0, lost: 0, recovered: 0 },
    sprintEnergy: 1,
    sprintExhausted: false,
    sprinting: false,
    netReady: false,
    upgradeProgress: 0,
    activeUpgrade: null,
    tutorialStep: 0,
    totalEarned: 0,
    totalServed: 0,
    totalHarvested: 0,
    elapsed: 0,
    soundEnabled: true,
    effectsVolume: 0.7,
    musicVolume: 0.35,
    cameraZoom: CAMERA_ZOOM.default,
    walkSpeed: WALK_SPEED.default,
    controls: structuredClone(DEFAULT_BINDINGS),
    lowPower: false,
    safePause: false,
    career: createCareer(),
    returnedStock: emptyItems(),
    totalWalkouts: 0,
    rush: {
      remainingMs: 0,
      cooldownMs: 0,
      servedAtStart: 0,
      completed: 0,
      result: 'none',
      tier: 'gentle',
      goal: 6,
      rewardXp: 75,
    },
    machines: Object.fromEntries(
      MACHINES.map(({ id }) => [id, { input: 0, output: 0, processing: 0, elapsed: 0 }]),
    ) as GameState['machines'],
    workers: [],
    xp: 0,
    accountantElapsed: 0,
    office: createOfficeState(),
    driveThroughOrders: [],
    driveThroughSpawnElapsed: GAME_CONFIG.driveThroughSpawnInterval - 2500,
    driveThroughHandoffProgress: 0,
    driveThroughCheckoutProgress: 0,
    driveThroughServed: 0,
    departments: createDepartments(),
  };
  if (economy === 'ap2' || economy === 'ap4') {
    state.version = economy === 'ap4' ? 4 : 3;
    state.economy = economy;
    state.economyRevision = ECONOMY_REVISION;
    state.ap2 = createAp2State();
  }
  if (economy === 'ap4') {
    state.layoutVersion = AP4_LAYOUT;
    // No fields: every product is delivered (contract §4.3).
    for (const { id } of PRODUCTS) {
      state.farms[id].ready = 0;
      for (const plot of state.farms[id].plots) plot.ready = 0;
    }
    state.supply = createSupplyState();
    state.office = createOfficeState(state);
  }
  applyUpgradeEffects(state);
  // The start pallet is full, so the first sales never wait for delivery (contract §4.2).
  if (state.supply) state.supply.stock.tomato = palletCapacity(state, 'tomato');
  return state;
}

const object = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const number = (value: unknown, fallback = 0, max = Number.MAX_SAFE_INTEGER): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(max, value))
    : fallback;
const integer = (value: unknown, fallback = 0, max = Number.MAX_SAFE_INTEGER): number =>
  Math.floor(number(value, fallback, max));
const point = (value: unknown, fallback: Vec2, outside = false): Vec2 => {
  const source = object(value);
  const bounds = GAME_CONFIG.bounds;
  const coordinate = (entry: unknown, original: number, minimum: number, maximum: number) =>
    typeof entry === 'number' && Number.isFinite(entry)
      ? Math.max(minimum, Math.min(maximum, entry))
      : original;
  return {
    x: coordinate(
      source.x,
      fallback.x,
      outside ? -500 : bounds.left,
      outside ? GAME_CONFIG.width + 800 : bounds.right,
    ),
    y: coordinate(
      source.y,
      fallback.y,
      outside ? -500 : bounds.top,
      outside ? GAME_CONFIG.height + 800 : bounds.bottom,
    ),
  };
};

const UPGRADE_IDS = new Set<string>(UPGRADES.map(({ id }) => id));
const PRODUCT_IDS = new Set<string>(PRODUCTS.map(({ id }) => id));
const GOODS_SOURCES = new Set(['farm', 'machineInput', 'machineBatch', 'machineOutput']);

/**
 * AP4G-C2: an AP4 market's office annex (`GameState.officeAnnex`), or undefined for anything
 * but a whole record: a known source, a safe-integer amount paid (0 for a grant) and a time.
 */
export function restoreOfficeAnnex(value: unknown): GameState['officeAnnex'] {
  const raw = object(value);
  if (raw.source !== 'purchase' && raw.source !== 'grant') return undefined;
  if (!Number.isSafeInteger(raw.paid) || (raw.paid as number) < 0) return undefined;
  if (raw.source === 'grant' && raw.paid !== 0) return undefined;
  return { source: raw.source, paid: raw.paid as number, at: integer(raw.at) };
}

/** The one-time import summary, as written by importAp2Market; anything else is dropped. */
function restoreConversion(value: unknown): Ap4Conversion | undefined {
  const raw = object(value);
  if (raw.source !== 'ap2' || raw.creditBasis !== 'reconstructed-from-cost-function')
    return undefined;
  const levels: Ap4LevelCredit[] = (Array.isArray(raw.levels) ? raw.levels : [])
    .slice(0, UPGRADES.length)
    .map(object)
    .filter((entry) => UPGRADE_IDS.has(entry.id as string))
    .map((entry) => ({
      id: entry.id as UpgradeId,
      from: integer(entry.from),
      to: integer(entry.to),
      amount: integer(entry.amount),
    }));
  const goods: Ap4GoodsMove[] = (Array.isArray(raw.goods) ? raw.goods : [])
    .slice(0, 256)
    .map(object)
    .filter(
      (entry) =>
        GOODS_SOURCES.has(entry.from as string) && PRODUCT_IDS.has(entry.product as string),
    )
    .map((entry) => ({
      from: entry.from as Ap4GoodsMove['from'],
      ...(MACHINES.some(({ id }) => id === entry.machine)
        ? { machine: entry.machine as MachineId }
        : {}),
      product: entry.product as ProductId,
      amount: integer(entry.amount),
    }));
  return {
    source: 'ap2',
    sourceElapsed: number(raw.sourceElapsed),
    credit: integer(raw.credit),
    creditBasis: 'reconstructed-from-cost-function',
    levels,
    goods,
  };
}

/**
 * AP4 pallets. Stock may exceed capacity after a return or an import, so it is kept as saved
 * (refill pauses until it is below capacity again); only listed products hold stock.
 */
function restoreSupply(value: unknown, state: GameState): void {
  const raw = object(value);
  const supply = createSupplyState();
  const stock = object(raw.stock);
  const refill = object(raw.refill);
  for (const { id } of PRODUCTS) {
    if (!state.unlockedProducts.includes(id)) continue;
    supply.stock[id] = integer(stock[id]);
    supply.refill[id] =
      supply.stock[id] < palletCapacity(state, id) ? number(refill[id], 0, 1 - 1e-9) : 0;
  }
  supply.delivered = integer(raw.delivered);
  const conversion = restoreConversion(raw.conversion);
  if (conversion) supply.conversion = conversion;
  state.supply = supply;
}

/**
 * Is `raw` a market this economy may load or save? Flight Edition/AP1 builds take versions 1
 * and 2 without AP2 data only; the AP2 build takes only version 3 AP2 markets with their AP2
 * data, of its own or an older curve revision.
 * Each refuses the other's saves, so no market changes economy silently.
 */
export function saveMatchesEconomy(
  value: unknown,
  economy: SaveEconomy,
  layout: Ap4SaveLayout = AP4_LAYOUT,
): boolean {
  const raw = object(value);
  if (economy === 'flight')
    return (
      (raw.version === 1 || raw.version === 2) && raw.economy === undefined && raw.ap2 === undefined
    );
  // AP4 (version 4) also needs the build's layout (8, or 9 for a layout-9 build, AP4G-C3) and
  // its supply block. Any other layout is refused, never overwritten; the AP2 build refuses AP4.
  const ap4 = economy === 'ap4';
  return (
    raw.version === (ap4 ? 4 : 3) &&
    raw.economy === economy &&
    (!ap4 || (raw.layoutVersion === layout && Object.keys(object(raw.supply)).length > 0)) &&
    Object.keys(object(raw.ap2)).length > 0 &&
    typeof raw.economyRevision === 'number' &&
    Number.isSafeInteger(raw.economyRevision) &&
    raw.economyRevision >= 1 &&
    raw.economyRevision <= ECONOMY_REVISION
  );
}

/**
 * Migrate the original market without resetting funds, purchases, or unpaid baskets. With
 * `economy` 'ap2' only AP2 markets load (saveMatchesEconomy); their department levels are
 * clamped to the current curves and they play on them from now on.
 */
export function validateSave(
  value: unknown,
  economy: SaveEconomy = 'flight',
  layout: Ap4SaveLayout = AP4_LAYOUT,
): GameState | null {
  const raw = object(value);
  if (!saveMatchesEconomy(raw, economy, layout)) return null;
  const ap4 = economy === 'ap4';
  const ap2 = economy === 'ap2' || ap4;
  const state = createInitialState(economy);
  // Layout 6 and 7 saves keep their layout here; the engine moves a save to its own layout
  // once (GameEngine constructor). Older saves are moved onto layout 6 below. AP4 saves are on
  // the layout asked for (saveMatchesEconomy): 8, or 9 in a layout-9 build (AP4G-C3).
  const legacyLayout = !(
    raw.layoutVersion === FLIGHT_LAYOUT ||
    raw.layoutVersion === COMPACT_LAYOUT ||
    (ap4 && raw.layoutVersion === layout)
  );
  if (raw.layoutVersion === COMPACT_LAYOUT) state.layoutVersion = COMPACT_LAYOUT;
  if (ap4 && layout === AP4G_LAYOUT) state.layoutVersion = AP4G_LAYOUT;
  const upgrades = object(raw.upgrades);
  for (const upgrade of UPGRADES)
    state.upgrades[upgrade.id] = integer(
      upgrades[upgrade.id],
      0,
      // AP4: listing ids keep level 1, retired plot ids none (contract §6.1).
      Math.min(upgrade.maxLevel, (ap4 ? ap4UpgradeLimit(upgrade.id) : null) ?? upgrade.maxLevel),
    );
  // Before the flight edition every market owned one free chicken nest. Its first
  // purchase now opens the egg stand, so older saves keep exactly their nest count.
  if (!(Number(raw.layoutVersion) >= 6))
    state.upgrades.eggPlots = Math.min(
      upgradeById('eggPlots').maxLevel,
      state.upgrades.eggPlots + 1,
    );
  for (let pass = 0; pass < 2; pass++)
    for (const upgrade of UPGRADES)
      // Level gates apply to new purchases, never to upgrades already owned in a save.
      if (!upgradePrerequisitesMet(state, upgrade.id)) state.upgrades[upgrade.id] = 0;
  // Department levels before the shelves: a quality stage enlarges its stands. An AP2 market
  // keeps the AP1 tomato department at its defaults; it never runs there.
  if (ap2) restoreAp2Levels(raw.ap2, state);
  else restoreDepartmentLevels(raw.departments, state);
  applyUpgradeEffects(state);
  state.money = integer(raw.money);
  state.totalEarned = integer(raw.totalEarned);
  // AP2 booked sales never exceed everything earned. An AP2 test save from before the counter
  // existed has none and starts at 0: its sales goals count sales booked from now on, claimed
  // goals stay claimed, and no balance or total changes (docs/AP2A_DEPARTMENT_ECONOMY.md §9).
  if (state.ap2) state.ap2.bookedSales = integer(object(raw.ap2).bookedSales, 0, state.totalEarned);
  // AP3C (economy revision 2): lanes 3 and 4 and the demand totals. A revision-1 save has
  // neither and starts with no extra lane and zero totals (docs/AP3C_GROWING_DEMAND.md §7).
  if (state.ap2) {
    const market = object(raw.ap2);
    state.ap2.checkoutLanes = integer(market.checkoutLanes, 0, AP3C_CURVES.checkout.maxExtraLanes);
    const demand = object(market.demand);
    state.ap2.demand = { arrived: integer(demand.arrived), missed: integer(demand.missed) };
  }
  state.totalServed = integer(raw.totalServed);
  state.totalHarvested = integer(raw.totalHarvested);
  state.xp = integer(raw.xp, state.totalServed * 5);
  state.sprintEnergy = number(raw.sprintEnergy, 1, 1);
  state.sprintExhausted = raw.sprintExhausted === true;
  const savedCash = object(raw.cashStacks);
  for (const { id } of CASH_POINTS) {
    if (!cashPointOpen(state, id)) continue;
    const stored = object(savedCash[id]);
    const amount = integer(stored.amount);
    state.cashStacks[id] = {
      amount,
      unattendedMs: amount ? number(stored.unattendedMs, 0, GAME_CONFIG.thiefDelay) : 0,
      collectionArmed: stored.collectionArmed !== false,
    };
  }
  state.accountantElapsed = number(raw.accountantElapsed, 0, GAME_CONFIG.accountantInterval - 1);
  state.tutorialStep = integer(raw.tutorialStep, 0, 6);
  state.elapsed = number(raw.elapsed);
  state.player = point(raw.player, state.player);
  state.soundEnabled = typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : true;
  state.effectsVolume = number(raw.effectsVolume, 0.7, 1);
  state.musicVolume = number(raw.musicVolume, 0.35, 1);
  state.cameraZoom = clampCameraZoom(raw.cameraZoom);
  state.walkSpeed = clampWalkSpeed(raw.walkSpeed);
  state.controls = validateBindings(raw.controls);
  state.lowPower = raw.lowPower === true;
  state.safePause = raw.safePause === true;
  state.totalWalkouts = integer(raw.totalWalkouts);
  const rush = object(raw.rush);
  state.rush = {
    remainingMs: number(rush.remainingMs, 0, RUSH.duration),
    cooldownMs: number(rush.cooldownMs, 0, RUSH.cooldown),
    servedAtStart: integer(rush.servedAtStart, state.totalServed, state.totalServed),
    completed: integer(rush.completed, 0, integer(rush.goal, RUSH.goal, 20)),
    result: rush.result === 'won' || rush.result === 'missed' ? rush.result : 'none',
    tier: rush.tier === 'busy' || rush.tier === 'festival' ? rush.tier : 'gentle',
    goal: Math.max(1, integer(rush.goal, rush.remainingMs ? RUSH.goal : 6, 20)),
    rewardXp: integer(rush.rewardXp, rush.remainingMs ? RUSH.xp : 75, 250),
  };
  if (state.rush.result !== 'none' || state.rush.cooldownMs) state.rush.remainingMs = 0;
  const returns = object(raw.returnedStock);
  for (const { id } of PRODUCTS)
    state.returnedStock[id] = state.unlockedProducts.includes(id) ? integer(returns[id]) : 0;
  let inventoryRoom = state.inventoryCapacity;
  const inventory = object(raw.inventory);
  const shelves = object(raw.shelves);
  const farms = object(raw.farms);
  for (const product of PRODUCTS) {
    const unlocked = state.unlockedProducts.includes(product.id);
    state.inventory[product.id] = unlocked ? integer(inventory[product.id], 0, inventoryRoom) : 0;
    inventoryRoom -= state.inventory[product.id];
    state.shelves[product.id] = unlocked
      ? integer(shelves[product.id], 0, state.shelfCapacities[product.id])
      : 0;
    const farm = object(farms[product.id]);
    // AP4 markets have no fields; their goods are on the pallets.
    const owned = ap4 ? 0 : plotCount(state, product.id);
    const plots = Array.from({ length: product.maxPlots }, (_, index) => {
      const original = Array.isArray(farm.plots)
        ? object(farm.plots[index])
        : index === 0
          ? farm
          : {};
      return {
        ready: index < owned ? integer(original.ready, 0, GAME_CONFIG.farmCapacity) : 0,
        elapsed: index < owned ? number(original.elapsed, 0, product.productionTime - 1) : 0,
      };
    });
    state.farms[product.id] = {
      plots,
      ready: plots.reduce((sum, plot) => sum + plot.ready, 0),
      elapsed: plots[0]?.elapsed ?? 0,
    };
  }
  const rawMachines = object(raw.machines);
  for (const machine of MACHINES) {
    // AP4 markets build no processors: their unlock ids only list the output.
    if (ap4 || state.upgrades[machine.upgrade] < 1) continue;
    const stored = object(rawMachines[machine.id]);
    const output = integer(stored.output, 0, machine.bufferCapacity);
    const processing = integer(
      stored.processing,
      0,
      Math.min(state.upgrades[machine.upgrade] * 2, machine.bufferCapacity - output),
    );
    state.machines[machine.id] = {
      input: integer(stored.input, 0, machine.bufferCapacity),
      output,
      processing,
      // Frame deltas can leave a legitimate fractional millisecond just below
      // completion; preserve it exactly so saving never changes a live batch.
      elapsed: processing ? number(stored.elapsed, 0, machine.batchMs) : 0,
    };
  }
  const rawWorkers = Array.isArray(raw.workers) ? raw.workers : [];
  // The AP1 gate is an engine option, not part of the save: keep what an AP1 helper carried.
  const workerCapacity =
    GAME_CONFIG.helperCapacities[state.upgrades.helperCapacity] +
    AP1_ENGAGEMENT.helperExtraCapacity;
  state.workers = Array.from({ length: state.upgrades.helpers }, (_, index): WorkerData => {
    const id = index + 1;
    const original = object(rawWorkers.find((entry) => object(entry).id === id));
    const hub = helperHubPosition(state);
    const position = point(
      original,
      supermarketLayout(state) ? helperHome(state, id) : { x: hub.x + index * 25, y: hub.y },
    );
    const basket = emptyItems();
    const storedBasket = object(original.basket);
    let room = workerCapacity;
    for (const product of PRODUCTS) {
      basket[product.id] = state.unlockedProducts.includes(product.id)
        ? integer(storedBasket[product.id], 0, room)
        : 0;
      room -= basket[product.id];
    }
    // Replan jobs on load, but never discard the goods a helper is carrying.
    return {
      id,
      ...position,
      basket,
      task: 'idle',
      product: null,
      target: { ...position },
      path: [],
      actionElapsed: 0,
      priority: workerPriority(original.priority, state),
    };
  });
  if (ap4) restoreSupply(raw.supply, state);
  const states: CustomerState[] = [
    'ENTERING',
    'MOVING_TO_SHELF',
    'WAITING_FOR_PRODUCT',
    'MOVING_TO_CHECKOUT',
    'QUEUEING',
    'PAYING',
    'MOVING_TO_SECOND_CHECKOUT',
    'SECOND_QUEUEING',
    'SECOND_PAYING',
    'LEAVING',
  ];
  const ids = new Set<number>();
  if (Array.isArray(raw.customers)) {
    for (const value of raw.customers.slice(0, GAME_CONFIG.customerMax)) {
      const customer = object(value);
      const product = PRODUCTS.find(
        (entry) => entry.id === customer.targetProduct && state.unlockedProducts.includes(entry.id),
      );
      const id = integer(customer.id);
      if (!product || id < 1 || ids.has(id) || !states.includes(customer.state as CustomerState))
        continue;
      ids.add(id);
      const basket: ItemCounts = emptyItems();
      const rawBasket = object(customer.basket);
      // AP2 baskets hold up to 12 items since AP3C; Flight Edition and AP1 keep 6.
      const basketCapacity = Math.max(
        2,
        integer(customer.basketCapacity, 2, ap2 ? AP3C_CURVES.basket.maxItems : 6),
      );
      let basketRoom = basketCapacity;
      for (const item of PRODUCTS) {
        basket[item.id] = state.unlockedProducts.includes(item.id)
          ? integer(rawBasket[item.id], 0, basketRoom)
          : 0;
        basketRoom -= basket[item.id];
      }
      const restored: CustomerData = {
        id,
        ...point(
          customer,
          customer.state === 'ENTERING' ? GAME_CONFIG.customerSpawn : GAME_CONFIG.entrance,
          true,
        ),
        state: customer.state as CustomerState,
        targetProduct: product.id,
        targetQuantity: Math.max(
          1,
          integer(customer.targetQuantity, id % 2 === 0 ? 2 : 1, basketCapacity),
        ),
        ...(customer.basketCapacity !== undefined ? { basketCapacity } : {}),
        ...(REGULARS.some((r) => r.id === customer.regularId)
          ? { regularId: String(customer.regularId) }
          : {}),
        basket,
        color: integer(customer.color, 0x6296d1, 0xffffff),
        waitTime: number(customer.waitTime, 0, 60000),
        ...(customer.patienceElapsed !== undefined
          ? { patienceElapsed: number(customer.patienceElapsed, 0, CUSTOMER_PATIENCE_MS) }
          : {}),
        ...(customer.unhappy === true ? { unhappy: true } : {}),
        ...(customer.checkoutWaitElapsed !== undefined
          ? { checkoutWaitElapsed: number(customer.checkoutWaitElapsed, 0, CUSTOMER_PATIENCE_MS) }
          : {}),
        // AP4E: patience used per budget this visit, within today's budgets.
        ...(ap4 && customer.waited !== undefined
          ? {
              waited: {
                stand: number(object(customer.waited).stand, 0, patienceLimit('stand')),
                checkout: number(object(customer.waited).checkout, 0, patienceLimit('checkout')),
              },
            }
          : {}),
        path: Array.isArray(customer.path)
          ? customer.path.slice(0, 64).map((entry) => point(entry, GAME_CONFIG.entrance, true))
          : [],
      };
      if (
        typeof customer.queueOrder === 'number' &&
        Number.isSafeInteger(customer.queueOrder) &&
        customer.queueOrder > 0
      )
        restored.queueOrder = customer.queueOrder;
      // AP3C: a visitor keeps its bay (unless another visitor holds it) and its lane while that
      // lane is open; a closed lane's shopper falls back to lane 2 or the snake below.
      if (ap2) {
        const bay = customer.bay;
        if (
          typeof bay === 'number' &&
          Number.isSafeInteger(bay) &&
          bay >= 0 &&
          bay < PARKING_BAYS &&
          !state.customers.some((other) => other.bay === bay)
        )
          restored.bay = bay;
        const lane = customer.lane;
        if (
          typeof lane === 'number' &&
          openCheckoutLanes(state).some((open) => open.id === lane && lane > 2)
        )
          restored.lane = lane;
      }
      // A leaving shopper has already paid. Never let its old basket pay twice.
      if (restored.state === 'LEAVING') restored.basket = emptyItems();
      if (
        ['MOVING_TO_SECOND_CHECKOUT', 'SECOND_QUEUEING', 'SECOND_PAYING'].includes(
          restored.state,
        ) &&
        !state.upgrades.secondCashier
      ) {
        restored.state = 'MOVING_TO_CHECKOUT';
        restored.path = [];
      }
      if (
        [
          'QUEUEING',
          'PAYING',
          'MOVING_TO_CHECKOUT',
          'SECOND_QUEUEING',
          'SECOND_PAYING',
          'MOVING_TO_SECOND_CHECKOUT',
        ].includes(restored.state) &&
        basketRoom === basketCapacity
      ) {
        restored.state = 'MOVING_TO_SHELF';
        restored.path = [];
      }
      state.customers.push(restored);
    }
  }
  if (ap2) {
    // A visitor without a bay (a revision-1 save) takes the nearest free one.
    const used = new Set(state.customers.map((customer) => customer.bay));
    let free = 0;
    for (const customer of state.customers) {
      if (customer.bay !== undefined) continue;
      while (used.has(free)) free++;
      if (free >= PARKING_BAYS) break;
      customer.bay = free;
      used.add(free);
    }
  }
  if (ap2) restoreAp2Services(raw.ap2, state);
  else restoreDepartmentServices(raw.departments, state);
  state.checkoutProgress = state.customers.some((customer) => customer.state === 'PAYING')
    ? number(raw.checkoutProgress, 0, checkoutDuration(state) - 1)
    : 0;
  // Lane 2's progress belongs to a shopper paying at lane 2; lanes 3 and 4 start a fresh scan.
  state.secondCheckoutProgress = state.customers.some(
    (customer) => customer.state === 'SECOND_PAYING' && (customer.lane ?? 2) === 2,
  )
    ? number(raw.secondCheckoutProgress, 0, checkoutDuration(state) - 1)
    : 0;
  state.driveThroughServed = integer(raw.driveThroughServed);
  state.driveThroughSpawnElapsed = number(
    raw.driveThroughSpawnElapsed,
    GAME_CONFIG.driveThroughSpawnInterval - 2500,
    GAME_CONFIG.driveThroughSpawnInterval - 1,
  );
  const driveStates: DriveThroughState[] = [
    'ARRIVING',
    'WAITING_FOR_ITEMS',
    'READY_TO_PAY',
    'PAYING',
    'LEAVING',
  ];
  const driveIds = new Set<number>();
  if (state.upgrades.driveThrough > 0 && Array.isArray(raw.driveThroughOrders)) {
    for (const value of raw.driveThroughOrders.slice(0, GAME_CONFIG.driveThroughMax)) {
      const stored = object(value);
      const id = integer(stored.id);
      const driveState = stored.state as DriveThroughState;
      if (id < 1 || driveIds.has(id) || !driveStates.includes(driveState)) continue;
      driveIds.add(id);
      const requested = emptyItems();
      const delivered = emptyItems();
      const rawRequested = object(stored.requested);
      const rawDelivered = object(stored.delivered);
      let orderRoom = 4;
      let productSlots = 3;
      for (const product of PRODUCTS) {
        if (!state.unlockedProducts.includes(product.id)) continue;
        const wanted = integer(rawRequested[product.id], 0, orderRoom);
        requested[product.id] = wanted > 0 && productSlots > 0 ? wanted : 0;
        if (requested[product.id] > 0) productSlots -= 1;
        orderRoom -= requested[product.id];
        delivered[product.id] = integer(rawDelivered[product.id], 0, requested[product.id]);
      }
      if (Object.values(requested).reduce((sum, count) => sum + count, 0) === 0) continue;
      const position = point(stored, GAME_CONFIG.driveThroughVehicleSpot, true);
      const restored: DriveThroughOrder = {
        id,
        vehicle: stored.vehicle === 'bike' ? 'bike' : 'car',
        state: driveState,
        ...position,
        // Keep existing orders and deliveries when the vehicle lane is relocated.
        y: GAME_CONFIG.driveThroughVehicleSpot.y,
        color: integer(stored.color, 0xe7775e, 0xffffff),
        requested,
        delivered,
      };
      if (
        ['READY_TO_PAY', 'PAYING', 'LEAVING'].includes(restored.state) &&
        PRODUCTS.some(({ id: product }) => delivered[product] < requested[product])
      )
        restored.state = 'WAITING_FOR_ITEMS';
      state.driveThroughOrders.push(restored);
    }
  }
  const activeDriveOrder = state.driveThroughOrders.find(
    (order) =>
      ['WAITING_FOR_ITEMS', 'READY_TO_PAY', 'PAYING'].includes(order.state) &&
      (legacyLayout || order.x === GAME_CONFIG.driveThroughVehicleSpot.x),
  );
  state.driveThroughHandoffProgress =
    activeDriveOrder?.state === 'WAITING_FOR_ITEMS'
      ? number(raw.driveThroughHandoffProgress, 0, GAME_CONFIG.driveThroughHandoffTime - 1)
      : 0;
  state.driveThroughCheckoutProgress =
    activeDriveOrder && ['READY_TO_PAY', 'PAYING'].includes(activeDriveOrder.state)
      ? number(raw.driveThroughCheckoutProgress, 0, GAME_CONFIG.driveThroughCheckoutTime - 1)
      : 0;
  const savedSecurity = object(raw.security);
  state.security.cooldownMs = number(savedSecurity.cooldownMs, 0, GAME_CONFIG.thiefCooldown);
  state.security.lost = integer(savedSecurity.lost);
  state.security.recovered = integer(savedSecurity.recovered);
  const savedThief = object(savedSecurity.thief);
  const phases: ThiefPhase[] = ['APPROACHING', 'STEALING', 'FLEEING', 'CAUGHT', 'ESCORTED'];
  const target = savedThief.target as CashPointId;
  if (
    phases.includes(savedThief.phase as ThiefPhase) &&
    CASH_POINTS.some(({ id }) => id === target) &&
    cashPointOpen(state, target)
  ) {
    const phase = savedThief.phase as ThiefPhase;
    state.security.thief = {
      ...point(savedThief, GAME_CONFIG.entrance, true),
      phase,
      target,
      stolen: phase === 'FLEEING' ? integer(savedThief.stolen) : 0,
      elapsed: number(savedThief.elapsed, 0, GAME_CONFIG.thiefDelay),
      path: Array.isArray(savedThief.path)
        ? savedThief.path.slice(0, 64).map((entry) => point(entry, GAME_CONFIG.entrance, true))
        : [],
    };
    if (phase === 'CAUGHT' || phase === 'ESCORTED') {
      const police = object(savedSecurity.police);
      if (savedSecurity.police || phase === 'ESCORTED')
        state.security.police = {
          ...point(police, state.security.thief, true),
          path: Array.isArray(police.path)
            ? police.path.slice(0, 64).map((entry) => point(entry, GAME_CONFIG.entrance, true))
            : [],
        };
      const guardId = integer(savedSecurity.guardId);
      state.security.guardId =
        phase === 'CAUGHT' && state.workers.some(({ id }) => id === guardId) ? guardId : null;
    }
  }
  if (legacyLayout) migrateLayout(state);
  // AP4G-C2: an AP4 market keeps its office annex and the amount paid for it, before the office
  // stations are placed (layout 9 builds the annex only once it is owned).
  const annex = ap4 ? restoreOfficeAnnex(raw.officeAnnex) : undefined;
  if (annex) state.officeAnnex = annex;
  restoreOffice(raw.office, state);
  state.career = validateCareer(raw.career, state);
  return state;
}

export type SaveStatus = 'idle' | 'loaded' | 'saved' | 'reset' | 'invalid' | 'unavailable';

/** AP4G-C3: how a SaveSystem is built. */
export interface SaveSystemOptions {
  /**
   * AP4 only: the layout this build reads and writes. 8 (default) is today's AP4 build: it
   * refuses layout-9 saves without writing over them. 9 is the opt-in layout-9 build: it moves a
   * layout-8 save to layout 9 once on load (backup first, docs/AP4GC_SAVES.md) and writes only
   * layout 9. Run it with an engine on `{ economy: 'ap4', layout: 9 }`.
   */
  layout?: Ap4SaveLayout;
  /** Tests only: replaces the 8 → 9 move, to show that a failed validation blocks it. */
  migrate?: (state: GameState) => GameState;
}

/** AP4G-C3: what the last load of a layout-9 build did with a layout-8 save. */
export interface Layout9MigrationReport {
  /** `migrated`: backup verified, the layout-9 market is open and saves. `blocked`: nothing
   * was written; the original stays untouched and this session does not save. */
  status: 'migrated' | 'blocked';
  /** The annex was granted free, a purchased one kept, or the market does not own one. */
  annex: 'grant' | 'kept' | 'none';
  /** The byte-exact original: copied now, copied before (kept), failed, or not reached. */
  backup: 'written' | 'kept' | 'failed' | 'not-attempted';
  /** Why the migration was blocked (empty when migrated). */
  problems: string[];
}

/**
 * AP4G-C3: why an AP4 SaveSystem writes nothing at the moment (`lock`); null while it may save.
 *
 * - `unreadable`: the stored market could not be loaded (another layout, damaged, storage
 *   error). It is kept as it is; only an explicit import or restore may replace it.
 * - `migration`: the 8 → 9 move was blocked (`migration` says why), at load or because the
 *   original's copy failed its check at the first layout-9 write. The original is untouched.
 * - `stale`: the stored market changed since this session read or wrote it (another tab, or
 *   another build migrated, rolled back or restored it). Load again before saving.
 * - `replaced`: this session rolled back or restored the stored market. Load again.
 * - `uncertain`: a replacement may or may not have reached storage. Load again to see which.
 */
export type SaveLock = 'unreadable' | 'migration' | 'stale' | 'replaced' | 'uncertain';

/**
 * AP4G-C3: what a failed rollback or restore left in the main save. `unchanged`: verified as
 * before (the recovery copy may hold the text it was about to replace). `uncertain`: the main
 * save may or may not have changed; this session is locked (`uncertain`) and must load again.
 */
export type SaveWriteOutcome = 'unchanged' | 'uncertain';

/** AP4G-C3: the result of `rollbackLayout9`. */
export type Layout9RollbackResult =
  | { ok: true; refund: number; flushed: boolean }
  | {
      ok: false;
      refund: 0;
      outcome: 'unchanged';
      reason: 'not-layout9' | 'invalid' | 'locked' | 'stale' | 'flush' | 'storage';
      problems?: string[];
    }
  | { ok: false; refund: 0; outcome: 'uncertain'; reason: 'flush' | 'storage' };

/** AP4G-C3: the result of `restorePreLayout9`. */
export type PreLayout9RestoreResult =
  | { ok: true; flushed: boolean }
  | {
      ok: false;
      outcome: 'unchanged';
      reason:
        | 'unconfirmed'
        | 'missing'
        | 'damaged'
        | 'invalid-original'
        | 'locked'
        | 'stale'
        | 'flush'
        | 'storage';
    }
  | { ok: false; outcome: 'uncertain'; reason: 'flush' | 'storage' };

/** The notice for a market that is open but not saved (already translated, export offered). */
const UNSAVED =
  'Storage is unavailable. Your current game is still open; download a backup before closing it.';

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

/**
 * The pre-layout-9 copy as a market: it must match its metadata, be a valid AP4 layout-8 save
 * and hold the time and balance the metadata recorded. Null otherwise.
 */
function preLayout9Original(text: string, meta: PreLayout9Meta | null): GameState | null {
  if (!meta || !preLayout9Intact(text, meta)) return null;
  const state = validateSave(parse(text), 'ap4', AP4_LAYOUT);
  return state && state.elapsed === meta.elapsed && state.money === meta.money ? state : null;
}

/** A write this session must not make: the stored market changed, or its original copy fails. */
class WriteRefused extends Error {
  constructor(
    readonly why: 'stale' | 'copy',
    message: string,
  ) {
    super(message);
  }
}

export class SaveSystem {
  lastError: string | null = null;
  lastWarning: string | null = null;
  status: SaveStatus = 'idle';
  /** AP4G-C3: the 8 → 9 move of the last load in a layout-9 build, or null (none needed). */
  migration: Layout9MigrationReport | null = null;
  /** AP4 saves: 8, or 9 in the opt-in layout-9 build (SaveSystemOptions.layout). */
  readonly layout: Ap4SaveLayout;
  /** Why nothing is written now (SaveLock), or null. */
  private locked: SaveLock | null = null;
  /**
   * AP4: the main save's text as this session last read it (`load`) or wrote it (`own`). Every
   * write first checks that storage still holds exactly this text. Undefined before `load()`.
   */
  private base: { text: string | null; own: boolean } | undefined;
  private readonly migrate: (state: GameState) => GameState;
  /**
   * `economy` 'ap2' makes an AP2 save system: it loads, imports and starts only AP2 markets
   * and refuses Flight/AP1 saves without touching them; the default refuses AP2 saves.
   */
  constructor(
    private readonly repository: SaveRepository,
    private readonly economy: SaveEconomy = 'flight',
    options: SaveSystemOptions = {},
  ) {
    this.layout = economy === 'ap4' && options.layout === AP4G_LAYOUT ? AP4G_LAYOUT : AP4_LAYOUT;
    this.migrate = options.migrate ?? migrateToLayout9;
  }

  /** AP4G-C3: why this SaveSystem writes nothing now, or null while it may save. */
  get lock(): SaveLock | null {
    return this.locked;
  }

  /** May `save()` write now? (It still checks the stored market at the moment of writing.) */
  get writable(): boolean {
    return this.locked === null;
  }

  private get layout9(): boolean {
    return this.layout === AP4G_LAYOUT;
  }

  /** A new market of this build (a layout-9 build starts on layout 9). */
  private fresh(): GameState {
    const state = createInitialState(this.economy);
    return this.layout9 ? migrateToLayout9(state) : state;
  }

  load(): GameState {
    this.migration = null;
    this.locked = null;
    this.base = undefined;
    try {
      const stored = this.repository.read();
      this.base = { text: stored, own: false };
      if (!stored) {
        this.status = 'idle';
        this.lastError = null;
        return this.fresh();
      }
      const raw = JSON.parse(stored) as unknown;
      // Layout-9 build: a layout-8 AP4 market moves to layout 9 here, once (AP4G-C3).
      if (this.layout9 && saveMatchesEconomy(raw, 'ap4', AP4_LAYOUT))
        return this.migrateStored(stored, raw);
      const state = validateSave(raw, this.economy, this.layout);
      if (!state)
        throw new Error('This save uses an unsupported version. A fresh market is ready.');
      this.status = 'loaded';
      this.lastError = null;
      return state;
    } catch (error) {
      this.locked = 'unreadable';
      this.status =
        error instanceof SyntaxError ||
        (error instanceof Error && error.message.includes('unsupported version'))
          ? 'invalid'
          : 'unavailable';
      this.lastError =
        error instanceof Error ? error.message : 'The saved market could not be read.';
      return this.fresh();
    }
  }

  /**
   * AP4G-C3 (contract §4): a layout-8 market opened by a layout-9 build. The move is validated
   * first (every balance, holder, good, level and total equal; only the annex grant and
   * position repair differ; the result reloads as it is), then the stored text is copied
   * byte-exact to `.pre-layout9` with its metadata and read back. Only then is the layout-9
   * market returned for saving. If anything fails, nothing is written: the original stays,
   * this session does not save (UNSAVED, export stays offered) and `migration` says why.
   */
  private migrateStored(stored: string, raw: unknown): GameState {
    const before = validateSave(raw, 'ap4', AP4_LAYOUT);
    if (!before) throw new Error('This save uses an unsupported version. A fresh market is ready.');
    const { state, problems } = this.toLayout9(before);
    const annex = before.officeAnnex ? 'kept' : state?.officeAnnex ? 'grant' : 'none';
    if (!state || problems.length) {
      this.blockMigration({ status: 'blocked', annex, backup: 'not-attempted', problems });
      return before;
    }
    let backup: 'written' | 'kept';
    try {
      backup = this.secureOriginal(stored, before);
    } catch (error) {
      this.blockMigration({
        status: 'blocked',
        annex,
        backup: 'failed',
        problems: [error instanceof Error ? error.message : 'backup failed'],
      });
      return state;
    }
    this.migration = { status: 'migrated', annex, backup, problems: [] };
    this.status = 'loaded';
    this.lastError = null;
    return state;
  }

  private blockMigration(report: Layout9MigrationReport): void {
    this.migration = report;
    this.locked = 'migration';
    this.status = 'unavailable';
    this.lastError = UNSAVED;
  }

  /**
   * A layout-8 AP4 market on layout 9, as it reloads from storage, and every problem found:
   * the move's own check (layout9MigrationProblems) and the round trip through validateSave.
   */
  private toLayout9(before: GameState): { state: GameState | null; problems: string[] } {
    try {
      const after = this.migrate(before);
      const problems = layout9MigrationProblems(before, after);
      const reloaded = validateSave(
        JSON.parse(JSON.stringify(after)) as unknown,
        'ap4',
        AP4G_LAYOUT,
      );
      if (!reloaded) return { state: null, problems: [...problems, 'does not reload on layout 9'] };
      problems.push(...stateDifferences(after, reloaded).map((entry) => `reload: ${entry}`));
      if (JSON.stringify(reloaded.officeAnnex) !== JSON.stringify(after.officeAnnex))
        problems.push('reload: officeAnnex changed');
      if (JSON.stringify(cashLedger(reloaded)) !== JSON.stringify(cashLedger(after)))
        problems.push('reload: cash ledger changed');
      return { state: reloaded, problems };
    } catch (error) {
      return { state: null, problems: [error instanceof Error ? error.message : 'move failed'] };
    }
  }

  /**
   * The byte-exact copy of a layout-8 original before the first layout-9 write over it. The
   * first time, `previous` is written to `.pre-layout9` with its metadata and both are read
   * back. An intact copy is never written again: if it holds another text (an earlier move,
   * rolled back), `previous` goes to the recovery copy instead, also read back. Throws (and has
   * written no layout-9 text) when the storage cannot hold or return the copy.
   */
  private secureOriginal(previous: string, state: GameState): 'written' | 'kept' {
    const repo = this.repository;
    if (
      !repo.readPreLayout9 ||
      !repo.writePreLayout9 ||
      !repo.readPreLayout9Meta ||
      !repo.writePreLayout9Meta
    )
      throw new Error('This storage keeps no pre-layout-9 copy.');
    const existing = repo.readPreLayout9();
    const verify = (text: string) => {
      const stored = repo.readPreLayout9!();
      if (
        stored !== text ||
        !preLayout9Intact(stored, readPreLayout9Meta(repo.readPreLayout9Meta!()))
      )
        throw new Error('The pre-layout-9 copy could not be verified.');
    };
    if (existing === null) {
      repo.writePreLayout9(previous);
      repo.writePreLayout9Meta(JSON.stringify(preLayout9Meta(previous, state)));
      verify(previous);
      return 'written';
    }
    if (!preLayout9Intact(existing, readPreLayout9Meta(repo.readPreLayout9Meta()))) {
      // A copy without valid metadata is kept; only its metadata is completed, and only if it
      // is exactly the text being replaced.
      if (existing !== previous) throw new Error('The pre-layout-9 copy is damaged.');
      repo.writePreLayout9Meta(JSON.stringify(preLayout9Meta(previous, state)));
      verify(previous);
      return 'kept';
    }
    if (existing !== previous) {
      if (!repo.backupRecovery || !repo.readRecovery)
        throw new Error('This storage keeps no recovery copy.');
      repo.backupRecovery(previous);
      if (repo.readRecovery() !== previous)
        throw new Error('The recovery copy could not be verified.');
    }
    return 'kept';
  }

  /**
   * AP4 (AP4G-C3): may this session write over `current`, the main save's text as storage holds
   * it at the moment of writing? Nothing is cached from an earlier check:
   *
   * - A session locked as stale, replaced or uncertain writes nothing.
   * - Storage must still hold the text this session last read or wrote (`base`); otherwise
   *   another session or build changed it, and this session becomes `stale`.
   * - An autosave (`explicit` false) of a session that never loaded replaces no stored market;
   *   only an explicit import or restore may (AP4G-E). Empty storage may be written.
   * - A layout-9 build replacing a layout-8 market verifies the original copy again
   *   (secureOriginal): the copy is intact and is that text, or that text is the verified
   *   recovery copy. If not, the session is blocked like a migration blocked at load
   *   (`lock` 'migration', `migration.backup` 'failed') until the next load: no hidden retry.
   * - An autosave (`explicit` false) never writes over a market of another layout.
   *
   * Throws WriteRefused before anything is written. Flight, AP1 and AP2 saves are not checked.
   */
  private guardWrite(current: string | null, explicit: boolean): void {
    if (this.economy !== 'ap4') return;
    if (this.locked === 'stale' || this.locked === 'replaced' || this.locked === 'uncertain')
      throw new WriteRefused(
        'stale',
        'This session may not write until the market is loaded again.',
      );
    if (this.base !== undefined && current !== this.base.text) {
      this.lockStale();
      throw new WriteRefused('stale', 'The stored market changed since this session read it.');
    }
    if (current === null || (this.base?.own && current === this.base.text)) return;
    if (this.base === undefined && !explicit) {
      this.lockStale();
      throw new WriteRefused('stale', 'This session has not loaded the stored market.');
    }
    const raw = parse(current);
    if (this.layout9 && saveMatchesEconomy(raw, 'ap4', AP4_LAYOUT)) {
      try {
        this.secureOriginal(current, validateSave(raw, 'ap4', AP4_LAYOUT) ?? this.fresh());
      } catch (error) {
        const problem = error instanceof Error ? error.message : 'copy failed';
        this.blockMigration({
          status: 'blocked',
          annex: this.migration?.annex ?? 'none',
          backup: 'failed',
          problems: [problem],
        });
        throw new WriteRefused('copy', problem);
      }
      return;
    }
    if (!explicit && !saveMatchesEconomy(raw, 'ap4', this.layout)) {
      this.lockStale();
      throw new WriteRefused('stale', 'The stored market is on another layout.');
    }
  }

  private lockStale(): void {
    this.locked = 'stale';
    this.status = 'unavailable';
    this.lastError = UNSAVED;
  }

  /** This session wrote `text` to the main save. */
  private wrote(text: string | null): void {
    this.base = { text, own: true };
  }

  /**
   * Writes `state` unless the original is protected or `state` is a market of the other
   * economy. A Flight/AP1 save system never writes an AP2 market and an AP2 save system never
   * writes a Flight/AP1 one: refused before anything is read, rotated or written.
   */
  save(state: GameState): boolean {
    if (this.locked) return false;
    if (!saveMatchesEconomy(state, this.economy, this.layout)) {
      this.status = 'invalid';
      this.lastError =
        this.economy === 'ap4'
          ? 'This market has no central supply; it was not saved over the supply market.'
          : this.economy === 'ap2'
            ? 'This market has no departments; it was not saved over the department market.'
            : 'This market uses departments; it was not saved over this market.';
      return false;
    }
    try {
      const previous = this.repository.read();
      this.lastWarning = null;
      this.guardWrite(previous, false);
      if (previous && this.repository.backup) {
        try {
          this.repository.backup(previous);
        } catch {
          this.lastWarning =
            'The recovery copy could not be updated. Download a backup in Settings.';
        }
      }
      const text = JSON.stringify(state);
      this.repository.write(text);
      this.wrote(text);
      this.status = 'saved';
      this.lastError = null;
      return true;
    } catch (error) {
      this.status = 'unavailable';
      this.lastError =
        error instanceof WriteRefused
          ? UNSAVED
          : error instanceof Error
            ? error.message
            : 'Your browser could not save this market.';
      return false;
    }
  }

  /**
   * Clears the main save (a new game). An AP4 session that is stale, replaced or uncertain, or
   * whose stored market changed under it, clears nothing: it would erase another session's
   * market, a rollback or a restore.
   */
  reset(): boolean {
    try {
      if (this.economy === 'ap4') this.guardWrite(this.repository.read(), true);
      this.repository.clear();
      this.locked = null;
      this.wrote(null);
      this.status = 'reset';
      this.lastError = null;
      return true;
    } catch (error) {
      this.status = 'unavailable';
      this.lastError =
        error instanceof WriteRefused
          ? UNSAVED
          : error instanceof Error
            ? error.message
            : 'Your browser could not reset the save.';
      return false;
    }
  }

  export(state: GameState): string {
    return JSON.stringify(
      {
        format: 'KurdMart-backup',
        formatVersion: 1,
        exportedAt: new Date().toISOString(),
        game: state,
      },
      null,
      2,
    );
  }

  previewImport(text: string): GameState {
    if (text.length > 2_000_000) throw new Error('Choose a KurdMart JSON backup under 2 MB.');
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      throw new Error('This file is not valid JSON. Your market has not changed.');
    }
    const envelope = object(value);
    const candidate =
      envelope.format === 'KurdMart-backup' && envelope.formatVersion === 1
        ? object(envelope.game)
        : envelope;
    const isRecord = (v: unknown) => v !== null && typeof v === 'object' && !Array.isArray(v);
    if (
      !isRecord(candidate.upgrades) ||
      !isRecord(candidate.inventory) ||
      !isRecord(candidate.farms) ||
      typeof candidate.money !== 'number' ||
      !Number.isFinite(candidate.money)
    )
      throw new Error('This is not a complete KurdMart backup. Your market has not changed.');
    // AP4: an AP2 backup is copied into a new AP4 market (explicit import, contract §7.2); its
    // conversion summary is in `supply.conversion` for the confirmation. A layout-9 build moves
    // an imported AP2 market and a layout-8 AP4 backup onto layout 9 (AP4G-C3).
    let result =
      this.economy === 'ap4' && saveMatchesEconomy(candidate, 'ap2')
        ? importAp2Market(candidate)
        : (validateSave(candidate, this.economy, this.layout) ??
          (this.layout9 ? validateSave(candidate, 'ap4', AP4_LAYOUT) : null));
    if (result && this.layout9 && result.layoutVersion === AP4_LAYOUT) {
      const moved = this.toLayout9(result);
      if (!moved.state || moved.problems.length)
        throw new Error('This backup version is not supported. Your market has not changed.');
      result = moved.state;
    }
    if (!result)
      throw new Error(
        this.economy !== 'flight' && saveMatchesEconomy(candidate, 'flight')
          ? 'This backup is from a market without departments. Your market has not changed.'
          : 'This backup version is not supported. Your market has not changed.',
      );
    return result;
  }

  restore(text: string): boolean {
    try {
      const state = this.previewImport(text);
      this.replaceWith(state, this.copiesAp2(text) ? text : null);
      return true;
    } catch (error) {
      this.lastError =
        error instanceof WriteRefused
          ? UNSAVED
          : error instanceof Error
            ? error.message
            : 'The backup could not be restored.';
      return false;
    }
  }

  /**
   * AP4 only: copy the AP2 market stored in `source` into this AP4 save (the first-run choice
   * "copy my AP2 test market", contract §7.2). `source` is only read, so the AP2 save, its
   * backup and its recovery copy stay byte-identical; the copied text is kept as this save's
   * import source. Running it again replaces the AP4 market with a fresh copy: the credit is
   * never added twice. Returns the new market, or null (lastError says why).
   */
  importFrom(source: Pick<SaveRepository, 'read'>): GameState | null {
    if (this.economy !== 'ap4') {
      this.lastError = 'Only the supply market copies another market.';
      return null;
    }
    try {
      const text = source.read();
      let state = text ? importAp2Market(JSON.parse(text) as unknown) : null;
      if (!text || !state) throw new Error('There is no department market to copy.');
      // A layout-9 build: the explicit import lands on layout 9 (contract §4, AP4G-C3).
      if (this.layout9) {
        const moved = this.toLayout9(state);
        if (!moved.state || moved.problems.length)
          throw new Error('The department market could not be copied.');
        state = moved.state;
      }
      this.replaceWith(state, text);
      return state;
    } catch (error) {
      this.lastError =
        error instanceof SyntaxError
          ? 'The department market could not be read. Nothing has changed.'
          : error instanceof WriteRefused
            ? UNSAVED
            : error instanceof Error
              ? error.message
              : 'The department market could not be copied.';
      return null;
    }
  }

  /** AP4: is this backup an AP2 market that restore copies into a new AP4 market? */
  copiesAp2(text: string): boolean {
    if (this.economy !== 'ap4') return false;
    try {
      const envelope = object(JSON.parse(text));
      return saveMatchesEconomy(
        envelope.format === 'KurdMart-backup' ? object(envelope.game) : envelope,
        'ap2',
      );
    } catch {
      return false;
    }
  }

  /**
   * Writes a whole new market, keeping the one it replaces as the recovery copy. AP4 keeps it
   * even when it could not be loaded (another layout), and checks the write first (guardWrite).
   */
  private replaceWith(state: GameState, importSource: string | null): void {
    const previous = this.repository.read();
    this.guardWrite(previous, true);
    if (previous && (this.locked === null || this.economy === 'ap4')) {
      // Keep pre-import recovery separate from rolling autosave backups.
      if (this.repository.backupRecovery) this.repository.backupRecovery(previous);
      else this.repository.backup?.(previous);
    }
    if (importSource !== null) this.repository.writeImportSource?.(importSource);
    const text = JSON.stringify(state);
    this.repository.write(text);
    this.wrote(text);
    this.locked = null;
    this.status = 'saved';
    this.lastError = null;
  }

  /**
   * Rollback and restore: replaces the main save `old` with `text`. Writes are frozen first
   * (`replaced`), so no autosave of the open game can follow. Afterwards storage is read back:
   * `written` when it holds `text`; `unchanged` when the write failed and storage verifiably
   * still holds `old` (the lock is lifted again); otherwise `uncertain`, and the session stays
   * locked until it loads again.
   */
  private replaceMain(old: string | null, text: string): 'written' | SaveWriteOutcome {
    const before = this.locked;
    this.locked = 'replaced';
    try {
      this.repository.write(text);
    } catch {
      try {
        if (this.repository.read() === old) {
          this.locked = before;
          return 'unchanged';
        }
      } catch {
        // Unknown: fall through.
      }
      return this.uncertain();
    }
    try {
      if (this.repository.read() === text) {
        this.wrote(text);
        this.status = 'saved';
        this.lastError = null;
        return 'written';
      }
    } catch {
      // Unknown: fall through.
    }
    return this.uncertain();
  }

  private uncertain(): 'uncertain' {
    this.locked = 'uncertain';
    this.base = undefined;
    this.status = 'unavailable';
    this.lastError = UNSAVED;
    return 'uncertain';
  }

  /**
   * Saves `state` (the open game) and reads it back, before a rollback or restore. `ok` when
   * storage holds it; `unchanged` when nothing was written; otherwise `uncertain` (locked).
   */
  private flush(state: GameState): 'ok' | SaveWriteOutcome {
    let before: string | null;
    try {
      before = this.repository.read();
    } catch {
      return 'unchanged';
    }
    const text = JSON.stringify(state);
    if (!this.save(state)) {
      try {
        if (this.repository.read() === before) return 'unchanged';
      } catch {
        // Unknown: fall through.
      }
      return this.uncertain();
    }
    try {
      if (this.repository.read() === text) return 'ok';
    } catch {
      // Unknown: fall through.
    }
    return this.uncertain();
  }

  /** May this session start a rollback or restore over `stored`? Null when it may. */
  private replacementRefusal(stored: string | null): 'locked' | 'stale' | null {
    if (this.locked === 'stale' || this.locked === 'replaced' || this.locked === 'uncertain')
      return 'locked';
    if (this.base !== undefined && stored !== this.base.text) {
      this.lockStale();
      return 'stale';
    }
    return null;
  }

  /**
   * AP4G-C3 (contract §4): move the stored layout-9 market back to layout 8, for the layout-8
   * build. Only on an explicit call, never automatically.
   *
   * 1. `current` (the open game, if any) is saved first and read back (`flushed`); if that
   *    fails, nothing else happens and the caller must not claim the latest progress is kept.
   * 2. Storage must still hold what this session last read or wrote (else `stale`).
   * 3. A purchased annex is refunded into the balance with exactly what was paid; a granted one
   *    refunds nothing. Everything else is validated equal (layout8RollbackProblems) and must
   *    reload on layout 8 unchanged. Nothing is written before.
   * 4. The layout-9 text is kept as the recovery copy and read back; then writes are frozen
   *    and the main save is replaced and read back (replaceMain): `uncertain` keeps the
   *    session locked; `.pre-layout9` is never touched.
   *
   * A stored market that is not on layout 9 is left alone: a second rollback, or one after a
   * reload, finds layout 8 and refunds nothing. After a rollback this SaveSystem writes
   * nothing more (`replaced`) until the next `load()`.
   */
  rollbackLayout9(current?: GameState): Layout9RollbackResult {
    const unchanged = (
      reason: 'not-layout9' | 'invalid' | 'locked' | 'stale' | 'flush' | 'storage',
      problems?: string[],
    ): Layout9RollbackResult => ({
      ok: false,
      refund: 0,
      outcome: 'unchanged',
      reason,
      ...(problems ? { problems } : {}),
    });
    const uncertain = (reason: 'flush' | 'storage'): Layout9RollbackResult => ({
      ok: false,
      refund: 0,
      outcome: 'uncertain',
      reason,
    });
    if (this.economy !== 'ap4') return unchanged('not-layout9');
    if (this.replacementRefusal(this.base?.text ?? null) === 'locked') return unchanged('locked');
    let flushed = false;
    if (current) {
      const flush = this.flush(current);
      if (flush === 'uncertain') return uncertain('flush');
      if (flush === 'unchanged') return unchanged(this.locked === 'stale' ? 'stale' : 'flush');
      flushed = true;
    }
    let stored: string | null;
    try {
      stored = this.repository.read();
    } catch {
      return unchanged('storage');
    }
    const refusal = this.replacementRefusal(stored);
    if (refusal) return unchanged(refusal);
    const raw = stored ? parse(stored) : null;
    if (!stored || !saveMatchesEconomy(raw, 'ap4', AP4G_LAYOUT)) return unchanged('not-layout9');
    const before = validateSave(raw, 'ap4', AP4G_LAYOUT);
    if (!before) return unchanged('invalid');
    let rolled: { state: GameState; refund: number };
    try {
      rolled = rollbackToLayout8(before);
    } catch (error) {
      return unchanged('invalid', [error instanceof Error ? error.message : 'rollback failed']);
    }
    const problems = layout8RollbackProblems(before, rolled.state, rolled.refund);
    const reloaded = validateSave(
      JSON.parse(JSON.stringify(rolled.state)) as unknown,
      'ap4',
      AP4_LAYOUT,
    );
    if (!reloaded) problems.push('does not reload on layout 8');
    else {
      problems.push(...stateDifferences(rolled.state, reloaded).map((entry) => `reload: ${entry}`));
      if (JSON.stringify(cashLedger(reloaded)) !== JSON.stringify(cashLedger(rolled.state)))
        problems.push('reload: cash ledger changed');
    }
    if (!reloaded || problems.length) return unchanged('invalid', problems);
    if (!this.keepRecovery(stored)) return unchanged('storage');
    const written = this.replaceMain(stored, JSON.stringify(reloaded));
    if (written === 'unchanged') return unchanged('storage');
    if (written === 'uncertain') return uncertain('storage');
    return { ok: true, refund: rolled.refund, flushed };
  }

  /** Writes `text` as the recovery copy and reads it back; false when it is not there. */
  private keepRecovery(text: string): boolean {
    const repo = this.repository;
    if (!repo.backupRecovery || !repo.readRecovery) return false;
    try {
      repo.backupRecovery(text);
      return repo.readRecovery() === text;
    } catch {
      return false;
    }
  }

  /** AP4G-C3: the pre-layout-9 original's metadata (for the restore warning), or null. */
  preLayout9Backup(): { meta: PreLayout9Meta | null; intact: boolean } | null {
    try {
      const text = this.repository.readPreLayout9?.() ?? null;
      if (text === null) return null;
      const meta = readPreLayout9Meta(this.repository.readPreLayout9Meta?.());
      return { meta, intact: preLayout9Original(text, meta) !== null };
    } catch {
      return null;
    }
  }

  /**
   * AP4G-C3 (contract §4): put the byte-exact pre-layout-9 original back as the main save. Only
   * with `confirmed === true`, after the player was warned that progress since the update is
   * lost (preLayout9Backup gives what the copy holds).
   *
   * - The copy must match its metadata and be a valid AP4 layout-8 market whose time and
   *   balance are the metadata's (`damaged`, `invalid-original`); it is never changed.
   * - `current` (the open game, if any) is saved and read back first (`flushed`).
   * - Storage must still hold what this session last read or wrote (else `stale`).
   * - The market it replaces is kept as the recovery copy first (read back); then writes are
   *   frozen and the original is written and read back (replaceMain).
   *
   * After a restore this SaveSystem writes nothing more (`replaced`) until the next `load()`.
   */
  restorePreLayout9(confirmed: boolean, current?: GameState): PreLayout9RestoreResult {
    type Reason =
      | 'unconfirmed'
      | 'missing'
      | 'damaged'
      | 'invalid-original'
      | 'locked'
      | 'stale'
      | 'flush'
      | 'storage';
    const unchanged = (reason: Reason): PreLayout9RestoreResult => ({
      ok: false,
      outcome: 'unchanged',
      reason,
    });
    if (confirmed !== true) return unchanged('unconfirmed');
    if (this.replacementRefusal(this.base?.text ?? null) === 'locked') return unchanged('locked');
    const repo = this.repository;
    let original: string | null;
    let meta: PreLayout9Meta | null;
    try {
      original = repo.readPreLayout9?.() ?? null;
      meta = readPreLayout9Meta(repo.readPreLayout9Meta?.());
    } catch {
      return unchanged('storage');
    }
    if (original === null) return unchanged('missing');
    if (!preLayout9Intact(original, meta)) return unchanged('damaged');
    if (!preLayout9Original(original, meta)) return unchanged('invalid-original');
    let flushed = false;
    if (current) {
      const flush = this.flush(current);
      if (flush === 'uncertain') return { ok: false, outcome: 'uncertain', reason: 'flush' };
      if (flush === 'unchanged') return unchanged(this.locked === 'stale' ? 'stale' : 'flush');
      flushed = true;
    }
    let stored: string | null;
    try {
      stored = repo.read();
    } catch {
      return unchanged('storage');
    }
    const refusal = this.replacementRefusal(stored);
    if (refusal) return unchanged(refusal);
    if (stored !== null && stored !== original && !this.keepRecovery(stored))
      return unchanged('storage');
    const written = this.replaceMain(stored, original);
    if (written === 'unchanged') return unchanged('storage');
    if (written === 'uncertain') return { ok: false, outcome: 'uncertain', reason: 'storage' };
    return { ok: true, flushed };
  }

  previousBackup(): string | null {
    try {
      return this.repository.readRecovery?.() ?? this.repository.readBackup?.() ?? null;
    } catch {
      return null;
    }
  }
}
