import { expect, test } from 'vitest';
import { freePosition, FixtureMarket } from '../prototypes/ap4gb/fixture';

test('all twelve shoppers circulate through the furniture clearances and pay', () => {
  const market = new FixtureMarket();
  market.reset(true);
  expect(market.shoppers).toHaveLength(12);
  expect(market.shoppers.filter((shopper) => shopper.phase === 'checkout')).toHaveLength(4);
  const totals = { tomato: 0, bakery: 0, sold: 0, cash: 0 };
  for (let frame = 0; frame < 5_400; frame++) {
    market.step(1 / 30, 0, 0, false);
    for (const event of market.events) {
      if (event.kind === 'handoff') totals[event.stand]++;
      if (event.kind === 'sale') {
        totals.sold++;
        totals.cash += event.amount;
      }
    }
    market.events.length = 0;
  }
  expect(market.shoppers.every((shopper) => freePosition(shopper, true))).toBe(true);
  expect(market.shoppers.map(({ purchases }) => purchases)).not.toContain(0);
  expect(totals.tomato).toBeGreaterThan(8);
  expect(totals.bakery).toBeGreaterThan(8);
  expect(market.sales).toBe(totals.sold);
  expect(market.cash).toBe(totals.cash);
});
