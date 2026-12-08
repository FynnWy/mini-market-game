import { Group, type InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { referenceProduceGeometry } from '../src/game/rendering/world/DepartmentReferenceArt';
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

it('uses the intermediate side display and clears an empty AP2 shelf immediately', () => {
  const pile = new StockPile(new Group(), 'corn', 'counter-stock', 0, 0, 0);
  const items = () => pile.root.children.filter(({ visible }) => visible);
  pile.update(20, 0, false, true, { stage: 1, capacity: 40 });
  expect(items()).toHaveLength(4);

  pile.update(40, 100, false, true, { stage: 7, capacity: 40 });
  expect(items()).toHaveLength(8);
  expect(items().filter(({ position }) => position.y > 0.6)).toHaveLength(2);

  pile.update(40, 120, true, true, { stage: 14, capacity: 40 });
  expect(items()).toHaveLength(5);
  pile.update(0, 150, true, false, { stage: 14, capacity: 40 });
  expect(pile.root.visible).toBe(false);
  pile.dispose();
});

it('keeps reference produce at a single real item when a bundle would overstate stock', () => {
  const pile = new StockPile(new Group(), 'tomato', 'counter-stock', 0, 0, 0, 'tomato');
  pile.update(40, 0, false, true, { stage: 14, capacity: 40 });
  const batch = pile.root.children[0] as InstancedMesh;
  expect(batch.geometry).toBe(referenceProduceGeometry('tomato'));
  pile.update(1, 150, false, false, { stage: 14, capacity: 40 });
  expect(batch.geometry).toBe(referenceProduceGeometry('tomato', true));
  expect(batch.count).toBe(1);
  pile.dispose();
});
