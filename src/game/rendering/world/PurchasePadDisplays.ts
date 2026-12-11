import { compactLayout, plotAt } from '../../data/layout';
import { productById } from '../../data/products';
import { ap1Enabled } from '../../data/departments';
import { upgradeById } from '../../data/upgrades';
import {
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import type { Scene } from 'three';
import { formatMoney } from '../../data/currency';
import {
  LOCKED_AREAS,
  lockedAreaSign,
  PURCHASE_PAD,
  PURCHASE_PADS,
  purchasePadStatus,
  type LockedArea,
  type PurchasePadId,
  type PurchasePadView,
} from '../../data/purchasePads';
import type { OfficeOfferView } from '../../systems/PurchasePadSystem';
import type { GameState, Vec2 } from '../../types';
import { block, label, material, PALETTE as C, ring } from './WorldKit';
import type { WorldLabel } from './WorldKit';

const point = (x: number, y: number, height = 0) =>
  new Vector3((x - 640) / 100, height, (y - 390) / 100);

/** Tile and ring colours per pad status; one tile and one ring keep each pad cheap to draw. */
const TILE = { ready: 0xfff0b5, saving: C.cream, locked: 0xe8ebe1 } as const;
const RING = { ready: 0xe2a62a, saving: C.green, locked: 0xa9b5a9 } as const;
const ARCADE_TILE = { ready: 0xb9e8a4, saving: 0xffe6a3, locked: 0xe0e4dd } as const;
const ARCADE_PRICE = { ready: '#15553b', saving: '#86470a', locked: '#526258' } as const;
const PAD_ICON: Record<string, string> = {
  tomato: '🍅',
  egg: '🥚',
  worker: '👤',
  coin: '💵',
  star: '★',
  leaf: '🌱',
  corn: '🌽',
  carrot: '🥕',
  milk: '🥛',
  bread: '🍞',
  wheat: '🌾',
  coffee: '☕',
  groundCoffee: '☕',
  grilledCorn: '🌽',
  tomatoPaste: '🍅',
  carrotJuice: '🥕',
  cheese: '🧀',
  strawberry: '🍓',
  jam: '🍓',
  machine: '⚙',
  car: '🚗',
  basket: '🛒',
  shelf: '▦',
  play: '➜',
  heart: '♥',
};
const PAD_DEPTH = 1.32;
/** Pads stand as low plinths so floor overlays, such as the checkout area, never cover them. */
const TOP = 0.11;
const UNLOCK_MS = 900;
const BURST_MS = 650;
const revealGeometry = new PlaneGeometry(1, 1);

type PadFace = PurchasePadView | (OfficeOfferView & { cost: number });

function padStatus(view: PadFace, money: number): string {
  if ('upgrade' in view) return purchasePadStatus(view, money);
  return (
    view.requirement ??
    (view.status === 'saving' ? `Need ${formatMoney(view.cost - money)} more` : 'Step on to buy')
  );
}

interface PadVisual {
  root: Group;
  tile: Mesh;
  /** Stand-here circle; while saving it fills like a progress ring. */
  circle: Mesh;
  title: WorldLabel;
  price: WorldLabel;
  status: WorldLabel;
  hold: Mesh;
  /** Sign text is rebuilt only when what it shows changes. */
  signature: string;
  /** Last seen upgrade level and pad spot, to mark a completed purchase. */
  level?: number;
  position?: Vec2;
}

interface BarrierVisual {
  area: LockedArea;
  fence: Group;
  sign: WorldLabel;
  signature: string;
  reveal: Mesh;
  open: boolean | null;
  elapsed: number;
}

interface Burst {
  mesh: Mesh;
  elapsed: number;
}

/**
 * Walk-on price pads and the simple barriers around areas they unlock. Pure presentation:
 * the engine's purchase pad system decides when a pad buys.
 */
export class PurchasePadDisplays {
  private readonly pads = new Map<PurchasePadId, PadVisual>();
  private readonly barriers: BarrierVisual[] = [];
  private readonly bursts: Burst[] = [];
  private compactLabels = false;
  private office?: PadVisual;

  constructor(
    private readonly scene: Scene,
    state: GameState,
  ) {
    if (state.layoutVersion === 9) return;
    for (const area of LOCKED_AREAS) {
      if (!compactLayout(state)) this.barriers.push(this.createBarrier(area));
      else if (area.id === 'eggYard') {
        // The pad is indoors in layout 7. The decorative fence belongs to the outdoor plots.
        const first = plotAt(state, 'egg', 0);
        const plots = Array.from({ length: productById('egg')!.maxPlots }, (_, index) =>
          plotAt(state, 'egg', index),
        );
        this.barriers.push(
          this.createBarrier({
            ...area,
            rect: {
              left: Math.min(...plots.map(({ x }) => x)) - 50,
              right: Math.max(...plots.map(({ x }) => x)) + 50,
              top: first.y - 50,
              bottom: Math.max(...plots.map(({ y }) => y)) + 50,
            },
            gate: { side: 'north', from: first.x - 55, to: first.x + 55 },
          }),
        );
      }
    }
  }

  setCompactLabels(compact: boolean): void {
    this.compactLabels = compact;
  }

  update(
    state: GameState,
    views: readonly PurchasePadView[],
    deltaMs: number,
    reducedMotion = false,
    office?: OfficeOfferView | null,
  ): void {
    const arcade = ap1Enabled(state);
    const officePad = office?.visible ? { ...office, cost: office.price } : undefined;
    const nearby = arcade
      ? [...views, ...(officePad ? [officePad] : [])].reduce<PadFace | undefined>(
          (closest, pad) => {
            const distance = Math.hypot(
              pad.position.x - state.player.x,
              pad.position.y - state.player.y,
            );
            if (distance > 85) return closest;
            return !closest ||
              distance <
                Math.hypot(closest.position.x - state.player.x, closest.position.y - state.player.y)
              ? pad
              : closest;
          },
          undefined,
        )
      : undefined;
    const step = Math.min(100, Math.max(0, deltaMs));
    for (const pad of PURCHASE_PADS) {
      const view = views.find((entry) => entry.id === pad.id);
      let visual = this.pads.get(pad.id);
      const level = state.upgrades[pad.upgrade];
      if (!arcade && visual?.level !== undefined && level > visual.level && visual.position)
        this.burst(visual.position);
      // Pads are built when they first show and released when they retire, so a late-game
      // market does not keep every sign canvas alive.
      if (!view) {
        if (visual) this.release(visual);
        this.pads.delete(pad.id);
        continue;
      }
      if (!visual) {
        visual = this.createPad(pad.id, arcade, Boolean(state.supply));
        this.pads.set(pad.id, visual);
      }
      visual.level = level;
      visual.position = view.position;
      visual.root.visible = true;
      this.updatePad(visual, view, state.money, arcade, nearby === view, Boolean(state.supply));
    }
    if (officePad) {
      this.office ??= this.createPad('office', true, true);
      this.office.root.visible = true;
      this.updatePad(this.office, officePad, state.money, true, nearby === officePad, true);
    } else if (this.office) {
      this.release(this.office);
      this.office = undefined;
    }
    for (const barrier of this.barriers)
      this.updateBarrier(barrier, state, views, step, arcade && reducedMotion);
    for (let index = this.bursts.length - 1; index >= 0; index -= 1) {
      const burst = this.bursts[index];
      burst.elapsed += step;
      const progress = Math.min(1, burst.elapsed / BURST_MS);
      burst.mesh.scale.setScalar(1 + progress * 1.4);
      (burst.mesh.material as MeshBasicMaterial).opacity = 0.9 * (1 - progress);
      if (progress < 1) continue;
      burst.mesh.removeFromParent();
      burst.mesh.geometry.dispose();
      (burst.mesh.material as MeshBasicMaterial).dispose();
      this.bursts.splice(index, 1);
    }
  }

  private updatePad(
    visual: PadVisual,
    view: PadFace,
    money: number,
    arcade: boolean,
    local: boolean,
    ap4: boolean,
  ): void {
    visual.root.position.set((view.position.x - 640) / 100, 0, (view.position.y - 390) / 100);
    if (ap4) {
      const hint =
        view.hold === 0 && (view.status === 'locked' || local) ? padStatus(view, money) : '';
      const signature = `${view.title}|${view.status}|${view.cost}|${hint}`;
      if (signature !== visual.signature) {
        visual.signature = signature;
        visual.tile.material = material(ARCADE_TILE[view.status]);
        visual.title.setText(view.title, ARCADE_PRICE[view.status], '');
        visual.price.setText(formatMoney(view.cost), ARCADE_PRICE[view.status], '');
        visual.status.setText(hint, ARCADE_PRICE[view.status], '#fffdf0');
      }
      visual.status.object.visible = Boolean(hint);
      visual.hold.visible = view.hold > 0;
      visual.hold.geometry.setDrawRange(0, Math.floor(view.hold * 64) * 6);
      return;
    }
    if (arcade) {
      const signature = `${view.title}|${view.status}|${view.cost}`;
      if (signature !== visual.signature) {
        visual.signature = signature;
        visual.tile.material = material(ARCADE_TILE[view.status]);
        const icon =
          view.status === 'locked'
            ? '🔒'
            : 'upgrade' in view
              ? (PAD_ICON[upgradeById(view.upgrade).icon] ?? '＋')
              : '＋';
        visual.title.setText(icon, ARCADE_PRICE[view.status], '');
        visual.price.setText(formatMoney(view.cost), ARCADE_PRICE[view.status], '');
        visual.status.setText(view.title, '#1c4d39', '#fffdf0');
      }
      visual.status.object.visible = local && view.hold === 0;
      visual.hold.visible = view.hold > 0;
      visual.hold.geometry.setDrawRange(0, Math.floor(view.hold * 64) * 6);
      return;
    }
    const short = view.status === 'saving' ? view.cost - money : 0;
    const signature = `${view.title}|${view.status}|${view.cost}|${view.requirement}|${short}|${view.hold > 0}`;
    if (signature !== visual.signature) {
      visual.signature = signature;
      const locked = view.status === 'locked';
      visual.tile.material = material(TILE[view.status]);
      (visual.circle.material as MeshBasicMaterial).color.setHex(RING[view.status]);
      visual.title.setText(view.title.toUpperCase(), '#ffffff', locked ? '#7d8f83' : '#168a65');
      visual.price.setText(formatMoney(view.cost), locked ? '#7d8f83' : '#117054', '');
      visual.status.setText(
        padStatus(view, money).toUpperCase(),
        locked ? '#66756b' : view.status === 'ready' ? '#b45f2c' : '#4b6b58',
        '',
      );
    }
    const arc = view.status === 'saving' ? Math.max(0.02, view.savings) : 1;
    visual.circle.geometry.setDrawRange(0, Math.floor(arc * 64) * 6);
    visual.hold.visible = view.hold > 0;
    visual.hold.geometry.setDrawRange(0, Math.floor(view.hold * 64) * 6);
  }

  private updateBarrier(
    barrier: BarrierVisual,
    state: GameState,
    views: readonly PurchasePadView[],
    step: number,
    reducedMotion: boolean,
  ): void {
    const open = barrier.area.open(state);
    if (barrier.open === null || reducedMotion) barrier.elapsed = open ? UNLOCK_MS : 0;
    else if (open && !barrier.open) barrier.elapsed = 0;
    else if (!open) barrier.elapsed = 0;
    else barrier.elapsed = Math.min(UNLOCK_MS, barrier.elapsed + step);
    barrier.open = open;
    const view = views.find((entry) => entry.id === barrier.area.pad);
    const signature = view ? `${view.title}|${view.cost}` : barrier.signature;
    if (view && signature !== barrier.signature) {
      barrier.signature = signature;
      barrier.sign.setText(lockedAreaSign(view).toUpperCase());
    }
    barrier.sign.object.visible = !open && !this.compactLabels;
    const progress = open ? barrier.elapsed / UNLOCK_MS : 0;
    // Opening sinks the barrier and sweeps a short glow across the new ground.
    barrier.fence.visible = progress < 1;
    barrier.fence.scale.y = 1 - progress;
    barrier.fence.position.y = -0.2 * progress;
    barrier.reveal.visible = open && progress < 1;
    const { rect } = barrier.area;
    const size = 0.35 + 0.65 * Math.sin((progress * Math.PI) / 2);
    barrier.reveal.scale.set(
      ((rect.right - rect.left) / 100) * size,
      ((rect.bottom - rect.top) / 100) * size,
      1,
    );
    (barrier.reveal.material as MeshBasicMaterial).opacity = 0.5 * (1 - progress);
  }

  private createPad(id: PurchasePadId | 'office', arcade: boolean, ap4: boolean): PadVisual {
    const width = arcade ? 0.91 : id === 'expansion' ? 1.5 : 1.0;
    const root = new Group();
    root.name = `purchase-pad-${id}`;
    root.visible = false;
    this.scene.add(root);
    // The tile top stays above the checkout floor overlay (0.081).
    const tile = block(root, 0, TOP / 2, 0.02, width, TOP, arcade ? 0.91 : PAD_DEPTH, TILE.saving);
    const circle = ring(root, PURCHASE_PAD.radius / 100 - 0.03, RING.saving, 0.05);
    circle.position.y = TOP + 0.002;
    circle.visible = !arcade;
    const hold = ring(root, PURCHASE_PAD.radius / 100 + 0.02, C.peach, 0.07);
    hold.position.y = TOP + 0.004;
    hold.visible = false;
    hold.name = `pad:${id}:hold`;
    const flat = (sign: WorldLabel, z: number) => {
      sign.object.rotation.x = -Math.PI / 2;
      sign.object.position.set(0, TOP + 0.006, z);
      return sign;
    };
    const title = flat(
      label(
        root,
        '',
        ap4 ? width - 0.09 : arcade ? 0.44 : width - 0.08,
        ap4 ? 0.22 : arcade ? 0.44 : 0.2,
        {
          id: `pad:${id}:title`,
          kind: 'object',
          mount: 'surface',
          foreground: '#ffffff',
          background: '#168a65',
          border: false,
        },
      ),
      ap4 ? -0.24 : arcade ? -0.19 : -0.52,
    );
    const price = flat(
      label(root, '', ap4 ? width - 0.09 : 0.7, 0.3, {
        id: `pad:${id}:price`,
        kind: 'status',
        mount: 'surface',
        foreground: '#117054',
      }),
      ap4 ? 0.035 : arcade ? 0.23 : 0,
    );
    const status = flat(
      label(root, '', width - 0.08, 0.18, {
        id: `pad:${id}:status`,
        kind: 'status',
        mount: 'surface',
        foreground: '#4b6b58',
      }),
      ap4 ? 0.31 : arcade ? 0.55 : 0.5,
    );
    return { root, tile, circle, title, price, status, hold, signature: '' };
  }

  private createBarrier(area: LockedArea): BarrierVisual {
    const { rect, gate } = area;
    const fence = new Group();
    fence.name = `locked-area-${area.id}`;
    this.scene.add(fence);
    const { left, right, top, bottom } = rect;
    // The north side leaves an opening where the purchase pad stands.
    const runs: Array<[Vec2, Vec2]> = [
      [
        { x: left, y: top },
        { x: gate.from, y: top },
      ],
      [
        { x: gate.to, y: top },
        { x: right, y: top },
      ],
      [
        { x: right, y: top },
        { x: right, y: bottom },
      ],
      [
        { x: right, y: bottom },
        { x: left, y: bottom },
      ],
      [
        { x: left, y: bottom },
        { x: left, y: top },
      ],
    ];
    for (const [from, to] of runs) {
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const count = Math.max(1, Math.ceil(length / 70));
      for (let index = 0; index <= count; index += 1) {
        const at = point(
          from.x + ((to.x - from.x) * index) / count,
          from.y + ((to.y - from.y) * index) / count,
        );
        block(fence, at.x, 0.22, at.z, 0.07, 0.44, 0.07, C.cream);
      }
      const middle = point((from.x + to.x) / 2, (from.y + to.y) / 2);
      const horizontal = from.y === to.y;
      block(
        fence,
        middle.x,
        0.34,
        middle.z,
        horizontal ? length / 100 : 0.045,
        0.07,
        horizontal ? 0.045 : length / 100,
        C.peach,
      );
    }
    this.instance(fence);
    const center = point((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2);
    const sign = label(fence, '', 2.6, 0.3, {
      id: `locked:${area.id}:title`,
      kind: 'area',
      mount: 'surface',
      foreground: '#ffffff',
      background: '#7d8f83',
      border: false,
    });
    sign.object.rotation.x = -Math.PI / 2;
    sign.object.position.set(center.x, 0.03, center.z);
    const reveal = new Mesh(
      revealGeometry,
      new MeshBasicMaterial({ color: C.gold, transparent: true, opacity: 0, depthWrite: false }),
    );
    reveal.name = `unlock-reveal-${area.id}`;
    reveal.rotation.x = -Math.PI / 2;
    reveal.position.set(center.x, 0.03, center.z);
    reveal.renderOrder = 2;
    reveal.visible = false;
    this.scene.add(reveal);
    return { area, fence, sign, signature: '', reveal, open: null, elapsed: 0 };
  }

  /** One draw call per barrier part instead of one per post. */
  private instance(root: Group): void {
    const groups = new Map<string, Mesh[]>();
    for (const child of root.children)
      if (child instanceof Mesh && child.material instanceof MeshStandardMaterial) {
        const key = child.geometry.uuid + child.material.uuid;
        groups.set(key, [...(groups.get(key) ?? []), child]);
      }
    for (const meshes of groups.values()) {
      const instanced = new InstancedMesh(meshes[0].geometry, meshes[0].material, meshes.length);
      meshes.forEach((mesh, index) => {
        mesh.updateMatrix();
        instanced.setMatrixAt(index, new Matrix4().copy(mesh.matrix));
        mesh.removeFromParent();
      });
      instanced.instanceMatrix.needsUpdate = true;
      instanced.computeBoundingSphere();
      root.add(instanced);
    }
  }

  private release(visual: PadVisual): void {
    visual.root.removeFromParent();
    // The tile shares the kit's geometry and colour materials; rings and signs are its own.
    for (const mesh of [visual.circle, visual.hold]) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    for (const sign of [visual.title, visual.price, visual.status]) {
      const signMaterial = sign.object.material as MeshBasicMaterial;
      signMaterial.map?.dispose();
      signMaterial.dispose();
    }
  }

  private burst(at: Vec2): void {
    const mesh = ring(this.scene, PURCHASE_PAD.radius / 100, C.gold, 0.08);
    mesh.position.copy(point(at.x, at.y, 0.09));
    this.bursts.push({ mesh, elapsed: 0 });
  }
}
