import { formatMoney } from '../data/currency';
import { productById } from '../data/products';
import type { ProductId } from '../types';

const KINDS = ['quality', 'staff', 'speed'] as const;
const MODES = [1, 10, 'max'] as const;
type UpgradeKind = (typeof KINDS)[number];
export type DepartmentBulkMode = (typeof MODES)[number];

// Read-only subset of the v2 view used by this panel. The engine owns all quotes.
export interface DepartmentPanelView<Id extends string = string> {
  id: Id;
  productId: ProductId;
  qualityLevel: number;
  staffCount: number;
  maxStaff: number;
  serviceDurationMs: number;
  developmentStage: number;
  nextStageQuality: number | null;
  stands: readonly { productId: ProductId; salePrice: number }[];
  upgrades: readonly {
    kind: UpgradeKind;
    level: number;
    maxLevel: number;
    reason?: string;
    bulk: Readonly<
      Record<'1' | '10' | 'max', { levels: number; cost: number; available: boolean }>
    >;
  }[];
}

const COPY = {
  en: {
    title: 'Department upgrades',
    close: 'Close',
    quantity: 'Purchase quantity',
    all: 'Applies to',
    value: 'Per item',
    staff: 'Sellers per stand',
    speed: 'Service per item',
    stage: 'Stage',
    next: 'Next at product level',
    complete: 'Final milestone reached',
    level: 'Lv',
    blocked: 'Unavailable in this quantity',
    gate: 'Current limit reached',
    kinds: { quality: 'Product quality', staff: 'Seller count', speed: 'Work speed' },
  },
  de: {
    title: 'Abteilungsupgrades',
    close: 'Schließen',
    quantity: 'Kaufmenge',
    all: 'Gilt für',
    value: 'Pro Artikel',
    staff: 'Verkäufer pro Stand',
    speed: 'Bedienzeit pro Artikel',
    stage: 'Stadium',
    next: 'Weiter ab Produktstufe',
    complete: 'Letzter Meilenstein erreicht',
    level: 'Stufe',
    blocked: 'In dieser Menge nicht verfügbar',
    gate: 'Aktuelles Limit erreicht',
    kinds: {
      quality: 'Produktqualität',
      staff: 'Verkäuferanzahl',
      speed: 'Arbeitsgeschwindigkeit',
    },
  },
};

export class DepartmentUpgradePanel<Id extends string = string> {
  readonly element = document.createElement('dialog');
  private readonly title: HTMLElement;
  private readonly overview: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly progress: HTMLProgressElement;
  private readonly message: HTMLElement;
  private readonly modes: HTMLButtonElement[];
  private readonly rows: { level: HTMLElement; buy: HTMLButtonElement; reason: HTMLElement }[];
  private view?: DepartmentPanelView<Id>;
  private stand?: ProductId;
  private opener?: HTMLElement;
  private mode: DepartmentBulkMode = 1;
  private readonly copy;
  private readonly seconds: Intl.NumberFormat;
  private readonly dollars: Intl.NumberFormat;

  constructor(
    host: HTMLElement,
    private readonly purchase: (
      id: Id,
      kind: UpgradeKind,
      mode: DepartmentBulkMode,
    ) => { ok: true } | { ok: false; reason: string },
    locale: keyof typeof COPY = 'en',
    private readonly name: (id: ProductId) => string = (id) => productById(id)?.name ?? id,
  ) {
    this.copy = COPY[locale];
    this.seconds = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    this.dollars = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'USD',
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: 0,
    });
    this.element.className = 'department-panel department-panel-v2';
    this.element.innerHTML =
      '<header><h2></h2><button class="department-close" type="button" autofocus>×</button></header><div class="ap2-overview"></div><div class="ap2-stage"><p></p><progress></progress></div><div class="ap2-modes" role="group"></div><ul></ul><p class="department-feedback" role="status"></p>';
    this.title = this.element.querySelector('h2')!;
    this.overview = this.element.querySelector('.ap2-overview')!;
    this.stage = this.element.querySelector('.ap2-stage p')!;
    this.progress = this.element.querySelector('progress')!;
    this.message = this.element.querySelector('.department-feedback')!;
    this.element.setAttribute('aria-label', this.copy.title);
    const close = this.element.querySelector<HTMLButtonElement>('.department-close')!;
    close.setAttribute('aria-label', this.copy.close);
    close.onclick = () => this.element.close();
    const modes = this.element.querySelector('.ap2-modes')!;
    modes.setAttribute('aria-label', this.copy.quantity);
    this.modes = MODES.map((mode) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = mode === 'max' ? 'MAX' : `×${mode}`;
      button.onclick = () => {
        this.mode = mode;
        this.message.textContent = '';
        this.render();
      };
      modes.append(button);
      return button;
    });
    this.rows = KINDS.map((kind) => {
      const row = document.createElement('li');
      row.innerHTML =
        '<div><strong></strong><span></span><small class="department-reason"></small></div><button type="button"></button>';
      row.querySelector('strong')!.textContent = this.copy.kinds[kind];
      const buy = row.querySelector('button')!;
      buy.dataset.departmentUpgrade = kind;
      buy.onclick = () => {
        const view = this.view;
        if (!view?.upgrades.find((upgrade) => upgrade.kind === kind)?.bulk[this.mode].available)
          return;
        const result = this.purchase(view.id, kind, this.mode);
        this.message.textContent = result.ok ? '' : result.reason;
      };
      this.element.querySelector('ul')!.append(row);
      return { level: row.querySelector('span')!, reason: row.querySelector('small')!, buy };
    });
    this.element.addEventListener('close', () => this.opener?.focus({ preventScroll: true }));
    host.append(this.element);
  }

  openForStand(
    views: readonly DepartmentPanelView<Id>[],
    stand: ProductId,
    opener?: HTMLElement,
  ): boolean {
    const view = views.find((entry) => entry.stands.some(({ productId }) => productId === stand));
    if (!view) return false;
    this.mode = 1;
    this.stand = stand;
    this.opener = opener;
    this.message.textContent = '';
    this.update(view);
    if (!this.element.open) this.element.showModal();
    return true;
  }

  update(view: DepartmentPanelView<Id> | undefined): void {
    this.view = view;
    if (!view?.stands.some(({ productId }) => productId === this.stand)) {
      this.view = undefined;
      this.element.close();
      return;
    }
    this.render();
  }

  private render(): void {
    const view = this.view;
    if (!view) return;
    const { copy } = this;
    this.title.textContent = this.name(view.productId);
    const stands = view.stands.map(
      ({ productId, salePrice }) => `${this.name(productId)} ${formatMoney(salePrice)}`,
    );
    this.overview.textContent = `${copy.all} · ${stands.join(' · ')} (${copy.value})`;
    const next = view.nextStageQuality;
    this.stage.textContent = `${copy.stage} ${view.developmentStage} · ${next === null ? copy.complete : `${copy.next} ${next}`}`;
    this.progress.max = next ?? Math.max(1, view.qualityLevel);
    this.progress.value = view.qualityLevel;
    this.progress.setAttribute('aria-label', this.stage.textContent);
    this.modes.forEach((button, index) =>
      button.setAttribute('aria-pressed', String(MODES[index] === this.mode)),
    );
    const details = [
      `${copy.level} ${view.qualityLevel}`,
      `${view.staffCount}/${view.maxStaff} · ${copy.staff}`,
      `${this.seconds.format(view.serviceDurationMs / 1000)} s · ${copy.speed}`,
    ];
    this.rows.forEach(({ level, buy, reason }, index) => {
      const kind = KINDS[index];
      const upgrade = view.upgrades.find((entry) => entry.kind === kind);
      const plan = upgrade?.bulk[this.mode];
      level.textContent = details[index];
      buy.textContent = plan?.levels ? `×${plan.levels} · ${this.dollars.format(plan.cost)}` : '×0';
      buy.disabled = !plan?.available || !plan.levels;
      buy.setAttribute('aria-label', `${copy.kinds[kind]} · ${buy.textContent}`);
      reason.textContent = buy.disabled
        ? ((this.mode === 1 ? upgrade?.reason : undefined) ??
          (upgrade && upgrade.level >= upgrade.maxLevel ? copy.gate : copy.blocked))
        : '';
    });
  }
}
