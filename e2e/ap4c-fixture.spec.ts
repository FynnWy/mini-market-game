import { expect, test } from '@playwright/test';

const preview = process.env.AP4C_FIXTURE_URL;

test('shows compact receiving, the ground-level expansion and the sample goods loop', async ({
  page,
}) => {
  test.skip(!preview, 'Requires the isolated AP4C Vite fixture');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${preview}?lowPower`);
  const scene = page.locator('#scene');
  await expect(scene).toHaveAttribute('data-ready', 'true');
  await expect(scene).toHaveAttribute('data-capacity', '8');
  await expect(scene).toHaveAttribute('data-pixel-ratio', '1');
  await page.getByRole('button', { name: 'Ausbau' }).tap();
  await expect(page.getByRole('heading', { name: 'Ausgebauter Markt' })).toBeVisible();
  await page.getByRole('button', { name: 'Parkplatz' }).tap();
  await expect(scene).toHaveAttribute('data-capacity', '50');
  expect(Number(await scene.getAttribute('data-occupied'))).toBeLessThan(50);
  expect(Number(await scene.getAttribute('data-calls'))).toBeLessThan(260);

  await page.getByRole('button', { name: 'Warenweg' }).tap();
  await expect(scene).toHaveAttribute('data-rack', '10');
  const next = page.getByRole('button', { name: 'Nächster Schritt' });
  await next.tap();
  await expect(scene).toHaveAttribute('data-carried', '4');
  await next.tap();
  await expect(scene).toHaveAttribute('data-carried', '0');
  await expect(scene).toHaveAttribute('data-stand', '6');
});

test('plays the physical pickup and handoff with only local assets', async ({ page }) => {
  test.skip(!preview, 'Requires the isolated AP4C Vite fixture');
  const origin = new URL(preview!).origin;
  const external: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== origin) external.push(url.href);
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${preview}?view=loop`);
  const scene = page.locator('#scene');
  await expect(scene).toHaveAttribute('data-pixel-ratio', '1.5');
  await page.getByRole('button', { name: 'Ablauf zeigen' }).tap();
  await expect(scene).toHaveAttribute('data-carried', '4', { timeout: 12000 });
  await expect(scene).toHaveAttribute('data-stand', '6', { timeout: 12000 });
  expect(external).toEqual([]);
});
