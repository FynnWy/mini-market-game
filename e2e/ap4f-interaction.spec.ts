import { expect, test, type Page } from '@playwright/test';
import type { InstancedMesh } from 'three';
import { cashPosition } from '../src/game/data/cashPoints';
import { AP4_SAVE_KEY, createInitialState } from '../src/game/systems/SaveSystem';
import type { ProductId, Vec2 } from '../src/game/types';

const base = process.env.AP4D_URL;
const start = async (page: Page, prepared = false) => {
  if (prepared) {
    const state = createInitialState('ap4');
    state.cashStacks.store.amount = 2_500;
    state.upgrades.eggPlots = 1;
    await page.addInitScript(
      ({ key, state }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
      },
      { key: AP4_SAVE_KEY, state },
    );
  }
  await page.goto(new URL('ap4/?debug=true&lang=de', base).href);
  if (!prepared) await page.locator('#ap4-new').tap();
  await page.waitForFunction(() => window.__MARKET__?.ready);
};

async function center(page: Page, product: ProductId) {
  return page.evaluate((id) => {
    const { engine, world } = window.__MARKET__;
    const stand = engine
      .getDepartmentViews()
      .flatMap(({ stands }) => stands)
      .find(({ productId }) => productId === id)!;
    for (const [dx, dy, height] of [
      [0, 0, 0.48],
      [-55, 0, 0.24],
      [-45, 0, 0.32],
      [-29, 0, 0.48],
      [29, 0, 0.48],
      [0, 20, 0.23],
    ]) {
      const spot = world.screenPosition(stand.position.x + dx, stand.position.y + dy, height);
      const x = Math.round(spot.x);
      const y = Math.round(spot.y);
      if (
        spot.visible &&
        document.elementFromPoint(x, y)?.closest('#game-canvas') &&
        [-3, 0, 3].every((offset) => world.departmentAt(x + offset, y) === id)
      )
        return { x, y };
    }
    throw new Error(`No exposed counter surface for ${id}`);
  }, product);
}

const relocate = (page: Page, point: Vec2) =>
  page.evaluate((point) => {
    window.__MARKET__.engine.state.player = point;
  }, point);

test('taps an actual visible counter from beyond the old range, with gesture and modal safety', async ({
  browserName,
  context,
  page,
}) => {
  test.skip(!base, 'Requires a portable AP4 build');
  await start(page);
  await relocate(page, { x: 1140, y: 995 });
  await page.waitForTimeout(600);
  await expect
    .poll(() =>
      center(page, 'tomato').then(
        () => true,
        () => false,
      ),
    )
    .toBe(true);
  const oldRange = await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    const at = engine.getAp4Layout()!.stands.tomato;
    return Math.hypot(engine.state.player.x - at.x, engine.state.player.y - at.y);
  });
  expect(oldRange).toBeGreaterThan(180);
  const dialog = page.locator('.ap4-department-panel');
  let at = await center(page, 'tomato');
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 42, at.y, { steps: 4 });
  await page.mouse.move(at.x, at.y);
  await page.mouse.up();
  await expect(dialog).toBeHidden();

  at = await center(page, 'tomato');
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.mouse.up();
  await expect(dialog).toBeHidden();

  if (browserName === 'chromium') {
    const cdp = await context.newCDPSession(page);
    const first = { id: 1, x: at.x, y: at.y };
    const second = { id: 2, x: at.x + 40, y: at.y + 35 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [first, second],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(dialog).toBeHidden();
  }
  at = await center(page, 'tomato');
  await page.touchscreen.tap(at.x, at.y);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('h2')).toHaveText('Tomate');
  await expect(dialog.locator('[data-department-upgrade]')).toHaveCount(3);
  expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(0);
  await dialog.getByRole('button', { name: 'Schließen' }).tap();
  await expect(page.locator('#pause-overlay')).toBeHidden();

  const control = page.getByRole('button', { name: 'Stand verbessern · Tomate' });
  await control.focus();
  await expect(control).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Schließen' }).tap();
  await expect(control).toBeFocused();
  await expect(page.getByRole('button', { name: 'Upgrades', exact: true })).toHaveCount(0);
});

test('picks food, collects cash to the back, and books a purchase only after confirmation', async ({
  page,
}) => {
  test.skip(!base, 'Requires a portable AP4 build');
  await start(page, true);
  const pallet = await page.evaluate(() => window.__MARKET__.engine.getPalletViews()[0].pick);
  await relocate(page, pallet);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.inventory.tomato))
    .toBe(8);
  await relocate(page, cashPosition('store'));
  await expect.poll(() => page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(2_500);
  await expect
    .poll(async () =>
      page.evaluate(
        () => window.__MARKET__.world.scene.getObjectByName('player-cash-stack')!.visible,
      ),
    )
    .toBe(true);
  const attachment = () =>
    page.evaluate(() => {
      const { scene } = window.__MARKET__.world;
      const anchor = scene.getObjectByName('player-cash-anchor')!;
      const body = anchor.parent!;
      const cargo = body.getObjectByName('carried-produce')!;
      const worldX = anchor.matrixWorld.elements[12] - body.matrixWorld.elements[12];
      const worldZ = anchor.matrixWorld.elements[14] - body.matrixWorld.elements[14];
      return {
        x: anchor.position.x,
        z: anchor.position.z,
        front: cargo.position.z,
        rotation: body.rotation.y,
        worldX,
        worldZ,
      };
    });
  const first = await attachment();
  expect(first).toMatchObject({ x: 0, z: expect.any(Number) });
  expect(first.z).toBeLessThan(0);
  expect(first.front).toBeGreaterThan(0);
  await relocate(page, { x: 1015, y: 1035 });
  await expect
    .poll(async () => {
      const turned = await attachment();
      return Math.hypot(turned.worldX - first.worldX, turned.worldZ - first.worldZ);
    })
    .toBeGreaterThan(0.1);

  const dialog = page.locator('.ap4-department-panel');
  await page.waitForTimeout(600);
  await expect
    .poll(() =>
      center(page, 'egg').then(
        () => true,
        () => false,
      ),
    )
    .toBe(true);
  const at = await center(page, 'egg');
  await page.touchscreen.tap(at.x, at.y);
  await expect(dialog.locator('h2')).toHaveText('Ei');
  expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(2_500);
  const quote = await page.evaluate(
    () =>
      window.__MARKET__.engine
        .getDepartmentViews()
        .find(({ id }) => id === 'egg')!
        .upgrades.find(({ kind }) => kind === 'quality')!.bulk[1].cost,
  );
  await dialog.locator('[data-department-upgrade="quality"]').tap();
  expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(2_500 - quote);
  await dialog.getByRole('button', { name: 'Schließen' }).tap();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => {
    window.__MARKET__.engine.state.lowPower = true;
  });
  const count = () =>
    page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('canvas')!;
      const notes = window.__MARKET__.world.scene.getObjectByName('player-cash') as InstancedMesh;
      return { scale: canvas.width / canvas.clientWidth, notes: notes.count };
    });
  await expect.poll(async () => (await count()).scale).toBe(1);
  expect((await count()).notes).toBeLessThanOrEqual(5);
});

test('AP4 pads show the specific purpose and authoritative locked requirement', async ({
  page,
}) => {
  test.skip(!base, 'Requires a portable AP4 build');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  const pad = await page.evaluate(() => {
    const { engine, world } = window.__MARKET__;
    const definition = engine.pads.views().find(({ id }) => id === 'expansion')!;
    const label = (name: string) =>
      world.scene.getObjectByName(`label:pad:expansion:${name}`)!.userData.worldLabel
        .text as string;
    return {
      status: definition.status,
      gate: definition.requirement,
      title: label('title'),
      price: label('price'),
      hint: label('status'),
    };
  });
  expect(pad.status).toBe('locked');
  expect(pad.title).toBe('Supermarkt erweitern');
  expect(pad.price).toMatch(/^\$/);
  expect(pad.gate).toMatch(/^Level \d+$/);
  expect(pad.hint).toBe(pad.gate!.replace('Level', 'Stufe'));
});
