/**
 * AP4A plan drawings (docs/ap4a-layout-a.svg, docs/ap4a-layout-b.svg): a candidate's final
 * stage drawn from the same data the measurement tools walk. Test tooling only; the renderer
 * draws AP4 from the engine's layout once it exists (contract §7).
 */
import { CHECKOUT_LANES } from '../../../src/game/data/layout';
import { PRODUCTS } from '../../../src/game/data/products';
import type { Rect } from '../../../src/game/data/worldLayout';
import { bayRect, CORRAL, SIDEWALK_Y, type Candidate } from './candidates';

const VIEW = { left: -600, top: 330, right: 2160, bottom: 1560 };

const rect = (r: Rect, fill: string, extra = ''): string =>
  `<rect x="${r.left}" y="${r.top}" width="${r.right - r.left}" height="${r.bottom - r.top}" fill="${fill}" ${extra}/>`;
const text = (x: number, y: number, label: string, size = 18): string =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-family="sans-serif">${label}</text>`;

export function planSvg(candidate: Candidate): string {
  const plan = candidate.plan;
  if (!plan) throw new Error('only front-lot candidates have a plan');
  const parts: string[] = [];
  parts.push(
    rect({ left: VIEW.left, right: VIEW.right, top: VIEW.top, bottom: VIEW.bottom }, '#e8efe2'),
  );
  parts.push(rect(plan.hall, '#f7f3ea'));
  parts.push(rect(plan.room, '#d9d2c3'));
  parts.push(
    text((plan.room.left + plan.room.right) / 2, plan.room.top + 125, 'receiving (staff only)', 16),
  );
  parts.push(
    rect(
      { left: VIEW.left, right: VIEW.right, top: SIDEWALK_Y - 25, bottom: SIDEWALK_Y + 25 },
      '#d4d4d4',
    ),
  );
  for (const solid of candidate.staff.solids)
    if (
      solid.right > VIEW.left &&
      solid.left < VIEW.right &&
      solid.bottom > VIEW.top &&
      solid.top < VIEW.bottom
    )
      parts.push(rect(solid, '#59606b'));
  for (const { name, rect: r } of plan.fixtures) {
    const fill = name.startsWith('lane')
      ? '#7d93b5'
      : name.startsWith('rack')
        ? '#a58d62'
        : '#c98f5c';
    parts.push(rect(r, fill));
    if (!name.endsWith('stand') && !name.startsWith('lane') && !name.startsWith('rack'))
      parts.push(text((r.left + r.right) / 2, (r.top + r.bottom) / 2 + 6, name, 15));
  }
  for (const { id } of PRODUCTS) {
    const at = candidate.shelves[id];
    parts.push(text(at.x, at.y + 6, id, 15));
    const pick = candidate.supply(id);
    parts.push(`<circle cx="${pick.x}" cy="${pick.y}" r="9" fill="#3f7d4f"/>`);
  }
  for (const lane of CHECKOUT_LANES)
    parts.push(text(lane.counter.x, lane.counter.y + 6, `lane ${lane.id}`, 14));
  for (const bay of candidate.bays) {
    parts.push(rect(bayRect(bay), '#ffffff', 'stroke="#8a8a8a" stroke-width="2"'));
    parts.push(text(bay.x, bay.y + 6, String(bay.index), 14));
  }
  parts.push(`<circle cx="${CORRAL.x}" cy="${CORRAL.y}" r="16" fill="#c44f4f"/>`);
  parts.push(text(CORRAL.x, CORRAL.y - 22, 'carts', 15));
  parts.push(text((VIEW.left + VIEW.right) / 2, VIEW.top + 30, candidate.name, 24));
  const width = VIEW.right - VIEW.left;
  const height = VIEW.bottom - VIEW.top;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW.left} ${VIEW.top} ${width} ${height}" width="${width / 2}" height="${height / 2}">`,
    ...parts,
    '</svg>',
    '',
  ].join('\n');
}
