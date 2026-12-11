import { Group } from 'three';
import { PRODUCTS, emptyItems } from '../data/products';
import type { ItemCounts, ProductId } from '../types';

export interface CarriedGoodsOptions {
  lowPower: boolean;
  reducedMotion: boolean;
  ap4?: boolean;
  layout9?: boolean;
}

const MODEL_LIMIT = 6;
const LOW_POWER_LIMIT = 4;
const SETTLE_MS = 180;

interface LayerMotion {
  item: Group;
  fromY: number;
  toY: number;
  fromScale: number;
  toScale: number;
  bounce: number;
}

/** Visual samples of the player load, shared by the authored rig and its fallback. */
export class CarriedGoods {
  readonly contents = new Group();
  private readonly pool = new Map<ProductId, Group[]>();
  private key?: string;
  private mode?: string;
  private quantity = 0;
  private motions: LayerMotion[] = [];
  private startedAt?: number;
  carrying = false;

  constructor(
    private readonly createProduce: (id: ProductId) => Group,
    private readonly mixLegacyGoods = true,
  ) {
    this.contents.name = 'player-tray-items';
  }

  get visible(): boolean {
    return this.contents.children.length > 0;
  }

  setInventory(items: Partial<ItemCounts>, options?: CarriedGoodsOptions): void {
    const mode = options
      ? `${options.layout9 ? 'layout9' : options.ap4 ? 'ap4' : 'compact'}${options.lowPower ? '-low' : ''}`
      : 'flight';
    const key = [mode, options?.reducedMotion, ...PRODUCTS.map(({ id }) => items[id] ?? 0)].join(
      ':',
    );
    if (key === this.key) return;
    this.key = key;

    const stocked = PRODUCTS.filter(({ id }) => (items[id] ?? 0) > 0);
    const quantity = stocked.reduce((sum, { id }) => sum + (items[id] ?? 0), 0);
    const animate = options && !options.reducedMotion && mode === this.mode;
    const change = quantity - this.quantity;
    const shrinking = change < 0;
    this.mode = mode;
    this.quantity = quantity;
    this.carrying = quantity > 0;

    const limit = options?.lowPower ? LOW_POWER_LIMIT : MODEL_LIMIT;
    const mixGoods = Boolean(options) || this.mixLegacyGoods;
    const samples = mixGoods ? stocked.slice(0, limit).map(({ id }) => id) : [];
    for (const { id } of stocked) {
      const remaining = Math.min(limit - samples.length, (items[id] ?? 0) - Number(mixGoods));
      for (let index = 0; index < remaining; index++) samples.push(id);
    }

    const previous = new Set(this.contents.children as Group[]);
    const used = emptyItems();
    const motions: LayerMotion[] = [];
    // More goods still look heavier once the model budget is reached.
    const extraHeight = Math.min(0.055, Math.log2(Math.max(5, quantity) / 5) * 0.024);
    const step = (0.125 + extraHeight) * (options?.lowPower ? 1.17 : 1);
    samples.forEach((id, index) => {
      const models = this.pool.get(id) ?? [];
      const slot = used[id]++;
      const item = (models[slot] ??= this.createProduce(id));
      this.pool.set(id, models);
      const wasVisible = previous.delete(item);
      const fromY = item.position.y;
      const fromScale = item.scale.x;
      if (options?.ap4) {
        const side = index % 2 === 0 ? -1 : 1;
        const layer = Math.floor(index / 2);
        const single = index % 2 === 0 && index === samples.length - 1;
        item.position.set(
          single ? 0 : side * 0.075,
          0.1 + layer * (options.layout9 ? 0.088 : 0.117 + extraHeight),
          layer * 0.012,
        );
        item.rotation.set(0, side * 0.14, side * 0.035);
        item.scale.setScalar(options.layout9 ? 0.94 : 1.02);
      } else if (options) {
        const stagger = index % 2 === 0 ? -1 : 1;
        item.position.set(index === 0 ? 0 : stagger * 0.035, 0.1 + step * index, index * 0.006);
        item.rotation.set(0, stagger * 0.17, stagger * 0.035);
        item.scale.setScalar(1.15 + extraHeight * 1.2);
      } else {
        placeFlightGoods(item, index, samples.length);
      }
      if (animate) {
        motions.push({
          item,
          fromY: wasVisible ? fromY : item.position.y - 0.095,
          toY: item.position.y,
          fromScale: wasVisible ? fromScale : 0.25,
          toScale: item.scale.x,
          bounce: Math.sign(change) * 0.085 * ((index + 1) / samples.length),
        });
      }
      this.contents.add(item);
    });

    let room = limit - samples.length;
    for (const item of previous) {
      if (animate && shrinking && room > 0) {
        room--;
        motions.push({
          item,
          fromY: item.position.y,
          toY: Math.max(0.05, item.position.y - 0.08),
          fromScale: item.scale.x,
          toScale: 0,
          bounce: 0,
        });
      } else {
        item.removeFromParent();
      }
    }
    this.motions = motions;
    this.startedAt = undefined;
    this.sample(0);
  }

  animate(time: number): void {
    if (!this.motions.length) return;
    this.startedAt ??= time;
    const progress = Math.min(1, Math.max(0, (time - this.startedAt) / SETTLE_MS));
    this.sample(progress);
    if (progress === 1) this.motions = [];
  }

  private sample(progress: number): void {
    const ease = 1 - (1 - progress) ** 3;
    const pulse = Math.sin(progress * Math.PI) * (1 - progress);
    for (const { item, fromY, toY, fromScale, toScale, bounce } of this.motions) {
      item.position.y = fromY + (toY - fromY) * ease + bounce * pulse;
      item.scale.setScalar(fromScale + (toScale - fromScale) * ease);
      if (progress === 1 && toScale === 0) item.removeFromParent();
    }
  }
}

function placeFlightGoods(item: Group, index: number, count: number): void {
  const layer = Math.floor(index / 2);
  const right = index % 2 === 1;
  const single = !right && index === count - 1;
  item.scale.setScalar(0.88);
  item.position.set(single ? 0 : right ? 0.087 : -0.087, 0.075 + 0.13 * layer, 0.022 * layer);
  item.rotation.set(0, right ? 0.18 : -0.14, 0);
}
