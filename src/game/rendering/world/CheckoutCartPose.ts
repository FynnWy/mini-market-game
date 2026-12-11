import type { Layout9View } from '../../data/layout9View';
import type { Rect } from '../../data/worldLayout';
import type { Vec2 } from '../../types';

type Figures = Layout9View['figures'];
type Lane = Layout9View['checkout']['lanes'][number];
export type CartPose = { offset: Vec2; yaw: number; depthScale: number };
type Slot = { point: Vec2; heading: number; body: Rect; lane: Lane; rank: number; next?: Vec2 };

function envelope(point: Vec2, yaw: number, half: number, back: number, front: number): Rect {
  const x = Math.sin(yaw);
  const y = Math.cos(yaw);
  const width = Math.abs(y) * half;
  const depth = Math.abs(x) * half;
  return {
    left: point.x + Math.min(-x * back, x * front) - width,
    right: point.x + Math.max(-x * back, x * front) + width,
    top: point.y + Math.min(-y * back, y * front) - depth,
    bottom: point.y + Math.max(-y * back, y * front) + depth,
  };
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function cartEnvelope(slot: Slot, pose: CartPose, { cart }: Figures): Rect {
  const { point, heading } = slot;
  const { x, y } = pose.offset;
  return envelope(
    {
      x: point.x + x * Math.cos(heading) + y * Math.sin(heading),
      y: point.y - x * Math.sin(heading) + y * Math.cos(heading),
    },
    heading + pose.yaw,
    cart.half,
    cart.back * pose.depthScale,
    cart.front * pose.depthScale,
  );
}

// The paid customer's cart parks parallel to the counter, on the side away from the line.
function payingCart({ lane, next }: Slot, { shopper, cart }: Figures): CartPose {
  const side = Math.sign(lane.pay.y - (next?.y ?? lane.pay.y + 1)) || -1;
  const depthScale = 0.72;
  return {
    offset: { x: -side * (shopper.half + 2 + cart.back * depthScale), y: 0 },
    yaw: (-side * Math.PI) / 2,
    depthScale,
  };
}

function queuedCarts({ cart }: Figures): CartPose[] {
  const depthScale = 0.52;
  return [
    { offset: { x: 0, y: 28 - cart.front * depthScale }, yaw: 0, depthScale },
    { offset: { x: 0, y: 22 - cart.front * depthScale }, yaw: 0, depthScale },
    ...[-1, 1].map((side) => ({
      offset: { x: side * 9, y: -2 },
      yaw: (side * Math.PI) / 3,
      depthScale,
    })),
  ];
}

/** Fit all checkout carts at once. The engine's queue and customer coordinates stay intact. */
export function checkoutCartPoses(view: Layout9View) {
  const slots: Slot[] = [];
  const { shopper } = view.figures;
  const lanes = view.checkout.lanes.filter(({ open }) => open);
  for (const lane of lanes) {
    const points =
      lane.id === 1 ? view.queue.slots.slice(0, view.queue.open) : [lane.pay, ...lane.next];
    for (const [rank, point] of points.entries()) {
      const earlier = points[rank - 1];
      const heading = earlier ? Math.atan2(earlier.x - point.x, earlier.y - point.y) : Math.PI / 2;
      slots.push({
        point,
        heading,
        lane,
        rank,
        next: points[rank + 1],
        body: envelope(point, heading, shopper.half, shopper.back, shopper.front),
      });
    }
  }
  const furniture = [
    ...Object.values(view.walls).flat(),
    ...lanes.map(({ counterRect }) => counterRect),
    ...view.counters.flatMap(({ sections }) =>
      sections.filter(({ built }) => built).map(({ rect }) => rect),
    ),
  ];
  const occupied: Rect[] = [];
  const results = new Map<number, Array<{ heading: number; pose?: CartPose; bounds?: Rect }>>();
  const waiting = queuedCarts(view.figures);
  slots.sort((a, b) => a.rank - b.rank);
  for (const slot of slots) {
    const candidates = slot.rank === 0 ? [payingCart(slot, view.figures)] : waiting;
    const bodies = slots.filter((other) => other !== slot).map(({ body }) => body);
    const pose = candidates.find((candidate) => {
      const bounds = cartEnvelope(slot, candidate, view.figures);
      return ![...furniture, ...occupied, ...bodies].some((rect) => overlaps(bounds, rect));
    });
    const bounds = pose && cartEnvelope(slot, pose, view.figures);
    if (bounds) occupied.push(bounds);
    const row = results.get(slot.lane.id) ?? [];
    row[slot.rank] = { heading: slot.heading, pose, bounds };
    results.set(slot.lane.id, row);
  }
  return results;
}
