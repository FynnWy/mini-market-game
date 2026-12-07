import { expect, test, type Page } from '@playwright/test';
import type { InstancedMesh } from 'three';
import { departmentServicePosition } from '../src/game/data/departments';
import { CASHIER_PAD } from '../src/game/data/purchasePads';

async function shot(page: Page, destination: string) {
  if (process.env.AP3B_SCREENSHOTS === '1') await page.screenshot({ path: destination });
}

test('AP1 shows stock, a compact HUD and contextual pad prices at phone size', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?debug=true');
  await page.waitForFunction(() => window.__MARKET__?.ready);
  await expect(page).toHaveTitle('Mini Market · AP1 Playtest');

  await page.evaluate((position) => {
    const { engine } = window.__MARKET__;
    document.querySelector<HTMLElement>('#debug-panel')!.hidden = true;
    engine.state.player = { x: position.x + 82, y: position.y + 67 };
    engine.state.shelves.tomato = 0;
  }, departmentServicePosition());

  const pile = () =>
    page.evaluate(() => {
      const root = window.__MARKET__.world.scene.getObjectByName('stock:department:tomato')!;
      const models = root.children[0] as InstancedMesh | undefined;
      const label = window.__MARKET__.world.scene.getObjectByName('label:department:tomato:stock')!;
      return {
        visible: root.visible,
        count: models?.isInstancedMesh
          ? models.count
          : root.children.filter((child) => child.visible).length,
        exact: label.visible ? label.userData.worldLabel.text : '',
      };
    });

  await expect.poll(pile).toEqual({ visible: false, count: 0, exact: '' });
  await expect(page.locator('.objective')).toBeHidden();
  await expect(page.locator('#goal-guide')).toBeVisible();
  await expect(page.locator('#basket-count')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Manage market' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hold to sprint' })).toBeVisible();
  await shot(page, testInfo.outputPath('ap3b-stand-leer.png'));

  await page.evaluate(() => {
    const { state } = window.__MARKET__.engine;
    state.shelves.tomato = state.shelfCapacities.tomato;
    state.inventory.tomato = 4;
    state.money = 1_500_000;
  });
  await expect.poll(pile).toEqual({ visible: true, count: 8, exact: '12/12' });
  await expect(page.locator('#basket-count')).toHaveText('4 / 8');
  await expect(page.locator('#money-value')).toHaveText('$1.5M');
  await expect(page.locator('#inventory-items')).toBeHidden();
  await page.getByRole('button', { name: 'Show basket contents' }).tap();
  await expect(page.getByText('Everything in your basket')).toBeVisible();
  await page.locator('#inventory-toggle').tap();
  await shot(page, testInfo.outputPath('ap3b-stand-voll.png'));

  await page.evaluate(() => (window.__MARKET__.engine.state.lowPower = true));
  await expect.poll(pile).toEqual({ visible: true, count: 5, exact: '12/12' });
  await page.evaluate((position) => {
    const { state } = window.__MARKET__.engine;
    state.player = { x: position.x - 70, y: position.y };
    state.lowPower = false;
  }, CASHIER_PAD);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { scene } = window.__MARKET__.world;
        const price = scene.getObjectByName('label:pad:cashier:price')!;
        const icon = scene.getObjectByName('label:pad:cashier:title')!;
        const name = scene.getObjectByName('label:pad:cashier:status')!;
        return [
          price.userData.worldLabel.text,
          icon.userData.worldLabel.text,
          name.visible,
          scene.getObjectByName('pad:cashier:hold')?.visible,
        ];
      }),
    )
    .toEqual(['$150', '👤', true, false]);
  await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready');
  await shot(page, testInfo.outputPath('ap3b-kaufflaechen.png'));
});
