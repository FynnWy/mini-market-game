import { Color, Group, InstancedMesh, Mesh, Object3D } from 'three';
import type { Rect } from '../../../src/game/data/worldLayout';
import type { Vec2 } from '../../../src/game/types';
import {
  addMarketProp,
  marketGeometry,
  marketInstances,
} from '../../../src/game/rendering/MarketArt';
import {
  Shapes,
  departmentArtMaterial,
} from '../../../src/game/rendering/world/DepartmentStandArt';
import { block, label, material } from '../../../src/game/rendering/world/WorldKit';
import { worldPosition } from '../../../src/game/rendering/world/ap3c/Presentation';
import { geometry, outline, throughDoors, type Door, type SceneFixture } from './scenes';

const green = 0x427b64;
const cream = 0xf3e7cb;
const paint = 0xe9efd9;
const asphalt = 0x566e72;
const carColors = [0x489e88, 0xd37958, 0xe9b05d, 0x6a8dbb, 0xcac89d, 0x9878ad];
const mid = (a: number, b: number) => (a + b) / 2;

function slab(art: Shapes, rect: Rect, height: number, depth: number, color: number) {
  const size = worldPosition({ x: mid(rect.left, rect.right), y: mid(rect.top, rect.bottom) });
  art.box(
    size.x,
    height,
    size.z,
    (rect.right - rect.left) / 100,
    depth,
    (rect.bottom - rect.top) / 100,
    color,
  );
}

export function marker(
  parent: Object3D,
  text: string,
  width: number,
  x: number,
  y: number,
  z: number,
) {
  const sign = label(parent, text, width, 0.13, {
    id: 'ap4c-fixture',
    kind: 'object',
    mount: 'billboard',
    background: '#315b4c',
    foreground: '#fff8e4',
    border: false,
  });
  sign.object.position.set(x, y, z);
  return sign;
}

function wallRect(edge: Door, thickness: number): Rect {
  const { axis, line, from, to } = edge;
  return axis === 'horizontal'
    ? { left: from, right: to, top: line - thickness, bottom: line + thickness }
    : { left: line - thickness, right: line + thickness, top: from, bottom: to };
}

export function drawBuilding(scene: Object3D, view: SceneFixture, lowPower: boolean) {
  const art = new Shapes(false, lowPower);
  const { hall, receiving, doors, bakeStation } = geometry;
  for (const rect of view.floors) {
    slab(art, rect, -0.035, 0.135, cream);
    for (let x = rect.left + 55; x < rect.right; x += 55)
      slab(art, { ...rect, left: x, right: x + 1 }, 0.036, 0.008, 0xe3d6bc);
    for (let y = rect.top + 55; y < rect.bottom; y += 55)
      slab(art, { ...rect, top: y, bottom: y + 1 }, 0.036, 0.008, 0xe3d6bc);
  }
  for (const edge of outline(view.floors).flatMap((side) => throughDoors(side, view.doors))) {
    const height = edge.axis === 'horizontal' && edge.line === hall.top ? 0.76 : 0.28;
    slab(art, wallRect(edge, 5), height / 2, height, 0xcebfa5);
    slab(art, wallRect(edge, 6), height, 0.06, green);
  }
  slab(art, view.receiving, 0.04, 0.019, 0xa2b8a8);
  const staffEdges: Door[] = [
    {
      axis: 'horizontal',
      line: view.receiving.bottom,
      from: view.receiving.left,
      to: view.receiving.right,
    },
    {
      axis: 'vertical',
      line: view.receiving.right,
      from: view.receiving.top,
      to: view.receiving.bottom,
    },
  ];
  for (const edge of staffEdges.flatMap((side) => throughDoors(side, receiving.doors))) {
    slab(art, wallRect(edge, 4), 0.125, 0.18, 0x6b8c7c);
    slab(art, wallRect(edge, 5), 0.224, 0.024, 0xe8c389);
  }
  for (const door of receiving.doors.filter(({ from }) => from >= view.receiving.left))
    slab(art, wallRect(door, 8), 0.057, 0.012, 0xdcc080);

  const dock = doors.find(({ id }) => id === 'dock')!;
  const roller = worldPosition({ x: mid(dock.from, dock.to), y: dock.line + 7 });
  const doorWidth = (dock.to - dock.from) / 100;
  art.box(roller.x, 0.43, roller.z, doorWidth, 0.74, 0.04, 0x59716a);
  for (let y = 0.15; y < 0.77; y += 0.1)
    art.box(roller.x, y, roller.z + 0.025, doorWidth - 0.09, 0.031, 0.023, 0xa4aaa0);
  marker(scene, 'WARENANNAHME', 1.15, roller.x, 0.93, roller.z + 0.04);

  for (const door of view.doors.filter(({ id }) => id !== 'office')) {
    const entrance = door.id === 'entrance';
    const p = worldPosition({ x: mid(door.from, door.to), y: door.line });
    const width = (door.to - door.from) / 100;
    const height = entrance ? 0.82 : 0.48;
    slab(art, wallRect(door, 12), 0.054, 0.014, 0xc4d4b7);
    for (const side of [-1, 1])
      art.box(p.x + (side * width) / 2, height / 2, p.z, 0.075, height, 0.1, green);
    art.box(p.x, height, p.z, width + 0.075, 0.08, 0.12, green);
    marker(scene, entrance ? 'MARKT' : 'AUSGANG', entrance ? 0.57 : 0.55, p.x, height + 0.14, p.z);
  }
  const building = new Mesh(art.finish(), departmentArtMaterial);
  building.name = 'fixture-layout-b-building';
  scene.add(building);

  if (view.expanded) {
    const oven = new Group();
    oven.position.copy(worldPosition(bakeStation, 0.05));
    scene.add(oven);
    const model = addMarketProp(oven, 'machine_oven');
    if (model) model.scale.setScalar(0.82);
    marker(oven, 'BACKSTATION', 0.7, 0, 0.91, 0.09);
  }
}

function carts(scene: Object3D, at: Vec2, count: number, isReturn: boolean) {
  const root = new Group();
  root.position.copy(worldPosition(at, 0.025));
  scene.add(root);
  const width = isReturn ? 0.37 : 0.52;
  block(root, 0, 0.018, 0, width + 0.07, 0.033, 0.29, 0xe1dfbf, false);
  for (const x of [-width / 2, width / 2]) {
    block(root, x, 0.113, 0, 0.026, 0.2, 0.31, 0x6da28a, false);
  }
  for (let i = 0; i < count; i++) {
    const cart = addMarketProp(root, 'cart');
    if (cart) {
      cart.scale.setScalar(0.36);
      cart.position.set((i - (count - 1) / 2) * 0.16, 0.02, 0.052);
    }
  }
  marker(root, isReturn ? '↩ WAGEN' : 'WAGEN', 0.48, 0, 0.28, 0.008);
}

export function drawParking(scene: Object3D, view: SceneFixture, lowPower: boolean) {
  const { bays } = view;
  const { aisles, sidewalk, corral } = geometry.lot;
  const art = new Shapes(false, lowPower);
  slab(
    art,
    {
      ...sidewalk,
      left: Math.min(...view.floors.map(({ left }) => left)),
      right: Math.max(...view.floors.map(({ right }) => right)),
    },
    0.018,
    0.049,
    0xd9d8bb,
  );
  let modules = 0;
  let roadLeft = sidewalk.right;
  let roadRight = sidewalk.left;
  for (const [index, aisle] of aisles.entries()) {
    const module = geometry.lot.modules[index];
    const open = bays.filter(({ x }) => x > module.left && x < module.right);
    if (!open.length) continue;
    modules++;
    roadLeft = Math.min(roadLeft, module.left);
    roadRight = Math.max(roadRight, module.right);
    const lastRow = Math.max(...open.map(({ y }) => y)) + 25;
    slab(art, { ...aisle, bottom: module.bottom }, -0.014, 0.04, asphalt);
    for (const side of [-1, 1]) {
      const strip = side < 0 ? aisle.left + 12 : aisle.right - 12;
      slab(
        art,
        { left: strip - 11, right: strip + 11, top: sidewalk.top + 6, bottom: lastRow },
        0.013,
        0.016,
        0x809588,
      );
      for (let y = aisle.top + 12; y < lastRow; y += 45)
        slab(
          art,
          { left: strip - 9, right: strip + 9, top: y, bottom: y + 16 },
          0.025,
          0.012,
          paint,
        );
    }
    const head = open[0].aisleHead;
    carts(scene, { x: mid(aisle.left, aisle.right), y: head.y + 7 }, 1, true);
  }
  slab(art, { left: roadLeft, right: roadRight, top: 1510, bottom: 1556 }, -0.02, 0.047, asphalt);
  for (const bay of bays) {
    const { x, y, curb } = bay;
    const side = Math.sign(x - curb.x);
    slab(
      art,
      { left: x - 50, right: x + 50, top: y - 25, bottom: y + 25 },
      -0.002,
      0.034,
      0x70858a,
    );
    for (const edge of [-1, 1]) {
      const line = y + edge * 24;
      slab(
        art,
        { left: x - 48, right: x + 48, top: line - 1.1, bottom: line + 1.1 },
        0.023,
        0.008,
        paint,
      );
    }
    const stop = x + side * 44;
    slab(
      art,
      { left: stop - 3.5, right: stop + 3.5, top: y - 16, bottom: y + 16 },
      0.042,
      0.07,
      0xa8baaa,
    );
  }
  scene.add(new Mesh(art.finish(), departmentArtMaterial));
  carts(scene, corral, 3, false);

  const occupied = bays.filter(({ visitId }) => visitId !== null);
  const shape = marketGeometry('car_paint');
  const trim = marketInstances('car_trim', occupied.length);
  if (!shape || !trim) throw new Error('Das lokale Fahrzeugmodell fehlt.');
  const body = new InstancedMesh(shape, material(0xffffff), occupied.length);
  body.name = 'ap4c-car-body';
  trim.name = 'ap4c-car-trim';
  const stamp = new Object3D();
  const color = new Color();
  for (const [index, bay] of occupied.entries()) {
    stamp.position.copy(worldPosition(bay, 0.025));
    stamp.rotation.y = bay.x < bay.curb.x ? Math.PI : 0;
    stamp.scale.setScalar(0.72);
    stamp.updateMatrix();
    body.setMatrixAt(index, stamp.matrix);
    trim.setMatrixAt(index, stamp.matrix);
    body.setColorAt(index, color.setHex(carColors[bay.visitId! % carColors.length]));
  }
  scene.add(body, trim);
  return { capacity: bays.length, occupied: occupied.length, modules };
}
