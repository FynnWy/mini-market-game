import {
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  Object3D,
  Scene,
  Vector3,
} from 'three';
import { marketGeometry, marketInstances } from '../../../src/game/rendering/MarketArt';
import { createCharacter, createProduce, createTree } from '../../../src/game/rendering/Models';
import { CheckoutDisplay } from '../../../src/game/rendering/world/ap3c/CheckoutDisplay';
import type { LaneId, VisualOptions } from '../../../src/game/rendering/world/ap3c/Presentation';
import { referenceStand } from '../../../src/game/rendering/world/DepartmentReferenceArt';
import {
  departmentArtMaterial,
  Shapes,
} from '../../../src/game/rendering/world/DepartmentStandArt';
import { DepartmentStageDisplay } from '../../../src/game/rendering/world/DepartmentStageDisplay';
import { StockPile } from '../../../src/game/rendering/world/StockPile';
import { block, label, material, ring } from '../../../src/game/rendering/world/WorldKit';
import type { ProductId } from '../../../src/game/types';
import {
  flowFrame,
  grownMarket,
  parkingFixture,
  products,
  startMarket,
  type Point,
  type Storage,
} from './scenes';

const green = 0x427b64;
const darkGreen = 0x31564f;
const cream = 0xf3e7cb;
const concrete = 0x9ca7a1;
const wood = 0xb47d4f;
const strap = 0xe7be7e;
const steel = 0x526d6a;

const baySize = { width: 0.67, depth: 0.91 };
const vehicleColors = [0x489e88, 0xd37958, 0xe9b05d, 0x6a8dbb, 0xcac89d, 0x9878ad];
const gamePoint = ([x, z]: Point) => ({ x: 640 + x * 100, y: 390 + z * 100 });

function place(parent: Object3D, point: Point) {
  const group = new Group();
  group.position.set(point[0], 0, point[1]);
  parent.add(group);
  return group;
}

function plate(parent: Object3D, text: string, width: number, x: number, y: number, z: number) {
  const sign = label(parent, text, width, 0.19, {
    id: 'ap4c-fixture',
    kind: 'object',
    mount: 'billboard',
    background: '#315b4c',
    foreground: '#fff8e4',
    border: false,
  });
  sign.object.position.set(x, y, z);
}

function carton(
  art: Shapes,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  tint: number,
) {
  art.bevel(x, y, z, width, height, 0.37, 0xc98e59);
  art.box(x, y + height / 2 + 0.003, z, 0.068, 0.009, 0.37, strap);
  art.box(x, y, z + 0.19, width * 0.68, height * 0.29, 0.013, tint);
}

function compartment(parent: Object3D, storage: Storage, tall: boolean, options: VisualOptions) {
  const group = place(parent, storage.point);
  const art = new Shapes(true, options.lowPower);
  for (const x of [-0.39, 0, 0.39]) art.box(x, 0.05, 0, 0.16, 0.1, 0.73, 0x725441);
  for (const z of [-0.29, -0.14, 0, 0.14, 0.29]) art.bevel(0, 0.11, z, 1.18, 0.067, 0.124, wood);
  const deck = tall ? 0.51 : 0.26;
  if (tall) {
    for (const x of [-0.62, 0.62]) {
      art.box(x, 0.63, -0.38, 0.05, 1.24, 0.059, steel);
      art.box(x, 0.48, 0.33, 0.052, 0.94, 0.052, steel);
      art.box(x, 0.71, -0.03, 0.05, 0.043, 0.75, steel);
    }
    art.bevel(0, 0.94, -0.14, 1.28, 0.065, 0.51, 0xa2b4a4);
    art.box(0, 0.94, 0.124, 1.29, 0.065, 0.028, storage.tint);
    if (storage.stock > 0) {
      carton(art, -0.32, 1.107, -0.17, 0.46, 0.28, storage.tint);
      carton(art, 0.22, 1.057, -0.17, 0.51, 0.19, storage.tint);
      carton(art, 0, 0.315, -0.02, 0.84, 0.29, storage.tint);
    }
  } else {
    carton(art, 0.7, 0.18, -0.22, 0.37, 0.34, storage.tint);
    carton(art, 0.8, 0.16, 0.2, 0.34, 0.29, storage.tint);
  }
  art.bevel(0, deck - 0.06, 0, 1.15, 0.12, 0.66, wood);
  art.box(0, deck + 0.033, 0.322, 1.15, 0.15, 0.045, storage.tint);
  art.box(0, deck + 0.064, -0.306, 1.15, 0.19, 0.04, storage.tint);
  for (const x of [-0.55, 0.55]) art.box(x, deck + 0.049, 0, 0.044, 0.17, 0.64, wood);
  group.add(new Mesh(art.finish(), departmentArtMaterial));
  plate(group, products[storage.product].name, 0.66, 0, deck - 0.003, 0.38);

  const max = options.lowPower ? 4 : 8;
  const models = marketInstances(storage.product, max);
  if (!models) throw new Error('Das lokale Warenmodell fehlt.');
  models.name = `fixture-rack:${storage.product}`;
  models.geometry.computeBoundingBox();
  const bounds = models.geometry.boundingBox!;
  const size = bounds.getSize(new Vector3());
  const scale = Math.min(0.27 / Math.max(size.x, size.z), 0.23 / size.y);
  const stamp = new Object3D();
  for (let index = 0; index < max; index++) {
    stamp.position.set(
      -0.355 + (index % 4) * 0.235,
      deck - bounds.min.y * scale,
      index < 4 ? 0.145 : -0.1,
    );
    stamp.scale.setScalar(scale);
    stamp.rotation.y = index * 0.39;
    stamp.updateMatrix();
    models.setMatrixAt(index, stamp.matrix);
  }
  group.add(models);
  const show = (stock: number) => {
    models.count = Math.min(max, stock);
    models.visible = models.count > 0;
    models.boundingSphere = null;
  };
  show(storage.stock);
  return { show };
}

function drawParking(parent: Object3D, large: boolean, options: VisualOptions) {
  const bays = parkingFixture(large);
  const art = new Shapes(false, options.lowPower);
  const width = large ? 11.1 : 5.2;
  const front = large ? 1.99 : 1.52;
  const end = large ? 8.72 : 4.93;
  const cross = large ? 0.38 : 0;
  art.box(0, -0.03, (front + end) / 2, width, 0.066, end - front, 0x587076);
  art.box(0, -0.03, end + 0.3, width + 0.86, 0.063, 0.64, 0x4c6469);
  art.box(0, 0.014, front + 0.033, width, 0.052, 0.062, 0xb0c3a9);
  for (const bay of bays) {
    const [x, z] = bay.point;
    art.box(x, 0.015, z, baySize.width, 0.019, baySize.depth, 0x667e81);
    for (const side of [-1, 1])
      art.box(x + side * (baySize.width / 2), 0.026, z, 0.035, 0.014, baySize.depth, 0xe7ead5);
    art.box(x, 0.034, z + (bay.heading < 0 ? 1 : -1) * 0.42, 0.49, 0.067, 0.072, 0xaabcaa);
  }
  art.box(cross, 0.023, (front + end) / 2, 0.57, 0.02, end - front, 0x81968d);
  for (let z = front + 0.12; z < end; z += 0.37)
    art.box(cross, 0.04, z, 0.54, 0.018, 0.115, 0xf1edd5);
  for (const side of [-1, 1]) {
    const x = side * (width / 2 + 0.02);
    art.bevel(x, 0.055, (front + end) / 2, 0.17, 0.15, end - front, 0x749781);
    art.bevel(x, 0.065, end - 0.33, 0.46, 0.15, 0.56, cream);
  }
  parent.add(new Mesh(art.finish(), departmentArtMaterial));

  const shape = marketGeometry('car_paint');
  const occupied = bays.filter(({ visitId }) => visitId !== null);
  const trim = marketInstances('car_trim', occupied.length);
  if (!shape || !trim) throw new Error('Die lokalen Fahrzeugmodelle fehlen.');
  const body = new InstancedMesh(shape, material(0xffffff), occupied.length);
  body.name = 'ap4c-car-body';
  trim.name = 'ap4c-car-trim';
  const stamp = new Object3D();
  const hue = new Color();
  for (const [index, bay] of occupied.entries()) {
    stamp.position.set(bay.point[0], 0.028, bay.point[1]);
    stamp.rotation.y = bay.heading;
    stamp.scale.setScalar(0.72);
    stamp.updateMatrix();
    body.setMatrixAt(index, stamp.matrix);
    trim.setMatrixAt(index, stamp.matrix);
    body.setColorAt(index, hue.setHex(vehicleColors[bay.visitId! % vehicleColors.length]));
  }
  parent.add(body, trim);
  return { capacity: bays.length, occupied: occupied.length };
}

function walls(
  parent: Object3D,
  market: typeof startMarket | typeof grownMarket,
  large: boolean,
  options: VisualOptions,
) {
  const art = new Shapes(false, options.lowPower);
  const half = market.width / 2;
  const depth = market.front - market.back;
  const center = (market.front + market.back) / 2;
  art.box(0, -0.079, center, market.width + 0.07, 0.183, depth, cream);
  art.box(0, 0.021, center, market.width + 0.12, 0.025, depth - 0.045, 0xf3e9d1);
  const tiles = large ? 16 : 8;
  for (let i = 1; i < tiles; i++) {
    const x = -half + i * (market.width / tiles);
    art.box(x, 0.038, center, 0.012, 0.01, depth, 0xe5d9c1);
  }
  for (let z = market.back + 0.59; z < market.front; z += 0.59)
    art.box(0, 0.039, z, market.width, 0.012, 0.012, 0xe5d9c1);
  const intakeWidth = large ? market.width - 0.14 : 2.32;
  const intakeX = large ? 0 : -half + 1.24;
  art.box(intakeX, 0.048, market.back + 0.56, intakeWidth, 0.019, 1.12, 0xa4b8aa);
  art.box(intakeX, 0.06, market.back + 1.12, intakeWidth, 0.015, 0.048, 0xe5b868);
  art.bevel(0, 0.49, market.back, market.width + 0.16, 0.98, 0.12, 0xd3cdb3);
  art.bevel(0, 0.99, market.back, market.width + 0.19, 0.09, 0.15, green);
  for (const x of [-half, half]) {
    art.bevel(x, 0.18, center - 0.15, 0.12, 0.34, depth - 0.29, 0xd3cdb3);
    art.bevel(x, 0.36, center - 0.15, 0.14, 0.072, depth - 0.29, green);
  }
  // The receiving door and bumper belong to the prototype scenery.
  const loadingX = large ? -3.58 : -1.32;
  art.box(loadingX, 0.63, market.back + 0.08, 1.45, 1.12, 0.05, steel);
  for (let y = 0.23; y <= 1.11; y += 0.14)
    art.box(loadingX, y, market.back + 0.115, 1.33, 0.028, 0.041, concrete);

  const door = large ? 0.38 : 0;
  for (const [left, right] of [
    [-half, door - 0.79],
    [door + 0.79, half],
  ]) {
    const x = (left + right) / 2;
    art.bevel(x, 0.12, market.front, right - left, 0.22, 0.09, 0xd8d1b3);
    art.box(x, 0.239, market.front, right - left, 0.06, 0.11, darkGreen);
  }
  for (const side of [-1, 1])
    art.bevel(door + side * 0.79, 0.53, market.front, 0.1, 1.06, 0.13, darkGreen);
  art.bevel(door, 1.07, market.front, 1.69, 0.084, 0.18, green);
  art.box(door, 0.056, market.front + 0.04, 1.48, 0.023, 0.37, 0xb6cca6);
  parent.add(new Mesh(art.finish(), departmentArtMaterial));
  plate(parent, 'WARENANNAHME', 1.38, loadingX, 1.37, market.back + 0.12);
  plate(parent, 'MARKT', 0.72, door, 1.185, market.front);
}

function actor(
  parent: Object3D,
  type: 'player' | 'cashier' | 'customer',
  color: number,
  point: Point,
) {
  const model = createCharacter(type, color);
  model.group.position.set(point[0], 0.07, point[1]);
  model.group.scale.setScalar(type === 'player' ? 1.45 : 1.24);
  model.setFacing(0, -1);
  parent.add(model.group);
  return model;
}

export function makeMarketScene(large: boolean, options: VisualOptions) {
  const market = large ? grownMarket : startMarket;
  const scene = new Scene();
  scene.background = new Color(0xbbd8a6);
  scene.add(new HemisphereLight(0xfffcf4, 0x94a881, 1.65), new AmbientLight(0xffffff, 0.23));
  const sun = new DirectionalLight(0xffeed9, 2.15);
  sun.position.set(-6, 11, 5);
  scene.add(sun);
  block(scene, 0, -0.175, 0, 80, 0.2, 80, 0x9ac88b, false);
  for (const x of [-1, 1]) {
    const tree = createTree();
    tree.position.set(x * (market.width / 2 + 0.6), 0, market.back + 0.32);
    tree.scale.setScalar(0.72);
    scene.add(tree);
  }
  const parking = drawParking(scene, large, options);
  walls(scene, market, large, options);
  const storage = market.storage.map((bay) => compartment(scene, bay, large, options));

  const shelves = market.counters.map(({ family, product, point, stage, sellers, stock }) => {
    const group = place(scene, point);
    new DepartmentStageDisplay(group, family, product).update(
      stage,
      {
        sellers,
        activeServices: 1,
        activeSellers: 1,
        slots: [{ seller: 0, advancing: true }],
      },
      0,
      options,
    );
    const pile = new StockPile(
      group,
      product,
      'fixture-counter-stock',
      0,
      0,
      0,
      referenceStand(product),
    );
    const show = (value: number, time = 0, immediate = true) =>
      pile.update(value, time, options.lowPower, options.reducedMotion || immediate, {
        stage,
        capacity: large ? 16 : 6,
      });
    show(stock, 0);
    return { show };
  });

  const checkout = new CheckoutDisplay(scene, 'de');
  checkout.update(
    {
      offer: null,
      lanes: market.tills.map(([x, z], index) => ({
        id: (index + 1) as LaneId,
        counter: gamePoint([x, z]),
        cashier: gamePoint([x + 0.52, z]),
        pay: gamePoint([x - 0.55, z + 0.19]),
        next: [gamePoint([x - 0.55, z + 0.6])],
        staffed: large,
        playerServing: false,
        servingCustomerId: large ? index : null,
        progress: large ? 0.58 : 0,
        waiting: 1,
        queued: 1,
      })),
    },
    0,
    options,
  );
  for (const [index, point] of (large
    ? [
        [-3.4, -0.03],
        [-1.17, 0.01],
        [1.01, -0.06],
        [3.39, -0.01],
        [0.35, 1.23],
        [1.82, 1.3],
        [3.36, 1.27],
        [0.41, 2.15],
      ]
    : [
        [-0.18, 0.3],
        [0, 1.69],
      ]
  ).entries()) {
    actor(scene, 'customer', vehicleColors[index % vehicleColors.length], [point[0], point[1]]);
  }
  const courier = actor(
    scene,
    large ? 'cashier' : 'player',
    large ? 0xe69d43 : green,
    market.collect,
  );
  const halo = ring(scene, 0.22, 0xf2c875, 0.033);
  halo.position.y = 0.074;
  const product: ProductId = large ? 'bread' : 'tomato';
  const flight = Array.from({ length: options.lowPower ? 2 : 4 }, () => {
    const item = createProduce(product);
    item.scale.setScalar(1.3);
    scene.add(item);
    return item;
  });
  const position = new Vector3();
  const from = new Vector3();
  const to = new Vector3();
  const action = large ? 1 : 0;
  function paint(time: number, elapsed: number, walking: boolean) {
    const frame = flowFrame(time);
    const mix = Math.max(0, Math.min(1, (time - 0.29) / 0.42));
    const [a, b] = [market.collect, market.deliver];
    const curve = large ? 0 : -0.57;
    position.set(
      a[0] + (b[0] - a[0]) * mix + Math.sin(Math.PI * mix) * curve,
      0.07,
      a[1] + (b[1] - a[1]) * mix,
    );
    courier.group.position.copy(position);
    const look = mix === 0 ? market.storage[action].point : market.counters[action].point;
    const dx =
      mix > 0 && mix < 1
        ? b[0] - a[0] + Math.PI * Math.cos(Math.PI * mix) * curve
        : look[0] - position.x;
    const dz = mix > 0 && mix < 1 ? b[1] - a[1] : look[1] - position.z;
    courier.setFacing(dx, dz);
    if (!walking) courier.group.rotation.y = Math.atan2(dx, dz);
    courier.setInventory(
      { [product]: frame.carried },
      { ...options, reducedMotion: options.reducedMotion || !walking },
    );
    courier.animate(elapsed, walking && mix > 0 && mix < 1 && !options.reducedMotion);
    halo.position.x = position.x;
    halo.position.z = position.z;
    halo.visible = !large;
    storage[action].show(frame.rack + (large ? 9 : 0));
    shelves[action].show(frame.stand + (large ? 4 : 0), elapsed, !walking);
    const pickup = time < 0.29;
    const source = market.storage[action].point;
    const dest = market.counters[action].point;
    const arc = pickup ? (time - 0.14) / 0.15 : (time - 0.71) / 0.15;
    from.set(
      pickup ? source[0] : position.x,
      pickup ? 0.42 : 0.67,
      pickup ? source[1] : position.z,
    );
    to.set(pickup ? position.x : dest[0], pickup ? 0.67 : 0.55, pickup ? position.z : dest[1]);
    flight.forEach((item, index) => {
      item.visible = frame.flight > 0 && !options.reducedMotion;
      if (!item.visible) return;
      item.position.copy(from).lerp(to, Math.max(0, Math.min(1, arc)));
      item.position.x += (index - (flight.length - 1) / 2) * 0.14;
      item.position.y += (options.lowPower ? 0.18 : 0.35) * Math.sin(Math.PI * arc);
    });
  }
  return { scene, parking, paint };
}
