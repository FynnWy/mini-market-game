import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { plotAt } from '../src/game/data/layout';
import { walkRoute } from '../src/game/systems/Navigation';
import type { Vec2 } from '../src/game/types';

test.use({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true });
const builds = {
  ap2: process.env.AP2_URL,
  ap1: process.env.AP1_URL,
  flight: process.env.AP1_FLIGHT_URL,
};

async function walk(page: Page, destination: Vec2) {
  const snapshot = await page.evaluate(() => window.__MARKET__.engine.snapshot());
  const points = walkRoute(snapshot, snapshot.player, destination, 'manager');
  const end = await page.evaluate(
    ({ points, speed }) => {
      const { engine } = window.__MARKET__;
      for (const point of points) {
        for (let frame = 0; frame < 400; frame++) {
          const { player, walkSpeed } = engine.state;
          const x = point.x - player.x;
          const y = point.y - player.y;
          if (Math.hypot(x, y) < 1) break;
          const step = (speed * walkSpeed * 25) / 1000;
          engine.update(25, { x: x / step, y: y / step });
        }
      }
      return engine.state.player;
    },
    { points, speed: GAME_CONFIG.playerSpeed },
  );
  expect(Math.hypot(end.x - destination.x, end.y - destination.y)).toBeLessThan(3);
}

const advance = (page: Page, ms: number) =>
  page.evaluate((duration) => {
    const { engine } = window.__MARKET__;
    for (let elapsed = 0; elapsed < duration; elapsed += 50)
      engine.update(Math.min(50, duration - elapsed));
  }, ms);

test('AP2 earns its first seller and keeps the upgrade in an isolated offline save', async ({
  context,
  page,
}) => {
  test.skip(!Object.values(builds).every(Boolean), 'Provide the three accepted production builds');
  test.setTimeout(110_000);
  // Keep the builds on the same origin. Disconnect the origin to test WebKit's actual SW fallback.
  const server = createServer(async (request, response) => {
    const [, edition, ...path] = (request.url ?? '').split('/');
    const base = builds[edition as keyof typeof builds];
    if (!base) return void response.writeHead(404).end();
    try {
      const file = await fetch(new URL(path.join('/'), base));
      response.writeHead(file.status, {
        'Content-Type': file.headers.get('Content-Type') ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      response.end(Buffer.from(await file.arrayBuffer()));
    } catch {
      response.writeHead(502).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('Could not start the test origin');
  const origin = `http://127.0.0.1:${address.port}`;
  const start = (edition: string) => `${origin}/${edition}/?debug=true`;
  const offlineStatus = () => page.locator('#offline-status');
  const inspectSave = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), `${GAME_CONFIG.saveKey}.ap2`);
  async function disconnect() {
    if (!server.listening) return;
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }

  try {
    let flightBackup = '';
    for (const [edition, layout] of [
      ['flight', 6],
      ['ap1', 7],
    ] as const) {
      await page.goto(start(edition));
      await expect(offlineStatus()).toHaveAttribute('data-offline', 'ready', { timeout: 25_000 });
      expect(await page.evaluate(() => window.__MARKET__.engine.state.layoutVersion)).toBe(layout);
      await page.evaluate(() => window.__MARKET__.setPaused(true));
      if (edition === 'flight')
        flightBackup = await page.evaluate(
          (key) => localStorage.getItem(key)!,
          GAME_CONFIG.saveKey,
        );
    }
    await page.goto(start('ap2'));
    await expect(page).toHaveTitle('Mini Market · AP2 Playtest');
    await expect(offlineStatus()).toHaveAttribute('data-offline', 'ready', { timeout: 25_000 });
    await expect(page.locator('#account-button, .ap2-income')).toHaveCount(2);
    await expect(page.locator('#account-button')).toBeHidden();
    await expect(page.locator('.ap2-income')).toBeHidden();

    const stand = await page.evaluate(() => {
      const { engine, setPaused } = window.__MARKET__;
      setPaused(true);
      engine.state.safePause = true;
      return engine.getDepartmentViews().find(({ id }) => id === 'tomato')!;
    });
    expect(stand).toMatchObject({ economy: 'ap2', staffCount: 0, developmentStage: 1 });
    const field = plotAt({ layoutVersion: 7 }, 'tomato', 0);
    for (let trip = 0; trip < 8; trip++) {
      if ((await page.evaluate(() => window.__MARKET__.engine.state.money)) >= 60) break;
      await walk(page, field);
      await advance(page, 3500);
      if (trip === 0)
        expect(
          await page.evaluate(() => window.__MARKET__.engine.state.inventory.tomato),
        ).toBeGreaterThan(0);
      await walk(page, stand.servicePosition);
      await advance(page, 14_000);
      await walk(page, GAME_CONFIG.cashierSpot);
      await advance(page, 11_000);
      await walk(page, GAME_CONFIG.storeCash);
      await advance(page, 500);
    }
    await walk(page, stand.servicePosition);
    const wallet = await page.evaluate(() => {
      window.__MARKET__.setPaused(false);
      return window.__MARKET__.engine.state.money;
    });
    expect(wallet).toBeGreaterThanOrEqual(60);
    await page.locator('.department-trigger').tap();
    const panel = page.getByRole('dialog', { name: 'Department upgrades' });
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('3.5 s · Service per item');
    await panel.locator('[data-department-upgrade="staff"]').tap();
    await expect(panel).toContainText('1/2 · Sellers per stand');
    await expect.poll(async () => (await inspectSave()).money).toBe(wallet - 60);
    await panel.getByRole('button', { name: 'Close' }).tap();

    await page.getByRole('button', { name: 'Open settings' }).tap();
    await expect(page.locator('#dialog-account')).toHaveCount(0);
    await page.locator('#import-backup').setInputFiles({
      name: 'flight.json',
      mimeType: 'application/json',
      buffer: Buffer.from(flightBackup),
    });
    await expect(page.locator('#backup-preview')).toContainText('without departments');
    const slots = await page.evaluate(
      async (key) => ({
        flight: JSON.parse(localStorage.getItem(key)!).version,
        ap1: JSON.parse(localStorage.getItem(key + '.ap1')!).version,
        ap2: JSON.parse(localStorage.getItem(key + '.ap2')!).version,
        caches: (await caches.keys()).map((name) => name.split('|')[0]).sort(),
      }),
      GAME_CONFIG.saveKey,
    );
    expect(slots).toEqual({
      flight: 2,
      ap1: 2,
      ap2: 3,
      caches: ['mini-market', 'mini-market-ap1', 'mini-market-ap2'],
    });

    await page.close();
    await disconnect();
    const reopened = await context.newPage();
    expect((await reopened.goto(start('ap2')))?.fromServiceWorker()).toBe(true);
    await expect(reopened.locator('#offline-status')).toHaveAttribute('data-offline', 'ready', {
      timeout: 25_000,
    });
    expect(
      await reopened.evaluate(() => {
        const { engine } = window.__MARKET__;
        const { money, layoutVersion } = engine.state;
        const tomato = engine.getDepartmentViews().find(({ id }) => id === 'tomato');
        return { money, layoutVersion, staff: tomato?.staffCount };
      }),
    ).toEqual({ money: wallet - 60, layoutVersion: 7, staff: 1 });
  } finally {
    await disconnect();
  }
});
