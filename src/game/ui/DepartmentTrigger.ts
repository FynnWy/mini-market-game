import type { DepartmentView } from '../data/departments';
import { departmentCopy, type DepartmentLocale } from './DepartmentPresentation';

type Anchor = { x: number; y: number; visible: boolean };

/** A single touch target near the projected stand. Use the existing camera projection. */
export class DepartmentTrigger<View = DepartmentView> {
  readonly element = document.createElement('button');
  private view?: View;

  constructor(
    host: HTMLElement,
    panel: { show(view: View, opener?: HTMLElement): void },
    locale: DepartmentLocale = 'en',
    beforeOpen: () => boolean = () => true,
    private readonly titleFor?: (view: View) => string,
  ) {
    const { title, upgrade } = departmentCopy[locale];
    this.element.type = 'button';
    this.element.className = 'department-trigger';
    this.element.textContent = upgrade;
    this.element.setAttribute('aria-label', `${title} · ${upgrade}`);
    this.element.setAttribute('aria-haspopup', 'dialog');
    this.element.hidden = true;
    this.element.onclick = () => {
      if (this.view && beforeOpen()) panel.show(this.view, this.element);
    };
    host.append(this.element);
  }

  update(view: View | undefined, anchor: Anchor | undefined): void {
    this.view = view;
    this.element.hidden = !view || !anchor?.visible;
    if (view && anchor?.visible) {
      const title = this.titleFor?.(view);
      if (title && this.element.getAttribute('aria-label') !== title)
        this.element.setAttribute('aria-label', title);
      this.element.style.transform = `translate(${Math.round(anchor.x)}px, ${Math.round(anchor.y)}px) translate(-50%, -50%)`;
    }
  }

  dispose(): void {
    this.element.remove();
  }
}
