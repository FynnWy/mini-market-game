import { devices, expect, test } from '@playwright/test';
import type { InstancedMesh, MeshStandardMaterial } from 'three';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { OFFICE } from '../src/game/data/office';
import { MONEY_TIERS } from '../src/game/data/currency';
import { emptyItems } from '../src/game/data/products';

test.use({
  viewport: devices['iPhone 17 Pro'].screen,
  deviceScaleFactor: devices['iPhone 17 Pro'].deviceScaleFactor,
  isMobile: true,
  hasTouch: true,
  locale: 'en-US',
});

test.beforeEach(async ({ page }) => {
  await page.goto('./?debug=true');
  await page.waitForFunction(() => window.__MARKET__?.ready);
});

test('two sales grow a vertical pile on arrival and collecting mid-flight empties it', async ({
  page,
}, testInfo) => {
  const result = await page.evaluate(
    ({ config, basket }) => {
      const { engine, world, setPaused } = window.__MARKET__;
      const { state } = engine;
      setPaused(true);
      document.querySelector<HTMLElement>('#pause-overlay')!.style.display = 'none';
      document.querySelector<HTMLElement>('#debug-panel')!.hidden = true;
      state.tutorialStep = 6;
      state.player = { ...config.cashierSpot };
      const fromCheckout = (id: number, time: number) => {
        state.customers = [
          {
            id,
            ...config.queueStart,
            state: 'QUEUEING',
            targetProduct: 'tomato',
            targetQuantity: 2,
            basket: { ...basket },
            color: 0x739ebd,
            waitTime: 0,
            path: [],
            queueOrder: id,
          },
        ];
        engine.checkout.update(config.checkoutTime);
        const events = engine.drainEvents().filter(({ type }) => type === 'checkout');
        events.forEach((event) => world.showEvent(event, time, false, false));
        return events.map(({ text }) => text);
      };
      for (let frame = 0; frame < 35; frame++) world.update(state, 0, 100);
      const amount = () => {
        const label = world.scene.getObjectByName('label:cash:store:status')!;
        return label.visible ? label.userData.worldLabel.text : null;
      };
      const hiddenWhenEmpty = amount() === null;
      const sale1 = fromCheckout(1, 1000);
      const sale2 = fromCheckout(2, 1100);
      world.update(state, 1190, 16);
      const models = world.scene.getObjectByName('cash-in-flight') as InstancedMesh;
      const flying = models.count;
      const bookedBeforeArrival = state.cashStacks.store.amount;
      const displayBeforeArrival = amount();
      world.update(state, 1350, 16);
      const firstArrival = amount();
      world.update(state, 1380, 16);
      const arrivals = amount();
      const stack = world.scene.getObjectByName('checkout-banknotes') as InstancedMesh;
      const matrix = stack.matrix.clone();
      stack.getMatrixAt(0, matrix);
      const bottom = matrix.elements[13];
      stack.getMatrixAt(stack.count - 1, matrix);
      return {
        sale1,
        sale2,
        hiddenWhenEmpty,
        flying,
        bookedBeforeArrival,
        displayBeforeArrival,
        firstArrival,
        arrivals,
        verticalGrowth: matrix.elements[13] - bottom,
      };
    },
    { config: GAME_CONFIG, basket: { ...emptyItems(), tomato: 2 } },
  );
  expect(result).toMatchObject({
    sale1: ['+$15'],
    sale2: ['+$15'],
    hiddenWhenEmpty: true,
    flying: 6,
    bookedBeforeArrival: 30,
    displayBeforeArrival: null,
    firstArrival: '$5',
    arrivals: '$10',
  });
  expect(result.verticalGrowth).toBeGreaterThan(0.02);
  if (process.env.FLIGHT_VISUAL_REVIEW === '1') {
    await page.screenshot({ path: testInfo.outputPath('phone-cash-arrivals.png') });
  }
  const collected = await page.evaluate(
    ({ cash }) => {
      const { engine, world } = window.__MARKET__;
      const { state } = engine;
      const openingWallet = state.money;
      state.player = { ...cash };
      state.cashStacks.store.collectionArmed = true;
      engine.cashCollection.update(0);
      const pickup = engine.drainEvents().find((event) => event.cashPickup)!;
      world.showEvent(pickup, 1390, false, false);
      world.update(state, 1460, 16);
      const models = world.scene.getObjectByName('cash-in-flight') as InstancedMesh;
      const movingModels = models.count;
      state.player = { ...cash, x: cash.x + 110 };
      world.update(state, 1840, 16);
      const matrix = models.matrix.clone();
      models.getMatrixAt(0, matrix);
      const distanceToMovingPlayer = Math.abs(matrix.elements[12] - (state.player.x - 640) / 100);
      world.update(state, 1900, 16);
      return {
        booked: state.money - openingWallet,
        pile: state.cashStacks.store.amount,
        movingModels,
        distanceToMovingPlayer,
        remaining: models.count,
        signVisible: world.scene.getObjectByName('label:cash:store:status')!.visible,
      };
    },
    { cash: GAME_CONFIG.storeCash },
  );
  expect(collected).toMatchObject({
    booked: 30,
    pile: 0,
    movingModels: 3,
    remaining: 0,
    signVisible: false,
  });
  expect(collected.distanceToMovingPlayer).toBeLessThan(0.3);
});

test('the register and vault book immediately and the HUD counts up after the cash flight', async ({
  page,
}) => {
  const balance = page.locator('#money-value');
  for (const [key, position, amount] of [
    ['register', GAME_CONFIG.storeCash, 6200],
    ['vault', OFFICE.vaultCollect, 10200],
  ] as const) {
    const result = await page.evaluate(
      async ({ key, position, amount }) => {
        const { engine, world, setPaused } = window.__MARKET__;
        setPaused(true);
        const oldBalance = engine.state.money;
        const label = document.querySelector('#money-value')!;
        const initialText = label.textContent;
        const pile = engine.state.cashStacks.store;
        if (key === 'register') {
          engine.economy.deposit('store', amount);
          pile.collectionArmed = true;
        } else {
          engine.state.office.vault = amount;
          engine.state.office.collectionArmed = true;
        }
        engine.state.player = { ...position, x: position.x - 20 };
        engine.cashCollection.update(0);
        const ledgerOnPickup = engine.state.money;
        const emptied = key === 'register' ? pile.amount : engine.state.office.vault;
        const models = world.scene.getObjectByName('cash-in-flight') as InstancedMesh;
        setPaused(false);
        const seen: { text: string | null; amount: number; lift: number }[] = [];
        const matrix = models.matrix.clone();
        for (let frame = 0; frame < 150; frame++) {
          await new Promise(requestAnimationFrame);
          if (models.count) {
            models.getMatrixAt(0, matrix);
            seen.push({ text: label.textContent, amount: models.count, lift: matrix.elements[13] });
          } else if (seen.length) break;
        }
        return { initialText, after: oldBalance + amount, ledgerOnPickup, emptied, seen };
      },
      { key, position, amount },
    );
    expect(result.ledgerOnPickup).toBe(result.after);
    expect(result.emptied).toBe(0);
    expect(result.seen.length).toBeGreaterThan(1);
    expect(result.seen.every(({ text }) => text === result.initialText)).toBe(true);
    expect(Math.max(...result.seen.map(({ amount }) => amount))).toBeLessThanOrEqual(4);
    expect(Math.max(...result.seen.map(({ lift }) => lift))).toBeGreaterThan(0.57);
    await expect(balance).toHaveText(`$${result.after.toLocaleString('en-US')}`);
    // Moving away re-arms the normal collector; presenting the same event cannot book it again.
    expect(await page.evaluate(() => window.__MARKET__.engine.state.money)).toBe(result.after);
  }
});

test('cash grows in the right tiers and batched reward effects stay within their mobile budgets', async ({
  page,
}) => {
  const result = await page.evaluate(() => {
    const { engine, world, setPaused } = window.__MARKET__;
    setPaused(true);
    const model = (name: string) => world.scene.getObjectByName(name) as InstancedMesh;
    const amounts = [1, 100, 999, 1000, 1e6, 1e9, 1e12, Number.MAX_SAFE_INTEGER];
    const samples = amounts.map((amount, index) => {
      engine.state.cashStacks.store.amount = amount;
      engine.state.office.vault = amount;
      world.update(engine.state, 100 + index * 16, 16);
      return [model('checkout-banknotes'), model('vault-banknotes')].map((mesh) => {
        const color = (mesh.material as MeshStandardMaterial).color.clone();
        const matrix = mesh.matrix.clone();
        mesh.getColorAt(0, color);
        mesh.getMatrixAt(0, matrix);
        return {
          id: mesh.uuid,
          color: color.getHex(),
          count: mesh.count,
          height: matrix.elements[5],
        };
      });
    });
    const position = engine.state.player;
    const event = { text: 'Test reward', ...position };
    const cash = {
      ...event,
      type: 'money' as const,
      cashPickup: { amount: 1e12, source: 'register' as const, cashPoint: 'store' as const },
    };
    const before = engine.state.money;
    const budgets = [false, true].map((lowPower, index) => {
      engine.state.lowPower = lowPower;
      const time = 1000 + index * 2000;
      world.update(engine.state, time, 50);
      const baseline = world.renderer.info.render.calls;
      for (let effect = 0; effect < 50; effect++) {
        world.showEvent(cash, time, lowPower, false);
        world.showEvent({ ...event, type: 'checkout' }, time, lowPower, false);
        world.showEvent({ ...event, type: 'upgrade' }, time, lowPower, false);
      }
      world.update(engine.state, time + 200, 50);
      const active = {
        cash: model('cash-in-flight').count,
        sparks: model('reward-sparks').count,
        drawCalls: world.renderer.info.render.calls - baseline,
      };
      world.update(engine.state, time + 920, 50);
      return { active, cleared: !model('cash-in-flight').count && !model('reward-sparks').count };
    });
    const handoff = {
      ...event,
      type: 'harvest' as const,
      handoff: { actor: 'player' as const, product: 'tomato' as const, action: 'take' as const },
    };
    for (let transfer = 0; transfer < 50; transfer++) world.showEvent(handoff, 5000, true, false);
    world.update(engine.state, 5175, 50);
    const transferred = world.scene.children.filter(
      (child) => child.name === 'reward-handoff',
    ).length;
    world.update(engine.state, 5350, 50);
    return {
      samples,
      budgets,
      transferred,
      noHandoff: !world.scene.getObjectByName('reward-handoff'),
      before,
      after: engine.state.money,
    };
  });
  const expected = [0, 0, 0, 1, 2, 3, 4, 4].map((tier) => MONEY_TIERS[tier].color);
  for (const index of [0, 1]) {
    const views = result.samples.map((sample) => sample[index]);
    expect(new Set(views.map(({ id }) => id)).size).toBe(1);
    const counts = views.map(({ count }) => count);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(counts[1]).toBeGreaterThan(counts[0]);
    expect(counts.at(-1)).toBe(index ? 48 : 12);
    expect(views.map(({ color }) => color)).toEqual(expected);
    expect(views[0].height).toBeLessThan(views[3].height / 2);
  }
  for (const [index, budget] of result.budgets.entries()) {
    expect(budget.active.cash).toBe(index ? 4 : 8);
    expect(budget.active.sparks).toBeLessThanOrEqual(index ? 5 : 12);
    expect(budget.active.sparks).toBeGreaterThan(0);
    expect(budget.active.drawCalls).toBeLessThanOrEqual(3);
    expect(budget.cleared).toBe(true);
  }
  expect(result.transferred).toBe(4);
  expect(result.noHandoff).toBe(true);
  expect(result.after).toBe(result.before);
  test.info().annotations.push({
    type: 'mobile render cost',
    description: result.budgets.map(({ active }) => `${active.drawCalls} draw calls`).join(' / '),
  });
});
