import { Color, Group, InstancedMesh, Matrix4, Vector3, type Object3D } from 'three';
import { moneyTier, type MoneyTier } from '../../data/currency';
import { block, material } from './WorldKit';

export const VAULT_CASH_STACK = { x: -160, y: 1015 } as const;

const NOTE_WIDTH = 0.27;
const NOTE_DEPTH = 0.166;

export function cashModelCount(amount: number, capacity: number, dollarsPerNote: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const notes = Math.min(amount, 1000) / dollarsPerNote;
  return Math.min(capacity, Math.ceil(notes + 4 * Math.log10(Math.max(1, amount / 1000))));
}

export function noteHeight(tier: MoneyTier): number {
  return tier.id === 'base' ? 0.017 : 0.064 + Math.log10(tier.value) * 0.002;
}

/** Reuses the market's rounded block geometry with two draw calls per batch. */
export class CashModels {
  private readonly notes: InstancedMesh;
  private readonly bands: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly rotation = new Matrix4();
  private readonly color = new Color();

  constructor(parent: Object3D, name: string, capacity: number, moving = false) {
    const template = block(new Group(), 0, 0, 0, 1, 1, 1, 0xffffff);
    this.notes = new InstancedMesh(template.geometry, material(0xffffff), capacity);
    this.notes.name = name;
    this.bands = new InstancedMesh(template.geometry, material(0xffffff), capacity);
    this.bands.name = `${name}:bands`;
    this.notes.frustumCulled = this.bands.frustumCulled = !moving;
    this.notes.count = this.bands.count = 0;
    this.notes.visible = this.bands.visible = false;
    parent.add(this.notes, this.bands);
  }

  write(
    index: number,
    tier: MoneyTier,
    x: number,
    y: number,
    z: number,
    scale: number,
    yaw = 0,
  ): void {
    const width = NOTE_WIDTH * scale;
    const depth = NOTE_DEPTH * scale;
    const height = noteHeight(tier) * scale;
    this.rotation.makeRotationY(yaw);
    this.matrix
      .copy(this.rotation)
      .scale(this.size.set(width, height, depth))
      .setPosition(x, y, z);
    this.notes.setMatrixAt(index, this.matrix);
    this.notes.setColorAt(index, this.color.setHex(tier.color));
    const bundled = tier.id !== 'base';
    this.size.set(
      width * (bundled ? 0.24 : 0.36),
      bundled ? height + 0.006 : 0.004,
      bundled ? depth + 0.005 : depth * 0.47,
    );
    this.matrix
      .copy(this.rotation)
      .scale(this.size)
      .setPosition(x, bundled ? y : y + height / 2, z);
    this.bands.setMatrixAt(index, this.matrix);
    this.bands.setColorAt(index, this.color.setHex(bundled ? 0xffedba : 0xc5e38e));
  }

  present(count: number): void {
    for (const mesh of [this.notes, this.bands]) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (mesh.frustumCulled) mesh.boundingSphere = null;
    }
  }

  private readonly size = new Vector3();
}

interface CashLayout {
  capacity: number;
  columns: number;
  rows: number;
  dollarsPerNote: number;
  base: number;
  scale: number;
}

export class CashPile {
  private readonly models: CashModels;
  private lastAmount = -1;

  constructor(
    parent: Object3D,
    name: string,
    private readonly layout: CashLayout,
  ) {
    this.models = new CashModels(parent, name, layout.capacity);
  }

  update(amount: number): void {
    if (amount === this.lastAmount) return;
    this.lastAmount = amount;
    const { capacity, columns, rows, dollarsPerNote, base, scale } = this.layout;
    const count = cashModelCount(amount, capacity, dollarsPerNote);
    const tier = moneyTier(amount);
    const bundled = tier.id !== 'base';
    for (let index = 0; index < count; index++) {
      const layer = Math.floor(index / (columns * rows));
      const x = ((index % columns) - (columns - 1) / 2) * (NOTE_WIDTH - 0.01) * scale;
      const z = ((Math.floor(index / columns) % rows) - (rows - 1) / 2) * 0.25 * scale;
      const y = base + layer * (noteHeight(tier) * scale + 0.008);
      this.models.write(index, tier, x, y, z, scale, bundled ? 0 : ((index % 3) - 1) * 0.14);
    }
    this.models.present(count);
  }
}
