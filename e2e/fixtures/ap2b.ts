import '../../styles/department-panel.css';
import { productById } from '../../src/game/data/products';
import {
  DepartmentUpgradePanel,
  type DepartmentPanelView,
} from '../../src/game/ui/DepartmentUpgradePanel';
import { IncomeRate } from '../../src/game/ui/IncomeRate';
import type { ProductId } from '../../src/game/types';

const ids = ['tomato', 'egg', 'corn', 'coffee', 'berry', 'garden', 'bakery', 'dairy'] as const;
const families: readonly (readonly ProductId[])[] = [
  ['tomato', 'tomatoPaste'],
  ['egg'],
  ['corn', 'grilledCorn'],
  ['coffee', 'groundCoffee'],
  ['strawberry', 'jam'],
  ['carrot', 'carrotJuice'],
  ['wheat', 'bread'],
  ['milk', 'cheese'],
];
const views: DepartmentPanelView[] = families.map(([primary, ...other], index) => ({
  id: ids[index],
  productId: primary,
  qualityLevel: primary === 'milk' ? 500 : 9,
  staffCount: 2,
  maxStaff: 3,
  itemServiceMs: 1800,
  developmentStage: primary === 'milk' ? 14 : 1,
  nextStageQuality: primary === 'milk' ? null : 10,
  stands: [primary, ...other].map((productId, index) => ({
    productId,
    salePrice: index ? 26 : 12,
  })),
  upgrades: (['quality', 'staff', 'speed'] as const).map((kind) => ({
    kind,
    level: kind === 'quality' && primary === 'milk' ? 500 : 2,
    maxLevel: kind === 'quality' ? 500 : 3,
    bulk: {
      1: { levels: 1, cost: 450, available: !(kind === 'quality' && primary === 'milk') },
      10: {
        levels: kind === 'quality' && primary !== 'milk' ? 10 : 0,
        cost: 6800,
        available: kind === 'quality' && primary !== 'milk',
      },
      max: {
        levels: kind === 'quality' ? (primary === 'milk' ? 0 : 24) : 1,
        cost: 15100,
        available: !(kind === 'quality' && primary === 'milk'),
      },
    },
  })),
}));
const dairyQuality = views.at(-1)!.upgrades[0];
dairyQuality.bulk = {
  1: { levels: 0, cost: 0, available: false },
  10: { levels: 0, cost: 0, available: false },
  max: { levels: 0, cost: 0, available: false },
};
const panel = new DepartmentUpgradePanel(document.body, (id, kind, mode) => {
  document.body.dataset.purchase = `${id}:${kind}:${mode}`;
  if (kind === 'speed') return { ok: false, reason: 'Quote changed. Try again.' };
  return { ok: true };
});
const income = new IncomeRate(document.querySelector('#account')!.parentElement!);
const params = new URLSearchParams(location.search);
income.update(
  params.has('income')
    ? { perMinute: 1250, measuredMs: params.has('partial') ? 25000 : 60000, windowMs: 60000 }
    : undefined,
);
for (const view of views) {
  for (const stand of view.stands) {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.minHeight = '44px';
    button.dataset.stand = stand.productId;
    button.textContent = productById(stand.productId)!.name;
    button.onclick = () => panel.openForStand(views, stand.productId, button);
    document.querySelector('#stands')!.append(button);
  }
}
