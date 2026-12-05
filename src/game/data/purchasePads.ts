import { formatMoney } from './currency';
import { plotPosition } from './products';
import {
  playerLevel,
  requiredOrders,
  requiredPlayerLevel,
  upgradeById,
  upgradeCost,
  upgradePrerequisitesMet,
} from './upgrades';
import type { Rect } from './worldLayout';
import type { GameState, UpgradeId, Vec2 } from '../types';

/**
 * Physical purchase pads sell the early upgrades on the shop floor. They only start the
 * existing upgrade purchase: prices, level gates and saves stay in the upgrade system.
 */
export type PurchasePadId = 'tomatoPlant' | 'chickenCoop' | 'cashier' | 'helper' | 'expansion';

export const PURCHASE_PAD = {
  /** Standing within this distance of the pad centre starts a purchase. */
  radius: 46,
  /** A pad re-arms only after the player has clearly stepped off it. */
  leaveRadius: 71,
  /** Short, visible purchase process so walking across a pad never buys. */
  holdMs: 900,
} as const;

/** The coop gate faces the promenade, clear of the next tomato plots. */
export const COOP_GATE: Vec2 = { x: 400, y: 1190 };
/** The production department gate faces the promenade outside the entrance. */
export const PRODUCTION_GATE: Vec2 = { x: 1550, y: 1205 };
/** Beside checkout, outside the serving and cash collection circles. */
export const CASHIER_PAD: Vec2 = { x: 1700, y: 960 };
/** Where helpers wait, off the walk between the entrance and the farms. */
export const HELPER_PAD: Vec2 = { x: 1100, y: 1300 };

export interface PurchasePadDefinition {
  id: PurchasePadId;
  upgrade: UpgradeId;
  /** The pad sells levels below this one and disappears once it is owned. */
  untilLevel: number;
  title: (state: GameState) => string;
  position: (state: GameState) => Vec2;
}

export const PURCHASE_PADS: readonly PurchasePadDefinition[] = [
  {
    id: 'tomatoPlant',
    upgrade: 'tomatoPlots',
    untilLevel: upgradeById('tomatoPlots').maxLevel,
    title: () => 'Tomato plant',
    // The starter plant is plot 0, so the next plant grows on the pad's own spot.
    position: (state) => plotPosition('tomato', 1 + state.upgrades.tomatoPlots),
  },
  {
    id: 'chickenCoop',
    upgrade: 'eggPlots',
    untilLevel: upgradeById('eggPlots').maxLevel,
    title: (state) => (state.upgrades.eggPlots ? 'Chicken nest' : 'Chicken coop'),
    position: (state) =>
      state.upgrades.eggPlots ? plotPosition('egg', state.upgrades.eggPlots) : COOP_GATE,
  },
  {
    id: 'cashier',
    upgrade: 'cashier',
    untilLevel: 1,
    title: () => 'Cashier',
    position: () => CASHIER_PAD,
  },
  {
    id: 'helper',
    upgrade: 'helpers',
    untilLevel: 1,
    title: () => 'Harvest helper',
    position: () => HELPER_PAD,
  },
  {
    id: 'expansion',
    upgrade: 'expansion',
    untilLevel: 1,
    title: () => 'Production department',
    position: () => PRODUCTION_GATE,
  },
];

export interface LockedArea {
  id: 'eggYard' | 'production';
  pad: PurchasePadId;
  /** The fenced lot. Barriers are a visual cue only and never block a walk. */
  rect: Rect;
  /** Opening in the barrier where the purchase pad sits. */
  gate: { side: 'north'; from: number; to: number };
  open: (state: GameState) => boolean;
}

export const LOCKED_AREAS: readonly LockedArea[] = [
  {
    id: 'eggYard',
    pad: 'chickenCoop',
    rect: { left: 110, right: 490, top: 1220, bottom: 1450 },
    gate: { side: 'north', from: COOP_GATE.x - 65, to: COOP_GATE.x + 65 },
    open: (state) => state.upgrades.eggPlots > 0,
  },
  {
    id: 'production',
    pad: 'expansion',
    rect: { left: 1360, right: 1740, top: 1220, bottom: 1450 },
    gate: { side: 'north', from: PRODUCTION_GATE.x - 90, to: PRODUCTION_GATE.x + 90 },
    open: (state) => state.upgrades.expansion > 0,
  },
];

export const purchasePadActive = (state: GameState, pad: PurchasePadDefinition): boolean =>
  state.upgrades[pad.upgrade] < Math.min(pad.untilLevel, upgradeById(pad.upgrade).maxLevel);

/** Why the next level cannot be bought yet, as short sign copy, or null when it is open. */
export function purchasePadRequirement(state: GameState, id: UpgradeId): string | null {
  if (!upgradePrerequisitesMet(state, id)) return 'Locked';
  const level = requiredPlayerLevel(state, id);
  if (playerLevel(state.xp) < level) return `Level ${level}`;
  const orders = requiredOrders(state, id);
  if (state.totalServed < orders) return `${state.totalServed}/${orders} orders`;
  return null;
}

export interface PurchasePadView {
  id: PurchasePadId;
  upgrade: UpgradeId;
  title: string;
  position: Vec2;
  /** Owned level of the upgrade; the pad sells the next one. */
  level: number;
  cost: number;
  status: 'ready' | 'saving' | 'locked';
  requirement: string | null;
  /** Wallet progress toward the price, 0–1. */
  savings: number;
  /** Purchase process while the player stands on the pad, 0–1. */
  hold: number;
}

export function purchasePadViews(
  state: GameState,
  hold: ReadonlyMap<PurchasePadId, number> = new Map(),
): PurchasePadView[] {
  return PURCHASE_PADS.filter((pad) => purchasePadActive(state, pad)).map((pad) => {
    const cost = upgradeCost(state, pad.upgrade);
    const requirement = purchasePadRequirement(state, pad.upgrade);
    return {
      id: pad.id,
      upgrade: pad.upgrade,
      title: pad.title(state),
      position: pad.position(state),
      level: state.upgrades[pad.upgrade],
      cost,
      status: requirement ? 'locked' : state.money >= cost ? 'ready' : 'saving',
      requirement,
      savings: cost > 0 ? Math.min(1, state.money / cost) : 1,
      hold: Math.min(1, (hold.get(pad.id) ?? 0) / PURCHASE_PAD.holdMs),
    };
  });
}

/** Sign copy under the price: the gate, the missing amount, or how to buy. */
export function purchasePadStatus(view: PurchasePadView, money: number): string {
  if (view.requirement) return view.requirement;
  if (view.status === 'saving') return `Need ${formatMoney(view.cost - money)} more`;
  return view.hold > 0 ? 'Buying' : 'Step on to buy';
}

/** Floor sign inside a fenced area, priced like the pad at its gate. */
export const lockedAreaSign = (view: PurchasePadView): string =>
  `${view.title} · ${formatMoney(view.cost)}`;

export const purchasePadPosition = (state: GameState, id: PurchasePadId): Vec2 =>
  PURCHASE_PADS.find((pad) => pad.id === id)!.position(state);
