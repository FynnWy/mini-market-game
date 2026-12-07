import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CarriedGoods } from '../src/game/rendering/CarriedGoods';

const normal = { lowPower: false, reducedMotion: false };
const still = { ...normal, reducedMotion: true };

const top = (stack: CarriedGoods) =>
  Math.max(...stack.contents.children.map((item) => item.position.y));

describe('AP1 carried goods', () => {
  it('uses a bounded narrow stack and shows larger loads beyond the model cap', () => {
    const stack = new CarriedGoods(() => new Group());
    stack.setInventory({ tomato: 2 }, still);
    expect(stack.contents.children).toHaveLength(2);
    expect(stack.contents.children[0].scale.x).toBeGreaterThan(1.1);
    const small = top(stack);

    stack.setInventory({ tomato: 8 }, still);
    expect(stack.contents.children).toHaveLength(6);
    const starterFull = top(stack);
    expect(starterFull).toBeGreaterThan(small * 3);
    const full = { tomato: 18, egg: 2 };
    stack.setInventory(full, still);
    expect(stack.contents.children).toHaveLength(6);
    expect(top(stack)).toBeGreaterThan(starterFull + 0.1);
    expect(full).toEqual({ tomato: 18, egg: 2 });

    stack.setInventory({ tomato: 10000 }, still);
    expect(top(stack)).toBeLessThanOrEqual(1);
    expect(stack.contents.children.every(({ position }) => Math.abs(position.x) < 0.05)).toBe(true);
    stack.setInventory({ tomato: 10000 }, { ...normal, lowPower: true });
    expect(stack.contents.children).toHaveLength(4);
  });

  it('settles pickups, shrinks on delivery and reuses models when loading resumes mid-animation', () => {
    const make = vi.fn(() => new Group());
    const stack = new CarriedGoods(make);
    stack.setInventory({ tomato: 1 }, normal);
    const first = stack.contents.children[0];
    stack.setInventory({ tomato: 4 }, normal);
    const second = stack.contents.children[1];
    const startScale = second.scale.x;
    stack.animate(100);
    stack.animate(190);
    expect(second.scale.x).toBeGreaterThan(startScale);
    stack.animate(280);
    const fullHeight = top(stack);

    const leaving = stack.contents.children.at(-1)!;
    stack.setInventory({ tomato: 2 }, normal);
    const before = leaving.scale.x;
    stack.animate(300);
    stack.animate(390);
    expect(leaving.scale.x).toBeLessThan(before);
    stack.animate(480);
    expect(stack.contents.children).toEqual([first, second]);
    expect(top(stack)).toBeLessThan(fullHeight);

    stack.setInventory({}, normal);
    expect(stack.carrying).toBe(false);
    expect(stack.visible).toBe(true);
    stack.animate(500);
    stack.animate(560);
    stack.setInventory({ tomato: 1 }, normal);
    stack.animate(570);
    stack.animate(750);
    expect(stack.contents.children).toEqual([first]);
    expect(first.scale.x).toBeGreaterThan(1.1);
    expect(make).toHaveBeenCalledTimes(4);
  });

  it('acknowledges each delivery even when both loads render the same number of layers', () => {
    const stack = new CarriedGoods(() => new Group());
    stack.setInventory({ tomato: 20 }, normal);
    stack.setInventory({ tomato: 19 }, normal);
    stack.animate(100);
    stack.animate(160);
    const dipped = top(stack);
    stack.animate(280);
    expect(stack.contents.children).toHaveLength(6);
    expect(top(stack)).toBeGreaterThan(dipped + 0.025);
  });

  it('clears the last layer immediately with reduced motion and retains the Flight layout', () => {
    const stack = new CarriedGoods(() => new Group());
    stack.setInventory({ tomato: 8 });
    expect(stack.contents.children).toHaveLength(6);
    expect(top(stack)).toBeCloseTo(0.335);
    stack.setInventory({ tomato: 1 }, normal);
    stack.setInventory({}, normal);
    expect(stack.visible).toBe(true);
    stack.setInventory({}, still);
    expect(stack.visible).toBe(false);
    stack.setInventory({ tomato: 2 }, still);
    expect(stack.contents.children[1].scale.x).toBeGreaterThan(1.1);
    stack.setInventory({}, still);
    expect(stack.visible).toBe(false);
  });
});
