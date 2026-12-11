import { formatMoney } from './currency';
import { MACHINES } from './machines';
import { plotCount, plotPosition } from './products';
import {
  COMPACT_PADS,
  ap4gLayout,
  compactLayout,
  machinePosition,
  plotAt,
  supermarketLayout,
} from './layout';
import { AP4_PADS, ap4ListingPadAt } from './ap4Layout';
import {
  LAYOUT9_OFFICE_SPOTS,
  LAYOUT9_PADS,
  layout9ListingPadAt,
  layout9OfficeOwned,
} from './layout9';
import { officePoint } from './office';
import {
  playerLevel,
  requiredOrders,
  requiredPlayerLevel,
  upgradeById,
  upgradeCost,
  upgradeLimit,
  upgradePrerequisitesMet,
} from './upgrades';
import type { Rect } from './worldLayout';
import type { GameState, ProductId, UpgradeId, Vec2 } from '../types';

/**
 * Physical purchase pads sell the early upgrades on the shop floor. They only start the
 * existing upgrade purchase: prices, level gates and saves stay in the upgrade system.
 */
export type PurchasePadId =
  | 'tomatoPlant'
  | 'chickenCoop'
  | 'cashier'
  | 'helper'
  | 'expansion'
  // Phase 3B: later farms, machines, checkouts and staff.
  | 'cornFarm'
  | 'cornPlot'
  | 'coffeePlant'
  | 'strawberryBed'
  | 'carrotBed'
  | 'wheatField'
  | 'dairyCow'
  | 'pasteMachine'
  | 'coffeeMachine'
  | 'grillMachine'
  | 'jamKettle'
  | 'breadOven'
  | 'juicePress'
  | 'dairyMachine'
  | 'secondCheckout'
  | 'driveThrough'
  | 'driveRunner'
  | 'driveCashier'
  | 'marketing'
  | 'accountant';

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
/** The coffee corner opens at the grinder lot, on the promenade like the production gate. */
export const COFFEE_GATE: Vec2 = { x: 1950, y: 1190 };
/** Where the second checkout will stand, south of its counter. */
export const SECOND_CHECKOUT_PAD: Vec2 = { x: 1830, y: 990 };
/** Beside the drive-through lane, off the central path to the service window. */
export const DRIVE_PAD: Vec2 = { x: 1230, y: 2250 };
export const DRIVE_CASHIER_PAD: Vec2 = { x: 1230, y: 2120 };
/** In front of the marketing and accountant desks in the back office. */
export const MARKETING_PAD: Vec2 = { x: -695, y: 505 };
export const ACCOUNTANT_PAD: Vec2 = { x: -55, y: 485 };
/** Expansion areas by the level they open, with the spot where each is bought. */
export const EXPANSION_AREAS = [
  { title: 'Production department', position: PRODUCTION_GATE },
  { title: 'Coffee corner', position: COFFEE_GATE },
  { title: 'Carrot garden', position: plotPosition('carrot', 0) },
  { title: 'Dairy meadow', position: plotPosition('milk', 0) },
] as const;

export interface PurchasePadDefinition {
  id: PurchasePadId;
  upgrade: UpgradeId;
  /** The pad sells levels below this one and disappears once it is owned. */
  untilLevel: number;
  /** Extra condition for showing the pad; unmet prerequisites always hide it. */
  when?: (state: GameState) => boolean;
  title: (state: GameState) => string;
  position: (state: GameState) => Vec2;
}

/**
 * A farm pad on the next free plot: the new plant, bed or animal appears on its spot. Layouts 8
 * and 9 (AP4) have no plots: the pad lists the product in front of its stand's place, and
 * plot-only upgrades are not sold there (upgradeLimit).
 */
/** Where an AP4 listing pad stands now (layout 9: at its section, or at its module's gate). */
const listingPad = (state: GameState, product: ProductId): Vec2 =>
  ap4gLayout(state) ? layout9ListingPadAt(state, product) : ap4ListingPadAt(state, product);

function plotPad(id: PurchasePadId, product: ProductId, upgrade: UpgradeId): PurchasePadDefinition {
  return {
    id,
    upgrade,
    untilLevel: upgradeById(upgrade).maxLevel,
    title: () => upgradeById(upgrade).name,
    position: (state) =>
      supermarketLayout(state)
        ? listingPad(state, product)
        : plotAt(state, product, plotCount(state, product)),
  };
}

export const PURCHASE_PADS: readonly PurchasePadDefinition[] = [
  {
    id: 'tomatoPlant',
    upgrade: 'tomatoPlots',
    untilLevel: upgradeById('tomatoPlots').maxLevel,
    title: () => 'Tomato plant',
    // The starter plant is plot 0, so the next plant grows on the pad's own spot.
    position: (state) => plotAt(state, 'tomato', 1 + state.upgrades.tomatoPlots),
  },
  {
    id: 'chickenCoop',
    upgrade: 'eggPlots',
    untilLevel: upgradeById('eggPlots').maxLevel,
    title: (state) =>
      state.supply ? 'Egg stand' : state.upgrades.eggPlots ? 'Chicken nest' : 'Chicken coop',
    position: (state) =>
      ap4gLayout(state)
        ? { ...LAYOUT9_PADS.egg }
        : supermarketLayout(state)
          ? { ...AP4_PADS.chickenCoop }
          : state.upgrades.eggPlots
            ? plotAt(state, 'egg', state.upgrades.eggPlots)
            : compactLayout(state)
              ? { ...COMPACT_PADS.chickenCoop }
              : COOP_GATE,
  },
  {
    id: 'cashier',
    upgrade: 'cashier',
    // Hire, then the seven original service levels.
    untilLevel: 8,
    title: () => 'Cashier',
    position: (state) =>
      ap4gLayout(state)
        ? { ...LAYOUT9_PADS.cashier }
        : supermarketLayout(state)
          ? { ...AP4_PADS.cashier }
          : compactLayout(state)
            ? { ...COMPACT_PADS.cashier }
            : CASHIER_PAD,
  },
  {
    id: 'helper',
    upgrade: 'helpers',
    // The first three helpers; the advanced team grows in Manage.
    untilLevel: 3,
    // AP4: helpers stock stands from the pallets.
    title: (state) => (state.supply ? 'Stock worker' : 'Harvest helper'),
    position: (state) =>
      ap4gLayout(state)
        ? { ...LAYOUT9_PADS.helper }
        : supermarketLayout(state)
          ? { ...AP4_PADS.helper }
          : compactLayout(state)
            ? { ...COMPACT_PADS.helper }
            : HELPER_PAD,
  },
  {
    id: 'expansion',
    upgrade: 'expansion',
    untilLevel: EXPANSION_AREAS.length,
    title: (state) => EXPANSION_AREAS[Math.min(3, state.upgrades.expansion)].title,
    position: (state) => {
      const level = Math.min(3, state.upgrades.expansion);
      if (ap4gLayout(state)) return { ...LAYOUT9_PADS.expansion };
      return supermarketLayout(state)
        ? { ...AP4_PADS.expansion[level] }
        : compactLayout(state)
          ? { ...COMPACT_PADS.expansion[level] }
          : EXPANSION_AREAS[level].position;
    },
  },
  // Phase 3B. Titles reuse the upgrade names, which every language already has.
  {
    id: 'cornFarm',
    upgrade: 'corn',
    untilLevel: 1,
    title: () => upgradeById('corn').name,
    position: (state) =>
      supermarketLayout(state) ? listingPad(state, 'corn') : plotAt(state, 'corn', 0),
    // The corn lot lies past the egg yard, so it shows once the coop is open.
    when: (state) => state.upgrades.eggPlots > 0,
  },
  plotPad('cornPlot', 'corn', 'cornPlots'),
  plotPad('coffeePlant', 'coffee', 'coffeePlots'),
  plotPad('strawberryBed', 'strawberry', 'strawberryBeds'),
  plotPad('carrotBed', 'carrot', 'carrotPlots'),
  plotPad('wheatField', 'wheat', 'wheatPlots'),
  plotPad('dairyCow', 'milk', 'cowPlots'),
  ...MACHINES.map((machine): PurchasePadDefinition => ({
    id: machine.upgrade as PurchasePadId,
    upgrade: machine.upgrade,
    // Only the build: later levels stay in Manage, so loading a machine never buys.
    untilLevel: 1,
    title: () => upgradeById(machine.upgrade).name,
    // South of the machine's ground plate, clear of its stand spot once it is built. Layout 8:
    // in front of the processed product's stand place (the build lists the product).
    position: (state) => {
      if (supermarketLayout(state)) return listingPad(state, machine.output);
      const at = machinePosition(state, machine);
      return { x: at.x, y: at.y + 105 };
    },
  })),
  {
    id: 'secondCheckout',
    upgrade: 'secondCashier',
    untilLevel: 1,
    title: () => upgradeById('secondCashier').name,
    position: (state) =>
      ap4gLayout(state)
        ? { ...LAYOUT9_PADS.secondCheckout }
        : supermarketLayout(state)
          ? { ...AP4_PADS.secondCheckout }
          : compactLayout(state)
            ? { ...COMPACT_PADS.secondCheckout }
            : SECOND_CHECKOUT_PAD,
  },
  {
    id: 'driveThrough',
    upgrade: 'driveThrough',
    untilLevel: 1,
    title: () => upgradeById('driveThrough').name,
    position: () => DRIVE_PAD,
    when: (state) => state.upgrades.expansion > 0,
  },
  {
    id: 'driveRunner',
    upgrade: 'driveRunner',
    untilLevel: 1,
    title: () => upgradeById('driveRunner').name,
    // The service pad's spot: a player still standing there starts disarmed.
    position: () => DRIVE_PAD,
  },
  {
    id: 'driveCashier',
    upgrade: 'driveCashier',
    untilLevel: 1,
    title: () => upgradeById('driveCashier').name,
    position: () => DRIVE_CASHIER_PAD,
  },
  {
    id: 'marketing',
    upgrade: 'customers',
    untilLevel: 13,
    title: () => upgradeById('customers').name,
    // Layout 9: just inside the entrance (AP4G O2); it never depends on the office.
    position: (state) =>
      ap4gLayout(state) ? { ...LAYOUT9_PADS.marketing } : officePoint(state, MARKETING_PAD),
  },
  {
    id: 'accountant',
    upgrade: 'accountant',
    untilLevel: 5,
    title: () => upgradeById('accountant').name,
    position: (state) =>
      ap4gLayout(state)
        ? { ...LAYOUT9_OFFICE_SPOTS.accountantPad }
        : officePoint(state, ACCOUNTANT_PAD),
    // Layout 9: the pad stands in the annex, so it shows once the market owns it.
    when: (state) => !ap4gLayout(state) || layout9OfficeOwned(state),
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
  state.upgrades[pad.upgrade] < Math.min(pad.untilLevel, upgradeLimit(state, pad.upgrade)) &&
  upgradePrerequisitesMet(state, pad.upgrade) &&
  (pad.when?.(state) ?? true);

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
