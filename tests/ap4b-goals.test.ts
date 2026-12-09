/**
 * AP4B goals, hints and upgrade limits (docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md §6): the same
 * predicates, the first upgrade is Shelf space, unlock ids list a product at level 1, plot ids
 * are retired, and Flight/AP2 goals are untouched.
 */
import { describe, expect, it } from 'vitest';
import { AP4_LISTING_UPGRADES, AP4_RETIRED_UPGRADES } from '../src/game/data/ap4Layout';
import { businessMilestones, nextBusinessGoal } from '../src/game/data/career';
import type { GameState } from '../src/game/types';

/** Claims every reached goal, so the card shows the next step. */
const claimAll = (state: GameState) => {
  for (const milestone of businessMilestones(state))
    if (milestone.progress(state) >= 1) state.career.claimed.push(milestone.id);
};
import { purchasePadViews } from '../src/game/data/purchasePads';
import { ap4UpgradeCategory } from '../src/game/data/supplyEconomy';
import { UPGRADES, upgradeLimit } from '../src/game/data/upgrades';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';

describe('AP4B goals and upgrades', () => {
  it('the first-upgrade step asks for Shelf space and ends with it', () => {
    const state = createInitialState('ap4');
    state.totalServed = 4;
    claimAll(state);
    expect(nextBusinessGoal(state)).toMatchObject({ upgrade: 'shelf' });
    state.upgrades.shelf = 1;
    expect(nextBusinessGoal(state).upgrade).not.toBe('shelf');
    // Flight and AP2 keep the tomato plant.
    for (const economy of ['flight', 'ap2'] as const) {
      const other = createInitialState(economy);
      other.totalServed = 4;
      claimAll(other);
      expect(nextBusinessGoal(other).upgrade).toBe('tomatoPlots');
    }
  });

  it('unlock ids list a product at level 1; plot ids are retired; pads follow', () => {
    const engine = new GameEngine(createInitialState('ap4'), { economy: 'ap4' });
    const { state } = engine;
    for (const id of AP4_LISTING_UPGRADES) expect(upgradeLimit(state, id), id).toBe(1);
    for (const id of AP4_RETIRED_UPGRADES) expect(upgradeLimit(state, id), id).toBe(0);
    Object.assign(state, { money: 1e12, xp: 1e9, totalServed: 100_000 });
    expect(engine.purchaseUpgrade('tomatoPlots')).toBe(false);
    expect(engine.purchaseUpgrade('eggPlots')).toBe(true);
    expect(engine.purchaseUpgrade('eggPlots')).toBe(false);
    expect(state.unlockedProducts).toContain('egg');
    const pads = purchasePadViews(state).map((pad) => pad.upgrade);
    for (const id of AP4_RETIRED_UPGRADES) expect(pads).not.toContain(id);
    expect(pads).not.toContain('eggPlots');
    // AP2 markets keep their limits.
    expect(upgradeLimit(createInitialState('ap2'), 'tomatoPlots')).toBeGreaterThan(1);
  });

  it('manage categories: listing ids under Products (farms), delivery rate under Store', () => {
    for (const upgrade of UPGRADES) {
      const category = ap4UpgradeCategory(upgrade);
      if (AP4_RETIRED_UPGRADES.includes(upgrade.id)) expect(category).toBeNull();
      else if (AP4_LISTING_UPGRADES.includes(upgrade.id)) expect(category).toBe('farms');
      else if (upgrade.id === 'machineSpeed') expect(category).toBe('store');
      else expect(category).toBe(upgrade.category);
    }
  });

  it('later unlocks read as listings from the Products tab', () => {
    const state = createInitialState('ap4');
    Object.assign(state, { xp: 1e9, totalServed: 100_000 });
    Object.assign(state.upgrades, {
      cashier: 1,
      eggPlots: 1,
      helpers: 1,
      expansion: 2,
      pasteMachine: 1,
    });
    claimAll(state);
    const goal = nextBusinessGoal(state);
    expect(goal.title.startsWith('List') || !goal.detail.includes('Manage → Machines')).toBe(true);
    expect(goal.detail).not.toContain('Manage → Machines');
    expect(goal.detail).not.toContain('Manage → Farms');
  });
});
