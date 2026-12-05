import type { Group } from 'three';

/** Two goods per layer keep the taller stack narrow enough to see past. */
export function placePlayerGoods(item: Group, index: number, count: number): void {
  const layer = Math.floor(index / 2);
  const right = index % 2 === 1;
  const single = !right && index === count - 1;
  item.scale.setScalar(0.88);
  item.position.set(single ? 0 : right ? 0.087 : -0.087, 0.075 + 0.13 * layer, 0.022 * layer);
  item.rotation.set(0, right ? 0.18 : -0.14, 0);
}
