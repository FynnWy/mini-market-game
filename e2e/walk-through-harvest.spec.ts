import { expect, test } from '@playwright/test';
import { plotAt } from '../src/game/data/layout';

interface HarvestFrame {
  x: number;
  ripe: number;
  fruits: number;
  carried: number;
  balance: number;
  flights: { x: number; y: number; visible: boolean }[];
}

declare global {
  interface Window {
    __harvestFrames: HarvestFrame[];
  }
}

test('joystick harvests while moving, sends fruit to the player and grows the stack on arrival', async ({
  page,
  context,
  browserName,
}, testInfo) => {
  const crop = testInfo.project.name === 'iphone-pro-max' ? 'carrot' : 'tomato';
  await page.goto('./?debug=true');
  await page.waitForFunction(() => window.__MARKET__?.ready);
  const layoutVersion = await page.evaluate(() => window.__MARKET__.engine.state.layoutVersion);
  const plot = plotAt({ layoutVersion }, crop, 0);
  await page.evaluate(
    ({ position, id }) => {
      const { engine, setPaused } = window.__MARKET__;
      setPaused(true);
      engine.state.player = { x: position.x - 66, y: position.y };
      if (!engine.state.unlockedProducts.includes(id)) engine.state.unlockedProducts.push(id);
      engine.state.farms[id].plots[0].ready = 4;
      engine.state.farms[id].plots[0].elapsed = 0;
      engine.state.inventory[id] = 0;
      document.querySelector<HTMLElement>('#debug-panel')!.style.display = 'none';
    },
    { position: plot, id: crop },
  );
  const stick = await page.locator('#joystick').boundingBox();
  expect(stick).not.toBeNull();
  const x = stick!.x + stick!.width / 2;
  const y = stick!.y + stick!.height / 2;
  const right = await page.evaluate(() =>
    window.__MARKET__.world.screenToWorldInput({ x: 1, y: 0 }),
  );
  const destination = { x: x + 48 * right.x, y: y - 48 * right.y };

  await page.evaluate((id) => {
    const { engine, world, setPaused } = window.__MARKET__;
    const bed = world.scene.getObjectByName(`plot-${id}-0`)!;
    const tray = world.scene.getObjectByName('player-tray-items')!;
    window.__harvestFrames = [];
    function sample() {
      let fruits = 0;
      bed.traverse((node) => {
        if (node.name === `produce-${id}` && node.visible) fruits++;
      });
      const flights = world.scene.children
        .filter(({ name }) => name === 'walk-harvest-flight')
        .map((node) => {
          const screen = node.position.clone().project(world.camera);
          return {
            x: node.position.x,
            y: node.position.y,
            visible: Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 && Math.abs(screen.z) < 1,
          };
        });
      window.__harvestFrames.push({
        x: engine.state.player.x,
        ripe: engine.state.farms[id].plots[0].ready,
        fruits,
        carried: tray.children.length,
        balance: engine.state.inventory[id],
        flights,
      });
      if (window.__harvestFrames.length < 240) requestAnimationFrame(sample);
    }
    setPaused(false);
    requestAnimationFrame(sample);
  }, crop);

  const cdp = browserName === 'chromium' ? await context.newCDPSession(page) : null;
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [destination] });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(destination.x, destination.y);
  }
  try {
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.__harvestFrames.some(
            ({ carried, flights }) => carried === 4 && flights.length === 0,
          ),
        ),
      )
      .toBe(true);
  } finally {
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
  }

  const frames = await page.evaluate(() => window.__harvestFrames);
  const inFlight = frames.filter(({ flights }) => flights.length);
  expect(frames.some(({ ripe, fruits }) => ripe === 4 && fruits > 0)).toBe(true);
  expect(inFlight.length).toBeGreaterThan(3);
  expect(
    inFlight.every(
      ({ ripe, fruits, carried, balance }) =>
        ripe === 0 && fruits === 0 && carried === 0 && balance === 4,
    ),
  ).toBe(true);
  expect(Math.max(...inFlight.map(({ flights }) => flights.length))).toBeLessThanOrEqual(3);
  expect(inFlight.some(({ flights }) => flights.every(({ visible }) => visible))).toBe(true);
  const first = inFlight[0];
  const last = inFlight.at(-1)!;
  expect(last.x - first.x).toBeGreaterThan(28);
  expect(last.flights[0].x - first.flights[0].x).toBeGreaterThan(0.25);
  expect(Math.max(...inFlight.map(({ flights }) => flights[0].y))).toBeGreaterThan(
    first.flights[0].y + 0.18,
  );
});
