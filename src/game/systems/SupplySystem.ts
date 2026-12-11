import { AP4_PICK_RADIUS, AP4_RETURN_RADIUS } from '../data/ap4Layout';
import { pickOpen, pickPosition, trashPosition } from '../data/layout';
import { GAME_CONFIG } from '../data/gameConfig';
import { PRODUCTS, emptyItems, productById } from '../data/products';
import {
  SUPPLY_CURVES,
  createSupplyState,
  deliveryRate,
  palletCapacity,
} from '../data/supplyEconomy';

export { createSupplyState };
import type { GameEvent, GameState, ItemCounts, ProductId, SupplyState, Vec2 } from '../types';
import { InventorySystem } from './InventorySystem';

/** Goods on pallets that workers have planned to pick (WorkerData.amount on a 'pick' task). */
export function palletReserved(state: GameState, id: ProductId): number {
  return state.workers.reduce(
    (total, worker) =>
      total + (worker.task === 'pick' && worker.product === id ? (worker.amount ?? 0) : 0),
    0,
  );
}

/** A pallet as the renderer and the UI see it (contract §8). */
export interface PalletView {
  product: ProductId;
  pick: Vec2;
  stock: number;
  capacity: number;
  /** Planned by workers on their way; never more than the stock. */
  reserved: number;
  /** Delivery is filling this pallet now. */
  refilling: boolean;
  /** Stock ÷ the last minute's picks, in seconds; null while nothing was picked. */
  coverSeconds: number | null;
}
export interface DeliveryView {
  ratePerMinute: number;
  deliveredLastMinute: number;
}

type Log = { at: number; product: ProductId | null; amount: number };

/**
 * AP4 central supply (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §4–§5). Delivery is the only source of
 * goods: one shared stream, shared among the pallets below capacity by their gap, on game time
 * only. The player picks at a pallet place and gives goods back at the return point; nothing is
 * created or discarded anywhere else.
 *
 * Player rules, chosen so that nothing is booked back and forth:
 * - A pallet place only ever gives goods: standing still (200 ms) within `AP4_PICK_RADIUS` of
 *   the nearest open place takes as much as the basket holds and the pallet has unreserved,
 *   again whenever both allow while the player stays. Walking past never picks.
 * - The return point only ever takes goods: holding on it for `trashHoldTime` puts every carried
 *   item back on its own pallet, once per visit (stepping off re-arms it). Picking is off there,
 *   and the two areas do not overlap.
 */
export class SupplySystem {
  private readonly picks: Log[] = [];
  private readonly deliveries: Log[] = [];
  /** Items delivered to each pallet since this engine started (session only, not saved). */
  readonly deliveredThisSession: ItemCounts = emptyItems();
  private pickElapsed: number = GAME_CONFIG.harvestInterval;
  private returnElapsed = 0;
  private returnUsedThisVisit = false;

  constructor(
    private readonly state: GameState,
    private readonly inventory: InventorySystem,
    private readonly emit: (event: GameEvent) => void = () => {},
  ) {}

  private get supply(): SupplyState {
    return this.state.supply!;
  }

  /** Delivery for one engine step. */
  update(deltaMs: number): void {
    const supply = this.state.supply;
    if (!supply || !Number.isFinite(deltaMs) || deltaMs <= 0) return;
    const budget = (deliveryRate(this.state) * deltaMs) / 60_000;
    const gaps = this.state.unlockedProducts.map((id) => ({
      id,
      gap: Math.max(0, palletCapacity(this.state, id) - supply.stock[id] - supply.refill[id]),
    }));
    const total = gaps.reduce((sum, entry) => sum + entry.gap, 0);
    if (budget <= 0 || total <= 1e-9) return;
    let delivered = 0;
    for (const { id, gap } of gaps) {
      if (gap <= 0) continue;
      supply.refill[id] += Math.min(gap, (budget * gap) / total);
      while (supply.refill[id] >= 1 - 1e-9 && supply.stock[id] < palletCapacity(this.state, id)) {
        supply.stock[id] += 1;
        supply.refill[id] = Math.max(0, supply.refill[id] - 1);
        delivered += 1;
        this.deliveries.push({ at: this.state.elapsed, product: id, amount: 1 });
        this.deliveredThisSession[id] += 1;
      }
      if (supply.stock[id] >= palletCapacity(this.state, id)) supply.refill[id] = 0;
    }
    supply.delivered = Math.min(Number.MAX_SAFE_INTEGER, supply.delivered + delivered);
    this.prune();
  }

  private prune(): void {
    const since = this.state.elapsed - SUPPLY_CURVES.windowMs;
    for (const log of [this.picks, this.deliveries])
      while (log.length && (log[0].at <= since || log.length > 4096)) log.shift();
  }

  /** Unreserved goods on a pallet. */
  available(id: ProductId): number {
    return Math.max(0, this.supply.stock[id] - palletReserved(this.state, id));
  }

  /** The open pallet place of a listed product nearest to `at` within the pick radius. */
  pickPlaceAt(at: Vec2): ProductId | null {
    let best: ProductId | null = null;
    let nearest = AP4_PICK_RADIUS;
    for (const id of this.state.unlockedProducts) {
      if (!pickOpen(this.state, id)) continue;
      const pick = pickPosition(this.state, id);
      const d = Math.hypot(at.x - pick.x, at.y - pick.y);
      if (d <= nearest) {
        nearest = d;
        best = id;
      }
    }
    return best;
  }

  /** Take from a pallet into a basket (player or worker), never more than is there. */
  take(id: ProductId, basket: ItemCounts, amount: number): number {
    const moved = Math.max(0, Math.min(Math.floor(amount), this.supply.stock[id]));
    if (!moved) return 0;
    this.supply.stock[id] -= moved;
    basket[id] += moved;
    this.picks.push({ at: this.state.elapsed, product: id, amount: moved });
    this.prune();
    return moved;
  }

  /** Put a basket's goods of one product back on its pallet. Capacity never refuses a return. */
  giveBack(id: ProductId, basket: ItemCounts): number {
    const moved = basket[id];
    if (moved <= 0) return 0;
    basket[id] = 0;
    this.supply.stock[id] = Math.min(Number.MAX_SAFE_INTEGER, this.supply.stock[id] + moved);
    return moved;
  }

  /**
   * The player's pick and return for one engine step. `stillMs`: how long the player has stood
   * still. Returns a notice to show (full basket at a pallet), or null.
   */
  interactPlayer(deltaMs: number, stillMs: number): (GameEvent & { zone: string }) | null {
    if (!this.state.supply) return null;
    this.pickElapsed = Math.min(GAME_CONFIG.harvestInterval, this.pickElapsed + deltaMs);
    const player = this.state.player;
    const atReturn =
      Math.hypot(player.x - trashPosition(this.state).x, player.y - trashPosition(this.state).y) <=
      AP4_RETURN_RADIUS;
    if (!atReturn) {
      this.returnElapsed = 0;
      this.returnUsedThisVisit = false;
    } else {
      if (this.returnUsedThisVisit || this.inventory.total === 0) this.returnElapsed = 0;
      else {
        this.returnElapsed = Math.min(GAME_CONFIG.trashHoldTime, this.returnElapsed + deltaMs);
        if (this.returnElapsed >= GAME_CONFIG.trashHoldTime) this.returnAll();
      }
      return null;
    }
    const id = this.pickPlaceAt(player);
    if (!id) return null;
    const place = pickPosition(this.state, id);
    this.state.tutorialStep = Math.max(this.state.tutorialStep, 1);
    if (stillMs < 200 || this.pickElapsed < GAME_CONFIG.harvestInterval) return null;
    const amount = Math.min(this.inventory.room, this.available(id));
    if (amount > 0) {
      const moved = this.take(id, this.state.inventory, amount);
      this.pickElapsed = 0;
      this.state.tutorialStep = Math.max(this.state.tutorialStep, 2);
      this.state.career.firstActions.harvest ??= this.state.elapsed;
      this.emit({
        type: 'harvest',
        text: `+${moved} ${productById(id)!.name}`,
        ...place,
        handoff: {
          actor: 'player',
          product: id,
          action: 'take',
          station: { ...place },
          kind: 'pick',
          amount: moved,
        },
      });
      return null;
    }
    return this.inventory.room === 0 && this.available(id) > 0
      ? { type: 'notice', text: 'Basket full — stock a shelf', ...place, zone: `pallet:${id}` }
      : null;
  }

  /** Hold-time progress at the return point, 0–1 (the trash's progress in other layouts). */
  get returnProgress(): number {
    return Math.min(1, this.returnElapsed / GAME_CONFIG.trashHoldTime);
  }

  private returnAll(): void {
    this.returnElapsed = 0;
    this.returnUsedThisVisit = true;
    for (const { id, name } of PRODUCTS) {
      const moved = this.giveBack(id, this.state.inventory);
      if (!moved) continue;
      this.emit({
        type: 'stock',
        text: `−${moved} ${name}`,
        ...trashPosition(this.state),
        handoff: {
          actor: 'player',
          product: id,
          action: 'place',
          station: pickPosition(this.state, id),
          kind: 'return',
          amount: moved,
        },
      });
    }
  }

  palletViews(): PalletView[] {
    const supply = this.state.supply;
    if (!supply) return [];
    this.prune();
    const window = Math.min(SUPPLY_CURVES.windowMs, Math.max(1, this.state.elapsed));
    return this.state.unlockedProducts.map((id) => {
      const capacity = palletCapacity(this.state, id);
      const picked = this.picks
        .filter((entry) => entry.product === id)
        .reduce((sum, entry) => sum + entry.amount, 0);
      return {
        product: id,
        pick: pickPosition(this.state, id),
        stock: supply.stock[id],
        capacity,
        reserved: Math.min(supply.stock[id], palletReserved(this.state, id)),
        refilling: supply.stock[id] < capacity && deliveryRate(this.state) > 0,
        coverSeconds: picked > 0 ? supply.stock[id] / (picked / (window / 1000)) : null,
      };
    });
  }

  deliveryView(): DeliveryView {
    this.prune();
    return {
      ratePerMinute: this.state.supply ? deliveryRate(this.state) : 0,
      deliveredLastMinute: this.deliveries.reduce((sum, entry) => sum + entry.amount, 0),
    };
  }
}
