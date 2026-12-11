import {
  AP1_DEPARTMENT_IDS,
  DEPARTMENT_CONFIG,
  DEPARTMENT_SERVICE_RADIUS,
  ap1Enabled,
  departmentMaxStaff,
  departmentPosition,
  departmentServiceMs,
  departmentServicePosition,
  departmentStage,
  departmentUpgradeView,
  nextStageQuality,
  type Ap1DepartmentId,
  type BulkPlanView,
  type DepartmentCommandResult,
  type DepartmentId,
  type DepartmentOfferBlock,
  type DepartmentOfferPreview,
  type DepartmentOfferQuote,
  type DepartmentService,
  type DepartmentStandView,
  type StandSlotView,
  type DepartmentUpgrade,
  type DepartmentUpgradeView,
  type DepartmentView,
} from '../data/departments';
import { AP3C_CURVES } from '../data/demandEconomy';
import {
  AP2_CURVES,
  BULK_MODES,
  DEPARTMENTS,
  ap2ExtraStock,
  ap2SalePrice,
  bulkAvailable,
  departmentDefinition,
  departmentOpen,
  departmentItemMs,
  departmentPricing,
  isDepartmentId,
  keptStaff,
  levelCost,
  maxSpeed,
  maxStaff,
  milestonesCrossed,
  nextMilestone,
  planBulk,
  planLevels,
  stageOf,
  upgradeGate,
  type Ap2DepartmentState,
  type Ap2State,
  type BulkKey,
  type BulkMode,
  type DepartmentDefinition,
  type StandService,
} from '../data/departmentEconomy';
import { shelfPosition, standSpot } from '../data/layout';
import { productById } from '../data/products';
import { salePrice } from '../data/upgrades';
import type { CustomerData, GameEvent, GameState, ProductId, Vec2 } from '../types';
import { distance, remainingCustomerNeed } from './CustomerSystem';
import { EconomySystem } from './EconomySystem';
import { InventorySystem } from './InventorySystem';
import { applyUpgradeEffects } from './UpgradeSystem';

const KINDS: readonly DepartmentUpgrade[] = ['quality', 'staff', 'speed'];
/** AP4E BAL-05: a quoted offer no longer matches the market. */
const OFFER_CHANGED = 'The offer changed';
const LABELS: Record<DepartmentUpgrade, string> = {
  quality: 'quality',
  staff: 'sellers',
  speed: 'service speed',
};

const object = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const level = (value: unknown, minimum: number, maximum: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(minimum, Math.min(maximum, Math.floor(value)))
    : minimum;
const fraction = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;

/** A shopper standing at a stand's counter (CustomerSystem lines them up there). */
const waitsAt = (customer: CustomerData, product: ProductId): boolean =>
  customer.targetProduct === product && customer.state === 'WAITING_FOR_PRODUCT';

/** Shoppers at a stand in the stable order CustomerSystem lines them up. */
const waitingAt = (state: GameState, product: ProductId): CustomerData[] =>
  state.customers.filter((customer) => waitsAt(customer, product)).sort((a, b) => a.id - b.id);

/** Saved AP1 department levels; missing or invalid fields fall back to the new-market defaults. */
export function restoreDepartmentLevels(raw: unknown, state: GameState): void {
  const upgrades = DEPARTMENT_CONFIG.tomato.upgrades;
  const saved = object(object(raw).tomato);
  const department = state.departments.tomato;
  department.quality = level(saved.quality, 1, upgrades.quality.maxLevel);
  department.speed = level(saved.speed, 1, upgrades.speed.maxLevel);
  department.staff = level(saved.staff, 0, departmentMaxStaff(department.quality));
  department.services = [];
}

/**
 * In-flight services survive a save only while they are still valid: the shopper exists, waits
 * at the tomato stand and still needs tomatoes. Anything else is transient work that resets
 * without touching stock or baskets.
 */
export function restoreDepartmentServices(raw: unknown, state: GameState): void {
  const saved = object(object(raw).tomato);
  const department = state.departments.tomato;
  const limit = Math.max(1, department.staff);
  const seen = new Set<number>();
  department.services = (Array.isArray(saved.services) ? saved.services : [])
    .map((entry) => object(entry))
    .filter((entry) => {
      const id = entry.customerId;
      if (typeof id !== 'number' || seen.has(id)) return false;
      const customer = state.customers.find((candidate) => candidate.id === id);
      if (
        !customer ||
        !waitsAt(customer, DEPARTMENT_CONFIG.tomato.productId) ||
        remainingCustomerNeed(customer) <= 0
      )
        return false;
      seen.add(id);
      return true;
    })
    .slice(0, limit)
    .map((entry) => ({
      customerId: entry.customerId as number,
      progress: fraction(entry.progress),
    }));
}

/**
 * Saved AP2 department levels, clamped to the current curves (quality cap, seller places and
 * speed levels of the restored stage). Sellers hired under the rule before AP3C (up to six per
 * stand) stay: `keptStaff`. Services start empty; see restoreAp2Services.
 */
export function restoreAp2Levels(raw: unknown, state: GameState): void {
  const market = state.ap2;
  if (!market) return;
  const saved = object(object(raw).departments);
  for (const { id } of DEPARTMENTS) {
    const entry = object(saved[id]);
    const department = market.departments[id];
    department.quality = level(entry.quality, 1, AP2_CURVES.maxQuality);
    department.speed = level(entry.speed, 1, maxSpeed(department.quality));
    department.staff = level(entry.staff, 0, keptStaff(department.quality));
    department.services = {};
  }
}

/**
 * AP2 services survive a save under the AP1 rules, per stand: the shopper exists, waits at that
 * stand and still needs goods; one slot per shopper, at most one slot per seller (one while
 * nobody is hired). Restoring never moves stock or baskets.
 */
export function restoreAp2Services(raw: unknown, state: GameState): void {
  const market = state.ap2;
  if (!market) return;
  const saved = object(object(raw).departments);
  const seen = new Set<number>();
  for (const definition of DEPARTMENTS) {
    const department = market.departments[definition.id];
    const stands = object(object(saved[definition.id]).services);
    department.services = {};
    for (const product of definition.products) {
      const entries = Array.isArray(stands[product]) ? (stands[product] as unknown[]) : [];
      const services: StandService[] = [];
      for (const value of entries) {
        if (services.length >= Math.max(1, department.staff)) break;
        const entry = object(value);
        const id = entry.customerId;
        if (typeof id !== 'number' || seen.has(id)) continue;
        const customer = state.customers.find((candidate) => candidate.id === id);
        const need = customer ? remainingCustomerNeed(customer) : 0;
        if (!customer || !waitsAt(customer, product) || need <= 0) continue;
        seen.add(id);
        services.push({
          customerId: id,
          progress: fraction(entry.progress),
          // Baskets hold up to 12 items since AP3C (economy revision 2).
          items: level(entry.items, need, AP3C_CURVES.basket.maxItems),
        });
      }
      if (services.length) department.services[product] = services;
    }
  }
}

/** How one stand serves: who works there and how fast each slot advances. */
interface StandRules<S extends DepartmentService> {
  product: ProductId;
  /** Paid sellers at this stand. */
  staff: number;
  /** The player serves or helps at this stand. */
  player: boolean;
  start(customer: CustomerData): S;
  /** Progress per ms one seller adds to this slot. */
  sellerRate(service: S): number;
  /** Progress per ms the player adds to this slot. */
  playerRate(service: S): number;
}

/**
 * Progress per ms of each slot, in slot order. Slot n has a seller of its own while n < staff;
 * the player alone serves slot 0 before the first hire and afterwards helps on slot 0.
 */
const slotRates = <S extends DepartmentService>(rules: StandRules<S>, slots: readonly S[]) =>
  slots.map(
    (service, index) =>
      (index < rules.staff ? rules.sellerRate(service) : 0) +
      (rules.player && index === 0 ? rules.playerRate(service) : 0),
  );

/** Slots of one stand as view data, in seller order (AP3C §4.8 view, data only). */
function slotViews<S extends DepartmentService>(
  state: GameState,
  rules: StandRules<S>,
  slots: readonly S[],
): StandSlotView[] {
  const rates = slotRates(rules, slots);
  const stocked = state.shelves[rules.product] > 0;
  return slots.map((service, index) => {
    const customer = state.customers.find((entry) => entry.id === service.customerId);
    const items =
      'items' in service && typeof service.items === 'number'
        ? service.items
        : customer
          ? remainingCustomerNeed(customer)
          : 0;
    return {
      customerId: service.customerId,
      items,
      progress: Math.max(0, Math.min(1, service.progress)),
      seller: index < rules.staff ? index : null,
      player: rules.player && index === 0,
      advancing: stocked && rates[index] > 0,
    };
  });
}

/** Shoppers whose service advances now: a seller or the player works on it and there is stock. */
function progressingAt<S extends DepartmentService>(
  state: GameState,
  rules: StandRules<S>,
  slots: readonly S[],
): Set<number> {
  if (state.shelves[rules.product] <= 0) return new Set();
  const rates = slotRates(rules, slots);
  return new Set(slots.filter((_, index) => rates[index] > 0).map((slot) => slot.customerId));
}

/**
 * One step of one staffed stand; the AP1 tomato stand and every AP2 stand use this core.
 * Shoppers wait in stable order; each slot belongs to one shopper and a shopper holds at most
 * one slot. Stock moves into the basket once, when a service completes; revenue still comes
 * only from checkout. Returns the stand's slots after the step.
 */
function serveStand<S extends DepartmentService>(
  state: GameState,
  inventory: InventorySystem,
  rules: StandRules<S>,
  services: readonly S[],
  deltaMs: number,
): S[] {
  const needy = waitingAt(state, rules.product).filter(
    (customer) => remainingCustomerNeed(customer) > 0,
  );
  const needyIds = new Set(needy.map((customer) => customer.id));
  // A shopper who left, walked out or switched products releases its slot; nothing moved yet.
  let slots = services.filter((service) => needyIds.has(service.customerId));
  const servers = rules.staff || (rules.player ? 1 : 0);
  for (const customer of needy) {
    if (slots.length >= servers) break;
    if (!slots.some((service) => service.customerId === customer.id))
      slots.push(rules.start(customer));
  }
  // Without stock nobody can be served; progress waits instead of being lost.
  if (state.shelves[rules.product] <= 0) return slots;
  const rates = slotRates(rules, slots);
  slots.forEach((service, index) => {
    const progress = service.progress + deltaMs * rates[index];
    // Whole-step durations should finish on their last step despite float rounding.
    service.progress = progress > 1 - 1e-9 ? 1 : progress;
  });
  const finished: S[] = [];
  for (const service of slots) {
    if (service.progress < 1) continue;
    const customer = state.customers.find((entry) => entry.id === service.customerId)!;
    const taken = inventory.takeFromShelf(rules.product, remainingCustomerNeed(customer));
    // Another slot took the last item this step: stay complete until stock returns.
    if (!taken) continue;
    customer.basket[rules.product] += taken;
    customer.waitTime = 0;
    finished.push(service);
  }
  if (finished.length) slots = slots.filter((service) => !finished.includes(service));
  return slots;
}

const NO_BULK: BulkPlanView = { levels: 0, cost: 0, available: false };

/**
 * Staffed department stands.
 *
 * - AP1 (gate on, no AP2 economy): the tomato stand, one seller service per shopper.
 * - AP2 (`state.ap2`): every open stand of every department, one seller service per item.
 *   Sellers work at each stand of their department (D6); the player serves or helps at one
 *   stand at a time, the nearest within reach.
 *
 * Purchases validate fresh state and book through the ledger in one step.
 */
export class DepartmentSystem {
  constructor(
    private readonly state: GameState,
    private readonly inventory: InventorySystem,
    private readonly economy: EconomySystem,
    private readonly emit: (event: GameEvent) => void = () => {},
  ) {}

  // --- AP1 -------------------------------------------------------------------------------

  /** AP1: shoppers at the tomato stand in the order CustomerSystem lines them up. */
  waitingShoppers(): CustomerData[] {
    return waitingAt(this.state, DEPARTMENT_CONFIG.tomato.productId);
  }

  /** AP1: the player is within reach of the tomato stand. */
  playerServing(): boolean {
    return distance(this.state.player, departmentServicePosition()) <= DEPARTMENT_SERVICE_RADIUS;
  }

  isServing(customerId: number): boolean {
    if (this.state.ap2)
      return Object.values(this.state.ap2.departments).some((department) =>
        Object.values(department.services).some((slots) =>
          slots?.some((service) => service.customerId === customerId),
        ),
      );
    return this.state.departments.tomato.services.some(
      (service) => service.customerId === customerId,
    );
  }

  /**
   * AP2 (AP3C §4.4): shoppers whose stand service advances right now. They are being served,
   * like a paying shopper, and do not lose patience. Empty outside AP2.
   */
  servedShoppers(): Set<number> {
    const served = new Set<number>();
    const market = this.state.ap2;
    if (!market) return served;
    const player = this.playerStand();
    for (const definition of DEPARTMENTS) {
      const department = market.departments[definition.id];
      for (const product of this.openStands(definition)) {
        const slots = department.services[product];
        if (!slots?.length) continue;
        const rules = this.ap2Rules(definition.id, product, department, player);
        for (const id of progressingAt(this.state, rules, slots)) served.add(id);
      }
    }
    return served;
  }

  /**
   * AP2 (AP3C §4.8): stand load now, for the bottleneck monitor. `waiting`: shoppers waiting
   * behind served ones at stocked stands; `sellers`/`working`: sellers at stands with demand and
   * how many of them serve; `short`: shoppers waiting at an empty stand.
   */
  standLoad(): { waiting: number; sellers: number; working: number; short: number } {
    const load = { waiting: 0, sellers: 0, working: 0, short: 0 };
    const market = this.state.ap2;
    if (!market) return load;
    const player = this.playerStand();
    for (const definition of DEPARTMENTS) {
      const department = market.departments[definition.id];
      for (const product of this.openStands(definition)) {
        const needy = waitingAt(this.state, product).filter(
          (customer) => remainingCustomerNeed(customer) > 0,
        ).length;
        if (!needy) continue;
        if (this.state.shelves[product] <= 0) {
          load.short += needy;
          continue;
        }
        const rules = this.ap2Rules(definition.id, product, department, player);
        const slots = department.services[product] ?? [];
        const views = slotViews(this.state, rules, slots);
        load.sellers += department.staff;
        load.working += views.filter((slot) => slot.seller !== null && slot.advancing).length;
        load.waiting += Math.max(0, needy - views.filter((slot) => slot.advancing).length);
      }
    }
    return load;
  }

  /** Stand fields of the AP3C seller view: working sellers and their slots. */
  private sellerView<S extends DepartmentService>(rules: StandRules<S>, slots: readonly S[]) {
    const views = slotViews(this.state, rules, slots);
    return {
      activeSellers: views.filter((slot) => slot.seller !== null && slot.advancing).length,
      slots: views,
    };
  }

  private ap1Rules(): StandRules<DepartmentService> {
    const department = this.state.departments.tomato;
    const seller = 1 / departmentServiceMs(department);
    const personal = 1 / DEPARTMENT_CONFIG.tomato.personalServiceMs;
    return {
      product: DEPARTMENT_CONFIG.tomato.productId,
      staff: department.staff,
      player: this.playerServing(),
      start: (customer) => ({ customerId: customer.id, progress: 0 }),
      sellerRate: () => seller,
      playerRate: () => personal,
    };
  }

  // --- AP2 -------------------------------------------------------------------------------

  /** AP2: where the player serves or helps at a stand (layout-aware). */
  servicePosition(product: ProductId): Vec2 {
    return standSpot(this.state, product);
  }

  /** AP2: open stands of a department, in registry order. */
  openStands(definition: DepartmentDefinition): ProductId[] {
    return definition.products.filter((product) => this.state.unlockedProducts.includes(product));
  }

  /**
   * AP2: the one stand the player serves or helps at: the nearest open department stand whose
   * service position is within reach, or null. Stands are far enough apart that reach never
   * overlaps in layout 7; the nearest-stand rule keeps it exclusive regardless.
   */
  playerStand(): ProductId | null {
    let best: { product: ProductId; distance: number } | null = null;
    for (const definition of DEPARTMENTS)
      for (const product of this.openStands(definition)) {
        const gap = distance(this.state.player, this.servicePosition(product));
        if (gap <= DEPARTMENT_SERVICE_RADIUS && (!best || gap < best.distance))
          best = { product, distance: gap };
      }
    return best?.product ?? null;
  }

  private ap2Rules(
    id: DepartmentId,
    product: ProductId,
    department: Ap2DepartmentState,
    player: ProductId | null,
  ): StandRules<StandService> {
    const sellerMs = departmentItemMs(id, department.speed);
    return {
      product,
      staff: department.staff,
      player: player === product,
      start: (customer) => ({
        customerId: customer.id,
        progress: 0,
        items: remainingCustomerNeed(customer),
      }),
      sellerRate: (service) => 1 / (sellerMs * Math.max(1, service.items)),
      playerRate: (service) => 1 / (AP2_CURVES.personalItemMs * Math.max(1, service.items)),
    };
  }

  update(deltaMs: number): void {
    const market = this.state.ap2;
    if (market) {
      if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
      const player = this.playerStand();
      for (const definition of DEPARTMENTS) {
        const department = market.departments[definition.id];
        for (const product of this.openStands(definition)) {
          const slots = serveStand(
            this.state,
            this.inventory,
            this.ap2Rules(definition.id, product, department, player),
            department.services[product] ?? [],
            deltaMs,
          );
          if (slots.length) department.services[product] = slots;
          else delete department.services[product];
        }
      }
      return;
    }
    const department = this.state.departments.tomato;
    if (!ap1Enabled(this.state)) {
      department.services = [];
      return;
    }
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    department.services = serveStand(
      this.state,
      this.inventory,
      this.ap1Rules(),
      department.services,
      deltaMs,
    );
  }

  /** AP1: the tomato stand while the gate is on. AP2: every open department, registry order. */
  views(): readonly DepartmentView[] {
    const market = this.state.ap2;
    if (market)
      return DEPARTMENTS.filter((definition) => departmentOpen(this.state, definition)).map(
        (definition) => this.ap2View(market, definition),
      );
    if (!ap1Enabled(this.state)) return [];
    return AP1_DEPARTMENT_IDS.map((id) => this.ap1View(id));
  }

  /** Demand at one stand: needy shoppers split into advancing services and the rest. */
  private standDemand<S extends DepartmentService>(rules: StandRules<S>, slots: readonly S[]) {
    // Only remaining demand counts: a fully served shopper who waits for a gap to the checkout
    // lane is not stand demand. Every needy shopper is either served or waiting.
    const needy = waitingAt(this.state, rules.product).filter(
      (customer) => remainingCustomerNeed(customer) > 0,
    );
    const progressing = progressingAt(this.state, rules, slots);
    const active = needy.filter((customer) => progressing.has(customer.id)).length;
    return { waitingCustomers: needy.length - active, activeServices: active };
  }

  private ap1View(id: Ap1DepartmentId): DepartmentView {
    const department = this.state.departments[id];
    const product = productById(DEPARTMENT_CONFIG.tomato.productId)!;
    const rules = this.ap1Rules();
    const demand = this.standDemand(rules, department.services);
    const stand: DepartmentStandView = {
      productId: product.id,
      position: departmentPosition(),
      servicePosition: departmentServicePosition(),
      salePrice: salePrice(this.state, product),
      stock: this.state.shelves[product.id],
      stockCapacity: this.state.shelfCapacities[product.id],
      sellers: department.staff,
      playerServing: rules.player,
      ...demand,
      ...this.sellerView(rules, department.services),
    };
    return {
      id,
      economy: 'ap1',
      productId: product.id,
      position: stand.position,
      servicePosition: stand.servicePosition,
      qualityLevel: department.quality,
      staffCount: department.staff,
      totalSellers: department.staff,
      speedLevel: department.speed,
      developmentStage: departmentStage(department.quality),
      nextStageQuality: nextStageQuality(department.quality),
      salePrice: stand.salePrice,
      serviceDurationMs: departmentServiceMs(department),
      serviceModel: 'perShopper',
      itemServiceMs: null,
      personalItemMs: null,
      maxStaff: departmentMaxStaff(department.quality),
      stock: stand.stock,
      stockCapacity: stand.stockCapacity,
      waitingCustomers: stand.waitingCustomers,
      activeServices: stand.activeServices,
      stands: [stand],
      upgrades: KINDS.map((kind) => departmentUpgradeView(this.state, department, kind)),
    };
  }

  private ap2View(market: Ap2State, definition: DepartmentDefinition): DepartmentView {
    const department = market.departments[definition.id];
    const player = this.playerStand();
    const stands = this.openStands(definition).map((product): DepartmentStandView => {
      const rules = this.ap2Rules(definition.id, product, department, player);
      return {
        productId: product,
        position: shelfPosition(this.state, product),
        servicePosition: this.servicePosition(product),
        salePrice: salePrice(this.state, productById(product)!),
        stock: this.state.shelves[product],
        stockCapacity: this.state.shelfCapacities[product],
        sellers: department.staff,
        playerServing: rules.player,
        ...this.standDemand(rules, department.services[product] ?? []),
        ...this.sellerView(rules, department.services[product] ?? []),
      };
    });
    const primary = definition.products[0];
    const itemMs = departmentItemMs(definition.id, department.speed);
    return {
      id: definition.id,
      economy: 'ap2',
      productId: primary,
      position: shelfPosition(this.state, primary),
      servicePosition: this.servicePosition(primary),
      qualityLevel: department.quality,
      staffCount: department.staff,
      totalSellers: department.staff * stands.length,
      speedLevel: department.speed,
      developmentStage: stageOf(department.quality),
      nextStageQuality: nextMilestone(department.quality),
      salePrice: salePrice(this.state, productById(primary)!),
      serviceDurationMs: itemMs * AP2_CURVES.referenceItems,
      serviceModel: 'perItem',
      itemServiceMs: itemMs,
      personalItemMs: AP2_CURVES.personalItemMs,
      // A save that kept more sellers than today's places shows them as a full team.
      maxStaff: Math.max(maxStaff(department.quality), department.staff),
      stock: this.state.shelves[primary],
      stockCapacity: this.state.shelfCapacities[primary],
      waitingCustomers: stands.reduce((sum, stand) => sum + stand.waitingCustomers, 0),
      activeServices: stands.reduce((sum, stand) => sum + stand.activeServices, 0),
      stands,
      upgrades: KINDS.map((kind) => this.ap2UpgradeView(definition, department, kind)),
    };
  }

  /** Why the next level of an AP2 upgrade cannot be bought, money aside; undefined if it can. */
  private ap2Gate(
    definition: DepartmentDefinition,
    department: Ap2DepartmentState,
    kind: DepartmentUpgrade,
  ): string | undefined {
    return this.ap2Block(definition, department, kind)?.text;
  }

  private ap2Block(
    definition: DepartmentDefinition,
    department: Ap2DepartmentState,
    kind: DepartmentUpgrade,
  ): { block: DepartmentOfferBlock; text: string } | undefined {
    if (!departmentOpen(this.state, definition))
      return { block: { reason: 'closed' }, text: 'Open the department first' };
    if (department[kind] < upgradeGate(department, kind)) return undefined;
    const milestone = nextMilestone(department.quality);
    if (kind === 'quality')
      return { block: { reason: 'limit', unlockQuality: null }, text: 'Maximum quality' };
    if (kind === 'staff') {
      // AP3C: seller places open at their own milestones (AP2_CURVES.staffSlots); a save that
      // kept more sellers waits for the milestone that adds a place beyond them.
      const place =
        AP2_CURVES.staffSlots.find(
          (quality) => quality > department.quality && maxStaff(quality) > department.staff,
        ) ?? null;
      return {
        block: { reason: 'limit', unlockQuality: place },
        text:
          place === null
            ? 'Every seller place is filled'
            : `Reach quality ${place} to hire more sellers`,
      };
    }
    return {
      block: { reason: 'limit', unlockQuality: milestone },
      text:
        milestone === null
          ? 'Maximum service speed'
          : `Reach quality ${milestone} for faster service`,
    };
  }

  /**
   * AP4E BAL-05: the authoritative result of one purchase button, from the current state (see
   * DepartmentOfferPreview). Null outside AP2 and AP4 markets and for unknown ids. Read-only.
   */
  preview(
    id: DepartmentId,
    kind: DepartmentUpgrade,
    mode: BulkMode,
  ): DepartmentOfferPreview | null {
    const market = this.state.ap2;
    if (!market || !isDepartmentId(id) || !KINDS.includes(kind) || !BULK_MODES.includes(mode))
      return null;
    const definition = departmentDefinition(id);
    const department = market.departments[id];
    const pricing = departmentPricing(this.state);
    const money = this.state.money;
    const gate = this.ap2Block(definition, department, kind);
    let plan = gate ? null : planBulk(definition, department, kind, mode, money, pricing);
    // MAX that the money does not cover shows the next level and what is missing.
    if (plan && plan.levels === 0) plan = planLevels(definition, department, kind, 1, pricing);
    const levels = plan?.levels ?? 0;
    const cost = plan?.cost ?? 0;
    const after: Ap2DepartmentState = { ...department, [kind]: department[kind] + levels };
    const afterMarket: Ap2State = {
      ...market,
      departments: { ...market.departments, [id]: after },
    };
    const change = <T>(read: (levels: Ap2DepartmentState) => T) => ({
      from: read(department),
      to: read(after),
    });
    const affordable = levels > 0 && Number.isSafeInteger(cost) && cost <= money;
    const blocked: DepartmentOfferBlock | null =
      gate?.block ??
      (affordable ? null : { reason: 'money', shortfall: Math.max(1, cost - money) });
    const reason =
      gate?.text ?? (blocked?.reason === 'money' ? `Need $${blocked.shortfall} more` : undefined);
    return {
      id,
      kind,
      mode,
      levels,
      cost,
      available: blocked === null,
      blocked,
      ...(reason ? { reason } : {}),
      quote: levels > 0 ? { id, kind, fromLevel: department[kind], levels, cost } : null,
      level: change((levels) => levels[kind]),
      limit: change((levels) => upgradeGate(levels, kind)),
      endsAtLimit: plan?.gated ?? true,
      stage: change(({ quality }) => stageOf(quality)),
      milestones: kind === 'quality' ? milestonesCrossed(department.quality, after.quality) : [],
      nextMilestone: change(({ quality }) => nextMilestone(quality)),
      products: definition.products.map((productId) => ({
        productId,
        open: this.state.unlockedProducts.includes(productId),
        price: {
          from: salePrice(this.state, productById(productId)!),
          to: ap2SalePrice(
            {
              ap2: afterMarket,
              supply: this.state.supply,
              layoutVersion: this.state.layoutVersion,
            },
            productId,
          )!,
        },
      })),
      itemServiceMs: change(({ speed }) => departmentItemMs(id, speed)),
      sellers: change(({ staff }) => staff),
      sellerPlaces: change(({ quality }) => maxStaff(quality)),
      speedLevels: change(({ quality }) => maxSpeed(quality)),
      extraStock: {
        from: ap2ExtraStock(this.state, definition.products[0])!,
        to: ap2ExtraStock({ ap2: afterMarket }, definition.products[0])!,
      },
    };
  }

  private ap2UpgradeView(
    definition: DepartmentDefinition,
    department: Ap2DepartmentState,
    kind: DepartmentUpgrade,
  ): DepartmentUpgradeView {
    const money = this.state.money;
    const gate = upgradeGate(department, kind);
    const current = department[kind];
    const pricing = departmentPricing(this.state);
    const cost = current < gate ? levelCost(definition, kind, current, pricing) : null;
    const blocked = this.ap2Gate(definition, department, kind);
    const reason =
      blocked ?? (cost !== null && money < cost ? `Need $${cost - money} more` : undefined);
    const bulk = Object.fromEntries(
      BULK_MODES.map((mode) => {
        if (blocked) return [`${mode}`, NO_BULK];
        const plan = planBulk(definition, department, kind, mode, money, pricing);
        return [
          `${mode}`,
          { levels: plan.levels, cost: plan.cost, available: bulkAvailable(plan, money) },
        ];
      }),
    ) as Record<BulkKey, BulkPlanView>;
    return {
      kind,
      level: current,
      maxLevel: gate,
      cost,
      available: reason === undefined,
      ...(reason ? { reason } : {}),
      bulk,
    };
  }

  /**
   * Buys department levels. AP1 sells one level at a time (`mode` 1). AP2 sells x1, x10 or
   * MAX: the plan is made again from the current state and money, never from a view, and the
   * whole sum is debited in one ledger step before any level changes. x1 and x10 are all or
   * nothing; MAX buys what the money covers. A purchase may cross milestones; every milestone
   * crossed develops the department once.
   *
   * AP4E BAL-05: with a `quote` from `preview`, the purchase buys exactly the quoted levels at
   * the quoted cost (also for MAX), or nothing: it is refused with 'The offer changed' when the
   * upgrade's level or the cost of those levels is no longer the quoted one. Quotes belong to
   * AP2 and AP4 markets.
   */
  purchase(
    id: DepartmentId,
    kind: DepartmentUpgrade,
    mode: BulkMode = 1,
    quote?: DepartmentOfferQuote,
  ): DepartmentCommandResult {
    if (!KINDS.includes(kind)) return { ok: false, reason: 'Unknown upgrade' };
    if (!BULK_MODES.includes(mode)) return { ok: false, reason: 'Unknown purchase amount' };
    if (this.state.ap2) return this.purchaseAp2(this.state.ap2, id, kind, mode, quote);
    if (quote) return { ok: false, reason: OFFER_CHANGED };
    if (!ap1Enabled(this.state)) return { ok: false, reason: 'The department prototype is off' };
    if (!AP1_DEPARTMENT_IDS.includes(id as Ap1DepartmentId))
      return { ok: false, reason: 'Unknown department' };
    if (mode !== 1) return { ok: false, reason: 'Bulk purchases belong to the department economy' };
    const department = this.state.departments[id as Ap1DepartmentId];
    const view = departmentUpgradeView(this.state, department, kind);
    const position = departmentPosition();
    if (!view.available || view.cost === null || !this.economy.spend(view.cost)) {
      const reason = view.reason ?? 'Not available';
      this.emit({ type: 'notice', text: reason, ...position });
      return { ok: false, reason };
    }
    const oldStage = departmentStage(department.quality);
    department[kind] += 1;
    const newStage = departmentStage(department.quality);
    // A new stage enlarges the stand; existing stock stays.
    if (newStage !== oldStage) applyUpgradeEffects(this.state);
    this.state.career.firstActions.upgrade ??= this.state.elapsed;
    this.state.tutorialStep = Math.max(this.state.tutorialStep, 6);
    this.emit({
      type: 'upgrade',
      text:
        newStage !== oldStage
          ? `Tomato stand · stage ${newStage}`
          : `Tomato stand ${LABELS[kind]} · level ${department[kind]}`,
      ...position,
      department: { id, kind, oldStage, newStage },
    });
    return { ok: true };
  }

  private purchaseAp2(
    market: Ap2State,
    id: DepartmentId,
    kind: DepartmentUpgrade,
    mode: BulkMode,
    quote?: DepartmentOfferQuote,
  ): DepartmentCommandResult {
    if (!isDepartmentId(id)) return { ok: false, reason: 'Unknown department' };
    const definition = departmentDefinition(id);
    const department = market.departments[id];
    const position = shelfPosition(this.state, definition.products[0]);
    const money = this.state.money;
    const pricing = departmentPricing(this.state);
    const plan = quote
      ? planLevels(definition, department, kind, quote.levels, pricing)
      : planBulk(definition, department, kind, mode, money, pricing);
    if (
      quote &&
      (quote.id !== id ||
        quote.kind !== kind ||
        quote.fromLevel !== department[kind] ||
        quote.levels < 1 ||
        plan.levels !== quote.levels ||
        plan.cost !== quote.cost)
    ) {
      this.emit({ type: 'notice', text: OFFER_CHANGED, ...position });
      return { ok: false, reason: OFFER_CHANGED };
    }
    const blocked = this.ap2Gate(definition, department, kind);
    if (blocked || !bulkAvailable(plan, money) || !this.economy.spend(plan.cost)) {
      const shortfall = plan.levels
        ? plan.cost - money
        : levelCost(definition, kind, department[kind], pricing) - money;
      const reason = blocked ?? `Need $${Math.max(1, shortfall)} more`;
      this.emit({ type: 'notice', text: reason, ...position });
      return { ok: false, reason };
    }
    const fromLevel = department[kind];
    const oldStage = stageOf(department.quality);
    department[kind] = fromLevel + plan.levels;
    const toLevel = department[kind];
    const newStage = stageOf(department.quality);
    const milestones = kind === 'quality' ? milestonesCrossed(fromLevel, toLevel) : [];
    // A new stage enlarges every stand of the department; existing stock stays.
    if (newStage !== oldStage) applyUpgradeEffects(this.state);
    this.state.career.firstActions.upgrade ??= this.state.elapsed;
    this.state.tutorialStep = Math.max(this.state.tutorialStep, 6);
    this.emit({
      type: 'upgrade',
      text: `${definition.name} ${LABELS[kind]} ${plan.levels > 1 ? `+${plan.levels} ` : ''}· level ${toLevel}`,
      ...position,
      department: {
        id,
        kind,
        oldStage,
        newStage,
        mode,
        levels: plan.levels,
        fromLevel,
        toLevel,
        cost: plan.cost,
      },
    });
    if (milestones.length)
      this.emit({
        type: 'upgrade',
        text: `${definition.name} · stage ${newStage}`,
        ...position,
        departmentMilestone: { id, oldStage, newStage, milestones },
      });
    return { ok: true, levels: plan.levels, cost: plan.cost, milestones };
  }
}
