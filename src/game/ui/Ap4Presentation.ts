import { t } from '../../i18n';
import { AP4_ECONOMY } from '../data/ap4Economy';
import { PRODUCTS } from '../data/products';
import { ap4UpgradeCategory, deliveryRate } from '../data/supplyEconomy';
import { upgradeLimit } from '../data/upgrades';
import type { GameState, UpgradeDefinition, UpgradeId } from '../types';

export const AP4_LABELS = {
  products: 'Products',
  productsDetail: 'List products to receive them ready for sale.',
  delivery: 'Delivery rate',
  worker: 'Stock worker',
  workers: 'Stock workers',
  carry: 'Stock worker capacity',
  speed: 'Stock worker speed',
  expansion: 'Expand the supermarket',
  pickup: 'Stop briefly to pick up',
  receiving: 'Pick up at receiving',
  available: 'Pallet available',
  waiting: 'Pallet empty or reserved',
  returnTitle: 'Return goods',
  returnDetail: 'Stay on the circle for one second to put your basket back on its pallets.',
  returnEmpty: 'Bring surplus goods here to return them to their pallets.',
  start: 'Your first delivery',
  startDetail: 'Follow the arrow to the tomato pallet in receiving.',
  stopDetail: 'Stand still for 200 ms on the pickup circle.',
  carrying: 'Pick up, stock and serve',
  shopperArea: 'Supermarket game world. Use your movement keys or the touch joystick.',
  helpIntro:
    'Stop briefly by a pallet to pick up goods. Fill the stand, serve shoppers and collect their payment.',
  helpReceiving:
    'Delivery fills listed pallets automatically. Stock workers carry goods to the stands and return leftovers. List new products in Manage → Products.',
  reset: 'This will erase your AP4 market on this device. This cannot be undone.',
};

const listingProduct = (id: UpgradeId) =>
  PRODUCTS.find(({ unlockUpgrade }) => unlockUpgrade === id);
const listingTitles: Partial<Record<UpgradeId, string>> = {
  eggPlots: 'List eggs',
  corn: 'List corn',
  strawberryBeds: 'List strawberries',
  wheatPlots: 'List wheat',
  pasteMachine: 'List tomato cans',
  coffeeMachine: 'List ground coffee',
  grillMachine: 'List grilled corn',
  jamKettle: 'List strawberry jam',
  breadOven: 'List fresh bread',
  juicePress: 'List carrot juice',
  dairyMachine: 'List cheese',
};
const rename: Partial<Record<UpgradeId, string>> = {
  machineSpeed: AP4_LABELS.delivery,
  helpers: AP4_LABELS.worker,
  helperCapacity: AP4_LABELS.carry,
  helperSpeed: AP4_LABELS.speed,
  expansion: AP4_LABELS.expansion,
};
export const ap4UpgradeName = (upgrade: UpgradeDefinition) =>
  listingTitles[upgrade.id] ?? rename[upgrade.id] ?? upgrade.name;

export function ap4UpgradeDisplay(state: GameState, upgrade: UpgradeDefinition) {
  const { id } = upgrade;
  const level = state.upgrades[id];
  const limit = upgradeLimit(state, id);
  const next = Math.min(limit, level + 1);
  const status = `${level} / ${limit}`;
  if (ap4UpgradeCategory(upgrade) === 'farms') {
    const product = listingProduct(id);
    return {
      current: level ? 'Listed' : 'Not listed',
      next: product?.plural ?? 'Listed',
      detail: 'Opens this stand and adds its pallet to the delivery schedule.',
      level: status,
    };
  }
  if (id === 'machineSpeed') {
    const rate = (speed: number) =>
      deliveryRate({ ...state, upgrades: { ...state.upgrades, machineSpeed: speed } });
    return {
      current: `${rate(level).toLocaleString(undefined, { maximumFractionDigits: 1 })} / min`,
      next: `${rate(next).toLocaleString(undefined, { maximumFractionDigits: 1 })} / min`,
      detail: 'Each level increases the shared rate for refilling listed pallets.',
      level: status,
    };
  }
  if (id === 'helpers') {
    const cap = AP4_ECONOMY.stockWorkers.cap;
    const workers = (count: number) =>
      `${count} ${t(count === 1 ? AP4_LABELS.worker : AP4_LABELS.workers)}`;
    return {
      current: level > cap ? `${workers(level)} · ${t('Existing team')}` : workers(level),
      next: level < limit ? workers(next) : '—',
      detail: t(
        'Each stock worker carries goods from receiving to the stands and returns leftovers.',
      ),
      level: `${level} / ${cap}`,
    };
  }
  if (id === 'expansion')
    return {
      current: `${t('Expansion')} ${level}`,
      next: `${t('Expansion')} ${next}`,
      detail: 'Extend the building, add parking bays and open new departments.',
      level: status,
    };
}
