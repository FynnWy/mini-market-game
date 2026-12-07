import { expect, test, type Page } from '@playwright/test';
import type { InstancedMesh } from 'three';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { emptyItems } from '../src/game/data/products';
import { CASHIER_PAD } from '../src/game/data/purchasePads';
import type { CustomerData, Vec2 } from '../src/game/types';

test.use({
  viewport: { width: 402, height: 874 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
});

type MoneyFrame = {
  cash: number;
  till: number;
  cashier: number;
  bills: number;
  sparks: number;
  notes: number;
  goods: number;
  hud: string;
};

declare global {
  interface Window {
    __moneyFrames: MoneyFrame[];
  }
}

async function start(page: Page, url = './?debug=true') {
  await page.goto(url);
  await page.waitForFunction(() => window.__MARKET__?.ready);
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#debug-panel')!.hidden = true;
  });
}

async function moveUntil(
  page: Page,
  key: 'ArrowDown' | 'ArrowRight',
  target: Vec2,
  radius: number,
) {
  await page.keyboard.down(key);
  try {
    await expect
      .poll(
        () =>
          page.evaluate((point) => {
            const { player } = window.__MARKET__.engine.state;
            return Math.hypot(player.x - point.x, player.y - point.y);
          }, target),
        { intervals: [20] },
      )
      .toBeLessThan(radius);
  } finally {
    await page.keyboard.up(key);
  }
}

async function watchMoney(page: Page) {
  await page.evaluate(() => {
    const { engine, world } = window.__MARKET__;
    window.__moneyFrames = [];
    const count = (name: string) =>
      (world.scene.getObjectByName(name) as InstancedMesh)?.count ?? 0;
    function frame() {
      const { money, cashStacks, upgrades } = engine.state;
      window.__moneyFrames.push({
        cash: money,
        till: cashStacks.store.amount,
        cashier: upgrades.cashier,
        bills: count('cash-in-flight'),
        sparks: count('reward-sparks'),
        notes: count('player-cash'),
        goods: world.scene.getObjectByName('player-tray-items')!.children.length,
        hud: document.querySelector('#money-value')!.textContent ?? '',
      });
      if (window.__moneyFrames.length < 1000) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

test('moves a real sale into the player stack and a committed purchase to the pad', async ({
  page,
}) => {
  await start(page);
  await expect(page).toHaveTitle('Mini Market · AP1 Playtest');
  const customer: CustomerData = {
    id: 100,
    ...GAME_CONFIG.queueStart,
    state: 'QUEUEING',
    targetProduct: 'tomato',
    targetQuantity: 4,
    basket: { ...emptyItems(), tomato: 4 },
    color: 0xf2bc8f,
    waitTime: 0,
    path: [],
    queueOrder: 100,
  };
  await page.evaluate(
    ({ at, customer }) => {
      const { engine } = window.__MARKET__;
      engine.state.money = 130;
      engine.state.inventory.tomato = 4;
      engine.state.player = { ...at };
      engine.state.customers = [customer];
    },
    { at: GAME_CONFIG.cashierSpot, customer },
  );
  await watchMoney(page);

  await expect(page.locator('.world-float.checkout')).toHaveText('+$30');
  await page.waitForFunction(() => window.__MARKET__.engine.state.cashStacks.store.amount === 30);
  await moveUntil(page, 'ArrowDown', GAME_CONFIG.storeCash, 36);
  await expect(page.locator('#money-value')).toHaveText('$160');
  await expect(page.locator('.world-float.money', { hasText: 'Collected' })).toHaveCount(0);
  await moveUntil(page, 'ArrowRight', CASHIER_PAD, 39);
  await expect(page.locator('#money-value')).toHaveText('$10');
  await page.waitForFunction(() =>
    window.__moneyFrames.some(
      (frame) => frame.cashier === 1 && frame.bills === 0 && frame.sparks > 0,
    ),
  );
  const frames = await page.evaluate(() => window.__moneyFrames);
  expect(frames.some(({ till, bills }) => till === 30 && bills > 0)).toBe(true);
  expect(frames.some(({ cash, bills, hud }) => cash === 160 && bills > 0 && hud === '$130')).toBe(
    true,
  );
  const loaded = frames.find(
    ({ cash, hud, notes, goods }) => cash === 160 && hud === '$160' && notes > 0 && goods === 4,
  )!;
  const spent = frames.find(
    ({ cashier, hud, bills }) => cashier === 1 && hud === '$10' && bills > 0,
  )!;
  expect(loaded).toBeDefined();
  expect(spent).toBeDefined();
  expect(spent.notes).toBeLessThan(loaded.notes);
  expect(spent.goods).toBe(4);
  await expect(page.locator('.world-float.upgrade')).toHaveCount(0);
  expect(await page.evaluate(() => window.__MARKET__.engine.state.upgrades.cashier)).toBe(1);
});

test('reduced motion books the pad once and snaps the player stack without payment flights', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  await page.evaluate(({ x, y }) => {
    const { engine } = window.__MARKET__;
    engine.state.money = 150;
    engine.state.lowPower = true;
    engine.state.player = { x: x - 80, y: y + 22 };
  }, CASHIER_PAD);
  await watchMoney(page);
  await expect(page.locator('#money-value')).toHaveText('$150');
  await moveUntil(page, 'ArrowRight', CASHIER_PAD, 39);
  await expect(page.locator('#money-value')).toHaveText('$0');
  await page.waitForFunction(() => window.__moneyFrames.at(-1)?.notes === 0);
  await expect(page.locator('.world-float.upgrade')).toContainText('Cashier · level 1');
  expect(
    await page.evaluate(() => {
      const { state } = window.__MARKET__.engine;
      return {
        cashier: state.upgrades.cashier,
        flew: window.__moneyFrames.some((frame) => frame.bills > 0),
        notes: window.__moneyFrames.at(-1)?.notes,
      };
    }),
  ).toEqual({ cashier: 1, flew: false, notes: 0 });
});

test('Flight keeps the existing upgrade presentation', async ({ page }) => {
  const flight = process.env.AP1_FLIGHT_URL;
  test.skip(!flight, 'Provide a normal Flight build through AP1_FLIGHT_URL');
  await start(page, new URL('?debug=true', flight!).href);
  await expect(page).toHaveTitle('Mini Market Manager');
  await page.evaluate(({ x, y }) => {
    const { engine } = window.__MARKET__;
    engine.state.money = 150;
    engine.state.player = { x: x - 80, y: y + 22 };
  }, CASHIER_PAD);
  await expect(page.locator('#money-value')).toHaveText('$150');
  await moveUntil(page, 'ArrowRight', CASHIER_PAD, 39);
  await expect(page.locator('.world-float.upgrade')).toContainText('Cashier · level 1');
  expect(
    await page.evaluate(() => {
      const { engine, world } = window.__MARKET__;
      return {
        balance: engine.state.money,
        hasStack: Boolean(world.scene.getObjectByName('player-cash')),
        bills: (world.scene.getObjectByName('cash-in-flight') as InstancedMesh).count,
      };
    }),
  ).toEqual({ balance: 0, hasStack: false, bills: 0 });
});
