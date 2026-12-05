import { once } from 'node:events';
import { createServer } from 'node:http';
import { devices, expect, test as base } from '@playwright/test';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { CAMERA_ZOOM } from '../src/game/data/cameraConfig';

const test = base.extend<{ offlineHost: { url: URL; disconnect: () => Promise<void> } }>({
  offlineHost: async ({ baseURL }, use) => {
    const upstream = new URL(baseURL!);
    // Turn off the HTTP origin itself. WebKit's Playwright offline switch also blocks
    // service-worker navigations, which does not model a disconnected device here.
    const server = createServer(async (request, response) => {
      try {
        const asset = await fetch(upstream.origin + request.url);
        response.writeHead(asset.status, {
          'Content-Type': asset.headers.get('Content-Type') ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        response.end(Buffer.from(await asset.arrayBuffer()));
      } catch {
        response.writeHead(502).end();
      }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (typeof address !== 'object' || !address) throw new Error('Offline host failed to start');
    const url = new URL(upstream.pathname, `http://127.0.0.1:${address.port}`);
    const disconnect = async () => {
      if (!server.listening) return;
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    };
    try {
      await use({ url, disconnect });
    } finally {
      await disconnect();
    }
  },
});

test.use({
  viewport: devices['iPhone 17 Pro'].screen,
  deviceScaleFactor: devices['iPhone 17 Pro'].deviceScaleFactor,
  isMobile: true,
  hasTouch: true,
  locale: 'en-US',
});

test('the installed build reopens offline with models, settings and an autosaved market', async ({
  context,
  page,
  offlineHost,
}) => {
  test.setTimeout(80_000);
  const { origin } = offlineHost.url;
  const external: string[] = [];
  context.on('request', (request) => {
    if (!request.url().startsWith(origin + '/')) external.push(request.url());
  });
  const offlineFailures: string[] = [];
  const gameUrl = new URL('?debug=true', offlineHost.url).href;
  await page.goto(gameUrl);
  await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready', {
    timeout: 25_000,
  });
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!;
    const data = await (await fetch(link.href)).json();
    return { ...data, absoluteStart: new URL(data.start_url, link.href).href };
  });
  expect(manifest.display).toBe('standalone');
  expect(manifest.absoluteStart).toBe(offlineHost.url.href);
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual([
    '192x192',
    '512x512',
  ]);

  const savedMarket = { money: 137, cameraZoom: 1.45 };
  await page.evaluate(
    (market) => Object.assign(window.__MARKET__.engine.state, market),
    savedMarket,
  );
  // Wait for the normal autosave before closing the only open game page.
  await expect
    .poll(
      () =>
        page.evaluate(
          (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
          GAME_CONFIG.saveKey,
        ),
      { timeout: 25_000 },
    )
    .toMatchObject(savedMarket);
  await page.close();

  await offlineHost.disconnect();
  const reopened = await context.newPage();
  reopened.on('requestfailed', (request) => offlineFailures.push(request.url()));
  const response = await reopened.goto(gameUrl);
  expect(response?.fromServiceWorker()).toBe(true);
  await expect(reopened.locator('#offline-status')).toHaveAttribute('data-offline', 'ready', {
    timeout: 25_000,
  });
  const result = await reopened.evaluate(async () => {
    const { engine, world } = window.__MARKET__;
    const registration = await navigator.serviceWorker.ready;
    const names = await caches.keys();
    const name = names.find((name) => name.startsWith(`mini-market|${registration.scope}|`))!;
    const cached = await (await caches.open(name)).keys();
    return {
      money: engine.state.money,
      cameraZoom: engine.state.cameraZoom,
      renderZoom: world.camera.zoom,
      assets: cached.map((entry) => new URL(entry.url).pathname),
      fontLoaded: (await document.fonts.load('700 20px Outfit')).length > 0,
    };
  });
  expect(result).toMatchObject({ ...savedMarket, renderZoom: CAMERA_ZOOM.default });
  expect(result.fontLoaded).toBe(true);
  for (const path of [
    'models/player.glb',
    'models/market.glb',
    'animations/reach.glb',
    'animations/cart-walk.glb',
    'fonts/NotoSansArabic.ttf',
    'fonts/DMSans.ttf',
    'fonts/Outfit.ttf',
  ]) {
    const cached = result.assets.find((asset) => asset.endsWith('/' + path));
    expect(cached, path).toBeDefined();
    const response = await reopened.evaluate(async (url) => {
      const asset = await fetch(url);
      return { status: asset.status, size: (await asset.arrayBuffer()).byteLength };
    }, cached!);
    expect(response.status, path).toBe(200);
    expect(response.size, path).toBeGreaterThan(0);
  }
  expect(offlineFailures).toEqual([]);
  expect(external).toEqual([]);
});

test('touch joystick moves and releases in the offline-capable portrait build', async ({
  browserName,
  context,
  page,
}) => {
  test.skip(browserName !== 'chromium', 'Uses Chromium touch input to exercise pointer capture.');
  await page.goto('./?debug=true');
  await page.waitForFunction(() => window.__MARKET__?.ready);
  const stick = page.locator('#joystick');
  const box = (await stick.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const cdp = await context.newCDPSession(page);
  const position = () => page.evaluate(() => ({ ...window.__MARKET__.engine.state.player }));
  const before = await position();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x, y: y - 42 }],
  });
  await expect(stick).toHaveClass(/active/);
  await expect
    .poll(async () => {
      const current = await position();
      return Math.hypot(current.x - before.x, current.y - before.y);
    })
    .toBeGreaterThan(8);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(stick).not.toHaveClass(/active/);
  const released = await position();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  expect(await position()).toEqual(released);
  const player = await page.evaluate(() => {
    const { engine, world } = window.__MARKET__;
    const { x, y } = engine.state.player;
    return { ...world.screenPosition(x, y, 0.45), width: innerWidth, height: innerHeight };
  });
  expect(player.visible).toBe(true);
  expect(player.x / player.width).toBeGreaterThan(0.25);
  expect(player.x / player.width).toBeLessThan(0.75);
  expect(player.y / player.height).toBeGreaterThan(0.3);
  expect(player.y / player.height).toBeLessThan(0.7);
  await expect(page.locator('#sprint-button')).toBeVisible();
});
