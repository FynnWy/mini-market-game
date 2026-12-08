import { expect, test, type Page } from '@playwright/test';
import type { InstancedMesh } from 'three';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { crowdedAp2Market } from './fixtures/ap2Market';

test.use({
  viewport: { width: 402, height: 874 },
  deviceScaleFactor: 3,
  hasTouch: true,
  isMobile: true,
});

function measureFrames(page: Page, lowPower: boolean) {
  return page.evaluate(async (lowPower) => {
    const { engine, world } = window.__MARKET__;
    engine.state.lowPower = lowPower;
    const renderer = world.renderer;
    let last = renderer.info.render.frame;
    const frames: { time: number; calls: number; triangles: number }[] = [];
    // Let the new pixel ratio and geometry settle before sampling the production frame loop.
    for (let index = 0; index < 17; index++) {
      const now = await new Promise<number>((resolve) => {
        function rendered(time: number) {
          if (last === renderer.info.render.frame) requestAnimationFrame(rendered);
          else resolve(time);
        }
        requestAnimationFrame(rendered);
      });
      const { frame, calls, triangles } = renderer.info.render;
      last = frame;
      if (index >= 5) frames.push({ time: now, calls, triangles });
    }
    const millis = (frames.at(-1)!.time - frames[0].time) / (frames.length - 1);
    return {
      calls: Math.max(...frames.map(({ calls }) => calls)),
      triangles: Math.max(...frames.map(({ triangles }) => triangles)),
      frameMs: Math.round(millis * 10) / 10,
      ratio: renderer.getPixelRatio(),
    };
  }, lowPower);
}

test('keeps the complete AP2 market bounded in a crowded phone viewport', async ({ page }) => {
  const base = process.env.AP2_URL;
  test.skip(!base, 'Requires the AP2 production build');
  const state = crowdedAp2Market();
  await page.addInitScript(
    ({ key, snapshot }) => localStorage.setItem(key, JSON.stringify(snapshot)),
    { key: `${GAME_CONFIG.saveKey}.ap2`, snapshot: state },
  );
  await page.goto(new URL('?debug=true', base!).href);
  await page.waitForFunction(() => window.__MARKET__?.ready);
  const crowd = await page.evaluate(() => {
    const { engine, world, setPaused } = window.__MARKET__;
    // Freeze the same shop state for both rendering modes; the scene keeps drawing.
    setPaused(true);
    let sellerInstances = 0;
    let furniture = 0;
    world.scene.traverseVisible((object) => {
      if (object.name === 'department-seller') sellerInstances += (object as InstancedMesh).count;
      if (object.name === 'department-furniture') furniture++;
    });
    return { shoppers: engine.state.customers.length, sellerInstances, furniture };
  });
  expect(crowd).toEqual({ shoppers: 50, sellerInstances: 90, furniture: 15 });
  const normal = await measureFrames(page, false);
  const low = await measureFrames(page, true);
  expect(normal.ratio).toBe(1.5);
  expect(low.ratio).toBe(1);
  expect(normal.calls).toBeLessThan(800);
  expect(normal.triangles).toBeLessThan(450_000);
  expect(low.calls).toBeLessThanOrEqual(normal.calls);
  expect(low.triangles).toBeLessThan(normal.triangles);
  console.info('AP3D market render sample', JSON.stringify({ ...crowd, normal, low }));
});
