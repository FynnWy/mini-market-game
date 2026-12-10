import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const color = {
  ink: 0x203e43,
  teal: 0x2d6871,
  aqua: 0x57999a,
  mint: 0x8db6a0,
  plaster: 0xe7d6b7,
  trim: 0xffe6ba,
  brick: 0xad654a,
  brass: 0xefa85a,
  red: 0xf45239,
  redDark: 0xc53531,
  leaf: 0x3c7c40,
  grass: 0x9eb887,
  wood: 0xcf9358,
  woodLight: 0xedb677,
  woodDark: 0x8b5236,
  concrete: 0xb9b6aa,
  asphalt: 0x5c676a,
  chalk: 0xf8ebd1,
  oven: 0x405252,
  steel: 0x9ca9a2,
  black: 0x273b3a,
  cash: 0x5ebd7b,
};

const geometry = {
  box: new T.BoxGeometry(1, 1, 1),
  soft: new RoundedBoxGeometry(1, 1, 1, 1, 0.12),
  ball: new T.SphereGeometry(0.5, 10, 7),
  leaf: new T.OctahedronGeometry(0.5),
  cylinder: new T.CylinderGeometry(0.5, 0.5, 1, 12),
};
const painted = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const matrix = new T.Matrix4();
const point = new T.Vector3();
const size = new T.Vector3();
const angles = new T.Euler();
const rotation = new T.Quaternion();

/** Bake the palette into each rigid group so additional colors don't add draw calls. */
export class Pieces {
  private readonly parts: T.BufferGeometry[] = [];
  add(
    shape: keyof typeof geometry,
    hex: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    matrix.compose(
      point.set(x, y, z),
      rotation.setFromEuler(angles.set(rx, ry, rz)),
      size.set(w, h, d),
    );
    const source = geometry[shape];
    const part = (source.index ? source.toNonIndexed() : source.clone()).applyMatrix4(matrix);
    const c = new T.Color(hex);
    const colors = new Float32Array(part.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    part.setAttribute('color', new T.BufferAttribute(colors, 3));
    this.parts.push(part);
  }
  box(hex: number, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    this.add('box', hex, x, y, z, w, h, d, 0, ry);
  }
  soft(
    hex: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.add('soft', hex, x, y, z, w, h, d, rx, ry, rz);
  }
  ball(hex: number, x: number, y: number, z: number, w: number, h: number, d: number, rz = 0) {
    this.add('ball', hex, x, y, z, w, h, d, 0, 0, rz);
  }
  commit(root = new T.Group()) {
    if (this.parts.length) {
      root.add(new T.Mesh(mergeGeometries(this.parts), painted));
      for (const part of this.parts) part.dispose();
      this.parts.length = 0;
    }
    return root;
  }
}

const signCache = new Map<string, T.CanvasTexture>();
export function sign(
  parent: T.Object3D,
  message: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  background = '#274e53',
  foreground = '#fff1d2',
  ry = 0,
) {
  const key = `${message}|${background}|${foreground}`;
  let texture = signCache.get(key);
  if (!texture) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 512, 128);
    ctx.font = '800 61px Outfit, system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = foreground;
    ctx.fillText(message, 256, 65, 461);
    texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    signCache.set(key, texture);
  }
  const mesh = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide }),
  );
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  parent.add(mesh);
}

let shadowTexture: T.CanvasTexture | undefined;
export const shadowMaterial = () => {
  if (!shadowTexture) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const blur = ctx.createRadialGradient(32, 32, 5, 32, 32, 31);
    blur.addColorStop(0, 'rgba(39,44,32,.37)');
    blur.addColorStop(0.52, 'rgba(39,44,32,.23)');
    blur.addColorStop(1, 'rgba(39,44,32,0)');
    ctx.fillStyle = blur;
    ctx.fillRect(0, 0, 64, 64);
    shadowTexture = new T.CanvasTexture(canvas);
  }
  return new T.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
};
const shadowGeo = new T.PlaneGeometry(1, 1);
let shade: T.MeshBasicMaterial | undefined;
export function shadow(parent: T.Object3D, x: number, z: number, w: number, d: number) {
  const blob = new T.Mesh(shadowGeo, (shade ??= shadowMaterial()));
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(x, 0.012, z);
  blob.scale.set(w, d, 1);
  parent.add(blob);
  return blob;
}

export function tomato(p: Pieces, x: number, y: number, z: number, s: number, variant = 0) {
  p.ball([color.red, color.redDark, 0xe8422e][variant % 3], x, y, z, s, s * 0.83, s);
  for (let i = 0; i < 5; i++) {
    const heading = (i * 2 * Math.PI) / 5 + variant * 0.5;
    p.add(
      'leaf',
      color.leaf,
      x + Math.sin(heading) * s * 0.09,
      y + s * 0.398,
      z + Math.cos(heading) * s * 0.09,
      s * 0.13,
      s * 0.07,
      s * 0.25,
      0.19,
      heading,
    );
  }
  p.box(0x567c38, x, y + s * 0.45, z, s * 0.07, s * 0.11, s * 0.07);
}
export function loaf(p: Pieces, x: number, y: number, z: number, s: number, ry = 0, toast = 0) {
  const c = [0xcc833c, 0xe1a34b, 0xb46a32][toast % 3];
  const width = toast % 3 === 0 ? 0.83 : 0.73;
  const length = toast % 3 === 0 ? 1.17 : 1.35;
  p.soft(c, x, y - s * 0.064, z, s * width, s * 0.29, s * length, 0, ry);
  p.add('ball', c, x, y + s * 0.016, z, s * (width + 0.055), s * 0.52, s * (length + 0.045), 0, ry);
  for (let i = -1; i < 2; i++) {
    const t = i * s * 0.28;
    p.box(
      0xf6c783,
      x + Math.sin(ry) * t,
      y + s * (i === 0 ? 0.266 : 0.248),
      z + Math.cos(ry) * t,
      s * 0.52,
      s * 0.03,
      s * 0.06,
      ry + 0.28,
    );
  }
}
export function note(
  p: Pieces,
  x: number,
  y: number,
  z: number,
  s: number,
  bundle = false,
  tier = 0,
) {
  const [base, face] = [
    [0x387e56, 0x9ad997],
    [0x347eb2, 0x8dd3ec],
    [0x784cba, 0xcaa7eb],
    [0xc29032, 0xffd66b],
  ][tier];
  p.soft(bundle ? base : 0x57ae74, x, y, z, s, bundle ? s * 0.2 : s * 0.04, s * 0.66);
  p.soft(face, x, y + (bundle ? 0.102 : 0.021) * s, z, s * 0.84, s * 0.014, s * 0.52);
  if (bundle) p.box(0xf7df99, x, y + s * 0.112, z, s * 0.27, s * 0.018, s * 0.67);
  else p.ball(0x3d9461, x, y + s * 0.031, z, s * 0.22, s * 0.015, s * 0.16);
}

function paving(p: Pieces) {
  p.box(color.grass, 0, -0.3, 1, 39, 0.33, 39);
  p.box(0xc9c3aa, 0, -0.1, 0.4, 11.1, 0.16, 10.8);
  p.box(color.asphalt, 0, -0.158, 7.4, 14, 0.12, 4.7);
  p.box(0x6a7472, 0, -0.16, 10.3, 39, 0.09, 1.6);
  p.box(0xb7bca4, 0, -0.11, 4.8, 12, 0.17, 0.98);
  for (let i = -4; i <= 4; i++) {
    const x = i * 1.5;
    p.box(color.chalk, x, -0.09, 7.05, 0.046, 0.01, 2.1);
    if (i === 4) continue;
    p.box(0x9f9e89, x + 0.75, -0.08, 5.86, 1.27, 0.09, 0.19);
  }
  for (let i = 0; i < 7; i++) p.box(0xf4eee2, -0.92 + i * 0.3, -0.089, 8.18, 0.17, 0.013, 1.54);
  for (let i = -3; i <= 3; i++) p.box(0xc1b48c, i * 2.7, -0.107, 9.91, 0.73, 0.01, 0.036);
  for (let x = -5; x <= 5; x++) p.box(0xd0ceba, x, -0.072, 4.79, 0.96, 0.04, 0.84);
  for (const [x, z] of [
    [-5.8, -3.3],
    [5.75, -3.1],
    [-5.8, 2.65],
    [5.7, 3.8],
    [-6.3, 5.36],
    [6.4, 5.36],
    [-5, -6.8],
    [5.2, -6.9],
  ]) {
    p.box(0xa19770, x, -0.05, z, 1.1, 0.13, 0.86);
    p.box(0x6c6546, x, 0.025, z, 0.91, 0.08, 0.7);
    p.box(0x786040, x, 0.45, z, 0.17, 0.85, 0.17);
    p.ball(0x547952, x, 0.99, z, 0.95, 1.23, 0.89);
    p.ball(0x72954f, x - 0.26, 0.91, z + 0.03, 0.68, 0.78, 0.7);
    p.ball(0x82a85d, x + 0.23, 1.16, z + 0.13, 0.59, 0.79, 0.6);
  }
  // The roofless façade is anchored in a continuous sidewalk and marked parking bays.
  for (const [x, z, hex] of [
    [-3.77, 6.82, 0x569ca6],
    [3.75, 6.91, 0xdf8a55],
    [5.23, 7.1, 0x97aaa1],
  ])
    car(p, x, z, hex);
}

function car(p: Pieces, x: number, z: number, hex: number) {
  p.soft(0x3d4849, x, -0.096, z, 1.1, 0.035, 1.86);
  p.soft(hex, x, 0.17, z, 1.02, 0.37, 1.69);
  p.soft(hex, x, 0.39, z - 0.07, 0.82, 0.39, 0.87);
  p.soft(0x97c6c7, x, 0.43, z + 0.36, 0.72, 0.24, 0.13, -0.37);
  p.soft(0x36525d, x, 0.43, z - 0.49, 0.7, 0.23, 0.13, 0.34);
  for (const side of [-1, 1]) {
    p.soft(0x36525d, x + side * 0.41, 0.43, z - 0.055, 0.02, 0.22, 0.66);
    p.box(0xc8d4c8, x + side * 0.336, 0.2, z + 0.82, 0.18, 0.09, 0.035);
    p.box(0xa94636, x + side * 0.336, 0.2, z - 0.82, 0.18, 0.09, 0.035);
    for (const axle of [-0.54, 0.54]) {
      p.add(
        'cylinder',
        0x222e30,
        x + side * 0.5,
        0.06,
        z + axle,
        0.31,
        0.12,
        0.31,
        0,
        0,
        Math.PI / 2,
      );
      p.add(
        'cylinder',
        0xb7bcb8,
        x + side * 0.568,
        0.06,
        z + axle,
        0.14,
        0.012,
        0.14,
        0,
        0,
        Math.PI / 2,
      );
    }
  }
  p.box(0xe9e0ca, x, 0.12, z + 0.858, 0.23, 0.09, 0.013);
}

function building(p: Pieces, root: T.Group, developed: boolean) {
  p.box(color.plaster, 0, -0.12, 0, 10.2, 0.24, 8.96);
  for (let iz = -4; iz <= 4; iz++)
    for (let ix = -5; ix < 5; ix++) {
      const warehouse = iz < -2 && ix < 1;
      p.box(
        warehouse ? ((iz + ix) % 2 ? 0xa9aea0 : 0xb9baab) : (iz + ix) % 2 ? 0xe1d2b5 : 0xeddec0,
        ix + 0.5,
        -0.016,
        iz,
        0.987,
        0.032,
        0.987,
      );
    }
  const back = -4.5;
  p.box(color.brick, 0, 0.24, back, 10.22, 0.48, 0.27);
  p.box(color.plaster, 0, 1.06, back, 10.22, 1.23, 0.25);
  p.box(color.ink, 0, 1.72, back, 10.39, 0.15, 0.37);
  p.box(color.brick, -5.07, 0.23, 0, 0.23, 0.46, 9.16);
  p.box(color.plaster, -5.07, 0.94, -0.58, 0.22, 1.3, 7.92);
  p.box(color.ink, -5.07, 1.62, -0.54, 0.35, 0.15, 8.02);
  p.box(color.brick, 5.07, 0.23, 0, 0.24, 0.46, 9.02);
  p.box(color.ink, 5.07, 0.48, 0, 0.33, 0.13, 9.1);
  for (const x of [-4.94, -2.5, 0, 2.5, 4.94]) {
    p.box(color.brick, x, 0.89, back + 0.16, 0.23, 1.58, 0.26);
    p.box(color.trim, x, 1.53, back + 0.17, 0.3, 0.15, 0.28);
  }
  for (const z of [-3.62, -1.7, 0.3, 2.26]) {
    p.box(color.ink, -4.929, 1.055, z, 0.053, 0.91, 1.48);
    p.box(0x8ab2aa, -4.895, 1.05, z, 0.021, 0.73, 1.27);
    p.box(0xbccdba, -4.88, 1.18, z - 0.27, 0.018, 0.35, 0.56);
    p.box(color.ink, -4.87, 1.08, z, 0.013, 0.78, 0.06);
    p.box(color.trim, -4.865, 0.61, z, 0.12, 0.075, 1.51);
  }
  // The front glazing is intentionally low at the cutaway edges for the phone camera.
  for (const x of [-3.66, 3.68]) {
    p.box(color.brick, x, 0.2, 4.48, 2.63, 0.4, 0.25);
    p.box(color.ink, x, 0.93, 4.48, 2.62, 0.12, 0.22);
    for (let i = -1; i <= 1; i++) {
      p.box(color.teal, x + i * 0.81, 0.7, 4.48, 0.065, 0.51, 0.17);
      p.box(0x82a9a0, x + i * 0.81 + 0.33, 0.63, 4.46, 0.65, 0.41, 0.035);
      p.box(0xb2c0a9, x + i * 0.81 + 0.21, 0.76, 4.48, 0.23, 0.09, 0.016);
    }
    p.box(color.trim, x, 0.42, 4.54, 2.63, 0.075, 0.32);
  }
  for (const x of [-1.23, 1.23]) {
    p.box(color.brick, x, 1.0, 4.51, 0.27, 2, 0.34);
    p.box(color.trim, x, 0.17, 4.53, 0.39, 0.35, 0.44);
    p.box(color.ink, x, 1.71, 4.62, 0.31, 0.16, 0.46);
  }
  p.box(color.ink, 0, 1.98, 4.55, 2.86, 0.52, 0.36);
  p.box(color.trim, 0, 1.71, 4.61, 2.95, 0.11, 0.44);
  for (let i = -4; i <= 4; i++) {
    const awning = i % 2 === 0 ? 0xc76645 : 0xffe5b4;
    p.add('box', awning, i * 0.324, 1.63, 4.96, 0.325, 0.061, 0.9, 0.2);
    p.box(awning, i * 0.324, 1.52, 5.39, 0.325, 0.15, 0.055);
  }
  p.box(0x4c7776, 0, 0.009, 4.12, 1.95, 0.026, 0.64);
  for (let i = -3; i <= 3; i++) p.box(0x71928b, i * 0.22, 0.025, 4.12, 0.025, 0.004, 0.52);
  sign(root, 'MINI MARKET', 0, 1.98, 4.741, 2.55, 0.4, '#203e43', '#ffebc0');
  sign(root, 'WARENANNAHME', -2.85, 1.3, -4.343, 2.52, 0.3, '#576963', '#ffebc0');
  if (developed) sign(root, 'OFENFRISCH', 3.24, 1.24, -4.347, 2.6, 0.32, '#995737', '#ffebc0');
}

function boxCrate(p: Pieces, x: number, y: number, z: number, w: number, d: number) {
  p.soft(color.woodDark, x, y, z, w, 0.16, d);
  p.box(color.wood, x, y + 0.095, z - d / 2, w, 0.17, 0.085);
  p.box(color.woodLight, x, y + 0.095, z + d / 2, w, 0.17, 0.08);
  for (const side of [-1, 1]) p.box(color.wood, x + (side * w) / 2, y + 0.09, z, 0.075, 0.16, d);
}

export const palletPoint = { x: -1.6, z: -3.24 };
export const producePoint = { x: -2.75, z: -0.05 };
export const bakeryPoint = { x: 2.79, z: -1.25 };
export const beltPoint = { x: 2.52, z: 2.12 };
export const cashPoint = { x: 3.19, z: 2.97 };
export const pickPoint = { x: -1.48, z: -2.3 };
export const stockPoint = { x: -1.06, z: -0.2 };
export const collectPoint = { x: 4.05, z: 3.42 };

function warehouse(p: Pieces) {
  for (const x of [-4.52, -3.75, -2.98]) {
    p.box(color.mint, x, 0.16, -3.96, 0.72, 0.13, 0.65);
    p.box(color.mint, x, 0.67, -3.96, 0.72, 0.09, 0.65);
    p.box(color.mint, x, 1.1, -3.96, 0.72, 0.09, 0.65);
    for (const side of [-1, 1]) p.box(color.oven, x + 0.35 * side, 0.56, -3.96, 0.045, 1.13, 0.7);
    for (const [dy, dz] of [
      [0.25, 0.04],
      [0.74, -0.08],
    ]) {
      p.soft(color.wood, x, dy + 0.09, -3.98 + dz, 0.47, 0.23, 0.42);
      p.box(0xead8ae, x, dy + 0.11, -3.75 + dz, 0.22, 0.095, 0.013);
    }
  }
  const { x, z } = palletPoint;
  for (const offset of [-0.38, -0.2, 0, 0.2, 0.38])
    p.box(color.wood, x, 0.071, z + offset, 1.06, 0.105, 0.15);
  for (const offset of [-0.33, 0.33]) p.box(color.woodDark, x + offset, 0.045, z, 0.1, 0.08, 0.95);
  boxCrate(p, x, 0.19, z, 1.05, 0.89);
  for (let i = 0; i < 7; i++) {
    p.box(color.brass, -2.7 + i * 0.35, 0.011, -2.86, 0.22, 0.012, 0.06);
    p.box(color.brass, -2.7 + i * 0.35, 0.011, -3.63, 0.22, 0.012, 0.06);
  }
  p.box(color.woodDark, -3.75, 0.13, -3.29, 0.82, 0.19, 0.59);
  p.box(color.wood, -3.75, 0.34, -3.29, 0.71, 0.26, 0.54);
  p.box(0xf2d6a5, -3.75, 0.47, -3.3, 0.16, 0.012, 0.54);
}

function produce(p: Pieces, root: T.Group, developed: boolean) {
  const { x, z } = producePoint;
  p.soft(color.ink, x, 0.11, z, 2.68, 0.22, 1.52);
  p.soft(developed ? 0x346b61 : color.teal, x, 0.41, z, 2.68, 0.63, 1.48);
  p.box(color.woodLight, x, 0.57, z + 0.75, 2.66, 0.08, 0.085);
  p.box(color.trim, x, 0.15, z + 0.76, 2.59, 0.08, 0.05);
  for (const offset of [-0.88, 0.88]) {
    p.box(0x285e57, x + offset, 0.355, z + 0.747, 0.76, 0.28, 0.033);
    for (let i = -4; i <= 4; i++)
      p.box(0x52847a, x + offset + i * 0.074, 0.355, z + 0.767, 0.034, 0.24, 0.015);
  }
  for (let i = -1; i <= 1; i++) {
    const at = x + i * 0.8;
    p.soft(color.woodDark, at, 0.77, z, 0.79, 0.17, 1.26, -0.19);
    p.soft(color.wood, at, 0.78, z + 0.56, 0.79, 0.19, 0.075);
    p.box(color.woodLight, at, 0.849, z + 0.608, 0.76, 0.037, 0.044);
    p.soft(color.woodLight, at, 0.98, z - 0.54, 0.79, 0.18, 0.09);
    for (const side of [-1, 1])
      p.soft(color.wood, at + side * 0.375, 0.87, z, 0.064, 0.11, 1.12, -0.19);
  }
  for (const offset of [-0.92, 0.88]) {
    boxCrate(p, x + offset, 0.23, z + 0.99, 0.65, 0.47);
    for (let i = 0; i < 4; i++) {
      p.box(color.woodDark, x + offset - 0.23 + i * 0.15, 0.275, z + 1, 0.055, 0.018, 0.37);
    }
  }
  if (developed) {
    for (const offset of [-1.25, 1.25]) {
      p.box(color.ink, x + offset, 0.94, z - 0.58, 0.075, 1.87, 0.105);
      p.box(color.teal, x + offset, 1.72, z - 0.42, 0.075, 0.1, 0.48);
    }
    p.soft(color.teal, x, 1.72, z - 0.37, 2.65, 0.15, 0.48, 0.17);
    p.box(color.trim, x, 1.66, z - 0.12, 2.62, 0.063, 0.05);
    p.soft(color.woodLight, x, 1.25, z - 0.57, 2.5, 0.09, 0.49, -0.12);
    for (const offset of [-0.8, 0, 0.8]) {
      p.box(color.woodDark, x + offset, 1.29, z - 0.71, 0.77, 0.1, 0.059);
      p.box(color.wood, x + offset, 1.27, z - 0.34, 0.77, 0.085, 0.05);
    }
  }
  // Scale and wrapping surface sit on the side of the display, inside its original footprint.
  p.soft(color.woodLight, x + 1.1, 0.94, z - 0.54, 0.43, 0.073, 0.41);
  p.soft(color.steel, x + 1.1, 1.035, z - 0.54, 0.29, 0.11, 0.28);
  p.box(color.ink, x + 1.1, 1.041, z - 0.396, 0.16, 0.048, 0.018);
  p.box(0xa6cdb1, x + 1.1, 1.043, z - 0.385, 0.105, 0.028, 0.01);
  p.soft(0xc8d1c5, x + 1.1, 1.107, z - 0.56, 0.32, 0.032, 0.31);
  sign(root, 'FRISCHE', x, 0.48, z + 0.751, 0.94, 0.24, '#2d6871', '#fff0d0');
}

function bakery(p: Pieces, root: T.Group, developed: boolean) {
  const { x, z } = bakeryPoint;
  p.soft(color.woodDark, x, 0.1, z, 2.62, 0.2, 1.44);
  p.soft(color.wood, x, 0.4, z, 2.58, 0.59, 1.37);
  for (const offset of [-0.85, 0, 0.85]) {
    p.soft(0xa56947, x + offset, 0.38, z + 0.686, 0.77, 0.39, 0.031);
    p.box(color.woodLight, x + offset, 0.47, z + 0.705, 0.21, 0.032, 0.027);
  }
  p.box(color.woodLight, x, 0.65, z, 2.71, 0.13, 1.51);
  p.box(color.woodDark, x, 0.3, z + 0.704, 2.48, 0.05, 0.017);
  for (let i = -1; i <= 1; i++) {
    const cx = x + i * 0.82;
    boxCrate(p, cx, 0.77, z + 0.02, 0.75, 1.07);
    p.box(color.trim, cx, 0.788, z + 0.02, 0.61, 0.018, 0.96);
    for (let j = -4; j <= 4; j++)
      p.box(color.woodLight, cx + j * 0.076, 0.882, z + 0.555, 0.025, 0.13, 0.025);
  }
  p.box(color.woodDark, x, 0.9, z - 0.6, 2.62, 0.35, 0.1);
  if (developed) {
    for (const at of [x - 1.32, x + 0.52])
      p.box(color.woodDark, at, 0.83, z - 1.96, 0.17, 1.62, 0.56);
    for (const y of [0.6, 1.02, 1.42]) {
      p.box(color.woodLight, x - 0.4, y, z - 1.96, 1.88, 0.105, 0.57);
      p.box(color.woodDark, x - 0.4, y + 0.12, z - 2.22, 1.88, 0.18, 0.07);
    }
    p.soft(color.steel, x - 0.41, 0.38, z - 1.98, 1.72, 0.43, 0.48);
    for (const offset of [-0.92, 0.07]) {
      p.box(color.oven, x + offset, 0.39, z - 1.735, 0.62, 0.24, 0.018);
      p.box(color.steel, x + offset, 0.47, z - 1.717, 0.31, 0.032, 0.028);
    }
    p.soft(color.wood, x + 1.42, 0.51, z - 0.22, 0.61, 0.9, 1.44);
    boxCrate(p, x + 1.42, 1.02, z - 0.22, 0.52, 0.96);
    const side = x + 1.42;
    p.box(color.woodDark, side, 1.04, z - 0.86, 0.62, 0.45, 0.16);
  }
  const ox = developed ? 4.05 : 3.24;
  p.soft(color.oven, ox, 0.94, z - 1.85, 1.18, 1.6, 0.91);
  p.box(color.steel, ox, 1.55, z - 1.368, 1.17, 0.23, 0.046);
  for (const y of [0.65, 1.14]) {
    p.soft(color.black, ox, y, z - 1.374, 0.92, 0.35, 0.064);
    p.soft(0x735640, ox, y - 0.04, z - 1.329, 0.74, 0.15, 0.036);
    p.soft(color.steel, ox, y - 0.2, z - 1.302, 0.78, 0.065, 0.052);
    p.box(0xffc576, ox - 0.39, y + 0.11, z - 1.327, 0.071, 0.037, 0.021);
    p.box(0xe4aa67, ox, y - 0.058, z - 1.309, 0.57, 0.024, 0.018);
    p.box(0xaab8a6, ox - 0.19, y + 0.031, z - 1.312, 0.29, 0.015, 0.015, 0.12);
  }
  for (let i = 0; i < 3; i++)
    p.ball(color.brass, ox - 0.27 + i * 0.24, 1.55, z - 1.331, 0.105, 0.105, 0.055);
  sign(root, 'BÄCKEREI', x, 0.51, z + 0.705, 1.28, 0.27, '#91573c', '#fff0d0');
}

function register(p: Pieces, root: T.Group) {
  const { x, z } = beltPoint;
  p.soft(color.ink, x, 0.11, z, 1.35, 0.2, 2.37);
  p.soft(color.teal, x, 0.38, z, 1.32, 0.68, 2.33);
  p.box(color.trim, x, 0.25, z + 1.18, 1.26, 0.072, 0.036);
  p.soft(color.steel, x, 0.73, z, 1.44, 0.14, 2.44);
  p.soft(color.black, x, 0.806, z - 0.39, 1.12, 0.09, 1.48);
  for (let i = 0; i < 12; i++) p.box(0x4f6161, x, 0.857, z - 1.04 + i * 0.12, 0.97, 0.014, 0.026);
  for (const s of [-1, 1]) p.box(color.ink, x + s * 0.586, 0.907, z - 0.39, 0.09, 0.17, 1.63);
  p.soft(color.ink, x, 0.875, z + 0.44, 0.96, 0.09, 0.36);
  p.box(0x86b9ae, x, 0.93, z + 0.42, 0.67, 0.013, 0.18);
  p.soft(color.steel, x, 0.88, z + 0.9, 1.16, 0.11, 0.43);
  p.soft(color.woodLight, x + 0.67, 0.875, z + 0.85, 0.41, 0.1, 0.59);
  for (const dz of [-0.28, 0.28])
    p.box(color.brass, x + 0.67, 0.965, z + 0.85 + dz, 0.41, 0.099, 0.037);
  p.box(color.brass, x + 0.87, 0.965, z + 0.85, 0.036, 0.099, 0.59);
  p.box(color.ink, x + 0.57, 1.07, z + 0.21, 0.05, 0.42, 0.05);
  p.soft(color.ink, x + 0.57, 1.28, z + 0.21, 0.43, 0.27, 0.11, -0.17);
  p.soft(0x8abd9d, x + 0.57, 1.3, z + 0.28, 0.35, 0.18, 0.025, -0.17);
  p.box(0x4b8f74, x + 0.565, 1.327, z + 0.299, 0.24, 0.038, 0.016);
  p.soft(color.ink, x - 0.55, 1.0, z + 0.61, 0.24, 0.102, 0.32, 0.21, 0.44);
  p.box(0xa1caba, x - 0.54, 1.062, z + 0.55, 0.12, 0.025, 0.09, 0.44);
  for (let i = 0; i < 3; i++)
    p.box(
      i === 2 ? color.brass : color.steel,
      x - 0.6 + i * 0.04,
      1.06,
      z + 0.64,
      0.027,
      0.016,
      0.035,
    );
  p.box(0xe2a85b, x + 0.01, 0.876, z - 0.62, 0.83, 0.032, 0.045);
  p.box(color.ink, x - 0.56, 1.0, z + 1.07, 0.045, 0.41, 0.052);
  sign(root, 'KASSE 01', x - 0.49, 1.12, z + 1.11, 0.63, 0.24, '#2d6871', '#f5e0b7');
  for (const [px, pz] of [
    [1.45, 0.5],
    [1.45, 2.76],
    [0.55, 0.5],
    [0.55, 2.76],
  ]) {
    p.add('cylinder', color.steel, px, 0.19, pz, 0.085, 0.38, 0.085);
    p.add('cylinder', color.teal, px, 0.405, pz, 0.12, 0.055, 0.12);
  }
  for (const x of [0.55, 1.45]) p.box(color.steel, x, 0.34, 1.63, 0.046, 0.066, 2.23);
}

export function createMarket(developed: boolean) {
  const root = new T.Group();
  for (const build of [
    paving,
    (p: Pieces) => building(p, root, developed),
    warehouse,
    (p: Pieces) => produce(p, root, developed),
    (p: Pieces) => bakery(p, root, developed),
    (p: Pieces) => register(p, root),
  ]) {
    const p = new Pieces();
    build(p);
    p.commit(root);
  }
  for (const [x, z, w, d] of [
    [0, 0, 11.8, 10.5],
    [-3.77, 6.82, 1.65, 2.3],
    [3.75, 6.91, 1.65, 2.3],
    [-2.75, -0.05, 3.18, 2.1],
    [2.79, -1.25, 3.0, 2.2],
    [2.52, 2.12, 1.7, 2.85],
    [-1.6, -3.24, 1.52, 1.15],
  ])
    shadow(root, x, z, w, d);
  return root;
}
