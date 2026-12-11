import { t } from '../../i18n';
import { formatMoney } from '../data/currency';
import { productById } from '../data/products';
import type {
  DepartmentId,
  DepartmentOfferPreview,
  DepartmentOfferQuote,
  DepartmentStandView,
  DepartmentUpgrade,
  DepartmentUpgradeView,
  DepartmentView,
} from '../data/departments';
import type { BulkMode } from '../data/departmentEconomy';
import type { ProductId } from '../types';

const KINDS = ['quality', 'staff', 'speed'] as const;
const MODES = [1, 10, 'max'] as const;

// The local panel uses part of the shared contract. Quotes still come from the engine.
export type DepartmentPanelView = Pick<
  DepartmentView,
  | 'id'
  | 'productId'
  | 'qualityLevel'
  | 'staffCount'
  | 'maxStaff'
  | 'itemServiceMs'
  | 'developmentStage'
  | 'nextStageQuality'
> & {
  stands: readonly Pick<DepartmentStandView, 'productId' | 'salePrice'>[];
  upgrades: readonly Pick<
    DepartmentUpgradeView,
    'kind' | 'level' | 'maxLevel' | 'reason' | 'bulk'
  >[];
};

const COPY = {
  en: {
    title: 'Department upgrades',
    purchased: 'Upgrade purchased',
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
    closed: 'Not yet open',
    milestones: 'Milestones',
    changed: 'Offer changed. Check the updated price and try again.',
    kinds: { quality: 'Product quality', staff: 'Seller count', speed: 'Work speed' },
    compactKinds: { quality: 'Quality', staff: 'Sellers', speed: 'Speed' },
  },
  de: {
    title: 'Abteilungsupgrades',
    purchased: 'Upgrade gekauft',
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
    closed: 'Noch geschlossen',
    milestones: 'Meilensteine',
    changed: 'Angebot geändert. Prüfe den neuen Preis und versuche es erneut.',
    kinds: {
      quality: 'Produktqualität',
      staff: 'Verkäuferanzahl',
      speed: 'Arbeitsgeschwindigkeit',
    },
    compactKinds: { quality: 'Qualität', staff: 'Verkäufer', speed: 'Tempo' },
  },
};

export class DepartmentUpgradePanel {
  readonly element = document.createElement('dialog');
  private readonly title: HTMLElement;
  private readonly overview: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly progress: HTMLProgressElement;
  private readonly message: HTMLElement;
  private readonly modes: HTMLButtonElement[];
  private readonly rows: { level: HTMLElement; buy: HTMLButtonElement; reason: HTMLElement }[];
  private view?: DepartmentPanelView;
  private stand?: ProductId;
  private opener?: HTMLElement;
  private mode: BulkMode = 1;
  private readonly copy;
  private readonly seconds: Intl.NumberFormat;
  private readonly dollars: Intl.NumberFormat;

  constructor(
    host: HTMLElement,
    private readonly purchase: (
      id: DepartmentId,
      kind: DepartmentUpgrade,
      mode: BulkMode,
      quote?: DepartmentOfferQuote,
    ) => { ok: true } | { ok: false; reason: string },
    locale: keyof typeof COPY = 'en',
    private readonly name: (id: ProductId) => string = (id) => productById(id)?.name ?? id,
    private readonly preview?: (
      id: DepartmentId,
      kind: DepartmentUpgrade,
      mode: BulkMode,
    ) => DepartmentOfferPreview | null,
  ) {
    this.copy = COPY[locale];
    this.seconds = new Intl.NumberFormat(locale, {
      minimumFractionDigits: preview ? 2 : 0,
      maximumFractionDigits: 2,
    });
    this.dollars = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'USD',
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: 0,
    });
    this.element.className = 'department-panel department-panel-v2';
    if (preview) this.element.classList.add('ap4-department-panel');
    this.element.innerHTML =
      '<header><h2></h2><button class="department-close" type="button" autofocus>×</button></header><div class="ap2-overview"></div><div class="ap2-stage"><p></p><progress></progress></div><div class="ap2-modes" role="group"></div><ul></ul><p class="department-feedback" role="status"></p>';
    this.title = this.element.querySelector('h2')!;
    this.overview = this.element.querySelector('.ap2-overview')!;
    this.stage = this.element.querySelector('.ap2-stage p')!;
    this.progress = this.element.querySelector('progress')!;
    if (preview) {
      this.overview.hidden = true;
      this.stage.parentElement!.hidden = true;
    }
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
      row.querySelector('strong')!.textContent = (
        preview ? this.copy.compactKinds : this.copy.kinds
      )[kind];
      const buy = row.querySelector('button')!;
      if (preview) buy.innerHTML = '<strong></strong><small></small>';
      buy.dataset.departmentUpgrade = kind;
      this.element.querySelector('ul')!.append(row);
      return { level: row.querySelector('span')!, reason: row.querySelector('small')!, buy };
    });
    this.element.addEventListener('close', () => this.opener?.focus({ preventScroll: true }));
    host.append(this.element);
  }

  openForStand(
    views: readonly DepartmentPanelView[],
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

  update(view: DepartmentPanelView | undefined): void {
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
    this.title.textContent = this.name(this.preview ? this.stand! : view.productId);
    if (!this.preview) {
      const stands = view.stands.map(
        ({ productId, salePrice }) => `${this.name(productId)} ${formatMoney(salePrice)}`,
      );
      this.overview.textContent = `${copy.all} · ${stands.join(' · ')} (${copy.value})`;
      const next = view.nextStageQuality;
      this.stage.textContent = `${copy.stage} ${view.developmentStage} · ${next === null ? copy.complete : `${copy.next} ${next}`}`;
      this.progress.max = next ?? Math.max(1, view.qualityLevel);
      this.progress.value = view.qualityLevel;
      this.progress.setAttribute('aria-label', this.stage.textContent);
    }
    this.modes.forEach((button, index) =>
      button.setAttribute('aria-pressed', String(MODES[index] === this.mode)),
    );
    const details = [
      `${copy.level} ${view.qualityLevel}`,
      `${view.staffCount}/${view.maxStaff} · ${copy.staff}`,
      `${view.itemServiceMs === null ? '—' : this.seconds.format(view.itemServiceMs / 1000) + ' s'} · ${copy.speed}`,
    ];
    this.rows.forEach(({ level, buy, reason }, index) => {
      const kind = KINDS[index];
      const mode = this.mode;
      if (this.preview) {
        const offer = this.preview(view.id, kind, mode);
        const quote = offer?.available ? offer.quote : null;
        level.replaceChildren();
        if (offer) this.showOffer(level, offer);
        const price = offer?.levels ? this.dollars.format(offer.cost) : '—';
        const quantity = mode !== 1 && offer?.levels ? `×${offer.levels}` : '';
        buy.querySelector('strong')!.textContent = price;
        buy.querySelector('small')!.textContent = quantity;
        buy.disabled = !quote;
        buy.setAttribute(
          'aria-label',
          [copy.compactKinds[kind], price, quantity].filter(Boolean).join(' · '),
        );
        const blocked = t(offer?.reason) || (offer ? '' : copy.blocked);
        reason.textContent = blocked;
        reason.title = blocked;
        if (blocked) buy.setAttribute('aria-description', blocked);
        else buy.removeAttribute('aria-description');
        // This closure captures the exact object that rendered this purchase button.
        buy.onclick = quote ? () => this.buy(view.id, kind, mode, quote) : null;
        return;
      }
      const upgrade = view.upgrades.find((entry) => entry.kind === kind);
      const plan = upgrade?.bulk[mode];
      level.textContent = details[index];
      buy.textContent = plan?.levels ? `×${plan.levels} · ${this.dollars.format(plan.cost)}` : '×0';
      buy.disabled = !plan?.available || !plan.levels;
      buy.setAttribute('aria-label', `${copy.kinds[kind]} · ${buy.textContent}`);
      reason.textContent = buy.disabled
        ? (mode === 1 ? upgrade?.reason : undefined) ||
          (upgrade && upgrade.level >= upgrade.maxLevel ? copy.gate : copy.blocked)
        : '';
      buy.onclick = buy.disabled ? null : () => this.buy(view.id, kind, mode);
    });
  }

  private buy(
    id: DepartmentId,
    kind: DepartmentUpgrade,
    mode: BulkMode,
    quote?: DepartmentOfferQuote,
  ): void {
    const result = this.purchase(id, kind, mode, quote);
    this.message.textContent = result.ok
      ? this.copy.purchased
      : this.preview && result.reason === 'The offer changed'
        ? this.copy.changed
        : this.preview
          ? t(result.reason)
          : result.reason;
  }

  private showOffer(container: HTMLElement, offer: DepartmentOfferPreview): void {
    const units = (from: string | number, to: string | number) =>
      from === to ? String(from) : `${from} → ${to}`;
    const effect = document.createElement('b');
    effect.className = 'ap4-offer-effect';
    if (offer.kind === 'quality') {
      const product = offer.products.find(({ productId }) => productId === this.stand);
      if (product)
        effect.textContent = units(
          this.dollars.format(product.price.from),
          this.dollars.format(product.price.to),
        );
    } else if (offer.kind === 'staff') {
      effect.textContent = units(offer.sellers.from, offer.sellers.to);
    } else {
      const seconds = (ms: number) => `${this.seconds.format(ms / 1000)} s`;
      effect.textContent = units(
        seconds(offer.itemServiceMs.from),
        seconds(offer.itemServiceMs.to),
      );
    }
    container.append(effect);
  }
}
