import { customerShelfSpot } from '../data/standSpots';
import { GAME_CONFIG } from '../data/gameConfig';
import { cashPosition } from '../data/cashPoints';
import { productById } from '../data/products';
import {
  helperHome,
  helperHubPosition,
  layoutVersionOf,
  machineLoadingSpot,
  pickOpen,
  pickPosition,
  plotAt,
  queueApproach,
  queueSlot,
  shelfPosition,
  shopperSpot,
  standSpot,
  supermarketLayout,
  trashPosition,
  type LayoutVersion,
} from '../data/layout';
import { officeAt, type VaultAccess } from '../data/office';
import type { GameState, Vec2, WorkerData } from '../types';
import { orderedQueue, queuePosition } from './CustomerSystem';
import { canStand, clearWalk, exitRoute, repairWalk, walkRoute } from './Navigation';
import { restoreOffice } from './OfficeSystem';

/**
 * Legacy saves (before layout 6): one-time relocation onto the layout-6 map. Balances, goods,
 * purchases, XP and encounter outcomes stay intact.
 */
export function migrateLayout(state: GameState): void {
  state.player = { ...GAME_CONFIG.playerStart };
  state.workers.forEach((worker, index) => {
    Object.assign(worker, { x: GAME_CONFIG.helperHub.x + index * 25, y: GAME_CONFIG.helperHub.y });
    worker.target = { x: worker.x, y: worker.y };
    worker.path = [];
    worker.task = 'idle';
    worker.actionElapsed = 0;
  });
  const queue = orderedQueue(state);
  const shelfWaiters = new Map<string, number>();
  state.customers.forEach((customer, index) => {
    const queueIndex = queue.indexOf(customer);
    if (queueIndex >= 0) {
      Object.assign(customer, queuePosition(queueIndex));
      if (customer.state !== 'PAYING') customer.state = 'QUEUEING';
      customer.path = [];
    } else if (
      ['MOVING_TO_SECOND_CHECKOUT', 'SECOND_QUEUEING', 'SECOND_PAYING'].includes(customer.state)
    ) {
      Object.assign(customer, GAME_CONFIG.secondQueueStart);
      if (customer.state !== 'SECOND_PAYING') customer.state = 'SECOND_QUEUEING';
      customer.path = [];
    } else if (customer.state === 'LEAVING') {
      Object.assign(customer, {
        x: GAME_CONFIG.entrance.x + index * 12,
        y: GAME_CONFIG.entrance.y - 65,
      });
      customer.path = exitRoute(state, customer);
    } else if (customer.state === 'ENTERING') {
      Object.assign(customer, {
        x: GAME_CONFIG.customerSpawn.x - index * 30,
        y: GAME_CONFIG.customerSpawn.y,
      });
      customer.path = [
        { ...GAME_CONFIG.cartStation },
        { ...GAME_CONFIG.entranceOutside },
        { ...GAME_CONFIG.entrance },
      ];
    } else {
      const slot = shelfWaiters.get(customer.targetProduct) ?? 0;
      shelfWaiters.set(customer.targetProduct, slot + 1);
      const product = productById(customer.targetProduct)!;
      Object.assign(customer, customerShelfSpot(product, slot));
      customer.state = 'WAITING_FOR_PRODUCT';
      customer.path = [];
    }
  });
  state.driveThroughOrders.forEach((order, index) => {
    order.x =
      GAME_CONFIG.driveThroughVehicleSpot.x + (order.state === 'LEAVING' ? -140 : index * 130);
    order.y = GAME_CONFIG.driveThroughVehicleSpot.y;
  });
  const thief = state.security.thief;
  if (thief) {
    Object.assign(thief, cashPosition(thief.target));
    if (thief.phase === 'APPROACHING') {
      Object.assign(thief, GAME_CONFIG.entranceOutside);
      thief.path = walkRoute(state, thief, cashPosition(thief.target));
    } else if (thief.phase === 'FLEEING') thief.path = exitRoute(state, thief);
    else thief.path = [];
    if (state.security.police) {
      Object.assign(state.security.police, { x: thief.x + 25, y: thief.y });
      state.security.police.path =
        thief.phase === 'ESCORTED' ? exitRoute(state, state.security.police) : [];
    }
  }
}

/** Where a helper's current job takes place in a layout, or null for no job. */
function jobTarget(layout: GameState, worker: WorkerData): Vec2 | null {
  if (worker.task === 'idle' || !worker.product) return null;
  if (worker.task === 'harvest') return plotAt(layout, worker.product, worker.plotIndex ?? 0);
  if (worker.task === 'stock') return standSpot(layout, worker.product, 65);
  // AP4 logistics: the product's pallet place (a closed one sends goods to the return point).
  if (worker.task === 'pick' || worker.task === 'return')
    return pickOpen(layout, worker.product)
      ? pickPosition(layout, worker.product)
      : trashPosition(layout);
  return worker.machine ? machineLoadingSpot(layout, worker.machine) : null;
}

/**
 * One-time move between layout 6 and layout 7 (GameEngine constructor, see engineLayout). Unlike the
 * legacy migration it moves only what has to move: actors that stand in a wall or stand, or
 * cannot reach the shop any more, and actors whose target moved (a shelf, plot, machine or queue
 * slot). Money, goods, baskets, plots, machine buffers, levels, orders, a paying customer's
 * checkout progress, AP1 stand services and drive-through orders stay exactly as saved.
 */
export function relayout(state: GameState, to: LayoutVersion): void {
  const before = { layoutVersion: layoutVersionOf(state) };
  if (before.layoutVersion === to) return;
  state.layoutVersion = to;
  const reachable = (point: Vec2, access: VaultAccess = 'public'): boolean =>
    canStand(state, point, access) &&
    (clearWalk(state, point, GAME_CONFIG.playerStart, access) ||
      walkRoute(state, point, GAME_CONFIG.playerStart, access).length > 0);
  const same = (a: Vec2, b: Vec2) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;

  if (!reachable(state.player, 'manager')) state.player = { ...GAME_CONFIG.playerStart };

  const hub = helperHubPosition(state);
  // Workers walk as staff (in layouts 6 and 7 the same as shoppers; in layout 8 they may stand
  // in the receiving room, where their places are).
  state.workers.forEach((worker, index) => {
    if (!reachable(worker, 'staff')) {
      Object.assign(
        worker,
        supermarketLayout(state)
          ? helperHome(state, worker.id)
          : { x: hub.x + index * 25, y: hub.y },
      );
      worker.path = [];
      if (worker.task === 'idle') worker.target = { x: worker.x, y: worker.y };
    }
    const target = jobTarget(state, worker);
    if (target && !same(target, worker.target)) {
      // Same job (and the same goods in the basket), new place.
      worker.target = target;
      worker.actionElapsed = 0;
      worker.path = walkRoute(state, worker, target, 'staff');
      if (!worker.path.length && !same(worker, target)) {
        worker.task = 'idle';
        worker.product = null;
      }
    } else repairWalk(state, worker, 'staff');
  });

  const queue = orderedQueue(state);
  const shoppers = (product: string) =>
    state.customers
      .filter(
        (entry) =>
          entry.targetProduct === product &&
          ['ENTERING', 'MOVING_TO_SHELF', 'WAITING_FOR_PRODUCT'].includes(entry.state),
      )
      .sort((a, b) => a.id - b.id);
  for (const customer of state.customers) {
    const queueIndex = queue.indexOf(customer);
    if (queueIndex >= 0) {
      const old = queueSlot(before, queueIndex);
      const slot = queueSlot(state, queueIndex);
      if (same(old, slot)) repairWalk(state, customer);
      else if (customer.state === 'MOVING_TO_CHECKOUT' && reachable(customer)) {
        const [first, ...lanes] = queueApproach(state, customer, queueIndex);
        customer.path = [...walkRoute(state, customer, first), ...lanes];
      } else {
        // Waiting in a slot that moved: take the same place in the new snake.
        Object.assign(customer, slot);
        customer.path = [];
        if (customer.state !== 'PAYING') customer.state = 'QUEUEING';
      }
    } else if (['MOVING_TO_SHELF', 'WAITING_FOR_PRODUCT'].includes(customer.state)) {
      const product = productById(customer.targetProduct)!;
      if (same(shelfPosition(before, product), shelfPosition(state, product))) {
        repairWalk(state, customer);
        continue;
      }
      // The stand moved: wait at its new pocket, or walk there.
      const index = shoppers(product.id).indexOf(customer);
      if (customer.state === 'WAITING_FOR_PRODUCT' || !reachable(customer)) {
        Object.assign(customer, shopperSpot(state, product, index));
        customer.path = [];
        customer.state = 'WAITING_FOR_PRODUCT';
      } else customer.path = walkRoute(state, customer, shopperSpot(state, product, index));
    } else repairWalk(state, customer);
  }

  const { thief, police } = state.security;
  if (thief) repairWalk(state, thief);
  if (police) repairWalk(state, police);
  relocateOffice(state, before);
}

/**
 * The office moved with the layout (layouts 8 and 9 place it differently): whoever was inside it
 * takes the same station in the new one, and the accountant's walk is planned again. Money in
 * the bag and the vault stays where it is.
 */
function relocateOffice(state: GameState, before: Pick<GameState, 'layoutVersion'>): void {
  const old = officeAt(before);
  const now = officeAt(state);
  const a = state.office.accountant;
  const moved =
    Math.abs(old.accountantSeat.x - now.accountantSeat.x) > 0.5 ||
    Math.abs(old.accountantSeat.y - now.accountantSeat.y) > 0.5;
  if (!moved) {
    repairWalk(state, a, 'accountant');
    return;
  }
  const { bounds } = old;
  if (a.x >= bounds.left && a.x <= bounds.right && a.y >= bounds.top && a.y <= bounds.bottom)
    Object.assign(
      a,
      ['TO_VAULT', 'DEPOSIT'].includes(a.phase) ? now.vaultDeposit : now.accountantSeat,
    );
  restoreOffice(structuredClone(state.office), state);
}
