import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DepartmentId } from '../../data/departments';

interface Finish {
  body: number;
  trim: number;
  accent: number;
  worktop: number;
}

export const departmentFinishes: Record<DepartmentId, Finish> = {
  tomato: { body: 0x965336, trim: 0x6a382d, accent: 0xca473b, worktop: 0xf3cb8a },
  egg: { body: 0xe9b24d, trim: 0x865229, accent: 0xf9cd58, worktop: 0xffe6b7 },
  corn: { body: 0x829541, trim: 0x456843, accent: 0xe9bb3a, worktop: 0xe9cb92 },
  coffee: { body: 0x6b4438, trim: 0x382d30, accent: 0x388b84, worktop: 0xdab18b },
  berry: { body: 0x875478, trim: 0x4e385b, accent: 0xb24b76, worktop: 0xe1bcd2 },
  garden: { body: 0x729265, trim: 0x3e5947, accent: 0xd87e3b, worktop: 0xf2d6a3 },
  bakery: { body: 0xc48142, trim: 0x75483a, accent: 0xe49d51, worktop: 0xefbf81 },
  dairy: { body: 0x77a4b9, trim: 0x3d6682, accent: 0x519ab6, worktop: 0xe8f5f2 },
};

const cream = 0xffecd0;
const bronze = 0xd0a25e;
const steel = 0x849396;
const charcoal = 0x40393e;
const foam = 0xf4eee2;

const cube = new BoxGeometry(1, 1, 1);
const bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.1);
const cylinder = new CylinderGeometry(0.5, 0.5, 1, 10);
const sphere = new SphereGeometry(0.5, 10, 7);

/** The stand and every detail on it share one material and one draw call. */
export const departmentArtMaterial = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.77,
});

// The previous counter art fills a larger box than the layout's existing 156 × 88 shelf.
export const compactCounterX = (x: number) => x * 0.79;
export const compactCounterDepth = (z: number) => z * 0.52 + 0.163;

export class Shapes {
  constructor(
    private readonly contactShade = false,
    private readonly lowPower = false,
  ) {}

  private readonly pieces: BufferGeometry[] = [];
  private readonly transform = new Object3D();
  private readonly color = new Color();

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    this.add(cube, x, y, z, w, h, d, color);
  }

  bevel(x: number, y: number, z: number, w: number, h: number, d: number, color: number, tilt = 0) {
    this.add(this.lowPower ? cube : bevel, x, y, z, w, h, d, color, tilt);
  }

  round(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    this.add(sphere, x, y, z, w, h, d, color);
  }

  cylinder(x: number, y: number, z: number, w: number, h: number, color: number) {
    this.add(cylinder, x, y, z, w, h, w, color);
  }

  private add(
    primitive: BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tone: number,
    tilt = 0,
  ) {
    const part = primitive.index ? primitive.toNonIndexed() : primitive.clone();
    const transform = this.transform;
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.rotation.x = tilt;
    transform.updateMatrix();
    part.applyMatrix4(transform.matrix);
    part.deleteAttribute('uv');
    const { r, g, b } = this.color.setHex(tone);
    const positions = part.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      const shade = this.contactShade ? 0.74 + 0.26 * Math.min(1, positions.getY(i / 3) / 0.48) : 1;
      colors[i] = r * shade;
      colors[i + 1] = g * shade;
      colors[i + 2] = b * shade;
    }
    part.setAttribute('color', new Float32BufferAttribute(colors, 3));
    this.pieces.push(part);
  }

  finish(): BufferGeometry {
    const geometry = mergeGeometries(this.pieces)!;
    this.pieces.forEach((piece) => piece.dispose());
    return geometry;
  }
}

function tray(
  art: Shapes,
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  color: number,
  sides: boolean,
) {
  art.box(x, y, z, width, 0.045, depth, color);
  art.box(x, y + 0.044, z + depth / 2, width, 0.065, 0.028, color);
  if (!sides) return;
  for (const side of [-1, 1])
    art.box(x + side * (width / 2 - 0.016), y + 0.043, z, 0.032, 0.064, depth, color);
}

function equipment(art: Shapes, family: DepartmentId, finish: Finish, stage: number) {
  const x = 0.57;
  const z = -0.78;
  const tall = stage >= 6;
  switch (family) {
    case 'bakery':
      // Visible oven chamber, two trays and a copper pull.
      art.box(x, 0.53, z, 0.48, 0.86, 0.37, finish.trim);
      art.box(x, 0.81, z + 0.185, 0.4, 0.25, 0.034, charcoal);
      art.box(x, 0.78, z + 0.204, 0.29, 0.12, 0.026, 0xb85e3a);
      art.box(x, 0.71, z + 0.223, 0.31, 0.035, 0.035, bronze);
      if (tall) art.box(x, 1.025, z, 0.45, 0.12, 0.37, steel);
      break;
    case 'dairy':
      art.box(x, 0.59, z, 0.51, 1.02, 0.34, finish.trim);
      art.box(x, 0.72, z + 0.174, 0.44, 0.64, 0.032, 0xbbe8ef);
      art.box(x - 0.15, 0.73, z + 0.2, 0.025, 0.34, 0.03, foam);
      if (tall) art.box(x, 1.04, z + 0.19, 0.35, 0.04, 0.026, foam);
      break;
    case 'coffee':
      art.box(x, 0.445, z, 0.5, 0.64, 0.34, finish.trim);
      art.box(x, 0.92, z, 0.45, 0.29, 0.34, steel);
      art.box(x, 0.88, z + 0.179, 0.35, 0.12, 0.035, charcoal);
      for (const offset of [-0.105, 0.105]) {
        art.cylinder(x + offset, 0.805, z + 0.143, 0.085, 0.055, steel);
        art.cylinder(x + offset, 0.683, z + 0.1, 0.068, 0.103, cream);
      }
      if (tall) art.cylinder(x + 0.12, 1.14, z, 0.16, 0.16, 0xa36951);
      break;
    case 'egg':
      art.box(x, 0.53, z, 0.49, 0.86, 0.34, finish.trim);
      for (const y of [0.61, 0.87]) {
        tray(art, x, y, z + 0.015, 0.47, 0.34, cream, true);
        for (const offset of [-0.13, 0, 0.13])
          art.box(x + offset, y + 0.049, z + 0.008, 0.095, 0.061, 0.21, 0xcfa373);
      }
      if (tall) art.box(x, 1.025, z, 0.51, 0.065, 0.38, finish.accent);
      break;
    default:
      // Produce bays have a wooden or enamel packing bench with two reusable crates.
      art.box(x, 0.51, z, 0.48, 0.82, 0.35, finish.trim);
      tray(art, x, 0.73, z, 0.45, 0.34, finish.worktop, true);
      tray(art, x, 0.94, z, 0.49, 0.34, finish.accent, true);
      if (tall) art.box(x, 1.08, z - 0.115, 0.46, 0.22, 0.048, finish.worktop);
  }
}

/** Fixed counter origin. Extensions use the front display and the space behind the seller lane. */
export function createDepartmentFurniture(
  family: DepartmentId,
  stage: number,
  lowPower: boolean,
): BufferGeometry {
  const art = new Shapes();
  const finish = departmentFinishes[family];
  const wide = stage >= 4 ? 1.9 : 1.69;
  const half = wide / 2;
  const display = family === 'dairy' ? 0xb7e5ef : finish.trim;
  const apron = stage >= 10 ? finish.trim : finish.body;
  art.box(0, 0.075, 0.035, wide - 0.14, 0.15, 0.66, finish.trim);
  art.box(0, 0.3, 0.035, wide - 0.11, 0.41, 0.69, apron);
  art.box(0, 0.495, 0.046, wide, 0.101, 0.81, finish.worktop);
  art.box(0, 0.422, 0.443, wide - 0.068, 0.043, 0.033, finish.accent);
  art.box(0, 0.263, 0.389, wide - 0.23, 0.237, 0.048, finish.body);
  tray(art, 0, 0.557, 0.242, wide - 0.106, 0.38, display, !lowPower);
  if (family === 'egg' || family === 'bakery' || family === 'berry') {
    for (const x of [-0.32, 0, 0.32]) art.box(x, 0.592, 0.258, 0.028, 0.058, 0.33, display);
  } else if (family === 'dairy') {
    art.box(0, 0.636, 0.405, wide - 0.17, 0.092, 0.034, 0xa4d1df);
  } else {
    art.box(0, 0.594, 0.239, 0.034, 0.058, 0.33, display);
  }

  if (stage >= 2) {
    equipment(art, family, finish, stage);
    for (const side of [-1, 1])
      art.box(side * (half - 0.085), 0.348, 0.43, 0.09, 0.29, 0.089, finish.accent);
  }
  if (stage >= 2) {
    art.box(0, 0.662, -0.032, wide - 0.31, 0.26, 0.213, finish.body);
    tray(art, 0, 0.802, -0.063, wide - 0.264, 0.254, display, !lowPower);
  }
  if (stage >= 3)
    for (const x of [-0.58, 0.58]) art.box(x, 0.7, 0.06, 0.105, 0.2, 0.092, finish.accent);
  if (stage >= 4) {
    for (const x of [-0.65, 0.65]) art.box(x, 0.22, 0.423, 0.29, 0.164, 0.062, finish.trim);
  }
  if (stage >= 5) {
    // The second workstation makes the grown counter legible from either side.
    art.box(-0.56, 0.438, -0.78, 0.51, 0.71, 0.36, finish.trim);
    tray(art, -0.56, 0.807, -0.775, 0.53, 0.37, finish.worktop, !lowPower);
  }
  if (stage >= 6) art.box(-0.56, 0.59, -0.591, 0.42, 0.17, 0.037, finish.accent);
  if (stage >= 7) {
    for (const side of [-1, 1])
      art.box(side * (half - 0.09), 0.762, -0.95, 0.084, 1.42, 0.084, finish.trim);
    art.box(0, 1.443, -0.91, wide - 0.1, 0.145, 0.19, finish.accent);
  }
  if (stage >= 8) art.box(0, 1.518, -0.91, wide, 0.058, 0.32, finish.worktop);
  if (stage >= 9 && !lowPower) {
    for (const x of [-0.58, 0.58]) art.box(x, 1.431, -0.764, 0.21, 0.069, 0.11, cream);
  }
  if (stage >= 10) {
    art.box(0, 0.31, 0.419, wide - 0.23, 0.317, 0.026, finish.trim);
    // A tall storefront crown caps the growing backbar while leaving the sellers below it open.
    art.box(0, 1.58, -0.927, wide - 0.06, 0.115, 0.37, finish.trim);
    art.box(0, 1.656, -0.96, wide - 0.34, 0.061, 0.3, finish.worktop);
    art.box(0, 1.575, -0.723, wide - 0.38, 0.092, 0.042, finish.accent);
  }
  if (stage >= 11) art.box(0, 0.128, 0.406, wide - 0.2, 0.062, 0.04, bronze);
  if (stage >= 12) art.box(0, 1.448, -0.795, wide - 0.34, 0.064, 0.047, finish.worktop);
  if (stage >= 13 && !lowPower) {
    for (const x of [-0.8, 0.8]) art.cylinder(x, 1.667, -0.88, 0.105, 0.075, bronze);
  }
  if (stage >= 14) {
    for (const x of [-0.86, 0.86]) art.box(x, 0.36, 0.455, 0.075, 0.29, 0.059, bronze);
    art.box(0, 1.638, -0.721, wide - 0.075, 0.032, 0.028, bronze);
  }
  return art.finish().scale(compactCounterX(1), 1, 0.52).translate(0, 0, compactCounterDepth(0));
}

const sellerGeometries = new Map<string, BufferGeometry>();

/** One apron silhouette per paid seller. A serving pose reaches toward the customer. */
export function departmentSellerGeometry(
  family: DepartmentId,
  serving: boolean,
  tailoredUniform: boolean,
): BufferGeometry {
  const key = `${family}/${serving}/${tailoredUniform}`;
  const cached = sellerGeometries.get(key);
  if (cached) return cached;
  const mesh = new Shapes();
  const finish = departmentFinishes[family];
  const skin = 0xe5ac85;
  const sleeve = tailoredUniform ? 0xf7f0dc : 0xf7e4c5;
  const cap = tailoredUniform ? (family === 'bakery' ? 0xffdf8d : 0x167059) : finish.trim;
  for (const side of [-1, 1]) {
    const x = side * 0.058;
    mesh.box(x, 0.163, 0.002, 0.084, 0.26, 0.116, charcoal);
    mesh.box(x, 0.042, 0.036, 0.091, 0.071, 0.175, 0x433941);
    mesh.round(side * 0.125, 0.529, serving ? 0.075 : 0.01, 0.102, 0.18, 0.105, sleeve);
    mesh.round(
      side * 0.133,
      serving ? 0.562 : 0.43,
      serving ? 0.15 : 0.034,
      0.073,
      0.081,
      0.096,
      skin,
    );
  }
  mesh.round(0, 0.49, 0.012, 0.27, 0.405, 0.228, sleeve);
  mesh.box(0, 0.467, 0.116, 0.188, 0.294, 0.043, finish.accent);
  mesh.box(0.046, 0.44, 0.143, 0.06, 0.066, 0.01, finish.trim);
  mesh.round(0, 0.769, 0.025, 0.227, 0.237, 0.22, skin);
  mesh.round(0, 0.867, 0.018, 0.256, 0.13, 0.248, cap);
  mesh.box(0, 0.848, 0.115, 0.23, 0.025, 0.118, cap);
  mesh.box(-0.041, 0.78, 0.124, 0.018, 0.024, 0.013, charcoal);
  mesh.box(0.041, 0.78, 0.124, 0.018, 0.024, 0.013, charcoal);
  const geometry = mesh.finish();
  sellerGeometries.set(key, geometry);
  return geometry;
}
