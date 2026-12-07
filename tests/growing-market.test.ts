import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { GrowingMarket } from '../src/game/rendering/world/GrowingMarket';
import { COMPACT_ZONES, storeWalls } from '../src/game/data/layout';
import { GameEngine } from '../src/game/systems/GameEngine';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { xpForLevel } from '../src/game/data/upgrades';

const create = () => {
  const parent = new Group();
  const locate = ({ x, y }: { x: number; y: number }, height = 0) =>
    new Vector3(x / 100, height, y / 100);
  return { parent, market: new GrowingMarket(parent, locate) };
};

describe('AP1 growing market shell', () => {
  it('replaces floors, boundaries and doors together and reveals only the newly opened rooms', () => {
    const engine = new GameEngine(createInitialState(), { ap1: true, layout: 7 });
    const { market, parent } = create();
    const object = (name: string) => parent.getObjectByName(name);
    market.update(engine.state, 0, false);
    const original = object('market-shell');
    expect(original?.userData.zones).toEqual(['shop']);
    expect(object('market-construction')).toBeUndefined();

    engine.economy.earn(80);
    expect(engine.purchaseUpgrade('eggPlots')).toBe(true);
    market.update(engine.state, 50, false);
    expect(original?.parent).toBeNull();
    expect(object('market-shell')?.userData.zones).toEqual(['shop', 'market']);
    expect(object('market-exterior-walls')?.userData.rects).toEqual(storeWalls(engine.state));
    expect(object('market-construction')?.userData.rects).toEqual(
      COMPACT_ZONES.find(({ id }) => id === 'market')?.rects,
    );

    const same = object('market-shell');
    market.update(engine.state, 700, false);
    expect(object('market-shell')).toBe(same);
    expect(object('market-construction')).toBeUndefined();
  });

  it('restores open rooms at once, and Reduced Motion applies the finished shell immediately', () => {
    const saved = createInitialState();
    saved.upgrades.eggPlots = 1;
    const engine = new GameEngine(saved, { ap1: true, layout: 7 });
    engine.economy.earn(250);
    engine.state.xp = xpForLevel(3);
    engine.state.totalServed = 20;
    const { market, parent } = create();
    market.update(engine.state, 0, false);
    expect(parent.getObjectByName('market-shell')?.userData.zones).toEqual(['shop', 'market']);
    expect(parent.getObjectByName('market-construction')).toBeUndefined();
    expect(engine.purchaseUpgrade('expansion')).toBe(true);
    market.update(engine.state, 1, true);
    expect(parent.getObjectByName('market-shell')?.userData.zones).toEqual([
      'shop',
      'market',
      'production',
    ]);
    expect(parent.getObjectByName('market-construction')).toBeUndefined();
  });
});
