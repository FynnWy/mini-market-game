/**
 * Phase 3B goals for the advanced market: the next later unlock with its pad, Premium brand
 * and milestones up to brand 50. New copy here is English only by the project's language
 * policy; Arabic and Sorani fall back to English through t(). Earlier goals in career.ts keep
 * their translations.
 */
import { AP4_LATER_COPY } from './ap4Goals';
import type { BusinessMilestone } from './career';
import { formatMoney } from './currency';
import {
  AP2_CURVES,
  DEPARTMENTS,
  ap2BookedSales,
  departmentOpen,
  departmentPricing,
  levelCost,
  nextMilestone,
  stageOf,
} from './departmentEconomy';
import { standSpot } from './layout';
import { MACHINES } from './machines';
import { purchasePadPosition, type PurchasePadId } from './purchasePads';
import {
  playerLevel,
  requiredOrders,
  requiredPlayerLevel,
  upgradeAvailable,
  upgradeGateMet,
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

/** Highest department quality of an AP2 market (0 outside AP2). */
const bestQuality = (s: GameState): number =>
  s.ap2 ? Math.max(...DEPARTMENTS.map(({ id }) => s.ap2!.departments[id].quality)) : 0;
const bestQualityGoal = (quality: number, title: string, money: number, xp: number) => ({
  id: `ap2-quality-${quality}`,
  title,
  description: `Raise one department to quality ${quality}.`,
  rewardMoney: money,
  rewardXp: xp,
  progress: (s: GameState) => bestQuality(s) / quality,
  englishOnly: true,
});
/** Every department of the economy at this stage, counted department by department. */
const everyStageGoal = (stage: number, title: string, money: number, xp: number) => ({
  id: `ap2-every-stage-${stage}`,
  title,
  description: `Develop every department to stage ${stage}.`,
  rewardMoney: money,
  rewardXp: xp,
  progress: (s: GameState) =>
    s.ap2
      ? DEPARTMENTS.filter(({ id }) => stageOf(s.ap2!.departments[id].quality) >= stage).length /
        DEPARTMENTS.length
      : 0,
  englishOnly: true,
});
const ap2Earned = (amount: number, title: string, money: number, xp: number) => ({
  ...earnedGoal(amount, title, money, xp),
  id: `ap2-earned-${amount}`,
  description: `Sell ${formatMoney(amount)} worth of goods. Rewards do not count.`,
  // Sales only (`Ap2State.bookedSales`): a reward never brings a sales goal, and its reward,
  // closer, the feedback loop decision D11 rules out.
  progress: (s: GameState) => ap2BookedSales(s) / amount,
});
const ap2Orders = (orders: number, title: string, money: number, xp: number) => ({
  ...ordersGoal(orders, title, money, xp),
  id: `ap2-orders-${orders}`,
});

/**
 * AP2 markets replace the Premium brand goals and their brand-scale rewards (decision D11).
 * Each money reward is a fixed amount of about one minute of the income the production-code
 * simulation books when the goal is reached without department rewards; the list is in that
 * order. Fixed amounts never grow with the market they speed up, sales goals ignore rewards
 * (`ap2BookedSales`), and the simulation with rewards claimed shows the lead they give fading
 * (docs/AP2A_DEPARTMENT_ECONOMY.md §8).
 */
export const AP2_MILESTONES: BusinessMilestone[] = [
  ordersGoal(100, 'A hundred happy baskets', 500, 150),
  bestQualityGoal(AP2_CURVES.milestones[0], 'A department develops', 500, 200),
  {
    id: 'full-market',
    title: 'The full market',
    // In AP2 'department' means a production family; the store expansions keep their name.
    description: 'Expand the store all four times.',
    rewardMoney: 25_000,
    rewardXp: 400,
    progress: (s) => s.upgrades.expansion / 4,
    englishOnly: true,
  },
  bestQualityGoal(50, 'Known for quality', 33_000, 500),
  {
    id: 'made-here',
    title: 'Everything made here',
    description: 'Build all seven machines.',
    rewardMoney: 65_000,
    rewardXp: 600,
    progress: (s) => MACHINES.filter((m) => s.upgrades[m.upgrade] > 0).length / MACHINES.length,
    englishOnly: true,
  },
  everyStageGoal(3, 'Every department grows', 70_000, 800),
  ap2Earned(1e6, 'Your first million', 125_000, 500),
  ap2Orders(1000, 'A thousand baskets', 190_000, 800),
  {
    id: 'ap2-two-lanes',
    title: 'Two lanes open',
    description: 'Open the second checkout.',
    rewardMoney: 330_000,
    rewardXp: 1000,
    progress: (s) => s.upgrades.secondCashier,
    englishOnly: true,
  },
  {
    // Below the cost of the hires it asks for, so hiring for the reward never pays (AP3C: four
    // sellers per stand cost $163.5K at the cheapest department, tomatoes).
    id: 'ap2-full-team',
    title: 'A full team',
    description: `Hire ${AP2_CURVES.maxStaff} sellers for one department.`,
    rewardMoney: 150_000,
    rewardXp: 800,
    progress: (s) =>
      s.ap2
        ? Math.min(
            1,
            Math.max(...DEPARTMENTS.map(({ id }) => s.ap2!.departments[id].staff)) /
              AP2_CURVES.maxStaff,
          )
        : 0,
    englishOnly: true,
  },
  bestQualityGoal(100, 'Market landmark', 530_000, 1000),
  everyStageGoal(6, 'A market of specialists', 1_900_000, 1500),
  ap2Earned(1e8, 'A hundred million', 4_500_000, 1200),
  ap2Orders(5000, 'Five thousand baskets', 12_500_000, 2500),
  bestQualityGoal(250, 'Famous department', 20_000_000, 2500),
  ap2Earned(1e10, 'Ten billion', 125_000_000, 3000),
  bestQualityGoal(AP2_CURVES.maxQuality, 'Legendary department', 300_000_000, 5000),
];

/**
 * AP2 goal card: the open department whose next milestone is cheapest to reach, pointing at
 * its stand. Null outside AP2 or when every department is at the quality cap.
 */
export function departmentGoal(state: GameState): GoalView | null {
  const market = state.ap2;
  if (!market) return null;
  let best: { cost: number; view: GoalView } | null = null;
  for (const definition of DEPARTMENTS) {
    if (!departmentOpen(state, definition)) continue;
    const quality = market.departments[definition.id].quality;
    const milestone = nextMilestone(quality);
    if (milestone === null) continue;
    let cost = 0;
    for (let level = quality; level < milestone; level++)
      cost += levelCost(definition, 'quality', level, departmentPricing(state));
    if (best && cost >= best.cost) continue;
    best = {
      cost,
      view: {
        title: `Develop the ${definition.name.toLowerCase()} department`,
        detail: `Quality ${quality}/${milestone}: each milestone doubles its prices and adds a seller place. ${formatMoney(cost)} to go; use the panel at its stand.`,
        target: standSpot(state, definition.products[0]),
      },
    };
  }
  return best?.view ?? null;
}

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
      upgradeGateMet(state, entry.upgrade),
  );
  // AP4: the same ids list a product, from the Products tab (ap4Goals.ts).
  const copy = (entry: (typeof LATER_UNLOCKS)[number]) => {
    const ap4 = state.supply ? AP4_LATER_COPY[entry.upgrade] : undefined;
    return ap4 ? { ...entry, ...ap4, manage: 'Products' } : entry;
  };
  const found = open.find((entry) => upgradeAvailable(state, entry.upgrade));
  const ready = found && copy(found);
  if (ready)
    return {
      title: ready.title,
      detail: `${ready.detail} Step on its pad, or use Manage → ${ready.manage}.`,
      upgrade: ready.upgrade,
      target: purchasePadPosition(state, ready.pad),
    };
  const gated = open[0] && copy(open[0]);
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

/**
 * The goal card after the coffee corner: the next unlock, then Premium brand (AP2: the next
 * department milestone).
 */
export function laterGoal(state: GameState): GoalView | null {
  const unlock = nextUnlock(state);
  if (unlock) return unlock;
  if (state.ap2) return departmentGoal(state);
  if (state.upgrades.brand < 50)
    return {
      title: 'Grow your premium brand',
      detail: `Brand level ${state.upgrades.brand}/50. Every level raises all prices by 50%. Manage → Store.`,
      upgrade: 'brand',
    };
  return null;
}
