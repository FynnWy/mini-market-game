import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { StockPile, stockPileShape } from '../src/game/rendering/world/StockPile';

describe('arcade stock piles', () => {
  it('distinguishes small and higher-capacity stock with a fixed model budget', () => {
    expect(stockPileShape(0, false)).toEqual({ count: 0, height: 0 });
    expect(stockPileShape(3, false).height).toBeLessThan(stockPileShape(12, false).height);
    expect(stockPileShape(24, false).height).toBeGreaterThan(stockPileShape(12, false).height);
    expect(stockPileShape(100_000, false)).toMatchObject({ count: 8, height: 1.52 });
    expect(stockPileShape(100_000, true).count).toBe(5);
  });

  it('settles growing and shrinking stock, while Reduced Motion snaps to the real amount', () => {
    const pile = new StockPile(new Group(), 'tomato', 'stock', 0, 0, 0);
    pile.update(0, 0, false, false);
    pile.update(12, 50, false, false);
    expect(pile.root.visible).toBe(false);
    pile.update(12, 120, false, false);
    expect(pile.root.visible).toBe(true);
    pile.update(12, 255, false, false);
    expect(pile.root.children.filter(({ visible }) => visible)).toHaveLength(8);
    pile.update(0, 270, false, false);
    expect(pile.root.visible).toBe(true);
    pile.update(0, 470, false, false);
    expect(pile.root.visible).toBe(false);
    pile.update(24, 500, true, true);
    expect(pile.root.children.filter(({ visible }) => visible)).toHaveLength(5);
    expect(pile.harvest(0, 505, 2)).toHaveLength(2);
    expect(pile.root.visible).toBe(false);
    pile.update(0, 520, true, false);
    expect(pile.root.visible).toBe(false);
  });
});

it('spreads AP2 stock across its display and fills the raised shelf as stock grows', () => {
  const pile = new StockPile(new Group(), 'bread', 'counter-stock', 0, 0, 0);
  const items = () => pile.root.children.filter(({ visible }) => visible);
  pile.update(20, 0, false, true, { stage: 1, capacity: 40 });
  expect(items()).toHaveLength(4);
  expect(new Set(items().map(({ position }) => position.x)).size).toBe(4);
  expect(new Set(items().map(({ position }) => position.y)).size).toBe(1);

  pile.update(40, 100, false, true, { stage: 2, capacity: 40 });
  expect(items()).toHaveLength(8);
  expect(items().filter(({ position }) => position.y > 0.9)).toHaveLength(4);

  pile.update(40, 120, true, true, { stage: 2, capacity: 40 });
  expect(items()).toHaveLength(5);
  pile.update(0, 150, true, true, { stage: 2, capacity: 40 });
  expect(pile.root.visible).toBe(false);
  pile.dispose();
});
