import '../../styles/department-panel.css';
import { Vector3, type InstancedMesh } from 'three';
import { CASH_POINTS } from '../../src/game/data/cashPoints';
import { GAME_CONFIG } from '../../src/game/data/gameConfig';
import { emptyItems, PRODUCTS } from '../../src/game/data/products';
import { loadMarketArt } from '../../src/game/rendering/MarketArt';
import { loadPlayerArt } from '../../src/game/rendering/PlayerCharacter';
import { WorldRenderer } from '../../src/game/rendering/WorldRenderer';
import { DepartmentDisplays } from '../../src/game/rendering/world/DepartmentDisplays';
import { queuePosition } from '../../src/game/systems/CustomerSystem';
import { createInitialState } from '../../src/game/systems/SaveSystem';
import type { CustomerData, GameEvent } from '../../src/game/types';
import { DepartmentPanel } from '../../src/game/ui/DepartmentPanel';
import type { DepartmentUpgrade, DepartmentView } from '../../src/game/ui/DepartmentPresentation';
import { DepartmentTrigger } from '../../src/game/ui/DepartmentTrigger';

const host = document.querySelector<HTMLElement>('#world')!;
const locale = new URLSearchParams(location.search).get('locale') === 'de' ? 'de' : 'en';
await Promise.all([loadMarketArt(), loadPlayerArt()]);
const world = new WorldRenderer(host);
const state = createInitialState();

const counter = PRODUCTS[0].shelf;
const busy: DepartmentView = {
  id: 'tomato',
  productId: 'tomato',
  position: { x: counter.x, y: counter.y },
  servicePosition: { x: counter.x - 24, y: counter.y + 83 },
  qualityLevel: 3,
  staffCount: 2,
  speedLevel: 2,
  developmentStage: 2,
  nextStageQuality: 5,
  salePrice: 15,
  serviceDurationMs: 1800,
  maxStaff: 4,
  stock: 18,
  stockCapacity: 18,
  waitingCustomers: 8,
  activeServices: 2,
  upgrades: [
    { kind: 'quality', level: 3, maxLevel: 8, cost: 85, available: true },
    { kind: 'staff', level: 2, maxLevel: 4, cost: 90, available: false, reason: 'Need $15 more' },
    { kind: 'speed', level: 2, maxLevel: 5, cost: 45, available: true },
  ],
};
let view: DepartmentView | undefined = busy;
let requests: { id: string; kind: DepartmentUpgrade }[] = [];
const panel = new DepartmentPanel(
  host,
  (id, kind) => {
    requests.push({ id, kind });
    // An engine may refuse a request after eligibility changes between renders.
    if (kind === 'speed') return { ok: false, reason: 'Price changed. Check again.' };
    return { ok: true };
  },
  locale,
);
const trigger = new DepartmentTrigger(host, panel, locale);
const displays = new DepartmentDisplays(
  world.scene,
  ({ x, y }, height = 0) => new Vector3((x - 640) / 100, height, (y - 390) / 100),
  locale,
);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let time = 0;
const colors = [0x428e76, 0xe9a458, 0x746ac5, 0x407cb6, 0xdd6f67];
state.player = { x: 1270, y: 1018 };
state.tutorialStep = 6;
state.cashier = true;

function customers(count: number, waiting: number, serving: number): CustomerData[] {
  return Array.from({ length: count }, (_, index) => {
    const atStand = index < waiting + serving;
    const queued = !atStand && index < waiting + serving + 9;
    const point = atStand
      ? index < serving
        ? { x: counter.x - 35 + index * 64, y: counter.y + 48 }
        : {
            x: counter.x - 88 - (index % 2) * 49,
            y: counter.y + 70 + Math.floor((index - serving) / 2) * 42,
          }
      : queued
        ? queuePosition(index - waiting - serving)
        : { x: 710 + (index % 14) * 84, y: 1135 + Math.floor(index / 14) * 68 };
    return {
      ...point,
      id: index + 1,
      state: atStand ? 'WAITING_FOR_PRODUCT' : queued ? 'QUEUEING' : 'ENTERING',
      color: colors[index % colors.length],
      targetProduct: 'tomato',
      targetQuantity: 2,
      basket: { ...emptyItems(), tomato: queued ? 2 : 0 },
      waitTime: 0,
      path: [],
      queueOrder: index,
    };
  });
}

function draw(next = time + 16) {
  time = next;
  displays.update(view ? [view] : [], time, {
    lowPower: state.lowPower,
    reducedMotion: reduceMotion.matches,
  });
  // The replacement stand uses the prototype shelf's location in this fixture.
  // Hide only the duplicate fixture shelf before rendering subsequent frames.
  const oldShelf = world.scene.getObjectByName('shelf-tomato');
  if (oldShelf && view) oldShelf.layers.disable(0);
  oldShelf?.traverse((object) => {
    if (view) object.layers.disable(0);
    else object.layers.enable(0);
  });
  world.update(state, time, 60, 0, []);
  const anchor = world.screenPosition(counter.x + 64, counter.y - 5, 1.25);
  trigger.update(view, {
    ...anchor,
    visible:
      anchor.visible && anchor.x >= 56 && anchor.x <= host.clientWidth - 56 && anchor.y >= 28,
  });
}

function setScenario(
  mode: 'busy' | 'empty' | 'manual' | 'idle' | 'disabled',
  lowPower = false,
  crowd = 36,
) {
  view =
    mode === 'disabled'
      ? undefined
      : {
          ...busy,
          ...(mode === 'empty' ? { stock: 0, activeServices: 0 } : {}),
          ...(mode === 'manual' ? { staffCount: 0, activeServices: 0, developmentStage: 1 } : {}),
          ...(mode === 'idle' ? { waitingCustomers: 0, activeServices: 0 } : {}),
        };
  state.lowPower = lowPower;
  state.customers = customers(crowd, view?.waitingCustomers ?? 0, view?.activeServices ?? 0);
  panel.update(view);
  for (let frame = 0; frame < 8; frame++) draw();
}

function inspect() {
  const count = (name: string) => {
    let count = 0;
    world.scene.traverseVisible((object) => {
      if (object.name === name) count++;
    });
    return count;
  };
  const lookup = (name: string) => world.scene.getObjectByName(name);
  return {
    stock: count('department-stock-item'),
    staff: count('department-seller'),
    customers: count('customer-character'),
    queue: lookup('label:department:tomato:queue')?.userData.worldLabel.text as string | undefined,
    queueVisible: !!lookup('label:department:tomato:queue')?.visible,
    prompt: lookup('label:department:tomato:prompt')?.userData.worldLabel.text as
      string | undefined,
    title: lookup('label:department:tomato:heading')?.userData.worldLabel.text as
      string | undefined,
    localHelp: !!lookup('department:tomato:service')?.visible,
    calls: world.renderer.info.render.calls,
    requests: requests.slice(),
  };
}

function stressEffects() {
  const money = state.money;
  const start = time + 30;
  const copy = {
    store: GAME_CONFIG.checkout,
    second: GAME_CONFIG.secondCheckout,
    drive: GAME_CONFIG.driveThroughWindow,
  };
  state.upgrades.secondCashier = 1;
  state.upgrades.driveThrough = 1;
  for (let index = 0; index < 12; index++) {
    for (const { id } of CASH_POINTS) {
      const stackBefore = state.cashStacks[id].amount;
      state.cashStacks[id].amount += 15;
      world.showEvent(
        {
          type: 'checkout',
          text: '+$15',
          sale: { amount: 15, cashPoint: id, stackBefore },
          ...copy[id],
        },
        start + index,
        state.lowPower,
        false,
      );
    }
    const transfer: GameEvent = {
      type: 'stock',
      text: 'Tomato',
      ...counter,
      handoff: { actor: 'player', product: 'tomato', action: 'place' },
    };
    world.showEvent(transfer, start + index, state.lowPower, false);
  }
  draw(start + 180);
  const flights = world.scene.getObjectByName('cash-in-flight') as InstancedMesh;
  const inFlight = flights.count;
  const transfers = world.scene.children.filter(({ name }) => name === 'reward-handoff').length;
  draw(start + 600);
  return {
    inFlight,
    transfers,
    remaining: flights.count,
    remainingGoods: world.scene.children.filter(({ name }) => name === 'reward-handoff').length,
    moneyBefore: money,
    moneyAfter: state.money,
    store: state.cashStacks.store.amount,
    second: state.cashStacks.second.amount,
    drive: state.cashStacks.drive.amount,
    pileLabels: CASH_POINTS.map(
      ({ id }) =>
        world.scene.getObjectByName(`label:cash:${id}:status`)?.userData.worldLabel.text as string,
    ),
  };
}

window.addEventListener('resize', () => {
  world.resize();
  draw();
});
setScenario('busy');
Object.assign(window, {
  ap1bFixture: {
    setScenario,
    inspect,
    stressEffects,
    clearRequests: () => {
      requests = [];
    },
  },
});
