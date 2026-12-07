import type {
  DepartmentCommandResult,
  DepartmentUpgrade,
  DepartmentView,
} from '../data/departments';
import { formatMoney } from '../data/currency';
import {
  departmentCondition,
  departmentCopy,
  type DepartmentLocale,
} from './DepartmentPresentation';

const UPGRADE_KINDS = ['quality', 'staff', 'speed'] as const;

export class DepartmentPanel {
  readonly element = document.createElement('dialog');
  private readonly body = document.createElement('div');
  private readonly feedback = document.createElement('p');
  private readonly rows = new Map<
    DepartmentUpgrade,
    { row: HTMLLIElement; level: HTMLSpanElement; reason: HTMLElement; button: HTMLButtonElement }
  >();
  private view?: DepartmentView;
  private opener?: HTMLElement;
  private readonly copy;
  private readonly secondsFormat: Intl.NumberFormat;

  constructor(
    host: HTMLElement,
    private readonly purchase: (
      id: DepartmentView['id'],
      kind: DepartmentUpgrade,
    ) => DepartmentCommandResult,
    locale: DepartmentLocale = 'en',
  ) {
    this.copy = departmentCopy[locale];
    this.secondsFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    this.element.className = 'department-panel';
    this.element.setAttribute('aria-label', this.copy.title);
    const header = document.createElement('header');
    const title = document.createElement('h2');
    title.textContent = this.copy.title;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'department-close';
    close.textContent = '×';
    close.setAttribute('aria-label', this.copy.close);
    close.autofocus = true;
    close.onclick = () => this.close();
    header.append(title, close);

    const list = document.createElement('ul');
    for (const kind of UPGRADE_KINDS) {
      const row = document.createElement('li');
      const details = document.createElement('div');
      const title = document.createElement('strong');
      const [label, benefit] = this.copy.qualities[kind];
      title.textContent = label;
      const level = document.createElement('span');
      const help = document.createElement('small');
      help.textContent = benefit;
      const reason = document.createElement('small');
      reason.className = 'department-reason';
      details.append(title, level, help, reason);

      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.departmentUpgrade = kind;
      button.onclick = () => {
        if (!this.view?.upgrades.find((upgrade) => upgrade.kind === kind)?.available) return;
        const result = this.purchase(this.view.id, kind);
        this.feedback.textContent = result.ok ? '' : result.reason;
      };
      row.append(details, button);
      list.append(row);
      this.rows.set(kind, { row, level, reason, button });
    }
    this.feedback.className = 'department-feedback';
    this.feedback.setAttribute('role', 'status');
    this.element.append(header, this.body, list, this.feedback);
    this.element.addEventListener('close', () => {
      if (this.opener?.isConnected) this.opener.focus({ preventScroll: true });
      this.opener = undefined;
    });
    this.element.addEventListener('click', (event) => {
      if (event.target !== this.element) return;
      const bounds = this.element.getBoundingClientRect();
      if (
        event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom
      )
        this.close();
    });
    host.append(this.element);
  }

  show(view: DepartmentView, opener?: HTMLElement): void {
    this.feedback.textContent = '';
    if (!this.element.open) {
      this.opener = opener;
      this.element.showModal();
    }
    this.update(view);
  }

  update(view: DepartmentView | undefined): void {
    this.view = view;
    if (!view) {
      this.close();
      return;
    }
    if (!this.element.open) return;
    const copy = this.copy;
    const condition = departmentCondition(view);
    const overview = `${copy.price} ${formatMoney(view.salePrice)} · ${copy.stock} ${view.stock}/${view.stockCapacity}`;
    const demand = [copy.waiting(view.waitingCustomers), copy.serving(view.activeServices)];
    if (condition !== 'ready') demand.push(copy[condition]);
    const next =
      view.nextStageQuality === null ? copy.stageComplete : copy.nextStage(view.nextStageQuality);
    const summary = [
      overview,
      demand.join(' · '),
      `${copy.stage} ${view.developmentStage} · ${next}`,
    ];
    if (this.body.dataset.summary !== summary.join('\n')) {
      this.body.dataset.summary = summary.join('\n');
      this.body.replaceChildren(
        ...summary.map((line) => {
          const paragraph = document.createElement('p');
          paragraph.textContent = line;
          return paragraph;
        }),
      );
    }
    const seconds = this.secondsFormat.format(view.serviceDurationMs / 1000);
    for (const [kind, { row, button, reason, level }] of this.rows) {
      const upgrade = view.upgrades.find((entry) => entry.kind === kind);
      const price = !upgrade
        ? copy.blocked
        : upgrade.cost === null
          ? copy.max
          : formatMoney(upgrade.cost);
      const value =
        kind === 'staff'
          ? `${view.staffCount}/${view.maxStaff}`
          : kind === 'speed'
            ? `${seconds} s`
            : formatMoney(view.salePrice);
      level.textContent = upgrade
        ? `${copy.level(upgrade.level, upgrade.maxLevel)} · ${value}`
        : value;
      // Staff and speed address a queue only if there are goods to serve.
      row.dataset.relieveQueue = String(
        upgrade?.cost != null &&
          ((condition === 'help' && kind !== 'quality') ||
            (condition === 'serve' && kind === 'staff')),
      );
      button.textContent = price;
      button.disabled = !upgrade?.available || upgrade.cost === null;
      button.setAttribute('aria-label', `${copy.purchase} ${copy.qualities[kind][0]} · ${price}`);
      reason.textContent =
        button.disabled && upgrade?.cost != null ? upgrade.reason || copy.blocked : '';
    }
  }

  close(): void {
    if (this.element.open) this.element.close();
  }

  dispose(): void {
    this.close();
    this.element.remove();
  }
}
