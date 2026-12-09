import type { DepartmentId } from '../../../src/game/data/departments';
import type { ProductId } from '../../../src/game/types';

/** All distances and quantities in this file are presentation fixture data. */
export type Point = readonly [x: number, z: number];
export type View = 'start' | 'grown' | 'parking' | 'loop';
export interface Storage {
  product: keyof typeof products;
  point: Point;
  tint: number;
  stock: number;
}
export interface Counter {
  family: DepartmentId;
  product: ProductId;
  point: Point;
  stage: number;
  sellers: number;
  stock: number;
}

export const products = {
  tomato: { name: 'Tomaten', tint: 0xbb5444 },
  bread: { name: 'Brot', tint: 0xc07e39 },
  egg: { name: 'Eier', tint: 0xc69e54 },
  milk: { name: 'Milch', tint: 0x5086aa },
  strawberry: { name: 'Beeren', tint: 0xba6b86 },
  groundCoffee: { name: 'Kaffee', tint: 0x477f73 },
} as const;

export const startMarket = {
  width: 5.2,
  back: -3.4,
  front: 1.24,
  storage: [
    { product: 'tomato', point: [-1.52, -2.72], tint: products.tomato.tint, stock: 10 },
  ] as const,
  counters: [
    { family: 'tomato', product: 'tomato', point: [-0.38, -0.63], stage: 1, sellers: 1, stock: 2 },
  ] satisfies Counter[],
  tills: [[1.63, 0.26]] as readonly Point[],
  collect: [-1.45, -1.86] as Point,
  deliver: [-1.34, -0.56] as Point,
};

export const grownMarket = {
  width: 10.1,
  back: -4.46,
  front: 1.75,
  storage: (Object.keys(products) as (keyof typeof products)[]).map((product, index): Storage => ({
    product,
    tint: products[product].tint,
    point: [-4.18 + index * 1.64, -3.72],
    stock: [18, 19, 13, 19, 8, 0][index],
  })),
  counters: [
    {
      family: 'tomato',
      product: 'tomato',
      point: [-3.45, -0.78],
      stage: 12,
      sellers: 4,
      stock: 15,
    },
    { family: 'bakery', product: 'bread', point: [-1.18, -0.78], stage: 10, sellers: 3, stock: 6 },
    { family: 'dairy', product: 'milk', point: [1.12, -0.78], stage: 7, sellers: 3, stock: 13 },
    {
      family: 'berry',
      product: 'strawberry',
      point: [3.42, -0.78],
      stage: 7,
      sellers: 2,
      stock: 9,
    },
  ] satisfies Counter[],
  tills: [
    [0.88, 0.86],
    [2.4, 0.86],
    [3.92, 0.86],
  ] as readonly Point[],
  collect: [-2.54, -3.11] as Point,
  deliver: [-0.96, -1.57] as Point,
};

export interface Bay {
  readonly id: number;
  readonly point: Point;
  readonly heading: number;
  readonly visitId: number | null;
}

export function parkingFixture(full: boolean): readonly Bay[] {
  const columns = full ? 13 : 4;
  const rows = full ? [2.85, 4.93, 5.84, 7.94] : [2.25, 4.24];
  const pitch = full ? 0.76 : 0.85;
  return rows.flatMap((z, row) =>
    Array.from({ length: columns }, (_, column): Bay => {
      const id = row * columns + column;
      const gap = column >= columns / 2 ? 0.43 : -0.43;
      return {
        id,
        point: [(column - (columns - 1) / 2) * pitch + gap, z],
        heading: row % 2 === 0 ? Math.PI / 2 : -Math.PI / 2,
        visitId: id % 6 === 2 || id % 9 === 6 ? null : id + 1,
      };
    }).filter((bay) => !full || (bay.id !== 0 && bay.id !== 51)),
  );
}

export const flowFrames = [
  { title: '1 · An der Palette aufnehmen', rack: 10, carried: 0, flight: 0, stand: 2 },
  { title: '1 · An der Palette aufnehmen', rack: 6, carried: 0, flight: 4, stand: 2 },
  { title: '2 · Zum Stand tragen', rack: 6, carried: 4, flight: 0, stand: 2 },
  { title: '3 · Auslage füllen', rack: 6, carried: 0, flight: 4, stand: 2 },
  { title: '3 · Auslage füllen', rack: 6, carried: 0, flight: 0, stand: 6 },
] as const;

export function flowFrame(time: number) {
  return flowFrames[time < 0.14 ? 0 : time < 0.29 ? 1 : time < 0.71 ? 2 : time < 0.86 ? 3 : 4];
}
