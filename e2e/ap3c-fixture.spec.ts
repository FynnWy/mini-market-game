import { expect, test } from '@playwright/test';

interface Fixture {
  seek(time: number): void;
  play(time: number): void;
  sample(): {
    cars: number;
    visibleLanes: number;
    visitorAtBay: boolean;
    cashFlight: number;
    calls: number;
  };
}

const sample = () => (window as Window & { ap3cFixture: Fixture }).ap3cFixture.sample();
const seek = (time: number) => (window as Window & { ap3cFixture: Fixture }).ap3cFixture.seek(time);

test('fixture pairs an arrival with its visitor and opens only the offered lanes', async ({
  page,
}) => {
  const base = process.env.AP3C_FIXTURE_URL;
  test.skip(!base, 'Requires the isolated AP3C Vite fixture');
  await page.goto(new URL('?time=3200', base!).href);
  await expect(page.locator('#title')).toHaveText('Parkplatz · 8 Stellplätze');
  expect(await page.evaluate(sample)).toMatchObject({ cars: 6, visitorAtBay: false });

  await page.evaluate(seek, 6900);
  expect(await page.evaluate(sample)).toMatchObject({ cars: 7, visitorAtBay: true });
  await page.evaluate(seek, 19000);
  expect((await page.evaluate(sample)).cars).toBeGreaterThan(20);

  await page.goto(new URL('?time=22600&lowPower', base!).href);
  const buy = page.getByRole('button', { name: 'Ausbauen' });
  await expect(buy).toBeVisible();
  expect((await page.evaluate(sample)).visibleLanes).toBe(2);
  await buy.click();
  await page.evaluate(seek, 23100);
  expect((await page.evaluate(sample)).visibleLanes).toBe(3);
  await buy.click();
  await page.evaluate(seek, 23500);
  expect((await page.evaluate(sample)).visibleLanes).toBe(4);
  await expect(buy).toBeHidden();

  // Cross a real completion in the fixture timeline, then turn on Reduced Motion mid-flight.
  await page.evaluate(seek, 24950);
  await page.evaluate(seek, 27550);
  await page.evaluate(seek, 27595);
  expect((await page.evaluate(sample)).cashFlight).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  await expect
    .poll(async () => {
      await page.evaluate(seek, 27600);
      return (await page.evaluate(sample)).cashFlight;
    })
    .toBe(0);
});
