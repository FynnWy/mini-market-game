/**
 * Test-only adapter that plays the AP2A proposal on the real engine (layout 7, AP1 gate on):
 *
 * - every department stand is staffed: sellers and the player serve shoppers there, as the AP1
 *   tomato stand does today (a generic copy of DepartmentSystem for any number of stands);
 * - prices come from the department's quality through the one sale-price path, with no Premium
 *   brand (tests/ap2-economy-sim.test.ts mocks salePrice with `ap2SalePrice`);
 * - the accountant's trip scales with the market's price level instead of Premium brand.
 *
 * Nothing in src/ changes. The implementation replaces this adapter with a generalised
 * DepartmentSystem, a department registry in CustomerSystem and an economy mode in the save.
 */
import { GAME_CONFIG } from '../../../src/game/data/gameConfig';
import { standSpot } from '../../../src/game/data/layout';
import { PRODUCTS, productById } from '../../../src/game/data/products';
import { SHELF_COLUMNS } from '../../../src/game/data/upgrades';
import {
  createAp2State,
  departmentForStand,
  standProducts,
  type Ap2DepartmentState,
  type Ap2GameState,
  type Ap2Service,
  type Ap2State,
} from './state';
import { distance, remainingCustomerNeed } from '../../../src/game/systems/CustomerSystem';
import type { EconomySystem } from '../../../src/game/systems/EconomySystem';
import type { GameEngine } from '../../../src/game/systems/GameEngine';
import type { InventorySystem } from '../../../src/game/systems/InventorySystem';
import type { CustomerData, GameEvent, ProductId } from '../../../src/game/types';
import {
  AP2_CURVES,
  AP2_DEPARTMENTS,
  extraStock,
  planBulk,
  itemServiceMs,
  stageOf,
  type Ap2DepartmentDefinition,
  type Ap2DepartmentId,
  type Ap2Upgrade,
  type BulkMode,
  type BulkPlan,
} from './economy';

export interface StandView {
  product: ProductId;
  department: Ap2DepartmentId;
  /** Shoppers at the stand who still need goods and are not being served right now. */
  waiting: number;
  /** Services advancing right now. */
  active: number;
  staff: number;
}

export interface Ap2PurchaseResult {
  ok: boolean;
  plan: BulkPlan;
  oldStage: number;
  newStage: number;
}

const waitsAt = (customer: CustomerData, product: ProductId): boolean =>
  customer.targetProduct === product && customer.state === 'WAITING_FOR_PRODUCT';

/** Generic DepartmentSystem: one service queue per department stand. */
export class Ap2DepartmentSystem {
  constructor(
    private readonly state: Ap2GameState,
    private readonly inventory: InventorySystem,
    private readonly economy: EconomySystem,
    private readonly emit: (event: GameEvent) => void,
  ) {}

  get ap2(): Ap2State {
    return this.state.ap2!;
  }

  servicePosition(product: ProductId) {
    return standSpot(this.state, product, 50);
  }

  playerAt(product: ProductId): boolean {
    return (
      distance(this.state.player, this.servicePosition(product)) <= GAME_CONFIG.interactionRadius
    );
  }

  /** Open stands of the rollout, with their department. */
  openStands(): Array<{ product: ProductId; definition: Ap2DepartmentDefinition }> {
    return standProducts(this.ap2)
      .filter((product) => this.state.unlockedProducts.includes(product))
      .map((product) => ({ product, definition: departmentForStand(this.ap2, product)! }));
  }

  /** Departments open with their primary product; the opening purchase brings their first sellers. */
  private openDepartments(): void {
    for (const definition of AP2_DEPARTMENTS) {
      const department = this.ap2.departments[definition.id];
      if (department.open || !this.state.unlockedProducts.includes(definition.products[0]))
        continue;
      if (!standProducts(this.ap2).includes(definition.products[0])) continue;
      department.open = true;
      department.staff = Math.max(department.staff, definition.startingStaff);
    }
  }

  /** Stand space: today's shelf rows plus the department's stage. */
  applyStock(): void {
    for (const { product, definition } of this.openStands()) {
      const base = productById(product)!.shelfCapacity + this.state.upgrades.shelf * SHELF_COLUMNS;
      this.state.shelfCapacities[product] =
        base + extraStock(this.ap2.departments[definition.id].quality);
    }
  }

  waiting(product: ProductId): CustomerData[] {
    return this.state.customers
      .filter((customer) => waitsAt(customer, product))
      .sort((a, b) => a.id - b.id);
  }

  /** Progress per ms of each slot: one service fills the shopper's whole need for this stand. */
  private rates(
    product: ProductId,
    department: Ap2DepartmentState,
    services: Ap2Service[],
  ): number[] {
    const player = this.playerAt(product);
    return services.map((service, index) => {
      const items = Math.max(1, service.items);
      return (
        (index < department.staff ? 1 / (itemServiceMs(department.speed) * items) : 0) +
        (player && index === 0 ? 1 / (AP2_CURVES.personalItemMs * items) : 0)
      );
    });
  }

  update(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    this.openDepartments();
    this.applyStock();
    for (const { product, definition } of this.openStands()) {
      const department = this.ap2.departments[definition.id];
      const needy = this.waiting(product).filter((customer) => remainingCustomerNeed(customer) > 0);
      const ids = new Set(needy.map((customer) => customer.id));
      let services = (department.services[product] ?? []).filter((service) =>
        ids.has(service.customerId),
      );
      const servers = department.staff || (this.playerAt(product) ? 1 : 0);
      for (const customer of needy) {
        if (services.length >= servers) break;
        if (!services.some((service) => service.customerId === customer.id))
          services.push({
            customerId: customer.id,
            progress: 0,
            items: remainingCustomerNeed(customer),
          });
      }
      department.services[product] = services;
      if (this.state.shelves[product] <= 0) continue;
      const rates = this.rates(product, department, services);
      services.forEach((service, index) => {
        const progress = service.progress + deltaMs * rates[index];
        service.progress = progress > 1 - 1e-9 ? 1 : progress;
      });
      const finished: Ap2Service[] = [];
      for (const service of services) {
        if (service.progress < 1) continue;
        const customer = this.state.customers.find((entry) => entry.id === service.customerId)!;
        const taken = this.inventory.takeFromShelf(product, remainingCustomerNeed(customer));
        if (!taken) continue;
        customer.basket[product] += taken;
        customer.waitTime = 0;
        finished.push(service);
      }
      if (finished.length) services = services.filter((service) => !finished.includes(service));
      department.services[product] = services;
    }
  }

  standViews(): StandView[] {
    return this.openStands().map(({ product, definition }) => {
      const department = this.ap2.departments[definition.id];
      const needy = this.waiting(product).filter((customer) => remainingCustomerNeed(customer) > 0);
      const services = department.services[product] ?? [];
      const rates = this.rates(product, department, services);
      const progressing =
        this.state.shelves[product] > 0
          ? services.filter((_, index) => rates[index] > 0).length
          : 0;
      return {
        product,
        department: definition.id,
        waiting: needy.length - progressing,
        active: progressing,
        staff: department.staff,
      };
    });
  }

  plan(id: Ap2DepartmentId, kind: Ap2Upgrade, mode: BulkMode): BulkPlan {
    const definition = AP2_DEPARTMENTS.find((entry) => entry.id === id)!;
    return planBulk(definition, this.ap2.departments[id], kind, mode, this.state.money);
  }

  /** Validates fresh state and books the exact summed cost through the ledger in one step. */
  purchase(id: Ap2DepartmentId, kind: Ap2Upgrade, mode: BulkMode = 1): Ap2PurchaseResult {
    const department = this.ap2.departments[id];
    const oldStage = stageOf(department.quality);
    const plan = this.plan(id, kind, mode);
    if (!department.open || plan.levels === 0 || !this.economy.spend(plan.cost))
      return { ok: false, plan, oldStage, newStage: oldStage };
    department[kind] += plan.levels;
    const newStage = stageOf(department.quality);
    if (newStage !== oldStage) this.applyStock();
    this.state.career.firstActions.upgrade ??= this.state.elapsed;
    this.emit({
      type: 'upgrade',
      text: `${id} ${kind} · level ${department[kind]}`,
      ...this.servicePosition(AP2_DEPARTMENTS.find((entry) => entry.id === id)!.products[0]),
    });
    return { ok: true, plan, oldStage, newStage };
  }

  /** Engine-compatible stubs: the AP1 department views and purchases are off in AP2. */
  views() {
    return [];
  }
}

interface EngineInternals {
  departments: unknown;
  customers: { shop: (customer: CustomerData, deltaMs: number) => void };
  inventory: InventorySystem;
  economy: EconomySystem;
  events: GameEvent[];
}

/** Private CustomerSystem methods the department stands reuse. */
interface CustomerHelpers {
  shoppersFor(id: ProductId): CustomerData[];
  shelfPosition(customer: CustomerData): { x: number; y: number };
  finishShopping(customer: CustomerData): void;
  outOfStock(customer: CustomerData, requested: number): void;
}

/**
 * Put the AP2 proposal on a real engine. The engine keeps every other system; its AP1 tomato
 * department is swapped for the generic one, and department stands stop self-service.
 */
export function installAp2(engine: GameEngine, rollout: 1 | 2): Ap2DepartmentSystem {
  const internals = engine as unknown as EngineInternals;
  const state = engine.state as Ap2GameState;
  state.ap2 ??= createAp2State(rollout);
  // Premium brand is retired in AP2; a fresh AP2 market never owns it.
  state.upgrades.brand = 0;
  const system = new Ap2DepartmentSystem(state, internals.inventory, internals.economy, (event) =>
    internals.events.push(event),
  );
  internals.departments = system;
  const customers = internals.customers;
  const shop = customers.shop;
  customers.shop = function (this: CustomerHelpers, customer: CustomerData, deltaMs: number) {
    // Walking to the stand and non-department stands stay exactly as the engine does them.
    if (
      !departmentForStand(state.ap2!, customer.targetProduct) ||
      distance(customer, this.shelfPosition(customer)) > 1
    )
      return shop.call(this, customer, deltaMs);
    // Same rules as the AP1 tomato stand: sellers fill the basket once, in stand order.
    if (remainingCustomerNeed(customer) === 0) return this.finishShopping(customer);
    const shoppers = this.shoppersFor(customer.targetProduct);
    if (shoppers[0]?.id === customer.id && state.shelves[customer.targetProduct] <= 0)
      this.outOfStock(customer, remainingCustomerNeed(customer));
  };
  system.applyStock();
  return system;
}

/** Products in the market that are not department stands (rollout 1 only). */
export const nonDepartmentProducts = (ap2: Ap2State): ProductId[] =>
  PRODUCTS.map((product) => product.id).filter((id) => !departmentForStand(ap2, id));
