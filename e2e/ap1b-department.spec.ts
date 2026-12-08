import { expect, test } from '@playwright/test';

type Fixture = {
  setScenario(
    mode: 'busy' | 'empty' | 'manual' | 'idle' | 'disabled',
    lowPower?: boolean,
    count?: number,
  ): void;
  inspect(): {
    stock: number;
    staff: number;
    customers: number;
    queue: string;
    queueVisible: boolean;
    prompt: string;
    title: string;
    localHelp: boolean;
    checkout: string;
    checkoutVisible: boolean;
    calls: number;
    requests: { id: string; kind: string }[];
  };
  drawCost(): { withDepartment: number; withoutDepartment: number };
  stressEffects(): {
    inFlight: number;
    transfers: number;
    remaining: number;
    remainingGoods: number;
    moneyBefore: number;
    moneyAfter: number;
    store: number;
    second: number;
    drive: number;
    pileLabels: string[];
  };
};

declare global {
  interface Window {
    ap1bFixture: Fixture;
  }
}

test.use({
  viewport: { width: 402, height: 874 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
});

test.beforeEach(async ({ page }) => {
  await page.goto('./e2e/fixtures/ap1b.html');
  await page.waitForFunction(() => window.ap1bFixture);
});

test('fixture: a crowded stand distinguishes waits, active service and missing stock', async ({
  page,
}, testInfo) => {
  const inspect = () => page.evaluate(() => window.ap1bFixture.inspect());
  expect(await inspect()).toMatchObject({
    customers: 36,
    staff: 2,
    stock: 8,
    queue: '8 waiting · 2 in service',
    prompt: 'Help here',
    checkout: '8 waiting · Help at checkout',
    checkoutVisible: true,
    localHelp: true,
  });
  if (process.env.AP1B_VISUAL_REVIEW === '1')
    await page.screenshot({ path: testInfo.outputPath('ap1b-crowded-pro.png') });
  await page.evaluate(() => window.ap1bFixture.setScenario('manual'));
  expect(await inspect()).toMatchObject({
    staff: 0,
    queue: '8 waiting',
    prompt: 'Serve here',
    localHelp: true,
  });
  await page.evaluate(() => window.ap1bFixture.setScenario('empty'));
  expect(await inspect()).toMatchObject({
    stock: 0,
    queue: '8 waiting',
    title: 'Bring tomatoes',
    localHelp: false,
  });
  await page.evaluate(() => window.ap1bFixture.setScenario('idle'));
  expect(await inspect()).toMatchObject({ queueVisible: false, localHelp: false });
  await page.evaluate(() => window.ap1bFixture.setScenario('disabled'));
  await expect(page.getByRole('button', { name: /Tomato stand · Upgrades/ })).toHaveCount(0);
  expect(await inspect()).toMatchObject({ checkoutVisible: false });
});

test('fixture: touch opens just three local upgrades and routes commands to the caller', async ({
  page,
}) => {
  const trigger = page.getByRole('button', { name: 'Tomato stand · Upgrades' });
  await trigger.tap();
  const dialog = page.getByRole('dialog', { name: 'Tomato stand' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveCount(3);
  await expect(dialog.locator('li[data-relieve-queue="true"]')).toHaveCount(2);
  await expect(dialog).toContainText('Next stand improvement at quality 5');
  await expect(dialog).toContainText('Need $15 more');
  await expect(dialog.getByRole('button', { name: /Buy Sellers/ })).toBeDisabled();
  await dialog.getByRole('button', { name: /Buy Service speed/ }).tap();
  await expect(dialog.getByRole('status')).toHaveText('Price changed. Check again.');
  expect(await page.evaluate(() => window.ap1bFixture.inspect().requests)).toEqual([
    { id: 'tomato', kind: 'speed' },
  ]);
  await expect(dialog).toContainText('1.8 s');
  await page.evaluate(() => window.ap1bFixture.setScenario('empty'));
  await expect(dialog.locator('li[data-relieve-queue="true"]')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close' }).tap();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('fixture: the dialog fits Pro Max and keeps its vertical scroll in a short viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 440, height: 956 });
  await page.getByRole('button', { name: 'Tomato stand · Upgrades' }).tap();
  const panel = page.getByRole('dialog', { name: 'Tomato stand' });
  await expect(panel).toBeVisible();
  expect(await panel.boundingBox()).toMatchObject({ width: 390 });
  await page.setViewportSize({ width: 440, height: 315 });
  const result = await panel.evaluate((dialog) => {
    dialog.scrollTop = dialog.scrollHeight;
    return { top: dialog.scrollTop, height: dialog.clientHeight, screen: window.innerHeight };
  });
  expect(result.top).toBeGreaterThan(0);
  expect(result.height).toBeLessThan(result.screen);
});

test('fixture: 48 shoppers keep department drawing and the existing cash and produce batches bounded', async ({
  page,
}) => {
  const counts = await page.evaluate(() => {
    const fixture = window.ap1bFixture;
    fixture.setScenario('busy', true, 48);
    const busy = fixture.inspect();
    const drawCost = fixture.drawCost();
    const effects = fixture.stressEffects();
    return { busy, drawCost, effects };
  });
  expect(counts.busy).toMatchObject({ customers: 48, stock: 5, staff: 2 });
  const { withDepartment, withoutDepartment } = counts.drawCost;
  expect(withDepartment - withoutDepartment).toBeLessThan(80);
  const { effects } = counts;
  expect(effects.inFlight).toBeGreaterThan(0);
  expect(effects.inFlight).toBeLessThanOrEqual(6);
  expect(effects.transfers).toBe(4);
  expect(effects).toMatchObject({
    remaining: 0,
    remainingGoods: 0,
    store: 180,
    second: 180,
    drive: 180,
    pileLabels: ['$180', '$180', '$180'],
  });
  expect(effects.moneyAfter).toBe(effects.moneyBefore);
  test.info().annotations.push({
    type: 'draw calls',
    description: `${withDepartment} at 48 customers, ${withoutDepartment} without department (low power)`,
  });
});
