import { readFileSync } from 'node:fs';
import { AP4_PICKS } from '../../src/game/data/ap4Layout';
import { GameEngine } from '../../src/game/systems/GameEngine';
import { importAp2Market } from '../../src/game/systems/Ap4Import';

export function savedAp2(stage: '60' | '240') {
  return JSON.parse(readFileSync(`tests/fixtures/ap4a/ap3c-${stage}.json`, 'utf8'));
}

/** Migrated development save, warmed up with real demand and logistics to capture a busy frame. */
export function preparedAp4(stage: '60' | '240') {
  const market = importAp2Market(savedAp2(stage));
  if (!market) throw new Error('The saved market fixture no longer imports');
  if (stage === '240') {
    // All four lanes present. Slow checkout and high marketing stress the actual arrival cap.
    market.ap2!.checkoutLanes = 2;
    market.upgrades.customers = 30;
    market.upgrades.cashier = 1;
  }
  const engine = new GameEngine(market, { economy: 'ap4' });
  let busiest = engine.snapshot();
  for (let step = 0; step < 1200 && busiest.customers.length < 50; step++) {
    engine.update(50);
    engine.drainEvents();
    if (engine.state.customers.length > busiest.customers.length) busiest = engine.snapshot();
  }
  busiest.player = { x: AP4_PICKS.tomato.x - 45, y: AP4_PICKS.tomato.y + 120 };
  busiest.soundEnabled = false;
  return busiest;
}
