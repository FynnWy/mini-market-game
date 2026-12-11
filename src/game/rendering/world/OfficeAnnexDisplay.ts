import { Group, type Object3D } from 'three';
import type { Layout9View } from '../../data/layout9View';
import type { CashLedgerView } from '../../data/cashLedger';
import { cashLabelAmount } from '../../data/cashPoints';
import type { GameState } from '../../types';
import { createCharacter } from '../Models';
import { CashPile } from './CashVisuals';
import { VaultDoorDisplay } from './VaultDoorDisplay';
import { block, label, PALETTE as C, ring } from './WorldKit';
import { worldPosition } from './ap3c/Presentation';

type Annex = Layout9View['office'];

export class OfficeAnnexDisplay {
  readonly root = new Group();
  private readonly accountant = createCharacter('office', 0x709cab);
  private readonly bag = new Group();
  private readonly door: VaultDoorDisplay;
  private readonly pile: CashPile;
  private readonly balance;
  private readonly collection;
  private previous: Annex['accountantSeat'];

  constructor(parent: Object3D, office: Annex) {
    this.root.name = 'office-annex';
    this.root.visible = false;
    parent.add(this.root);
    this.previous = office.accountantSeat;
    const { left, right, top, bottom } = office.desk;
    const desk = new Group();
    desk.name = 'office-annex-desk';
    desk.position.copy(worldPosition({ x: (left + right) / 2, y: (top + bottom) / 2 }));
    const width = (right - left) / 100;
    const depth = (bottom - top) / 100;
    block(desk, 0, 0.43, 0, width, 0.08, depth, 0xcda676);
    for (const x of [-width * 0.39, width * 0.39])
      block(desk, x, 0.23, 0, 0.08, 0.37, depth * 0.79, 0x355d59);
    block(desk, -width * 0.21, 0.62, -depth * 0.23, width * 0.44, 0.24, 0.056, 0x365353);
    block(desk, -width * 0.21, 0.62, -depth * 0.15, width * 0.39, 0.18, 0.015, 0x9cc8b0);
    block(desk, width * 0.24, 0.487, depth * 0.13, width * 0.28, 0.027, depth * 0.35, 0xfff0d7);
    this.root.add(desk);
    const title = label(desk, 'Office', 0.57, 0.15, {
      id: 'office:annex:title',
      kind: 'area',
      mount: 'billboard',
      background: '#315b4c',
      foreground: '#fff8e4',
    });
    title.object.position.set(0, 0.88, 0);
    this.door = new VaultDoorDisplay(this.root, office.vaultDoor);

    const deposit = new Group();
    deposit.name = 'vault-cash-stacks';
    deposit.position.copy(worldPosition(office.vaultDeposit));
    this.root.add(deposit);
    this.pile = new CashPile(deposit, 'vault-banknotes', {
      capacity: 18,
      columns: 3,
      rows: 1,
      growthUnit: 50,
      base: 0.09,
      scale: 0.8,
    });
    this.collection = ring(this.root, 0.25, C.gold, 0.035);
    this.collection.name = 'vault-collection';
    this.collection.position.copy(worldPosition(office.vaultCollect, 0.087));
    this.balance = label(deposit, '', 0.64, 0.18, {
      id: 'office:annex:vault',
      kind: 'status',
      mount: 'billboard',
      background: '#fff6db',
      foreground: '#31664f',
    });
    this.balance.object.position.set(0, 0.63, 0);
    this.accountant.group.name = 'office-accountant';
    this.accountant.group.scale.setScalar(1.05);
    this.root.add(this.accountant.group);
    this.bag.name = 'accountant-cash-bag';
    this.bag.position.set(0, 0.29, 0.11);
    block(this.bag, 0, 0, 0, 0.21, 0.17, 0.1, 0xae8555);
    block(this.bag, 0, 0.091, 0, 0.18, 0.026, 0.09, 0x398564);
    this.accountant.group.add(this.bag);
  }

  update(
    state: GameState,
    office: Annex,
    ledger: CashLedgerView,
    time: number,
    reduced: boolean,
  ): void {
    this.root.visible = office.owned;
    if (!office.owned) return;
    this.door.update(state);
    const actor = state.office.accountant;
    const dx = actor.x - this.previous.x;
    const dy = actor.y - this.previous.y;
    const moving = Math.hypot(dx, dy) > 0.01;
    const seated = actor.phase === 'DESK' || actor.phase === 'PAPERWORK';
    this.accountant.group.visible = state.upgrades.accountant > 0;
    this.accountant.group.position.copy(worldPosition(actor));
    if (seated) this.accountant.setFacing(0, -1);
    else if (moving) this.accountant.setFacing(dx, dy);
    this.accountant.setOfficePose?.(seated ? 'paperwork' : ledger.bag ? 'carrying' : 'walking');
    this.accountant.animate(reduced ? 0 : time, moving && !reduced);
    this.previous = { x: actor.x, y: actor.y };
    this.bag.visible = ledger.bag > 0;
    this.pile.update(ledger.vault, 0, state.lowPower ? 10 : undefined);
    this.collection.visible = this.balance.object.visible = ledger.vault > 0;
    if (ledger.vault > 0) this.balance.setText(cashLabelAmount(ledger.vault));
  }
}
