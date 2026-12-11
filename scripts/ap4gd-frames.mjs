import { chromium, webkit } from 'playwright';
import { createServer } from 'vite';
import { resolve } from 'node:path';

const viewport = { width: 402, height: 874 };
const baseline = process.env.AP4GD_BASELINE;
const family = process.env.PLAYWRIGHT_BROWSER === 'chromium' ? 'chromium' : 'webkit';
const repeat = Number(process.env.AP4GD_REPEATS ?? 3);
const count = Number(process.env.AP4GD_FRAMES ?? 60);

// Test-only startup. The measured app uses the production renderer, runtime and assets.
function layout9Fixture() {
  return {
    name: 'ap4gd-frame-fixtures',
    enforce: 'pre',
    transform(source, id) {
      if (!id.replaceAll('\\', '/').endsWith('/src/main.ts')) return;
      const declarations = `
import { LAYOUT9_STAGES as frameStages, layout9StageState as frameStage } from './game/data/layout9View';
import { createInitialState as frameInitial } from './game/systems/SaveSystem';
import { emptyItems as frameItems } from './game/data/products';
import { syncWorkers as frameWorkers } from './game/systems/UpgradeSystem';
const frameFixture = JSON.parse(sessionStorage.getItem('frame-fixture'));
const frameDefinition = frameStages.find(({ id }) => id === frameFixture.stage);
const frameState = frameInitial('ap4');
const stageState = frameStage(frameDefinition);
Object.assign(frameState.upgrades, stageState.upgrades);
frameState.unlockedProducts = stageState.unlockedProducts;
frameState.ap2.checkoutLanes = stageState.ap2.checkoutLanes;
frameState.officeAnnex = stageState.officeAnnex;
frameState.cashier = frameState.upgrades.cashier > 0;
frameState.lowPower = frameFixture.lowPower;
frameState.money = frameFixture.stage === 'start' ? 0 : 1_000_000;
frameState.xp = frameFixture.stage === 'start' ? 0 : 30_000;
frameState.upgrades.carts = Math.max(0, frameDefinition.bays - (12 + frameState.upgrades.expansion * 4));
frameState.elapsed = 5000;
for (const product of frameDefinition.listed) frameState.shelves[product] = frameFixture.stage === 'start' ? 0 : 16;
for (const department of Object.values(frameState.ap2.departments)) {
  department.quality = 1 + frameState.upgrades.expansion * 3;
  department.staff = Math.min(3, frameState.upgrades.expansion);
}
`;
      const setup = `
const frameView = engine.getLayout9();
const tomato = frameView.counters.find(({ department }) => department === 'tomato').sections.find(({ product }) => product === 'tomato');
const coffee = frameView.counters.find(({ department }) => department === 'coffee').sections.find(({ product }) => product === 'coffee');
engine.state.player = frameFixture.stage === 'expansion2' ? coffee.serviceSpot : tomato.serviceSpot;
frameWorkers(engine.state);
const focus = engine.state.player;
const stands = frameView.counters.flatMap(counter => counter.sections).filter(section => section.built)
  .sort((a,b) => Math.hypot(a.at.x-focus.x,a.at.y-focus.y) - Math.hypot(b.at.x-focus.x,b.at.y-focus.y));
const slots = stands.flatMap(section => section.pockets.map(point => ({
  point, targetProduct: section.product, state: 'WAITING_FOR_PRODUCT', lane: 1,
})));
const checkouts = frameView.checkout.lanes.filter(lane => lane.open);
for (const [index, point] of [...frameView.queue.slots.slice(0, frameView.queue.open)].entries())
  slots.splice(index * 2, 0, { point, targetProduct: 'tomato', state: index ? 'QUEUEING' : 'PAYING', lane: 1 });
const otherLanes = checkouts.slice(1).flatMap(lane => [lane.pay, ...lane.next].map((point, index) => ({
  point, targetProduct: 'tomato', state: index ? 'SECOND_QUEUEING' : 'SECOND_PAYING', lane: lane.id,
})));
slots.unshift(...otherLanes);
engine.state.customers = slots.slice(0, frameFixture.customers).map((slot,i)=>({
  ...slot.point, state:slot.state, lane:slot.lane, id:i+1, queueOrder:i+1,
  targetProduct:slot.targetProduct, targetQuantity:3, path:[], waitTime:0,
  color:[0xb98264,0x6a8c94,0x956f89,0x6d906b,0xbe944a][i%5],
  basket:{...frameItems(), tomato:slot.state === 'WAITING_FOR_PRODUCT' ? 0 : 2},
}));
`;
      return (
        declarations +
        source
          .replace("if (ap4Test && save.status === 'idle')", 'if (false)')
          .replace('let initialMarket = save.load();', 'let initialMarket = frameState;')
          .replace("{ economy: 'ap4' }\n    :", "{ economy: 'ap4', layout: 9 }\n    :")
          .replace('const audio = new AudioManager();', setup + 'const audio = new AudioManager();')
          .replace('  ready = true;', '  runtime.setPaused(true);\n  ready = true;')
      );
    },
  };
}

async function serve(root) {
  const server = await createServer({
    root: resolve(root),
    base: '/',
    mode: 'ap4-test',
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
    plugins: [layout9Fixture()],
  });
  await server.listen();
  return server;
}

const rows = [
  { stage: 'start', customers: 6, products: 1, lowPower: false },
  { stage: 'expansion2', customers: 24, products: 7, lowPower: false },
  { stage: 'final', customers: 50, products: 15, lowPower: false },
  { stage: 'final', customers: 50, products: 15, lowPower: true },
];

async function measure(browser, server, variant, fixture, sample) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
  });
  try {
    await context.addInitScript(
      (f) => sessionStorage.setItem('frame-fixture', JSON.stringify(f)),
      fixture,
    );
    const page = await context.newPage();
    page.on('pageerror', (error) => console.error(error));
    const { port } = server.httpServer.address();
    await page.goto(`http://127.0.0.1:${port}/?debug=true&lang=de`);
    await page.waitForFunction(() => window.__MARKET__?.ready);
    await page.evaluate(() => {
      document.querySelector('#debug-panel').style.display = 'none';
    });
    const data = await page.evaluate(async (frames) => {
      const { engine, world } = window.__MARKET__;
      const frame = () => new Promise(requestAnimationFrame);
      for (let i = 0; i < 10; i++) await frame();
      const elapsed = [];
      const calls = [];
      const triangles = [];
      let at = await frame();
      for (let i = 0; i < frames; i++) {
        const next = await frame();
        elapsed.push(next - at);
        at = next;
        calls.push(world.renderer.info.render.calls);
        triangles.push(world.renderer.info.render.triangles);
      }
      const percentile = (values, p) =>
        values.sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
      return {
        version: engine.state.layoutVersion,
        customers: engine.state.customers.length,
        products: engine.getDepartmentViews().flatMap(({ stands }) => stands).length,
        player: engine.state.player,
        lowPower: engine.state.lowPower,
        dpr: world.renderer.getPixelRatio(),
        verticalSpan: (world.camera.top - world.camera.bottom) / world.camera.zoom,
        medianMs: percentile(elapsed, 0.5),
        p95Ms: percentile(elapsed, 0.95),
        calls: percentile(calls, 0.5),
        triangles: percentile(triangles, 0.5),
      };
    }, count);
    if (
      data.version !== 9 ||
      data.customers !== fixture.customers ||
      data.products !== fixture.products ||
      data.lowPower !== fixture.lowPower
    )
      throw Error(`Fixture mismatch: ${JSON.stringify(data)}`);
    console.log(JSON.stringify({ variant, stage: fixture.stage, sample, ...data }));
  } finally {
    await context.close();
  }
}

const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
const browser = await (family === 'chromium' ? chromium : webkit).launch({
  executablePath,
  ...(family === 'chromium' && {
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  }),
});
const servers = [];
try {
  if (baseline) servers.push(['before', await serve(baseline)]);
  servers.push(['after', await serve(process.cwd())]);
  console.log(
    JSON.stringify({
      browser: family,
      version: browser.version(),
      viewport,
      repeat,
      frames: count,
    }),
  );
  for (const [index, fixture] of rows.entries()) {
    for (let sample = 1; sample <= repeat; sample++) {
      const order = (index + sample) % 2 ? [...servers].reverse() : servers;
      for (const [variant, server] of order)
        await measure(browser, server, variant, fixture, sample);
    }
  }
} finally {
  await browser.close();
  await Promise.all(servers.map(([, server]) => server.close()));
}
