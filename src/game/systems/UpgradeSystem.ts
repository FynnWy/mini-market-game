import { GAME_CONFIG } from '../data/gameConfig';
import { departmentExtraStock } from '../data/departments';
import { ap2ExtraStock, syncAp2Departments } from '../data/departmentEconomy';
import { PRODUCTS, emptyItems } from '../data/products';
import {
  helperHome,
  helperHubPosition,
  supermarketLayout,
  upgradeFeedbackPosition,
} from '../data/layout';
import {
  UPGRADES,
  upgradeById,
  upgradeAvailable,
  upgradeCost,
  brandRetired,
  requiredPlayerLevel,
  requiredOrders,
  playerLevel,
  SHELF_COLUMNS,
  upgradeLimit,
  officeOffered,
  officePrice,
  officeRequirement,
} from '../data/upgrades';
import { AP4G_S7 } from '../data/ap4Economy';
import { LAYOUT9_OFFICE_SPOTS } from '../data/layout9';
import type { GameEvent, GameState, UpgradeId, Vec2, WorkerData } from '../types';

/**
 * AP4G-C2: the result of an office purchase. `cost` is what was debited. A refusal debits
 * nothing: `unavailable` (not an S7 market, or the annex is owned), `locked` (expansion 3 or
 * player level 15 missing), `changed` (the price differs from the quote the caller showed) or
 * `money`.
 */
export type OfficePurchaseResult =
  | { ok: true; cost: number }
  | { ok: false; reason: 'unavailable' | 'locked' | 'changed' | 'money'; cost: number };
import { EconomySystem } from './EconomySystem';
import { refreshFarmTotals } from './FarmingSystem';

export function createWorker(id: number, hub: Vec2 = GAME_CONFIG.helperHub): WorkerData {
  const position = {
    x: hub.x + (((id - 1) % 4) - 1.5) * 25,
    y: hub.y + Math.floor((id - 1) / 4) * 25,
  };
  return {
    id,
    ...position,
    basket: emptyItems(),
    task: 'idle',
    product: null,
    target: { ...position },
    path: [],
    actionElapsed: 0,
    priority: 'balanced',
  };
}

/** Hiring adds workers; level upgrades preserve all existing workers and their baskets. */
export function syncWorkers(state: GameState): void {
  const desired = Math.min(upgradeById('helpers').maxLevel, state.upgrades.helpers);
  while (state.workers.length < desired) {
    const id = Math.max(0, ...state.workers.map((worker) => worker.id)) + 1;
    const worker = createWorker(id, helperHubPosition(state));
    // Layout 8: two rows of ten along the start bay, clear of the pallet places.
    if (supermarketLayout(state)) {
      Object.assign(worker, helperHome(state, id));
      worker.target = helperHome(state, id);
    }
    state.workers.push(worker);
  }
}

export function applyUpgradeEffects(state: GameState): void {
  state.inventoryCapacity = GAME_CONFIG.playerStartCapacity + state.upgrades.inventory * 4;
  for (const product of PRODUCTS)
    state.shelfCapacities[product.id] =
      product.shelfCapacity + state.upgrades.shelf * SHELF_COLUMNS;
  // AP2: department stages enlarge every stand of the department. AP1: quality stages
  // enlarge the tomato stand; default saves have no extra space.
  if (state.ap2)
    for (const product of PRODUCTS)
      state.shelfCapacities[product.id] += ap2ExtraStock(state, product.id) ?? 0;
  else state.shelfCapacities.tomato += departmentExtraStock(state.departments.tomato);
  state.unlockedProducts = PRODUCTS.filter(
    (product) =>
      product.area <= state.upgrades.expansion &&
      (!product.unlockUpgrade || state.upgrades[product.unlockUpgrade] > 0),
  ).map((product) => product.id);
  // AP2: a department opens with its first stand and brings its starting sellers.
  syncAp2Departments(state);
  state.cashier = state.upgrades.cashier > 0;
  syncWorkers(state);
  refreshFarmTotals(state);
}

export class UpgradeSystem {
  constructor(
    private readonly state: GameState,
    private readonly economy: EconomySystem,
    private readonly emit: (event: GameEvent) => void = () => {},
  ) {}

  /** Purchase pads supply their position; menu purchases use the upgrade position. */
  purchase(id: UpgradeId, at?: Vec2): boolean {
    const upgrade = UPGRADES.find((entry) => entry.id === id);
    if (!upgrade || this.state.upgrades[id] >= upgradeLimit(this.state, id)) return false;
    const { x, y } = at ?? upgradeFeedbackPosition(this.state, id, upgrade.position);
    if (!upgradeAvailable(this.state, id)) {
      this.emit({
        type: 'notice',
        text: brandRetired(this.state, id)
          ? 'Departments set the prices in this market; Premium brand is retired'
          : playerLevel(this.state.xp) < requiredPlayerLevel(this.state, id)
            ? `Reach player level ${requiredPlayerLevel(this.state, id)} to unlock this upgrade`
            : this.state.totalServed < requiredOrders(this.state, id)
              ? `Complete ${requiredOrders(this.state, id)} paid orders before opening this service`
              : 'Unlock the required area or staff first',
        x,
        y,
      });
      return false;
    }
    const cost = upgradeCost(this.state, id);
    if (!this.economy.spend(cost)) {
      this.emit({
        type: 'notice',
        text: `Need $${cost - this.state.money} more`,
        x,
        y,
      });
      return false;
    }
    this.state.upgrades[id] += 1;
    if (id === 'cashier' && this.state.upgrades.cashier === 1)
      this.state.career.cashierStockLesson = true;
    if (id === 'accountant' && this.state.upgrades.accountant === 1)
      this.state.career.accountantCheckpoint = this.state.totalServed;
    this.state.career.firstActions.upgrade ??= this.state.elapsed;
    if (id === 'driveThrough')
      this.state.driveThroughSpawnElapsed = GAME_CONFIG.driveThroughSpawnInterval - 2500;
    applyUpgradeEffects(this.state);
    this.state.tutorialStep = Math.max(this.state.tutorialStep, 6);
    this.emit({
      type: 'upgrade',
      text: `${upgrade.name} · level ${this.state.upgrades[id]}`,
      x,
      y,
      ...(at ? { padPurchase: { amount: cost } } : {}),
    });
    return true;
  }

  /**
   * AP4G-C2: buys the office annex of an S7 market (contract §3) at `officePrice`, through the
   * ledger like every upgrade. With `quote` (the price the caller showed), it buys only at that
   * price. The market records the amount paid (`officeAnnex.paid`), so AP4G-C3 can refund
   * exactly that, once.
   */
  purchaseOffice(at?: Vec2, quote?: number): OfficePurchaseResult {
    const cost = officePrice(this.state);
    if (!officeOffered(this.state)) return { ok: false, reason: 'unavailable', cost };
    const { x, y } = at ?? LAYOUT9_OFFICE_SPOTS.purchasePad;
    if (officeRequirement(this.state)) {
      this.emit({
        type: 'notice',
        text:
          this.state.upgrades.expansion < AP4G_S7.office.expansion
            ? 'Unlock the required area or staff first'
            : `Reach player level ${AP4G_S7.office.playerLevel} to unlock this upgrade`,
        x,
        y,
      });
      return { ok: false, reason: 'locked', cost };
    }
    if (quote !== undefined && quote !== cost) return { ok: false, reason: 'changed', cost };
    if (!Number.isSafeInteger(cost) || !this.economy.spend(cost)) {
      this.emit({ type: 'notice', text: `Need $${cost - this.state.money} more`, x, y });
      return { ok: false, reason: 'money', cost };
    }
    this.state.officeAnnex = { source: 'purchase', paid: cost, at: this.state.elapsed };
    this.state.career.firstActions.upgrade ??= this.state.elapsed;
    applyUpgradeEffects(this.state);
    this.emit({
      type: 'upgrade',
      text: 'Office · level 1',
      x,
      y,
      ...(at ? { padPurchase: { amount: cost } } : {}),
    });
    return { ok: true, cost };
  }
}
