import { expect, test, type Page } from '@playwright/test';
import { PURCHASE_PAD, type PurchasePadId } from '../src/game/data/purchasePads';
import type { Vec2 } from '../src/game/types';

async function openGame(page: Page): Promise<void> {
  await page.goto('./?debug=true');
  await page.waitForFunction(() => window.__MARKET__?.ready);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.world.renderer.info.render.calls))
    .toBeGreaterThan(0);
}

const padView = (page: Page, id: PurchasePadId) =>
  page.evaluate(
    (id) => window.__MARKET__.engine.pads.views().find((view) => view.id === id) ?? null,
    id,
  );

const distanceToPad = (page: Page, pad: Vec2) =>
  page.evaluate((pad) => {
    const { player } = window.__MARKET__.engine.state;
    return Math.hypot(player.x - pad.x, player.y - pad.y);
  }, pad);

const KEYS = {
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
} as const;

/** Put the player a short walk from a pad, so holding one arrow key walks straight onto it. */
async function standBefore(
  page: Page,
  id: PurchasePadId,
  key: keyof typeof KEYS = 'ArrowDown',
  distance = 110,
): Promise<Vec2> {
  return page.evaluate(
    ({ id, screen, distance }) => {
      const { engine, world } = window.__MARKET__;
      const pad = engine.pads.views().find((view) => view.id === id)!.position;
      const along = world.screenToWorldInput(screen);
      engine.state.player = { x: pad.x - along.x * distance, y: pad.y - along.y * distance };
      engine.update(50);
      return pad;
    },
    { id, screen: KEYS[key], distance },
  );
}

const padLabel = (page: Page, id: string) =>
  page.evaluate((id) => {
    const object = window.__MARKET__.world.scene.getObjectByName(`label:${id}`);
    let visible = Boolean(object?.visible);
    for (let parent = object?.parent; parent; parent = parent.parent) visible &&= parent.visible;
    return { text: object?.userData.worldLabel.text as string | undefined, visible };
  }, id);

test('walk-on pads buy once per entry, explain short wallets and survive a reload', async ({
  page,
}) => {
  await openGame(page);
  await page.evaluate(() => (window.__MARKET__.engine.state.money = 10));
  const pad = await standBefore(page, 'helper');
  await expect
    .poll(() => padLabel(page, 'pad:helper:price'))
    .toEqual({ text: '$160', visible: true });
  // The status sign follows the wallet on the next rendered frame.
  await expect
    .poll(async () => (await padLabel(page, 'pad:helper:status')).text)
    .toBe('NEED $150 MORE');

  // Short wallet: one explanation on entry, no charge.
  await page.keyboard.down('ArrowDown');
  await expect.poll(() => distanceToPad(page, pad), { intervals: [25] }).toBeLessThan(40);
  await page.keyboard.up('ArrowDown');
  expect(await distanceToPad(page, pad)).toBeLessThan(PURCHASE_PAD.radius);
  await expect(page.locator('.world-float.notice', { hasText: 'Need $150 more' })).toHaveCount(1);
  // Money arriving while the player stands still never buys behind their back.
  await page.evaluate(() => (window.__MARKET__.engine.state.money = 500));
  await page.waitForTimeout(1600);
  expect(await page.evaluate(() => window.__MARKET__.engine.state.upgrades.helpers)).toBe(0);

  // Step off, then deliberately back on: a short visible hold buys exactly one helper.
  await page.keyboard.down('ArrowUp');
  await expect
    .poll(() => distanceToPad(page, pad), { intervals: [25] })
    .toBeGreaterThan(PURCHASE_PAD.leaveRadius + 5);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowDown');
  await expect
    .poll(async () => (await padView(page, 'helper'))?.hold ?? 0, { intervals: [25] })
    .toBeGreaterThan(0);
  await page.keyboard.up('ArrowDown');
  await expect
    .poll(async () => (await padLabel(page, 'pad:helper:status')).text, { intervals: [25] })
    .toBe('BUYING');
  expect(await page.evaluate(() => window.__MARKET__.engine.state.upgrades.helpers)).toBe(0);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.upgrades.helpers))
    .toBe(1);
  await expect(page.locator('.world-float.upgrade')).toContainText('Harvest helpers · level 1');
  expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(340);
  // The pad stays for the next helper, which waits for player level 5.
  await expect.poll(async () => (await padLabel(page, 'pad:helper:status')).text).toBe('LEVEL 5');
  // Standing on after the purchase changes nothing.
  await page.waitForTimeout(1500);
  expect(
    await page.evaluate(() => {
      const { state } = window.__MARKET__.engine;
      return [state.upgrades.helpers, state.workers.length, state.money];
    }),
  ).toEqual([1, 1, 340]);

  await page.reload();
  await openGame(page);
  expect(
    await page.evaluate(() => {
      const { state } = window.__MARKET__.engine;
      return [state.upgrades.helpers, state.workers.length, state.money];
    }),
  ).toEqual([1, 1, 340]);
  await expect.poll(async () => (await padLabel(page, 'pad:helper:status')).text).toBe('LEVEL 5');
  expect(await padLabel(page, 'pad:cashier:price')).toEqual({ text: '$150', visible: true });

  // Manage stays a full alternative: hiring the cashier there moves its pad to the next level.
  await page.locator('#manage-button').click();
  await page.getByRole('tab', { name: 'Staff', exact: true }).click();
  await page.locator('[data-buy-upgrade="cashier"]').click();
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.upgrades.cashier))
    .toBe(1);
  await page.locator('#management-close').click();
  await expect
    .poll(() => padLabel(page, 'pad:cashier:price'))
    .toEqual({ text: '$225', visible: true });
});

test('the coop gate lowers its barrier and opens the egg yard', async ({ page }) => {
  await openGame(page);
  const fence = () =>
    page.evaluate(
      () => window.__MARKET__.world.scene.getObjectByName('locked-area-eggYard')?.visible,
    );
  expect(await fence()).toBe(true);
  await expect
    .poll(async () => (await padLabel(page, 'locked:eggYard:title')).text)
    .toBe('CHICKEN COOP · $80');
  await page.evaluate(() => (window.__MARKET__.engine.state.money = 80));
  // Coming out of the store along the promenade.
  await standBefore(page, 'chickenCoop', 'ArrowLeft');
  await page.keyboard.down('ArrowLeft');
  await expect
    .poll(async () => (await padView(page, 'chickenCoop'))?.hold ?? 0, { intervals: [25] })
    .toBeGreaterThan(0);
  await page.keyboard.up('ArrowLeft');
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.unlockedProducts))
    .toContain('egg');
  await expect.poll(fence).toBe(false);
  // The pad moves into the yard and sells the next nest.
  await expect
    .poll(async () => (await padLabel(page, 'pad:chickenCoop:title')).text)
    .toBe('CHICKEN NEST');
  await page.screenshot({ path: test.info().outputPath('coop-open.png') });
});

test('touch joystick walks onto a pad and buys a tomato plant', async ({
  browser,
  browserName,
  viewport,
}) => {
  test.skip(
    browserName !== 'chromium',
    'CDP sends actual touch gestures in Chromium; pad layout is covered in every engine.',
  );
  // Phone projects keep their own viewport; elsewhere use the iPhone Pro portrait size.
  const context = await browser.newContext({
    viewport: viewport && viewport.width < 600 ? viewport : { width: 402, height: 874 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto(`${test.info().project.use.baseURL}?debug=true`);
  await page.waitForFunction(() => window.__MARKET__?.ready);
  await expect(page.locator('#joystick')).toBeVisible();
  await page.evaluate(() => (window.__MARKET__.engine.state.money = 40));
  const pad = await standBefore(page, 'tomatoPlant');
  // The price sign is legible on a phone: projected text height of at least 6.5 px.
  const legible = await page.evaluate(() => {
    const { world } = window.__MARKET__;
    world.update(window.__MARKET__.engine.state, 0, 100);
    const object = world.scene.getObjectByName('label:pad:tomatoPlant:price')!;
    world.scene.updateMatrixWorld(true);
    const rect = world.renderer.domElement.getBoundingClientRect();
    const project = (x: number, y: number) => {
      const point = object.position.clone().set(x, y, 0);
      object.localToWorld(point);
      point.project(world.camera);
      return { x: ((point.x + 1) / 2) * rect.width, y: ((1 - point.y) / 2) * rect.height };
    };
    const top = project(0, 0.5);
    const bottom = project(0, -0.5);
    return Math.hypot(top.x - bottom.x, top.y - bottom.y) * object.userData.worldLabel.fontRatio;
  });
  expect(legible).toBeGreaterThanOrEqual(6.5);
  const box = (await page.locator('#joystick').boundingBox())!;
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const client = await context.newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ ...center, id: 1 }],
  });
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: center.x, y: center.y + 27, id: 1 }],
  });
  await expect
    .poll(async () => (await padView(page, 'tomatoPlant'))?.hold ?? 0, { intervals: [25] })
    .toBeGreaterThan(0);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(await distanceToPad(page, pad)).toBeLessThan(PURCHASE_PAD.radius);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.upgrades.tomatoPlots))
    .toBe(1);
  expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(0);
  // The next plant's pad moves to the next free plot with the next price.
  await expect
    .poll(() => padLabel(page, 'pad:tomatoPlant:price'))
    .toEqual({
      text: '$54',
      visible: true,
    });
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => window.__MARKET__.engine.state.upgrades.tomatoPlots)).toBe(1);
  await page.screenshot({ path: test.info().outputPath('mobile-pad.png') });
  await context.close();
});
