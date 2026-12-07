import { expect, test, type Page } from '@playwright/test';
import { departmentServicePosition } from '../src/game/data/departments';

test.use({
  viewport: { width: 402, height: 874 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
});

const service = departmentServicePosition();

async function stack(page: Page) {
  return page.evaluate(() => {
    const { engine, world } = window.__MARKET__;
    const layers = world.scene.getObjectByName('player-tray-items')!.children;
    return {
      count: layers.length,
      top: Math.max(0, ...layers.map(({ position }) => position.y)),
      inventory: engine.state.inventory.tomato,
    };
  });
}

test('AP1 mobile shows capacity gains and delivers actual goods with a shrinking stack', async ({
  page,
}, testInfo) => {
  await page.goto('./?debug=true');
  await page.waitForFunction(() => window.__MARKET__?.ready);
  await expect(page).toHaveTitle('Mini Market · AP1 Playtest');

  await page.evaluate((position) => {
    const { engine, setPaused } = window.__MARKET__;
    setPaused(true);
    document.querySelector<HTMLElement>('#debug-panel')!.hidden = true;
    engine.state.player = { x: position.x + 95, y: position.y + 84 };
    engine.state.inventory.tomato = 2;
    engine.state.shelves.tomato = 1;
    engine.state.departments.tomato.services = [{ customerId: -1, progress: 0.4 }];
  }, service);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { engine, world } = window.__MARKET__;
        const view = engine.getDepartmentViews()[0];
        return {
          stock: view.stock,
          waiting: view.waitingCustomers,
          active: view.activeServices,
          hint: world.scene.getObjectByName('department:tomato:service')?.visible,
          stockSpot: world.scene.getObjectByName('stand-spot-shelf-tomato')?.visible,
        };
      }),
    )
    .toEqual({ stock: 1, waiting: 0, active: 0, hint: false, stockSpot: true });
  await page.evaluate(() => window.__MARKET__.setPaused(false));
  await expect.poll(async () => (await stack(page)).top).toBeGreaterThan(0.21);
  const small = await stack(page);
  expect(small).toMatchObject({ inventory: 2, count: 2 });
  await expect(page.locator('#basket-count')).toHaveText('2 / 8');
  if (process.env.AP1_SCREENSHOTS === '1')
    await page.screenshot({ path: testInfo.outputPath('ap1d-warenstapel-klein.png') });

  // Exercise the real backpack upgrades, then stage a full load for the visual comparison.
  await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    engine.economy.earn(1000);
    for (let i = 0; i < 3; i++)
      if (!engine.purchaseUpgrade('inventory')) throw Error('Could not upgrade the basket');
    engine.state.inventory.tomato = engine.state.inventoryCapacity;
  });
  await expect.poll(async () => (await stack(page)).top).toBeGreaterThan(0.86);
  const large = await stack(page);
  expect(large).toMatchObject({ inventory: 20, count: 6 });
  expect(large.top).toBeGreaterThan(small.top * 3);
  await expect(page.locator('#basket-count')).toHaveText('20 / 20');
  if (process.env.AP1_SCREENSHOTS === '1') {
    // Capture the settled comparison after the 180 ms entry animation.
    await page.waitForTimeout(300);
    await page.screenshot({ path: testInfo.outputPath('ap1d-warenstapel-gross.png') });
  }

  await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    engine.state.lowPower = true;
  });
  await expect.poll(async () => (await stack(page)).count).toBe(4);

  await page.evaluate((position) => {
    const { engine } = window.__MARKET__;
    engine.state.player = position;
    engine.state.shelves.tomato = 0;
    engine.state.inventory.tomato = 2;
  }, service);
  await page.waitForFunction(() => window.__MARKET__.world.scene.getObjectByName('reward-handoff'));
  await expect.poll(() => stack(page)).toEqual({ count: 0, top: 0, inventory: 0 });
  expect(await page.evaluate(() => window.__MARKET__.engine.state.shelves.tomato)).toBe(2);
});
