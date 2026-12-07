/**
 * Review diagram for the AP1D layout contract: draws the proposal's zones, walls, doors, stands,
 * fields, machines, pads and the checkout snake for one stage as a plain SVG. Documentation only.
 */
import { queuePosition } from '../../src/game/systems/CustomerSystem';
import { productById } from '../../src/game/data/products';
import type { ProductId } from '../../src/game/types';
import * as P from './compactLayoutProposal';

const VIEW = { left: -820, top: 160, right: 2220, bottom: 1960 };
const ZONE_COLOURS: Record<P.ZoneId, string> = {
  shop: '#f6c35b',
  market: '#9ed36a',
  production: '#e7967a',
  coffee: '#b98d6b',
  garden: '#7fc8a9',
  dairy: '#9fc3ee',
};
/** Label anchors in free floor, clear of stands, checkouts and cash piles. */
const LABELS: Record<P.ZoneId, { x: number; y: number }> = {
  shop: { x: 1250, y: 1075 },
  market: { x: 700, y: 1075 },
  production: { x: 1930, y: 790 },
  coffee: { x: 1640, y: 565 },
  garden: { x: 250, y: 1075 },
  dairy: { x: 700, y: 565 },
};
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = (x: number, y: number, text: string, size = 22, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-family="sans-serif" ${extra}>${escape(text)}</text>`;

export function layoutSvg(stage: P.Stage, title: string): string {
  const parts: string[] = [];
  const w = VIEW.right - VIEW.left;
  const h = VIEW.bottom - VIEW.top;
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW.left} ${VIEW.top - 70} ${w} ${h + 70}" width="${Math.round(w / 2.5)}" height="${Math.round((h + 70) / 2.5)}">`,
    `<rect x="${VIEW.left}" y="${VIEW.top - 70}" width="${w}" height="${h + 70}" fill="#dfeccf"/>`,
    label(VIEW.left + w / 2, VIEW.top - 25, title, 40, 'font-weight="bold"'),
  );
  // Promenade (customers walk it in straight lines).
  parts.push(`<rect x="-480" y="1125" width="1790" height="50" fill="#e9e2cf"/>`);
  parts.push(label(-200, 1160, 'promenade (customers)', 20, 'fill="#7a6a48"'));
  // Zones: open floor in colour, closed land as lawn with a dashed outline.
  for (const zone of P.ZONES) {
    const open = zone.open(stage);
    for (const r of zone.rects)
      parts.push(
        `<rect x="${r.left}" y="${r.top}" width="${r.right - r.left}" height="${r.bottom - r.top}" fill="${open ? ZONE_COLOURS[zone.id] : 'none'}" fill-opacity="0.55" stroke="${ZONE_COLOURS[zone.id]}" stroke-width="${open ? 0 : 6}" stroke-dasharray="${open ? '' : '24 14'}"/>`,
      );
    const at = LABELS[zone.id];
    parts.push(
      label(at.x, at.y - 22, `${zone.title}${open ? '' : ' (closed)'}`, 24, 'font-weight="bold"'),
      label(at.x, at.y, zone.opensWith, 17, 'fill="#333"'),
    );
  }
  // Walls and the office.
  for (const wall of P.solids(stage).slice(0, P.walls(stage).length))
    parts.push(
      `<rect x="${wall.left}" y="${wall.top}" width="${wall.right - wall.left}" height="${wall.bottom - wall.top}" fill="#5a4a3a"/>`,
    );
  parts.push(
    `<rect x="-790" y="210" width="820" height="880" fill="#d9d2e9" fill-opacity="0.6" stroke="#5a4a3a" stroke-width="20"/>`,
  );
  parts.push(label(-380, 650, 'Back office (unchanged)', 26));
  for (const door of P.DOORS.filter((d) => P.ZONES.find((z) => z.id === d.zone)!.open(stage)))
    parts.push(
      door.axis === 'horizontal'
        ? label(
            (door.from + door.to) / 2,
            door.line + 34,
            door.id,
            18,
            'fill="#5a4a3a" font-style="italic"',
          )
        : label(
            door.line + 60,
            (door.from + door.to) / 2,
            door.id,
            18,
            'fill="#5a4a3a" font-style="italic"',
          ),
    );
  // Checkout snake for 31 carts and the checkouts.
  for (let i = 0; i < 31; i++) {
    const q = queuePosition(i);
    parts.push(
      `<circle cx="${q.x}" cy="${q.y}" r="9" fill="#ffffff" stroke="#888" stroke-width="2"/>`,
    );
  }
  for (const [name, at] of [
    ['checkout 1', P.STATIONS.checkout],
    ...(stage.secondCashier ? [['checkout 2', P.STATIONS.secondCheckout]] : []),
  ] as Array<[string, { x: number; y: number }]>)
    parts.push(
      `<rect x="${at.x - 37}" y="${at.y - 53}" width="74" height="88" fill="#6b6b6b"/>`,
      label(at.x, at.y + 62, name, 18),
    );
  for (const [name, at] of [
    ['cash', P.STATIONS.storeCash],
    ...(stage.secondCashier ? [['cash 2', P.STATIONS.secondCash]] : []),
  ] as Array<[string, { x: number; y: number }]>)
    parts.push(
      `<circle cx="${at.x}" cy="${at.y}" r="20" fill="#3c9a3c"/>`,
      label(at.x, at.y + 44, name, 18),
    );
  // Stands.
  for (const id of Object.keys(P.SHELVES) as ProductId[]) {
    const at = P.SHELVES[id];
    const built = stage.products.includes(id);
    parts.push(
      `<rect x="${at.x - 78}" y="${at.y - 44}" width="156" height="88" rx="8" fill="${built ? '#ffffff' : 'none'}" stroke="#444" stroke-width="3" stroke-dasharray="${built ? '' : '10 8'}"/>`,
      label(at.x, at.y + 7, productById(id)!.name, 20),
    );
  }
  // Fields (every plot up to the maximum) and machines.
  for (const id of Object.keys(P.FARMS) as ProductId[]) {
    const max = productById(id)!.maxPlots;
    for (let i = 0; i < max; i++) {
      const p = P.plotPosition(id, i);
      parts.push(
        `<rect x="${p.x - 40}" y="${p.y - 40}" width="80" height="80" rx="10" fill="#a27b4f" fill-opacity="${i === 0 ? 0.9 : 0.4}"/>`,
      );
    }
    const p0 = P.plotPosition(id, 0);
    parts.push(label(p0.x, p0.y - 52, `${productById(id)!.name} field`, 20, 'font-weight="bold"'));
  }
  for (const id of Object.keys(P.MACHINES_AT) as ProductId[]) {
    const at = P.MACHINES_AT[id]!;
    parts.push(
      `<rect x="${at.x - 118}" y="${at.y - 36}" width="236" height="72" rx="10" fill="#8c8fa3"/>`,
      label(at.x, at.y + 7, `${productById(id)!.name} machine`, 19, 'fill="#fff"'),
    );
  }
  // Pads, helper hub and trash.
  const pads: Array<[string, { x: number; y: number }]> = [
    ['cashier', P.PADS.cashier],
    ['helper', P.PADS.helper],
    ...(stage.eggs
      ? []
      : ([['coop', P.PADS.chickenCoop]] as Array<[string, { x: number; y: number }]>)),
    ...(stage.expansion < 4
      ? ([[`expansion ${stage.expansion + 1}`, P.PADS.expansion[stage.expansion]]] as Array<
          [string, { x: number; y: number }]
        >)
      : []),
  ];
  for (const [name, at] of pads)
    parts.push(
      `<circle cx="${at.x}" cy="${at.y}" r="46" fill="#4a90d9" fill-opacity="0.35" stroke="#4a90d9" stroke-width="4"/>`,
      label(at.x, at.y + 7, name, 17),
    );
  parts.push(
    `<circle cx="${P.STATIONS.helperHub.x}" cy="${P.STATIONS.helperHub.y}" r="16" fill="#e0a030"/>`,
    label(P.STATIONS.helperHub.x, P.STATIONS.helperHub.y + 38, 'helper hub', 17),
    `<rect x="${P.STATIONS.trash.x - 32}" y="${P.STATIONS.trash.y - 32}" width="64" height="64" fill="#555"/>`,
    label(P.STATIONS.trash.x, P.STATIONS.trash.y + 54, 'trash', 17),
    `<circle cx="${P.STATIONS.cartStation.x}" cy="${P.STATIONS.cartStation.y}" r="14" fill="#999"/>`,
  );
  parts.push('</svg>');
  return parts.join('\n');
}
