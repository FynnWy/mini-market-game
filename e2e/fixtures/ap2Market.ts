import { GameEngine } from '../../src/game/systems/GameEngine';
import { createInitialState } from '../../src/game/systems/SaveSystem';
import { applyUpgradeEffects } from '../../src/game/systems/UpgradeSystem';
import type { GameState } from '../../src/game/types';

/** Explicitly prepared late-market save. Upgrade purchases and service still run in the engine. */
export function stockedAp2Market(wallet = 200_000): GameState {
  const { state } = new GameEngine(createInitialState('ap2'), { economy: 'ap2' });
  for (const id of Object.keys(state.upgrades) as (keyof GameState['upgrades'])[])
    if (id !== 'brand') state.upgrades[id] = 1;
  state.upgrades.expansion = 4;
  state.upgrades.carts = 4;
  applyUpgradeEffects(state);
  for (const product of state.unlockedProducts)
    state.shelves[product] = state.shelfCapacities[product];
  state.money = wallet;
  state.tutorialStep = 6;
  state.safePause = true;
  return state;
}
