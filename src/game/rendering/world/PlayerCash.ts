import { Group, type Object3D, type Vector3 } from 'three';
import { moneyTier, type MoneyTier } from '../../data/currency';
import { CashModels, noteHeight } from './CashVisuals';
import { block } from './WorldKit';

const MAX_NOTES = 8;
const LOW_POWER_NOTES = 5;
const SETTLE_MS = 220;
const SCALE = 1.48;
const VERTICAL_SCALE = 1.65;

interface StackShape {
  height: number;
  count: number;
  tier: MoneyTier;
}

export function playerCashShape(amount: number, lowPower: boolean): StackShape {
  const valid = Number.isFinite(amount) && amount > 0;
  const tier = moneyTier(valid ? amount : 0);
  // Give early earnings visible growth, then compress the span between currency tiers.
  const height = valid
    ? VERTICAL_SCALE *
      Math.min(
        0.46,
        0.045 +
          0.022 * Math.log2(1 + Math.min(amount, 1000) / 5) +
          0.008 * Math.log2(Math.max(1, amount / 1000)),
      )
    : 0;
  const count = valid
    ? Math.max(
        1,
        Math.min(
          lowPower ? LOW_POWER_NOTES : MAX_NOTES,
          Math.round(height / (noteHeight(tier) * SCALE)),
        ),
      )
    : 0;
  return { height, count, tier };
}

/** A bounded visual sample of the spendable balance, in character-local coordinates. */
export class PlayerCash {
  private readonly anchor = new Group();
  private readonly stack = new Group();
  private readonly models: CashModels;
  private amount?: number;
  private lowPower?: boolean;
  private tier = moneyTier(0);
  private count = 0;
  private packedHeight = 1;
  private height = 0;
  private from = 0;
  private to = 0;
  private started = 0;

  constructor(
    parent: Object3D,
    private readonly displayScale = 1,
    private readonly onBack = false,
    private readonly backHeight = 0.52,
  ) {
    this.anchor.name = 'player-cash-anchor';
    if (onBack) {
      this.anchor.position.set(0, 0.29, -0.155);
      block(this.anchor, 0, -0.016, 0.013, 0.265, 0.035, 0.16, 0x9e774e);
    } else this.anchor.position.set(-0.36, 0.19, -0.035);
    this.stack.name = 'player-cash-stack';
    this.stack.scale.setScalar(displayScale);
    this.stack.visible = false;
    this.anchor.add(this.stack);
    parent.add(this.anchor);
    this.models = new CashModels(this.stack, 'player-cash', MAX_NOTES, true);
  }

  update(amount: number, time: number, lowPower: boolean, reducedMotion: boolean): void {
    if (amount !== this.amount || lowPower !== this.lowPower) {
      const first = this.amount === undefined;
      this.amount = amount;
      this.lowPower = lowPower;
      const shape = playerCashShape(amount, lowPower);
      const height = this.onBack ? Math.min(this.backHeight, shape.height) : shape.height;
      this.from = first ? height : this.height;
      this.to = height;
      this.started = time;
      // Keep the existing notes during a full spend so the last stack can settle away.
      const count = shape.count || Math.min(this.count, lowPower ? LOW_POWER_NOTES : MAX_NOTES);
      const tier = shape.count ? shape.tier : this.tier;
      if (count && (count !== this.count || tier !== this.tier)) {
        const thickness = noteHeight(tier) * SCALE;
        for (let index = 0; index < count; index++) {
          const stagger = (index % 3) - 1;
          this.models.write(
            index,
            tier,
            stagger * 0.014,
            (index + 0.5) * thickness,
            0,
            SCALE,
            stagger * 0.13,
          );
        }
        this.tier = tier;
        this.count = count;
        this.packedHeight = thickness * count;
        this.models.present(count);
      }
    }

    const progress = reducedMotion
      ? 1
      : Math.min(1, Math.max(0, (time - this.started) / SETTLE_MS));
    const ease = 1 - (1 - progress) ** 3;
    const bounce = this.to > this.from ? Math.sin(progress * Math.PI) * (1 - progress) * 0.06 : 0;
    this.height = this.from + (this.to - this.from) * ease + bounce;
    this.stack.visible = this.height > 0.001;
    this.stack.scale.y = Math.max(0.001, (this.height / this.packedHeight) * this.displayScale);
    if (!this.stack.visible && this.to === 0 && this.count) {
      this.count = 0;
      this.models.present(0);
    }
    // A preference change while settling should snap to the current balance permanently.
    if (reducedMotion) this.from = this.to;
  }

  target(out: Vector3): Vector3 {
    return this.anchor.localToWorld(out.set(0, this.height * this.displayScale + 0.035, 0));
  }
}
