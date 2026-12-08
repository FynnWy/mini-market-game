import type { ProductId } from '../../types';
import type { ProduceSpot } from './DepartmentReferenceArt';
import { Shapes } from './DepartmentStandArt';

type OtherProduct = Exclude<ProductId, 'bread' | 'tomato'>;
type Display = 'crates' | 'counter' | 'chiller';

interface Finish {
  display: Display;
  shell: number;
  edge: number;
  counter: number;
  highlight: number;
  tilt: number;
}

const finishes: Record<OtherProduct, Finish> = {
  tomatoPaste: {
    display: 'counter',
    shell: 0x983e32,
    edge: 0x553532,
    counter: 0xe9b17c,
    highlight: 0xc13e36,
    tilt: 0.02,
  },
  egg: {
    display: 'crates',
    shell: 0x9c6636,
    edge: 0x684940,
    counter: 0xf2ce8b,
    highlight: 0xffc857,
    tilt: 0.13,
  },
  corn: {
    display: 'crates',
    shell: 0x507341,
    edge: 0x365235,
    counter: 0xd4ac62,
    highlight: 0xeaae39,
    tilt: 0.25,
  },
  grilledCorn: {
    display: 'counter',
    shell: 0x41494b,
    edge: 0x283435,
    counter: 0xe5a05c,
    highlight: 0xc85b3e,
    tilt: 0,
  },
  coffee: {
    display: 'crates',
    shell: 0x835641,
    edge: 0x514031,
    counter: 0xc99366,
    highlight: 0x32756d,
    tilt: 0.17,
  },
  groundCoffee: {
    display: 'counter',
    shell: 0x325957,
    edge: 0x263e42,
    counter: 0xd99863,
    highlight: 0x387c72,
    tilt: 0,
  },
  strawberry: {
    display: 'crates',
    shell: 0x934361,
    edge: 0x5d3451,
    counter: 0xe6a28d,
    highlight: 0xcf5477,
    tilt: 0.29,
  },
  jam: {
    display: 'counter',
    shell: 0x74405e,
    edge: 0x4c304a,
    counter: 0xdfa98b,
    highlight: 0xa94367,
    tilt: 0.05,
  },
  carrot: {
    display: 'crates',
    shell: 0x527856,
    edge: 0x36513f,
    counter: 0xe2b576,
    highlight: 0xdb7735,
    tilt: 0.34,
  },
  carrotJuice: {
    display: 'counter',
    shell: 0x487867,
    edge: 0x2d594d,
    counter: 0xffd891,
    highlight: 0xe58735,
    tilt: 0,
  },
  wheat: {
    display: 'crates',
    shell: 0x9b6240,
    edge: 0x6a483d,
    counter: 0xe7be73,
    highlight: 0xca8b4e,
    tilt: 0.12,
  },
  milk: {
    display: 'chiller',
    shell: 0x4e8499,
    edge: 0x365d74,
    counter: 0xc0e6ea,
    highlight: 0x72b7c8,
    tilt: 0,
  },
  cheese: {
    display: 'chiller',
    shell: 0x627fa1,
    edge: 0x3f5875,
    counter: 0xf4daa1,
    highlight: 0xf0b95b,
    tilt: 0.18,
  },
};

const metal = 0x8eabb0;
const iron = 0x36464c;
const light = 0xffe6bc;
const warmGlass = 0xad693d;

interface Bay {
  x: number;
  z: number;
  surface: number;
  width: number;
  depth: number;
  count: number;
}

const bays: ReadonlyArray<ReadonlyArray<Bay>> = [
  [
    { x: -0.275, z: 0.228, surface: 0.382, width: 0.498, depth: 0.33, count: 4 },
    { x: 0.275, z: 0.228, surface: 0.382, width: 0.498, depth: 0.33, count: 4 },
  ],
  [
    { x: 0.17, z: 0.259, surface: 0.37, width: 1.122, depth: 0.271, count: 6 },
    { x: -0.573, z: -0.059, surface: 0.56, width: 0.337, depth: 0.355, count: 2 },
  ],
  [
    { x: 0, z: 0.265, surface: 0.395, width: 1.464, depth: 0.268, count: 4 },
    { x: -0.573, z: -0.064, surface: 0.585, width: 0.337, depth: 0.36, count: 2 },
    { x: 0.573, z: -0.064, surface: 0.585, width: 0.337, depth: 0.36, count: 2 },
  ],
];

const tierOf = (stage: number) => (stage >= 10 ? 2 : stage >= 4 ? 1 : 0);

const spots = new Map<ProductId, ProduceSpot[][]>();

/** Shelf surfaces and product slots come from the same bays, including the sloped trays. */
export function familyProduceSpots(product: OtherProduct, stage: number): readonly ProduceSpot[] {
  let layouts = spots.get(product);
  if (!layouts) {
    const { tilt, display } = finishes[product];
    layouts = bays.map((tier) => {
      const arranged: ProduceSpot[] = [];
      for (let index = 0; index < 6; index++)
        for (const { x, z, surface, width, count } of tier) {
          if (index >= count) continue;
          const rows = count === 4 && width < 0.55 ? 2 : 1;
          const columns = count === 2 ? 1 : count / rows;
          const dx = columns === 1 ? 0 : ((index % columns) / (columns - 1) - 0.5) * (width - 0.2);
          const dz =
            count === 2
              ? index
                ? -0.09
                : 0.09
              : rows === 2
                ? index < columns
                  ? 0.076
                  : -0.076
                : 0;
          arranged.push({
            x: x + dx,
            y: surface + 0.038 - Math.sin(tilt) * dz,
            z: z + dz,
            angle: display === 'counter' ? 0 : count === 2 ? Math.PI / 2 : index % 2 ? -0.14 : 0.14,
          });
        }
      return arranged;
    });
    spots.set(product, layouts);
  }
  return layouts[tierOf(stage)];
}

function buildBay(art: Shapes, b: Bay, f: Finish, stage: number, lowPower: boolean) {
  const { x, z, surface, width, depth } = b;
  const frontZ = (depth / 2 - 0.024) * Math.cos(f.tilt);
  const fall = (depth / 2 - 0.024) * Math.sin(f.tilt);
  const closed = f.display !== 'crates';
  if (closed) {
    art.bevel(x, surface * 0.44, z, width - 0.04, surface * 0.82, depth - 0.05, f.shell);
    art.box(x, surface * 0.43, z + depth / 2 - 0.027, width - 0.106, 0.083, 0.025, f.edge);
    if (f.display === 'chiller')
      art.bevel(x, surface * 0.64, z + depth / 2 - 0.013, width - 0.094, 0.07, 0.026, f.highlight);
  } else {
    // Open trestles distinguish crates and their low stands from solid food counters.
    art.bevel(x, surface - 0.103, z, width - 0.025, 0.13, depth - 0.044, f.shell, f.tilt);
    for (const side of [-1, 1]) {
      art.bevel(
        x + side * (width / 2 - 0.051),
        surface * 0.36,
        z,
        0.067,
        surface * 0.67,
        depth * 0.71,
        f.edge,
      );
    }
    if (!lowPower) art.box(x, surface * 0.35, z - 0.062, width - 0.09, 0.047, 0.062, f.shell);
  }
  art.bevel(x, surface, z, width - 0.037, 0.055, depth - 0.037, f.counter, f.tilt);
  const rim = closed ? (f.display === 'chiller' ? metal : f.highlight) : f.highlight;
  const lip = f.display === 'chiller' ? 0.071 : closed ? 0.043 : 0.058;
  art.bevel(x, surface - fall + 0.021, z + frontZ, width, lip, 0.032, rim, f.tilt);
  art.bevel(x, surface + fall + 0.022, z - frontZ, width, lip, 0.032, rim, f.tilt);
  for (const side of [-1, 1])
    art.bevel(
      x + side * (width / 2 - 0.018),
      surface + 0.022,
      z,
      0.033,
      lip,
      depth - 0.032,
      rim,
      f.tilt,
    );
  if (stage >= 2 && !lowPower) {
    for (const side of [-1, 1])
      art.box(
        x + side * (width / 2 - 0.032),
        surface - fall - 0.033,
        z + frontZ,
        0.044,
        0.1,
        0.03,
        f.edge,
      );
  }
}

function cabinet(art: Shapes, x: number, height: number, f: Finish) {
  art.bevel(x, height / 2, -0.31, 0.33, height, 0.22, f.shell);
  art.bevel(x, height + 0.012, -0.31, 0.35, 0.057, 0.224, f.counter);
}

function cooler(art: Shapes, x: number, f: Finish, high: boolean, bottles: boolean) {
  const height = high ? 1.28 : 0.76;
  cabinet(art, x, height, f);
  art.bevel(x, height * 0.64, -0.193, 0.287, height * 0.55, 0.025, bottles ? 0xa4d9e3 : 0xdacfbb);
  for (const y of high ? [0.46, 0.72, 0.98] : [0.5])
    art.box(x, y, -0.171, 0.249, 0.025, 0.031, metal);
  art.box(x - 0.132, height * 0.66, -0.163, 0.019, 0.15, 0.025, light);
  art.box(x, height - 0.038, -0.194, 0.287, 0.038, 0.025, f.highlight);
}

function packingRack(art: Shapes, x: number, f: Finish, high: boolean) {
  const height = high ? 1.17 : 0.71;
  for (const dx of [-0.154, 0.154])
    art.bevel(x + dx, height / 2, -0.335, 0.044, height, 0.162, f.edge);
  for (const y of high ? [0.24, 0.6, 0.92, 1.15] : [0.24, 0.69]) {
    art.bevel(x, y, -0.302, 0.35, 0.053, 0.224, f.counter);
    art.box(x, y + 0.035, -0.206, 0.328, 0.039, 0.025, f.highlight);
  }
}

function cooktop(art: Shapes, x: number, f: Finish, high: boolean, grill: boolean) {
  cabinet(art, x, 0.54, f);
  art.bevel(x, 0.574, -0.31, 0.324, 0.053, 0.213, iron);
  if (grill) {
    for (const dx of [-0.12, -0.06, 0, 0.06, 0.12])
      art.box(x + dx, 0.605, -0.31, 0.018, 0.025, 0.174, metal);
    art.bevel(x, 0.675, -0.399, 0.326, 0.14, 0.068, iron);
    if (high) {
      for (const dx of [-0.137, 0.137]) art.box(x + dx, 0.905, -0.4, 0.051, 0.45, 0.048, iron);
      art.bevel(x, 1.165, -0.306, 0.38, 0.11, 0.227, metal, 0.12);
    }
  } else {
    art.cylinder(x, 0.699, -0.307, 0.206, 0.203, 0xc28350);
    art.cylinder(x, 0.811, -0.307, 0.226, 0.031, metal);
    art.cylinder(x, 0.837, -0.307, 0.057, 0.041, f.edge);
    for (const dx of [-0.12, 0.12]) art.box(x + dx, 0.736, -0.309, 0.066, 0.037, 0.088, iron);
    if (high) art.bevel(x, 1.14, -0.32, 0.365, 0.079, 0.22, f.highlight);
  }
}

function tool(art: Shapes, product: OtherProduct, f: Finish, x: number, high: boolean) {
  switch (product) {
    case 'milk':
    case 'cheese': {
      cooler(art, x, f, high, product === 'milk');
      return;
    }
    case 'grilledCorn':
    case 'jam': {
      cooktop(art, x, f, high, product === 'grilledCorn');
      return;
    }
    case 'groundCoffee':
    case 'carrotJuice': {
      const coffee = product === 'groundCoffee';
      cabinet(art, x, 0.54, f);
      art.bevel(x, 0.817, -0.351, 0.32, 0.5, 0.143, iron);
      art.bevel(x, 0.935, -0.271, 0.337, 0.205, 0.186, coffee ? metal : f.highlight);
      // A clearly visible coffee spout or tall mixing chamber.
      if (coffee) {
        art.bevel(x, 0.806, -0.174, 0.19, 0.034, 0.071, metal);
        art.cylinder(x, 0.762, -0.174, 0.044, 0.087, iron);
      } else {
        art.bevel(x, 0.91, -0.16, 0.096, 0.236, 0.079, 0xb7d8ba);
        art.box(x, 1.038, -0.157, 0.119, 0.028, 0.091, iron);
      }
      if (high) art.box(x, 1.14, -0.341, 0.267, 0.053, 0.151, f.counter);
      return;
    }
    case 'coffee':
    case 'wheat': {
      cabinet(art, x, 0.64, f);
      const coffee = product === 'coffee';
      const top = high ? 1.17 : 0.91;
      for (const dx of [-0.086, 0.086]) {
        art.cylinder(x + dx, top - 0.118, -0.308, 0.139, 0.243, coffee ? warmGlass : f.counter);
        art.cylinder(x + dx, top + 0.015, -0.308, 0.156, 0.038, f.highlight);
        art.box(x + dx, top - 0.184, -0.223, 0.044, 0.07, 0.046, iron);
      }
      return;
    }
    case 'egg':
    case 'tomatoPaste': {
      packingRack(art, x, f, high);
      if (product === 'egg') {
        // Shallow, empty egg-carton dividers read as packing equipment.
        for (const dx of [-0.095, 0, 0.095])
          art.box(x + dx, 0.737, -0.296, 0.028, 0.067, 0.141, light);
      } else {
        art.bevel(x, 0.53, -0.298, 0.233, 0.277, 0.189, f.highlight);
        art.box(x, 0.52, -0.187, 0.177, 0.127, 0.026, iron);
      }
      return;
    }
    default:
      // Produce sorting racks are deliberately empty; the live stock fills the front bays.
      packingRack(art, x, f, high);
      art.bevel(x, 0.47, -0.29, 0.318, 0.1, 0.176, f.highlight, 0.28);
      if (product === 'carrot') art.box(x, 0.5, -0.188, 0.27, 0.106, 0.022, f.edge);
  }
}

export function familyFurniture(product: OtherProduct, stage: number, lowPower: boolean) {
  const f = finishes[product];
  const tier = tierOf(stage);
  const art = new Shapes(true, lowPower);
  const width = tier ? 1.477 : 1.081;
  art.bevel(0, 0.026, 0.052, width, 0.052, tier ? 0.704 : 0.64, f.edge);
  art.bevel(0, 0.093, -0.107, tier ? 0.94 : 0.86, 0.106, 0.404, f.shell);
  for (const bay of bays[tier]) buildBay(art, bay, f, stage, lowPower);

  // The distinctive tool is visible from the first stage even on a compact counter.
  tool(art, product, f, 0.552, tier === 2);
  if (stage >= 2) art.bevel(-0.57, 0.21, -0.3, 0.32, 0.36, 0.23, f.edge);
  if (stage >= 3) art.bevel(-0.57, 0.427, -0.3, 0.339, 0.085, 0.24, f.counter);
  if (tier) {
    packingRack(art, -0.551, f, tier === 2);
    art.bevel(0, 0.474, 0.113, 0.79, 0.08, 0.101, f.edge);
    const boards = stage >= 6 ? [-0.31, -0.103, 0.103, 0.31] : [-0.2, 0.2];
    for (const x of boards) art.bevel(x, 0.537, 0.114, 0.147, 0.041, 0.107, f.counter);
  }
  if (stage >= 5) art.box(-0.551, 0.51, -0.2, 0.26, 0.033, 0.039, f.highlight);
  if (stage >= 7) {
    const top = tier === 2 ? 1.57 : 1.23;
    for (const x of [-0.697, 0.697]) art.bevel(x, top / 2, -0.377, 0.054, top, 0.061, f.edge);
    art.bevel(
      0,
      top,
      -0.303,
      1.417,
      0.102,
      f.display === 'crates' ? 0.2 : 0.183,
      f.highlight,
      f.display === 'crates' ? 0.2 : 0,
    );
    if (stage >= 8) art.bevel(0, top + 0.056, -0.292, 1.382, 0.039, 0.237, f.counter);
    if (stage >= 9 && !lowPower)
      for (const x of [-0.45, 0.45]) art.bevel(x, top - 0.074, -0.242, 0.15, 0.039, 0.087, light);
    if (tier === 2) {
      if (f.display === 'crates') {
        for (const x of [-0.54, -0.27, 0, 0.27, 0.54])
          art.bevel(
            x,
            top + 0.063,
            -0.229,
            0.27,
            0.044,
            0.316,
            Math.round(x / 0.27) % 2 ? f.highlight : light,
            0.44,
          );
      } else {
        // Professional cold and prepared-food counters have distinct low and tall tops.
        const cold = f.display === 'chiller';
        art.bevel(
          0,
          top + 0.073,
          -0.28,
          1.424,
          cold ? 0.063 : 0.125,
          0.283,
          cold ? metal : f.edge,
          cold ? 0.11 : 0,
        );
        art.bevel(0, top + 0.008, -0.141, 1.29, 0.072, 0.021, f.highlight);
      }
      art.bevel(0, 1.46, -0.156, 0.84, 0.102, 0.055, f.shell);
    } else {
      art.bevel(0, 1.12, -0.172, 0.76, 0.093, 0.051, f.edge);
    }
  }
  if (stage >= 11) art.bevel(0, 0.102, 0.391, width - 0.09, 0.063, 0.042, f.edge);
  if (stage >= 12) art.box(0, 1.57, -0.194, 0.81, 0.036, 0.034, light);
  if (stage >= 13 && !lowPower)
    for (const x of [-0.584, 0.584]) art.cylinder(x, 1.489, -0.144, 0.11, 0.04, light);
  if (stage >= 14)
    for (const x of [-0.705, 0.705]) art.bevel(x, 0.35, 0.399, 0.055, 0.229, 0.053, f.highlight);
  return art.finish();
}
