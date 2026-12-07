import { Group } from 'three';
import { expect, it } from 'vitest';
import { DepartmentStageDisplay } from '../src/game/rendering/world/DepartmentStageDisplay';

it('composes all 14 stages and plays one effect for a multi-stage purchase', () => {
  const parent = new Group();
  const display = new DepartmentStageDisplay(parent);
  const [trim, , accent] = parent.children[0].children;
  expect(parent.children[0].children).toHaveLength(9);
  let width = 0;
  for (let stage = 1; stage <= 14; stage++) {
    display.update(stage, 6, 0, false);
    expect(trim.scale.x).toBeGreaterThan(width);
    width = trim.scale.x;
  }
  display.develop(1, 14, 100, false);
  display.update(14, 6, 340, false);
  expect(accent.scale.y).toBeGreaterThan(0.05);
  display.update(14, 6, 580, false);
  expect(accent.scale.y).toBeLessThan(0.03);
  display.develop(1, 14, 600, true);
  display.update(14, 6, 840, true);
  expect(accent.scale.y).toBeLessThan(0.03);
});
