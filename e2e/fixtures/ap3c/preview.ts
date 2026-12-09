import { Group, type InstancedMesh } from 'three';
import { GAME_CONFIG } from '../../../src/game/data/gameConfig';
import { emptyItems } from '../../../src/game/data/products';
import { loadMarketArt } from '../../../src/game/rendering/MarketArt';
import { createCharacter } from '../../../src/game/rendering/Models';
import { WorldRenderer } from '../../../src/game/rendering/WorldRenderer';
import { CheckoutDisplay } from '../../../src/game/rendering/world/ap3c/CheckoutDisplay';
import { ParkingDisplay } from '../../../src/game/rendering/world/ap3c/ParkingDisplay';
import { worldPosition } from '../../../src/game/rendering/world/ap3c/Presentation';
import { block } from '../../../src/game/rendering/world/WorldKit';
import { GameEngine } from '../../../src/game/systems/GameEngine';
import type { CustomerData, ProductId, Vec2 } from '../../../src/game/types';
import { stockedAp2Market } from '../ap2Market';
import {
  ARRIVAL_END,
  DEPARTURE_START,
  arrivingBay,
  cashPoints,
  lanes,
  laneView,
  lot,
  originalBay,
  parkingFixture,
} from './scenario';

const mode = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.search);
const options = { lowPower: params.has('lowPower'), reducedMotion: mode.matches };
const state = stockedAp2Market(0);
state.customers = [];
// Preview only. A real, closed shop prevents background workers and upgrades from changing this scene.
state.safePause = true;
for (const department of Object.values(state.ap2!.departments))
  Object.assign(department, { quality: 150, staff: 4, speed: 5 });

await loadMarketArt();
const engine = new GameEngine(state, { economy: 'ap2' });
const world = new WorldRenderer(document.querySelector<HTMLElement>('#scene')!, engine.state);
const departments = engine.getDepartmentViews();
const fixtureCash = structuredClone(engine.state.cashStacks);
const parking = new ParkingDisplay(world.scene, lot);
const checkouts = new CheckoutDisplay(world.scene, 'de', true);
const area = new Group();
world.scene.add(area);

// A fixture promenade and off-lot bypass show the whole sample route without changing the map.
const road = worldPosition({ x: -442, y: 1510 });
block(area, road.x, -0.024, road.z, 0.41, 0.06, 8.6, 0x64787a, false);
const promenade = worldPosition({
  x: (lot.footpath.x + GAME_CONFIG.customerSpawn.x) / 2,
  y: lot.footpath.y,
});
block(area, promenade.x, 0, promenade.z, 3.35, 0.045, 0.47, 0xdcd4b6, false);

const title = document.querySelector<HTMLElement>('#title')!;
const note = document.querySelector<HTMLElement>('#note')!;
const buy = document.querySelector<HTMLButtonElement>('#buy')!;
let openTillCount = 2;
let parkingFocus = true;
let lastMs = -1;
const handoffs = new Map<number, number>();
const sold = new Map<number, number>();
const tillItems: ProductId[] = ['bread', 'milk', 'tomato', 'corn'];
const pedestrian = createCharacter('customer', 0x4ca49a);
pedestrian.group.name = 'fixture-visit:6';
pedestrian.group.scale.setScalar(1.09);
const returning = createCharacter('customer', 0xc35f4f);
returning.group.name = 'fixture-visit:1';
returning.group.scale.setScalar(1.09);
world.scene.add(pedestrian.group, returning.group);
const offerPosition: Vec2 = { x: 1925, y: 1068 };

buy.addEventListener('click', () => {
  checkouts.buy((lane) => {
    openTillCount = lane;
  });
});

function walk(
  waypoints: readonly Vec2[],
  time: number,
  duration: number,
  person: typeof pedestrian,
) {
  person.group.visible = time >= 0 && time <= duration;
  if (!person.group.visible) return;
  const travel = Math.max(0, Math.min(1, time / duration)) * (waypoints.length - 1);
  const index = Math.min(waypoints.length - 2, Math.floor(travel));
  const from = waypoints[index];
  const to = waypoints[index + 1];
  const part = travel - index;
  person.group.position.copy(
    worldPosition({
      x: from.x + (to.x - from.x) * part,
      y: from.y + (to.y - from.y) * part,
    }),
  );
  person.setFacing(to.x - from.x, to.y - from.y);
  person.animate(time, !options.reducedMotion);
}

function fixtureCustomer(pos: Vec2, id: number, item: ProductId, paying = false): CustomerData {
  const basket = emptyItems();
  basket[item] = 2;
  return {
    ...pos,
    id,
    state: paying ? 'SECOND_PAYING' : 'SECOND_QUEUEING',
    path: [],
    waitTime: 0,
    targetProduct: item,
    targetQuantity: 2,
    basket,
    basketCapacity: 3,
    color: [0xac604e, 0x4c9586, 0xa5815b, 0x8881bb][id % 4],
  };
}

function hideOriginalCheckout() {
  for (const id of [
    'checkout-counter',
    'second-checkout',
    'checkout-queue-slots',
    'cashier-character',
    'cash-stack-store',
    'cash-stack-second',
    'label:department:checkout-help',
  ])
    world.scene.getObjectByName(id)?.removeFromParent();
}

function frame(time: number) {
  options.reducedMotion = mode.matches;
  const dt = lastMs < 0 || time < lastMs ? 16 : time - lastMs;
  lastMs = time;
  parkingFocus = time < 22200;
  engine.state.lowPower = options.lowPower;
  parking.root.visible = parkingFocus;
  checkouts.root.visible = !parkingFocus;

  const advanced = time >= 14300;
  const count = advanced ? 40 : 8;
  const active = time >= 28100 ? 4 : openTillCount;
  title.textContent = parkingFocus
    ? advanced
      ? 'Parkdeck · 40 Stellplätze'
      : 'Parkplatz · 8 Stellplätze'
    : active === 4
      ? 'Vier Kassen · eigene Warteschlangen'
      : 'Zwei Kassen · lokaler Ausbau';
  note.textContent = parkingFocus
    ? advanced
      ? 'Ausbau mit zweiter Ebene'
      : time < 4700
        ? 'Auto mit reserviertem Stellplatz'
        : time < 10100
          ? 'Ankunft zu Fuß und Durchfahrt ohne Besuch'
          : 'Rückweg zum eigenen Auto'
    : active === 4
      ? 'Scan, Warenübergabe und Einzahlung'
      : 'Kaufangebot aus dem Fixture';

  parking.update(
    {
      openBays: lot.bays.slice(0, count).map(({ index }) => index),
      vehicles: parkingFixture(count, time),
    },
    time,
    options,
  );
  walk(
    [
      { x: arrivingBay.x, y: arrivingBay.y - 20 },
      { x: -640, y: arrivingBay.y - 20 },
      lot.footpath,
      GAME_CONFIG.customerSpawn,
    ],
    time - ARRIVAL_END,
    5500,
    pedestrian,
  );
  walk(
    [
      GAME_CONFIG.customerSpawn,
      lot.footpath,
      { x: -640, y: originalBay.y + 13 },
      { x: originalBay.x, y: originalBay.y + 13 },
    ],
    time - DEPARTURE_START + 5150,
    5150,
    returning,
  );

  const views = laneView(active, time);
  const offer =
    !parkingFocus && active < 4
      ? {
          lane: active === 2 ? (3 as const) : (4 as const),
          available: true,
          cost: 4250,
          position: offerPosition,
        }
      : null;
  const checkoutView = { lanes: views, offer, cashPoints, cashStacks: fixtureCash };
  checkouts.update(checkoutView, time, options);
  engine.state.customers = parkingFocus
    ? []
    : views.flatMap((lane, i) => {
        const item = tillItems[i];
        const shoppers = lane.next
          .slice(0, lane.queued)
          .map((mark, index) => fixtureCustomer(mark, 100 + i * 10 + index, item));
        if (lane.servingCustomerId !== null)
          shoppers.push(fixtureCustomer(lane.pay, lane.servingCustomerId, item, true));
        const local = time + i * 570;
        const slot = Math.floor(local / 760);
        if (lane.progress > 0.09 && lane.progress < 0.94 && handoffs.get(i) !== slot) {
          handoffs.set(i, slot);
          checkouts.scan({
            lane: lane.id,
            product: item,
            customerId: lane.servingCustomerId!,
            startedAt: time,
          });
        }
        const order = Math.floor(local / 3100);
        if (local % 3100 > 2510 && !sold.has(i)) sold.set(i, order);
        if (local % 3100 > 2510 && sold.get(i) !== order) {
          sold.set(i, order);
          const { cashPoint } = lanes[i];
          const stack = fixtureCash[cashPoint];
          const amount = i % 2 ? 1200 : 245;
          checkouts.sale(
            {
              ...lane.counter,
              type: 'checkout',
              text: '',
              sale: { amount, cashPoint, stackBefore: stack.amount },
            },
            time,
            options,
          );
          stack.amount += amount;
        }
        if (local % 3100 <= 2510 && !sold.has(i)) sold.set(i, order - 1);
        return shoppers;
      });

  // Product camera parameters stay untouched. Wider framing here is for the comparison only.
  const camera = world.camera;
  camera.zoom = parkingFocus ? (advanced ? 0.94 : 1.13) : active < 4 ? 0.91 : 0.81;
  camera.updateProjectionMatrix();
  engine.state.player = parkingFocus
    ? { x: -615, y: advanced ? 1498 : 1420 }
    : { x: active < 4 ? 1748 : 1755, y: 964 };
  world.setDepartmentViews(departments, options.reducedMotion);
  hideOriginalCheckout();
  world.update(engine.state, time, dt, 0, []);
  hideOriginalCheckout();
  // Draw only the fixture overlay on the existing AP2 market scene.
  const player = world.scene.getObjectByName('player-character');
  if (player) player.visible = false;
  const marker = world.scene.getObjectByName('player-marker');
  if (marker) marker.visible = false;
  world.renderer.render(world.scene, camera);
  const projected = world.screenPosition(offerPosition.x, offerPosition.y + 14, 0.1);
  buy.hidden = !offer || !projected.visible;
  buy.style.left = `${projected.x}px`;
  buy.style.top = `${projected.y}px`;
}

let playing = params.has('play');
let start = performance.now() - (Number(params.get('time')) || 0);
Object.assign(window, {
  ap3cFixture: {
    seek(time: number) {
      playing = false;
      frame(time);
    },
    play(time: number) {
      start = performance.now() - time;
      playing = true;
    },
    sample() {
      const body = parking.root.getObjectByName('parking-car-body') as InstancedMesh;
      return {
        cars: body.count,
        calls: world.renderer.info.render.calls,
        cashFlight: (checkouts.root.getObjectByName('cash-in-flight') as InstancedMesh).count,
        visibleLanes: checkouts.root.children.filter(
          (child) => child.visible && /^ap3c-checkout:[1-4]$/.test(child.name),
        ).length,
        visitorAtBay: pedestrian.group.visible,
      };
    },
  },
});

function next() {
  if (playing) frame(Math.min(39000, performance.now() - start));
  requestAnimationFrame(next);
}
window.addEventListener('resize', () => {
  world.resize();
  frame(Math.max(0, lastMs));
});
frame(Math.max(0, performance.now() - start));
requestAnimationFrame(next);
