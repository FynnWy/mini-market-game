import { expect, it } from 'vitest';
import {
  flowFrame,
  geometry,
  outline,
  sceneFixture,
  stops,
  throughDoors,
  walkFixture,
} from '../e2e/fixtures/ap4c/scenes';

it('opens the east start bay, then the west wing and finally the full B floor', () => {
  const [start, mid, full] = (['start', 'mid', 'full'] as const).map(sceneFixture);
  expect(start.receiving).toMatchObject({ left: 1000, right: 1320, top: 380, bottom: 520 });
  expect(start.pallets.filter(({ visible }) => visible)).toHaveLength(5);
  expect(start.pallets.filter(({ listed }) => listed).map(({ product }) => product)).toEqual([
    'tomato',
  ]);
  expect(mid.receiving.left).toBe(340);
  expect(mid.floors.some(({ left, top }) => left === 1320 && top === 380)).toBe(false);
  expect(full.pallets.filter(({ listed, visible }) => listed && visible)).toHaveLength(15);
  expect([start.lanes, mid.lanes, full.lanes]).toEqual([1, 2, 4]);
  const walls = outline(full.floors).flatMap((side) => throughDoors(side, full.doors));
  expect(
    walls.some(
      ({ axis, line, from, to }) =>
        axis === 'horizontal' && line === 1100 && from < 1200 && to > 1000,
    ),
  ).toBe(false);
  expect(walls.some(({ axis, line }) => axis === 'vertical' && line === 1000)).toBe(false);
});

it('takes the first open bays from the approved ordering and retains four surface modules', () => {
  expect(geometry.lot.modules).toHaveLength(4);
  expect(geometry.lot.aisles).toHaveLength(4);
  expect(geometry.lot.corral).toEqual({ x: 1230, y: 1135 });
  const fixtures = (['start', 'mid', 'full'] as const).map(sceneFixture);
  expect(fixtures.map((view) => view.bays.length)).toEqual([8, 24, 50]);
  for (const { bays } of fixtures) {
    expect(bays.map(({ index }) => index)).toEqual(
      geometry.lot.bays.slice(0, bays.length).map(({ index }) => index),
    );
    expect(new Set(bays.map(({ x, y }) => `${x}:${y}`)).size).toBe(bays.length);
    for (const { aisleHead } of bays) expect(aisleHead.y).toBe(geometry.lot.corral.y);
  }
  expect(
    geometry.lot.modules.every(({ left, right }) =>
      fixtures[2].bays.some(({ x }) => x > left && x < right),
    ),
  ).toBe(true);
});

it('carries four goods, stocks three and returns the remainder without inventing inventory', () => {
  const states = stops.map(flowFrame);
  expect(states[1]).toMatchObject({ rack: 8, carry: 4, stand: 3 });
  expect(states[3]).toMatchObject({ rack: 8, carry: 1, stand: 6 });
  expect(states[4]).toMatchObject({ rack: 9, carry: 0, stand: 6 });
  for (let i = 0; i <= 100; i++) {
    const { rack, carry, flight, stand } = flowFrame(i / 100);
    expect(rack + carry + flight + stand).toBe(15);
  }
  for (const [product, route] of Object.entries(geometry.sampleRoutes)) {
    expect(route[0]).toEqual(geometry.pallets[product as keyof typeof geometry.pallets]);
    expect(walkFixture(route, 0)).toMatchObject(route[0]);
    expect(walkFixture(route, 1)).toMatchObject(route.at(-1)!);
  }
});
