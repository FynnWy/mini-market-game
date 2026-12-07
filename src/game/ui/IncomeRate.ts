import { formatMoney } from '../data/currency';

/** Present an engine-supplied rate. Undefined keeps the slot out of the HUD. */
export class IncomeRate {
  readonly element = document.createElement('small');

  constructor(host: HTMLElement) {
    this.element.className = 'ap2-income';
    this.element.hidden = true;
    host.append(this.element);
  }

  update(perMinute?: number): void {
    const visible = perMinute !== undefined && Number.isFinite(perMinute) && perMinute >= 0;
    this.element.hidden = !visible;
    if (visible) this.element.textContent = `${formatMoney(perMinute)} / min`;
  }
}
