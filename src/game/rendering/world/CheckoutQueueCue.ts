import type { Object3D, SpriteMaterial, Vector3 } from 'three';
import type { CustomerData } from '../../types';
import { departmentCopy, type DepartmentLocale } from '../../ui/DepartmentPresentation';
import { label, type WorldLabel } from './WorldKit';

export class CheckoutQueueCue {
  private sign?: WorldLabel;

  constructor(
    private readonly parent: Object3D,
    private readonly assistanceSpot: Vector3,
    private readonly locale: DepartmentLocale = 'en',
  ) {}

  update(customers: readonly CustomerData[], enabled: boolean): void {
    let waiting = 0;
    let serving = false;
    if (enabled) {
      for (const customer of customers) {
        if (customer.state === 'QUEUEING' && customer.path.length === 0) waiting++;
        if (customer.state === 'PAYING') serving = true;
      }
    }
    if (!waiting) {
      if (this.sign) this.sign.object.visible = false;
      return;
    }
    if (!this.sign) {
      this.sign = label(this.parent, '', 1.68, 0.2, {
        id: 'department:checkout-help',
        kind: 'action',
        mount: 'billboard',
      });
      this.sign.object.position.copy(this.assistanceSpot);
    }
    const copy = departmentCopy[this.locale];
    this.sign.object.visible = true;
    const message = this.locale === 'de' ? 'An der Kasse helfen' : 'Help at checkout';
    this.sign.setText(
      `${copy.waiting(waiting)} · ${message}`,
      '#fffcf4',
      serving ? '#27614c' : '#71460f',
    );
  }

  dispose(): void {
    if (!this.sign) return;
    const { object } = this.sign;
    object.removeFromParent();
    const surface = object.material as SpriteMaterial;
    surface.map?.dispose();
    surface.dispose();
    this.sign = undefined;
  }
}
