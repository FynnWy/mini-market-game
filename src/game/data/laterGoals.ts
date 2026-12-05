/**
 * Phase 3B goals for the advanced market: the next later unlock with its pad, Premium brand
 * and milestones up to brand 50. New copy here is English only by the project's language
 * policy; Arabic and Sorani fall back to English through t(). Earlier goals in career.ts keep
 * their translations.
 */
import type { BusinessMilestone } from './career';
import { formatMoney } from './currency';
import { MACHINES } from './machines';
import { purchasePadPosition, type PurchasePadId } from './purchasePads';
import {
  playerLevel,
  requiredOrders,
  requiredPlayerLevel,
  upgradeAvailable,
  upgradePrerequisitesMet,
} from './upgrades';
import type { GameState, UpgradeId, Vec2 } from '../types';

interface GoalView {
  title: string;
  detail: string;
  upgrade?: UpgradeId;
  target?: Vec2;
}

const brandGoal = (level: number, title: string, money: number, xp: number) => ({
  id: `brand-${level}`,
  title,
  description: `Raise Premium brand to level ${level}.`,
  rewardMoney: money,
  rewardXp: xp,
  progress: (s: GameState) => s.upgrades.brand / level,
  englishOnly: true,
});
const earnedGoal = (amount: number, title: string, money: number, xp: number) => ({
  id: `earned-${amount}`,
  title,
  description: `Earn ${formatMoney(amount)} in total.`,
  rewardMoney: money,
  rewardXp: xp,
  progress: (s: GameState) => s.totalEarned / amount,
  englishOnly: true,
});
const ordersGoal = (orders: number, title: string, money: number, xp: number) => ({
  id: `orders-${orders}`,
  title,
  description: `Complete ${orders.toLocaleString('en-US')} paid orders.`,
  rewardMoney: money,
  rewardXp: xp,
  progress: (s: GameState) => s.totalServed / orders,
  englishOnly: true,
});
/** Milestones after the first chapters. XP rewards bridge the long late-game levels. */
export const ADVANCED_MILESTONES: BusinessMilestone[] = [
  ordersGoal(100, 'A hundred happy baskets', 150, 150),
  {
    id: 'full-market',
    title: 'The full market',
    description: 'Open all four departments.',
    rewardMoney: 1500,
    rewardXp: 400,
    progress: (s) => s.upgrades.expansion / 4,
    englishOnly: true,
  },
  {
    id: 'made-here',
    title: 'Everything made here',
    description: 'Build all seven machines.',
    rewardMoney: 5000,
    rewardXp: 600,
    progress: (s) => MACHINES.filter((m) => s.upgrades[m.upgrade] > 0).length / MACHINES.length,
    englishOnly: true,
  },
  brandGoal(10, 'Talk of the town', 25_000, 500),
  earnedGoal(1e6, 'Your first million', 50_000, 500),
  ordersGoal(1000, 'A thousand baskets', 100_000, 800),
  brandGoal(20, 'Regional favorite', 2_500_000, 1000),
  {
    id: 'two-lanes',
    title: 'Two lanes open',
    description: 'Open the second checkout.',
    rewardMoney: 5_000_000,
    rewardXp: 1000,
    progress: (s) => s.upgrades.secondCashier,
    englishOnly: true,
  },
  earnedGoal(1e9, 'Your first billion', 50_000_000, 1200),
  ordersGoal(2500, 'Market institution', 250_000_000, 1500),
  brandGoal(30, 'Famous brand', 250_000_000, 1500),
  ordersGoal(5000, 'Five thousand baskets', 2_500_000_000, 2500),
  brandGoal(40, 'National brand', 25_000_000_000, 2500),
  earnedGoal(1e12, 'Your first trillion', 50_000_000_000, 3000),
  brandGoal(50, 'Legendary market', 2_500_000_000_000, 5000),
];

/**
 * The later content in the order a market grows into it. The goal card names the
 * first step that can be bought now and points at its pad; otherwise it explains the nearest
 * gate.
 */
const LATER_UNLOCKS: Array<{
  upgrade: UpgradeId;
  level?: number;
  pad: PurchasePadId;
  title: string;
  detail: string;
  manage: string;
}> = [
  {
    upgrade: 'driveThrough',
    pad: 'driveThrough',
    title: 'Open the drive-through',
    detail: 'Cars and bikes order at the south road.',
    manage: 'Store',
  },
  {
    upgrade: 'corn',
    pad: 'cornFarm',
    title: 'Plant a corn farm',
    detail: 'Corn sells well and later feeds the corn grill.',
    manage: 'Farms',
  },
  {
    upgrade: 'expansion',
    level: 2,
    pad: 'expansion',
    title: 'Open the coffee corner',
    detail: 'Coffee, strawberries and jam.',
    manage: 'Store',
  },
  {
    upgrade: 'coffeeMachine',
    pad: 'coffeeMachine',
    title: 'Build the coffee grinder',
    detail: 'Grind beans into bags of coffee.',
    manage: 'Machines',
  },
  {
    upgrade: 'strawberryBeds',
    pad: 'strawberryBed',
    title: 'Plant strawberries',
    detail: 'A sweet new crop for the coffee corner.',
    manage: 'Farms',
  },
  {
    upgrade: 'jamKettle',
    pad: 'jamKettle',
    title: 'Cook strawberry jam',
    detail: 'Turn strawberries into jars of jam.',
    manage: 'Machines',
  },
  {
    upgrade: 'expansion',
    level: 3,
    pad: 'expansion',
    title: 'Open the carrot garden',
    detail: 'Carrots, wheat, grilled corn, bread and juice.',
    manage: 'Store',
  },
  {
    upgrade: 'grillMachine',
    pad: 'grillMachine',
    title: 'Fire up the corn grill',
    detail: 'Grilled corn is a best seller.',
    manage: 'Machines',
  },
  {
    upgrade: 'wheatPlots',
    pad: 'wheatField',
    title: 'Sow a wheat field',
    detail: 'Wheat feeds the bread oven.',
    manage: 'Farms',
  },
  {
    upgrade: 'breadOven',
    pad: 'breadOven',
    title: 'Bake fresh bread',
    detail: 'Turn wheat into loaves.',
    manage: 'Machines',
  },
  {
    upgrade: 'juicePress',
    pad: 'juicePress',
    title: 'Press carrot juice',
    detail: 'Turn carrots into bottles of juice.',
    manage: 'Machines',
  },
  {
    upgrade: 'expansion',
    level: 4,
    pad: 'expansion',
    title: 'Open the dairy meadow',
    detail: 'Cows, milk and cheese.',
    manage: 'Store',
  },
  {
    upgrade: 'dairyMachine',
    pad: 'dairyMachine',
    title: 'Build the dairy kitchen',
    detail: 'Turn milk into cheese.',
    manage: 'Machines',
  },
  {
    upgrade: 'secondCashier',
    pad: 'secondCheckout',
    title: 'Open a second checkout',
    detail: 'A second staffed lane with its own cash pile.',
    manage: 'Store',
  },
];

function nextUnlock(state: GameState): GoalView | null {
  const open = LATER_UNLOCKS.filter(
    (entry) =>
      state.upgrades[entry.upgrade] < (entry.level ?? 1) &&
      state.upgrades[entry.upgrade] === (entry.level ?? 1) - 1 &&
      upgradePrerequisitesMet(state, entry.upgrade),
  );
  const ready = open.find((entry) => upgradeAvailable(state, entry.upgrade));
  if (ready)
    return {
      title: ready.title,
      detail: `${ready.detail} Step on its pad, or use Manage → ${ready.manage}.`,
      upgrade: ready.upgrade,
      target: purchasePadPosition(state, ready.pad),
    };
  const gated = open[0];
  if (!gated) return null;
  const level = requiredPlayerLevel(state, gated.upgrade);
  const orders = requiredOrders(state, gated.upgrade);
  const gates = [
    orders > state.totalServed && `${state.totalServed}/${orders} orders`,
    level > playerLevel(state.xp) && `reach player level ${level}`,
  ].filter(Boolean) as string[];
  const gate = gates.join(' · ');
  return {
    title: gated.title,
    detail: `${gated.detail} ${gate.charAt(0).toUpperCase()}${gate.slice(1)}, then step on its pad.`,
    upgrade: gated.upgrade,
  };
}

/** The goal card after the coffee corner: the next unlock, then Premium brand. */
export function laterGoal(state: GameState): GoalView | null {
  const unlock = nextUnlock(state);
  if (unlock) return unlock;
  if (state.upgrades.brand < 50)
    return {
      title: 'Grow your premium brand',
      detail: `Brand level ${state.upgrades.brand}/50. Every level raises all prices by 50%. Manage → Store.`,
      upgrade: 'brand',
    };
  return null;
}
