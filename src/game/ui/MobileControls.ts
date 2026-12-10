import type { Vec2 } from '../types';

const TAP_SLOP = 9;
const TAP_MS = 450;

/** Fixed thumbstick on touch screens, or a floating stick when dragging the world. */
export class MobileControls {
  readonly vector: Vec2 = { x: 0, y: 0 };
  private pointer: number | null = null;
  private center: Vec2 = { x: 0, y: 0 };
  private readonly knob: HTMLElement;
  private readonly events = new AbortController();
  private floating = false;
  private tap?: { x: number; y: number; at: number; release(x: number, y: number): void };
  private captureTarget: HTMLElement | null = null;

  constructor(
    private readonly element: HTMLElement,
    surface: HTMLElement,
    canMove: () => boolean,
    prepareTap?: (x: number, y: number) => ((x: number, y: number) => void) | undefined,
  ) {
    this.knob = element.querySelector('.joystick-knob')!;
    const options = { signal: this.events.signal };
    if (prepareTap)
      window.addEventListener(
        'pointerdown',
        (event) => {
          if (this.pointer !== null && event.pointerId !== this.pointer) this.tap = undefined;
        },
        { ...options, capture: true },
      );
    const start = (event: PointerEvent, floating: boolean) => {
      if (this.pointer !== null || event.button !== 0 || !canMove()) return;
      event.preventDefault();
      surface.focus({ preventScroll: true });
      this.pointer = event.pointerId;
      this.floating = floating;
      const release = floating && event.isPrimary && prepareTap?.(event.clientX, event.clientY);
      if (release) this.tap = { x: event.clientX, y: event.clientY, at: event.timeStamp, release };
      this.captureTarget = event.currentTarget as HTMLElement;
      this.captureTarget.setPointerCapture(event.pointerId);
      if (floating) {
        const parent = element.parentElement!.getBoundingClientRect();
        element.classList.add('dragging-surface');
        element.style.display = 'flex';
        element.style.left = `${Math.max(0, Math.min(parent.width - element.clientWidth, event.clientX - parent.left - element.clientWidth / 2))}px`;
        element.style.top = `${Math.max(0, Math.min(parent.height - element.clientHeight, event.clientY - parent.top - element.clientHeight / 2))}px`;
      }
      const box = element.getBoundingClientRect();
      this.center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      // At screen edges, a tap must not move the player just because the stick was clamped.
      if (floating) this.center = { x: event.clientX, y: event.clientY };
      this.move(event);
    };
    element.addEventListener('pointerdown', (event) => start(event, false), options);
    surface.addEventListener('pointerdown', (event) => start(event, true), options);
    window.addEventListener('pointermove', (event) => this.move(event), options);
    const release = (event: PointerEvent) => {
      if (event.pointerId === this.pointer) this.reset();
    };
    window.addEventListener(
      'pointerup',
      (event) => {
        if (event.pointerId !== this.pointer) return;
        const tap = this.tap;
        this.reset();
        if (
          tap &&
          canMove() &&
          event.timeStamp - tap.at <= TAP_MS &&
          Math.hypot(event.clientX - tap.x, event.clientY - tap.y) <= TAP_SLOP
        )
          tap.release(event.clientX, event.clientY);
      },
      options,
    );
    window.addEventListener('pointercancel', release, options);
    element.addEventListener('lostpointercapture', release, options);
    surface.addEventListener('lostpointercapture', release, options);
  }

  reset(): void {
    const pointer = this.pointer;
    this.pointer = null;
    this.tap = undefined;
    if (pointer !== null && this.captureTarget?.hasPointerCapture(pointer))
      this.captureTarget.releasePointerCapture(pointer);
    this.captureTarget = null;
    this.vector.x = 0;
    this.vector.y = 0;
    this.knob.style.transform = 'translate(0, 0)';
    this.element.classList.remove('active');
    if (this.floating) {
      this.element.classList.remove('dragging-surface');
      this.element.style.removeProperty('display');
      this.element.style.removeProperty('left');
      this.element.style.removeProperty('top');
      this.floating = false;
    }
  }

  dispose(): void {
    this.reset();
    this.events.abort();
  }

  private move(event: PointerEvent): void {
    if (event.pointerId !== this.pointer) return;
    event.preventDefault();
    const dx = event.clientX - this.center.x;
    const dy = event.clientY - this.center.y;
    const radius = this.element.clientWidth * 0.3;
    const distance = Math.hypot(dx, dy);
    if (this.tap && distance <= TAP_SLOP) return;
    this.tap = undefined;
    const scale = Math.min(1, radius / (distance || 1));
    const magnitude = Math.max(0, (Math.min(1, distance / radius) - 0.12) / 0.88);
    this.vector.x = distance ? (dx / distance) * magnitude : 0;
    this.vector.y = distance ? (dy / distance) * magnitude : 0;
    this.knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    this.element.classList.add('active');
  }
}
