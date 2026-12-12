import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { expect, test as base, type Page } from '@playwright/test';
import { cashLedger } from '../src/game/data/cashLedger';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { LAYOUT9_STAGES, layout9StageState } from '../src/game/data/layout9View';
import { emptyItems } from '../src/game/data/products';
import { xpForLevel } from '../src/game/data/upgrades';
import { GameEngine } from '../src/game/systems/GameEngine';
import { importAp2Market } from '../src/game/systems/Ap4Import';
import { migrateToLayout9 } from '../src/game/systems/Layout9Migration';
import { AP4_SAVE_KEY, createInitialState, validateSave } from '../src/game/systems/SaveSystem';
import { walkRoute } from '../src/game/systems/Navigation';
import { applyUpgradeEffects } from '../src/game/systems/UpgradeSystem';
import type { GameState, Vec2 } from '../src/game/types';
import { savedAp2 } from './fixtures/ap4Market';

const KEY = AP4_SAVE_KEY;
const ORIGINAL = `${KEY}.pre-layout9`;
const META = `${ORIGINAL}.meta`;
const RECOVERY = `${KEY}.recovery`;
const AP2 = `${GAME_CONFIG.saveKey}.ap2`;
type Edition = 'ap4-bridge' | 'ap4-layout9' | 'flight' | 'ap1' | 'ap2';
const testsRoot = process.env.AP4GE_DIST;
const contentTypes: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const test = base.extend<{
  release: { url(edition?: Edition): string; deploy(edition: Edition): void; disconnect(): void };
}>({
  // Playwright requires an object-destructured fixture dependency argument.
  // eslint-disable-next-line no-empty-pattern
  release: async ({}, use) => {
    let deployed: Edition = 'ap4-bridge';
    let connected = true;
    const server = createServer(async (req, res) => {
      if (!connected) return res.destroy();
      const parts = new URL(req.url!, 'http://localhost').pathname.split('/').filter(Boolean);
      const scope = parts.shift();
      if (scope === 'seed')
        return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html>');
      const edition = scope === 'market' ? deployed : scope;
      if (!edition || !['ap4-bridge', 'ap4-layout9', 'flight', 'ap1', 'ap2'].includes(edition))
        return res.writeHead(404).end();
      const path = resolve(testsRoot!, edition, parts.join('/') || 'index.html');
      try {
        res
          .writeHead(200, {
            'Content-Type': contentTypes[extname(path)] ?? 'application/octet-stream',
            'Cache-Control': 'no-store',
          })
          .end(await readFile(path));
      } catch {
        res.destroy();
      }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start');
    const origin = `http://127.0.0.1:${address.port}`;
    try {
      await use({
        url: (edition) => `${origin}/${edition ?? 'market'}/?debug=true&lang=en&layout=9`,
        deploy: (edition) => {
          deployed = edition;
        },
        disconnect: () => {
          connected = false;
        },
      });
    } finally {
      server.closeAllConnections();
      await new Promise<void>((done) => server.close(() => done()));
    }
  },
});

test.skip(!testsRoot, 'Set AP4GE_DIST to the directory containing the five portable builds');
test.use({
  viewport: { width: 402, height: 874 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

function holderMarket(): GameState {
  const market = importAp2Market(savedAp2('60'))!;
  const engine = new GameEngine(market, { economy: 'ap4' });
  const state = engine.snapshot();
  state.inventory.tomato = 3;
  state.shelves.tomato = 2;
  state.cashStacks.store.amount = 123;
  state.cashStacks.second.amount = 456;
  state.cashStacks.drive.amount = 789;
  state.office.vault = 600;
  state.office.accountant.carrying = 77;
  state.office.accountant.phase = 'TO_VAULT';
  state.security.thief = {
    x: state.player.x,
    y: state.player.y,
    phase: 'FLEEING',
    target: 'store',
    stolen: 11,
    elapsed: 0,
    path: [],
  };
  return validateSave(state, 'ap4', 8)!;
}

function purchasedMarket(level = 15) {
  const state = createInitialState('ap4');
  state.upgrades.expansion = 3;
  state.xp = xpForLevel(level);
  state.money = 100_000_000;
  state.totalServed = 1000;
  applyUpgradeEffects(state);
  const engine = new GameEngine(migrateToLayout9(state), { economy: 'ap4', layout: 9 });
  const price = engine.getOfficeOffer()!.price;
  // This fixture represents a market after the office purchase. The gameplay proof buys it via touch.
  engine.state.money -= price;
  engine.state.officeAnnex = { source: 'purchase', paid: price, at: engine.state.elapsed };
  return { state: engine.snapshot(), price };
}

async function seed(page: Page, url: string, records: Record<string, string>) {
  await page.goto(new URL('/seed', url).href);
  await page.evaluate((entries) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, records);
}

// Hold frame callbacks for exact, reproducible pre/post comparisons. The app, input handlers,
// C3 calls and storage still run normally. The live autosave and gameplay tests use real frames.
async function holdFrames(page: Page) {
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1;
  });
}

async function ready(page: Page, layout?: 8 | 9) {
  await expect.poll(() => page.evaluate(() => window.__MARKET__?.ready)).toBe(true);
  if (layout !== undefined)
    expect(
      await page.evaluate(() => ({
        engine: window.__MARKET__.engine.state.layoutVersion,
        save: window.__MARKET__.save.layout,
      })),
    ).toEqual({ engine: layout, save: layout });
}

async function settings(page: Page) {
  if (!(await page.locator('#settings-dialog').isVisible())) {
    if (!(await page.locator('#settings-button').isVisible()))
      await page.locator('#toolbar-toggle').tap();
    await page.locator('#settings-button').tap();
  }
  return page.locator('#ap4-recovery');
}

async function action(page: Page, id: 'upgrade' | 'rollback' | 'restore', accept = true) {
  await settings(page);
  page.once('dialog', (dialog) => (accept ? dialog.accept() : dialog.dismiss()));
  await page.locator(`#ap4-${id}`).tap();
}

async function value(page: Page, key = KEY) {
  return page.evaluate((k) => localStorage.getItem(k), key);
}

async function reopen(page: Page, layout: 8 | 9) {
  await Promise.all([page.waitForNavigation(), page.locator('#ap4-reopen').tap()]);
  await ready(page, layout);
}

async function upgrade(page: Page) {
  await Promise.all([page.waitForNavigation(), action(page, 'upgrade')]);
  await ready(page, 9);
}

test('existing Layout 8 opts in explicitly, retains exact original, holdings and grant, then rolls back and upgrades again', async ({
  page,
  release,
}) => {
  const url = release.url('ap4-layout9');
  const source = holderMarket();
  const original = JSON.stringify(source, null, 2) + '\n';
  await seed(page, url, { [KEY]: original });
  await holdFrames(page);
  await page.goto(url);
  await ready(page, 8);
  expect(await value(page)).toBe(original);
  expect(await value(page, ORIGINAL)).toBeNull();
  await action(page, 'upgrade', false);
  expect(await value(page)).toBe(original);
  await upgrade(page);
  expect(await value(page, ORIGINAL)).toBe(original);
  const metadata = JSON.parse((await value(page, META))!);
  expect(new Date(metadata.createdAt).toISOString()).toBe(metadata.createdAt);
  expect(metadata.money).toBe(source.money);
  const migrated: GameState = JSON.parse((await value(page))!);
  expect(migrated.officeAnnex).toMatchObject({ paid: 0, source: 'grant' });
  expect(cashLedger(migrated)).toEqual(cashLedger(source));
  for (const field of ['inventory', 'shelves', 'xp', 'upgrades', 'supply'] as const)
    expect(migrated[field]).toEqual(source[field]);
  expect(migrated.workers.map(({ id, basket }) => ({ id, basket }))).toEqual(
    source.workers.map(({ id, basket }) => ({ id, basket })),
  );
  await action(page, 'rollback', false);
  expect(JSON.parse((await value(page))!)).toEqual(migrated);
  await action(page, 'rollback');
  await expect(page.locator('#ap4-recovery-status')).toContainText('Office refund $0');
  await reopen(page, 8);
  expect(JSON.parse((await value(page))!).money).toBe(source.money);
  await page.reload();
  await ready(page, 8);
  const rolledBack = await value(page);
  await upgrade(page);
  expect(await value(page, ORIGINAL)).toBe(original);
  expect(await value(page, RECOVERY)).toBe(rolledBack);
  await action(page, 'restore', false);
  expect(JSON.parse((await value(page))!).layoutVersion).toBe(9);
  await action(page, 'restore');
  await expect(page.locator('#ap4-recovery-status')).toContainText('The original market is ready');
  expect(await value(page)).toBe(original);
  expect(JSON.parse((await value(page, RECOVERY))!).layoutVersion).toBe(9);
  await reopen(page, 8);
  expect(await value(page)).toBe(original);
});

test('purchased office refunds once, survives pagehide and survives a legacy layout parameter', async ({
  page,
  release,
}) => {
  const { state, price } = purchasedMarket(28);
  expect(price).toBeGreaterThan(1_000_000);
  const url = release.url('ap4-layout9');
  await seed(page, url, { [KEY]: JSON.stringify(state) });
  await holdFrames(page);
  await page.goto(url);
  await ready(page, 9);
  await action(page, 'rollback');
  const result = page.locator('#ap4-recovery-status');
  await expect(result).toContainText(`Office refund $${price.toLocaleString('en-US')}`);
  await expect(result).toContainText('saved and verified');
  const rolled = await value(page);
  expect(JSON.parse(rolled!)).toMatchObject({ money: state.money + price, layoutVersion: 8 });
  expect(JSON.parse(rolled!).officeAnnex).toBeUndefined();
  expect(JSON.parse((await value(page, RECOVERY))!).officeAnnex.paid).toBe(price);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  expect(await value(page)).toBe(rolled);
  await reopen(page, 8);
  await settings(page);
  await expect(page.locator('#ap4-rollback')).toHaveCount(0);
  expect(await value(page)).toBe(rolled);
});

test('fresh Layout 9 runs repeated autosaves, reloads and restarts from the actual offline cache', async ({
  context,
  page,
  release,
}) => {
  test.setTimeout(85_000);
  const url = release.url('ap4-layout9');
  await page.goto(url);
  await page.locator('#ap4-new').tap();
  await ready(page, 9);
  expect(JSON.parse((await value(page))!)).toMatchObject({ layoutVersion: 9, money: 0 });
  expect(await value(page, ORIGINAL)).toBeNull();
  await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready', {
    timeout: 35_000,
  });
  await expect
    .poll(async () => JSON.parse((await value(page))!).elapsed, { timeout: 22000 })
    .toBeGreaterThanOrEqual(4500);
  const saved = JSON.parse((await value(page))!);
  await expect
    .poll(async () => JSON.parse((await value(page))!).elapsed, { timeout: 22000 })
    .toBeGreaterThan(saved.elapsed);
  await page.reload();
  await ready(page, 9);
  await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready');
  await page.close();
  release.disconnect();
  const offline = await context.newPage();
  await offline.goto(url);
  await ready(offline, 9);
  expect(JSON.parse((await value(offline))!).elapsed).toBeGreaterThan(saved.elapsed);
});

test('blocked migration remains exportable and write-locked on backup quota failure', async ({
  page,
  release,
}) => {
  const url = release.url('ap4-layout9');
  const original = JSON.stringify(holderMarket(), null, 2);
  await seed(page, url, { [KEY]: original });
  await holdFrames(page);
  await page.addInitScript((key) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('test quota', 'QuotaExceededError');
      return set.call(this, name, value);
    };
  }, META);
  await page.goto(url);
  await ready(page, 8);
  await upgrade(page);
  const status = page.locator('#ap4-recovery-status');
  await expect(status).toContainText('layout update was blocked');
  expect(await page.evaluate(() => window.__MARKET__.save.lock)).toBe('migration');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#ap4-export').tap();
  const download = await downloadPromise;
  const exported = JSON.parse(await readFile((await download.path())!, 'utf8'));
  expect(exported.game.layoutVersion).toBe(9);
  expect(await value(page, ORIGINAL)).toBe(original);
  expect(await value(page, META)).toBeNull();
  await expect(page.locator('#reset-button')).toBeDisabled();
  await expect(page.locator('#language-ckb')).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  expect(await value(page)).toBe(original);
});

for (const damage of [
  'missing',
  'corrupt',
  'no metadata',
  'changed metadata',
  'invalid backup date',
] as const) {
  test(`restore rejects ${damage} backup without replacing the market`, async ({
    page,
    release,
  }) => {
    const url = release.url('ap4-layout9');
    const original = JSON.stringify(holderMarket(), null, 2);
    await seed(page, url, { [KEY]: original });
    await holdFrames(page);
    await page.goto(url);
    await ready(page, 8);
    await upgrade(page);
    await page.evaluate(
      ({ damage, original, meta }) => {
        if (damage === 'missing') localStorage.removeItem(original);
        if (damage === 'corrupt') localStorage.setItem(original, '{');
        if (damage === 'no metadata') localStorage.removeItem(meta);
        if (damage === 'invalid backup date')
          localStorage.setItem(
            meta,
            JSON.stringify({
              ...JSON.parse(localStorage.getItem(meta)!),
              createdAt: '2026-99-99',
            }),
          );
        if (damage === 'changed metadata')
          localStorage.setItem(
            meta,
            JSON.stringify({ ...JSON.parse(localStorage.getItem(meta)!), money: -1 }),
          );
      },
      { damage, original: ORIGINAL, meta: META },
    );
    const main = await value(page);
    await action(page, 'restore');
    await expect(page.locator('#ap4-recovery-status')).toContainText(
      damage === 'missing' ? 'backup is missing' : 'backup could not be verified',
    );
    expect(await value(page)).toBe(main);
    expect(await value(page, RECOVERY)).toBeNull();
    await expect(page.locator('#ap4-restore')).toBeEnabled();
  });
}

for (const mode of ['quota', 'flush-read', 'replace-read', 'replace-throw'] as const) {
  test(`rollback handles ${mode} using actual localStorage`, async ({ page, release }) => {
    const url = release.url('ap4-layout9');
    const { state, price } = purchasedMarket();
    await seed(page, url, { [KEY]: JSON.stringify(state) });
    await holdFrames(page);
    await page.goto(url);
    await ready(page, 9);
    const before = await value(page);
    await settings(page);
    await page.evaluate(
      ({ mode, key }) => {
        const storage = Storage.prototype;
        const set = storage.setItem;
        const get = storage.getItem;
        let broken = false;
        storage.setItem = function (name, value) {
          if (name === key && mode === 'quota')
            throw new DOMException('test quota', 'QuotaExceededError');
          set.call(this, name, value);
          if (name !== key) return;
          const layout = JSON.parse(value).layoutVersion;
          if ((mode === 'flush-read' && layout === 9) || (mode !== 'flush-read' && layout === 8))
            broken = true;
          if (broken && mode === 'replace-throw')
            throw new DOMException('test write acknowledgement', 'QuotaExceededError');
        };
        storage.getItem = function (name) {
          const value = get.call(this, name);
          if (!broken || name !== key) return value;
          if (mode === 'replace-throw') return `${value}!`;
          throw new DOMException('test read verification', 'SecurityError');
        };
        Object.assign(window, {
          healStorage: () => {
            storage.setItem = set;
            storage.getItem = get;
          },
        });
      },
      { key: KEY, mode },
    );
    await action(page, 'rollback');
    await expect(page.locator('#ap4-recovery-status')).toContainText(
      mode === 'quota'
        ? 'progress could not be saved and verified'
        : 'saved market could not be verified',
    );
    await expect(page.locator('#ap4-recovery-status')).not.toContainText(
      'saved and verified before replacement',
    );
    await page.evaluate((uncertain) => {
      (window as Window & { healStorage(): void }).healStorage();
      if (uncertain) window.dispatchEvent(new PageTransitionEvent('pagehide'));
    }, mode !== 'quota');
    if (mode === 'quota') {
      expect(await value(page)).toBe(before);
      await expect(page.locator('#ap4-rollback')).toBeEnabled();
      await action(page, 'rollback');
      await expect(page.locator('#ap4-recovery-status')).toContainText('Office refund');
    } else {
      expect(await page.evaluate(() => window.__MARKET__.save.lock)).toBe('uncertain');
      await expect(page.locator('#ap4-rollback')).toBeDisabled();
      await expect(page.locator('#ap4-export')).toBeEnabled();
      const persisted = JSON.parse((await value(page))!);
      expect(persisted.layoutVersion).toBe(mode === 'flush-read' ? 9 : 8);
      expect(persisted.money).toBe(state.money + (mode === 'flush-read' ? 0 : price));
    }
  });
}

test('two actual tabs cannot overwrite a migrated or rolled-back market through stale exit, reset or import', async ({
  context,
  page,
  release,
}) => {
  const bridge = release.url('ap4-bridge');
  const next = release.url('ap4-layout9');
  await seed(page, bridge, { [KEY]: JSON.stringify(holderMarket(), null, 2) });
  await holdFrames(page);
  await page.goto(bridge);
  await ready(page, 8);
  await settings(page);
  await expect(page.locator('#ap4-upgrade')).toHaveCount(0);

  const other = await context.newPage();
  await holdFrames(other);
  await other.goto(next);
  await ready(other, 8);
  await upgrade(other);
  const migrated = await value(other);
  await expect(page.locator('#reset-button')).toBeDisabled();
  await expect(page.locator('#import-backup')).toBeDisabled();
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    (document.querySelector('#reset-button') as HTMLElement).dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
  });
  expect(await value(page)).toBe(migrated);

  const peer = await context.newPage();
  await holdFrames(peer);
  await peer.goto(next);
  await ready(peer, 9);
  await settings(peer);
  await peer.locator('#import-backup').setInputFiles({
    name: 'ap2.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(savedAp2('60'))),
  });
  await expect(peer.locator('#confirm-import')).toBeEnabled();
  await action(other, 'rollback');
  await expect(other.locator('#ap4-recovery-status')).toContainText('Layout 8 is ready');
  const rolled = await value(other);
  await expect(peer.locator('#confirm-import')).toBeDisabled();
  await peer.evaluate(() => {
    document
      .querySelector('#confirm-import')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
  });
  await peer.close({ runBeforeUnload: true });
  expect(await value(other)).toBe(rolled);
  await reopen(other, 8);
});

test('same-version peers detect a newer autosave and the older tab cannot clear or restore it', async ({
  context,
  page,
  release,
}) => {
  const url = release.url('ap4-layout9');
  await seed(page, url, { [KEY]: JSON.stringify(purchasedMarket().state) });
  await holdFrames(page);
  await page.goto(url);
  await ready(page, 9);
  await settings(page);
  const peer = await context.newPage();
  await holdFrames(peer);
  await peer.goto(url);
  await ready(peer, 9);
  await peer.evaluate(() => {
    window.__MARKET__.engine.state.money += 321;
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
  });
  const primary = await value(peer);
  await expect(page.locator('#reset-button')).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  expect(await value(page)).toBe(primary);
});

test('Bridge stays on Layout 8 offline and worker activates Layout 9 only after closing the old client', async ({
  context,
  page,
  release,
}) => {
  test.setTimeout(85_000);
  const url = release.url();
  const original = JSON.stringify(holderMarket(), null, 2);
  await seed(page, url, { [KEY]: original });
  await holdFrames(page);
  await page.goto(url);
  await ready(page, 8);
  await expect(page.locator('#app')).toHaveAttribute('data-ap4-build', 'AP4GE-Bridge-2');
  await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready', {
    timeout: 35000,
  });
  const bridgeCache = await page.evaluate(async () =>
    (await caches.keys()).find((name) => name.startsWith('mini-market-ap4|')),
  );
  expect(bridgeCache).toBeTruthy();
  expect(await value(page, ORIGINAL)).toBeNull();

  release.deploy('ap4-layout9');
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
  await expect
    .poll(
      () =>
        page.evaluate(async () =>
          Boolean((await navigator.serviceWorker.getRegistration())!.waiting),
        ),
      { timeout: 35000 },
    )
    .toBe(true);
  await expect(page.locator('#app')).toHaveAttribute('data-ap4-build', 'AP4GE-Bridge-2');
  await page.close();
  const inspect = await context.newPage();
  await inspect.goto(new URL('/seed', url).href);
  await expect
    .poll(
      () =>
        inspect.evaluate(async (previous) => {
          const names = (await caches.keys()).filter((name) => name.startsWith('mini-market-ap4|'));
          return names.length === 1 && names[0] !== previous;
        }, bridgeCache),
      { timeout: 30000 },
    )
    .toBe(true);
  await holdFrames(inspect);
  release.disconnect();
  await inspect.goto(url);
  await ready(inspect, 8);
  await expect(inspect.locator('#app')).toHaveAttribute('data-ap4-build', 'AP4GE-Layout9-2');
  expect(await value(inspect, ORIGINAL)).toBeNull();
  await upgrade(inspect);
  expect(JSON.parse((await value(inspect))!).layoutVersion).toBe(9);
  await action(inspect, 'rollback');
  await reopen(inspect, 8);
  expect(JSON.parse((await value(inspect))!).layoutVersion).toBe(8);
});

test('Bridge itself starts offline as Layout 8', async ({ context, page, release }) => {
  const url = release.url('ap4-bridge');
  await holdFrames(page);
  await page.goto(url);
  await page.locator('#ap4-new').tap();
  await ready(page, 8);
  await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready', {
    timeout: 35000,
  });
  await page.close();
  release.disconnect();
  const offline = await context.newPage();
  await offline.goto(url);
  await ready(offline, 8);
  await expect(offline.locator('#app')).toHaveAttribute('data-ap4-build', 'AP4GE-Bridge-2');
  expect(await value(offline, ORIGINAL)).toBeNull();
});

test('AP2 copy is explicit and the four edition storage, manifest and cache namespaces stay separate', async ({
  context,
  page,
  release,
}) => {
  test.setTimeout(85000);
  const next = release.url('ap4-layout9');
  const legacy: Record<string, string> = {
    [GAME_CONFIG.saveKey]: JSON.stringify(createInitialState()),
    [`${GAME_CONFIG.saveKey}.ap1`]: JSON.stringify(createInitialState()),
    [AP2]: JSON.stringify(savedAp2('60'), null, 2),
    [`${AP2}.backup`]: 'AP2 rolling backup',
    [`${AP2}.recovery`]: 'AP2 recovery',
  };
  await seed(page, next, legacy);
  await holdFrames(page);
  await page.goto(next);
  expect(await value(page)).toBeNull();
  await page.locator('#ap4-copy').tap();
  await page.locator('#ap4-cancel-copy').tap();
  expect(await value(page)).toBeNull();
  await page.locator('#ap4-copy').tap();
  await page.locator('#ap4-confirm-copy').tap();
  await ready(page, 9);
  expect(await value(page, `${KEY}.import-source`)).toBe(legacy[AP2]);
  expect(await value(page, ORIGINAL)).toBeNull();
  const candidate = await value(page);
  await expect(page.locator('#offline-status')).toHaveAttribute('data-offline', 'ready');
  const manifests = [];
  for (const edition of ['flight', 'ap1', 'ap2', 'ap4-layout9'] as const) {
    const current = edition === 'ap4-layout9' ? page : await context.newPage();
    if (current !== page) {
      await holdFrames(current);
      await current.goto(release.url(edition));
      await ready(current);
      await expect(current.locator('#offline-status')).toHaveAttribute('data-offline', 'ready');
    }
    manifests.push(
      await current.evaluate(async () => {
        const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!;
        const body = await (await fetch(manifest.href)).json();
        return { id: body.id, scope: new URL(body.scope ?? '.', manifest.href).pathname };
      }),
    );
  }
  expect(manifests.slice(1).map(({ id }) => id)).toEqual([
    './?edition=ap1',
    './?edition=ap2',
    './?edition=ap4',
  ]);
  expect(new Set(manifests.map(({ scope }) => scope)).size).toBe(4);
  const namespaces = await page.evaluate(async () =>
    (await caches.keys()).map((key) => key.split('|')[0]).sort(),
  );
  expect(namespaces).toEqual([
    'mini-market',
    'mini-market-ap1',
    'mini-market-ap2',
    'mini-market-ap4',
  ]);
  for (const [key, expected] of Object.entries(legacy))
    expect(await value(page, key)).toBe(expected);
  expect(await value(page)).toBe(candidate);
});

test('recovery UI uses the active language, with a readable date and confirmation', async ({
  page,
  release,
}) => {
  const url = release.url('ap4-layout9');
  await seed(page, url, { [KEY]: JSON.stringify(holderMarket()) });
  await holdFrames(page);
  await page.goto(url);
  await ready(page, 8);
  await upgrade(page);
  for (const [lang, heading, backup] of [
    ['de', 'Marktlayout und Sicherung', 'Ursprüngliche Sicherung'],
    ['ar', 'تخطيط السوق والنسخة الاحتياطية', 'النسخة الاحتياطية الأصلية'],
    ['ckb', 'نەخشە و پاشەکەوتی بازاڕ', 'پاشەکەوتی سەرەتایی'],
  ]) {
    await page.goto(url.replace('lang=en', `lang=${lang}`));
    await ready(page, 9);
    const panel = await settings(page);
    await expect(panel.locator('h3')).toHaveText(heading);
    await expect(panel).toContainText(backup);
    await page.locator('#ap4-restore').tap();
    await expect(page.locator('.confirmation-message')).toContainText('$');
    await page.locator('[data-confirm="no"]').tap();
    expect(JSON.parse((await value(page))!).layoutVersion).toBe(9);
  }
});

/** Sends actual Chromium touch events to the game control. The route only supplies waypoints. */
async function joystick(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const area = (await page.locator('#joystick').boundingBox())!;
  const center = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  const rotation = (20 * Math.PI) / 180;
  return async (target: Vec2) => {
    const state = await page.evaluate(() => window.__MARKET__.engine.snapshot());
    const route = walkRoute(state, state.player, target, 'manager');
    expect(route.length, `route to ${JSON.stringify(target)}`).toBeGreaterThan(0);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [center] });
    try {
      for (const [index, point] of route.entries()) {
        const deadline = Date.now() + 22000;
        while (true) {
          const player = await page.evaluate(() => window.__MARKET__.engine.state.player);
          const x = point.x - player.x;
          const y = point.y - player.y;
          const distance = Math.hypot(x, y);
          if (distance < (index === route.length - 1 ? 12 : 4)) break;
          if (Date.now() > deadline)
            throw new Error(
              `Touch stopped at ${JSON.stringify(player)} on route to ${JSON.stringify(point)}`,
            );
          const reach = area.width * 0.3 * (0.14 + 0.86 * Math.min(1, distance / 48));
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [
              {
                x:
                  center.x + (reach * (x * Math.cos(rotation) - y * Math.sin(rotation))) / distance,
                y:
                  center.y + (reach * (x * Math.sin(rotation) + y * Math.cos(rotation))) / distance,
              },
            ],
          });
          await new Promise((resolve) => setTimeout(resolve, 55));
        }
      }
    } finally {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
  };
}

test('live touch play from fresh stock to checkout and returns, with real low-power and reduced-motion settings', async ({
  browserName,
  page,
  release,
}) => {
  test.skip(browserName !== 'chromium', 'The joystick driver uses Chromium native touch input');
  test.setTimeout(155000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(release.url('ap4-layout9'));
  await page.locator('#ap4-new').tap();
  await ready(page, 9);
  expect(
    await page.evaluate(() => {
      const { engine } = window.__MARKET__;
      return {
        money: engine.state.money,
        office: engine.getOfficeOffer()!.visible,
        worker: engine.pads.views().find((pad) => pad.upgrade === 'helpers')!.cost,
      };
    }),
  ).toEqual({ money: 0, office: false, worker: 450 });
  await settings(page);
  await page.locator('#low-power').check();
  await page.locator('#dialog-close').tap();
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#debug-panel')!.hidden = true;
  });
  const move = await joystick(page);
  const view = await page.evaluate(() => window.__MARKET__.engine.getLayout9()!);
  const pick = view.pallets.tomato!.pick;
  const door = view.doors.find((door) => door.kind === 'receiving' && door.line > pick.y)!;
  const doorX = (door.from + door.to) / 2;
  const inside = { x: doorX, y: door.line - 25 };
  const aisle = { x: doorX, y: door.line + 28 };
  const service = view.counters[0].sections.find(
    (section) => section.product === 'tomato',
  )!.serviceSpot;
  await move(aisle);
  await move(inside);
  await move(pick);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.inventory.tomato))
    .toBeGreaterThan(0);
  expect(
    await page.evaluate(() => {
      const { world, engine } = window.__MARKET__;
      return {
        enabled: engine.state.lowPower && matchMedia('(prefers-reduced-motion: reduce)').matches,
        ratio: world.renderer.getPixelRatio(),
        flight: Boolean(world.scene.getObjectByName('ap4-pallet-pickup')),
      };
    }),
  ).toEqual({ enabled: true, ratio: 1, flight: false });
  await move(inside);
  await move(aisle);
  await move({ x: doorX, y: service.y });
  await move(service);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.shelves.tomato))
    .toBeGreaterThan(0);
  await move(view.checkout.lanes[0].cashier);
  // Prepared while standing at the belt to exercise the real manual scan without
  // relying on headless frame rate or the random timing of the next shopper.
  await page.evaluate((pay) => {
    const { engine } = window.__MARKET__;
    if (
      engine.state.totalServed ||
      engine.state.customers.some((customer) => customer.state === 'PAYING')
    )
      return;
    engine.state.customers.unshift({
      ...pay,
      id: 10000,
      queueOrder: -1,
      state: 'QUEUEING',
      lane: 1,
      targetProduct: 'tomato',
      targetQuantity: 2,
      color: 0xb98264,
      waitTime: 0,
      basket: { ...engine.state.inventory, tomato: 2 },
      path: [],
    });
  }, view.checkout.lanes[0].pay);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.totalServed), { timeout: 25000 })
    .toBeGreaterThan(0);
  await move(view.checkout.cash.store);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.money))
    .toBeGreaterThan(0);
  await move(aisle);
  await move(inside);
  await move(pick);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.inventory.tomato))
    .toBeGreaterThan(0);
  await move(inside);
  await move(aisle);
  await move(view.receiving.returnPoint);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.inventory.tomato))
    .toBe(0);
});

function finishedMarket() {
  const state = migrateToLayout9(createInitialState('ap4'));
  const stage = LAYOUT9_STAGES.find((stage) => stage.id === 'final')!;
  const fixture = layout9StageState(stage);
  Object.assign(state.upgrades, fixture.upgrades, { accountant: 0, helpers: 0 });
  state.unlockedProducts = fixture.unlockedProducts;
  state.ap2!.checkoutLanes = fixture.ap2!.checkoutLanes;
  state.xp = xpForLevel(28);
  state.money = 100_000_000;
  state.totalServed = 1000;
  state.tutorialStep = 6;
  state.upgrades.carts = 34;
  state.player = { x: 1290, y: 748 };
  state.cashStacks.store.amount = 60;
  state.cashStacks.second.amount = 40;
  applyUpgradeEffects(state);
  return state;
}

test('live developed market opens authoritative modules, buys an office by touch and collects central vault cash', async ({
  browserName,
  page,
  release,
}) => {
  test.skip(browserName !== 'chromium', 'The joystick driver uses Chromium native touch input');
  test.setTimeout(175000);
  const url = release.url('ap4-layout9');
  await seed(page, url, { [KEY]: JSON.stringify(finishedMarket()) });
  await page.goto(url);
  await ready(page, 9);
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#debug-panel')!.hidden = true;
  });
  const { view, offer, zones } = await page.evaluate(() => {
    const { engine, world } = window.__MARKET__;
    const view = engine.getLayout9()!;
    return {
      view,
      offer: engine.getOfficeOffer()!,
      zones: world.scene.getObjectByName('market-shell')!.userData.zones,
    };
  });
  expect(view.checkout.lanes.filter((lane) => lane.open)).toHaveLength(4);
  expect(zones).toEqual(view.modules.filter((module) => module.open).map((module) => module.id));
  expect(
    view.counters.flatMap((counter) => counter.sections).filter((section) => section.built),
  ).toHaveLength(15);
  expect(offer.visible).toBe(true);
  expect(view.office.owned).toBe(false);
  const move = await joystick(page);
  await move(offer.position);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.officeAnnex))
    .toMatchObject({ paid: offer.price, source: 'purchase' });
  await move(view.office.entrance);
  await move({
    x: view.office.door.line + 25,
    y: (view.office.door.from + view.office.door.to) / 2,
  });
  await move(view.office.accountantPad);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.upgrades.accountant))
    .toBeGreaterThan(0);
  const wallet = await page.evaluate(() => window.__MARKET__.engine.getCashLedger().wallet);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.getCashLedger().vault), {
      // Two real accountant trips can take longer with software rendering.
      timeout: 90000,
    })
    .toBeGreaterThanOrEqual(100);
  expect(await page.evaluate(() => window.__MARKET__.engine.getCashLedger().wallet)).toBe(wallet);
  await move(view.office.vaultCollect);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.getCashLedger().wallet))
    .toBeGreaterThanOrEqual(wallet + 100);
});

test('full market renders four parked carts, remains movable with dense queues and opens the compact upgrade panel', async ({
  browserName,
  page,
  release,
}) => {
  test.skip(browserName !== 'chromium', 'The joystick driver uses Chromium native touch input');
  test.setTimeout(110000);
  const url = release.url('ap4-layout9');
  const state = finishedMarket();
  state.inventory.tomato = 2;
  const engine = new GameEngine(state, { economy: 'ap4', layout: 9 });
  const view = engine.getLayout9()!;
  const waiting = view.counters.flatMap((counter) =>
    counter.sections
      .filter((section) => section.built)
      .flatMap((section) =>
        section.pockets.map((point) => ({
          ...point,
          product: section.product,
          lane: 1,
          state: 'WAITING_FOR_PRODUCT' as const,
        })),
      ),
  );
  const line = Array.from({ length: 5 }, (_, index) =>
    view.checkout.lanes
      .filter((lane) => lane.open)
      .map((lane) => ({
        ...(index === 0
          ? lane.pay
          : lane.id === 1
            ? view.queue.slots[index]
            : lane.next[index - 1]),
        product: 'tomato' as const,
        lane: lane.id,
        state:
          lane.id === 1
            ? index
              ? ('QUEUEING' as const)
              : ('PAYING' as const)
            : index
              ? ('SECOND_QUEUEING' as const)
              : ('SECOND_PAYING' as const),
      })),
  ).flat();
  state.customers = [...line, ...waiting].slice(0, 50).map(({ product, ...customer }, index) => ({
    ...customer,
    id: 1000 + index,
    queueOrder: index + 1,
    targetProduct: product,
    targetQuantity: 3,
    color: 0xb98264,
    waitTime: 0,
    basket: { ...emptyItems(), tomato: index < line.length ? 2 : 0 },
    path: [],
  }));
  await seed(page, url, { [KEY]: JSON.stringify(state) });
  await page.goto(url);
  await ready(page, 9);
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#debug-panel')!.hidden = true;
  });
  const density = await page.evaluate(() => {
    const { engine, world } = window.__MARKET__;
    const people = engine.state.customers;
    return {
      shoppers: people.length,
      tomato: people.filter(
        (customer) =>
          customer.state === 'WAITING_FOR_PRODUCT' && customer.targetProduct === 'tomato',
      ).length,
      paste: people.filter(
        (customer) =>
          customer.state === 'WAITING_FOR_PRODUCT' && customer.targetProduct === 'tomatoPaste',
      ).length,
      parallel: people
        .filter((customer) => customer.state.includes('PAY'))
        .filter((customer) => {
          const cart = world.scene
            .getObjectByName(`shopper:${customer.id}`)
            ?.children.find((node) => node.name.endsWith(':cart'));
          return cart?.visible && Math.abs(cart.rotation.y) === Math.PI / 2;
        }).length,
    };
  });
  expect(density).toEqual({ shoppers: 50, tomato: 5, paste: 5, parallel: 4 });
  const move = await joystick(page);
  const tomato = view.counters
    .find((counter) => counter.department === 'tomato')!
    .sections.find((section) => section.product === 'tomato')!;
  await move(tomato.serviceSpot);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.inventory.tomato))
    .toBeLessThan(2);
  await expect
    .poll(() => page.evaluate(() => window.__MARKET__.engine.state.totalServed))
    .toBeGreaterThan(1000);
  const target = await page.evaluate(({ x, y }) => {
    const { world } = window.__MARKET__;
    const canvas = world.renderer.domElement.getBoundingClientRect();
    return [-20, 0, 20]
      .flatMap((dx) =>
        [0, 25, 48].map((dy) => {
          const point = world.screenPosition(x + dx, y + dy, 0.5);
          return { x: point.x + canvas.left, y: point.y + canvas.top };
        }),
      )
      .find((point) => world.departmentAt(point.x, point.y) === 'tomato');
  }, tomato.at);
  expect(target).toBeDefined();
  await page.touchscreen.tap(target!.x, target!.y);
  const panel = page.locator('.ap4-department-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('[data-department-upgrade]')).toHaveCount(3);
  const quality = panel.locator('[data-department-upgrade=quality]');
  const rectangle = await quality.boundingBox();
  for (const mode of ['×1', '×10']) {
    await panel.getByRole('button', { name: mode, exact: true }).tap();
    const before = await page.evaluate(
      () => window.__MARKET__.engine.state.ap2!.departments.tomato.quality,
    );
    await quality.tap();
    await expect
      .poll(() =>
        page.evaluate(() => window.__MARKET__.engine.state.ap2!.departments.tomato.quality),
      )
      .toBeGreaterThan(before);
    expect(await quality.boundingBox()).toEqual(rectangle);
  }
});

test('buying the first building expansion through Manage opens the engine-selected modules and persists', async ({
  page,
  release,
}) => {
  const url = release.url('ap4-layout9');
  const state = migrateToLayout9(createInitialState('ap4'));
  state.money = 10_000_000;
  state.totalServed = 100;
  state.xp = xpForLevel(10);
  await seed(page, url, { [KEY]: JSON.stringify(state) });
  await page.goto(url);
  await ready(page, 9);
  const modules = () =>
    page.evaluate(() => {
      const { engine, world } = window.__MARKET__;
      return {
        open: engine
          .getLayout9()!
          .modules.filter((module) => module.open)
          .map((module) => module.id),
        rendered: world.scene.getObjectByName('market-shell')!.userData.zones,
      };
    });
  const start = await modules();
  expect(start.open).not.toContain('queue');
  await page.locator('#manage-button').tap();
  await page.locator('#management-tab-store').tap();
  await page.locator('#buy-expansion').tap();
  const expanded = await modules();
  expect(expanded.open).toContain('queue');
  expect(expanded.rendered).toEqual(expanded.open);
  expect(expanded.open).not.toContain('bakery');
  expect(expanded.open).not.toContain('dairy');
  expect(JSON.parse((await value(page))!).upgrades.expansion).toBe(1);
});

async function downloadedText(page: Page, selector: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator(selector).tap(),
  ]);
  return {
    name: download.suggestedFilename(),
    text: await readFile((await download.path())!, 'utf8'),
  };
}

async function fireLifecycleSaves(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Reflect.deleteProperty(document, 'hidden');
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
  });
}

test('first write locks after the migration verified the original, even after storage heals', async ({
  page,
  release,
}) => {
  const url = release.url('ap4-layout9');
  await seed(page, url, { [KEY]: JSON.stringify(holderMarket(), null, 2) });
  await page.addInitScript(
    ({ primary, metadata }) => {
      const get = Storage.prototype.getItem;
      const set = Storage.prototype.setItem;
      let metadataReads = 0;
      let primaryWrites = 0;
      let healed = false;
      Storage.prototype.getItem = function (key) {
        const result = get.call(this, key);
        if (key === metadata && result !== null && ++metadataReads === 2 && !healed)
          throw new DOMException('First write cannot verify migration backup', 'SecurityError');
        return result;
      };
      Storage.prototype.setItem = function (key, text) {
        if (key === primary && metadataReads > 0) primaryWrites++;
        return set.call(this, key, text);
      };
      Object.assign(window, {
        migrationWrites: () => ({ metadataReads, primaryWrites }),
        healMigration: () => {
          healed = true;
        },
      });
    },
    { primary: KEY, metadata: META },
  );
  await page.goto(url);
  await ready(page, 8);
  await upgrade(page);
  await expect(page.locator('#ap4-recovery-status')).toContainText('layout update was blocked');
  expect(await page.evaluate(() => window.__MARKET__.save.migration)).toMatchObject({
    status: 'blocked',
    backup: 'failed',
  });
  expect(await page.evaluate(() => window.__MARKET__.save.lock)).toBe('migration');
  const raw = await value(page, ORIGINAL);
  expect(JSON.parse(raw!).layoutVersion).toBe(8);
  expect(await value(page)).toBe(raw);
  expect((await downloadedText(page, '#ap4-export-stored')).text).toBe(raw);
  expect(JSON.parse((await downloadedText(page, '#ap4-export')).text).game.layoutVersion).toBe(9);

  await page.evaluate(() => (window as Window & { healMigration(): void }).healMigration());
  await page.locator('#dialog-close').tap();
  const elapsed = await page.evaluate(() => window.__MARKET__.engine.state.elapsed);
  await fireLifecycleSaves(page);
  // Real frames continue rendering; a resumed simulation would advance elapsed here.
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
  expect(await page.evaluate(() => window.__MARKET__.engine.state.elapsed)).toBe(elapsed);
  expect(
    await page.evaluate(() =>
      (
        window as Window & { migrationWrites(): { metadataReads: number; primaryWrites: number } }
      ).migrationWrites(),
    ),
  ).toMatchObject({ metadataReads: expect.any(Number), primaryWrites: 0 });
  expect(await value(page)).toBe(raw);
});

for (const kind of ['Layout 9', 'malformed', 'access denied', 'empty primary'] as const) {
  test(`Bridge protects ${kind} and only offers real saved files`, async ({ page, release }) => {
    const url = release.url('ap4-bridge');
    const original =
      kind === 'Layout 9'
        ? JSON.stringify(migrateToLayout9(holderMarket()), null, 2) + '\n'
        : kind === 'empty primary'
          ? ''
          : ' {unreadable market 🛒\n';
    const recovery = JSON.stringify(holderMarket());
    await seed(page, url, { [KEY]: original, [RECOVERY]: recovery });
    if (kind === 'access denied') {
      await page.addInitScript((primary) => {
        const get = Storage.prototype.getItem;
        Storage.prototype.getItem = function (key) {
          if (key === primary) throw new DOMException('Simulated read denial', 'SecurityError');
          return get.call(this, key);
        };
        Object.assign(window, { rawPrimary: () => get.call(localStorage, primary) });
      }, KEY);
    }
    await page.goto(url);
    await ready(page, 8);
    await expect(page.locator('#ap4-recovery-status')).toContainText(
      kind === 'Layout 9'
        ? 'Reopen it with the Layout 9 build'
        : 'stored market could not be opened',
    );
    await expect(page.locator('#ap4-new')).toHaveCount(0);
    await expect(page.locator('#ap4-export')).toHaveCount(0);
    await expect(page.locator('#reset-button')).toBeDisabled();
    await expect(page.locator('#import-backup')).toBeDisabled();
    await expect(page.locator('#recover-backup')).toBeDisabled();
    if (kind === 'access denied') await expect(page.locator('#ap4-export-stored')).toBeHidden();
    else {
      const data = await downloadedText(page, '#ap4-export-stored');
      expect(data).toEqual({ name: 'mini-market-ap4-stored.json', text: original });
    }
    expect(await downloadedText(page, '#ap4-export-recovery')).toEqual({
      name: 'mini-market-ap4-recovery.json',
      text: recovery,
    });
    await fireLifecycleSaves(page);
    const actual =
      kind === 'access denied'
        ? await page.evaluate(() => (window as Window & { rawPrimary(): string }).rawPrimary())
        : await value(page);
    expect(actual).toBe(original);
    expect(await value(page, RECOVERY)).toBe(recovery);
    expect(await value(page, ORIGINAL)).toBeNull();
  });
}

for (const trigger of ['autosave', 'pagehide', 'language'] as const) {
  test(`failed ${trigger} surfaces the actual stale lock without a storage event`, async ({
    page,
    release,
  }) => {
    const url = release.url('ap4-bridge');
    const state = holderMarket();
    const newer = JSON.stringify({ ...state, money: state.money + 7000 });
    await seed(page, url, { [KEY]: JSON.stringify(state) });
    await page.goto(url);
    await ready(page, 8);
    if (trigger === 'language') await settings(page);
    const panel = page.locator('#ap4-recovery-status');
    await page.evaluate(({ key, text }) => localStorage.setItem(key, text), {
      key: KEY,
      text: newer,
    });
    if (trigger === 'pagehide')
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    if (trigger === 'language') await page.locator('#language-de').tap();
    await expect(panel).toContainText('Another session changed this market', { timeout: 20000 });
    expect(await page.evaluate(() => window.__MARKET__.save.lock)).toBe('stale');
    await expect(page.locator('#language-de')).toBeDisabled();
    await expect(page.locator('#confirm-import')).toHaveCount(0);
    await fireLifecycleSaves(page);
    expect(await value(page)).toBe(newer);
    expect((await downloadedText(page, '#ap4-export-stored')).text).toBe(newer);
    expect(JSON.parse((await downloadedText(page, '#ap4-export')).text).game.money).toBe(
      state.money,
    );
  });
}

test('visibilitychange, language, file restore, recovery and reset preserve the AP4 write boundary', async ({
  page,
  release,
}) => {
  const url = release.url('ap4-layout9');
  await holdFrames(page);
  const initial = migrateToLayout9(holderMarket());
  const imported = { ...initial, money: initial.money + 8000, features: { ap1: true } };
  await seed(page, url, { [KEY]: JSON.stringify(initial) });
  await page.goto(url);
  await ready(page, 9);
  await page.evaluate(() => {
    window.__MARKET__.engine.state.money += 800;
    window.__MARKET__.engine.state.features = { ap1: true };
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Reflect.deleteProperty(document, 'hidden');
  });
  expect(JSON.parse((await value(page))!)).toMatchObject({ money: initial.money + 800 });
  expect(JSON.parse((await value(page))!).features).toBeUndefined();

  await settings(page);
  await page.evaluate(() => {
    window.__MARKET__.engine.state.money += 200;
  });
  await page.locator('#language-de').tap();
  // Language selection may replace the URL before the new document loads.
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await ready(page, 9);
  expect(JSON.parse((await value(page))!).money).toBe(initial.money + 1000);

  await settings(page);
  await page.evaluate(() => {
    window.__MARKET__.engine.state.money += 20;
    window.__MARKET__.engine.state.features = { ap1: true };
  });
  await page.locator('#import-backup').setInputFiles({
    name: 'market.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(imported)),
  });
  await expect(page.locator('#confirm-import')).toBeEnabled();
  expect(JSON.parse((await value(page))!).money).toBe(initial.money + 1000);
  await Promise.all([page.waitForNavigation(), page.locator('#confirm-import').tap()]);
  await ready(page, 9);
  expect(JSON.parse((await value(page))!).money).toBe(imported.money);
  expect(JSON.parse((await value(page))!).features).toBeUndefined();
  const beforeImport = JSON.parse((await value(page, RECOVERY))!);
  expect(beforeImport.money).toBe(initial.money + 1020);
  expect(beforeImport.features).toBeUndefined();

  await settings(page);
  await page.locator('#recover-backup').tap();
  await Promise.all([page.waitForNavigation(), page.locator('#confirm-import').tap()]);
  await ready(page, 9);
  expect(JSON.parse((await value(page))!).money).toBe(beforeImport.money);
  expect(JSON.parse((await value(page, RECOVERY))!).money).toBe(imported.money);
  await settings(page);
  await page.locator('#reset-button').tap();
  await expect(page.locator('#confirm-reset')).toBeEnabled();
  await Promise.all([page.waitForNavigation(), page.locator('#confirm-reset').tap()]);
  await expect(page.locator('#ap4-new')).toBeVisible();
  expect(await value(page)).toBeNull();
  expect(JSON.parse((await value(page, RECOVERY))!).money).toBe(imported.money);
});

test('confirmed import with an uncertain acknowledgement cannot be overwritten by pagehide', async ({
  page,
  release,
}) => {
  const url = release.url('ap4-layout9');
  const state = migrateToLayout9(holderMarket());
  const imported = { ...state, money: state.money + 9000 };
  await seed(page, url, { [KEY]: JSON.stringify(state) });
  await page.goto(url);
  await ready(page, 9);
  await settings(page);
  await page.evaluate(
    ({ key, money }) => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        set.call(this, name, value);
        if (name === key && JSON.parse(value).money === money)
          throw new DOMException('Write happened but acknowledgement was lost', 'UnknownError');
      };
      Object.assign(window, {
        healImport: () => {
          Storage.prototype.setItem = set;
        },
      });
    },
    { key: KEY, money: imported.money },
  );
  await page.locator('#import-backup').setInputFiles({
    name: 'market.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(imported)),
  });
  await page.locator('#confirm-import').tap();
  await expect(page.locator('#ap4-recovery-status')).toContainText(
    'saved market could not be verified',
  );
  await expect(page.locator('#confirm-import')).toBeDisabled();
  await expect(page.locator('#reset-button')).toBeDisabled();
  expect(JSON.parse((await value(page, RECOVERY))!).money).toBe(state.money);
  await page.evaluate(() => (window as Window & { healImport(): void }).healImport());
  await fireLifecycleSaves(page);
  expect(JSON.parse((await value(page))!).money).toBe(imported.money);
  expect(JSON.parse((await downloadedText(page, '#ap4-export')).text).game.money).toBe(state.money);
});
