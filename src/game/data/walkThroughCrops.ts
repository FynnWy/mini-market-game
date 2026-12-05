import type { ProductId, Vec2 } from '../types';

// Half-widths of the planted beds in world units. Pens and coffee shrubs use stand spots.
const beds: Partial<Record<ProductId, number>> = {
  tomato: 37,
  corn: 37,
  carrot: 24.5,
  strawberry: 37,
  wheat: 37,
};
const halfDepth = 35;

export const walkThroughCrop = (id: ProductId): boolean => beds[id] !== undefined;

export function crossedCrop(id: ProductId, center: Vec2, from: Vec2, to: Vec2): boolean {
  const width = beds[id];
  if (
    width === undefined ||
    Math.max(from.x, to.x) < center.x - width ||
    Math.min(from.x, to.x) > center.x + width ||
    Math.max(from.y, to.y) < center.y - halfDepth ||
    Math.min(from.y, to.y) > center.y + halfDepth
  )
    return false;

  // Movement resolves X before Y. Include the two walked edges, not the diagonal shortcut.
  return Math.abs(from.y - center.y) <= halfDepth || Math.abs(to.x - center.x) <= width;
}
