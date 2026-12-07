/**
 * AP1B's structural input, kept local until integration can import Claude's
 * DepartmentView directly. The renderer never computes costs or availability.
 */
export interface DepartmentView {
  id: 'tomato';
  productId: 'tomato';
  position: { x: number; y: number };
  servicePosition: { x: number; y: number };
  qualityLevel: number;
  staffCount: number;
  speedLevel: number;
  developmentStage: number;
  nextStageQuality: number | null;
  salePrice: number;
  serviceDurationMs: number;
  maxStaff: number;
  stock: number;
  stockCapacity: number;
  waitingCustomers: number;
  activeServices: number;
  upgrades: readonly DepartmentUpgradeView[];
}

export type DepartmentUpgrade = 'quality' | 'staff' | 'speed';
export interface DepartmentUpgradeView {
  kind: DepartmentUpgrade;
  level: number;
  maxLevel: number;
  cost: number | null;
  available: boolean;
  reason?: string;
}
export type DepartmentCommandResult = { ok: true } | { ok: false; reason: string };
export type DepartmentLocale = 'en' | 'de';

export function departmentCondition(view: DepartmentView) {
  if (view.stock === 0) return 'restock';
  if (!view.waitingCustomers) return 'ready';
  if (!view.staffCount) return 'serve';
  // The contract gives counts, so the UI can show a queue but cannot attribute
  // a delay to an individual seller or predict how fast that queue will drain.
  return 'help';
}

export const departmentCopy = {
  en: {
    title: 'Tomato stand',
    close: 'Close',
    upgrade: 'Upgrades',
    price: 'Sale price',
    stage: 'Stand stage',
    nextStage: (level: number) => `Next stand improvement at quality ${level}`,
    stageComplete: 'All stand stages unlocked',
    stock: 'Stock',
    waiting: (count: number) => `${count} waiting`,
    serving: (count: number) => `${count} in service`,
    restock: 'Bring tomatoes',
    serve: 'Serve here',
    help: 'Help here',
    ready: '',
    max: 'Max',
    blocked: 'Unavailable',
    purchase: 'Buy',
    level: (level: number, max: number) => `Level ${level} / ${max}`,
    qualities: {
      quality: ['Quality', 'Raises the sale price'],
      staff: ['Sellers', 'Serve more customers at once'],
      speed: ['Service speed', 'Finish each service sooner'],
    },
  },
  de: {
    title: 'Tomatenstand',
    close: 'Schließen',
    upgrade: 'Upgrades',
    price: 'Verkaufspreis',
    stage: 'Standstufe',
    nextStage: (level: number) => `Nächster Ausbau ab Qualität ${level}`,
    stageComplete: 'Alle Standstufen freigeschaltet',
    stock: 'Bestand',
    waiting: (count: number) => `${count} warten`,
    serving: (count: number) => `${count} in Bedienung`,
    restock: 'Tomaten bringen',
    serve: 'Hier bedienen',
    help: 'Hier mithelfen',
    ready: '',
    max: 'Max.',
    blocked: 'Nicht verfügbar',
    purchase: 'Kaufen',
    level: (level: number, max: number) => `Stufe ${level} / ${max}`,
    qualities: {
      quality: ['Qualität', 'Erhöht den Verkaufspreis'],
      staff: ['Verkäufer', 'Mehr Kunden gleichzeitig bedienen'],
      speed: ['Bedientempo', 'Jeden Kunden schneller bedienen'],
    },
  },
} as const;
