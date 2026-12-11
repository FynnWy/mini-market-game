import { Box3, Group, Mesh, type Object3D } from 'three';
import { t } from '../../../i18n';
import type { Ap4LayoutView } from '../../data/ap4Layout';
import type { Layout9View } from '../../data/layout9View';
import { productById } from '../../data/products';
import type { DeliveryView, PalletView } from '../../systems/SupplySystem';
import type { GameState, ProductId, Vec2 } from '../../types';
import { addMarketProp } from '../MarketArt';
import { createProduce } from '../Models';
import { departmentArtMaterial, Shapes } from './DepartmentStandArt';
import { material, label, ring, PALETTE as C } from './WorldKit';
import { worldPosition } from './ap3c/Presentation';
import type { Rect } from '../../data/worldLayout';

interface PalletDisplay {
  root: Group;
  items: Group[];
  plate: ReturnType<typeof label>;
  pickup: ReturnType<typeof ring>;
  rack: Vec2;
  stock?: number;
  filledUntil?: number;
}

export const palletsAt = (pallets: readonly PalletView[], at: Vec2, radius: number) =>
  pallets.reduce<{ pallet: PalletView; distance: number } | undefined>((nearest, pallet) => {
    const distance = Math.hypot(pallet.pick.x - at.x, pallet.pick.y - at.y);
    return distance <= (nearest?.distance ?? radius) ? { pallet, distance } : nearest;
  }, undefined)?.pallet;

export class ReceivingDisplays {
  private readonly root = new Group();
  private readonly racks = new Mesh(undefined, departmentArtMaterial);
  private readonly dock = new Group();
  private readonly delivery: ReturnType<typeof label>;
  private readonly bakery = new Group();
  private readonly spots = new Map<ProductId, PalletDisplay>();
  private readonly returnRing: ReturnType<typeof ring>;
  private readonly returnProgress: ReturnType<typeof ring>;
  private rackLayout?: Pick<Ap4LayoutView, 'receiving'> | Layout9View;
  private lowPower?: boolean;
  private delivered?: number;

  constructor(parent: Object3D, layout: Ap4LayoutView | Layout9View) {
    this.root.name = 'ap4-receiving';
    parent.add(this.root);
    this.root.add(this.racks, this.dock, this.bakery);
    this.racks.name = 'ap4-receiving-racks';

    const door = 'dock' in layout ? layout.dock : layout.doors.find(({ id }) => id === 'dock')!;
    const size = (door.to - door.from) / 100;
    this.dock.position.copy(
      worldPosition({ x: (door.from + door.to) / 2, y: door.line + ('dock' in layout ? 0 : 13) }),
    );
    const dock = new Shapes(false, false);
    dock.box(0, 0.42, 0, size, 0.73, 0.045, 0x637c72);
    for (let y = 0.15; y < 0.77; y += 0.1)
      dock.box(0, y, 0.025, size - 0.08, 0.032, 0.025, 0xa2aba1);
    this.dock.add(new Mesh(dock.finish(), departmentArtMaterial));
    this.delivery = label(this.dock, 'Receiving', 1.15, 0.17, {
      id: 'ap4:receiving',
      kind: 'status',
      mount: 'billboard',
      background: '#315b4c',
      foreground: '#fff8e4',
    });
    this.delivery.object.position.set(0, 0.94, 0.04);
    this.bakery.name = 'ap4-bake-station';
    this.bakery.visible = false;
    if ('bakeStation' in layout) {
      this.bakery.position.copy(worldPosition(layout.bakeStation.at, 0.05));
      addMarketProp(this.bakery, 'machine_oven')?.scale.setScalar(0.82);
    }
    const returnPoint = layout.receiving.returnPoint;
    this.returnRing = ring(this.root, layout.receiving.returnRadius / 100, C.green);
    this.returnRing.position.copy(worldPosition(returnPoint, 0.085));
    const marker = label(this.root, '↩', 0.32, 0.22, {
      id: 'ap4:return',
      kind: 'status',
      mount: 'surface',
      background: '#36846b',
      foreground: '#fff8e4',
    });
    marker.object.position.copy(worldPosition(returnPoint, 0.087));
    marker.object.rotation.x = -Math.PI / 2;
    this.returnProgress = ring(this.root, layout.receiving.returnRadius / 100, C.gold, 0.055);
    this.returnProgress.position.copy(worldPosition(returnPoint, 0.095));
  }

  update(
    layout: Ap4LayoutView | Layout9View,
    pallets: readonly PalletView[],
    delivery: DeliveryView,
    state: GameState,
    progress: number,
  ): void {
    const { receiving } = layout;
    const layout9 = 'modules' in layout ? layout : undefined;
    if (layout !== this.rackLayout || this.lowPower !== state.lowPower) {
      this.rackLayout = layout;
      this.lowPower = state.lowPower;
      const racks =
        'strips' in receiving
          ? receiving.strips.filter(({ open }) => open).map(({ racks }) => racks)
          : receiving.racks;
      const art = new Shapes(false, state.lowPower);
      for (const rack of racks) this.drawRack(art, rack);
      this.racks.geometry.dispose();
      this.racks.geometry = art.finish();
    }
    this.bakery.visible = 'bakeStation' in layout && layout.bakeStation.built;
    const delivered = state.supply!.delivered;
    const restocked = this.delivered !== undefined && delivered > this.delivered;
    this.delivered = delivered;
    const active = palletsAt(pallets, state.player, receiving.pickRadius);
    const hasRoom =
      Object.values(state.inventory).reduce((a, b) => a + b, 0) < state.inventoryCapacity;
    for (const [product, pallet] of this.spots) {
      pallet.root.visible = layout.pallets[product].open;
      if (!pallet.root.visible) pallet.pickup.visible = false;
    }
    for (const view of pallets) {
      const { product, stock, capacity, reserved, refilling } = view;
      if (!layout.pallets[product].open) continue;
      let pallet = this.spots.get(product);
      if (!pallet) {
        const rack =
          layout9?.receiving.strips.find(
            (strip) => strip.module === layout9.pallets[product].module,
          )?.racks ?? ('racks' in receiving ? receiving.racks[0] : undefined);
        if (!rack) continue;
        pallet = this.makePallet(view, rack, Boolean(layout9));
      }
      if (
        restocked &&
        pallet.stock !== undefined &&
        stock > pallet.stock &&
        pallet.stock < capacity
      )
        pallet.filledUntil = state.elapsed + 650;
      pallet.stock = stock;
      const shown = stock
        ? Math.max(1, Math.ceil(pallet.items.length * Math.min(1, stock / capacity)))
        : 0;
      pallet.items.forEach((item, index) => {
        item.visible = index < (state.lowPower ? Math.min(4, shown) : shown);
      });
      const open = stock > reserved;
      const nearPlayer =
        Math.hypot(view.pick.x - state.player.x, view.pick.y - state.player.y) <= 135;
      pallet.pickup.visible =
        (open || active === view) && (!layout9 || !state.lowPower || nearPlayer);
      pallet.plate.object.visible = !layout9 || stock > 0 || nearPlayer;
      const color = active === view && open && hasRoom ? C.green : open ? C.gold : 0x9ca9a2;
      if ('color' in pallet.pickup.material && pallet.pickup.material.color instanceof Object)
        (pallet.pickup.material as ReturnType<typeof material>).color.setHex(color);
      const showReserved = reserved && (!layout9 || active === view);
      const count = `${stock}/${capacity}${showReserved ? ` · ${reserved} ${t('reserved')}` : ''}`;
      if (pallet.plate.object.visible)
        pallet.plate.setText(
          `${t(productById(product)!.name)} · ${count}`,
          '#fff8e4',
          !stock
            ? '#796d62'
            : (pallet.filledUntil ?? 0) > state.elapsed
              ? '#246b89'
              : stock >= capacity
                ? '#28664b'
                : refilling
                  ? '#426673'
                  : '#49665a',
        );
    }
    this.delivery.object.userData.ratePerMinute = delivery.ratePerMinute;
    this.delivery.object.userData.deliveredLastMinute = delivery.deliveredLastMinute;
    this.delivery.setText(
      t('Receiving'),
      '#fff8e4',
      delivery.deliveredLastMinute ? '#28664b' : '#4a675f',
    );
    this.returnProgress.visible = progress > 0;
    this.returnProgress.geometry.setDrawRange(0, Math.floor(progress * 64) * 6);
  }

  transferOrigin(product: ProductId, fallback: Vec2): Vec2 {
    return this.spots.get(product)?.rack ?? fallback;
  }

  private drawRack(art: Shapes, rack: Rect): void {
    const width = (rack.right - rack.left) / 100;
    const depth = (rack.bottom - rack.top) / 100;
    const center = worldPosition({
      x: (rack.left + rack.right) / 2,
      y: (rack.top + rack.bottom) / 2,
    });
    art.box(center.x, 0.12, center.z, width, 0.15, depth, 0x385d54);
    art.box(center.x, 0.38, center.z, width, 0.08, depth, 0xb9a584);
    art.box(center.x, 0.56, center.z - (depth - 0.035) / 2, width, 0.39, 0.035, 0x6a8a7b);
    art.box(center.x, 0.345, center.z + depth * 0.46, width, 0.048, depth * 0.08, 0x355852);
    for (let x = rack.left + 5; x <= rack.right - 3; x += 65) {
      const at = worldPosition({ x, y: (rack.top + rack.bottom) / 2 });
      art.box(at.x, 0.28, at.z, 0.042, 0.47, depth, 0x567566);
    }
  }

  private makePallet({ product, pick }: PalletView, rack: Rect, layout9: boolean): PalletDisplay {
    const root = new Group();
    root.name = `ap4-pallet:${product}`;
    const depth = (rack.bottom - rack.top) / 100;
    const at = {
      x: layout9 ? Math.max(rack.left + 29, Math.min(rack.right - 29, pick.x)) : pick.x,
      y: (rack.top + rack.bottom) / 2,
    };
    root.position.copy(worldPosition(at));
    this.root.add(root);
    const crates = new Shapes(false, false);
    crates.box(0, 0.435, 0, 0.55, 0.035, 0.35, 0xad8150);
    for (const x of [-0.265, 0.265]) crates.box(x, 0.475, 0, 0.035, 0.1, 0.34, 0xe7be82);
    crates.box(0, 0.476, 0.165, 0.54, 0.11, 0.035, 0xdbab70);
    crates.box(0, 0.465, -0.162, 0.52, 0.097, 0.032, 0xbc8856);
    for (const x of [-0.18, 0, 0.18]) crates.box(x, 0.453, 0.183, 0.083, 0.021, 0.012, 0x96643d);
    const crate = new Mesh(crates.finish(), departmentArtMaterial);
    if (layout9) crate.scale.z = depth / 0.38;
    crate.name = 'pallet-crate';
    root.add(crate);
    const bounds = new Box3();
    const items = Array.from({ length: 6 }, (_, index) => {
      const item = createProduce(product);
      item.scale.setScalar(layout9 ? 0.63 : 0.82);
      item.position.set(
        ((index % 3) - 1) * 0.155,
        0.52 + Math.floor(index / 3) * 0.115,
        index < 3 ? 0.02 : -0.07,
      );
      item.rotation.y = index * 0.9;
      if (layout9) {
        item.position.z *= depth / 0.35;
        bounds.setFromObject(item);
        const halfWidth = Math.max(item.position.x - bounds.min.x, bounds.max.x - item.position.x);
        const halfDepth = Math.max(item.position.z - bounds.min.z, bounds.max.z - item.position.z);
        item.scale.multiplyScalar(
          Math.min(
            1,
            (0.28 - Math.abs(item.position.x)) / halfWidth,
            (depth / 2 - Math.abs(item.position.z)) / halfDepth,
          ),
        );
      }
      root.add(item);
      return item;
    });
    const plate = label(root, '', 0.61, 0.12, {
      id: `ap4:pallet:${product}`,
      kind: 'status',
      mount: 'billboard',
      background: '#315b4c',
      foreground: '#fff8e4',
    });
    plate.object.position.set(0, 0.32, 0.24);
    const pickup = ring(this.root, 0.27, C.gold, 0.026);
    pickup.position.copy(worldPosition(pick, 0.085));
    const visual = { root, items, plate, pickup, rack: at };
    this.spots.set(product, visual);
    return visual;
  }
}
