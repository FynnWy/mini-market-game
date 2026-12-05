import {
  PURCHASE_PAD,
  PURCHASE_PADS,
  purchasePadActive,
  purchasePadViews,
  type PurchasePadId,
  type PurchasePadView,
} from '../data/purchasePads';
import { upgradeAvailable, upgradeCost } from '../data/upgrades';
import type { GameState, UpgradeId, Vec2 } from '../types';

interface PadRuntime {
  /** Set again only once the player has stepped clearly off the pad. */
  armed: boolean;
  holdMs: number;
  position: Vec2;
}

/**
 * Walk-on purchase pads for early upgrades. A pad buys at most once per deliberate entry:
 * the player has to stay on it for a short, visible hold, and it re-arms only after the
 * player has stepped off. Pad state is transient, so a market loaded with the player
 * standing on a pad never buys on its own.
 */
export class PurchasePadSystem {
  private readonly pads = new Map<PurchasePadId, PadRuntime>();

  constructor(
    private readonly state: GameState,
    /** Runs the existing upgrade purchase with feedback placed on the pad. */
    private readonly purchase: (id: UpgradeId, at: Vec2) => boolean,
  ) {}

  update(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) return;
    const { player } = this.state;
    for (const pad of PURCHASE_PADS) {
      if (!purchasePadActive(this.state, pad)) {
        this.pads.delete(pad.id);
        continue;
      }
      const position = pad.position(this.state);
      const distance = Math.hypot(player.x - position.x, player.y - position.y);
      let runtime = this.pads.get(pad.id);
      // A pad seen for the first time, or moved to the next plot, never fires under a
      // player who is already standing on it.
      if (!runtime || runtime.position.x !== position.x || runtime.position.y !== position.y) {
        runtime = { armed: distance > PURCHASE_PAD.radius, holdMs: 0, position };
        this.pads.set(pad.id, runtime);
      }
      if (distance > PURCHASE_PAD.leaveRadius) runtime.armed = true;
      if (distance > PURCHASE_PAD.radius || !runtime.armed) {
        runtime.holdMs = 0;
        continue;
      }
      if (
        !upgradeAvailable(this.state, pad.upgrade) ||
        this.state.money < upgradeCost(this.state, pad.upgrade)
      ) {
        // One explanation per entry: the upgrade system reports the level gate or the gap.
        runtime.armed = false;
        runtime.holdMs = 0;
        this.purchase(pad.upgrade, position);
        continue;
      }
      runtime.holdMs += deltaMs;
      if (runtime.holdMs < PURCHASE_PAD.holdMs) continue;
      runtime.armed = false;
      runtime.holdMs = 0;
      this.purchase(pad.upgrade, position);
    }
  }

  views(): PurchasePadView[] {
    const hold = new Map<PurchasePadId, number>();
    for (const [id, runtime] of this.pads) if (runtime.holdMs) hold.set(id, runtime.holdMs);
    return purchasePadViews(this.state, hold);
  }
}
