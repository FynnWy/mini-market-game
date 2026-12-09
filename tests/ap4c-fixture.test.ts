import { expect, it } from 'vitest';
import { flowFrames, parkingFixture } from '../e2e/fixtures/ap4c/scenes';

it('widens one ground-level lot with an uninterrupted pedestrian route', () => {
  const early = parkingFixture(false);
  const late = parkingFixture(true);
  expect(early).toHaveLength(8);
  expect(late).toHaveLength(50);
  expect(new Set(late.map(({ id }) => id)).size).toBe(50);
  expect(new Set(late.map(({ point }) => point[1])).size).toBe(4);
  const widths = [early, late].map((bays) => {
    const xs = bays.map(({ point }) => point[0]);
    return Math.max(...xs) - Math.min(...xs);
  });
  expect(widths[1]).toBeGreaterThan(widths[0] * 2);
  for (const {
    point: [x],
  } of late) {
    expect(Math.abs(x - 0.38)).toBeGreaterThan(0.65);
  }
  const visits = late.flatMap(({ visitId }) => (visitId === null ? [] : [visitId]));
  expect(new Set(visits).size).toBe(visits.length);
  expect(visits.length).toBeLessThan(50);
});

it('accounts for the same four sample items at pickup, during handoff and on the stand', () => {
  expect(flowFrames[0]).toMatchObject({ rack: 10, carried: 0, stand: 2 });
  expect(flowFrames[2]).toMatchObject({ rack: 6, carried: 4, stand: 2 });
  expect(flowFrames[4]).toMatchObject({ rack: 6, carried: 0, stand: 6 });
  expect(
    flowFrames.every(({ rack, carried, stand, flight }) => rack + carried + stand + flight === 12),
  ).toBe(true);
});
