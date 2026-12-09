import { PRODUCTS } from '../../../src/game/data/products';
import type { ProductId, Vec2 } from '../../../src/game/types';
import type { Rect } from '../../../src/game/data/worldLayout';
import contract from './layout-b.json';

/** Approved coordinates exported from PR #33 candidateB and the zone table. Preview only. */
export const geometry = contract;
export type Stage = 'start' | 'mid' | 'full';
export type View = Stage | 'loop';
export type Door = { axis: string; line: number; from: number; to: number };

type StageView = {
  zones: string[];
  capacity: number;
  lanes: number;
  listed: ProductId[];
  shelfCapacity: number;
  palletCapacity: number;
};

const stageViews: Record<Stage, StageView> = {
  start: {
    zones: ['shop'],
    capacity: 8,
    lanes: 1,
    listed: ['tomato'],
    shelfCapacity: 16,
    palletCapacity: 32,
  },
  mid: {
    zones: ['shop', 'market', 'east'],
    capacity: 24,
    lanes: 2,
    listed: ['tomato', 'tomatoPaste', 'egg', 'corn', 'grilledCorn'],
    shelfCapacity: 20,
    palletCapacity: 40,
  },
  full: {
    zones: ['shop', 'market', 'east', 'back'],
    capacity: 50,
    lanes: 4,
    listed: PRODUCTS.map(({ id }) => id),
    shelfCapacity: 32,
    palletCapacity: 64,
  },
};

// These are explicit showcase snapshots in the shape of the contract's read-only data.
const stock: Partial<Record<ProductId, number>> = {
  tomato: 26,
  tomatoPaste: 18,
  egg: 40,
  corn: 30,
  grilledCorn: 7,
  coffee: 14,
  groundCoffee: 59,
  milk: 64,
  cheese: 15,
  carrot: 24,
  carrotJuice: 16,
  strawberry: 40,
  jam: 0,
  wheat: 42,
  bread: 22,
};

export function sceneFixture(stage: Stage) {
  const view = stageViews[stage];
  const zones = geometry.zones.map((zone) => ({ ...zone, open: view.zones.includes(zone.id) }));
  const floors = zones.filter(({ open }) => open).flatMap(({ rects }) => rects);
  const expanded = view.zones.includes('market');
  const receiving = {
    ...geometry.receiving.room,
    left: expanded ? geometry.receiving.room.left : geometry.receiving.startLeft,
  };
  const enabled = new Set<ProductId>(view.listed);
  return {
    ...view,
    expanded,
    floors,
    receiving,
    doors: geometry.doors.filter(
      ({ id }) =>
        id !== 'dock' &&
        (id !== 'exitEast' || view.zones.includes('east')) &&
        (id !== 'office' || expanded),
    ),
    bays: geometry.lot.bays.slice(0, view.capacity).map((bay) => ({
      ...bay,
      visitId: bay.index % 5 === 3 ? null : bay.index + 1,
    })),
    pallets: PRODUCTS.map(({ id }) => {
      const pick = geometry.pallets[id];
      return {
        product: id,
        pick,
        visible: pick.x >= receiving.left,
        listed: enabled.has(id),
        stock: !enabled.has(id)
          ? 0
          : stage === 'start'
            ? 12
            : stage === 'mid'
              ? Math.min(stock[id] ?? 0, 40)
              : (stock[id] ?? 0),
        capacity: view.palletCapacity,
      };
    }),
  };
}

export type SceneFixture = ReturnType<typeof sceneFixture>;
export type Pallet = SceneFixture['pallets'][number];

/** Return boundary segments of the union. Adjoining floors share no wall. */
export function outline(rects: readonly Rect[]): Door[] {
  const xs = [...new Set(rects.flatMap(({ left, right }) => [left, right]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap(({ top, bottom }) => [top, bottom]))].sort((a, b) => a - b);
  const inside = (x: number, y: number) =>
    rects.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom);
  const walls: Door[] = [];
  for (const [axis, lines, ends] of [
    ['horizontal', ys, xs],
    ['vertical', xs, ys],
  ] as const) {
    for (const line of lines)
      for (let i = 1; i < ends.length; i++) {
        const from = ends[i - 1];
        const to = ends[i];
        const center = (from + to) / 2;
        const before =
          axis === 'horizontal' ? inside(center, line - 0.1) : inside(line - 0.1, center);
        const after =
          axis === 'horizontal' ? inside(center, line + 0.1) : inside(line + 0.1, center);
        if (before !== after) walls.push({ axis, line, from, to });
      }
  }
  return walls;
}

export function throughDoors(wall: Door, doors: readonly Door[]): Door[] {
  const gaps = doors
    .filter(
      (door) =>
        door.axis === wall.axis &&
        door.line === wall.line &&
        door.to > wall.from &&
        door.from < wall.to,
    )
    .sort((a, b) => a.from - b.from);
  const pieces: Door[] = [];
  let from = wall.from;
  for (const gap of gaps) {
    if (gap.from > from) pieces.push({ ...wall, from, to: gap.from });
    from = Math.max(from, gap.to);
  }
  if (from < wall.to) pieces.push({ ...wall, from });
  return pieces;
}

const snapshots = [
  { title: '1 · An der Palette aufnehmen', rack: 12, carry: 0, flight: 0, stand: 3 },
  { title: '1 · An der Palette aufnehmen', rack: 8, carry: 0, flight: 4, stand: 3 },
  { title: '2 · Zum Stand tragen', rack: 8, carry: 4, flight: 0, stand: 3 },
  { title: '3 · Auslage füllen', rack: 8, carry: 1, flight: 3, stand: 3 },
  { title: '4 · Überschuss zurückbringen', rack: 8, carry: 1, flight: 0, stand: 6 },
  { title: '5 · An der Palette zurückgeben', rack: 8, carry: 0, flight: 1, stand: 6 },
  { title: '5 · An der Palette zurückgeben', rack: 9, carry: 0, flight: 0, stand: 6 },
] as const;
export const stops = [0.03, 0.28, 0.49, 0.7, 0.98] as const;
const phases = [0.08, 0.17, 0.38, 0.48, 0.81, 0.92];

export function flowFrame(time: number) {
  const index = phases.findIndex((boundary) => time < boundary);
  return { ...snapshots[index < 0 ? 6 : index], index: index < 0 ? 6 : index };
}

export function walkFixture(route: readonly Vec2[], fraction: number) {
  const lengths = route
    .slice(1)
    .map((point, index) => Math.hypot(point.x - route[index].x, point.y - route[index].y));
  let distance = Math.max(0, Math.min(1, fraction)) * lengths.reduce((a, b) => a + b, 0);
  for (let index = 0; index < lengths.length; index++) {
    const length = lengths[index];
    if (distance <= length || index === lengths.length - 1) {
      const a = route[index];
      const b = route[index + 1];
      const f = Math.min(1, distance / length);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, dx: b.x - a.x, dy: b.y - a.y };
    }
    distance -= length;
  }
  return { ...route[0], dx: 0, dy: 1 };
}
