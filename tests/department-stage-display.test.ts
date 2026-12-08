import { Group, InstancedMesh } from 'three';
import { expect, it } from 'vitest';
import { DEPARTMENTS } from '../src/game/data/departmentEconomy';
import { DepartmentStageDisplay } from '../src/game/rendering/world/DepartmentStageDisplay';

const regular = { lowPower: false, reducedMotion: false };
const staff = { sellers: 6, activeServices: 2 };

it('assembles distinct modular stages for every family within a fixed mesh budget', () => {
  const finishes = new Set<number>();
  for (const family of DEPARTMENTS) {
    const parent = new Group();
    const display = new DepartmentStageDisplay(
      parent,
      family.id,
      family.id === 'tomato' ? 'tomatoPaste' : family.products[0],
    );
    const silhouettes: number[] = [];
    for (let stage = 1; stage <= 14; stage++) {
      display.update(stage, staff, 0, regular);
      const geometry = display.furniture.geometry;
      const vertices = geometry.getAttribute('position').count;
      expect(vertices).toBeLessThan(30_000);
      if ([1, 7, 14].includes(stage)) {
        geometry.computeBoundingBox();
        silhouettes.push(geometry.boundingBox!.max.y);
      }
      if (stage === 1) {
        const color = geometry.getAttribute('color');
        finishes.add(color.getX(0) + color.getY(0) * 2 + color.getZ(0) * 3);
      }
    }
    expect(silhouettes[1] - silhouettes[0]).toBeGreaterThan(0.1);
    expect(silhouettes[2] - silhouettes[1]).toBeGreaterThan(0.24);
    const regularMesh = display.furniture.geometry;
    display.update(14, staff, 0, { ...regular, lowPower: true });
    expect(display.furniture.geometry.getAttribute('position').count).toBeLessThan(
      regularMesh.getAttribute('position').count,
    );
    expect(display.root.children).toHaveLength(4);
    display.dispose();
    expect(parent.children).toHaveLength(0);
  }
  expect(finishes.size).toBe(DEPARTMENTS.length);
});

it('shows each paid seller, including in low power, and only poses actual services', () => {
  const display = new DepartmentStageDisplay(new Group(), 'bakery', 'bread');
  const getBatch = (serving: boolean) =>
    display.root.children.find(
      (child) => child instanceof InstancedMesh && child.userData.serving === serving,
    ) as InstancedMesh;
  const serving = getBatch(true);
  const idle = getBatch(false);

  display.update(1, { sellers: 0, activeServices: 1 }, 0, regular);
  expect(serving.visible).toBe(false);
  expect(idle.visible).toBe(false);
  display.update(7, staff, 0, { ...regular, lowPower: true });
  expect(serving.count).toBe(2);
  expect(idle.count).toBe(4);
  expect(serving.visible && idle.visible).toBe(true);
  display.update(7, { sellers: 3, activeServices: 0 }, 0, regular);
  expect(serving.visible).toBe(false);
  expect(idle.count).toBe(3);
  display.dispose();
});

it('plays one build wave for a bulk upgrade and settles immediately with reduced motion', () => {
  const display = new DepartmentStageDisplay(new Group(), 'bakery', 'bread');
  const wave = display.root.getObjectByName('department-build-wave')!;
  display.develop(1, 14, 100, regular);
  display.update(14, staff, 100, regular);
  expect(display.furniture.scale.y).toBeLessThan(0.9);
  expect(wave.visible).toBe(true);
  display.update(14, staff, 660, regular);
  expect(wave.visible).toBe(false);
  expect(display.furniture.scale.y).toBe(1);

  const reduced = { ...regular, reducedMotion: true };
  display.develop(1, 14, 700, reduced);
  display.update(14, staff, 700, reduced);
  expect(wave.visible).toBe(false);
  expect(display.furniture.scale.y).toBe(1);
  display.dispose();
});
