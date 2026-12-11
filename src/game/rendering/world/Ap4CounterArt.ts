import type { Rect } from '../../data/worldLayout';
import type { ProductId, Vec2 } from '../../types';
import type { ProduceSpot } from './DepartmentReferenceArt';
import { Shapes } from './DepartmentStandArt';

type Presentation = 'produce' | 'baskets' | 'pantry' | 'warm' | 'cold';
type Finish = readonly [Presentation, body: number, face: number, liner: number];
const finishes: Record<ProductId, Finish> = {
  tomato: ['produce', 0x346b61, 0x54897a, 0x995d40],
  tomatoPaste: ['pantry', 0x904536, 0xbe6350, 0xe9b17c],
  egg: ['baskets', 0xa3693b, 0xcb9250, 0xc98d5a],
  corn: ['produce', 0x597c42, 0x749954, 0xb77944],
  grilledCorn: ['warm', 0x475254, 0x9f4f3d, 0x788681],
  coffee: ['baskets', 0x79503e, 0x9a6e53, 0xc99366],
  groundCoffee: ['pantry', 0x325957, 0x437a73, 0xc29161],
  strawberry: ['produce', 0x8c4a66, 0xb26986, 0xe6a28d],
  jam: ['pantry', 0x74405e, 0xa75579, 0xdfa98b],
  carrot: ['produce', 0x4e7755, 0x70a070, 0xba8856],
  carrotJuice: ['cold', 0x3e7367, 0x6da790, 0x9fc8bb],
  wheat: ['baskets', 0x9b6240, 0xb38450, 0xe7be73],
  bread: ['warm', 0x8a5236, 0x9b6240, 0xdba46a],
  milk: ['cold', 0x466e85, 0x6fa5ae, 0xc0e6ea],
  cheese: ['cold', 0x526d8a, 0x7797af, 0xcdc6a9],
};
const oak = 0xe8b573;
const cream = 0xffe6bc;
const steel = 0x9db0aa;

/** Furniture is local to the section envelope. The caller owns world placement. */
export function ap4CounterArt(
  product: ProductId,
  half: Vec2,
  stage: number,
  lowPower: boolean,
  oven?: Rect,
) {
  const [style, body, face, liner] = finishes[product];
  const w = half.x / 50;
  const d = half.y / 50;
  const shapes = new Shapes(true, lowPower);
  const box = (
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    tone: number,
  ) => shapes.box(x * w, y, z * d, width * w, height, depth * d, tone);
  const advanced = stage >= 4;
  const flagship = stage >= 10;
  const top = style === 'cold' ? 0.46 : 0.4;
  box(0, 0.083, 0.119, 0.97, 0.076, 0.69, 0x314d47);
  shapes.bevel(0, 0.22, d * 0.135, w * 0.95, 0.25, d * 0.65, body);
  box(0, 0.344, 0.124, 0.98, 0.052, 0.668, style === 'cold' ? steel : oak);
  for (const x of [-0.32, 0, 0.32]) {
    box(x, 0.225, 0.437, 0.286, 0.164, 0.034, face);
    box(x, 0.279, 0.458, 0.087, 0.016, 0.014, style === 'cold' ? steel : cream);
  }
  const spots: ProduceSpot[] = [];
  for (const x of [-0.306, 0, 0.306]) {
    const bayTop = style === 'produce' ? top + 0.018 : top;
    shapes.bevel(
      x * w,
      bayTop,
      0.132 * d,
      w * 0.286,
      0.044,
      d * 0.41,
      liner,
      style === 'produce' ? -0.13 : 0,
    );
    box(x, top + 0.043, 0.348, 0.29, 0.092, 0.04, style === 'cold' ? steel : oak);
    for (const side of [-1, 1]) box(x + side * 0.14, top + 0.052, 0.132, 0.023, 0.1, 0.45, body);
    for (const z of [0.222, 0.047])
      for (const dx of [-0.067, 0.067])
        spots.push({
          x: (x + dx) * w,
          y: top + (z < 0.1 && style === 'produce' ? 0.062 : 0.04),
          z: z * d,
          angle: product === 'bread' ? (dx > 0 ? 0.28 : -0.28) : 0,
        });
  }
  // The fully stocked pattern fills each bay evenly and keeps the open bays visibly empty.
  const ordered = Array.from(
    { length: 12 },
    (_, slot) => spots[(slot % 3) * 4 + Math.floor(slot / 3)],
  );
  if (style === 'cold') {
    box(0, 0.53, -0.105, 0.93, 0.26, 0.035, steel);
    box(0, 0.648, -0.09, 0.93, 0.036, 0.09, 0xc8e5e3);
    box(0, 0.47, 0.323, 0.91, 0.033, 0.045, 0x6595a3);
  } else if (style === 'warm') {
    box(0, 0.45, -0.19, 0.9, 0.16, 0.055, 0x4d5650);
    for (const x of [-0.306, 0, 0.306]) box(x, 0.51, -0.146, 0.24, 0.025, 0.06, cream);
  } else {
    box(0, 0.421, -0.22, 0.89, 0.054, 0.18, oak);
    box(0.345, 0.478, -0.21, 0.16, 0.076, 0.15, steel);
    box(0.345, 0.526, -0.21, 0.181, 0.032, 0.17, cream);
  }
  if (advanced) {
    const raised = flagship ? 0.73 : 0.63;
    for (const x of [-0.449, 0.449])
      box(x, (0.44 + raised) / 2, -0.24, 0.04, raised - 0.36, 0.043, body);
    box(0, raised - 0.023, -0.247, 0.88, 0.046, 0.225, style === 'cold' ? steel : oak);
    box(0, raised + 0.02, -0.351, 0.86, 0.062, 0.034, body);
    for (const index of [7, 8, 10, 11]) {
      const spot = ordered[index];
      spot.y = raised;
      spot.z = (-0.27 + (index % 2) * 0.075) * d;
    }
    if (flagship) {
      for (const x of [-0.44, 0.44]) box(x, 0.91, -0.32, 0.04, 0.39, 0.041, body);
      box(0, 1.1, -0.28, 0.91, 0.065, 0.18, face);
      box(0, 1.062, -0.184, 0.89, 0.023, 0.025, cream);
    }
  }
  if (oven) {
    const x = (oven.left + oven.right) / 200;
    const z = (oven.top + oven.bottom) / 200;
    const width = (oven.right - oven.left) / 100;
    const depth = (oven.bottom - oven.top) / 100;
    shapes.box(x, 0.43, z, width, 0.74, depth, 0x4b5955);
    shapes.box(x, 0.825, z, width * 0.97, 0.068, depth, steel);
    const front = z + depth / 2;
    for (const height of [0.34, 0.64]) {
      shapes.box(x, height, front - 0.02, width * 0.81, 0.235, 0.04, 0x302d28);
      shapes.box(x, height, front - 0.008, width * 0.68, 0.13, 0.015, 0xdb9049);
      shapes.box(x, height + 0.083, front - 0.011, width * 0.47, 0.026, 0.02, steel);
    }
    for (const offset of [-0.06, 0, 0.06])
      shapes.box(x + width * 0.37, 0.77 + offset, front - 0.015, 0.046, 0.021, 0.025, cream);
  }
  return { geometry: shapes.finish(), spots: ordered };
}
