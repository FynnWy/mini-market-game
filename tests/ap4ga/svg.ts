/**
 * AP4G-A: to-scale floor-plan diagrams (SVG) of layout 8 and the candidate plans, one panel per
 * stage.
 * World units are drawn at `scale` pixels each; every panel shows the same world window.
 */
import type { Rect } from '../../src/game/data/worldLayout';
import type { Vec2 } from '../../src/game/types';

export type ShapeKind =
  | 'future'
  | 'floor'
  | 'receiving'
  | 'office'
  | 'vault'
  | 'wall'
  | 'rack'
  | 'stand'
  | 'counter'
  | 'bake';
export interface Shape {
  kind: ShapeKind;
  rect: Rect;
  fill?: string;
  label?: string;
}
export interface Panel {
  title: string;
  subtitle?: string;
  shapes: Shape[];
  dots?: Vec2[];
  /** Pallet places (pick points). */
  picks?: Vec2[];
  doors?: Array<{ from: Vec2; to: Vec2 }>;
}

const STYLE: Record<ShapeKind, string> = {
  future: 'fill="none" stroke="#9a9a9a" stroke-dasharray="6 4" stroke-width="1"',
  floor: 'fill="#f4efe4" stroke="none"',
  receiving: 'fill="#dcd5c5" stroke="none"',
  office: 'fill="#e3ebf4" stroke="none"',
  vault: 'fill="#c7d3df" stroke="none"',
  wall: 'fill="#4a4a4a" stroke="none"',
  rack: 'fill="#9c7b55" stroke="none"',
  stand: 'stroke="#333" stroke-width="0.6"',
  counter: 'fill="#2f3b4a" stroke="none"',
  bake: 'fill="#7a4b2a" stroke="#333" stroke-width="0.6"',
};
const ORDER: ShapeKind[] = [
  'future',
  'floor',
  'receiving',
  'office',
  'vault',
  'rack',
  'wall',
  'stand',
  'bake',
  'counter',
];
const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function svgPanels(
  title: string,
  panels: Panel[],
  window: Rect,
  scale: number,
  columns = 2,
): string {
  const width = (window.right - window.left) * scale;
  const height = (window.bottom - window.top) * scale;
  const header = 34;
  const gap = 14;
  const caption = 30;
  const cellW = width + gap;
  const cellH = height + caption + gap;
  const rows = Math.ceil(panels.length / columns);
  const totalW = columns * cellW + gap;
  const totalH = header + rows * cellH + 60;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(totalW)}" height="${Math.round(totalH)}" viewBox="0 0 ${Math.round(totalW)} ${Math.round(totalH)}" font-family="Helvetica, Arial, sans-serif">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    `<text x="${gap}" y="22" font-size="16" font-weight="bold" fill="#222">${escape(title)}</text>`,
  ];
  panels.forEach((panel, index) => {
    const ox = gap + (index % columns) * cellW;
    const oy = header + Math.floor(index / columns) * cellH;
    const X = (x: number) => (ox + (x - window.left) * scale).toFixed(1);
    const Y = (y: number) => (oy + caption + (y - window.top) * scale).toFixed(1);
    const W = (r: Rect) => ((r.right - r.left) * scale).toFixed(1);
    const H = (r: Rect) => ((r.bottom - r.top) * scale).toFixed(1);
    parts.push(
      `<text x="${ox}" y="${oy + 13}" font-size="12" font-weight="bold" fill="#222">${escape(panel.title)}</text>`,
    );
    if (panel.subtitle)
      parts.push(
        `<text x="${ox}" y="${oy + 26}" font-size="10" fill="#555">${escape(panel.subtitle)}</text>`,
      );
    parts.push(
      `<rect x="${X(window.left)}" y="${Y(window.top)}" width="${width.toFixed(1)}" height="${height.toFixed(1)}" fill="#e9eef0" stroke="#ccc" stroke-width="0.5"/>`,
    );
    for (const kind of ORDER)
      for (const shape of panel.shapes.filter((entry) => entry.kind === kind)) {
        const fill = shape.fill ? ` fill="${shape.fill}"` : '';
        parts.push(
          `<rect x="${X(shape.rect.left)}" y="${Y(shape.rect.top)}" width="${W(shape.rect)}" height="${H(shape.rect)}" ${STYLE[kind]}${fill}/>`,
        );
        if (shape.label)
          parts.push(
            `<text x="${X((shape.rect.left + shape.rect.right) / 2)}" y="${(Number(Y((shape.rect.top + shape.rect.bottom) / 2)) + 3).toFixed(1)}" font-size="7.5" text-anchor="middle" fill="#111">${escape(shape.label)}</text>`,
          );
      }
    for (const door of panel.doors ?? [])
      parts.push(
        `<line x1="${X(door.from.x)}" y1="${Y(door.from.y)}" x2="${X(door.to.x)}" y2="${Y(door.to.y)}" stroke="#2e9e4f" stroke-width="3"/>`,
      );
    for (const pick of panel.picks ?? [])
      parts.push(`<circle cx="${X(pick.x)}" cy="${Y(pick.y)}" r="2.2" fill="#8a5a2b"/>`);
    for (const dot of panel.dots ?? [])
      parts.push(`<circle cx="${X(dot.x)}" cy="${Y(dot.y)}" r="1.6" fill="#3b6fb6"/>`);
    // Scale bar: 200 world units.
    const barY = Number(Y(window.bottom)) - 8;
    const barX = Number(X(window.right)) - 200 * scale - 10;
    parts.push(
      `<line x1="${barX}" y1="${barY}" x2="${barX + 200 * scale}" y2="${barY}" stroke="#222" stroke-width="2"/>`,
      `<text x="${barX + 100 * scale}" y="${barY - 4}" font-size="8" text-anchor="middle" fill="#222">200 units</text>`,
    );
  });
  const legendY = header + rows * cellH + 18;
  const legend: Array<[string, string]> = [
    ['#f4efe4', 'open floor'],
    ['#dcd5c5', 'receiving (staff)'],
    ['#e3ebf4', 'office'],
    ['#4a4a4a', 'wall'],
    ['#2f3b4a', 'checkout counter'],
    ['#7a4b2a', 'bake station / oven'],
    ['#3b6fb6', 'snake slots'],
    ['#8a5a2b', 'pallet places'],
    ['#2e9e4f', 'doors'],
  ];
  const perRow = Math.max(1, Math.floor((totalW - gap) / 125));
  legend.forEach(([color, text], index) => {
    const x = gap + (index % perRow) * 125;
    const y = legendY + Math.floor(index / perRow) * 16;
    parts.push(
      `<rect x="${x}" y="${y - 9}" width="12" height="10" fill="${color}" stroke="#999" stroke-width="0.5"/>`,
      `<text x="${x + 16}" y="${y}" font-size="10" fill="#333">${escape(text)}</text>`,
    );
  });
  const noteY = legendY + Math.ceil(legend.length / perRow) * 16;
  parts.push(
    `<text x="${gap}" y="${noteY}" font-size="10" fill="#333">Dashed outline: floor of a later stage. Stands are coloured by department; 1 world unit = ${scale} px.</text>`,
  );
  parts.push('</svg>');
  return parts.join('\n') + '\n';
}
