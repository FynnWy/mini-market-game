import { formatMoney } from '../data/currency';

/** Present an engine-supplied rate. Undefined keeps the slot out of the HUD. */
export class IncomeRate {
  readonly element = document.createElement('small');

  constructor(host: HTMLElement) {
    this.element.className = 'ap2-income';
    this.element.hidden = true;
    host.append(this.element);
  }

  update(rate?: { perMinute: number; measuredMs: number; windowMs: number }): void {
    this.element.hidden = !rate || rate.measuredMs < rate.windowMs;
    if (rate && !this.element.hidden) {
      const text = `${formatMoney(rate.perMinute)} / min`;
      if (text !== this.element.textContent) this.element.textContent = text;
    }
  }
}
