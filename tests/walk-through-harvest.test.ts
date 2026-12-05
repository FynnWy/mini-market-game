import { describe, expect, it } from 'vitest';
import { crossedCrop } from '../src/game/data/walkThroughCrops';
import { plotPosition, emptyItems, productById } from '../src/game/data/products';
import { GameEngine } from '../src/game/systems/GameEngine';
import { canStand } from '../src/game/systems/Navigation';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { MACHINES } from '../src/game/data/machines';

const center = plotPosition('tomato', 0);
const walkAcrossTomatoes = (engine: GameEngine) => {
  engine.state.player = { x: center.x - 65, y: center.y };
  engine.update(580, { x: 1, y: 0 });
};

describe('walk-through harvest', () => {
  it('crosses the bed, transfers the ripe batch exactly once and keeps walking', () => {
    const engine = new GameEngine();
    const plot = engine.state.farms.tomato.plots[0];
    plot.ready = 3;
    expect(canStand(engine.state, center, 'manager')).toBe(true);
    walkAcrossTomatoes(engine);
    expect(engine.state.player.x).toBeGreaterThan(center.x + 40);
    expect(engine.state.inventory.tomato).toBe(3);
    expect(plot.ready).toBe(0);
    expect(engine.state.farms.tomato.ready).toBe(0);
    expect(engine.state.totalHarvested).toBe(3);
    expect(engine.state.tutorialStep).toBeGreaterThanOrEqual(2);
    expect(engine.drainEvents().filter((event) => event.type === 'harvest')).toEqual([
      expect.objectContaining({
        walkHarvest: { product: 'tomato', plotIndex: 0, amount: 3, remaining: 0 },
      }),
    ]);
    walkAcrossTomatoes(engine);
    expect(engine.state.inventory.tomato).toBe(3);
    expect(engine.drainEvents().filter((event) => event.type === 'harvest')).toHaveLength(0);
  });

  it('retains leftover fruit through a full-basket crossing and harvests it later', () => {
    const engine = new GameEngine();
    const plot = engine.state.farms.tomato.plots[0];
    plot.ready = 5;
    engine.state.inventory.tomato = engine.state.inventoryCapacity - 1;
    walkAcrossTomatoes(engine);
    expect(engine.state.inventory.tomato).toBe(engine.state.inventoryCapacity);
    expect(plot.ready).toBe(4);
    walkAcrossTomatoes(engine);
    expect(plot.ready).toBe(4);
    expect(engine.state.totalHarvested).toBe(1);
    engine.inventory.discardAll();
    walkAcrossTomatoes(engine);
    expect(engine.state.inventory.tomato).toBe(4);
    expect(plot.ready).toBe(0);
    expect(engine.state.totalHarvested).toBe(5);
  });

  it('uses the existing production timer and inventory transfer shared by helpers', () => {
    const engine = new GameEngine();
    const product = productById('tomato')!;
    const plot = engine.state.farms.tomato.plots[0];
    plot.ready = 3;
    const workerBasket = emptyItems();
    expect(engine.inventory.harvestInto('tomato', workerBasket, 2, 2, 0)).toBe(2);
    walkAcrossTomatoes(engine);
    expect(workerBasket.tomato).toBe(2);
    expect(engine.state.inventory.tomato).toBe(1);
    expect(plot.ready).toBe(0);
    engine.farming.update(product.productionTime - plot.elapsed - 1);
    expect(plot.ready).toBe(0);
    engine.farming.update(1);
    expect(plot.ready).toBe(product.yieldPerPlot);
  });

  it('misses the bed when walking in the aisle or around its corner and retains solids', () => {
    const engine = new GameEngine();
    engine.state.farms.tomato.plots[0].ready = 3;
    engine.state.player = { x: center.x - 65, y: center.y - 39 };
    engine.update(580, { x: 1, y: 0 });
    expect(engine.state.inventory.tomato).toBe(0);
    expect(engine.state.farms.tomato.plots[0].ready).toBe(3);
    expect(crossedCrop('tomato', { x: 0, y: 0 }, { x: -40, y: -40 }, { x: 40, y: 40 })).toBe(false);
    expect(canStand(engine.state, GAME_CONFIG.checkout, 'manager')).toBe(false);
  });

  it.each(['corn', 'carrot', 'strawberry', 'wheat'] as const)(
    'picks up ripe %s while crossing its existing field',
    (id) => {
      const engine = new GameEngine();
      const product = productById(id)!;
      engine.state.unlockedProducts.push(id);
      if (product.plotUpgrade === product.unlockUpgrade && product.plotUpgrade)
        engine.state.upgrades[product.plotUpgrade] = 1;
      const plot = plotPosition(id, 0);
      engine.state.farms[id].plots[0].ready = 2;
      engine.state.player = { x: plot.x, y: plot.y - 64 };
      engine.update(550, { x: 0, y: 1 });
      expect(engine.state.inventory[id]).toBe(2);
      expect(engine.state.farms[id].plots[0].ready).toBe(0);
      expect(engine.state.player.y).toBeGreaterThan(plot.y + 35);
      expect(engine.drainEvents().map(({ walkHarvest }) => walkHarvest?.product)).toContain(id);
    },
  );

  it.each(['egg', 'milk', 'coffee'] as const)('retains standing collection for %s', (id) => {
    const engine = new GameEngine();
    const product = productById(id)!;
    engine.state.unlockedProducts.push(id);
    if (product.plotUpgrade === product.unlockUpgrade && product.plotUpgrade)
      engine.state.upgrades[product.plotUpgrade] = 1;
    const plot = plotPosition(id, 0);
    engine.state.farms[id].plots[0].ready = 2;
    engine.state.player = { x: plot.x - 50, y: plot.y };
    engine.update(440, { x: 1, y: 0 });
    expect(engine.state.inventory[id]).toBe(0);
    engine.state.player = { x: plot.x, y: plot.y - 35 };
    engine.update(220);
    expect(engine.state.inventory[id]).toBe(1);
    expect(engine.state.farms[id].plots[0].ready).toBe(1);
    expect(
      engine.drainEvents().find((event) => event.type === 'harvest')?.walkHarvest,
    ).toBeUndefined();
  });

  it('keeps the machine and front wall footprints solid', () => {
    const engine = new GameEngine();
    const machine = MACHINES[0];
    engine.state.upgrades[machine.upgrade] = 1;
    expect(canStand(engine.state, machine.position, 'manager')).toBe(false);
    expect(canStand(engine.state, { x: 550, y: GAME_CONFIG.storeBounds.bottom }, 'manager')).toBe(
      false,
    );
  });
});
