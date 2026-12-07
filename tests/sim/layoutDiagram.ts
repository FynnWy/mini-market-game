/**
 * Review diagram for layout 7 (AP1D): draws one game state straight from src/game/data/layout.ts
 * — zones, walls, doors, stands, fields, machines, active pads and all 50 checkout slots — as a
 * plain SVG. Documentation only; the game renderer is separate (AP1D-B).
 */
import { GAME_CONFIG } from '../../src/game/data/gameConfig';
import {
  COMPACT_DOORS,
  COMPACT_SHELVES,
  COMPACT_ZONES,
  helperHubPosition,
  machinePosition,
  plotAt,
  queueSlot,
  shelfPosition,
  standBuilt,
  storeWalls,
  trashPosition,
  type ZoneId,
} from '../../src/game/data/layout';
import { MACHINES } from '../../src/game/data/machines';
import { OFFICE } from '../../src/game/data/office';
import { PRODUCTS, plotCount, productById } from '../../src/game/data/products';
import { purchasePadViews } from '../../src/game/data/purchasePads';
import type { GameState, ProductId } from '../../src/game/types';

const VIEW = { left: -820, top: 160, right: 2220, bottom: 1960 };
const ZONES: Record<
  ZoneId,
  { colour: string; title: string; opensWith: string; label: { x: number; y: number } }
> = {
  shop: {
    colour: '#f6c35b',
    title: 'Starter shop',
    opensWith: 'always open',
    label: { x: 1250, y: 1075 },
  },
  market: {
    colour: '#9ed36a',
    title: 'Market aisle',
    opensWith: 'chicken coop or corn',
    label: { x: 700, y: 1075 },
  },
  production: {
    colour: '#e7967a',
    title: 'Production wing',
    opensWith: 'expansion 1 or checkout 2',
    label: { x: 1930, y: 790 },
  },
  coffee: {
    colour: '#b98d6b',
    title: 'Coffee & fruit',
    opensWith: 'expansion 2',
    label: { x: 1640, y: 565 },
  },
  garden: {
    colour: '#7fc8a9',
    title: 'Garden & bakery',
    opensWith: 'expansion 3',
    label: { x: 250, y: 1075 },
  },
  dairy: { colour: '#9fc3ee', title: 'Dairy', opensWith: 'expansion 4', label: { x: 700, y: 565 } },
};
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = (x: number, y: number, text: string, size = 22, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" font-family="sans-serif" ${extra}>${escape(text)}</text>`;

export function layoutSvg(state: GameState, title: string): string {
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
  for (const zone of COMPACT_ZONES) {
    const style = ZONES[zone.id];
    const open = zone.open(state);
    for (const r of zone.rects)
      parts.push(
        `<rect x="${r.left}" y="${r.top}" width="${r.right - r.left}" height="${r.bottom - r.top}" fill="${open ? style.colour : 'none'}" fill-opacity="0.55" stroke="${style.colour}" stroke-width="${open ? 0 : 6}" stroke-dasharray="${open ? '' : '24 14'}"/>`,
      );
    parts.push(
      label(
        style.label.x,
        style.label.y - 22,
        `${style.title}${open ? '' : ' (closed)'}`,
        24,
        'font-weight="bold"',
      ),
      label(style.label.x, style.label.y, style.opensWith, 17, 'fill="#333"'),
    );
  }
  // Walls and the office.
  for (const wall of storeWalls(state))
    parts.push(
      `<rect x="${wall.left}" y="${wall.top}" width="${wall.right - wall.left}" height="${wall.bottom - wall.top}" fill="#5a4a3a"/>`,
    );
  const office = OFFICE.bounds;
  parts.push(
    `<rect x="${office.left - 10}" y="${office.top - 10}" width="${office.right - office.left + 20}" height="${office.bottom - office.top + 20}" fill="#d9d2e9" fill-opacity="0.6" stroke="#5a4a3a" stroke-width="20"/>`,
    label(
      (office.left + office.right) / 2,
      (office.top + office.bottom) / 2,
      'Back office (unchanged)',
      26,
    ),
  );
  for (const door of COMPACT_DOORS.filter((d) =>
    COMPACT_ZONES.find((z) => z.id === d.zone)!.open(state),
  ))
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
  // All 50 checkout slots (GAME_CONFIG.customerMax) and the checkouts.
  for (let i = 0; i < GAME_CONFIG.customerMax; i++) {
    const q = queueSlot(state, i);
    parts.push(
      `<circle cx="${q.x}" cy="${q.y}" r="9" fill="#ffffff" stroke="#888" stroke-width="2"/>`,
    );
  }
  const checkouts: Array<[string, { x: number; y: number }]> = [
    ['checkout 1', GAME_CONFIG.cashierSpot],
  ];
  const cash: Array<[string, { x: number; y: number }]> = [['cash', GAME_CONFIG.storeCash]];
  if (state.upgrades.secondCashier) {
    checkouts.push(['checkout 2', GAME_CONFIG.secondCashierSpot]);
    cash.push(['cash 2', GAME_CONFIG.secondCash]);
  }
  for (const [name, at] of checkouts)
    parts.push(
      `<rect x="${at.x - 37}" y="${at.y - 53}" width="74" height="88" fill="#6b6b6b"/>`,
      label(at.x, at.y + 62, name, 18),
    );
  for (const [name, at] of cash)
    parts.push(
      `<circle cx="${at.x}" cy="${at.y}" r="20" fill="#3c9a3c"/>`,
      label(at.x, at.y + 44, name, 18),
    );
  // Stands: built ones solid, the rest as dashed sites.
  for (const id of Object.keys(COMPACT_SHELVES) as ProductId[]) {
    const at = shelfPosition(state, id);
    const built = standBuilt(state, id);
    parts.push(
      `<rect x="${at.x - 78}" y="${at.y - 44}" width="156" height="88" rx="8" fill="${built ? '#ffffff' : 'none'}" stroke="#444" stroke-width="3" stroke-dasharray="${built ? '' : '10 8'}"/>`,
      label(at.x, at.y + 7, productById(id)!.name, 20),
    );
  }
  // Fields (every plot up to the maximum, owned ones darker) and machines.
  for (const product of PRODUCTS.filter((p) => p.kind === 'farm')) {
    const owned = plotCount(state, product.id);
    for (let i = 0; i < product.maxPlots; i++) {
      const p = plotAt(state, product.id, i);
      parts.push(
        `<rect x="${p.x - 40}" y="${p.y - 40}" width="80" height="80" rx="10" fill="#a27b4f" fill-opacity="${i < owned ? 0.9 : 0.35}"/>`,
      );
    }
    const p0 = plotAt(state, product.id, 0);
    parts.push(label(p0.x, p0.y - 52, `${product.name} field`, 20, 'font-weight="bold"'));
  }
  for (const machine of MACHINES) {
    const at = machinePosition(state, machine);
    const built = state.upgrades[machine.upgrade] > 0;
    parts.push(
      `<rect x="${at.x - 118}" y="${at.y - 36}" width="236" height="72" rx="10" fill="#8c8fa3" fill-opacity="${built ? 1 : 0.35}"/>`,
      label(at.x, at.y + 7, `${productById(machine.output)!.name} machine`, 19, 'fill="#fff"'),
    );
  }
  // Active purchase pads, helper hub, trash and cart station.
  for (const pad of purchasePadViews(state))
    parts.push(
      `<circle cx="${pad.position.x}" cy="${pad.position.y}" r="46" fill="#4a90d9" fill-opacity="0.35" stroke="#4a90d9" stroke-width="4"/>`,
      label(pad.position.x, pad.position.y + 7, pad.id, 15),
    );
  const hub = helperHubPosition(state);
  const trash = trashPosition(state);
  parts.push(
    `<circle cx="${hub.x}" cy="${hub.y}" r="16" fill="#e0a030"/>`,
    label(hub.x, hub.y + 38, 'helper hub', 17),
    `<rect x="${trash.x - 32}" y="${trash.y - 32}" width="64" height="64" fill="#555"/>`,
    label(trash.x, trash.y + 54, 'trash', 17),
    `<circle cx="${GAME_CONFIG.cartStation.x}" cy="${GAME_CONFIG.cartStation.y}" r="14" fill="#999"/>`,
  );
  parts.push('</svg>');
  return parts.join('\n');
}
