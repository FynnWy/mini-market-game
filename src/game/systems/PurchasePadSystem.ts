import {
  PURCHASE_PAD,
  PURCHASE_PADS,
  purchasePadActive,
  purchasePadViews,
  type PurchasePadId,
  type PurchasePadView,
} from '../data/purchasePads';
import {
  officePrice,
  officeRequirement,
  officeVisible,
  officeOffered,
  upgradeAvailable,
  upgradeCost,
} from '../data/upgrades';
import { LAYOUT9_OFFICE_SPOTS } from '../data/layout9';
import type { GameState, UpgradeId, Vec2 } from '../types';

/**
 * AP4G-C2: the office annex for sale (GameEngine.getOfficeOffer). Its pad works like every
 * purchase pad: stand on it for `PURCHASE_PAD.holdMs`, and it re-arms only after the player
 * stepped off. The renderer draws it from this view; the engine owns price, gate and money.
 */
export interface OfficeOfferView {
  title: 'Office';
  /** The pad shows from expansion 3 (before it, the annex is not for sale yet). */
  visible: boolean;
  position: Vec2;
  /** Price now: 2.5 income minutes at the player's level (at least 15); `quote` for a purchase. */
  price: number;
  status: 'ready' | 'saving' | 'locked';
  /** 'Locked' before expansion 3, 'Level 15' below player level 15, else null. */
  requirement: string | null;
  /** Wallet progress toward the price, 0–1. */
  savings: number;
  /** Purchase process while the player stands on the pad, 0–1. */
  hold: number;
}

interface PadRuntime {
  /** Set again only once the player has stepped clearly off the pad. */
  armed: boolean;
  holdMs: number;
  position: Vec2;
  /** AP4G-C2: the office price shown when the hold began; the purchase happens only at it. */
  quote?: number;
}

/**
 * Walk-on purchase pads for early upgrades. A pad buys at most once per deliberate entry:
 * the player has to stay on it for a short, visible hold, and it re-arms only after the
 * player has stepped off. Pad state is transient, so a market loaded with the player
 * standing on a pad never buys on its own.
 */
export class PurchasePadSystem {
  private readonly pads = new Map<PurchasePadId, PadRuntime>();

  /** AP4G-C2: the office annex pad, alive while the annex is for sale and visible. */
  private office: PadRuntime | null = null;

  constructor(
    private readonly state: GameState,
    /** Runs the existing upgrade purchase with feedback placed on the pad. */
    private readonly purchase: (id: UpgradeId, at: Vec2) => boolean,
    /**
     * AP4G-C2: buys the office annex with feedback placed on the pad, at `quote` only when given
     * (the price the hold began with).
     */
    private readonly buyOffice: (at: Vec2, quote?: number) => boolean = () => false,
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
    this.updateOffice(deltaMs);
  }

  private updateOffice(deltaMs: number): void {
    if (!officeVisible(this.state)) {
      this.office = null;
      return;
    }
    const position = { ...LAYOUT9_OFFICE_SPOTS.purchasePad };
    const { player } = this.state;
    const distance = Math.hypot(player.x - position.x, player.y - position.y);
    // Like an upgrade pad: a pad seen for the first time never fires under a standing player.
    this.office ??= { armed: distance > PURCHASE_PAD.radius, holdMs: 0, position };
    const runtime = this.office;
    if (distance > PURCHASE_PAD.leaveRadius) runtime.armed = true;
    if (distance > PURCHASE_PAD.radius || !runtime.armed) {
      runtime.holdMs = 0;
      runtime.quote = undefined;
      return;
    }
    const price = officePrice(this.state);
    if (officeRequirement(this.state) || this.state.money < price) {
      // One explanation per entry: the purchase reports the gate or the gap.
      runtime.armed = false;
      runtime.holdMs = 0;
      runtime.quote = undefined;
      this.buyOffice(position);
      return;
    }
    // The price follows the player's level, so it can change while the player stands on the pad.
    // The hold binds the price shown when it began: another price ends the hold without a
    // purchase, and the pad re-arms only once the player has stepped off and sees the new price.
    if (runtime.holdMs > 0 && runtime.quote !== price) {
      runtime.armed = false;
      runtime.holdMs = 0;
      runtime.quote = undefined;
      return;
    }
    if (runtime.holdMs === 0) runtime.quote = price;
    runtime.holdMs += deltaMs;
    if (runtime.holdMs < PURCHASE_PAD.holdMs) return;
    const quote = runtime.quote;
    runtime.armed = false;
    runtime.holdMs = 0;
    runtime.quote = undefined;
    this.buyOffice(position, quote);
  }

  /** AP4G-C2: the office annex offer, or null while the market cannot buy one. */
  officeView(): OfficeOfferView | null {
    if (!officeOffered(this.state)) return null;
    const price = officePrice(this.state);
    const requirement = officeRequirement(this.state);
    return {
      title: 'Office',
      visible: officeVisible(this.state),
      position: { ...LAYOUT9_OFFICE_SPOTS.purchasePad },
      price,
      status: requirement ? 'locked' : this.state.money >= price ? 'ready' : 'saving',
      requirement,
      savings: price > 0 ? Math.min(1, this.state.money / price) : 1,
      hold: Math.min(1, (this.office?.holdMs ?? 0) / PURCHASE_PAD.holdMs),
    };
  }

  views(): PurchasePadView[] {
    const hold = new Map<PurchasePadId, number>();
    for (const [id, runtime] of this.pads) if (runtime.holdMs) hold.set(id, runtime.holdMs);
    return purchasePadViews(this.state, hold);
  }
}
