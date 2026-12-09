import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import type { InstancedMesh } from 'three';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { CHECKOUT_LANES, PARKING_LOT } from '../src/game/data/layout';
import { emptyItems } from '../src/game/data/products';
import { xpForLevel } from '../src/game/data/upgrades';
import type { GameState } from '../src/game/types';
import { crowdedAp2Market, stockedAp2Market } from './fixtures/ap2Market';

const base = process.env.AP2_URL;
const key = `${GAME_CONFIG.saveKey}.ap2`;

async function start(page: Page, state?: GameState, url = base!) {
  if (state)
    await page.addInitScript(
      ({ key, state }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
      },
      { key, state },
    );
  await page.goto(new URL('?debug=true', url).href);
  await page.waitForFunction(() => window.__MARKET__?.ready);
}

test('migrates an AP2 save and buys lane 3 and lane 4 at their real local pads', async ({
  page,
}) => {
  test.skip(!base, 'Requires the AP2 build');
  const save = stockedAp2Market(2_000_000_000);
  save.economyRevision = 1;
  save.xp = xpForLevel(125);
  save.ap2!.departments.tomato.quality = 500;
  save.ap2!.departments.tomato.staff = 6;
  save.player = { ...CHECKOUT_LANES[2].offer! };
  await start(page, save);
  expect(
    await page.evaluate(() => {
      const { state } = window.__MARKET__.engine;
      return { revision: state.economyRevision, staff: state.ap2!.departments.tomato.staff };
    }),
  ).toEqual({ revision: 2, staff: 6 });
  const button = page.locator('#checkout-lane-buy');
  for (const lane of [3, 4]) {
    const expected = await page.evaluate(() => {
      const { engine } = window.__MARKET__;
      const offer = engine.getCheckoutLaneOffer()!;
      engine.state.player = { ...offer.position };
      return { lane: offer.lane, charged: engine.state.money - offer.cost };
    });
    expect(expected.lane).toBe(lane);
    await expect(button).toHaveAttribute('data-lane', String(lane));
    await expect(button).toBeVisible();
    await button.tap();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const { world, engine } = window.__MARKET__;
          return {
            lanes: engine.getCheckoutLaneViews().length,
            wallet: engine.state.money,
            counter: !!world.scene.getObjectByName(
              `ap3c-checkout:${engine.getCheckoutLaneViews().length}`,
            ),
          };
        }),
      )
      .toEqual({ lanes: lane, wallet: expected.charged, counter: true });
  }
  await expect(button).toBeHidden();
  expect(
    await page.evaluate(() => {
      const { world } = window.__MARKET__;
      return Boolean(
        world.scene.getObjectByName('checkout-counter') ||
        world.scene.getObjectByName('second-checkout'),
      );
    }),
  ).toBe(false);

  // The actual engine processes a basket with more items than revision 1 allowed.
  await page.evaluate(
    ({ lane, basket }) => {
      const { engine } = window.__MARKET__;
      const shopper = engine.state.customers.find(({ bay }) => bay === 0);
      const order = {
        ...lane.pay,
        lane: 3 as const,
        id: 880,
        bay: 0,
        state: 'SECOND_QUEUEING' as const,
        targetProduct: 'tomato' as const,
        targetQuantity: 9,
        basketCapacity: 12,
        waitTime: 0,
        basket,
        path: [],
        color: 0xd89044,
      };
      if (shopper) Object.assign(shopper, order);
      else engine.state.customers.push(order);
    },
    { lane: CHECKOUT_LANES[2], basket: { ...emptyItems(), tomato: 9 } },
  );
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.cashStacks.second.amount), {
      timeout: 25_000,
    })
    .toBeGreaterThan(0);
});

test('draws a prepared 50-customer market with two vehicle batches and four lanes', async ({
  page,
}) => {
  test.skip(!base, 'Requires the AP2 build');
  const save = crowdedAp2Market();
  save.ap2!.checkoutLanes = 2;
  for (let index = 0; index < save.customers.length; index++) save.customers[index].bay = index;
  save.player = { x: 1750, y: 980 };
  await start(page, save);
  await page.evaluate(() => window.__MARKET__.setPaused(true));
  const stats = () =>
    page.evaluate(() => {
      const { engine, world } = window.__MARKET__;
      return {
        visits: engine.getParkingView()!.visits.length,
        lanes: engine.getCheckoutLaneViews().length,
        cars: ['parking-car-body', 'parking-car-trim'].map(
          (name) => (world.scene.getObjectByName(name) as InstancedMesh).count,
        ),
        calls: world.renderer.info.render.calls,
        triangles: world.renderer.info.render.triangles,
        ratio: world.renderer.getPixelRatio(),
      };
    });
  const normal = await stats();
  expect(normal).toMatchObject({ visits: 50, lanes: 4, cars: [50, 50] });
  expect(normal.calls).toBeLessThan(400);
  await page.evaluate(() => {
    window.__MARKET__.engine.state.lowPower = true;
  });
  await expect.poll(async () => (await stats()).ratio).toBe(1);
  const low = await stats();
  expect(low.triangles).toBeLessThanOrEqual(normal.triangles);
  await page.evaluate(({ aisle, footpath }) => {
    const { engine } = window.__MARKET__;
    engine.state.player = { x: aisle.x + 55, y: footpath.y + 170 };
    engine.state.lowPower = false;
  }, PARKING_LOT);
  await page.waitForFunction(
    ({ aisle, footpath }) =>
      window.__MARKET__.world.screenPosition(aisle.x, footpath.y + 150, 0).visible,
    PARKING_LOT,
  );
  const parkingNormal = await stats();
  await page.evaluate(() => {
    window.__MARKET__.engine.state.lowPower = true;
  });
  await expect.poll(async () => (await stats()).ratio).toBe(1);
  const parkingLow = await stats();
  expect(parkingNormal.calls).toBeLessThan(400);
  expect(parkingLow.triangles).toBeLessThanOrEqual(parkingNormal.triangles);
  console.info(
    'AP3C-D prepared 50-visitor market',
    JSON.stringify({
      checkout: { normal, low },
      parking: { normal: parkingNormal, low: parkingLow },
    }),
  );
});

test('retains a full basket and lane assignment on offline restart', async ({ page }) => {
  test.skip(!base, 'Requires the AP2 build');
  const save = stockedAp2Market(500_000);
  save.ap2!.checkoutLanes = 2;
  save.customers = [
    {
      ...CHECKOUT_LANES[3].next[2],
      id: 400,
      bay: 7,
      lane: 4,
      state: 'MOVING_TO_SECOND_CHECKOUT',
      targetProduct: 'tomato',
      targetQuantity: 9,
      basket: { ...emptyItems(), tomato: 9 },
      basketCapacity: 12,
      path: [{ ...CHECKOUT_LANES[3].pay }],
      waitTime: 0,
      color: 0xa5815b,
    },
  ];
  // Disconnect the real HTTP listener. WebKit's setOffline can also block its worker.
  const server = createServer(async (request, response) => {
    try {
      const file = await fetch(new URL((request.url ?? '/').slice(1), base!));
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
  const origin = server.address();
  if (!origin || typeof origin === 'string') throw new Error('Cannot start offline test origin');
  const url = `http://127.0.0.1:${origin.port}/`;
  try {
    await start(page, save, url);
    await page.evaluate(() => window.__MARKET__.setPaused(true));
    await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready', {
      timeout: 25_000,
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
    await page.goto(`${url}?debug=true&restart=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__MARKET__?.ready);
    await page.evaluate(() => window.__MARKET__.setPaused(true));
    expect(
      await page.evaluate(() => {
        const { engine } = window.__MARKET__;
        const shopper = engine.state.customers.find(({ id }) => id === 400);
        return {
          lanes: engine.getCheckoutLaneViews().length,
          bay: shopper?.bay,
          lane: shopper?.lane,
          basket: shopper?.basket.tomato,
        };
      }),
    ).toEqual({ lanes: 4, bay: 7, lane: 4, basket: 9 });
  } finally {
    if (server.listening) {
      server.close();
      server.closeAllConnections();
    }
  }
});
