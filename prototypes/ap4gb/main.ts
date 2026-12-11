import './style.css';
import type { BulkMode } from '../../src/game/data/departmentEconomy';
import type { DepartmentOfferPreview, DepartmentUpgrade } from '../../src/game/data/departments';
import { collectPoint, pickPoint, stockPoint } from './art';
import { cameraYaw } from './camera';
import { FixtureMarket, type Stand } from './fixture';
import { MarketScene, markPoint } from './scene';

const $ = <T extends HTMLElement>(selector: string, root: ParentNode = document) =>
  root.querySelector<T>(selector)!;
const money = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'USD',
  currencyDisplay: 'narrowSymbol',
  maximumFractionDigits: 0,
});
const time = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const speed = (ms: number) => `${time.format(ms / 1000)} s`;
const value = (n: number) => money.format(n);
const kinds: DepartmentUpgrade[] = ['quality', 'staff', 'speed'];
const names = { tomato: 'Tomaten', bakery: 'Bäckerei' };
const selectedMode = (s: string): BulkMode => (s === 'max' ? 'max' : s === '10' ? 10 : 1);

class UpgradePanel {
  readonly dialog = $<HTMLDialogElement>('#upgrade');
  private readonly feedback = $<HTMLElement>('#purchase-status', this.dialog);
  private stand: Stand = 'tomato';
  private mode: BulkMode = 1;
  private opener?: HTMLElement;
  constructor(
    private readonly market: FixtureMarket,
    private readonly refreshMarket: () => void,
  ) {
    const close = $<HTMLButtonElement>('.close', this.dialog);
    close.onclick = () => this.dialog.close();
    this.dialog.addEventListener('close', () => this.opener?.focus({ preventScroll: true }));
    this.dialog.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => {
      button.onclick = () => {
        this.mode = selectedMode(button.dataset.mode!);
        this.feedback.textContent = '';
        this.render();
      };
    });
  }
  open(stand: Stand, opener: HTMLElement) {
    if (this.dialog.open) return;
    this.stand = stand;
    this.mode = 1;
    this.opener = opener;
    this.dialog.dataset.department = stand;
    this.feedback.textContent = '';
    $<HTMLElement>('#department-title').textContent = names[stand];
    this.render();
    this.dialog.showModal();
  }
  private render() {
    const mode = this.mode;
    this.dialog
      .querySelectorAll<HTMLButtonElement>('[data-mode]')
      .forEach((button) =>
        button.setAttribute('aria-pressed', String(selectedMode(button.dataset.mode!) === mode)),
      );
    for (const kind of kinds) {
      const quote = this.market.offer(this.stand, kind, mode);
      const row = $<HTMLLIElement>(`[data-kind="${kind}"]`, this.dialog);
      const buy = $<HTMLButtonElement>('[data-buy]', row);
      const [from, to] = this.effect(quote);
      $<HTMLElement>('.effect span', row).textContent = from;
      $<HTMLElement>('.effect b', row).textContent = to;
      $<HTMLElement>('.effect i', row).hidden = from === to;
      $<HTMLElement>('.effect span', row).hidden = from === to;
      $<HTMLElement>('strong', buy).textContent = quote.levels ? value(quote.cost) : '—';
      const quantity = $<HTMLElement>('small', buy);
      quantity.textContent = quote.levels
        ? mode === 1
          ? ''
          : `×${quote.levels}`
        : this.limit(quote);
      quantity.hidden = !quantity.textContent;
      buy.disabled = !quote.available || !quote.quote;
      // Keep exactly the quote that produced this row, including when the market changes underneath it.
      buy.onclick = buy.disabled ? null : () => this.buy(quote, row);
    }
  }
  private effect(offer: DepartmentOfferPreview) {
    if (offer.kind === 'staff') return [String(offer.sellers.from), String(offer.sellers.to)];
    if (offer.kind === 'speed')
      return [speed(offer.itemServiceMs.from), speed(offer.itemServiceMs.to)];
    const { price } = offer.products.find(
      (p) => p.productId === (this.stand === 'tomato' ? 'tomato' : 'bread'),
    )!;
    return [value(price.from), value(price.to)];
  }
  private limit(offer: DepartmentOfferPreview) {
    return offer.blocked?.reason === 'limit' && offer.blocked.unlockQuality
      ? `Ab Stufe ${offer.blocked.unlockQuality}`
      : 'Limit erreicht';
  }
  private buy(offer: DepartmentOfferPreview, row: HTMLLIElement) {
    const result = this.market.purchase(offer);
    if (result.ok) {
      this.feedback.textContent = 'Kauf gebucht';
      row.classList.remove('confirmed');
      void row.offsetWidth;
      row.classList.add('confirmed');
    } else
      this.feedback.textContent =
        result.reason === 'The offer changed'
          ? 'Angebot aktualisiert. Bitte erneut prüfen.'
          : 'Angebot derzeit nicht verfügbar.';
    this.render();
    this.refreshMarket();
    if ($<HTMLButtonElement>('[data-buy]', row).disabled)
      $<HTMLButtonElement>('.close', this.dialog).focus({ preventScroll: true });
  }
}

const canvas = $<HTMLCanvasElement>('#view');
const startText = $<HTMLElement>('#startup');
const joystick = $<HTMLElement>('#joystick');
const thumb = $<HTMLElement>('i', joystick);
const hint = $<HTMLElement>('#hint');
const wallet = $<HTMLElement>('#wallet');
const markers = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-stand]'));
const overview = $<HTMLButtonElement>('#overview');
const keyboard = new Set<string>();
const params = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || params.has('reduced');
const low = params.has('low');
if (reduced) document.documentElement.dataset.reduced = 'true';
const market = new FixtureMarket();
let scene: MarketScene;
let moveX = 0,
  moveY = 0;
let joystickPointer: number | undefined;
let potential:
  { id: number; x: number; y: number; at: number; stand: Stand | undefined } | undefined;
let lastMoney = -1;
let welcome = 5.5;
let renderMs = 0;
let frameCount = 0;
let frameSum = 0;

function refreshWallet() {
  if (market.money !== lastMoney) {
    if (lastMoney >= 0 && market.money > lastMoney) {
      const badge = wallet.parentElement!;
      badge.classList.remove('earned');
      void badge.offsetWidth;
      badge.classList.add('earned');
    }
    wallet.textContent = value(market.money);
    lastMoney = market.money;
    for (const marker of markers) {
      const stand = marker.dataset.stand as Stand;
      marker.dataset.affordable = String(
        kinds.some((kind) => market.offer(stand, kind, 1).available),
      );
    }
  }
}
const panel = new UpgradePanel(market, refreshWallet);
function readHint() {
  const p = market.player,
    near = (target: { x: number; z: number }, radius: number) =>
      Math.hypot(p.x - target.x, p.z - target.z) < radius;
  if (near(pickPoint, 1.02))
    return market.pallet && !market.carry ? 'Kurz an der Palette halten' : '';
  if (near(stockPoint, 0.8) && market.carry) return 'Tomaten nachfüllen';
  if (near(collectPoint, 0.84) && market.cash) return 'Bargeld abholen';
  if (welcome > 0) return 'Waren holen · Auslage füllen · Stand antippen';
  return '';
}
function updateMarks() {
  const { clientWidth, clientHeight } = canvas;
  const candidates = markers.map((marker) => {
    const stand = marker.dataset.stand as Stand,
      at = markPoint(stand);
    const spot = scene.project(at.x + (stand === 'tomato' ? 0.92 : -0.75), 1.02, at.z + 0.64);
    return { marker, spot, distance: Math.hypot(at.x - market.player.x, at.z - market.player.z) };
  });
  const closest = candidates
    .filter(
      ({ spot, distance }) =>
        distance < 4.7 &&
        spot.x >= 25 &&
        spot.x <= clientWidth - 25 &&
        spot.y >= 85 &&
        spot.y <= clientHeight - 124,
    )
    .sort((a, b) => a.distance - b.distance)[0];
  for (const candidate of candidates) {
    const { marker, spot } = candidate;
    marker.hidden = candidate !== closest || panel.dialog.open || scene.camera.overview;
    if (!marker.hidden)
      marker.style.transform = `translate(${Math.round(spot.x - 22)}px,${Math.round(spot.y - 22)}px)`;
  }
}
function release() {
  joystickPointer = undefined;
  potential = undefined;
  moveX = 0;
  moveY = 0;
  thumb.style.transform = '';
  keyboard.clear();
}
function slide(event: PointerEvent) {
  const r = joystick.getBoundingClientRect();
  const dx = event.clientX - (r.left + r.width / 2),
    dy = event.clientY - (r.top + r.height / 2);
  const distance = Math.max(1, Math.hypot(dx, dy)),
    fraction = Math.min(1, distance / 27);
  moveX = (dx / distance) * fraction;
  moveY = (dy / distance) * fraction;
  thumb.style.transform = `translate(${moveX * 24}px,${moveY * 24}px)`;
}
function open(stand: Stand, opener: HTMLElement) {
  release();
  panel.open(stand, opener);
}

function connect() {
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    const id = scene.pick(event.clientX, event.clientY);
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      joystickPointer !== undefined ||
      panel.dialog.open ||
      !id
    )
      return;
    potential = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      at: event.timeStamp,
      stand: id,
    };
  });
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (potential && potential.id !== event.pointerId) potential = undefined;
    },
    true,
  );
  window.addEventListener('pointermove', (event) => {
    if (
      potential?.id === event.pointerId &&
      Math.hypot(event.clientX - potential.x, event.clientY - potential.y) > 9
    )
      potential = undefined;
    if (joystickPointer === event.pointerId) slide(event);
  });
  window.addEventListener('pointerup', (event) => {
    if (joystickPointer === event.pointerId) release();
    if (potential?.id !== event.pointerId || !potential.stand) return;
    const tap = potential;
    potential = undefined;
    if (
      !tap.stand ||
      event.timeStamp - tap.at > 420 ||
      Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 9
    )
      return;
    if (scene.pick(event.clientX, event.clientY) === tap.stand) open(tap.stand, canvas);
  });
  joystick.addEventListener('pointerdown', (event) => {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      joystickPointer !== undefined ||
      panel.dialog.open
    )
      return;
    event.preventDefault();
    joystickPointer = event.pointerId;
    potential = undefined;
    joystick.setPointerCapture(event.pointerId);
    slide(event);
  });
  joystick.addEventListener('lostpointercapture', (event) => {
    if (joystickPointer === event.pointerId) release();
  });
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) release();
  });
  const movement = [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'KeyA',
    'KeyD',
    'KeyW',
    'KeyS',
  ];
  window.addEventListener('keydown', (event) => {
    if (panel.dialog.open || !movement.includes(event.code)) return;
    event.preventDefault();
    keyboard.add(event.code);
  });
  window.addEventListener('keyup', (event) => keyboard.delete(event.code));
  for (const button of markers) {
    button.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary) {
        potential = undefined;
        return;
      }
      potential = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        at: event.timeStamp,
        stand: undefined,
      };
    });
    button.addEventListener('click', (event) => {
      if (joystickPointer !== undefined) return;
      const tap = potential;
      potential = undefined;
      if (
        event.detail !== 0 &&
        (!tap ||
          event.timeStamp - tap.at > 440 ||
          Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 9)
      )
        return;
      open(button.dataset.stand as Stand, button);
    });
  }
  const views = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-stage]'));
  overview.onclick = () => {
    release();
    scene.camera.overview = !scene.camera.overview;
    overview.setAttribute('aria-pressed', String(scene.camera.overview));
    overview.textContent = scene.camera.overview ? 'Spielansicht' : 'Übersicht';
  };
  for (const button of views)
    button.onclick = () => {
      const developed = button.dataset.stage === 'grown';
      if (developed === market.developed) return;
      release();
      market.reset(developed);
      scene.setStage(developed);
      scene.camera.snap(market.player);
      welcome = 0;
      views.forEach((view) => view.setAttribute('aria-pressed', String(view === button)));
      refreshWallet();
      updateMarks();
    };
  new ResizeObserver(() => {
    scene.resize();
    updateMarks();
  }).observe(canvas);
}

let prev = 0;
const cos = Math.cos(cameraYaw),
  sin = Math.sin(cameraYaw);
const has = (...keys: string[]) => keys.some((key) => keyboard.has(key));
function frame(now: number) {
  const delta = prev ? Math.min(0.055, (now - prev) / 1000) : 0;
  prev = now;
  if (!document.hidden) {
    const x = moveX + Number(has('ArrowRight', 'KeyD')) - Number(has('ArrowLeft', 'KeyA'));
    const y = moveY + Number(has('ArrowDown', 'KeyS')) - Number(has('ArrowUp', 'KeyW'));
    const length = Math.max(1, Math.hypot(x, y));
    market.step(
      delta,
      (x * cos + y * sin) / length,
      (-x * sin + y * cos) / length,
      panel.dialog.open,
    );
    welcome = Math.max(0, welcome - delta);
    refreshWallet();
    const copy = readHint();
    if (hint.textContent !== copy) hint.textContent = copy;
    hint.hidden = !copy || panel.dialog.open;
    renderMs += delta;
    if (!low || renderMs >= 0.032) {
      const elapsed = renderMs;
      renderMs = 0;
      const start = performance.now();
      if (!potential && !panel.dialog.open) scene.camera.follow(market.player, elapsed);
      scene.draw(
        market,
        elapsed,
        now / 1000,
        Math.hypot(x, y) > 0.05 && !panel.dialog.open && !reduced,
      );
      frameSum += performance.now() - start;
      frameCount++;
      updateMarks();
    }
  }
  requestAnimationFrame(frame);
}

declare global {
  interface Window {
    __AP4GB__?: {
      market: FixtureMarket;
      scene: MarketScene;
      stats: () => { calls: number; triangles: number; frameMs: number; frames: number };
    };
  }
}
async function start() {
  await document.fonts.load('800 20px Outfit');
  scene = new MarketScene(canvas, low, reduced);
  scene.camera.overview = params.has('overview');
  if (scene.camera.overview) {
    overview.setAttribute('aria-pressed', 'true');
    overview.textContent = 'Spielansicht';
  }
  scene.camera.snap(market.player);
  connect();
  refreshWallet();
  startText.hidden = true;
  if (params.has('review'))
    window.__AP4GB__ = {
      market,
      scene,
      stats: () => ({
        calls: scene.renderer.info.render.calls,
        triangles: scene.renderer.info.render.triangles,
        frameMs: frameSum / Math.max(1, frameCount),
        frames: frameCount,
      }),
    };
  requestAnimationFrame(frame);
}
void start().catch((error) => {
  startText.textContent = 'Für diesen 3D-Prototyp wird WebGL 2 benötigt.';
  console.error(error);
});
