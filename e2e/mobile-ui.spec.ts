import { expect, test, type Page } from '@playwright/test';

// Phone layout only: run with playwright.mobile.config.ts (iPhone Pro and Pro Max viewports).
test.skip(({ isMobile }) => !isMobile, 'Mobile UI cleanup applies to phones');

async function open(page: Page): Promise<void> {
  await page.goto('./?debug=true');
  await page.waitForFunction(() => window.__MARKET__?.ready);
}

test('the phone main view keeps the essentials and drops account and status clutter', async ({
  page,
}) => {
  await open(page);
  for (const selector of [
    '#money-value',
    '#basket-count',
    '#objective-text',
    '#joystick',
    '#sprint-button',
    '#manage-button',
    '#toolbar-toggle',
  ])
    await expect(page.locator(selector), selector).toBeVisible();
  // An empty basket shows its capacity only; carried items bring the row back.
  await expect(page.locator('#inventory-items')).toBeHidden();
  await page.evaluate(() => {
    window.__MARKET__.engine.state.inventory.tomato = 2;
  });
  await expect(page.locator('#inventory-items')).toBeVisible();
  await expect(page.locator('#basket-count')).toHaveText('2 / 8');
  // Desktop hints and automatic-save status stay out of the market view.
  await expect(page.locator('.desktop-controls')).toBeHidden();
  await expect(page.locator('#sprint-button small')).toHaveText('Hold');
  await expect(page.locator('#save-label')).toBeHidden();
  // A failed save still shows.
  await page.evaluate(() => {
    const label = document.querySelector('#save-label')!;
    label.textContent = '○ Saving unavailable — keep this tab open';
    label.classList.add('save-error');
  });
  await expect(page.locator('#save-label')).toBeVisible();
  // The ••• menu keeps help, sound, pause and settings; the account moved to Settings.
  await page.locator('#toolbar-toggle').tap();
  for (const selector of ['#help-button', '#sound-button', '#pause-button', '#settings-button'])
    await expect(page.locator(selector), selector).toBeVisible();
  await expect(page.locator('#account-button')).toBeHidden();
});

test('phone settings open the player account and keep language and backups', async ({ page }) => {
  await open(page);
  await page.locator('#toolbar-toggle').tap();
  await page.locator('#settings-button').tap();
  const settings = page.locator('#settings-dialog');
  await expect(settings).toBeVisible();
  // Keyboard bindings are a desktop setting; walking speed and sprint remain.
  await expect(settings.locator('.keyboard-controls')).toBeHidden();
  await expect(settings.locator('#walk-speed')).toBeVisible();
  await expect(settings.locator('#reset-controls')).toBeVisible();
  // Language and backups are still there, below the everyday settings.
  await expect(settings.locator('#language-en')).toBeAttached();
  await expect(settings.locator('#export-backup')).toBeAttached();
  expect(
    await settings.evaluate((dialog) =>
      dialog.lastElementChild?.classList.contains('language-setting'),
    ),
  ).toBe(true);
  await settings.locator('#dialog-account').tap();
  await expect(settings).toBeHidden();
  await expect(page.locator('#account-dialog')).toBeVisible();
});
