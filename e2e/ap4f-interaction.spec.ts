import { expect, test, type Page } from '@playwright/test';
import type { InstancedMesh } from 'three';
import { AP4_ECONOMY } from '../src/game/data/ap4Economy';
import { cashPosition } from '../src/game/data/cashPoints';
import type { DepartmentUpgrade } from '../src/game/data/departments';
import type { BulkMode } from '../src/game/data/departmentEconomy';
import { shopperSpot } from '../src/game/data/layout';
import { emptyItems } from '../src/game/data/products';
import { upgradeCost } from '../src/game/data/upgrades';
import { AP4_SAVE_KEY, createInitialState } from '../src/game/systems/SaveSystem';
import type { CustomerData, GameState, ProductId, Vec2 } from '../src/game/types';

const base = process.env.AP4D_URL;
const start = async (page: Page, prepared: boolean | GameState = false) => {
  if (prepared) {
    const state = prepared === true ? createInitialState('ap4') : prepared;
    if (prepared === true) {
      state.cashStacks.store.amount = 2_500;
      state.upgrades.eggPlots = 1;
    }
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

test('pallet goods book immediately and reach the moving visible load before appearing', async ({
  page,
}) => {
  test.skip(!base, 'Requires a portable AP4 build');
  await start(page);
  const first = await page.evaluate(async () => {
    const { engine, world } = window.__MARKET__;
    const pallet = engine.getPalletViews()[0];
    engine.state.player = { ...pallet.pick };
    const visible = () => world.scene.getObjectByName('player-tray-items')!.children.length;
    const deadline = performance.now() + 5_000;
    while (!engine.state.inventory.tomato && performance.now() < deadline)
      await new Promise(requestAnimationFrame);
    const flight = world.scene.getObjectByName('ap4-pallet-pickup');
    engine.state.player = { x: pallet.pick.x + 42, y: pallet.pick.y + 75 };
    return { booked: engine.state.inventory.tomato, visible: visible(), flight: Boolean(flight) };
  });
  expect(first).toEqual({ booked: 8, visible: 0, flight: true });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { engine, world } = window.__MARKET__;
        return {
          booked: engine.state.inventory.tomato,
          visible: world.scene.getObjectByName('player-tray-items')!.children.length,
          flight: Boolean(world.scene.getObjectByName('ap4-pallet-pickup')),
        };
      }),
    )
    .toEqual({ booked: 8, visible: 6, flight: false });
});

const moneyLabel = new Intl.NumberFormat('de', {
  style: 'currency',
  currency: 'USD',
  currencyDisplay: 'narrowSymbol',
  maximumFractionDigits: 0,
});

async function openTomato(page: Page) {
  await relocate(page, { x: 1140, y: 995 });
  await page.waitForTimeout(600);
  const at = await center(page, 'tomato');
  await page.touchscreen.tap(at.x, at.y);
  const dialog = page.locator('.ap4-department-panel');
  await expect(dialog.locator('h2')).toHaveText('Tomate');
  return dialog;
}

const preview = (page: Page, kind: DepartmentUpgrade, mode: BulkMode) =>
  page.evaluate(
    ({ kind, mode }) => window.__MARKET__.engine.previewDepartmentUpgrade('tomato', kind, mode)!,
    { kind, mode },
  );

test('books the displayed live offer across ×1, ×10 and MAX even when its balance grows', async ({
  page,
}) => {
  test.skip(!base, 'Requires a portable AP4 build');
  const state = createInitialState('ap4');
  state.money = 10_000;
  state.ap2!.departments.tomato.quality = 9;
  await start(page, state);
  const dialog = await openTomato(page);
  const quality = dialog.locator('[data-department-upgrade="quality"]');
  const row = dialog
    .locator('li')
    .filter({ has: page.locator('[data-department-upgrade="quality"]') });
  const staff = await preview(page, 'staff', 1);
  const speed = await preview(page, 'speed', 1);
  await expect(dialog.locator('[data-department-upgrade="staff"]')).toHaveText(
    moneyLabel.format(staff.cost),
  );
  await expect(dialog.locator('li').nth(1).locator('.ap4-offer-effect')).toContainText(
    `${staff.sellers.from} → ${staff.sellers.to}`,
  );
  await expect(dialog.locator('li').nth(2).locator('.ap4-offer-effect')).toContainText(
    [speed.itemServiceMs.from, speed.itemServiceMs.to]
      .map((ms) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`)
      .join(' → '),
  );
  const locations = () =>
    Promise.all([
      dialog.boundingBox(),
      quality.boundingBox(),
      dialog.getByRole('button', { name: 'Schließen' }).boundingBox(),
    ]);
  const startLocations = await locations();
  for (const offer of [staff, speed]) {
    const before = await page.evaluate(() => window.__MARKET__.engine.state.money);
    await dialog.locator(`[data-department-upgrade="${offer.kind}"]`).tap();
    expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(
      before - offer.cost,
    );
    expect((await preview(page, offer.kind, 1)).level.from).toBe(offer.level.to);
    expect(await locations()).toEqual(startLocations);
  }
  for (const [mode, button] of [
    [10, '×10'],
    [1, '×1'],
    ['max', 'MAX'],
  ] as const) {
    await dialog.getByRole('button', { name: button, exact: true }).tap();
    const offer = await preview(page, 'quality', mode);
    await expect(quality.locator('strong')).toHaveText(moneyLabel.format(offer.cost));
    if (mode === 1) await expect(quality.locator('small')).toBeHidden();
    else await expect(quality.locator('small')).toHaveText(`×${offer.levels}`);
    const tomato = offer.products.find(({ productId }) => productId === 'tomato')!;
    await expect(row.locator('.ap4-offer-effect')).toHaveText(
      `${moneyLabel.format(tomato.price.from)} → ${moneyLabel.format(tomato.price.to)}`,
    );
    if (mode === 'max') {
      await page.evaluate(() => {
        window.__MARKET__.engine.state.money += 20_000;
      });
      expect((await preview(page, 'quality', mode)).levels).toBeGreaterThan(offer.levels);
    }
    const before = await page.evaluate(() => window.__MARKET__.engine.state.money);
    await quality.tap();
    await expect(dialog.getByRole('status')).toHaveText('Upgrade gekauft');
    expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(
      before - offer.cost,
    );
    expect((await preview(page, 'quality', 1)).level.from).toBe(offer.level.to);
    expect(await locations()).toEqual(startLocations);
  }
});

test('rejects a stale live quote without charging again and displays actual money and quality gates', async ({
  page,
}) => {
  test.skip(!base, 'Requires a portable AP4 build');
  const state = createInitialState('ap4');
  state.money = 500;
  state.ap2!.departments.tomato.staff = 2;
  await start(page, state);
  const dialog = await openTomato(page);
  const quality = dialog.locator('[data-department-upgrade="quality"]');
  const staff = dialog.locator('[data-department-upgrade="staff"]');
  const staffOffer = await preview(page, 'staff', 1);
  expect(staffOffer.blocked?.reason).toBe('limit');
  await expect(staff).toBeDisabled();
  await expect(dialog).toContainText(/Weitere Verkäufer ab Produktstufe \d+/);

  const before = await page.evaluate(() => {
    const { engine } = window.__MARKET__;
    const changed = engine.purchaseDepartmentUpgrade('tomato', 'quality');
    return { ok: changed.ok, money: engine.state.money };
  });
  expect(before.ok).toBe(true);
  const refreshed = await preview(page, 'quality', 1);
  await quality.tap();
  await expect(dialog.getByRole('status')).toHaveText(/Angebot geändert/);
  expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(before.money);
  expect((await preview(page, 'quality', 1)).level.from).toBe(refreshed.level.from);
  await expect(quality).toHaveText(moneyLabel.format(refreshed.cost));

  await page.evaluate(() => {
    window.__MARKET__.engine.state.money = 0;
  });
  await dialog.getByRole('button', { name: 'MAX', exact: true }).tap();
  const unaffordable = await preview(page, 'quality', 'max');
  expect(unaffordable.blocked).toEqual({ reason: 'money', shortfall: refreshed.cost });
  await expect(quality).toBeDisabled();
  await expect(
    dialog.locator('li').filter({ has: page.locator('[data-department-upgrade="quality"]') }),
  ).toContainText(`Es fehlen $${refreshed.cost}`);
});

test('marks only the warning shopper, hides the cue during service and marks a real departure', async ({
  page,
}) => {
  test.skip(!base, 'Requires a portable AP4 build');
  await start(page);
  const state = createInitialState('ap4');
  const budget = AP4_ECONOMY.patience.standMs;
  const waiting = (id: number, waited: number): CustomerData => ({
    id,
    ...shopperSpot(state, 'tomato', id - 901),
    state: 'WAITING_FOR_PRODUCT',
    targetProduct: 'tomato',
    targetQuantity: 4,
    basketCapacity: 4,
    basket: emptyItems(),
    color: 0xe7be55,
    waitTime: 0,
    path: [],
    waited: { stand: waited, checkout: 0 },
  });
  await page.evaluate(
    (customers) => {
      const { state } = window.__MARKET__.engine;
      state.customers = customers;
      state.shelves.tomato = 0;
    },
    [waiting(901, budget * 0.8), waiting(902, 0)],
  );
  const customer = (id: number) =>
    page.evaluate((id) => {
      const { engine, world } = window.__MARKET__;
      const index = engine.state.customers.findIndex((person) => person.id === id);
      if (index < 0) return null;
      const person = engine.state.customers[index];
      const label = world.scene.getObjectByName(`label:customer:${index}:patience`);
      return {
        warning:
          engine.getPatienceView()!.customers.find((entry) => entry.customerId === id)?.warning ??
          false,
        badge: label?.visible ? (label.userData.worldLabel.text as string) : '',
        state: person.state,
        x: person.x,
        y: person.y,
      };
    }, id);
  await expect.poll(async () => await customer(901)).toMatchObject({ warning: true, badge: '!' });
  expect(await customer(902)).toMatchObject({ warning: false, badge: '' });

  await page.evaluate(() => {
    const { state } = window.__MARKET__.engine;
    state.shelves.tomato = 8;
    state.ap2!.departments.tomato.staff = 1;
  });
  await expect
    .poll(async () => await customer(901))
    .toMatchObject({ warning: false, badge: '', state: 'WAITING_FOR_PRODUCT' });

  await page.evaluate((budget) => {
    const { state } = window.__MARKET__.engine;
    state.shelves.tomato = 0;
    const shopper = state.customers.find(({ id }) => id === 902)!;
    shopper.waited!.stand = budget - 1_000;
  }, budget);
  const walkouts = await page.evaluate(() => window.__MARKET__.engine.state.totalWalkouts);
  await expect.poll(async () => await customer(902)).toMatchObject({ warning: true, badge: '!' });
  await expect
    .poll(async () => await customer(902))
    .toMatchObject({ warning: false, badge: '↪', state: 'LEAVING' });
  const origin = await customer(902);
  await expect
    .poll(async () => {
      const next = await customer(902);
      return next && origin ? Math.hypot(next.x - origin.x, next.y - origin.y) : 0;
    })
    .toBeGreaterThan(10);
  expect(await page.evaluate(() => window.__MARKET__.engine.state.totalWalkouts)).toBe(
    walkouts + 1,
  );
});

test('staff cards and pads use AP4E prices and retain legacy teams above the regular limit', async ({
  page,
}) => {
  test.skip(!base, 'Requires a portable AP4 build');
  const state = createInitialState('ap4');
  state.upgrades.helpers = AP4_ECONOMY.stockWorkers.cap + 3;
  state.money = 10_000;
  await start(page, state);
  const workerCount = state.upgrades.helpers;
  const cap = AP4_ECONOMY.stockWorkers.cap;
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.workers.length))
    .toBe(workerCount);
  const cashier = await page.evaluate(
    () => window.__MARKET__.engine.pads.views().find(({ id }) => id === 'cashier')?.cost,
  );
  expect(cashier).toBe(upgradeCost(state, 'cashier'));
  await page.locator('#manage-button').tap();
  await page.locator('#management-tab-staff').tap();
  const card = page.locator('[data-upgrade="helpers"]');
  await expect(card).toContainText(`${workerCount} / ${cap}`);
  await expect(card).toContainText(`${workerCount} Lagerkräfte · Bestandsteam`);
  await expect(card.locator('#buy-helpers')).toBeDisabled();
  await expect(page.locator('[data-upgrade="cashier"] .upgrade-cost')).toContainText(`$${cashier}`);
});
