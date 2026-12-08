import { DEPARTMENT_STANDS } from '../../src/game/data/departmentEconomy';
import { GAME_CONFIG } from '../../src/game/data/gameConfig';
import { queueSlot, shopperSpot } from '../../src/game/data/layout';
import { emptyItems } from '../../src/game/data/products';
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

/** Every counter open with paid staff and a full set of shoppers; AP2 handles all services. */
export function crowdedAp2Market(wallet = 200_000): GameState {
  const state = stockedAp2Market(wallet);
  state.upgrades.carts = GAME_CONFIG.customerMax;
  state.player = { x: 880, y: 792 };
  state.soundEnabled = false;
  for (const levels of Object.values(state.ap2!.departments))
    Object.assign(levels, { quality: 500, staff: 6, speed: 10 });
  applyUpgradeEffects(state);
  for (const product of state.unlockedProducts)
    state.shelves[product] = state.shelfCapacities[product];
  const colors = [0x885641, 0x7d8fb5, 0xcc854d, 0x478d86, 0x8c74a5, 0xa57e53];
  state.customers = Array.from({ length: GAME_CONFIG.customerMax }, (_, index) => {
    const product = DEPARTMENT_STANDS[Math.floor(index / 3)] ?? 'tomato';
    const queueIndex = index - DEPARTMENT_STANDS.length * 3;
    const queued = queueIndex >= 0;
    const basket = emptyItems();
    if (queued) basket[product] = 2;
    return {
      ...(queued ? queueSlot(state, queueIndex) : shopperSpot(state, product, index % 3)),
      id: index + 1,
      state: queued ? 'QUEUEING' : 'WAITING_FOR_PRODUCT',
      targetProduct: product,
      targetQuantity: 2,
      basketCapacity: 2,
      basket,
      color: colors[index % colors.length],
      queueOrder: queued ? index : undefined,
      waitTime: 0,
      path: [],
    };
  });
  return state;
}
