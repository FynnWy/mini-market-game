import type { DepartmentView } from '../data/departments';

export type DepartmentLocale = 'en' | 'de';

export function departmentCondition(
  view: Pick<DepartmentView, 'stock' | 'waitingCustomers' | 'staffCount'>,
) {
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
    staff: (count: number) => `${count} seller${count === 1 ? '' : 's'}`,
    servingHere: 'Serving',
    helpingHere: 'Helping',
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
    staff: (count: number) => `${count} Verkäufer`,
    servingHere: 'Du bedienst',
    helpingHere: 'Du hilfst mit',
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
