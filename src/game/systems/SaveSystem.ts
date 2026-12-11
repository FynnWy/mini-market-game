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

/**
 * Which saves a SaveSystem and validateSave accept: Flight/AP1 (versions 1–2), AP2 (3) or
 * AP4 (4).
 */
export type SaveEconomy = 'flight' | 'ap2' | 'ap4';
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
export function saveMatchesEconomy(value: unknown, economy: SaveEconomy): boolean {
  const raw = object(value);
  if (economy === 'flight')
    return (
      (raw.version === 1 || raw.version === 2) && raw.economy === undefined && raw.ap2 === undefined
    );
  // AP4 (version 4) also needs layout 8 and its supply block; the AP2 build refuses it.
  const ap4 = economy === 'ap4';
  return (
    raw.version === (ap4 ? 4 : 3) &&
    raw.economy === economy &&
    (!ap4 || (raw.layoutVersion === AP4_LAYOUT && Object.keys(object(raw.supply)).length > 0)) &&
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
export function validateSave(value: unknown, economy: SaveEconomy = 'flight'): GameState | null {
  const raw = object(value);
  if (!saveMatchesEconomy(raw, economy)) return null;
  const ap4 = economy === 'ap4';
  const ap2 = economy === 'ap2' || ap4;
  const state = createInitialState(economy);
  // Layout 6 and 7 saves keep their layout here; the engine moves a save to its own layout
  // once (GameEngine constructor). Older saves are moved onto layout 6 below. AP4 saves are
  // always on layout 8 (saveMatchesEconomy).
  const legacyLayout = !(
    raw.layoutVersion === FLIGHT_LAYOUT ||
    raw.layoutVersion === COMPACT_LAYOUT ||
    (ap4 && raw.layoutVersion === AP4_LAYOUT)
  );
  if (raw.layoutVersion === COMPACT_LAYOUT) state.layoutVersion = COMPACT_LAYOUT;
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

export class SaveSystem {
  lastError: string | null = null;
  lastWarning: string | null = null;
  status: SaveStatus = 'idle';
  private protectOriginal = false;
  /**
   * `economy` 'ap2' makes an AP2 save system: it loads, imports and starts only AP2 markets
   * and refuses Flight/AP1 saves without touching them; the default refuses AP2 saves.
   */
  constructor(
    private readonly repository: SaveRepository,
    private readonly economy: SaveEconomy = 'flight',
  ) {}

  load(): GameState {
    try {
      const stored = this.repository.read();
      if (!stored) {
        this.protectOriginal = false;
        this.status = 'idle';
        this.lastError = null;
        return createInitialState(this.economy);
      }
      const state = validateSave(JSON.parse(stored) as unknown, this.economy);
      if (!state)
        throw new Error('This save uses an unsupported version. A fresh market is ready.');
      this.status = 'loaded';
      this.protectOriginal = false;
      this.lastError = null;
      return state;
    } catch (error) {
      this.protectOriginal = true;
      this.status =
        error instanceof SyntaxError ||
        (error instanceof Error && error.message.includes('unsupported version'))
          ? 'invalid'
          : 'unavailable';
      this.lastError =
        error instanceof Error ? error.message : 'The saved market could not be read.';
      return createInitialState(this.economy);
    }
  }

  /**
   * Writes `state` unless the original is protected or `state` is a market of the other
   * economy. A Flight/AP1 save system never writes an AP2 market and an AP2 save system never
   * writes a Flight/AP1 one: refused before anything is read, rotated or written.
   */
  save(state: GameState): boolean {
    if (this.protectOriginal) return false;
    if (!saveMatchesEconomy(state, this.economy)) {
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
      if (previous && this.repository.backup) {
        try {
          this.repository.backup(previous);
        } catch {
          this.lastWarning =
            'The recovery copy could not be updated. Download a backup in Settings.';
        }
      }
      this.repository.write(JSON.stringify(state));
      this.status = 'saved';
      this.lastError = null;
      return true;
    } catch (error) {
      this.status = 'unavailable';
      this.lastError =
        error instanceof Error ? error.message : 'Your browser could not save this market.';
      return false;
    }
  }

  reset(): boolean {
    try {
      this.repository.clear();
      this.protectOriginal = false;
      this.status = 'reset';
      this.lastError = null;
      return true;
    } catch (error) {
      this.status = 'unavailable';
      this.lastError =
        error instanceof Error ? error.message : 'Your browser could not reset the save.';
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
    // conversion summary is in `supply.conversion` for the confirmation.
    const result =
      this.economy === 'ap4' && saveMatchesEconomy(candidate, 'ap2')
        ? importAp2Market(candidate)
        : validateSave(candidate, this.economy);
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
      this.lastError = error instanceof Error ? error.message : 'The backup could not be restored.';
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
      const state = text ? importAp2Market(JSON.parse(text) as unknown) : null;
      if (!text || !state) throw new Error('There is no department market to copy.');
      this.replaceWith(state, text);
      return state;
    } catch (error) {
      this.lastError =
        error instanceof SyntaxError
          ? 'The department market could not be read. Nothing has changed.'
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

  /** Writes a whole new market, keeping the one it replaces as the recovery copy. */
  private replaceWith(state: GameState, importSource: string | null): void {
    const previous = this.repository.read();
    if (previous && !this.protectOriginal) {
      // Keep pre-import recovery separate from rolling autosave backups.
      if (this.repository.backupRecovery) this.repository.backupRecovery(previous);
      else this.repository.backup?.(previous);
    }
    if (importSource !== null) this.repository.writeImportSource?.(importSource);
    this.repository.write(JSON.stringify(state));
    this.protectOriginal = false;
    this.status = 'saved';
    this.lastError = null;
  }

  previousBackup(): string | null {
    try {
      return this.repository.readRecovery?.() ?? this.repository.readBackup?.() ?? null;
    } catch {
      return null;
    }
  }
}
