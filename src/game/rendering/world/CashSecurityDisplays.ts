import { ap1Enabled } from '../../data/departments';
import { Group, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, Vector3 } from 'three';
import type { Scene } from 'three';
import { CASH_POINTS, cashPointOpen, cashLabelAmount } from '../../data/cashPoints';
import { GAME_CONFIG } from '../../data/gameConfig';
import type { CashPointId, GameState, Vec2 } from '../../types';
import { createCharacter } from '../Models';
import type { CharacterModel } from '../Models';
import { block, label, ring, PALETTE as C } from './WorldKit';
import type { WorldLabel } from './WorldKit';
import { addMarketProp } from '../MarketArt';
import { CashPile, CHECKOUT_TRAY_HEIGHT } from './CashVisuals';
import type { RewardEffects } from './RewardEffects';

const world = (point: Vec2, height = 0) =>
  new Vector3((point.x - 640) / 100, height, (point.y - 390) / 100);

export class CashSecurityDisplays {
  private readonly stacks = new Map<
    CashPointId,
    { root: Group; tray: Mesh; pile: CashPile; status: WorldLabel; spot: Mesh; shownAmount: number }
  >();
  private readonly capture: Mesh;
  private readonly net = new Group();
  private thief?: CharacterModel;
  private police?: CharacterModel;
  private trap?: Mesh;
  private bag?: Group;
  private previousThief: Vec2 = { x: 0, y: 0 };
  private previousPolice: Vec2 = { x: 0, y: 0 };

  constructor(
    private readonly scene: Scene,
    player: Group,
  ) {
    this.capture = ring(scene, GAME_CONFIG.netRadius / 100, 0xe68850, 0.035);
    this.capture.name = 'net-capture-area';
    this.capture.visible = false;
    this.net.name = 'player-catching-net';
    this.net.position.set(0.16, 0.2, 0.08);
    block(this.net, 0, 0.15, 0.11, 0.024, 0.44, 0.024, C.wood).rotation.x = 0.6;
    const head = new Group();
    head.position.set(0, 0.34, 0.26);
    head.rotation.x = -0.45;
    this.net.add(head);
    head.add(
      new Mesh(
        new RingGeometry(0.155, 0.175, 24),
        new MeshBasicMaterial({ color: C.cream, side: 2 }),
      ),
    );
    for (let index = -2; index <= 2; index++) {
      const offset = index * 0.052;
      const span = 2 * Math.sqrt(0.155 ** 2 - offset ** 2);
      block(head, offset, 0, 0, 0.006, span, 0.006, C.white);
      block(head, 0, offset, 0, span, 0.006, 0.006, C.white);
    }
    player.add(this.net);
    this.net.visible = false;
  }

  private createStack(id: CashPointId, position: Vec2, arcade: boolean): void {
    const root = new Group();
    root.name = `cash-stack-${id}`;
    root.position.copy(world(position));
    this.scene.add(root);
    const tray = arcade
      ? block(root, 0, 0.082, 0, 0.93, 0.045, 0.52, 0x275f48)
      : block(root, 0, 0.08, 0, 0.76, 0.09, 0.48, C.wood);
    tray.name = 'checkout-cash-tray';
    const pile = new CashPile(root, 'checkout-banknotes', {
      capacity: arcade ? 16 : 12,
      columns: 2,
      rows: 1,
      growthUnit: arcade ? 2 : 5,
      minimumNotes: arcade ? 4 : 3,
      base: arcade ? 0.107 : CHECKOUT_TRAY_HEIGHT,
      scale: arcade ? 1.72 : 1.22,
    });
    const spot = ring(root, GAME_CONFIG.cashCollectRadius / 100, C.gold, 0.035);
    spot.position.y = 0.075;
    const status = label(root, '', 0.56, 0.16, {
      id: `cash:${id}:status`,
      kind: 'status',
      mount: 'surface',
      foreground: '#154e37',
      background: '#fff6db',
    });
    status.object.position.set(-0.63, 0.34, -0.05);
    status.object.rotation.x = -0.55;
    status.object.visible = false;
    this.stacks.set(id, { root, tray, pile, status, spot, shownAmount: 0 });
  }

  update(
    state: GameState,
    time: number,
    rewards: RewardEffects,
    checkoutCash?: Record<'store' | 'second', Vec2>,
  ): void {
    const arcade = ap1Enabled(state);
    for (const { id, position } of CASH_POINTS) {
      if (cashPointOpen(state, id) && !this.stacks.has(id))
        this.createStack(id, id === 'drive' ? position : (checkoutCash?.[id] ?? position), arcade);
      const visual = this.stacks.get(id);
      if (!visual) continue;
      visual.root.visible = cashPointOpen(state, id);
      const cash = state.cashStacks[id];
      const { amount, lift } = rewards.pile(id, cash.amount, time);
      visual.pile.update(amount, lift, arcade && state.lowPower ? 10 : undefined);
      visual.tray.visible = !arcade || amount > 0;
      visual.spot.visible = cash.amount > 0;
      if (amount !== visual.shownAmount) {
        visual.shownAmount = amount;
        visual.status.object.visible = amount > 0;
        if (amount > 0) visual.status.setText(cashLabelAmount(amount), '#154e37', '#fff6db');
      }
    }
    const encounter = state.security.thief;
    const chasing = Boolean(
      encounter && ['APPROACHING', 'STEALING', 'FLEEING'].includes(encounter.phase),
    );
    this.capture.visible = chasing;
    this.net.visible = chasing;
    this.capture.position.copy(world(state.player, 0.09));
    (this.capture.material as MeshBasicMaterial).color.setHex(
      encounter &&
        state.netReady &&
        Math.hypot(state.player.x - encounter.x, state.player.y - encounter.y) <=
          GAME_CONFIG.netRadius
        ? C.green
        : 0xe68850,
    );
    if (encounter && !this.thief) {
      this.thief = createCharacter('customer', 0x3c4961);
      this.thief.group.name = 'cash-thief';
      block(this.thief.group, 0, 0.548, 0.072, 0.13, 0.037, 0.012, 0x273041);
      this.bag = new Group();
      this.bag.position.set(-0.13, 0.23, -0.12);
      if (!addMarketProp(this.bag, 'satchel')) {
        block(this.bag, 0, 0, 0, 0.2, 0.22, 0.17, C.wood);
        block(this.bag, 0, 0.12, 0, 0.11, 0.035, 0.1, C.cream);
      }
      this.thief.group.add(this.bag);
      this.trap = new Mesh(
        new SphereGeometry(0.31, 12, 8),
        new MeshBasicMaterial({ color: C.white, wireframe: true, transparent: true, opacity: 0.8 }),
      );
      this.trap.position.y = 0.32;
      this.trap.scale.y = 1.3;
      this.thief.group.add(this.trap);
      this.scene.add(this.thief.group);
    }
    if (this.thief) {
      this.thief.group.visible = Boolean(encounter);
      if (encounter) {
        this.thief.group.position.copy(world(encounter));
        const dx = encounter.x - this.previousThief.x,
          dy = encounter.y - this.previousThief.y;
        if (dx || dy) this.thief.setFacing(dx, dy);
        this.thief.animate(time, Math.hypot(dx, dy) > 0.01);
        this.trap!.visible = encounter.phase === 'CAUGHT';
        this.bag!.visible = encounter.stolen > 0;
        this.previousThief = { ...encounter };
      }
    }
    if (state.security.police && !this.police) {
      this.police = createCharacter('customer', 0x3b6ca0);
      this.police.group.name = 'police-officer';
      block(this.police.group, 0, 0.64, 0, 0.18, 0.065, 0.16, 0x294e79);
      block(this.police.group, 0, 0.613, 0.075, 0.17, 0.018, 0.11, 0x233041);
      block(this.police.group, 0, 0.27, 0.07, 0.16, 0.025, 0.025, 0x233041);
      block(this.police.group, -0.035, 0.38, 0.09, 0.035, 0.04, 0.012, C.gold);
      this.scene.add(this.police.group);
    }
    if (this.police) {
      const officer = state.security.police;
      this.police.group.visible = Boolean(officer);
      if (officer) {
        this.police.group.position.copy(world(officer));
        const dx = officer.x - this.previousPolice.x,
          dy = officer.y - this.previousPolice.y;
        if (dx || dy) this.police.setFacing(dx, dy);
        this.police.animate(time, Math.hypot(dx, dy) > 0.01);
        this.previousPolice = { ...officer };
      }
    }
  }
}
