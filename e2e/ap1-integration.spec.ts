import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import type { Object3D } from 'three';
import { departmentServicePosition, type DepartmentUpgrade } from '../src/game/data/departments';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { plotAt } from '../src/game/data/layout';
import { walkRoute } from '../src/game/systems/Navigation';
import type { Vec2 } from '../src/game/types';

test.use({
  viewport: { width: 402, height: 874 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
});

const flightUrl = process.env.AP1_FLIGHT_URL;
const ap1SaveKey = `${GAME_CONFIG.saveKey}.ap1`;
const tomatoService = departmentServicePosition();
const trigger = (page: Page) => page.getByRole('button', { name: 'Tomato stand · Upgrades' });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Tomato stand' });

async function ready(page: Page) {
  await page.waitForFunction(() => window.__MARKET__?.ready);
}

async function go(page: Page, target: Vec2) {
  const state = await page.evaluate(() => window.__MARKET__.engine.snapshot());
  const points = walkRoute(state, state.player, target, 'manager');
  const end = await page.evaluate(
    ({ points, speed }) => {
      const { engine } = window.__MARKET__;
      for (const point of points) {
        for (let iteration = 0; iteration < 400; iteration++) {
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
  expect(Math.hypot(end.x - target.x, end.y - target.y)).toBeLessThan(3);
}

/** The first tomato plot on the layout the running engine uses (AP1D: layout 7). */
async function tomatoField(page: Page): Promise<Vec2> {
  const layoutVersion = await page.evaluate(() => window.__MARKET__.engine.state.layoutVersion);
  return plotAt({ layoutVersion }, 'tomato', 0);
}

async function advance(page: Page, milliseconds: number) {
  await page.evaluate((ms) => {
    const { engine } = window.__MARKET__;
    for (let elapsed = 0; elapsed < ms; elapsed += 50) engine.update(Math.min(50, ms - elapsed));
  }, milliseconds);
}

async function view(page: Page) {
  return page.evaluate(() => window.__MARKET__.engine.getDepartmentViews()[0]);
}

async function openUpgrades(page: Page) {
  await trigger(page).tap();
  await expect(panel(page)).toBeVisible();
}

async function upgrade(page: Page, kind: DepartmentUpgrade) {
  await panel(page).locator(`button[data-department-upgrade="${kind}"]`).tap();
}

async function closeUpgrades(page: Page) {
  await panel(page).getByRole('button', { name: 'Close' }).tap();
  await expect(panel(page)).toBeHidden();
}

test('AP1 build: earn the first seller, improve the stand, assist and reopen offline', async ({
  context,
  page,
  baseURL,
}, testInfo) => {
  test.setTimeout(110_000);
  // Disconnect the test origin itself; WebKit's offline emulation also blocks SW navigations.
  const upstream = new URL(baseURL!);
  const server = createServer(async (request, response) => {
    try {
      const file = await fetch(upstream.origin + request.url);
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
  if (!address || typeof address === 'string') throw Error('Could not start offline test origin');
  const url = `http://127.0.0.1:${address.port}/?debug=true`;
  async function stopOrigin() {
    if (!server.listening) return;
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }

  try {
    await page.goto(url);
    await ready(page);
    await expect(page).toHaveTitle('Mini Market · AP1 Playtest');
    expect(await page.evaluate(() => window.__MARKET__.engine.state.layoutVersion)).toBe(7);
    expect(await view(page)).toMatchObject({
      qualityLevel: 1,
      staffCount: 0,
      speedLevel: 1,
      developmentStage: 1,
    });
    await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready', {
      timeout: 25_000,
    });
    expect(
      await page.evaluate(
        async () => (await (await fetch('./manifest.webmanifest')).json()).short_name,
      ),
    ).toBe('Market AP1');

    await expect
      .poll(() =>
        page.evaluate(() => {
          const scene = window.__MARKET__.world.scene;
          return [
            scene.getObjectByName('shelf-tomato')?.visible,
            scene.getObjectByName('department:tomato')?.visible,
          ];
        }),
      )
      .toEqual([false, true]);
    await page.getByRole('button', { name: 'Manage market' }).tap();
    const manage = page.locator('#management-dialog');
    await expect(manage.locator('[data-upgrade="carts"] .upgrade-effect')).toContainText('8 carts');
    await manage.getByRole('tab', { name: 'Staff', exact: true }).tap();
    await expect(manage.locator('[data-upgrade="helperCapacity"] .upgrade-effect')).toContainText(
      '4 items each',
    );
    await manage.locator('#management-close').tap();

    // Keep the frame loop from adding elapsed time while routing, then step the real engine.
    await page.evaluate(() => {
      window.__MARKET__.setPaused(true);
      document.querySelector<HTMLElement>('#debug-panel')!.hidden = true;
    });
    let balance = 0;
    for (let trip = 0; trip < 8 && balance < 60; trip++) {
      await go(page, await tomatoField(page));
      await advance(page, 3500);
      if (trip === 0)
        expect(
          await page.evaluate(() => window.__MARKET__.engine.state.inventory.tomato),
        ).toBeGreaterThan(0);
      await go(page, tomatoService);
      await advance(page, 13_000);
      if (trip === 0) {
        const first = await page.evaluate(() => {
          const { state } = window.__MARKET__.engine;
          return {
            stocked: state.career.firstActions.stock,
            hasReceivedTomatoes: state.customers.some((customer) => customer.basket.tomato > 0),
            employees: state.departments.tomato.staff,
          };
        });
        expect(first.stocked).toBeTruthy();
        expect(first.hasReceivedTomatoes).toBe(true);
        expect(first.employees).toBe(0);
      }
      await go(page, GAME_CONFIG.cashierSpot);
      await advance(page, 9500);
      if (trip === 0)
        expect(
          await page.evaluate(() => window.__MARKET__.engine.state.cashStacks.store.amount),
        ).toBeGreaterThan(0);
      await go(page, GAME_CONFIG.storeCash);
      await advance(page, 100);
      balance = await page.evaluate(() => window.__MARKET__.engine.state.money);
    }
    expect(balance).toBeGreaterThanOrEqual(60);
    await go(page, tomatoService);
    await page.evaluate(() => {
      const { engine, setPaused } = window.__MARKET__;
      engine.state.safePause = true;
      setPaused(false);
    });
    await openUpgrades(page);
    await expect(panel(page)).toContainText('Next stand improvement at quality 10');
    const beforePause = await page.evaluate(() => window.__MARKET__.engine.state.elapsed);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(await page.evaluate(() => window.__MARKET__.engine.state.elapsed)).toBe(beforePause);
    const beforeStaff = (await view(page)).upgrades.find((row) => row.kind === 'staff')!.cost!;
    const beforeWallet = await page.evaluate(() => window.__MARKET__.engine.state.money);
    await upgrade(page, 'staff');
    await expect.poll(async () => (await view(page)).staffCount).toBe(1);
    expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(
      beforeWallet - beforeStaff,
    );
    if (process.env.AP1_SCREENSHOTS === '1')
      await page.screenshot({ path: testInfo.outputPath('ap1-upgrades.png') });
    await closeUpgrades(page);

    // Accelerate later milestones with a funded test market. All upgrades and service
    // transitions below still execute the production engine, including purchase gates.
    await page.evaluate(() => {
      const { engine } = window.__MARKET__;
      engine.economy.earn(1_000_000_000);
      if (!engine.purchaseUpgrade('cashier')) throw Error('The cashier purchase failed');
    });
    await openUpgrades(page);
    await upgrade(page, 'staff');
    const beforeSpeed = (await view(page)).serviceDurationMs;
    await upgrade(page, 'speed');
    await upgrade(page, 'quality');
    await expect.poll(async () => (await view(page)).staffCount).toBe(2);
    expect((await view(page)).serviceDurationMs).toBeLessThan(beforeSpeed);
    expect((await view(page)).qualityLevel).toBe(2);
    await closeUpgrades(page);

    const stages = [await visualStage(page)];
    for (const [quality, stage] of [
      [10, 2],
      [25, 3],
      [50, 4],
    ] as const) {
      await page.evaluate((goal) => {
        const { engine } = window.__MARKET__;
        while (engine.getDepartmentViews()[0].qualityLevel < goal) {
          if (!engine.purchaseDepartmentUpgrade('tomato', 'quality').ok)
            throw Error('A quality upgrade was rejected');
        }
        // Each batch is test acceleration. Keep its piled-up notifications out of the screenshot.
        engine.drainEvents();
      }, quality);
      await expect.poll(() => visualStage(page)).toEqual({ stage, extras: stage - 1 });
      stages.push(await visualStage(page));
    }
    expect(stages).toEqual([
      { stage: 1, extras: 0 },
      { stage: 2, extras: 1 },
      { stage: 3, extras: 2 },
      { stage: 4, extras: 3 },
    ]);
    await page.evaluate(() => {
      const { engine } = window.__MARKET__;
      for (let seller = 2; seller < 5; seller++)
        if (!engine.purchaseDepartmentUpgrade('tomato', 'staff').ok)
          throw Error('Additional hire failed');
      engine.state.lowPower = true;
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const { scene } = window.__MARKET__.world;
          let sellers = 0;
          scene.traverseVisible((object) => {
            if (object.name === 'department-seller') sellers++;
          });
          const label = scene.getObjectByName('label:department:tomato:staff-count')!;
          return [sellers, label.userData.worldLabel.text];
        }),
      )
      .toEqual([2, '5 sellers']);

    await page.evaluate(() => window.__MARKET__.setPaused(true));
    await go(page, await tomatoField(page));
    await advance(page, 3500);
    await go(page, tomatoService);
    await advance(page, 240);
    const standAssist = await page.evaluate(() => {
      const { engine } = window.__MARKET__;
      // Compare a staffed slot after one genuine assistance tick.
      const current = engine.state.departments.tomato.services[0];
      if (!current) return null;
      const before = current.progress;
      const duration = engine.getDepartmentViews()[0].serviceDurationMs;
      engine.update(50);
      return {
        cadence: 50 / duration,
        progress: engine.state.departments.tomato.services.find(
          ({ customerId }) => customerId === current.customerId,
        )?.progress,
        before,
        active: engine.getDepartmentViews()[0].activeServices,
      };
    });
    expect(standAssist?.active).toBeGreaterThan(0);
    expect((standAssist?.progress ?? 1) - standAssist!.before).toBeGreaterThan(
      standAssist!.cadence,
    );
    await page.evaluate(() => window.__MARKET__.setPaused(false));
    await page.waitForFunction(
      () => window.__MARKET__.world.scene.getObjectByName('department-handoff'),
      null,
      { timeout: 12_000 },
    );
    if (process.env.AP1_SCREENSHOTS === '1')
      await page.screenshot({ path: testInfo.outputPath('ap1-stand.png') });

    await page.evaluate(() => window.__MARKET__.setPaused(true));
    await go(page, GAME_CONFIG.cashierSpot);
    const tillAssist = await page.evaluate(() => {
      const { engine } = window.__MARKET__;
      let biggestStep = 0;
      for (let tick = 0; tick < 240; tick++) {
        const before = engine.state.checkoutProgress;
        engine.update(50);
        biggestStep = Math.max(biggestStep, engine.state.checkoutProgress - before);
      }
      return biggestStep;
    });
    expect(tillAssist).toBeGreaterThan(50);
    await page.evaluate(() => {
      // The public pause action flushes this market to the test-build namespace.
      window.__MARKET__.setPaused(false);
      window.__MARKET__.setPaused(true);
    });
    const saved = await page.evaluate((key) => {
      const json = JSON.parse(localStorage.getItem(key)!) as {
        money: number;
        departments: { tomato: { quality: number; staff: number; speed: number } };
        features?: unknown;
      };
      return { money: json.money, department: json.departments.tomato, features: json.features };
    }, ap1SaveKey);
    expect(saved.features).toBeUndefined();
    await page.reload();
    await ready(page);
    expect(await view(page)).toMatchObject({
      staffCount: saved.department.staff,
      qualityLevel: saved.department.quality,
      speedLevel: saved.department.speed,
    });
    await page.close();
    await stopOrigin();
    const restarted = await context.newPage();
    const response = await restarted.goto(url);
    expect(response?.fromServiceWorker()).toBe(true);
    await ready(restarted);
    expect(await view(restarted)).toMatchObject({
      staffCount: saved.department.staff,
      qualityLevel: saved.department.quality,
      developmentStage: 4,
    });
    expect(await restarted.evaluate(() => window.__MARKET__.engine.state.money)).toBe(saved.money);
    expect(
      await restarted.evaluate(() => {
        const { engine, world } = window.__MARKET__;
        return {
          layout: engine.state.layoutVersion,
          scene: Boolean(world.scene.getObjectByName('market-shell')),
          animating: Boolean(world.scene.getObjectByName('market-construction')),
        };
      }),
    ).toEqual({ layout: 7, scene: true, animating: false });
    expect(
      await restarted.evaluate((key) => localStorage.getItem(key), GAME_CONFIG.saveKey),
    ).toBeNull();
  } finally {
    await stopOrigin();
  }
});

async function visualStage(page: Page) {
  return page.evaluate(() => {
    const stand = window.__MARKET__.world.scene.getObjectByName('department:tomato') as Object3D;
    return {
      stage: stand.userData.developmentStage as number,
      extras: stand.children.filter(
        (object) => object.visible && object.name.startsWith('department-tomato-stage-'),
      ).length,
    };
  });
}

test('normal Flight build leaves the department off', async ({ page }) => {
  test.skip(!flightUrl, 'Provide a normal Flight build through AP1_FLIGHT_URL');
  await page.goto(new URL('?debug=true', flightUrl!).href);
  await ready(page);
  await expect(page).toHaveTitle('Mini Market Manager');
  expect(await page.evaluate(() => window.__MARKET__.engine.getDepartmentViews())).toEqual([]);
  await expect(trigger(page)).toHaveCount(0);
  expect(
    await page.evaluate(() => ({
      oldShelf: window.__MARKET__.world.scene.getObjectByName('shelf-tomato')?.visible,
      prototype: Boolean(window.__MARKET__.world.scene.getObjectByName('department:tomato')),
      views: window.__MARKET__.engine.getDepartmentViews().length,
      layout: window.__MARKET__.engine.state.layoutVersion,
      compact: Boolean(window.__MARKET__.world.scene.getObjectByName('market-shell')),
    })),
  ).toEqual({ oldShelf: true, prototype: false, views: 0, layout: 6, compact: false });
});
