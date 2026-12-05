import { devices, expect, test, type Locator, type Page } from '@playwright/test';

test.use({
  viewport: devices['iPhone 15'].viewport,
  deviceScaleFactor: devices['iPhone 15'].deviceScaleFactor,
  isMobile: true,
  hasTouch: true,
  locale: 'en-US',
});

test.beforeEach(async ({ page }) => {
  await page.goto('./?debug=true');
  await page.waitForFunction(() => window.__MARKET__?.ready);
  await page.locator('#debug-panel').evaluate((element) => (element.hidden = true));
});

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const selection = (page: Page) => page.evaluate(() => getSelection()?.toString());

async function showSettings(page: Page) {
  await page.locator('#toolbar-toggle').tap();
  await page.locator('#settings-button').tap();
  await expect(page.locator('#settings-dialog')).toBeVisible();
}

test('long press and native selection, drag and zoom are suppressed around the game', async ({
  browserName,
  context,
  page,
}) => {
  const cdp = browserName === 'chromium' ? await context.newCDPSession(page) : null;
  const hold = async (point: { x: number; y: number }) => {
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      // Exceed the browser's long-press threshold with the pointer still held.
      await page.waitForTimeout(850);
      expect(await selection(page)).toBe('');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
      await page.waitForTimeout(850);
      await page.mouse.move(point.x + 30, point.y, { steps: 5 });
      await page.mouse.up();
    }
    expect(await selection(page)).toBe('');
  };
  await hold(await center(page.locator('#manage-button span')));
  if (await page.locator('#management-dialog').isVisible())
    await page.locator('#management-close').tap();

  const blocked = await page.evaluate(() => {
    const app = document.querySelector('#app')!;
    const targets = ['#game-canvas', '#manage-button span', '#sprint-button', '#joystick'].map(
      (selector) => app.querySelector(selector)!,
    );
    const image = document.createElement('img');
    const draggable = document.createElement('div');
    draggable.draggable = true;
    const confirmation = document.createElement('dialog');
    confirmation.className = 'game-dialog';
    document.body.append(confirmation);
    app.append(image, draggable);
    targets.push(image, draggable, confirmation);
    const prevented = targets.every((target) =>
      ['selectstart', 'contextmenu', 'dragstart', 'gesturestart', 'gesturechange'].every(
        (name) => !target.dispatchEvent(new Event(name, { bubbles: true, cancelable: true })),
      ),
    );
    const wheel = (ctrlKey: boolean) =>
      app.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey }));
    image.remove();
    draggable.remove();
    confirmation.remove();
    return prevented && !wheel(true) && wheel(false);
  });
  expect(blocked).toBe(true);

  await showSettings(page);
  const title = page.locator('#settings-dialog h2');
  await hold(await center(title));
  await title.dblclick();
  expect(await selection(page)).toBe('');
  await expect(page.locator('#settings-dialog')).toHaveCSS('user-select', 'none');
  await expect(page.locator('#settings-dialog')).toHaveCSS('touch-action', 'pan-x pan-y');
  expect(
    await title.evaluate((target) =>
      ['selectstart', 'contextmenu', 'dragstart', 'gesturestart'].every(
        (name) => !target.dispatchEvent(new Event(name, { bubbles: true, cancelable: true })),
      ),
    ),
  ).toBe(true);
  await page.locator('#dialog-close').tap();
  await expect(page.locator('#settings-dialog')).not.toBeVisible();
});

test('one-finger menu scroll, regular buttons, editable fields, sliders and file selection still work', async ({
  browserName,
  context,
  page,
}) => {
  await page.evaluate(() => {
    window.__MARKET__.engine.state.safePause = true;
    window.__MARKET__.engine.state.upgrades.pasteMachine = 1;
  });
  await page.locator('#manage-button').tap();
  await page.locator('#management-tab-machines').tap();
  const panel = page.locator('.management-content');
  await expect(panel).toHaveCSS('touch-action', 'pan-y');
  const { x, y } = await center(panel);
  if (browserName === 'chromium') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let delta = 25; delta <= 175; delta += 25)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y - delta }],
      });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await panel.focus();
    await page.keyboard.press('PageDown');
  }
  await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(60);
  const stock = page.locator('#machine-paste-stock');
  await expect(stock).toHaveCSS('user-select', 'text');
  expect(
    await stock.evaluate((element) =>
      element.dispatchEvent(new Event('contextmenu', { bubbles: true, cancelable: true })),
    ),
  ).toBe(true);
  await stock.tap();
  await stock.fill('3');
  await stock.press('Tab');
  await expect(stock).toHaveValue('3');

  await page.locator('#management-close').tap();
  await showSettings(page);
  const slider = page.locator('#camera-zoom');
  await slider.focus();
  await slider.press('ArrowLeft');
  await expect(page.locator('#camera-zoom-value')).toHaveText('155%');
  await page.locator('#reset-zoom').tap();
  await expect(slider).toHaveValue('160');

  const backup = await page.evaluate(() => {
    const { engine, save } = window.__MARKET__;
    return save.export(engine.snapshot());
  });
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#import-backup').tap();
  await (
    await chooser
  ).setFiles({
    name: 'market-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backup),
  });
  await expect(page.locator('#confirm-import')).toBeVisible();
  await page.locator('#cancel-import').tap();
  await expect(page.locator('#confirm-import')).not.toBeVisible();
});

test('cancel, focus loss and app switches clear held joystick and sprint', async ({ page }) => {
  const sprint = page.locator('#sprint-button');
  const joystick = page.locator('#joystick');
  const sprinting = () => page.evaluate(() => window.__MARKET__.engine.state.sprinting);
  for (const target of [sprint, joystick]) {
    await target.evaluate((element) =>
      element.addEventListener('pointerdown', (event) => {
        element.dataset.testPointer = String(event.pointerId);
      }),
    );
    const capture = () =>
      target.evaluate((element) => element.hasPointerCapture(Number(element.dataset.testPointer)));
    for (const interruption of [
      'pointercancel',
      'focusout',
      'blur',
      'visibilitychange',
      'pagehide',
    ]) {
      const { x, y } = await center(target);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await expect.poll(capture).toBe(true);
      if (target === sprint) {
        await page.keyboard.down('ArrowRight');
        await expect.poll(sprinting).toBe(true);
      } else {
        await page.mouse.move(x + 25, y);
        await expect(joystick).toHaveClass(/active/);
      }
      await target.evaluate((element, name) => {
        if (name === 'pointercancel') {
          element.dispatchEvent(
            new PointerEvent(name, {
              bubbles: true,
              pointerId: Number(element.dataset.testPointer),
            }),
          );
        } else if (name === 'focusout') {
          document.querySelector<HTMLElement>('#manage-button')!.focus();
        } else {
          const eventTarget = name === 'visibilitychange' ? document : window;
          eventTarget.dispatchEvent(new Event(name));
        }
      }, interruption);
      await expect.poll(capture).toBe(false);
      await expect(joystick).not.toHaveClass(/active/);
      await expect.poll(sprinting).toBe(false);
      await page.keyboard.up('ArrowRight');
      await page.mouse.up();
    }
  }
});
