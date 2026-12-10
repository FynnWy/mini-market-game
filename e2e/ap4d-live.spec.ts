import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import type { InstancedMesh } from 'three';
import { CASH_POINTS } from '../src/game/data/cashPoints';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { AP4_SAVE_KEY, createInitialState, SaveSystem } from '../src/game/systems/SaveSystem';
import { importAp2Market } from '../src/game/systems/Ap4Import';
import { preparedAp4, savedAp2 } from './fixtures/ap4Market';

const site = process.env.AP4D_URL;
const ap2Key = `${GAME_CONFIG.saveKey}.ap2`;
const urls = (edition: string) => new URL(`${edition}/?debug=true&lang=en`, site).href;

async function start(page: Page) {
  await page.goto(urls('ap4'));
  await page.locator('#ap4-new').tap();
  await page.waitForFunction(() => window.__MARKET__?.ready);
}

test('starts with zero cash, picks, stocks, serves, collects and returns goods in Layout 8', async ({
  page,
}) => {
  test.skip(!site, 'Requires the AP4 portable build');
  test.setTimeout(75_000);
  await start(page);
  const initial = await page.evaluate(() => {
    const { engine, world } = window.__MARKET__;
    return {
      version: engine.state.layoutVersion,
      money: engine.state.money,
      opens: engine
        .getAp4Layout()!
        .zones.filter(({ open }) => open)
        .map(({ id }) => id),
      pallet: engine.getPalletViews()[0].stock,
      scenery: Boolean(world.scene.getObjectByName('ap4-pallet:tomato')),
      oldParking: Boolean(world.scene.getObjectByName('trash-bin')),
    };
  });
  expect(initial).toEqual({
    version: 8,
    money: 0,
    opens: ['shop'],
    pallet: 24,
    scenery: true,
    oldParking: false,
  });
  await expect(page.locator('#account-button')).toBeHidden();
  await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    engine.state.player = { ...engine.getPalletViews()[0].pick };
  });
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.inventory.tomato))
    .toBe(8);
  await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    engine.state.player = engine.departments.servicePosition('tomato');
  });
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.shelves.tomato))
    .toBeGreaterThan(0);
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          window.__MARKET__.engine.state.customers.some(
            (c) => c.state === 'QUEUEING' || c.state === 'PAYING',
          ),
        ),
      { timeout: 42000 },
    )
    .toBe(true);
  await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    engine.state.player = { ...engine.getCheckoutLaneViews()[0].cashier };
  });
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.totalServed), { timeout: 18000 })
    .toBeGreaterThan(0);
  await page.evaluate(({ x, y }) => {
    const { engine } = window.__MARKET__;
    engine.state.player = { x, y };
  }, CASH_POINTS[0].position);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.money))
    .toBeGreaterThan(0);
  await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    engine.state.player = { ...engine.getPalletViews()[0].pick };
  });
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.inventory.tomato))
    .toBe(8);
  await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    engine.state.player = { ...engine.getAp4Layout()!.receiving.returnPoint };
  });
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.inventory.tomato))
    .toBe(0);
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          window.__MARKET__.engine
            .getParkingView()!
            .transitions.some((event) => event.kind === 'depart'),
        ),
      { timeout: 14_000 },
    )
    .toBe(true);
});

test('copies AP2 only after confirmation and reopens offline with a redirected app shell', async ({
  page,
}) => {
  test.skip(!site, 'Requires the AP4 portable build');
  const ap2 = savedAp2('60');
  const raw = JSON.stringify(ap2);
  const credit = importAp2Market(ap2)!.supply!.conversion!.credit;
  await page.addInitScript(({ key, raw }) => localStorage.setItem(key, raw), { key: ap2Key, raw });
  const server = createServer(async (request, response) => {
    // ChatGPT Sites canonicalizes index.html to the directory URL.
    if (request.url === '/ap4/index.html') {
      response.writeHead(307, { Location: '/ap4/' }).end();
      return;
    }
    try {
      const file = await fetch(new URL((request.url ?? '/').slice(1), site!));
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
  const bound = server.address();
  if (!bound || typeof bound === 'string') throw new Error('Cannot start offline test origin');
  const url = `http://127.0.0.1:${bound.port}/ap4/?debug=true&lang=en`;
  try {
    await page.goto(url);
    await page.locator('#ap4-copy').tap();
    await expect(page.locator('#ap4-copy-review')).toContainText(
      'reconstructed from upgrade prices',
    );
    expect(await page.evaluate((key) => localStorage.getItem(key), AP4_SAVE_KEY)).toBeNull();
    await page.locator('#ap4-cancel-copy').tap();
    await expect(page.locator('#ap4-confirm-copy')).toHaveCount(0);
    await page.locator('#ap4-copy').tap();
    await page.locator('#ap4-confirm-copy').tap();
    await page.waitForFunction(() => window.__MARKET__?.ready);
    await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready', {
      timeout: 45000,
    });
    expect(
      await page.evaluate(async () => {
        const { scope } = await navigator.serviceWorker.ready;
        return (await caches.match(new URL('index.html', scope)))?.redirected;
      }),
    ).toBe(true);
    await page.evaluate(() => window.__MARKET__.setPaused(true));
    const read = () =>
      page.evaluate(
        ({ ap2Key, key }) => ({
          source: localStorage.getItem(ap2Key),
          archived: localStorage.getItem(`${key}.import-source`),
          saved: JSON.parse(localStorage.getItem(key)!).money as number,
          credit: window.__MARKET__.engine.state.supply!.conversion!.credit,
        }),
        { ap2Key, key: AP4_SAVE_KEY },
      );
    const result = await read();
    expect(result).toMatchObject({ source: raw, archived: raw, credit, saved: ap2.money + credit });
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
    // A new document must be loaded by the already-installed service worker without any HTTP listener.
    const reopened = await page.goto(`${url}&restart=1`, { waitUntil: 'domcontentloaded' });
    expect(reopened?.fromServiceWorker()).toBe(true);
    await page.waitForFunction(() => window.__MARKET__?.ready);
    await expect(page.locator('#ap4-new')).toHaveCount(0);
    expect(await read()).toEqual(result);
  } finally {
    if (server.listening) {
      server.close();
      server.closeAllConnections();
    }
  }
});

test('accepts an exported AP2 backup without an AP2 save on the origin', async ({ page }) => {
  test.skip(!site, 'Requires the AP4 portable build');
  await page.goto(new URL('ap4/?debug=true&lang=de', site).href);
  await expect(page.locator('#ap4-copy')).toBeHidden();
  await expect(page.locator('#ap4-new')).toHaveText('Neuen Supermarkt beginnen');
  const save = new SaveSystem({ read: () => null, write() {}, clear() {} }, 'ap2');
  const backup = save.export(savedAp2('60'));
  await page.locator('#ap4-file').setInputFiles({
    name: 'ap2.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backup),
  });
  await expect(page.locator('#ap4-copy-review')).toContainText('Gutschrift');
  await page.locator('#ap4-confirm-copy').tap();
  await page.waitForFunction(() => window.__MARKET__?.ready);
  expect(await page.evaluate((source) => localStorage.getItem(source), ap2Key)).toBeNull();
  expect(
    await page.evaluate((key) => localStorage.getItem(`${key}.import-source`), AP4_SAVE_KEY),
  ).toBe(backup);
  await page.locator('#manage-button').tap();
  await expect(page.locator('#management-tab-farms')).toHaveText('Produkte');
  await expect(page.locator('#management-tab-machines')).toHaveCount(0);
  await expect(page.locator('[data-upgrade=machineSpeed] h3')).toHaveText('Liefergeschwindigkeit');
});

test('runs the expanded AP4 market with 50 customers at 402 × 874', async ({ page }) => {
  test.skip(!site, 'Requires the AP4 portable build');
  const stage = preparedAp4('240');
  expect(stage.customers).toHaveLength(50);
  await page.addInitScript(
    ({ key, stage }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(stage));
    },
    { key: AP4_SAVE_KEY, stage },
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(urls('ap4'));
  await page.waitForFunction(() => window.__MARKET__?.ready);
  const result = await page.evaluate(() => {
    const { engine, world, setPaused } = window.__MARKET__;
    setPaused(true);
    const previous = engine.getDeliveryView()!.ratePerMinute;
    const visits = engine.getParkingView()!;
    const stats = world.renderer.info.render;
    return {
      layout: engine.getAp4Layout()!.zones.filter(({ open }) => open).length,
      previous,
      calls: stats.calls,
      triangles: stats.triangles,
      lanes: engine.getCheckoutLaneViews().length,
      visits: visits.visits.length,
      bayIds: [...new Set(visits.visits.map(({ bay }) => bay))].length,
      cars: ['parking-car-body', 'parking-car-trim'].map(
        (name) => (world.scene.getObjectByName(name) as InstancedMesh).count,
      ),
      workers: engine.state.workers.length,
    };
  });
  expect(result).toMatchObject({ layout: 4, visits: 50, bayIds: 50, cars: [50, 50] });
  expect(result.lanes).toBeGreaterThanOrEqual(2);
  expect(result.workers).toBeGreaterThan(0);
  await page.evaluate(() => {
    window.__MARKET__.engine.state.lowPower = true;
  });
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.world.renderer.getPixelRatio()))
    .toBe(1);

  console.info('AP4 50-customer render', {
    normal: { calls: result.calls, triangles: result.triangles },
    lowPower: await page.evaluate(() => {
      const { calls, triangles } = window.__MARKET__.world.renderer.info.render;
      return { calls, triangles };
    }),
  });
});

test('charges upgrades for the first stock worker, delivery, expansion and eggs', async ({
  page,
}) => {
  test.skip(!site, 'Requires the AP4 portable build');
  const baseline = createInitialState('ap4');
  Object.assign(baseline, { money: 50000, xp: 100000, totalServed: 200, safePause: true });
  await page.addInitScript(
    ({ key, baseline }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(baseline));
    },
    { key: AP4_SAVE_KEY, baseline },
  );
  await page.goto(urls('ap4'));
  await page.waitForFunction(() => window.__MARKET__?.ready);
  await page.locator('#manage-button').tap();
  // Delivery has a level and market-area requirement.
  await page.locator('#buy-expansion').tap();
  const delivery = page.locator('[data-upgrade=machineSpeed]');
  await delivery.locator('button').tap();
  await page.locator('#management-tab-staff').tap();
  await page.locator('#buy-helpers').tap();
  await page.locator('#management-tab-farms').tap();
  await page.locator('#buy-eggPlots').tap();
  await expect(page.locator('#buy-eggPlots')).toBeDisabled();
  expect(
    await page.evaluate(() => {
      const { engine } = window.__MARKET__;
      return {
        speed: engine.state.upgrades.machineSpeed,
        expansion: engine.state.upgrades.expansion,
        egg: engine.getPalletViews().some(({ product }) => product === 'egg'),
        workers: engine.state.workers.length,
        zones: engine.getAp4Layout()!.zones.filter(({ open }) => open).length,
        spent: engine.state.money < 50000,
        rate: engine.getDeliveryView()!.ratePerMinute,
      };
    }),
  ).toMatchObject({
    speed: 1,
    expansion: 1,
    egg: true,
    workers: 1,
    zones: 3,
    spent: true,
    rate: 52.800000000000004,
  });
});

test('separates all four local markets, manifest identities and cache scopes', async ({ page }) => {
  test.skip(!site, 'Requires all four portable builds under separate paths');
  for (const edition of ['flight', 'ap1', 'ap2', 'ap4']) {
    await page.goto(urls(edition));
    if (edition === 'ap4') await page.locator('#ap4-new').tap();
    await page.waitForFunction(() => window.__MARKET__?.ready);
    await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready', {
      timeout: 45000,
    });
    await page.evaluate(() => window.__MARKET__.setPaused(true));
    const data = await page.evaluate(async () => ({
      layout: window.__MARKET__.engine.state.layoutVersion,
      scope: (await navigator.serviceWorker.getRegistration())?.scope,
      id: (await (await fetch('./manifest.webmanifest')).json()).id,
    }));
    expect(data.layout).toBe({ flight: 6, ap1: 7, ap2: 7, ap4: 8 }[edition]);
    expect(data.scope).toBe(new URL(`${edition}/`, site).href);
    if (edition !== 'flight') expect(data.id).toBe(`./?edition=${edition}`);
  }
  const keys = await page.evaluate(
    async ({ key, origin }) => ({
      saves: [key, `${key}.ap1`, `${key}.ap2`, `${key}.ap4`].map(
        (id) => JSON.parse(localStorage.getItem(id)!).version,
      ),
      caches: (await caches.keys()).filter((name) => name.includes(origin)),
    }),
    { key: GAME_CONFIG.saveKey, origin: site! },
  );
  expect(keys.saves).toEqual([2, 2, 3, 4]);
  for (const edition of ['flight', 'ap1', 'ap2', 'ap4'])
    expect(
      keys.caches.some((key) =>
        key.startsWith(
          `mini-market${edition === 'flight' ? '' : `-${edition}`}|${new URL(`${edition}/`, site).href}|`,
        ),
      ),
    ).toBe(true);
});
