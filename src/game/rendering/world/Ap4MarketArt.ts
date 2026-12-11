import { Mesh, type Vector3 } from 'three';
import type { Rect } from '../../data/worldLayout';
import type { Vec2 } from '../../types';
import { departmentArtMaterial, Shapes } from './DepartmentStandArt';

export const ap4Material = {
  turf: 0x94b17e,
  limestone: 0xe9d9b8,
  grout: 0xd2c5a6,
  plaster: 0xe3cba4,
  clay: 0xa9644b,
  frame: 0x284f50,
  glass: 0x76a5a4,
  oak: 0xe8b573,
  road: 0x536064,
  concrete: 0xcac9b4,
};

const contains = (rect: Rect, x: number, y: number) =>
  x > rect.left && x < rect.right && y > rect.top && y < rect.bottom;

/** Window sizes derive from the open wall segments. Door gaps remain the engine's gaps. */
export function ap4Facade(
  walls: readonly Rect[],
  floor: readonly Rect[],
  locate: (point: Vec2) => Vector3,
): Mesh[] {
  const axes = [new Shapes(), new Shapes()];
  const activeAxes = [false, false];
  const c = ap4Material;
  for (const rect of walls) {
    const horizontal = rect.right - rect.left > rect.bottom - rect.top;
    const x = (rect.right + rect.left) / 2;
    const y = (rect.bottom + rect.top) / 2;
    const point = locate({ x, y });
    const length = (horizontal ? rect.right - rect.left : rect.bottom - rect.top) / 100;
    const depth = (horizontal ? rect.bottom - rect.top : rect.right - rect.left) / 100;
    if (length <= 0 || depth <= 0) continue;
    const farSide = floor.some((inside) =>
      horizontal ? contains(inside, x, rect.bottom + 1) : contains(inside, rect.right + 1, y),
    );
    const exterior = !floor.some((inside) =>
      horizontal ? contains(inside, x, rect.top - 1) : contains(inside, rect.left - 1, y),
    );
    const high = farSide && exterior;
    const height = high ? 1.16 : 0.37;
    const shapes = axes[Number(horizontal)];
    activeAxes[Number(horizontal)] = true;
    const box = (u: number, level: number, width: number, h: number, d: number, color: number) =>
      shapes.box(
        point.x + (horizontal ? u : 0),
        level,
        point.z + (horizontal ? 0 : u),
        horizontal ? width : d,
        h,
        horizontal ? d : width,
        color,
      );
    box(0, 0.126, length, 0.25, depth, c.clay);
    box(0, (0.25 + height) / 2, length, height - 0.25, depth * 0.9, c.plaster);
    box(0, height + 0.021, length, 0.052, depth, c.frame);
    const bays = Math.floor(length / 0.82);
    for (let i = 0; i < bays; i++) {
      const bayWidth = length / bays;
      const at = (i - (bays - 1) / 2) * bayWidth;
      const center = high ? 0.75 : 0.303;
      const pane = high ? 0.49 : 0.13;
      box(at, center, bayWidth * 0.76, pane, depth * 0.98, c.frame);
      box(at, center, bayWidth * 0.63, pane * 0.78, depth, c.glass);
      box(
        at - bayWidth * 0.13,
        center + pane * 0.18,
        bayWidth * 0.24,
        pane * 0.22,
        depth * 1.001,
        0xb1ccc1,
      );
      box(at, center, 0.026, pane * 0.85, depth * 1.005, c.frame);
    }
  }
  return axes
    .filter((_, index) => activeAxes[index])
    .map((shapes) => shapes.finish())
    .map((geometry) => {
      const mesh = new Mesh(geometry, departmentArtMaterial);
      mesh.name = 'ap4-market-facade';
      return mesh;
    });
}

export function ap4Canopy(openingWidth: number): Mesh {
  const art = new Shapes();
  const c = ap4Material;
  const width = openingWidth + 0.18;
  for (let i = 0; i < 7; i++) {
    const x = ((i - 3) * width) / 7;
    const color = i % 2 ? c.limestone : c.clay;
    art.bevel(x, 1.55, 0.22, width / 7, 0.055, 0.57, color, 0.16);
    art.box(x, 1.49, 0.495, width / 7, 0.1, 0.036, color);
  }
  const mesh = new Mesh(art.finish(), departmentArtMaterial);
  mesh.name = 'ap4-entrance-canopy';
  return mesh;
}

export function ap4CheckoutCounter(laneTint: number): Mesh {
  const art = new Shapes(true);
  const c = ap4Material;
  const belt = 0x293d3d;
  art.bevel(0, 0.34, 0, 0.68, 0.57, 0.85, c.frame);
  art.box(0, 0.075, 0, 0.655, 0.12, 0.84, 0x384844);
  art.box(0, 0.693, 0, 0.728, 0.105, 0.9, 0x93a7a5);
  art.bevel(0, 0.748, -0.216, 0.58, 0.045, 0.414, belt);
  for (let i = 0; i < 8; i++) art.box(0, 0.774, -0.398 + i * 0.052, 0.56, 0.009, 0.013, 0x4a6061);
  for (const x of [-0.31, 0.31]) art.box(x, 0.78, -0.22, 0.045, 0.089, 0.44, c.frame);
  art.bevel(0.06, 0.758, 0.284, 0.535, 0.05, 0.23, c.oak);
  art.box(0.235, 0.856, -0.04, 0.046, 0.172, 0.045, belt);
  art.bevel(0.235, 0.976, -0.04, 0.195, 0.147, 0.057, belt, -0.15);
  art.box(0.235, 0.98, -0.006, 0.146, 0.094, 0.015, 0xa6cba8);
  art.box(-0.253, 0.801, 0.247, 0.135, 0.065, 0.105, c.frame);
  art.box(-0.253, 0.838, 0.225, 0.088, 0.015, 0.037, 0xa0bcaf);
  art.box(0.05, 0.32, 0.431, 0.58, 0.12, 0.02, laneTint);
  const mesh = new Mesh(art.finish(), departmentArtMaterial);
  mesh.name = 'ap4-checkout-belt';
  return mesh;
}
