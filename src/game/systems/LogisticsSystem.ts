import { GAME_CONFIG } from '../data/gameConfig';
import {
  geometryKey,
  helperHome,
  pickOpen,
  pickPosition,
  shelfPosition,
  standSpot,
  trashPosition,
} from '../data/layout';
import { PRODUCTS, emptyItems } from '../data/products';
import type { GameEvent, GameState, ItemCounts, ProductId, Vec2, WorkerData } from '../types';
import { InventorySystem, itemCount } from './InventorySystem';
import { walkRoute, vaultAccessAllows } from './Navigation';
import { SupplySystem } from './SupplySystem';
import { helperCapacity, helperSpeed } from './WorkerSystem';

type Task = 'pick' | 'stock' | 'return';
/** How often an idle worker without work looks for some (game ms). */
const SEARCH_MS = 250;
/** Cached staff routes kept at most (re-plans from odd points would otherwise grow it). */
const ROUTE_CACHE = 4096;
interface Job {
  task: Task;
  product: ProductId;
  target: Vec2;
  amount?: number;
}

/** Where a worker gives goods of `id` back: its own pallet place, else the return point. */
const returnPlace = (state: GameState, id: ProductId): Vec2 =>
  pickOpen(state, id) ? pickPosition(state, id) : trashPosition(state);

/**
 * AP4 logistics workers (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §5): the existing helpers, with
 * the same count, carry and speed, and three tasks.
 *
 * - `pick`: walk to a pallet place, then take the planned amount. Planning reserves pallet stock
 *   (`WorkerData.amount`, read by `palletReserved`) and stand space at once, so two workers, or
 *   a worker and the player, never plan the same goods twice. Goods leave the pallet only on
 *   arrival; if less is there, the worker takes what is there.
 * - `stock`: carry to the stand and place what fits.
 * - `return`: put what did not fit back on its own pallet.
 *
 * A worker only picks with an empty basket, and a worker holding goods always has a stock or
 * return job, so idle workers never hold goods. Idle workers wait at their place in the start
 * bay. Choice: customers waiting at an empty stand first, then the worker's product priority,
 * then the lowest stand fill (stand + planned ÷ capacity), ties by a per-worker rotation.
 */
export class LogisticsSystem {
  private readonly rotation = new Map<number, number>();
  private readonly nextHomeTry = new Map<number, number>();
  /** An idle worker that found nothing looks again after `SEARCH_MS`. */
  private readonly nextSearch = new Map<number, number>();
  /**
   * Planned stand goods and reserved pallet goods of all workers, by product. Rebuilt after any
   * worker changes task, so a step's many lookups cost one pass over the workers.
   */
  private totals: { planned: ItemCounts; reserved: ItemCounts } | null = null;
  /**
   * Staff routes by their exact ends, for the current geometry. Workers walk between the same
   * few points (pallet places, stand spots, homes), so most plans repeat; a cached plan is the
   * one `walkRoute` returns for those ends, so the cache changes no walk.
   */
  private readonly routes = new Map<string, Vec2[]>();
  private routeGeometry = '';

  constructor(
    private readonly state: GameState,
    private readonly inventory: InventorySystem,
    private readonly supply: SupplySystem,
    private readonly emit: (event: GameEvent) => void = () => {},
  ) {}

  private get plan(): { planned: ItemCounts; reserved: ItemCounts } {
    if (this.totals) return this.totals;
    const planned = emptyItems();
    const reserved = emptyItems();
    for (const worker of this.state.workers) {
      if (!worker.product) continue;
      planned[worker.product] += this.planned(worker);
      if (worker.task === 'pick') reserved[worker.product] += worker.amount ?? 0;
    }
    return (this.totals = { planned, reserved });
  }

  /** What a worker's task adds to its product's stand: a planned pick or the goods it carries. */
  private planned(worker: WorkerData): number {
    if (!worker.product) return 0;
    if (worker.task === 'pick') return worker.amount ?? 0;
    if (worker.task === 'stock') return worker.basket[worker.product];
    return 0;
  }

  /** Stand space not yet planned by other workers. */
  standRoom(id: ProductId, actor?: WorkerData): number {
    const own = actor && actor.product === id ? this.planned(actor) : 0;
    return Math.max(
      0,
      this.state.shelfCapacities[id] - this.state.shelves[id] - (this.plan.planned[id] - own),
    );
  }

  /** Pallet goods nobody has planned yet (the same rule the player's pick uses). */
  private available(id: ProductId): number {
    return Math.max(0, (this.state.supply?.stock[id] ?? 0) - this.plan.reserved[id]);
  }

  private carriedJob(worker: WorkerData): Job | null {
    for (const { id } of PRODUCTS) {
      if (!worker.basket[id]) continue;
      if (this.state.unlockedProducts.includes(id) && this.standRoom(id, worker) > 0)
        return { task: 'stock', product: id, target: standSpot(this.state, id, 65) };
      return { task: 'return', product: id, target: returnPlace(this.state, id) };
    }
    return null;
  }

  private pickJob(worker: WorkerData, id: ProductId): Job | null {
    if (!this.state.unlockedProducts.includes(id) || !pickOpen(this.state, id)) return null;
    const amount = Math.min(
      helperCapacity(this.state),
      this.available(id),
      this.standRoom(id, worker),
    );
    return amount > 0
      ? { task: 'pick', product: id, target: pickPosition(this.state, id), amount }
      : null;
  }

  private chooseJob(worker: WorkerData): Job | null {
    const carried = this.carriedJob(worker);
    if (carried || itemCount(worker.basket) > 0) return carried;
    const listed = this.state.unlockedProducts;
    const urgent = listed.filter(
      (id) =>
        !this.state.shelves[id] &&
        this.state.customers.some(
          (customer) => customer.state === 'WAITING_FOR_PRODUCT' && customer.targetProduct === id,
        ),
    );
    const priority = worker.priority ?? 'balanced';
    const preferred = listed.includes(priority as ProductId) ? [priority as ProductId] : [];
    for (const id of [...urgent, ...preferred]) {
      const job = this.pickJob(worker, id);
      if (job) return job;
    }
    if (!listed.length) return null;
    const start = (this.rotation.get(worker.id) ?? worker.id - 1) % listed.length;
    const rotated = listed.map((_, offset) => listed[(start + offset) % listed.length]);
    const fill = new Map(
      rotated.map((id) => [
        id,
        1 - this.standRoom(id, worker) / Math.max(1, this.state.shelfCapacities[id]),
      ]),
    );
    // Stable sort: equal fill keeps this worker's rotation order.
    for (const id of [...rotated].sort((a, b) => fill.get(a)! - fill.get(b)!)) {
      const job = this.pickJob(worker, id);
      if (!job) continue;
      this.rotation.set(worker.id, (listed.indexOf(id) + 1) % listed.length);
      return job;
    }
    return null;
  }

  private route(from: Vec2, to: Vec2): Vec2[] {
    const geometry = geometryKey(this.state);
    if (geometry !== this.routeGeometry) {
      this.routes.clear();
      this.routeGeometry = geometry;
    }
    const key = `${from.x},${from.y}>${to.x},${to.y}`;
    let path = this.routes.get(key);
    if (!path) {
      path = walkRoute(this.state, from, to, 'staff');
      if (this.routes.size >= ROUTE_CACHE) this.routes.clear();
      this.routes.set(key, path);
    }
    return path.map((point) => ({ ...point }));
  }

  private assign(worker: WorkerData, job: Job): boolean {
    const path = this.route(worker, job.target);
    const there = Math.hypot(worker.x - job.target.x, worker.y - job.target.y) <= 2;
    if (!path.length && !there) return false;
    this.totals = null;
    worker.task = job.task;
    worker.product = job.product;
    worker.machine = undefined;
    worker.plotIndex = undefined;
    worker.amount = job.task === 'pick' ? job.amount : undefined;
    worker.target = { ...job.target };
    worker.actionElapsed = 0;
    worker.path = path;
    return true;
  }

  private idle(worker: WorkerData): void {
    this.totals = null;
    worker.task = 'idle';
    worker.product = null;
    worker.amount = undefined;
    worker.path = [];
    worker.actionElapsed = 0;
  }

  private goHome(worker: WorkerData): void {
    const home = helperHome(this.state, worker.id);
    if (Math.hypot(worker.x - home.x, worker.y - home.y) <= 2) return;
    if ((this.nextHomeTry.get(worker.id) ?? 0) > this.state.elapsed) return;
    this.nextHomeTry.set(worker.id, this.state.elapsed + 1000);
    worker.target = { ...home };
    worker.path = this.route(worker, home);
  }

  private move(worker: WorkerData, deltaMs: number): void {
    let remaining = (helperSpeed(this.state) * deltaMs) / 1000;
    while (worker.path.length && remaining > 0) {
      const point = worker.path[0];
      if (!vaultAccessAllows(worker, point, 'staff', this.state)) break;
      const distance = Math.hypot(point.x - worker.x, point.y - worker.y);
      if (distance <= remaining) {
        worker.x = point.x;
        worker.y = point.y;
        worker.path.shift();
        remaining -= distance;
      } else {
        worker.x += ((point.x - worker.x) / distance) * remaining;
        worker.y += ((point.y - worker.y) / distance) * remaining;
        remaining = 0;
      }
    }
  }

  private handoff(
    worker: WorkerData,
    product: ProductId,
    kind: Task,
    amount: number,
    station: Vec2,
  ): void {
    this.emit({
      type: kind === 'pick' ? 'harvest' : 'stock',
      text: `${kind === 'pick' ? '+' : '−'}${amount}`,
      handoff: {
        actor: worker.id,
        product,
        action: kind === 'pick' ? 'take' : 'place',
        station: { ...station },
        kind,
        amount,
      },
      x: worker.x,
      y: worker.y,
    });
  }

  private act(worker: WorkerData): void {
    const product = worker.product;
    if (!product || worker.task === 'idle') return this.idle(worker);
    this.totals = null;
    if (worker.task === 'pick') {
      const planned = worker.amount ?? 0;
      // Our own reservation is part of the stock; nobody else may take it.
      worker.amount = undefined;
      worker.task = 'idle';
      const moved = this.supply.take(product, worker.basket, planned);
      if (moved) this.handoff(worker, product, 'pick', moved, pickPosition(this.state, product));
    } else if (worker.task === 'stock') {
      const moved = this.inventory.stockFrom(product, worker.basket, worker.basket[product]);
      if (moved) {
        this.handoff(worker, product, 'stock', moved, shelfPosition(this.state, product));
        this.state.career.cashierStockLesson = false;
      }
    } else if (worker.task === 'return') {
      const moved = this.supply.giveBack(product, worker.basket);
      if (moved) this.handoff(worker, product, 'return', moved, pickPosition(this.state, product));
    }
    this.idle(worker);
    // Carried goods go straight on: to the stand, or back where they came from.
    const next = this.carriedJob(worker);
    if (next && !this.assign(worker, next) && next.task === 'stock') {
      const back: Job = {
        task: 'return',
        product: next.product,
        target: returnPlace(this.state, next.product),
      };
      this.assign(worker, back);
    }
  }

  update(deltaMs: number): void {
    if (!this.state.supply || !Number.isFinite(deltaMs) || deltaMs <= 0) return;
    // Other systems (the guard, a load) may have changed tasks since the last step.
    this.totals = null;
    for (const worker of this.state.workers) {
      if (worker.id === this.state.security.guardId) continue;
      if (worker.task === 'idle') {
        const searched =
          (this.nextSearch.get(worker.id) ?? 0) <= this.state.elapsed ||
          itemCount(worker.basket) > 0;
        const job = searched ? this.chooseJob(worker) : null;
        if (!job || !this.assign(worker, job)) {
          // Only a search that found nothing waits; a throttled step keeps the old time.
          if (searched) this.nextSearch.set(worker.id, this.state.elapsed + SEARCH_MS);
          this.goHome(worker);
          this.move(worker, deltaMs);
          continue;
        }
      }
      this.move(worker, deltaMs);
      if (worker.path.length) continue;
      if (Math.hypot(worker.x - worker.target.x, worker.y - worker.target.y) > 2) {
        // Blocked on the way (a new wall): re-plan from here; reservations drop with the task.
        this.idle(worker);
        continue;
      }
      worker.actionElapsed += deltaMs;
      if (worker.actionElapsed >= GAME_CONFIG.harvestInterval) this.act(worker);
    }
  }
}
