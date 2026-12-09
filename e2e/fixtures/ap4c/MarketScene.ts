import {
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  Object3D,
  Scene,
  Vector3,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHECKOUT_LANES, queueSlot } from '../../../src/game/data/layout';
import { DEPARTMENTS } from '../../../src/game/data/departmentEconomy';
import { marketInstances } from '../../../src/game/rendering/MarketArt';
import { createCharacter, createProduce } from '../../../src/game/rendering/Models';
import { CheckoutDisplay } from '../../../src/game/rendering/world/ap3c/CheckoutDisplay';
import {
  worldPosition,
  type VisualOptions,
} from '../../../src/game/rendering/world/ap3c/Presentation';
import { referenceStand } from '../../../src/game/rendering/world/DepartmentReferenceArt';
import {
  departmentArtMaterial,
  Shapes,
} from '../../../src/game/rendering/world/DepartmentStandArt';
import { DepartmentStageDisplay } from '../../../src/game/rendering/world/DepartmentStageDisplay';
import { StockPile } from '../../../src/game/rendering/world/StockPile';
import { block, ring } from '../../../src/game/rendering/world/WorldKit';
import type { ProductId, Vec2 } from '../../../src/game/types';
import { drawBuilding, drawParking, marker } from './ContractScenery';
import { flowFrame, geometry, sceneFixture, walkFixture, type Pallet, type Stage } from './scenes';

const products: Record<ProductId, readonly [string, number]> = {
  tomato: ['Tomaten', 0xbb5444],
  tomatoPaste: ['Tomatenmark', 0x9c5b4b],
  egg: ['Eier', 0xc69e54],
  corn: ['Mais', 0xd5a942],
  grilledCorn: ['Grillmais', 0xa68043],
  coffee: ['Kaffee', 0x7d5746],
  groundCoffee: ['Kaffeepack.', 0x477f73],
  milk: ['Milch', 0x5086aa],
  cheese: ['Käse', 0xd4a045],
  carrot: ['Karotten', 0xc67548],
  carrotJuice: ['Karottensaft', 0x449374],
  strawberry: ['Beeren', 0xba6b86],
  jam: ['Konfitüre', 0x89566c],
  wheat: ['Weizen', 0xaba35b],
  bread: ['Brot', 0xc07e39],
};

function pallet(scene: Object3D, view: Pallet, options: VisualOptions) {
  const { pick, product, listed, capacity } = view;
  const [name, tint] = products[product];
  const root = new Group();
  const rackY = (geometry.receiving.racks.top + geometry.receiving.racks.bottom) / 2;
  root.position.copy(worldPosition({ x: pick.x, y: rackY }, 0.045));
  scene.add(root);
  const wood = 0xb47d4f;
  const art = new Shapes(true, options.lowPower);
  for (const x of [-0.19, 0.19]) art.box(x, 0.047, 0, 0.095, 0.093, 0.33, 0x715b46);
  art.bevel(0, 0.11, 0, 0.55, 0.065, 0.34, listed ? wood : 0x9d8d72);
  for (const x of [-0.268, 0.268]) art.box(x, 0.17, 0, 0.026, 0.13, 0.34, listed ? tint : 0x847b64);
  art.box(0, 0.17, 0.157, 0.54, 0.105, 0.026, listed ? tint : 0x847b64);
  if (listed) {
    art.box(0, 0.25, -0.154, 0.54, 0.27, 0.03, tint);
    art.box(-0.2, 0.27, -0.088, 0.1, 0.085, 0.1, 0xd39b69);
    art.box(0.2, 0.27, -0.1, 0.1, 0.085, 0.09, 0xd39b69);
  }
  root.add(new Mesh(art.finish(), departmentArtMaterial));
  if (!listed) return;

  const label = marker(root, '', 0.57, 0, 0.47, 0.09);
  const max = options.lowPower ? 4 : 8;
  const models = marketInstances(product, max);
  if (!models) throw new Error('Das lokale Warenmodell fehlt.');
  models.name = `fixture-rack:${product}`;
  models.geometry.computeBoundingBox();
  const bounds = models.geometry.boundingBox!;
  const size = bounds.getSize(new Vector3());
  const scale = Math.min(0.12 / Math.max(size.x, size.z), 0.15 / size.y);
  const stamp = new Object3D();
  for (let index = 0; index < max; index++) {
    stamp.position.set(
      -0.187 + (index % 4) * 0.126,
      0.142 - bounds.min.y * scale,
      index < 4 ? 0.077 : -0.058,
    );
    stamp.scale.setScalar(scale);
    stamp.rotation.y = index * 0.39;
    stamp.updateMatrix();
    models.setMatrixAt(index, stamp.matrix);
  }
  root.add(models);
  let previous = -1;
  const show = (stock: number) => {
    if (stock === previous) return;
    previous = stock;
    models.count = Math.min(max, stock, Math.ceil((max * stock) / capacity));
    models.visible = models.count > 0;
    models.boundingSphere = null;
    const background = stock === 0 ? '#823b32' : stock === capacity ? '#266b4b' : '#425b50';
    label.setText(`${name}  ${stock}/${capacity}`, '#fff8e4', background);
  };
  show(view.stock);
  return { show };
}

function actor(
  parent: Object3D,
  type: 'player' | 'cashier' | 'customer',
  color: number,
  point: Vec2,
) {
  const model = createCharacter(type, color);
  model.group.position.copy(worldPosition(point, 0.057));
  model.group.scale.setScalar(type === 'player' ? 1.45 : 1.24);
  model.setFacing(0, -1);
  parent.add(model.group);
  return model;
}

/** Static fixture shoppers share a mesh per material, like the world's static props. */
function batchShoppers(group: Group, scene: Scene) {
  group.updateMatrixWorld(true);
  const batches = new Map<Material, BufferGeometry[]>();
  group.traverseVisible((object) => {
    if (!(object instanceof Mesh) || Array.isArray(object.material)) return;
    const source = object.geometry;
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    geometry.applyMatrix4(object.matrixWorld);
    for (const attr of Object.keys(geometry.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'color')
        geometry.deleteAttribute(attr);
    }
    const parts = batches.get(object.material) ?? [];
    parts.push(geometry);
    batches.set(object.material, parts);
  });
  for (const [material, parts] of batches) {
    const geometry = mergeGeometries(parts);
    if (geometry) scene.add(new Mesh(geometry, material));
    else for (const part of parts) scene.add(new Mesh(part.clone(), material));
    for (const part of parts) part.dispose();
  }
}

export function makeMarketScene(stage: Stage, options: VisualOptions) {
  const view = sceneFixture(stage);
  const scene = new Scene();
  scene.background = new Color(0xbbd8a6);
  scene.add(new HemisphereLight(0xfffcf4, 0x94a881, 1.7), new AmbientLight(0xffffff, 0.22));
  const sun = new DirectionalLight(0xffeed9, 2.15);
  sun.position.set(-6, 11, 5);
  scene.add(sun);
  block(scene, 0, -0.175, 0, 80, 0.2, 80, 0xa8ce96, false);
  drawBuilding(scene, view, options.lowPower);
  const parking = drawParking(scene, view, options.lowPower);
  const storage = new Map(
    view.pallets
      .filter((entry) => entry.visible)
      .map((entry) => [entry.product, pallet(scene, entry, options)]),
  );

  const shelves = new Map<ProductId, (stock: number, time: number, immediate: boolean) => void>();
  const onFloor = ({ x, y }: Vec2) =>
    view.floors.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom);
  for (const [familyIndex, family] of DEPARTMENTS.entries()) {
    for (const product of family.products) {
      const spot = geometry.stands[product];
      if (!onFloor(spot)) continue;
      const group = new Group();
      group.position.copy(worldPosition(spot, 0.05));
      scene.add(group);
      if (!view.listed.includes(product)) {
        block(group, 0, 0.051, 0, 1.45, 0.11, 0.76, 0xc8be9f);
        continue;
      }
      const stageNumber =
        stage === 'start' ? 1 : stage === 'mid' ? 5 + (familyIndex % 3) : 8 + (familyIndex % 5);
      const sellers = stage === 'start' ? 0 : stage === 'mid' ? 2 : 3 + (familyIndex % 2);
      new DepartmentStageDisplay(group, family.id, product).update(
        stageNumber,
        {
          sellers,
          activeServices: Math.min(1, sellers),
          activeSellers: Math.min(sellers, 1),
          slots: [{ seller: 0, advancing: sellers > 0 }],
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
      const show = (stock: number, time: number, immediate: boolean) =>
        pile.update(stock, time, options.lowPower, options.reducedMotion || immediate, {
          stage: stageNumber,
          capacity: view.shelfCapacity,
        });
      show(stage === 'start' ? 3 : 6 + familyIndex, 0, true);
      shelves.set(product, show);
    }
  }

  const checkout = new CheckoutDisplay(scene, 'de');
  checkout.update(
    {
      offer: null,
      lanes: CHECKOUT_LANES.slice(0, view.lanes).map((lane) => ({
        ...lane,
        next:
          lane.id === 1
            ? Array.from({ length: 5 }, (_, i) => queueSlot({ layoutVersion: 7 }, i + 1))
            : lane.next,
        staffed: stage !== 'start',
        playerServing: false,
        servingCustomerId: stage !== 'start' ? lane.id : null,
        progress: stage !== 'start' ? 0.55 : 0,
        waiting: 1,
        queued: 1,
      })),
    },
    0,
    options,
  );
  const shoppers = new Group();
  for (const [index, product] of view.listed.entries()) {
    if (index % 2 && stage !== 'start') continue;
    const { x, y } = geometry.stands[product];
    actor(shoppers, 'customer', index % 2 ? 0xc17a5b : 0x559780, { x, y: y + 75 });
  }
  for (const lane of CHECKOUT_LANES.slice(0, view.lanes)) {
    if (stage !== 'start') actor(shoppers, 'customer', 0xc18a60, lane.pay);
  }
  // Sample shopper poses at the actual entry, west exit and near the return lane.
  actor(shoppers, 'customer', 0xd79255, { x: 1100, y: 1123 });
  if (stage !== 'start') {
    actor(shoppers, 'customer', 0x648aba, { x: 1310, y: 1114 });
    actor(shoppers, 'customer', 0x9c78a9, view.bays[0].aisleHead);
  }

  batchShoppers(shoppers, scene);

  const product = stage === 'full' ? 'bread' : 'tomato';
  const route = geometry.sampleRoutes[product];
  const courier = actor(
    scene,
    stage === 'start' ? 'player' : 'cashier',
    stage === 'start' ? 0x427b64 : 0xe7a542,
    route[0],
  );
  const halo = ring(scene, 0.22, 0xe9ba62, 0.033);
  const flight = Array.from({ length: options.lowPower ? 2 : 4 }, () => {
    const item = createProduce(product);
    item.scale.setScalar(1.17);
    scene.add(item);
    return item;
  });
  const rig = new Vector3();
  const palletPoint = worldPosition(
    { x: route[0].x, y: (geometry.receiving.racks.top + geometry.receiving.racks.bottom) / 2 },
    0.28,
  );
  const standPoint = worldPosition(geometry.stands[product], 0.53);
  const showRoom = storage.get(product)!;
  const showStand = shelves.get(product)!;
  const sampleStock = view.pallets.find((entry) => entry.product === product)!.stock;

  function paint(time: number, elapsed: number, walking: boolean) {
    const frame = flowFrame(time);
    const reverse = time >= 0.48;
    const progress = reverse ? 1 - (time - 0.48) / 0.33 : (time - 0.17) / 0.21;
    const marker = walkFixture(route, progress);
    const moving = progress > 0 && progress < 1;
    const facing = moving
      ? { dx: marker.dx * (reverse ? -1 : 1), dy: marker.dy * (reverse ? -1 : 1) }
      : { dx: 0, dy: -1 };
    courier.group.position.copy(worldPosition(marker, 0.06));
    courier.setFacing(facing.dx, facing.dy);
    if (!walking) courier.group.rotation.y = Math.atan2(facing.dx, facing.dy);
    courier.setInventory(
      { [product]: frame.carry },
      { ...options, reducedMotion: options.reducedMotion || !walking },
    );
    courier.animate(elapsed, walking && moving && !options.reducedMotion);
    halo.position.copy(worldPosition(marker, 0.073));
    halo.visible = stage === 'start';
    showRoom.show(frame.rack + sampleStock - 12);
    showStand(frame.stand + (stage === 'start' ? 0 : 6), elapsed, !walking);
    rig.copy(courier.group.position).add(new Vector3(0, 0.55, 0));
    const pickup = frame.index === 1;
    const from = pickup ? palletPoint : rig;
    const to = pickup ? rig : frame.index === 3 ? standPoint : palletPoint;
    const [opened, length] = pickup ? [0.08, 0.09] : frame.index === 3 ? [0.38, 0.1] : [0.81, 0.11];
    const arc = Math.max(0, Math.min(1, (time - opened) / length));
    for (const [index, item] of flight.entries()) {
      item.visible = index < frame.flight && !options.reducedMotion;
      if (!item.visible) continue;
      item.position.copy(from).lerp(to, arc);
      item.position.x += (index - (Math.min(frame.flight, flight.length) - 1) / 2) * 0.11;
      item.position.y += (options.lowPower ? 0.13 : 0.25) * Math.sin(Math.PI * arc);
    }
    return marker;
  }
  return { scene, view, parking, paint };
}
