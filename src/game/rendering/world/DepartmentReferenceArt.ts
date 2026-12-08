import type { BufferGeometry } from 'three';
import type { ProductId } from '../../types';
import { Shapes } from './DepartmentStandArt';

export type ReferenceStand = 'bakery' | 'tomato';
export function referenceStand(product: ProductId): ReferenceStand | undefined {
  if (product === 'bread') return 'bakery';
  if (product === 'tomato') return 'tomato';
}

const oak = 0xab6739;
const burntOak = 0x633825;
const timber = 0xe6a45e;
const cream = 0xffdf9a;
const charcoal = 0x2a343a;
const nickel = 0xa2adb0;
const terracotta = 0xb34233;
const forest = 0x136b53;
const mint = 0x2db17a;
const linen = 0xf6e9bd;
const brass = 0xdfa751;

interface Basket {
  x: number;
  z: number;
  y: number;
  width: number;
  depth: number;
  tilt: number;
  slots: number;
}

const breadBaskets: readonly (readonly Basket[])[] = [
  [
    { x: -0.27, z: 0.19, y: 0.37, width: 0.47, depth: 0.32, tilt: 0.18, slots: 4 },
    { x: 0.27, z: 0.19, y: 0.37, width: 0.47, depth: 0.32, tilt: 0.18, slots: 4 },
  ],
  [
    { x: 0, z: 0.27, y: 0.33, width: 1.31, depth: 0.245, tilt: 0.16, slots: 4 },
    { x: -0.59, z: -0.03, y: 0.53, width: 0.31, depth: 0.36, tilt: 0.12, slots: 2 },
    { x: 0.59, z: -0.03, y: 0.53, width: 0.31, depth: 0.36, tilt: 0.12, slots: 2 },
  ],
  [
    { x: 0, z: 0.274, y: 0.34, width: 1.45, depth: 0.25, tilt: 0.19, slots: 3 },
    { x: -0.59, z: -0.027, y: 0.54, width: 0.34, depth: 0.38, tilt: 0.17, slots: 2 },
    { x: 0.59, z: -0.027, y: 0.54, width: 0.34, depth: 0.38, tilt: 0.17, slots: 2 },
    { x: 0, z: -0.295, y: 1.22, width: 0.52, depth: 0.2, tilt: 0.11, slots: 1 },
  ],
];

const tomatoBaskets: readonly (readonly Basket[])[] = [
  [
    { x: -0.26, z: 0.19, y: 0.35, width: 0.46, depth: 0.36, tilt: 0.35, slots: 4 },
    { x: 0.26, z: 0.19, y: 0.35, width: 0.46, depth: 0.36, tilt: 0.35, slots: 4 },
  ],
  [
    { x: -0.35, z: 0.255, y: 0.37, width: 0.61, depth: 0.28, tilt: 0.36, slots: 3 },
    { x: 0.29, z: 0.225, y: 0.46, width: 0.6, depth: 0.33, tilt: 0.36, slots: 3 },
    { x: -0.6, z: -0.061, y: 0.47, width: 0.31, depth: 0.31, tilt: 0.14, slots: 2 },
  ],
  [
    { x: -0.37, z: 0.254, y: 0.39, width: 0.69, depth: 0.29, tilt: 0.37, slots: 3 },
    { x: 0.37, z: 0.254, y: 0.39, width: 0.69, depth: 0.29, tilt: 0.37, slots: 3 },
    { x: 0.604, z: -0.061, y: 0.58, width: 0.29, depth: 0.31, tilt: 0.35, slots: 2 },
  ],
];

const tierOf = (stage: number) => (stage >= 10 ? 2 : stage >= 4 ? 1 : 0);
const basketsFor = (style: ReferenceStand, tier: number) =>
  (style === 'bakery' ? breadBaskets : tomatoBaskets)[tier];

export interface ProduceSpot {
  x: number;
  y: number;
  z: number;
  angle: number;
}

const productSlots: Record<ReferenceStand, ProduceSpot[][]> = { bakery: [], tomato: [] };
for (const style of ['bakery', 'tomato'] as const) {
  productSlots[style] = [0, 1, 2].map((tier) => {
    const baskets = basketsFor(style, tier);
    const slots: ProduceSpot[] = [];
    // Fill each part of the display in turn, even when only a few items are in stock.
    for (let index = 0; index < 4; index++)
      for (const { x, y, z, width, depth, tilt, slots: count } of baskets) {
        if (index >= count) continue;
        const front = depth / 2;
        const lateral =
          count === 4
            ? ((index % 2) - 0.5) * width * 0.44
            : count === 3
              ? (index - 1) * width * 0.29
              : 0;
        const row =
          count === 4
            ? index < 2
              ? front * 0.4
              : -front * 0.46
            : count === 2
              ? index
                ? -front * 0.42
                : front * 0.42
              : 0;
        slots.push({
          x: x + lateral,
          y: y + 0.069 - row * Math.sin(tilt),
          z: z + row,
          angle: count === 2 ? Math.PI / 2 : index % 2 ? -0.18 : 0.12,
        });
      }
    return slots;
  });
}
export const referenceProduceSpots = (style: ReferenceStand, stage: number) =>
  productSlots[style][tierOf(stage)];

/** Both the shelf and its rim slopes are made from the same tray dimensions. */
function basket(art: Shapes, b: Basket, barrel: number, rim: number, slats: boolean) {
  const { x, y, z, width, depth, tilt } = b;
  const frontZ = (depth / 2 - 0.017) * Math.cos(tilt);
  const fall = (depth / 2 - 0.017) * Math.sin(tilt);
  art.bevel(x, y - 0.055, z, width - 0.05, 0.13, depth - 0.05, barrel, tilt);
  art.bevel(x, y, z, width - 0.04, 0.035, depth - 0.027, barrel, tilt);
  art.bevel(x, y - fall + 0.011, z + frontZ, width, 0.083, 0.039, rim, tilt);
  art.bevel(x, y + fall + 0.015, z - frontZ, width, 0.081, 0.039, rim, tilt);
  for (const side of [-1, 1])
    art.bevel(x + side * (width / 2 - 0.019), y + 0.016, z, 0.038, 0.079, depth - 0.024, rim, tilt);
  if (slats)
    for (const n of [-0.29, 0.29])
      art.bevel(
        x + n * width,
        y - fall - 0.045,
        z + frontZ - 0.017,
        0.021,
        0.145,
        0.035,
        rim,
        tilt,
      );
}

function oven(art: Shapes, x: number, stacked: boolean, details: boolean) {
  const w = stacked ? 0.39 : 0.35;
  const metal = stacked ? charcoal : 0x4e5e67;
  const decks = stacked ? [0.46, 0.83, 1.2] : [0.57];
  const roof = decks.at(-1)! + 0.19;
  art.bevel(x, roof / 2, -0.305, w, roof, 0.23, metal);
  art.bevel(x, roof + 0.006, -0.305, w + 0.025, 0.063, 0.228, nickel);
  for (const y of decks) {
    art.bevel(x, y, -0.184, w - 0.039, 0.276, 0.039, nickel);
    art.bevel(x, y + 0.016, -0.158, w - 0.086, 0.163, 0.032, 0x413b36);
    art.bevel(x, y - 0.014, -0.137, w - 0.112, 0.087, 0.022, 0xe4823b);
    art.bevel(x, y - 0.08, -0.129, w - 0.09, 0.023, 0.042, brass);
    if (details) art.box(x + w * 0.34, y + 0.111, -0.157, 0.027, 0.022, 0.016, 0xf9bd57);
  }
  if (stacked) art.bevel(x, roof + 0.094, -0.31, 0.13, 0.13, 0.153, metal);
}

function bakery(art: Shapes, stage: number, lowPower: boolean) {
  const tier = tierOf(stage);
  const baseWidth = tier === 0 ? 1.05 : 1.43;
  art.bevel(0, 0.032, 0.05, baseWidth, 0.064, 0.68, burntOak);
  for (const b of basketsFor('bakery', tier)) {
    const side = b.width < 0.4;
    if (b.y < 1)
      art.bevel(
        b.x,
        b.y * 0.41,
        b.z + 0.013,
        b.width - 0.06,
        b.y * 0.81,
        b.depth - 0.057,
        side ? oak : timber,
        b.tilt * 0.23,
      );
    basket(art, b, side ? burntOak : oak, timber, !lowPower);
  }
  // Slim raised work mat lets the full seller silhouettes read above the counter.
  art.bevel(0, 0.098, -0.117, tier ? 0.93 : 0.88, 0.11, 0.43, 0xa46036);
  if (stage >= 2 && !tier) oven(art, 0.54, false, !lowPower);
  if (tier) {
    // Boards, a narrow workbench and an open walkway separate the sellers from the display.
    art.bevel(0, 0.464, 0.113, 0.83, 0.085, 0.092, burntOak);
    for (const x of [-0.31, -0.1, 0.1, 0.31]) art.bevel(x, 0.53, 0.115, 0.152, 0.042, 0.103, cream);
  }
  if (tier === 1) {
    oven(art, 0.54, false, !lowPower);
    art.bevel(-0.49, 0.475, -0.3, 0.43, 0.1, 0.205, timber);
    art.bevel(-0.47, 0.69, -0.326, 0.41, 0.082, 0.168, oak);
    art.box(-0.68, 0.41, -0.351, 0.045, 0.72, 0.047, burntOak);
  }
  if (tier === 2) {
    oven(art, -0.534, true, !lowPower);
    oven(art, 0.534, true, !lowPower);
    for (const x of [-0.283, 0.283]) art.bevel(x, 0.675, -0.368, 0.049, 1.35, 0.057, oak);
    art.bevel(0, 1.503, -0.314, 0.61, 0.12, 0.226, burntOak);
    art.bevel(0, 1.587, -0.309, 0.68, 0.073, 0.229, brass, 0.23);
    art.bevel(0, 1.499, -0.188, 0.46, 0.059, 0.033, timber);
  }
}

function tomato(art: Shapes, stage: number, lowPower: boolean) {
  const tier = tierOf(stage);
  art.bevel(0, 0.027, 0.055, tier ? 1.44 : 1.04, 0.054, 0.67, 0x225341);
  art.bevel(0, 0.089, -0.113, tier ? 0.92 : 0.84, 0.104, 0.38, forest);
  for (const b of basketsFor('tomato', tier)) {
    art.bevel(
      b.x,
      b.y * 0.4,
      b.z - 0.004,
      b.width - 0.072,
      b.y * 0.8,
      b.depth - 0.054,
      forest,
      0.13,
    );
    basket(art, b, 0x914831, tier ? 0xeea958 : timber, !lowPower);
    art.bevel(
      b.x,
      b.y - 0.176,
      Math.min(0.388, b.z + b.depth / 2 - 0.024),
      b.width - 0.083,
      0.082,
      0.028,
      tier ? mint : terracotta,
    );
  }
  if (!tier) {
    for (const x of [-0.62, 0.62]) art.bevel(x, 0.1, 0.101, 0.11, 0.2, 0.4, forest);
    if (stage >= 2) {
      // The first development turns the cart into a staffed stall with a raised prep bench.
      art.bevel(-0.54, 0.29, -0.302, 0.38, 0.49, 0.218, forest);
      art.bevel(-0.54, 0.571, -0.301, 0.405, 0.085, 0.238, timber);
      art.bevel(0.54, 0.351, -0.343, 0.34, 0.61, 0.135, forest);
      art.bevel(0.54, 0.676, -0.319, 0.35, 0.064, 0.178, terracotta);
    }
    return;
  }
  // Inset packing counter and deeply rimmed wooden storage boxes at the ends.
  art.bevel(0, 0.492, 0.109, 0.82, 0.089, 0.103, forest);
  for (const x of [-0.31, -0.1, 0.1, 0.31])
    art.bevel(x, 0.553, 0.112, 0.145, 0.034, 0.11, 0xd7e3b5);
  for (const side of [-1, 1]) {
    const x = side * 0.556;
    art.bevel(x, 0.228, -0.297, 0.34, 0.37, 0.24, forest);
    basket(
      art,
      { x, z: -0.304, y: 0.473, width: 0.355, depth: 0.218, tilt: -0.07, slots: 0 },
      burntOak,
      timber,
      !lowPower,
    );
  }
  const header = tier === 2 ? 1.57 : 1.29;
  for (const side of [-1, 1])
    art.bevel(side * 0.699, header / 2, -0.383, 0.055, header, 0.062, forest);
  art.bevel(0, header, -0.288, 1.5, 0.094, 0.233, forest, 0.28);
  if (tier === 2) {
    // Tall striped canopy sets a different silhouette from the two rear bakery ovens.
    for (const x of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6])
      art.bevel(
        x,
        header + 0.041,
        -0.236,
        0.201,
        0.047,
        0.343,
        Math.round(x * 5) % 2 === 0 ? linen : terracotta,
        0.47,
      );
    art.bevel(0, header - 0.078, -0.114, 0.88, 0.105, 0.079, forest);
    if (!lowPower)
      for (const x of [-0.55, 0.55])
        art.cylinder(x, header - 0.095, -0.141, 0.084, 0.055, 0xffd49a);
  } else {
    art.bevel(0, header - 0.09, -0.168, 0.72, 0.135, 0.06, terracotta);
  }
}

export function referenceFurniture(style: ReferenceStand, stage: number, lowPower: boolean) {
  const art = new Shapes(true, lowPower);
  if (style === 'bakery') bakery(art, stage, lowPower);
  else tomato(art, stage, lowPower);
  return art.finish();
}

const stockGeometry = new Map<string, BufferGeometry>();

/** One small display bundle per instance, colored and shaped specifically for its product. */
export const referenceBundleSize = (style: ReferenceStand) => (style === 'bakery' ? 2 : 3);

export function referenceProduceGeometry(style: ReferenceStand, single = false): BufferGeometry {
  const key = `${style}:${single}`;
  const prior = stockGeometry.get(key);
  if (prior) return prior;
  const art = new Shapes();
  if (style === 'bakery') {
    for (const [x, z] of single
      ? [[0, 0]]
      : [
          [-0.037, -0.026],
          [0.036, 0.026],
        ]) {
      art.round(x, -0.006, z, 0.15, 0.064, 0.063, 0x9b4926);
      art.round(x, 0.008, z, 0.146, 0.067, 0.065, z > 0 ? 0xe7a758 : 0xf5c277);
      for (const offset of [-0.034, 0.006, 0.043])
        art.bevel(x + offset, 0.037 - Math.abs(offset) * 0.18, z, 0.012, 0.009, 0.044, cream, 0.28);
    }
  } else {
    for (const [x, z, tone] of single
      ? [[0, 0, 0xe94431]]
      : [
          [-0.047, -0.029, 0xe94431],
          [0.046, -0.022, 0xe9502d],
          [0, 0.043, 0xc92223],
        ]) {
      art.round(x, 0.003, z, 0.101, 0.089, 0.096, tone);
      art.round(x, 0.035, z, 0.044, 0.019, 0.038, 0xf46037);
      art.cylinder(x, 0.052, z, 0.039, 0.008, 0x358a3b);
      art.cylinder(x, 0.059, z, 0.013, 0.019, forest);
    }
  }
  const geometry = art.finish();
  stockGeometry.set(key, geometry);
  return geometry;
}
