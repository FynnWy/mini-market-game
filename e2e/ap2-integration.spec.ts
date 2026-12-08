import { once } from 'node:events';
import type { InstancedMesh } from 'three';
import { createServer } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { formatLedger, formatMoney } from '../src/game/data/currency';
import { accountantCapacity } from '../src/game/data/office';
import { plotAt, shopperSpot } from '../src/game/data/layout';
import { walkRoute } from '../src/game/systems/Navigation';
import { emptyItems, productById } from '../src/game/data/products';
import type { DepartmentId, DepartmentUpgrade } from '../src/game/data/departments';
import type { BulkMode } from '../src/game/data/departmentEconomy';
import { stockedAp2Market } from './fixtures/ap2Market';
import type { GameEvent, ProductId, Vec2 } from '../src/game/types';

test.use({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true });
const ap2Key = `${GAME_CONFIG.saveKey}.ap2`;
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
      await page.evaluate(() => {
        window.__MARKET__.setPaused(true);
        window.__MARKET__.setPaused(true);
      });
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
    const cacheScopes = await page.evaluate(async () =>
      (await navigator.serviceWorker.getRegistrations())
        .map(({ scope }) => new URL(scope).pathname)
        .sort(),
    );
    expect(cacheScopes).toEqual(['/ap1/', '/ap2/', '/flight/']);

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
    const income = await page.evaluate(() => {
      const { engine } = window.__MARKET__;
      return { readout: engine.getIncomeRate(), booked: engine.state.ap2!.bookedSales };
    });
    expect(income.booked).toBeGreaterThan(0);
    expect(income.readout.measuredMs).toBe(income.readout.windowMs);
    expect(income.readout.perMinute).toBeGreaterThan(0);
    await expect(page.locator('.ap2-income')).toHaveText(
      `${formatMoney(income.readout.perMinute)} / min`,
    );
    await page.locator('.department-trigger').tap();
    const panel = page.getByRole('dialog', { name: 'Department upgrades' });
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('3.5 s · Service per item');
    await panel.locator('[data-department-upgrade="staff"]').tap();
    await expect(panel).toContainText('1/2 · Sellers per stand');
    await expect.poll(async () => (await inspectSave()).money).toBe(wallet - 60);
    await panel.getByRole('button', { name: 'Close' }).tap();

    await page.getByRole('button', { name: 'More controls' }).tap();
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
        backups: ['', '.ap1', '.ap2'].map(
          (suffix) => JSON.parse(localStorage.getItem(key + suffix + '.backup')!).version,
        ),
        caches: (await caches.keys()).map((name) => name.split('|')[0]).sort(),
      }),
      GAME_CONFIG.saveKey,
    );
    expect(slots).toEqual({
      flight: 2,
      ap1: 2,
      ap2: 3,
      backups: [2, 2, 3],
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

type ObservedPurchase = NonNullable<GameEvent['department']> & Vec2;
type ObservedDevelopment = NonNullable<GameEvent['departmentMilestone']> & { product?: ProductId };

declare global {
  interface Window {
    ap2Purchases: ObservedPurchase[];
    ap2Developments: ObservedDevelopment[];
    ap2AnimatedPayments: number[];
  }
}

const familyView = (page: Page, id: DepartmentId) =>
  page.evaluate(
    (id) => window.__MARKET__.engine.getDepartmentViews().find((view) => view.id === id)!,
    id,
  );

const purchasePanel = (page: Page) => page.getByRole('dialog', { name: 'Department upgrades' });

async function openAtStand(page: Page, product: ProductId) {
  await page.evaluate((product) => {
    const { engine } = window.__MARKET__;
    const stand = engine
      .getDepartmentViews()
      .flatMap(({ stands }) => stands)
      .find(({ productId }) => productId === product)!;
    engine.state.player = { ...stand.servicePosition };
  }, product);
  await page
    .getByRole('button', { name: `Upgrade · ${productById(product)!.name}`, exact: true })
    .tap();
  await expect(purchasePanel(page)).toBeVisible();
}

async function buy(page: Page, id: DepartmentId, kind: DepartmentUpgrade, mode: BulkMode) {
  const panel = purchasePanel(page);
  await panel.getByRole('button', { name: mode === 'max' ? 'MAX' : `×${mode}`, exact: true }).tap();
  const before = await familyView(page, id);
  const old = before.upgrades.find((row) => row.kind === kind)!;
  const quote = old.bulk[mode];
  const wallet = await page.evaluate(() => window.__MARKET__.engine.state.money);
  expect(quote.available).toBe(true);
  await panel.locator(`[data-department-upgrade="${kind}"]`).tap();
  await expect(panel.getByRole('status')).toHaveText('Upgrade purchased');
  const current = await familyView(page, id);
  expect(current.upgrades.find((row) => row.kind === kind)?.level).toBe(old.level + quote.levels);
  expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(wallet - quote.cost);
  return quote;
}

test('live AP2 bulk purchases, shared stands and a handoff while changing stands', async ({
  page,
}) => {
  test.skip(!builds.ap2, 'Provide the AP2 production build through AP2_URL');
  test.setTimeout(110_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const state = stockedAp2Market();
  const tomatoShopper = shopperSpot(state, 'tomato', 0);
  await page.addInitScript(
    ({ key, state }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
    },
    { key: ap2Key, state },
  );
  await page.goto(new URL('?debug=true', builds.ap2!).href);
  await page.waitForFunction(() => window.__MARKET__?.ready);
  await page.evaluate(() => {
    const { world } = window.__MARKET__;
    window.ap2Purchases = [];
    window.ap2Developments = [];
    window.ap2AnimatedPayments = [];
    const rewards = world['rewards'];
    const animatePayment = rewards.purchase.bind(rewards);
    rewards.purchase = (amount, ...rest) => {
      window.ap2AnimatedPayments.push(amount);
      animatePayment(amount, ...rest);
    };
    const show = world.showEvent.bind(world);
    world.showEvent = (event, ...rest) => {
      if (event.department)
        window.ap2Purchases.push({ ...event.department, x: event.x, y: event.y });
      return show(event, ...rest);
    };
    const develop = world.showDepartmentDevelopment.bind(world);
    world.showDepartmentDevelopment = (event, product) => {
      window.ap2Developments.push({ ...event, product });
      develop(event, product);
    };
  });

  expect(
    await page.evaluate(() => {
      const { engine, world } = window.__MARKET__;
      const views = engine.getDepartmentViews();
      return {
        families: views.length,
        stands: views
          .flatMap(({ stands }) => stands)
          .map(({ productId }) => [
            world.scene.getObjectByName(`department:${productId}`)?.visible,
            Boolean(world.scene.getObjectByName(`shelf-${productId}`)?.visible),
          ]),
      };
    }),
  ).toEqual({ families: 8, stands: Array.from({ length: 15 }, () => [true, false]) });

  await openAtStand(page, 'tomato');
  await expect(purchasePanel(page).locator('.ap2-overview')).toContainText(
    productById('tomatoPaste')!.name,
  );
  const speed = await buy(page, 'tomato', 'speed', 1);
  const ten = await buy(page, 'tomato', 'quality', 10);
  expect(ten.levels).toBe(10);
  await expect(purchasePanel(page).locator('.ap2-stage')).toContainText('Stage 2');
  await purchasePanel(page).getByRole('button', { name: 'Close' }).tap();

  await openAtStand(page, 'tomatoPaste');
  await expect(purchasePanel(page).locator('.ap2-stage')).toContainText('Stage 2');
  const max = await buy(page, 'tomato', 'quality', 'max');
  const tomato = await familyView(page, 'tomato');
  expect(tomato.developmentStage).toBeGreaterThanOrEqual(4);
  const staff = await buy(page, 'tomato', 'staff', 1);
  await purchasePanel(page).getByRole('button', { name: 'Close' }).tap();
  await expect
    .poll(() => page.evaluate(() => window.ap2Purchases.map(({ cost }) => cost)))
    .toEqual([speed.cost, ten.cost, max.cost, staff.cost]);
  const effects = await page.evaluate(() => ({
    purchases: window.ap2Purchases,
    development: window.ap2Developments,
  }));
  expect(await page.evaluate(() => window.ap2AnimatedPayments)).toEqual([
    speed.cost,
    ten.cost,
    max.cost,
    staff.cost,
  ]);
  expect(effects.purchases[2]).toMatchObject(
    tomato.stands.find(({ productId }) => productId === 'tomatoPaste')!.position,
  );
  expect(effects.development).toHaveLength(2);
  expect(effects.development[1]).toMatchObject({
    product: 'tomatoPaste',
    oldStage: 2,
    newStage: tomato.developmentStage,
  });
  expect(effects.development[1].milestones.length).toBeGreaterThan(1);

  await expect
    .poll(() =>
      page.evaluate(() =>
        ['tomato', 'tomatoPaste'].map((product) => {
          const stand = window.__MARKET__.world.scene.getObjectByName(`department:${product}`)!;
          let sellers = 0;
          stand.traverseVisible((object) => {
            if (object.name === 'department-seller') sellers += (object as InstancedMesh).count;
          });
          return [stand.userData.developmentStage, sellers];
        }),
      ),
    )
    .toEqual(Array.from({ length: 2 }, () => [tomato.developmentStage, 1]));

  await openAtStand(page, 'egg');
  await expect(purchasePanel(page).locator('.ap2-stage')).toContainText('Stage 1');
  expect((await familyView(page, 'egg')).qualityLevel).toBe(1);
  await purchasePanel(page).getByRole('button', { name: 'Close' }).tap();

  await page.getByRole('button', { name: 'Manage market' }).tap();
  const manage = page.locator('#management-dialog');
  await manage.getByRole('tab', { name: 'Goals', exact: true }).tap();
  await expect(manage.locator('[data-claim-goal="ap2-quality-10"]')).toBeEnabled();
  await expect(manage.locator('[data-claim-goal^="brand-"]')).toHaveCount(0);
  await manage.getByRole('tab', { name: 'Store', exact: true }).tap();
  await expect(manage.locator('[data-upgrade="brand"]')).toHaveCount(0);
  await manage.getByRole('tab', { name: 'Staff', exact: true }).tap();
  const accountant = accountantCapacity(
    await page.evaluate(() => window.__MARKET__.engine.snapshot()),
  );
  await expect(manage.locator('[data-upgrade="accountant"] .upgrade-effect')).toContainText(
    `${formatLedger(accountant)} / trip`,
  );
  await manage.locator('#management-close').tap();

  // Force a deterministic shopper encounter with the production customer and service systems.
  await page.evaluate(
    ({ spot, basket, position }) => {
      const { engine, setPaused } = window.__MARKET__;
      setPaused(true);
      engine.state.player = { ...position };
      engine.state.customers = [
        {
          ...spot,
          id: 300,
          targetProduct: 'tomato',
          targetQuantity: 1,
          basketCapacity: 3,
          basket,
          state: 'WAITING_FOR_PRODUCT',
          color: 0xdd6f67,
          waitTime: 0,
          path: [],
        },
      ];
      for (const department of Object.values(engine.state.ap2!.departments))
        department.services = {};
      engine.state.shelves.tomato = 8;
      engine.state.shelves.egg = 8;
    },
    { spot: tomatoShopper, basket: emptyItems(), position: tomato.stands[0].servicePosition },
  );
  await page.evaluate(() => new Promise(requestAnimationFrame));
  const delivered = await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    const customer = engine.state.customers.find(({ id }) => id === 300)!;
    for (let frame = 0; frame < 100 && customer.targetProduct === 'tomato'; frame++)
      engine.update(25);
    return {
      tomatoes: customer.basket.tomato,
      next: customer.targetProduct,
      state: customer.state,
    };
  });
  expect(delivered.tomatoes).toBe(1);
  expect(delivered.next).not.toBe('tomato');
  expect(delivered.state).toBe('MOVING_TO_SHELF');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const scene = window.__MARKET__.world.scene;
        const transfers = scene.children.filter(({ name }) => name === 'department-handoff');
        const stand = scene.getObjectByName('department:tomato')!;
        return transfers.filter(
          ({ position }) =>
            Math.hypot(position.x - stand.position.x, position.z - stand.position.z) < 0.1,
        ).length;
      }),
    )
    .toBe(1);

  await page.reload();
  await page.waitForFunction(() => window.__MARKET__?.ready);
  expect(await familyView(page, 'tomato')).toMatchObject({
    qualityLevel: tomato.qualityLevel,
    developmentStage: tomato.developmentStage,
    staffCount: 1,
  });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__MARKET__.world.scene.getObjectByName('department:tomatoPaste')?.userData
            .developmentStage,
      ),
    )
    .toBe(tomato.developmentStage);
});
