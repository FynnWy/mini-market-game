import { departmentServicePosition } from '../src/game/data/departments';
import { expect, test, type Page } from '@playwright/test';
import type { InstancedMesh } from 'three';
import {
  COMPACT_DOORS,
  COMPACT_ZONES,
  openZones,
  plotAt,
  queueSlot,
  shelfPosition,
  storeWalls,
  trashPosition,
} from '../src/game/data/layout';
import { xpForLevel } from '../src/game/data/upgrades';

async function open(page: Page) {
  await page.goto('./?debug=true');
  await page.waitForFunction(() => window.__MARKET__?.ready);
  await expect(page).toHaveTitle('Mini Market · AP1 Playtest');
  await page.evaluate(() => (document.querySelector<HTMLElement>('#debug-panel')!.hidden = true));
}

async function shell(page: Page) {
  return page.evaluate(() => {
    const { engine, world } = window.__MARKET__;
    const object = (name: string) => world.scene.getObjectByName(name);
    return {
      layout: engine.state.layoutVersion,
      zones: object('market-shell')?.userData.zones,
      floors: object('market-zone-floors')?.userData.rects,
      walls: object('market-exterior-walls')?.userData.rects,
      doors: (object('market-door-thresholds') as InstancedMesh)?.count,
      standId: object('department:tomato')?.uuid,
      egg: object('shelf-egg')?.visible ?? false,
      corn: object('shelf-corn')?.visible ?? false,
      effect: Boolean(object('market-construction')),
    };
  });
}

async function checkGeometry(page: Page) {
  const snapshot = await page.evaluate(() => window.__MARKET__.engine.snapshot());
  const zones = openZones(snapshot);
  const expected = {
    layout: 7,
    zones,
    floors: COMPACT_ZONES.filter(({ id }) => zones.includes(id)).flatMap(({ rects }) => rects),
    walls: storeWalls(snapshot),
    doors: COMPACT_DOORS.filter(({ zone }) => zones.includes(zone)).length,
  };
  await expect.poll(() => shell(page)).toMatchObject(expected);
  return shell(page);
}

test('compact starter gains real floor, exterior walls and doors on a paid pad purchase', async ({
  page,
}) => {
  await open(page);
  const start = await checkGeometry(page);
  expect(start).toMatchObject({ zones: ['shop'], egg: false, corn: false, effect: false });
  const sceneLocations = await page.evaluate(() => {
    const { world } = window.__MARKET__;
    const onGround = (name: string) => {
      const position = world.scene.getObjectByName(name)!.position;
      return { x: position.x * 100 + 640, y: position.z * 100 + 390 };
    };
    const markers = world.scene.getObjectByName('checkout-queue-slots') as InstancedMesh;
    const matrix = markers.matrix.clone();
    markers.getMatrixAt(49, matrix);
    return {
      tomato: onGround('plot-tomato-0'),
      trash: onGround('trash-bin'),
      slot49: { x: matrix.elements[12] * 100 + 640, y: matrix.elements[14] * 100 + 390 },
    };
  });
  const layout = { layoutVersion: 7 } as const;
  expect(sceneLocations.tomato).toEqual(plotAt(layout, 'tomato', 0));
  expect(sceneLocations.trash.x).toBeCloseTo(trashPosition(layout).x, 3);
  expect(sceneLocations.trash.y).toBeCloseTo(trashPosition(layout).y, 3);
  expect(sceneLocations.slot49.x).toBeCloseTo(queueSlot(layout, 49).x, 3);
  expect(sceneLocations.slot49.y).toBeCloseTo(queueSlot(layout, 49).y, 3);

  await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    engine.economy.earn(100);
    const pad = engine.pads.views().find(({ id }) => id === 'chickenCoop')!;
    engine.state.player = { ...pad.position };
  });
  await page.waitForFunction(() => window.__MARKET__.engine.state.upgrades.eggPlots === 1);
  await page.waitForFunction(() =>
    window.__MARKET__.world.scene.getObjectByName('market-construction'),
  );
  const expanded = await checkGeometry(page);
  expect(expanded).toMatchObject({
    zones: ['shop', 'market'],
    egg: true,
    corn: true,
    standId: start.standId,
  });
  expect(expanded.walls).not.toEqual(start.walls);
  expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(20);
  await page.waitForFunction(
    () => !window.__MARKET__.world.scene.getObjectByName('market-construction'),
  );

  await page.evaluate((position) => {
    const { state } = window.__MARKET__.engine;
    state.player = { x: position.x + 55, y: position.y + 35 };
    state.shelves.tomato = 2;
    state.tutorialStep = 4;
  }, departmentServicePosition());
  const guide = page.locator('#goal-guide');
  const upgrade = page.getByRole('button', { name: 'Tomato stand · Upgrades' });
  await expect(guide).toBeVisible();
  await expect(guide.locator('small')).toBeHidden();
  await expect(upgrade).toBeVisible();
  const arrow = (await guide.boundingBox())!;
  const button = (await upgrade.boundingBox())!;
  expect(
    arrow.x + arrow.width <= button.x ||
      button.x + button.width <= arrow.x ||
      arrow.y + arrow.height <= button.y ||
      button.y + button.height <= arrow.y,
  ).toBe(true);
});

test('second checkout can open its wing before the expansion and a restored shell is instant', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.evaluate((xp) => {
    const { engine } = window.__MARKET__;
    engine.economy.earn(30_000);
    engine.state.xp = xp;
    engine.state.totalServed = 300;
    if (!engine.purchaseUpgrade('cashier') || !engine.purchaseUpgrade('secondCashier'))
      throw Error('Checkout purchases failed');
  }, xpForLevel(20));
  const wing = await checkGeometry(page);
  expect(wing).toMatchObject({ zones: ['shop', 'production'], egg: false, effect: false });
  await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    for (let i = 0; i < 4; i++) {
      if (!engine.purchaseUpgrade('expansion')) throw Error(`Expansion ${i + 1} failed`);
    }
  });
  expect(await checkGeometry(page)).toMatchObject({
    zones: ['shop', 'production', 'coffee', 'garden', 'dairy'],
    egg: false,
    corn: false,
    effect: false,
    standId: wing.standId,
  });
  const stored = await page.evaluate(() => {
    const { engine, save } = window.__MARKET__;
    const current = engine.snapshot();
    current.layoutVersion = 6;
    const encoded = save.export(current);
    return { encoded, money: current.money };
  });
  // Import a layout-6 backup through the same user-facing controls as a real restore.
  await page.locator('#toolbar-toggle').click();
  await page.locator('#settings-button').click();
  await page.locator('#import-backup').setInputFiles({
    name: 'ap1-layout6.json',
    mimeType: 'application/json',
    buffer: Buffer.from(stored.encoded),
  });
  await expect(page.locator('#backup-preview')).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#confirm-import').click();
  await page.waitForFunction(
    () => window.__MARKET__?.ready && window.__MARKET__.engine.state.upgrades.expansion === 4,
  );

  expect(await checkGeometry(page)).toMatchObject({
    zones: ['shop', 'production', 'coffee', 'garden', 'dairy'],
    effect: false,
  });
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.money))
    .toBe(stored.money);
  const shelf = shelfPosition({ layoutVersion: 7 }, 'milk');
  const actual = await page.evaluate(() => {
    const model = window.__MARKET__.world.scene.getObjectByName('shelf-milk')!;
    return { x: model.position.x * 100 + 640, y: model.position.z * 100 + 390 };
  });
  expect(actual).toEqual(shelf);
});
