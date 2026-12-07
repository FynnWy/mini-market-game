import {
  DEPARTMENT_CONFIG,
  DEPARTMENT_IDS,
  DEPARTMENT_SERVICE_RADIUS,
  ap1Enabled,
  departmentMaxStaff,
  departmentPosition,
  departmentServiceMs,
  departmentServicePosition,
  departmentStage,
  departmentUpgradeView,
  nextStageQuality,
  type DepartmentCommandResult,
  type DepartmentId,
  type DepartmentService,
  type DepartmentState,
  type DepartmentUpgrade,
  type DepartmentView,
} from '../data/departments';
import { productById } from '../data/products';
import { salePrice } from '../data/upgrades';
import type { CustomerData, GameEvent, GameState } from '../types';
import { distance, remainingCustomerNeed } from './CustomerSystem';
import { EconomySystem } from './EconomySystem';
import { InventorySystem } from './InventorySystem';
import { applyUpgradeEffects } from './UpgradeSystem';

const KINDS: readonly DepartmentUpgrade[] = ['quality', 'staff', 'speed'];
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

/** Saved department levels; missing or invalid fields fall back to the new-market defaults. */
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
      if (!customer || !waitsAtStand(customer) || remainingCustomerNeed(customer) <= 0)
        return false;
      seen.add(id);
      return true;
    })
    .slice(0, limit)
    .map((entry) => ({
      customerId: entry.customerId as number,
      progress:
        typeof entry.progress === 'number' && Number.isFinite(entry.progress)
          ? Math.max(0, Math.min(1, entry.progress))
          : 0,
    }));
}

const waitsAtStand = (customer: CustomerData): boolean =>
  customer.targetProduct === DEPARTMENT_CONFIG.tomato.productId &&
  customer.state === 'WAITING_FOR_PRODUCT';

/**
 * AP1 staffed tomato stand. Shoppers wait in stable order; each service slot belongs to one
 * shopper. Sellers work on their own; the player serves alone before the first hire and
 * afterwards adds their personal rate to the first running service. Stock moves into the
 * basket once, when a service completes; revenue still comes only from checkout.
 */
export class DepartmentSystem {
  constructor(
    private readonly state: GameState,
    private readonly inventory: InventorySystem,
    private readonly economy: EconomySystem,
    private readonly emit: (event: GameEvent) => void = () => {},
  ) {}

  /** Shoppers at the stand in the order CustomerSystem lines them up. */
  waitingShoppers(): CustomerData[] {
    return this.state.customers.filter(waitsAtStand).sort((a, b) => a.id - b.id);
  }

  playerServing(): boolean {
    return distance(this.state.player, departmentServicePosition()) <= DEPARTMENT_SERVICE_RADIUS;
  }

  isServing(customerId: number): boolean {
    return this.state.departments.tomato.services.some(
      (service) => service.customerId === customerId,
    );
  }

  /** Progress per millisecond of each service slot, in slot order. */
  private rates(department: DepartmentState): number[] {
    const player = this.playerServing();
    const seller = 1 / departmentServiceMs(department);
    const personal = 1 / DEPARTMENT_CONFIG.tomato.personalServiceMs;
    return department.services.map(
      (_, index) =>
        (index < department.staff ? seller : 0) + (player && index === 0 ? personal : 0),
    );
  }

  update(deltaMs: number): void {
    const department = this.state.departments.tomato;
    if (!ap1Enabled(this.state)) {
      department.services = [];
      return;
    }
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    const waiting = this.waitingShoppers();
    const needy = waiting.filter((customer) => remainingCustomerNeed(customer) > 0);
    const needyIds = new Set(needy.map((customer) => customer.id));
    // A shopper who left, walked out or switched products releases its slot; nothing moved yet.
    department.services = department.services.filter((service) => needyIds.has(service.customerId));
    const servers = department.staff || (this.playerServing() ? 1 : 0);
    for (const customer of needy) {
      if (department.services.length >= servers) break;
      if (!this.isServing(customer.id))
        department.services.push({ customerId: customer.id, progress: 0 });
    }
    // Without stock nobody can be served; progress waits instead of being lost.
    if (this.state.shelves.tomato <= 0) return;
    const rates = this.rates(department);
    department.services.forEach((service, index) => {
      const progress = service.progress + deltaMs * rates[index];
      // Whole-step durations should finish on their last step despite float rounding.
      service.progress = progress > 1 - 1e-9 ? 1 : progress;
    });
    const finished: DepartmentService[] = [];
    for (const service of department.services) {
      if (service.progress < 1) continue;
      const customer = this.state.customers.find((entry) => entry.id === service.customerId)!;
      const taken = this.inventory.takeFromShelf('tomato', remainingCustomerNeed(customer));
      // Another slot took the last tomato this step: stay complete until stock returns.
      if (!taken) continue;
      customer.basket.tomato += taken;
      customer.waitTime = 0;
      finished.push(service);
    }
    if (finished.length)
      department.services = department.services.filter((service) => !finished.includes(service));
  }

  views(): readonly DepartmentView[] {
    if (!ap1Enabled(this.state)) return [];
    return DEPARTMENT_IDS.map((id) => this.view(id));
  }

  /**
   * Shoppers whose service advances right now: a seller or the player works on their slot and
   * the stand has stock. A slot the player left before the first hire, or one without stock,
   * keeps its progress but does not advance.
   */
  private progressing(department: DepartmentState): Set<number> {
    if (this.state.shelves.tomato <= 0) return new Set();
    const rates = this.rates(department);
    return new Set(
      department.services
        .filter((_, index) => rates[index] > 0)
        .map((service) => service.customerId),
    );
  }

  private view(id: DepartmentId): DepartmentView {
    const department = this.state.departments[id];
    const stock = this.state.shelves.tomato;
    // Only remaining demand counts: a fully served shopper who waits for a gap to the checkout
    // lane is not stand demand. Every needy shopper is either served or waiting.
    const needy = this.waitingShoppers().filter((customer) => remainingCustomerNeed(customer) > 0);
    const progressing = this.progressing(department);
    const active = needy.filter((customer) => progressing.has(customer.id)).length;
    return {
      id,
      productId: 'tomato',
      position: departmentPosition(),
      servicePosition: departmentServicePosition(),
      qualityLevel: department.quality,
      staffCount: department.staff,
      speedLevel: department.speed,
      developmentStage: departmentStage(department.quality),
      nextStageQuality: nextStageQuality(department.quality),
      salePrice: salePrice(this.state, productById('tomato')!),
      serviceDurationMs: departmentServiceMs(department),
      maxStaff: departmentMaxStaff(department.quality),
      stock,
      stockCapacity: this.state.shelfCapacities.tomato,
      waitingCustomers: needy.length - active,
      activeServices: active,
      upgrades: KINDS.map((kind) => departmentUpgradeView(this.state, department, kind)),
    };
  }

  purchase(id: DepartmentId, kind: DepartmentUpgrade): DepartmentCommandResult {
    if (!ap1Enabled(this.state)) return { ok: false, reason: 'The department prototype is off' };
    if (!DEPARTMENT_IDS.includes(id)) return { ok: false, reason: 'Unknown department' };
    if (!KINDS.includes(kind)) return { ok: false, reason: 'Unknown upgrade' };
    const department = this.state.departments[id];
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
}
