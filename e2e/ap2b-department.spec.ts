import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true });

test('quotes and availability come from v2 for all three purchase modes', async ({
  page,
}, testInfo) => {
  await page.goto('./e2e/fixtures/ap2b.html?income');
  await expect(page.locator('.ap2-income')).toHaveText('$1,250 / min');
  await page.locator('[data-stand="tomatoPaste"]').tap();
  const panel = page.getByRole('dialog');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.ap2-overview')).toContainText('$26');
  await expect(panel).toContainText('Next at product level 10');
  await expect(panel).toContainText('1.8 s · Service per item');
  const quality = panel.locator('[data-department-upgrade="quality"]');
  await expect(quality).toHaveText('×1 · $450');
  await page.screenshot({ path: testInfo.outputPath('ap2b-x1.png') });
  await panel.getByRole('button', { name: '×10', exact: true }).tap();
  await expect(quality).toHaveText('×10 · $6,800');
  await expect(panel.locator('[data-department-upgrade="staff"]')).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath('ap2b-x10.png') });
  await panel.getByRole('button', { name: 'MAX', exact: true }).tap();
  await expect(quality).toHaveText('×24 · $15,100');
  await page.screenshot({ path: testInfo.outputPath('ap2b-max.png') });
  await quality.tap();
  await expect(page.locator('body')).toHaveAttribute('data-purchase', 'tomato:quality:max');
  await panel.locator('[data-department-upgrade="speed"]').tap();
  await expect(panel.getByRole('status')).toHaveText('Quote changed. Try again.');
});

test('each family opens from every supplied stand and resets the selector', async ({
  page,
}, testInfo) => {
  await page.goto('./e2e/fixtures/ap2b.html');
  await expect(page.locator('.ap2-income')).toBeHidden();
  const panel = page.getByRole('dialog');
  const buttons = await page.locator('[data-stand]').all();
  expect(buttons).toHaveLength(15);
  for (const button of buttons) {
    await button.tap();
    await expect(panel.getByRole('button', { name: '×1', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(panel.locator('[data-department-upgrade]')).toHaveCount(3);
    await panel.getByRole('button', { name: 'Close' }).tap();
    await expect(button).toBeFocused();
  }
  await page.locator('[data-stand="cheese"]').tap();
  await expect(panel).toContainText('Final milestone reached');
  await expect(panel.locator('[data-department-upgrade="quality"]')).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath('ap2b-stage14.png') });
});

test('waits for a full measurement window before displaying income', async ({ page }) => {
  await page.goto('./e2e/fixtures/ap2b.html?income&partial');
  await expect(page.locator('.ap2-income')).toBeHidden();
});

test('AP4 preview fixture shows exact results for every quantity and both tomato products', async ({
  page,
}) => {
  await page.goto('./e2e/fixtures/ap2b.html?ap4-preview');
  await page.locator('[data-stand="tomatoPaste"]').tap();
  const panel = page.getByRole('dialog');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Tomato $12 → $13');
  await expect(panel).toContainText('Tomato can $26 → $30');
  await expect(panel).toContainText('2 → 3 / 3');
  await expect(panel).toContainText('1.80 s → 1.67 s');
  await panel.getByRole('button', { name: '×10', exact: true }).tap();
  await expect(panel).toContainText('Tomato can $26 → $61');
  await expect(panel).toContainText('Lv 9 → 19');
  await panel.getByRole('button', { name: 'MAX', exact: true }).tap();
  await expect(panel).toContainText('Tomato can $26 → $147');
  await expect(panel).toContainText('Stage 1 → 3');
  await expect(panel).toContainText('Next at product level 35');
  await expect(panel.locator('[data-department-upgrade="quality"]')).toHaveText('×24 · $15,100');
});
