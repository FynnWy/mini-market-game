import { expect, test } from '@playwright/test';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { emptyItems } from '../src/game/data/products';

test('a phone shows one readable sale amount including the tip, alongside a separate level-up', async ({
  page,
}) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto('./?debug=true');
  await page.waitForFunction(() => window.__MARKET__?.ready);
  await page.evaluate((player) => {
    const { engine } = window.__MARKET__;
    engine.state.player = player;
    engine.state.tutorialStep = 4;
    document.querySelector<HTMLElement>('#debug-panel')!.hidden = true;
  }, GAME_CONFIG.cashierSpot);
  await page.waitForTimeout(500);
  await page.evaluate(
    ({ point, basket }) => {
      const { engine } = window.__MARKET__;
      engine.state.xp = 93;
      engine.state.customers = [
        {
          id: 1,
          ...point,
          state: 'QUEUEING',
          targetProduct: 'tomato',
          targetQuantity: 1,
          basket,
          color: 0x739ebd,
          waitTime: 0,
          path: [],
          queueOrder: 1,
        },
      ];
      engine.checkout.update(1000);
    },
    { point: GAME_CONFIG.queueStart, basket: { ...emptyItems(), tomato: 1 } },
  );
  await expect(page.locator('.world-float.checkout:not([hidden])')).toHaveText(['+$8']);
  await expect(page.locator('.world-float.checkout')).toHaveCSS('color', 'rgb(8, 115, 67)');
  await expect(page.locator('.world-float.upgrade')).toContainText('Market level 2!');
  const result = await page.evaluate(async () => {
    let minGap = Infinity;
    let minEdge = Infinity;
    for (let frame = 0; frame < 15; frame++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const boxes = [...document.querySelectorAll<HTMLElement>('.world-float:not([hidden])')]
        .filter((node) => Number(node.style.opacity) > 0)
        .map((node) => node.getBoundingClientRect());
      for (let i = 0; i < boxes.length; i++) {
        const a = boxes[i];
        minEdge = Math.min(minEdge, a.left, window.innerWidth - a.right);
        for (const b of boxes.slice(i + 1)) {
          if (a.left < b.right && a.right > b.left)
            minGap = Math.min(minGap, Math.max(a.top - b.bottom, b.top - a.bottom));
        }
      }
    }
    window.__MARKET__.setPaused(true);
    document.querySelector<HTMLElement>('#pause-overlay')!.style.display = 'none';
    return { minGap, minEdge };
  });
  expect(result.minGap).toBeGreaterThanOrEqual(5);
  expect(result.minEdge).toBeGreaterThanOrEqual(0);
});
