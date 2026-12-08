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

const charcoal = 0x40393e;

const cube = new BoxGeometry(1, 1, 1);
const bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.1);
const cylinder = new CylinderGeometry(0.5, 0.5, 1, 10);
const sphere = new SphereGeometry(0.5, 10, 7);

/** The stand and every detail on it share one material and one draw call. */
export const departmentArtMaterial = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.77,
});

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

const sellerGeometries = new Map<string, BufferGeometry>();

/** One apron silhouette per paid seller. A serving pose reaches toward the customer. */
export function departmentSellerGeometry(family: DepartmentId, serving: boolean): BufferGeometry {
  const key = `${family}/${serving}`;
  const cached = sellerGeometries.get(key);
  if (cached) return cached;
  const mesh = new Shapes();
  const finish = departmentFinishes[family];
  const skin = 0xe5ac85;
  const sleeve = 0xf7f0dc;
  const cap = family === 'bakery' ? 0xffdf8d : family === 'tomato' ? 0x167059 : finish.accent;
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
