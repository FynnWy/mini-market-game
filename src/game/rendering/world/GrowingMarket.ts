import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  type Object3D,
  type Vector3,
} from 'three';
import {
  COMPACT_DOORS,
  COMPACT_ZONES,
  openZones,
  storeWalls,
  type ZoneId,
} from '../../data/layout';
import type { Rect } from '../../data/worldLayout';
import type { GameState, Vec2 } from '../../types';
import { material, PALETTE as C } from './WorldKit';

type Locate = (point: Vec2, height?: number) => Vector3;
type Slab = { rect: Rect; bottom: number; height: number };
const REVEAL_MS = 640;

const center = (rect: Rect): Vec2 => ({
  x: (rect.left + rect.right) / 2,
  y: (rect.top + rect.bottom) / 2,
});

/** Draws the active footprint of layout 7. A whole shell update is prepared before it replaces the previous one. */
export class GrowingMarket {
  private readonly root = new Group();
  private readonly geometry = new BoxGeometry(1, 1, 1);
  private readonly glow = new MeshBasicMaterial({
    color: 0xffe69b,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private zones?: ZoneId[];
  private shell?: Group;
  private reveal?: InstancedMesh;
  private revealedFloors: readonly Rect[] = [];
  private readonly matrix = new Matrix4();
  private openedAt = 0;

  constructor(
    parent: Object3D,
    private readonly locate: Locate,
  ) {
    this.root.name = 'growing-market';
    parent.add(this.root);
  }

  update(state: GameState, time: number, reducedMotion: boolean): void {
    const next = openZones(state);
    if (!this.zones || next.join() !== this.zones.join()) {
      const added = this.zones ? next.filter((id) => !this.zones!.includes(id)) : [];
      const nextShell = this.build(state, next);
      if (this.shell) {
        this.shell.children.forEach((batch) => (batch as InstancedMesh).dispose());
        this.shell.removeFromParent();
      }
      this.finishReveal();
      this.shell = nextShell;
      this.root.add(nextShell);
      this.zones = next;
      if (added.length && !reducedMotion) {
        const rects = COMPACT_ZONES.filter(({ id }) => added.includes(id)).flatMap(
          ({ rects }) => rects,
        );
        this.revealedFloors = rects;
        this.reveal = this.batch(
          'market-construction',
          rects.map((rect) => ({ rect, bottom: 0.076, height: 0.006 })),
          this.glow,
        );
        this.reveal.renderOrder = 1;
        this.reveal.frustumCulled = false;
        this.root.add(this.reveal);
        this.openedAt = time;
      }
    }
    if (!this.reveal) return;
    const age = Math.max(0, (time - this.openedAt) / REVEAL_MS);
    if (reducedMotion || age >= 1) this.finishReveal();
    else {
      const covered = 0.12 + 0.88 * Math.min(1, age * 2.4);
      this.glow.opacity = 0.66 * (1 - age) ** 1.5;
      for (let index = 0; index < this.revealedFloors.length; index++) {
        const rect = this.revealedFloors[index];
        const width = (rect.right - rect.left) * covered;
        const position = this.locate({ x: rect.left + width / 2, y: center(rect).y }, 0.079);
        this.matrix
          .makeScale(width / 100, 0.006, (rect.bottom - rect.top) / 100)
          .setPosition(position);
        this.reveal.setMatrixAt(index, this.matrix);
      }
      this.reveal.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.finishReveal();
    this.glow.dispose();
    // The active shell is still in the scene for the renderer's shared geometry cleanup.
  }

  private finishReveal(): void {
    this.reveal?.dispose();
    this.reveal?.removeFromParent();
    this.reveal = undefined;
    this.revealedFloors = [];
  }

  private build(state: GameState, zones: readonly ZoneId[]): Group {
    const root = new Group();
    // Each child is a batch, with layout rectangles recorded for scene diagnostics.
    root.name = 'market-shell';
    const floors = COMPACT_ZONES.filter(({ id }) => zones.includes(id)).flatMap(
      ({ rects }) => rects,
    );
    const walls = storeWalls(state).map((rect) => {
      const { x, y } = center(rect);
      const horizontal = rect.right - rect.left > rect.bottom - rect.top;
      const back =
        horizontal &&
        floors.some(
          (floor) =>
            x >= floor.left && x <= floor.right && y + 1 > floor.top && y + 1 < floor.bottom,
        );
      return { rect, bottom: 0, height: back ? 0.64 : horizontal ? 0.19 : 0.34 };
    });
    const grouts: Slab[] = [];
    for (const rect of floors) {
      for (let x = rect.left + 55; x < rect.right; x += 55)
        grouts.push({ rect: { ...rect, left: x, right: x + 1 }, bottom: 0.062, height: 0.006 });
      for (let y = rect.top + 55; y < rect.bottom; y += 55)
        grouts.push({ rect: { ...rect, top: y, bottom: y + 1 }, bottom: 0.062, height: 0.006 });
    }
    const doors = COMPACT_DOORS.filter(({ zone }) => zones.includes(zone)).map(
      ({ axis, line, from, to }) => ({
        rect:
          axis === 'horizontal'
            ? { left: from, right: to, top: line - 10, bottom: line + 10 }
            : { left: line - 10, right: line + 10, top: from, bottom: to },
        bottom: 0.015,
        height: 0.049,
      }),
    );
    root.add(
      this.batch(
        'market-zone-floors',
        floors.map((rect) => ({ rect, bottom: -0.07, height: 0.132 })),
        material(C.tile),
      ),
      this.batch('market-floor-grout', grouts, material(0xebe7db)),
      this.batch('market-exterior-walls', walls, material(C.cream)),
      this.batch(
        'market-wall-trim',
        walls.map(({ rect, height }) => ({ rect, bottom: height, height: 0.036 })),
        material(C.green),
      ),
      this.batch('market-door-thresholds', doors, material(C.mint)),
    );
    root.userData.zones = [...zones];
    return root;
  }

  private batch(
    name: string,
    slabs: readonly Slab[],
    surface: MeshBasicMaterial | ReturnType<typeof material>,
  ): InstancedMesh {
    const mesh = new InstancedMesh(this.geometry, surface, slabs.length);
    mesh.name = name;
    mesh.userData.rects = slabs.map(({ rect }) => rect);
    const matrix = new Matrix4();
    slabs.forEach(({ rect, bottom, height }, index) => {
      const position = this.locate(center(rect), bottom + height / 2);
      matrix
        .makeScale((rect.right - rect.left) / 100, height, (rect.bottom - rect.top) / 100)
        .setPosition(position);
      mesh.setMatrixAt(index, matrix);
    });
    return mesh;
  }
}
