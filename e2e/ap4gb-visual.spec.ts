import { expect, test, type Page } from '@playwright/test';
import type {} from '../prototypes/ap4gb/main';

const origin = process.env.AP4GB_URL;
test.skip(!origin, 'Serve the isolated AP4G-B build and set AP4GB_URL.');
test.use({
  viewport: { width: 402, height: 874 },
  deviceScaleFactor: 1,
  hasTouch: true,
  isMobile: true,
});

async function open(page: Page, query = '') {
  await page.goto(`${origin}/?review&${query}`);
  await page.waitForFunction(() => window.__AP4GB__);
}
const panel = (page: Page) => page.locator('#upgrade');
const quality = (page: Page) => panel(page).locator('[data-kind=quality]');

test('only a short tap opens the correct stand without a purchase', async ({ page }) => {
  await open(page);
  const { x, y } = await page.evaluate(() => window.__AP4GB__!.scene.project(-2.87, 0.9, -0.07));
  const money = await page.locator('#wallet').textContent();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 24, y + 3);
  await page.mouse.up();
  await expect(panel(page)).toBeHidden();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.mouse.up();
  await expect(panel(page)).toBeHidden();
  await page.touchscreen.tap(x, y);
  await expect(panel(page)).toBeVisible();
  await expect(panel(page)).toHaveAttribute('data-department', 'tomato');
  await expect(page.locator('#wallet')).toHaveText(money!);
  await panel(page).locator('.close').tap();
  await page.locator('[data-stand=bakery]').tap();
  await expect(panel(page)).toHaveAttribute('data-department', 'bakery');
});

test('engine quotes control the result and the panel stays in place across purchases', async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    window.__AP4GB__!.market.engine.state.money = 6_000;
  });
  await page.locator('[data-stand=tomato]').tap();
  const buy = quality(page).locator('[data-buy]');
  const close = panel(page).locator('.close');
  const bounds = await Promise.all([
    panel(page).boundingBox(),
    buy.boundingBox(),
    close.boundingBox(),
  ]);
  for (const mode of [1, 10, 'max'] as const) {
    await panel(page).locator(`[data-mode="${mode}"]`).tap();
    const kind = mode === 'max' ? 'quality' : 'speed';
    const before = await page.evaluate(
      ({ mode, kind }) => {
        const { market } = window.__AP4GB__!;
        const offer = market.offer('tomato', kind, mode);
        return {
          money: market.money,
          cost: offer.cost,
          count: offer.levels,
          effect: kind === 'speed' ? offer.itemServiceMs.to : offer.products[0].price.to,
          available: offer.available,
        };
      },
      { mode, kind },
    );
    expect(before.available).toBe(true);
    const action = panel(page).locator(`[data-kind=${kind}] [data-buy]`);
    await expect(action.locator('small')).toHaveText(`×${before.count}`);
    await action.tap();
    const after = await page.evaluate((kind) => {
      const { market } = window.__AP4GB__!;
      const next = market.offer('tomato', kind, 1);
      return {
        money: market.money,
        effect: kind === 'speed' ? next.itemServiceMs.from : next.products[0].price.from,
      };
    }, kind);
    expect(after).toEqual({ money: before.money - before.cost, effect: before.effect });
    expect(
      await Promise.all([panel(page).boundingBox(), buy.boundingBox(), close.boundingBox()]),
    ).toEqual(bounds);
  }
});

test('a stale row is rejected and refreshed without a second debit', async ({ page }) => {
  await open(page);
  await page.locator('[data-stand=tomato]').tap();
  const buy = quality(page).locator('[data-buy]');
  const old = await buy.innerText();
  const money = await page.evaluate(() => {
    const { market } = window.__AP4GB__!;
    if (!market.purchase(market.offer('tomato', 'quality', 1)).ok)
      throw new Error('Fixture purchase failed');
    return market.money;
  });
  await buy.tap();
  await expect(page.locator('#purchase-status')).toContainText('Angebot aktualisiert');
  await expect(buy).not.toHaveText(old);
  expect(await page.evaluate(() => window.__AP4GB__!.market.money)).toBe(money);
});

test('pickup does not show cargo ahead of the flight and checkout uses booked sales', async ({
  page,
}) => {
  await open(page, 'low');
  const before = await page.evaluate(async () => {
    const { market, scene } = window.__AP4GB__!;
    market.player = { x: -1.48, z: -2.3 };
    while (!market.carry || !scene.flightCount) await new Promise(requestAnimationFrame);
    return {
      carry: market.carry,
      visible: scene.visibleGoods,
      pallet: market.pallet,
      flights: scene.flightCount,
    };
  });
  expect(before).toMatchObject({ carry: 6, visible: 0, pallet: 6 });
  expect(before.flights).toBeLessThanOrEqual(6);
  await page.keyboard.down('ArrowDown');
  await page.waitForFunction(() => window.__AP4GB__!.scene.visibleGoods === 6);
  await page.keyboard.up('ArrowDown');
  expect(await page.evaluate(() => window.__AP4GB__!.market.player.z)).toBeGreaterThan(-2.1);
  await page.waitForFunction(() => window.__AP4GB__!.market.sales >= 2);
  const sold = await page.evaluate(() => {
    const { market } = window.__AP4GB__!;
    const sale = { money: market.money, cash: market.cash };
    market.player = { x: 4.05, z: 3.42 };
    return sale;
  });
  expect(sold.cash).toBeGreaterThan(0);
  await page.waitForFunction(({ money, cash }) => {
    const market = window.__AP4GB__!.market;
    return market.money === money + cash && market.cash === 0;
  }, sold);
});

test('reduced motion presents booked stock immediately', async ({ page }) => {
  await open(page, 'reduced');
  await page.evaluate(() => {
    window.__AP4GB__!.market.player = { x: -1.48, z: -2.3 };
  });
  await page.waitForFunction(() => window.__AP4GB__!.scene.visibleGoods === 6);
  expect(await page.evaluate(() => window.__AP4GB__!.scene.flightCount)).toBe(0);
});

test('returning in-flight stock and changing stages both clear visual pickup state', async ({
  page,
}) => {
  await open(page);
  const state = await page.evaluate(async () => {
    const { market, scene } = window.__AP4GB__!;
    market.player = { x: -1.48, z: -2.3 };
    while (!market.carry || !scene.flightCount) await new Promise(requestAnimationFrame);
    market.player = { x: -0.35, z: -3.86 };
    while (market.carry) await new Promise(requestAnimationFrame);
    return { carry: market.carry, visible: scene.visibleGoods, pallet: market.pallet };
  });
  expect(state).toEqual({ carry: 0, visible: 0, pallet: 12 });
  await page.evaluate(() => {
    window.__AP4GB__!.market.player = { x: -1.48, z: -2.3 };
  });
  await page.waitForFunction(() => window.__AP4GB__!.market.carry === 6);
  await page.locator('[data-stage=grown]').tap();
  await page.waitForFunction(() => {
    const { market, scene } = window.__AP4GB__!;
    return market.developed && !market.carry && !scene.visibleGoods && !scene.flightCount;
  });
});
