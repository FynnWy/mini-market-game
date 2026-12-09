import { expect, test } from '@playwright/test';

const preview = process.env.AP4C_FIXTURE_URL;

test('shows the three contract stages and a stepped goods return on iPhone', async ({ page }) => {
  test.skip(!preview, 'Requires the isolated AP4C Vite fixture');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${preview}?lowPower`);
  const scene = page.locator('#scene');
  await expect(scene).toHaveAttribute('data-ready', 'true');
  await expect(scene).toHaveAttribute('data-capacity', '8');
  await expect(scene).toHaveAttribute('data-pallets', '5');
  await expect(scene).toHaveAttribute('data-listed-pallets', '1');
  await expect(scene).toHaveAttribute('data-pixel-ratio', '1');
  await page.getByRole('button', { name: 'Ausbau', exact: true }).tap();
  await expect(scene).toHaveAttribute('data-capacity', '24');
  await expect(scene).toHaveAttribute('data-checkouts', '2');
  await page.getByRole('button', { name: 'Vollausbau' }).tap();
  await expect(scene).toHaveAttribute('data-capacity', '50');
  await expect(scene).toHaveAttribute('data-modules', '4');
  await expect(scene).toHaveAttribute('data-checkouts', '4');
  await expect(scene).toHaveAttribute('data-listed-pallets', '15');
  expect(Number(await scene.getAttribute('data-occupied'))).toBeLessThan(50);
  expect(Number(await scene.getAttribute('data-calls'))).toBeLessThan(270);

  await page.getByRole('button', { name: 'Warenweg' }).tap();
  await expect(scene).toHaveAttribute('data-zoom', '1.75');
  await expect(scene).toHaveAttribute('data-rack', '12');
  const next = page.getByRole('button', { name: 'Nächster Schritt' });
  await next.tap();
  await expect(scene).toHaveAttribute('data-carried', '4');
  await next.tap();
  await expect(scene).toHaveAttribute('data-stand', '6');
  await next.tap();
  await expect(scene).toHaveAttribute('data-carried', '1');
  await next.tap();
  await expect(scene).toHaveAttribute('data-carried', '0');
  await expect(scene).toHaveAttribute('data-rack', '9');
});

test('plays the worker pickup, stock and return with only local assets', async ({ page }) => {
  test.skip(!preview, 'Requires the isolated AP4C Vite fixture');
  const origin = new URL(preview!).origin;
  const external: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== origin) external.push(url.href);
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${preview}?view=loop&worker`);
  const scene = page.locator('#scene');
  await expect(scene).toHaveAttribute('data-pixel-ratio', '1.5');
  await expect(scene).toHaveAttribute('data-pallets', '15');
  await page.getByRole('button', { name: 'Ablauf zeigen' }).tap();
  await expect(scene).toHaveAttribute('data-carried', '4', { timeout: 14000 });
  await expect(scene).toHaveAttribute('data-stand', '6', { timeout: 14000 });
  await expect(scene).toHaveAttribute('data-rack', '9', { timeout: 14000 });
  expect(external).toEqual([]);
});
