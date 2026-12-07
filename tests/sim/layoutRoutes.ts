/**
 * Walkable route measurements on today's geometry (AP1D MAP-01/MAP-06). Every leg is planned with
 * the engine's own navigation (`walkRoute`), so walls, counters, shelves and machines count;
 * nothing here is straight-line distance.
 */
import { MACHINES } from '../../src/game/data/machines';
import { productById } from '../../src/game/data/products';
import { purchasePadPosition, type PurchasePadId } from '../../src/game/data/purchasePads';
import { farmStandSpot, machineStandSpot, shelfStandSpot } from '../../src/game/data/standSpots';
import { walkRoute } from '../../src/game/systems/Navigation';
import type { GameState, ProductId, Vec2 } from '../../src/game/types';
import type { VaultAccess } from '../../src/game/data/office';

const hypot = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

export function routeLength(state: GameState, from: Vec2, to: Vec2, access: VaultAccess): number {
  if (hypot(from, to) < 1e-6) return 0;
  const path = walkRoute(state, from, to, access);
  if (!path.length) return NaN;
  let length = 0;
  let previous = from;
  for (const point of path) {
    length += hypot(previous, point);
    previous = point;
  }
  return length;
}

const product = (id: ProductId) => productById(id)!;
export const fieldSpot = (id: ProductId) => farmStandSpot(id, 0);
export const standSpot = (id: ProductId) => shelfStandSpot(product(id));
export const pad = (state: GameState, id: PurchasePadId) => purchasePadPosition(state, id);
export const machineSpot = (output: ProductId) =>
  machineStandSpot(MACHINES.find((machine) => machine.output === output)!);
