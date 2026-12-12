import { marketSnapshot } from './Ap4Session';
import { ap4UpgradeName } from './ui/Ap4Presentation';
import type { PalletView } from './systems/SupplySystem';
import type { Ap4LayoutView } from './data/ap4Layout';
import { cartCapacity, upgradeById } from './data/upgrades';
import type { Layout9View } from './data/layout9View';
import { compactLayout, geometryKey } from './data/layout';
import { heldAction, CONTROL_ACTIONS } from './data/movement';
import { getLanguage, t } from '../i18n';
import { palletsAt } from './rendering/world/ReceivingDisplays';
import { AP3C_CURVES } from './data/demandEconomy';
import { formatMoney } from './data/currency';
import type { LaneOffer } from './rendering/world/ap3c/Presentation';
import { Vector2 } from 'three';
import { DepartmentPanel } from './ui/DepartmentPanel';
import { DepartmentTrigger } from './ui/DepartmentTrigger';
import {
  departmentPosition,
  type DepartmentId,
  type DepartmentStandView,
  type DepartmentUpgrade,
  type DepartmentView,
} from './data/departments';
import { productById } from './data/products';
import { DepartmentUpgradePanel } from './ui/DepartmentUpgradePanel';
import { IncomeRate } from './ui/IncomeRate';
import { GAME_CONFIG } from './data/gameConfig';
import type { AudioManager } from './managers/AudioManager';
import { WorldRenderer } from './rendering/WorldRenderer';
import { CASH_FLIGHT_MS } from './rendering/world/RewardEffects';
import type { GameEngine } from './systems/GameEngine';
import type { SaveSystem } from './systems/SaveSystem';
import { FloatingText } from './ui/FloatingText';
import type { Hud } from './ui/Hud';
import { MobileControls } from './ui/MobileControls';
import { guidanceTarget } from './systems/BusinessInsights';
import type { GameEvent, GameState, ProductId, Vec2 } from './types';

type LocalDepartment = { family: DepartmentView; stand: DepartmentStandView };

interface RuntimeServices {
  engine: GameEngine;
  save: SaveSystem;
  audio: AudioManager;
  hud: Hud;
  refreshMenus?(): void;
  persistSnapshot?(snapshot: GameState): boolean;
  departmentDialog?: { opened(): boolean; closed(): void };
}

/** Rendering and lifecycle adapter; game rules and save format are renderer-independent. */
export class GameRuntime {
  readonly world: WorldRenderer;
  private readonly controls: MobileControls;
  private readonly floating: FloatingText;
  private readonly departmentPanel?: DepartmentPanel;
  private readonly departmentTrigger?: DepartmentTrigger;
  private readonly ap2Panel?: DepartmentUpgradePanel;
  private readonly ap2Trigger?: DepartmentTrigger<LocalDepartment>;
  private readonly standButtons = new Map<ProductId, HTMLButtonElement>();
  private readonly income?: IncomeRate;
  private readonly laneButton?: HTMLButtonElement;
  private activeDepartment?: LocalDepartment;
  private readonly localPurchases: {
    id: DepartmentId;
    kind: DepartmentUpgrade;
    position: Vec2;
    product: ProductId;
  }[] = [];
  private ap2Views: readonly DepartmentView[] = [];
  private readonly departmentViewport = new Vector2();
  private readonly guide = document.querySelector<HTMLElement>('#goal-guide')!;
  private readonly guideArrow = this.guide.querySelector<HTMLElement>('span')!;
  private readonly guideLabel = this.guide.querySelector('small')!;
  private readonly guideViewport = new Vector2();
  private guideAnchor?: Vec2;
  private readonly keys = new Set<string>();
  private readonly sprintButton = document.querySelector<HTMLButtonElement>('#sprint-button')!;
  private sprintPointer: number | null = null;
  private sprintKey = false;
  private readonly events = new AbortController();
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly resizeObserver: ResizeObserver;
  private frame = 0;
  private previousTime = 0;
  private animationTime = 0;
  private saveTimer = 0;
  private hudTimer = 0;
  private renderTimer = 0;
  private paused = false;
  private controlsBlocked = false;
  private contextLost = false;
  private fps = 60;
  private ap4Layout?: Ap4LayoutView | Layout9View;
  private ap4LayoutKey = '';
  private ap4Pallets: readonly PalletView[] = [];
  private readonly debug = new URLSearchParams(location.search).get('debug') === 'true';

  constructor(
    host: HTMLElement,
    private readonly services: RuntimeServices,
  ) {
    this.ap4Layout = services.engine.getLayout9() ?? services.engine.getAp4Layout() ?? undefined;
    this.guide.classList.toggle(
      'goal-guide--bounded',
      Boolean(this.ap4Layout && 'modules' in this.ap4Layout),
    );
    this.world = new WorldRenderer(host, services.engine.state, this.ap4Layout);
    this.controls = new MobileControls(
      document.querySelector('#joystick')!,
      host,
      () => !this.inputBlocked,
      this.ap4Layout
        ? (x, y) => {
            if (document.querySelector('dialog[open]')) return;
            const product = this.world.departmentAt(x, y);
            if (!product) return;
            return (endX, endY) => {
              if (this.world.departmentAt(endX, endY) === product) this.openAp4Stand(product);
            };
          }
        : undefined,
    );
    this.floating = new FloatingText(host, (x, y, elevation) =>
      this.world.screenPosition(x, y, elevation),
    );
    this.resizeObserver = new ResizeObserver(() => this.world.resize());
    this.resizeObserver.observe(host);
    const options = { signal: this.events.signal };
    const { departmentDialog, engine, hud } = services;
    if (departmentDialog && engine.state.ap2) {
      const overlay = host.parentElement!;
      this.ap2Views = engine.getDepartmentViews();
      const panel = new DepartmentUpgradePanel(
        overlay,
        (id, kind, mode, quote) => {
          const result = engine.purchaseDepartmentUpgrade(id, kind, mode, quote);
          if (result.ok) {
            const local = this.activeDepartment;
            if (local?.family.id === id)
              this.localPurchases.push({
                id,
                kind,
                position: local.stand.position,
                product: local.stand.productId,
              });
            this.persist();
            hud.update(engine.state);
          }
          this.ap2Views = engine.getDepartmentViews();
          panel.update(this.ap2Views.find((view) => view.id === id));
          return result;
        },
        engine.state.supply && getLanguage() === 'de' ? 'de' : 'en',
        (id) => t(productById(id)?.name ?? id),
        this.ap4Layout
          ? (id, kind, mode) => engine.previewDepartmentUpgrade(id, kind, mode)
          : undefined,
      );
      panel.element.addEventListener(
        'close',
        () => {
          departmentDialog.closed();
          if (this.ap4Layout) this.updateAp4StandControls(engine.getDepartmentViews());
        },
        options,
      );
      this.ap2Panel = panel;
      if (!this.ap4Layout)
        this.ap2Trigger = new DepartmentTrigger<LocalDepartment>(
          overlay,
          {
            show: (local, opener) => {
              this.activeDepartment = local;
              if (!panel.openForStand(engine.getDepartmentViews(), local.stand.productId, opener))
                departmentDialog.closed();
            },
          },
          engine.state.supply && getLanguage() === 'de' ? 'de' : 'en',
          departmentDialog.opened,
          ({ stand }) => `Upgrade · ${productById(stand.productId)?.name ?? stand.productId}`,
        );
      const amount = document.querySelector<HTMLElement>('#money-value')!;
      const balance = document.createElement('div');
      amount.replaceWith(balance);
      balance.append(amount);
      this.income = new IncomeRate(balance);
    } else if (departmentDialog) {
      // Keep native taps and dialog scrolling outside the world's drag surface.
      const overlay = host.parentElement!;
      const panel = new DepartmentPanel(overlay, (id, kind) => {
        const result = engine.purchaseDepartmentUpgrade(id, kind);
        if (result.ok) {
          this.persist();
          hud.update(engine.state);
        }
        panel.update(engine.getDepartmentViews().find(({ id }) => id === 'tomato'));
        return result;
      });
      panel.element.addEventListener('close', departmentDialog.closed, options);
      this.departmentPanel = panel;
      this.departmentTrigger = new DepartmentTrigger(overlay, panel, 'en', departmentDialog.opened);
    }
    if (engine.state.ap2) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'department-trigger';
      button.id = 'checkout-lane-buy';
      button.hidden = true;
      button.addEventListener(
        'click',
        () => {
          const offer = this.localLaneOffer();
          if (!offer?.available || String(offer.lane) !== button.dataset.lane) return;
          const result = engine.purchaseCheckoutLane();
          if (result.ok) {
            this.persist();
            hud.update(engine.state);
            this.render();
          }
        },
        options,
      );
      host.parentElement!.append(button);
      this.laneButton = button;
    }
    const { sprintButton } = this;
    sprintButton.addEventListener(
      'pointerdown',
      (event) => {
        if (this.inputBlocked || event.button !== 0 || this.sprintPointer !== null) return;
        event.preventDefault();
        sprintButton.setPointerCapture(event.pointerId);
        this.sprintPointer = event.pointerId;
        host.focus({ preventScroll: true });
      },
      options,
    );
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      sprintButton.addEventListener(
        name,
        (event) => {
          if (event.pointerId === this.sprintPointer) this.resetSprintPointer();
        },
        options,
      );
    sprintButton.addEventListener(
      'keydown',
      (event) => {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          this.sprintKey = !this.inputBlocked;
        }
      },
      options,
    );
    sprintButton.addEventListener(
      'keyup',
      (event) => {
        if (event.key === ' ' || event.key === 'Enter') this.sprintKey = false;
      },
      options,
    );
    sprintButton.addEventListener(
      'blur',
      () => {
        this.sprintKey = false;
      },
      options,
    );
    host.addEventListener('blur', () => this.clearInput(), options);
    window.addEventListener(
      'keydown',
      (event) => {
        if (document.querySelector('dialog[open]')) return;
        if (
          event.target instanceof HTMLElement &&
          event.target.closest('button, a, input, select, textarea')
        )
          return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (
          CONTROL_ACTIONS.some((action) =>
            this.services.engine.state.controls[action].includes(event.code),
          )
        )
          event.preventDefault();
        if (!this.inputBlocked) this.keys.add(event.code);
      },
      options,
    );
    window.addEventListener('keyup', (event) => this.keys.delete(event.code), options);
    for (const name of ['blur', 'pagehide', 'resize', 'orientationchange'])
      window.addEventListener(name, () => this.clearInput(), options);
    document.addEventListener(
      'visibilitychange',
      () => {
        this.previousTime = 0;
        this.clearInput();
        if (document.hidden) this.world.finishCashDeposits();
        services.audio.setPaused(this.suspended);
      },
      options,
    );
    this.reducedMotion.addEventListener(
      'change',
      () => {
        if (this.reducedMotion.matches) this.world.finishCashDeposits();
      },
      options,
    );
    host.querySelector('canvas')!.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        this.contextLost = true;
        services.audio.setPaused(true);
        const saved = this.persist();
        this.clearInput();
        services.hud.announce(
          saved
            ? 'Graphics were interrupted. Your game has been saved.'
            : 'Storage is unavailable. Your current game is still open; download a backup before closing it.',
        );
      },
      options,
    );
    host.querySelector('canvas')!.addEventListener(
      'webglcontextrestored',
      () => {
        this.contextLost = false;
        this.previousTime = 0;
        services.audio.setPaused(this.suspended);
      },
      options,
    );
    document.querySelector<HTMLElement>('#debug-panel')!.hidden = !this.debug;
    this.render();
    services.hud.update(services.engine.state);
    services.hud.updateCash(services.engine.state.money, 0);
    this.frame = requestAnimationFrame((time) => this.tick(time));
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.services.audio.setPaused(this.suspended);
    this.clearInput();
  }
  /** Menus stop player input, not the shop simulation or its timers. */
  setControlsBlocked(blocked: boolean): void {
    this.controlsBlocked = blocked;
    this.services.engine.securityProtected = blocked;
    this.clearInput();
    this.updateGuide();
  }
  private get suspended(): boolean {
    return this.paused || this.contextLost || document.hidden;
  }
  private get inputBlocked(): boolean {
    return this.controlsBlocked || this.suspended;
  }
  private resetSprintPointer(): void {
    const pointer = this.sprintPointer;
    this.sprintPointer = null;
    if (pointer !== null && this.sprintButton.hasPointerCapture(pointer))
      this.sprintButton.releasePointerCapture(pointer);
  }
  private clearInput(): void {
    this.resetSprintPointer();
    this.sprintKey = false;
    this.keys.clear();
    this.controls.reset();
  }

  private tick(time: number): void {
    const delta = this.previousTime ? Math.min(80, time - this.previousTime) : 16;
    this.previousTime = time;
    this.fps = this.fps * 0.95 + (1000 / Math.max(1, delta)) * 0.05;
    const { engine, audio, hud } = this.services;
    if (!this.suspended) {
      const held = (action: (typeof CONTROL_ACTIONS)[number]) =>
        heldAction(this.keys, engine.state.controls, action);
      const x = Number(held('right')) - Number(held('left'));
      const y = Number(held('down')) - Number(held('up'));
      engine.update(
        delta,
        this.controlsBlocked
          ? { x: 0, y: 0 }
          : {
              ...this.world.screenToWorldInput(x || y ? { x, y } : this.controls.vector),
              sprint: held('sprint') || this.sprintKey || this.sprintPointer !== null,
            },
      );
      this.animationTime += delta;
      const events = engine.drainEvents();
      let important = false;
      let purchased = false;
      let developmentStand: ProductId | undefined;
      for (const event of events) {
        const upgrade = event.department;
        const local = this.localPurchases[0];
        let visual = event;
        if (
          upgrade?.cost !== undefined &&
          local?.id === upgrade.id &&
          local.kind === upgrade.kind
        ) {
          visual = { ...event, ...local.position };
          developmentStand = local.product;
          this.localPurchases.shift();
        }
        if (event.departmentMilestone) {
          this.world.showDepartmentDevelopment(event.departmentMilestone, developmentStand);
          developmentStand = undefined;
          continue;
        }
        if (upgrade?.cost !== undefined && visual === event) developmentStand = undefined;
        if (this.showFloatingText(visual)) this.floating.show(visual, this.animationTime);
        const inFlight = this.world.showEvent(
          visual,
          this.animationTime,
          engine.state.lowPower,
          this.reducedMotion.matches,
        );
        if (inFlight && event.cashPickup) {
          hud.deferCash(event.cashPickup.amount, this.animationTime + CASH_FLIGHT_MS);
        } else if (event.cashPickup) {
          audio.play(event.cashPickup.amount >= 1000 ? 'money-bundle' : 'money');
        } else if (
          (event.padPurchase && (this.departmentPanel || this.ap2Panel)) ||
          event.department?.cost !== undefined
        ) {
          audio.play('purchase');
        } else if (event.type !== 'notice') {
          audio.play(event.type);
        }
        important ||= event.type !== 'notice';
        if (event.type === 'upgrade' || event.type === 'money' || event.type === 'notice')
          hud.announce(event.text);
        if (event.type === 'upgrade') purchased = true;
      }
      audio.update(delta);
      this.saveTimer += delta;
      // Coalesce rapid harvest/stock events; purchases (Manage or walk-on pads) and
      // pagehide still flush at once.
      if (
        purchased ||
        (important && this.saveTimer >= 2000) ||
        this.saveTimer >= GAME_CONFIG.saveInterval
      )
        this.persist();
    }
    // Keep presenting while paused so resizing, camera easing, and test fixtures stay visible.
    this.renderTimer += delta;
    if (
      !this.contextLost &&
      !document.hidden &&
      (!engine.state.lowPower || this.renderTimer >= 1000 / 30 - 0.5)
    ) {
      this.render();
      this.renderTimer = 0;
    }
    this.floating.update(this.animationTime);
    const arrived = hud.updateCash(engine.state.money, this.animationTime);
    if (arrived) audio.play(arrived >= 1000 ? 'money-bundle' : 'money');
    this.hudTimer += delta;
    if (this.hudTimer >= 100) {
      this.hudTimer = 0;
      const pallet = this.ap4Layout
        ? palletsAt(this.ap4Pallets, engine.state.player, this.ap4Layout.receiving.pickRadius)
        : undefined;
      hud.update(engine.state, pallet);
      this.services.refreshMenus?.();
      if (this.departmentPanel?.element.open)
        this.departmentPanel.update(engine.getDepartmentViews().find(({ id }) => id === 'tomato'));
      if (this.ap2Panel) {
        this.ap2Views = engine.getDepartmentViews();
        // AP4 quotes stay on their buttons until the player changes quantity or submits one.
        if (this.ap2Panel.element.open && !this.ap4Layout)
          this.ap2Panel.update(
            this.ap2Views.find(({ id }) => id === this.activeDepartment?.family.id),
          );
      }
      this.income?.update(engine.getIncomeRate());
      if (this.debug) {
        document.querySelector('#debug-panel')!.textContent =
          `3D · ${Math.round(this.fps)} FPS · ${this.world.renderer.info.render.calls} draw calls\nPlayer ${Math.round(engine.state.player.x)}, ${Math.round(engine.state.player.y)}\nBasket ${JSON.stringify(engine.state.inventory)}\n${engine.state.customers.map((customer) => `${customer.id}:${customer.state}`).join(' ')}\nSales ${engine.state.totalServed} · Tutorial ${engine.state.tutorialStep}`;
      }
    }
    this.frame = requestAnimationFrame((next) => this.tick(next));
  }

  persist(): boolean {
    this.saveTimer = 0;
    const { engine, save, hud, persistSnapshot } = this.services;
    const snapshot = marketSnapshot(engine);
    const saved = persistSnapshot ? persistSnapshot(snapshot) : save.save(snapshot);
    hud.setSaved(saved);
    return saved;
  }

  private showFloatingText(event: GameEvent): boolean {
    if (event.walkout) return false;
    if (this.ap4Layout && this.ap2Panel?.element.open && event.type === 'notice') return false;
    if (!this.departmentPanel && !this.ap2Panel) return true;
    if (event.handoff?.kind && event.handoff.actor !== 'player') return false;
    if (
      !this.reducedMotion.matches &&
      (event.padPurchase ||
        event.department?.cost !== undefined ||
        event.cashPickup ||
        event.walkHarvest ||
        event.handoff?.actor === 'player')
    )
      return false;
    if (event.department)
      return (
        event.department.cost !== undefined || event.department.newStage > event.department.oldStage
      );
    if (
      event.type !== 'stock' ||
      !event.handoff ||
      (!this.ap2Panel && event.handoff.product !== 'tomato') ||
      event.handoff.action !== 'place'
    )
      return true;
    const stand = this.ap2Panel
      ? this.ap2Views
          .flatMap(({ stands }) => stands)
          .find(({ productId }) => productId === event.handoff?.product)?.position
      : departmentPosition();
    if (!stand) return true;
    const destination = event.handoff.station ?? event;
    // At the prototype counter, flying goods and visible stock already confirm restocking.
    return destination.x !== stand.x || destination.y !== stand.y;
  }

  render(): void {
    const { engine } = this.services;
    const views = this.ap2Panel
      ? this.ap2Views
      : this.departmentPanel
        ? engine.getDepartmentViews()
        : [];
    if (engine.state.supply) {
      const state = engine.state;
      const key =
        this.ap4Layout && 'version' in this.ap4Layout
          ? `${geometryKey(state)}:${cartCapacity(state)}`
          : `${state.upgrades.expansion}:${state.upgrades.secondCashier}:${cartCapacity(state)}:${state.unlockedProducts.join(',')}`;
      if (key !== this.ap4LayoutKey) {
        this.ap4Layout = engine.getLayout9() ?? engine.getAp4Layout()!;
        this.ap4LayoutKey = key;
      }
      this.ap4Pallets = engine
        .getPalletViews()
        .filter(({ product }) => this.ap4Layout!.pallets[product].open);
      this.world.setAp4Supply(
        this.ap4Layout!,
        this.ap4Pallets,
        engine.getDeliveryView()!,
        engine.getOfficeOffer(),
        engine.getCashLedger(),
      );
    }
    const parking = engine.getParkingView();
    if (parking) {
      const lanes = engine.getCheckoutLaneViews();
      const offer =
        engine.state.upgrades.expansion >= AP3C_CURVES.checkout.extraLanesAfterExpansion
          ? engine.getCheckoutLaneOffer()
          : null;
      this.world.setLiveMarket(parking, lanes, offer);
    }
    this.world.setDepartmentViews(views, this.reducedMotion.matches);
    this.world.update(
      engine.state,
      this.animationTime,
      this.renderTimer,
      engine.trashProgress,
      engine.pads.views().map((pad) =>
        engine.state.supply
          ? {
              ...pad,
              title:
                this.ap4Layout && 'modules' in this.ap4Layout && pad.upgrade === 'customers'
                  ? 'Marketing'
                  : ap4UpgradeName(upgradeById(pad.upgrade)),
            }
          : pad,
      ),
      this.ap4Layout ? engine.getPatienceView() : null,
    );
    const tomato = this.departmentPanel ? views.find(({ id }) => id === 'tomato') : undefined;
    this.updateGuide(views.flatMap(({ stands }) => stands));
    if (this.ap4Layout) this.updateAp4StandControls(views);
    else if (this.ap2Trigger) this.updateAp2Trigger(views);
    else this.updateDepartmentTrigger(tomato);
    this.updateLaneButton();
  }

  private localLaneOffer(): LaneOffer | null {
    if (this.inputBlocked || !this.laneButton) return null;
    const { engine } = this.services;
    if (engine.state.upgrades.expansion < AP3C_CURVES.checkout.extraLanesAfterExpansion)
      return null;
    const offer = engine.getCheckoutLaneOffer();
    const { player } = engine.state;
    return offer &&
      Math.hypot(player.x - offer.position.x, player.y - offer.position.y) <=
        GAME_CONFIG.interactionRadius
      ? offer
      : null;
  }

  private updateLaneButton(): void {
    const button = this.laneButton;
    if (!button) return;
    const offer = this.localLaneOffer();
    const anchor = offer
      ? this.world.screenPosition(offer.position.x, offer.position.y + 23, 0.13)
      : undefined;
    button.hidden = !anchor?.visible;
    if (!offer || !anchor?.visible) return;
    button.disabled = !offer.available;
    button.dataset.lane = String(offer.lane);
    const purchase = `${t('Checkout')} ${offer.lane} · ${formatMoney(offer.cost)}`;
    const title =
      this.ap4Layout && offer.reason
        ? `${purchase} · ${t(offer.reason)}`
        : (offer.reason ?? purchase);
    if (button.textContent !== title) button.textContent = title;
    button.style.transform = `translate(${Math.round(anchor.x)}px, ${Math.round(anchor.y)}px) translate(-50%, 0)`;
  }

  private updateDepartmentTrigger(view?: DepartmentView): void {
    const trigger = this.departmentTrigger;
    if (!trigger) return;
    const player = this.services.engine.state.player;
    if (
      !view ||
      this.controlsBlocked ||
      Math.hypot(player.x - view.position.x, player.y - view.position.y) > 180
    ) {
      trigger.update(undefined, undefined);
      return;
    }
    trigger.update(view, this.departmentAnchor(view.position));
  }

  private openAp4Stand(product: ProductId, opener?: HTMLButtonElement): void {
    const { engine, departmentDialog } = this.services;
    if (
      this.inputBlocked ||
      !this.ap2Panel ||
      !departmentDialog ||
      document.querySelector('dialog[open]')
    )
      return;
    const views = engine.getDepartmentViews();
    const family = views.find(({ stands }) =>
      stands.some(({ productId }) => productId === product),
    );
    const stand = family?.stands.find(({ productId }) => productId === product);
    if (!family || !stand || !departmentDialog.opened()) return;
    this.activeDepartment = { family, stand };
    if (!this.ap2Panel.openForStand(views, product)) {
      departmentDialog.closed();
    } else if (opener) {
      this.ap2Panel.element.addEventListener('close', () => opener.focus({ preventScroll: true }), {
        once: true,
        signal: this.events.signal,
      });
    }
  }

  private updateAp4StandControls(views: readonly DepartmentView[]): void {
    if (this.ap2Panel?.element.open) return;
    const active = new Set<ProductId>();
    const frame = this.guide.parentElement!;
    for (const { stands } of views) {
      for (const { productId, position } of stands) {
        const projected = this.world.screenPosition(position.x, position.y, 0.63);
        if (!projected.visible) continue;
        active.add(productId);
        let button = this.standButtons.get(productId);
        if (!button) {
          button = document.createElement('button');
          button.type = 'button';
          button.className = 'department-trigger ap4-stand-keyboard';
          button.textContent = '↑';
          button.setAttribute('aria-haspopup', 'dialog');
          button.setAttribute(
            'aria-label',
            `${t('Upgrade stand')} · ${t(productById(productId)!.name)}`,
          );
          const control = button;
          button.onclick = () => this.openAp4Stand(productId, control);
          this.standButtons.set(productId, button);
          frame.append(button);
        }
        button.hidden = this.inputBlocked;
        button.style.transform = `translate(${Math.round(projected.x)}px, ${Math.round(projected.y)}px) translate(-50%, -50%)`;
      }
    }
    for (const [product, button] of this.standButtons)
      if (!active.has(product)) button.hidden = true;
  }

  private updateAp2Trigger(views: readonly DepartmentView[]): void {
    const trigger = this.ap2Trigger!;
    if (this.ap2Panel?.element.open) return;
    let closest: LocalDepartment | undefined;
    let anchor: ReturnType<GameRuntime['departmentAnchor']>;
    let distance = 180;
    const player = this.services.engine.state.player;
    if (!this.inputBlocked) {
      for (const family of views) {
        for (const stand of family.stands) {
          const next = Math.hypot(player.x - stand.position.x, player.y - stand.position.y);
          if (next > distance) continue;
          const projected = this.departmentAnchor(stand.position);
          if (!projected) continue;
          closest = { family, stand };
          anchor = projected;
          distance = next;
        }
      }
    }
    trigger.update(closest, anchor);
  }

  private departmentAnchor({ x, y }: Vec2) {
    const guide = compactLayout(this.services.engine.state) ? this.guideAnchor : undefined;
    const size = this.world.renderer.getSize(this.departmentViewport);
    const offsets = compactLayout(this.services.engine.state)
      ? [
          [105, -5],
          [-105, -5],
          [105, -65],
          [-105, -65],
        ]
      : [
          [105, -5],
          [-105, -5],
        ];
    for (const [dx, dy] of offsets) {
      const anchor = this.world.screenPosition(x + dx, y + dy, 0.93);
      if (
        anchor.visible &&
        (!guide || Math.abs(anchor.x - guide.x) >= 70 || Math.abs(anchor.y - guide.y) >= 40) &&
        anchor.x >= 52 &&
        anchor.x <= size.x - 52 &&
        anchor.y >= 125 &&
        anchor.y <= size.y - 150
      )
        return anchor;
    }
  }

  private updateGuide(stands: readonly DepartmentStandView[] = []): void {
    const guide = this.guide;
    const state = this.services.engine.state;
    const target = guidanceTarget(state);
    this.guideAnchor = undefined;
    guide.hidden = !target || this.controlsBlocked || this.services.hud.hasContextHint;
    if (!target || guide.hidden) return;
    const projected = this.world.screenPosition(target.position.x, target.position.y, 0.15);
    // Use logical render dimensions without triggering DOM layout every frame.
    const { x: width, y: height } = this.world.renderer.getSize(this.guideViewport);
    const x = Math.max(45, Math.min(width - 45, projected.x));
    // Portrait phones show the goal card 135 px above the bottom; keep the pointer above it.
    const arcade = Boolean(this.departmentPanel || this.ap2Panel);
    const bottom = width < 700 && height > width ? (arcade ? 190 : 240) : 175;
    const bounded = guide.classList.contains('goal-guide--bounded');
    const top = bounded ? Math.min(145, height * 0.35) : 145;
    const y = Math.max(top, Math.min(height - bottom, projected.y));
    if (bounded) {
      const inlineSize = Math.max(0, Math.min(192, width - 24));
      const margin = 12 + inlineSize / 2;
      const shift = Math.max(margin, Math.min(width - margin, x)) - x;
      guide.style.setProperty('--guide-hint-width', `${inlineSize}px`);
      guide.style.setProperty('--guide-hint-shift', `${shift}px`);
    }
    this.guideAnchor = { x, y };
    guide.style.left = `${x}px`;
    guide.style.top = `${y}px`;
    const atMarker =
      projected.visible && (!arcade || Math.hypot(projected.x - x, projected.y - y) < 10);
    const angle = atMarker
      ? 90
      : (Math.atan2(projected.y - height / 2, projected.x - width / 2) * 180) / Math.PI;
    this.guideArrow.style.transform = `rotate(${angle}deg)`;
    const guideText = t(target.label);
    if (this.guideLabel.textContent !== guideText) this.guideLabel.textContent = guideText;
    const atDepartment =
      compactLayout(state) &&
      stands.some(
        ({ servicePosition }) =>
          Math.hypot(
            target.position.x - servicePosition.x,
            target.position.y - servicePosition.y,
          ) <= 35,
      );
    this.guideLabel.hidden = Boolean(atDepartment);
    if (guide.getAttribute('aria-label') !== guideText) guide.setAttribute('aria-label', guideText);
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.clearInput();
    this.events.abort();
    this.controls.dispose();
    this.services.audio.dispose();
    this.floating.dispose();
    this.departmentTrigger?.dispose();
    this.departmentPanel?.dispose();
    this.ap2Trigger?.dispose();
    this.standButtons.forEach((button) => button.remove());
    this.laneButton?.remove();
    this.ap2Panel?.element.remove();
    this.income?.element.remove();
    this.world.dispose();
  }
}
