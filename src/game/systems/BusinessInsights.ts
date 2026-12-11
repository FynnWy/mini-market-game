import { cashPointOpen, cashPosition } from '../data/cashPoints';
import { standBuilt, openCheckoutLanes } from '../data/layout';
import { palletReserved } from './SupplySystem';
import { ap1Enabled, departmentServicePosition } from '../data/departments';
import { officeAt } from '../data/office';
import { GAME_CONFIG } from '../data/gameConfig';
import { PRODUCTS } from '../data/products';
import { pickPosition, playerStockSpot, plotAt } from '../data/layout';
import { businessMilestones, nextBusinessGoal } from '../data/career';
import { cartCapacity, upgradeAvailable, upgradeLimit } from '../data/upgrades';
import { itemCount } from './InventorySystem';
import type { GameState, UpgradeId, Vec2 } from '../types';

export function businessInsight(state: GameState): {
  title: string;
  detail: string;
  upgrades: UpgradeId[];
} {
  const waitingStock = state.customers.filter(
    (c) => c.state === 'WAITING_FOR_PRODUCT' && !state.shelves[c.targetProduct],
  ).length;
  const waitingPay = state.customers.filter((c) => ['QUEUEING', 'PAYING'].includes(c.state)).length;
  if (!state.totalServed)
    return {
      title: 'Make your first sale',
      detail: state.supply
        ? `Pick up tomatoes at receiving, fill the stand and serve shoppers before checkout.`
        : ap1Enabled(state)
          ? 'Harvest tomatoes, fill the stand and serve shoppers there. Then help them pay at checkout.'
          : 'Harvest, fill a shelf, then stand beside checkout. Collect the cash afterward.',
      upgrades: ['inventory'],
    };
  if (!state.cashier)
    return {
      title: 'Checkout needs you',
      detail: state.supply
        ? `A cashier lets you keep the stands stocked while customers pay.`
        : 'A cashier frees you to harvest while customers pay.',
      upgrades: ['cashier', 'inventory'],
    };
  if (waitingStock)
    return {
      title: `${waitingStock} shopper${waitingStock === 1 ? '' : 's'} waiting for stock`,
      detail:
        'Restock first. Bigger helper baskets and useful staff priorities can help more than marketing.',
      upgrades: ['helpers', 'helperCapacity', 'helperSpeed'],
    };
  if (waitingPay >= 2)
    return {
      title: 'Checkout is the bottleneck',
      detail: 'A faster cashier clears payments. A second checkout becomes available at level 20.',
      upgrades: ['cashier', 'secondCashier'],
    };
  if (state.customers.length >= cartCapacity(state))
    return {
      title: 'All carts are in use',
      detail: 'More marketing cannot admit shoppers until a cart is free. Consider another cart.',
      upgrades: ['carts'],
    };
  if (!state.upgrades.helpers)
    return {
      title: 'Time for a helping hand',
      detail: state.supply
        ? `Stock workers bring goods from receiving to the stands and return surplus.`
        : 'A helper harvests and stocks while you plan your next department.',
      upgrades: ['helpers', 'inventory'],
    };
  return {
    title: 'Your shop has room to grow',
    detail: state.supply
      ? `Improve deliveries and stand capacity as demand grows.`
      : 'Choose a contract or bring in more customers. Extra plots help when crops, not transport, are limiting you.',
    upgrades: ['customers', 'expansion', 'helperCapacity'],
  };
}

export function recommendedUpgrades(state: GameState): UpgradeId[] {
  return businessInsight(state)
    .upgrades.filter((id) => {
      return state.upgrades[id] < upgradeLimit(state, id) && upgradeAvailable(state, id);
    })
    .slice(0, 3);
}

export function guidanceTarget(state: GameState): { position: Vec2; label: string } | null {
  if (
    state.supply &&
    (state.tutorialStep < 6 || (state.career.cashierStockLesson && !state.career.pinnedGoal))
  ) {
    if (state.tutorialStep >= 5) {
      // Additional checkouts share the cash points referenced by their lane definitions.
      const points = new Set(openCheckoutLanes(state).map(({ cash }) => cash));
      const cash = [...points].find((id) => state.cashStacks[id].amount > 0);
      if (cash) return { position: cashPosition(cash), label: 'Collect cash' };
      if (cashPointOpen(state, 'drive') && state.cashStacks.drive.amount)
        return { position: cashPosition('drive'), label: 'Collect cash' };
    }
    if (state.office.vault > 0)
      return { position: officeAt(state).vaultCollect, label: 'Collect vault cash' };
    const waiting = state.customers.find(({ state: phase }) =>
      ['QUEUEING', 'SECOND_QUEUEING', 'PAYING', 'SECOND_PAYING'].includes(phase),
    );
    if (!state.cashier && waiting) {
      const lane = openCheckoutLanes(state).find(({ id }) => id === (waiting.lane ?? 1));
      if (lane) return { position: lane.cashier, label: 'Serve here' };
    }
    const valid = PRODUCTS.filter(
      (product) => standBuilt(state, product) && state.unlockedProducts.includes(product.id),
    );
    const carried = valid.find(
      ({ id }) => state.inventory[id] && state.shelves[id] < state.shelfCapacities[id],
    );
    if (carried) return { position: playerStockSpot(state, carried), label: 'Stock shelf' };
    const shopper = state.customers.find(
      ({ state: phase, targetProduct }) =>
        phase === 'WAITING_FOR_PRODUCT' && state.shelves[targetProduct] > 0,
    );
    if (shopper)
      return {
        position: playerStockSpot(state, shopper.targetProduct),
        label: `Serve at the stand`,
      };
    if (itemCount(state.inventory) >= state.inventoryCapacity) return null;
    const supply = state.supply;
    const next = valid.find(
      ({ id }) =>
        supply.stock[id] > palletReserved(state, id) &&
        state.shelves[id] < state.shelfCapacities[id],
    );
    return next
      ? { position: pickPosition(state, next.id), label: `Stop briefly to pick up` }
      : null;
  }
  if (state.tutorialStep < 2) return { position: plotAt(state, 'tomato', 0), label: 'Tomatoes' };
  if (state.tutorialStep === 2) {
    const item = PRODUCTS.find((p) => state.inventory[p.id] > 0);
    if (item) return { position: playerStockSpot(state, item), label: 'Stock shelf' };
    return { position: plotAt(state, 'tomato', 0), label: 'Harvest' };
  }
  if (
    state.tutorialStep < 5 ||
    (state.tutorialStep >= 6 && !state.career.pinnedGoal && state.career.cashierStockLesson)
  ) {
    if (!state.cashier && state.customers.some((c) => ['QUEUEING', 'PAYING'].includes(c.state)))
      return { position: GAME_CONFIG.cashierSpot, label: 'Serve here' };
    if (ap1Enabled(state) && state.tutorialStep < 5 && state.shelves.tomato > 0)
      return { position: departmentServicePosition(), label: 'Serve at the stand' };
    const carried = PRODUCTS.find(
      (p) => state.inventory[p.id] > 0 && state.shelves[p.id] < state.shelfCapacities[p.id],
    );
    // If the player is already picking, finish a small useful batch instead
    // of sending them across the store for every single tomato.
    if (
      carried?.kind === 'farm' &&
      state.inventory[carried.id] <
        Math.min(3, state.shelfCapacities[carried.id] - state.shelves[carried.id]) &&
      itemCount(state.inventory) < state.inventoryCapacity
    ) {
      const nearby = state.farms[carried.id].plots.findIndex((plot, i) => {
        if (!plot.ready) return false;
        const p = plotAt(state, carried.id, i);
        return Math.hypot(state.player.x - p.x, state.player.y - p.y) <= 55;
      });
      if (nearby >= 0) return { position: plotAt(state, carried.id, nearby), label: 'Harvest' };
    }
    if (carried) return { position: playerStockSpot(state, carried), label: 'Stock shelf' };
    if (itemCount(state.inventory) >= state.inventoryCapacity) return null;
    const crop = PRODUCTS.find(
      (p) =>
        state.unlockedProducts.includes(p.id) &&
        p.kind === 'farm' &&
        state.farms[p.id].ready > 0 &&
        state.shelves[p.id] < state.shelfCapacities[p.id],
    );
    const readyPlot = crop ? state.farms[crop.id].plots.findIndex((p) => p.ready > 0) : -1;
    return crop && readyPlot >= 0
      ? { position: plotAt(state, crop.id, readyPlot), label: 'Harvest' }
      : null;
  }
  if (state.office.vault > 0)
    return { position: officeAt(state).vaultCollect, label: 'Collect vault cash' };
  if (state.tutorialStep === 5) {
    if (state.office.accountant.carrying)
      return { position: officeAt(state).vaultCollect, label: 'Cash on its way' };
    return { position: GAME_CONFIG.storeCash, label: 'Collect cash' };
  }
  if (state.career.pinnedGoal) return null;
  if (
    businessMilestones(state).some(
      (m) => !state.career.claimed.includes(m.id) && m.progress(state) >= 1,
    )
  )
    return null;
  const goal = nextBusinessGoal(state);
  return goal.target ? { position: goal.target, label: 'Next goal' } : null;
}
