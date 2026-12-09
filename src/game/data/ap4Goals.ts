/**
 * AP4 goal copy (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §6.3). The goal predicates and their order
 * stay the same; only steps that name fields, machines or harvesting are reworded, and the
 * first upgrade is Shelf space instead of a tomato plant. English only, like laterGoals.ts:
 * translations fall back through t() until AP4C adds them.
 */
import type { GameState, UpgradeId, Vec2 } from '../types';

export interface Ap4GoalView {
  title: string;
  detail: string;
  target?: Vec2;
  upgrade?: UpgradeId;
}

/** The first upgrades that end the "buy your first upgrade" step. */
export const AP4_FIRST_UPGRADES: readonly UpgradeId[] = [
  'shelf',
  'inventory',
  'carts',
  'customers',
];

const LISTING: Partial<Record<UpgradeId, { title: string; detail: string }>> = {
  eggPlots: {
    title: 'List eggs',
    detail:
      'Eggs sell for $7 and open the market wing. Step on the pad by the egg stand, or use Manage → Products.',
  },
  pasteMachine: {
    title: 'List tomato cans',
    detail:
      'Cans arrive ready with the delivery. Step on the pad by their stand, or use Manage → Products.',
  },
};

/** Later unlocks in AP4: the same ids list a product, from the Products tab. */
export const AP4_LATER_COPY: Partial<Record<UpgradeId, { title: string; detail: string }>> = {
  corn: { title: 'List corn', detail: 'Corn sells well and later leads to grilled corn.' },
  coffeeMachine: { title: 'List ground coffee', detail: 'Bags of coffee for the coffee corner.' },
  strawberryBeds: {
    title: 'List strawberries',
    detail: 'A sweet new product for the market wing.',
  },
  jamKettle: { title: 'List strawberry jam', detail: 'Jars of jam beside the strawberries.' },
  grillMachine: { title: 'List grilled corn', detail: 'Grilled corn is a best seller.' },
  wheatPlots: { title: 'List wheat', detail: 'Wheat sacks for the bakery corner.' },
  breadOven: { title: 'List fresh bread', detail: 'Fresh loaves for the bakery display.' },
  juicePress: { title: 'List carrot juice', detail: 'Bottles of juice beside the carrots.' },
  dairyMachine: { title: 'List cheese', detail: 'Cheese beside the milk.' },
};

/**
 * Rewords a goal for an AP4 market; other goals pass through unchanged. `goal.upgrade` names
 * the step: 'tomatoPlots' is the first-upgrade step, which becomes Shelf space.
 */
export function ap4Goal(state: GameState, goal: Ap4GoalView): Ap4GoalView {
  if (!state.supply) return goal;
  switch (goal.upgrade) {
    case 'tomatoPlots':
      return {
        title: goal.title,
        detail: 'Buy Shelf space in Manage → Store: bigger stands and pallets.',
        upgrade: 'shelf',
      };
    case 'expansion':
      return {
        ...goal,
        title: state.upgrades.expansion ? goal.title : 'Open the east wing',
        detail: goal.detail.replace('open the department', 'extend the market'),
      };
    case 'cashier':
      return {
        ...goal,
        detail:
          'Let checkout run while you carry goods. Hire on the cashier pad beside checkout, or in Manage → Staff.',
      };
    case 'helpers':
      return {
        ...goal,
        detail: 'Hire a stock worker on the pad by the receiving room, or in Manage → Staff.',
      };
    default: {
      const listing = goal.upgrade && LISTING[goal.upgrade];
      return listing ? { ...goal, ...listing } : goal;
    }
  }
}
