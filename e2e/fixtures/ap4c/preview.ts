import { OrthographicCamera, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { CAMERA_ZOOM } from '../../../src/game/data/cameraConfig';
import { loadMarketArt } from '../../../src/game/rendering/MarketArt';
import { loadPlayerArt } from '../../../src/game/rendering/PlayerCharacter';
import { worldPosition } from '../../../src/game/rendering/world/ap3c/Presentation';
import { makeMarketScene } from './MarketScene';
import { flowFrame, stops, type Stage, type View } from './scenes';

const scenes = {
  start: {
    title: 'Startmarkt · 8 Stellplätze',
    subtitle: 'Eine Tomatenpalette in der Startbucht, ein Stand und eine Kasse.',
  },
  mid: {
    title: 'Mittlerer Ausbau · 24 Stellplätze',
    subtitle:
      'Warenannahme und Halle wachsen nach Westen. Der Ostflügel öffnet den zweiten Ausgang.',
  },
  full: {
    title: 'Vollausbau · 50 Stellplätze',
    subtitle: '15 Paletten, vier Kassen, vier Parkplatzmodule und kurze Wege zu beiden Ausgängen.',
  },
  loop: {
    title: 'Warenweg im Startmarkt',
    subtitle: 'Aufnehmen, die Auslage füllen und Überschuss zurückgeben.',
  },
} satisfies Record<View, { title: string; subtitle: string }>;

const query = new URLSearchParams(location.search);
const workerWalkthrough = query.has('worker');
const media = matchMedia('(prefers-reduced-motion: reduce)');
const options = { lowPower: query.has('lowPower'), reducedMotion: media.matches };
const host = document.querySelector<HTMLElement>('#scene')!;
const title = document.querySelector<HTMLElement>('#title')!;
const subtitle = document.querySelector<HTMLElement>('#subtitle')!;
const actions = document.querySelector<HTMLElement>('#actions')!;
const step = document.querySelector<HTMLElement>('#step')!;
const play = document.querySelector<HTMLButtonElement>('#play')!;
const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')];

await Promise.all([loadMarketArt(), loadPlayerArt()]);
const renderer = new WebGLRenderer({ antialias: !options.lowPower, alpha: false });
renderer.outputColorSpace = SRGBColorSpace;
renderer.setPixelRatio(options.lowPower ? 1 : Math.min(devicePixelRatio, 1.5));
host.append(renderer.domElement);
const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
const yaw = (20 * Math.PI) / 180;
const offset = new Vector3(Math.sin(yaw) * 18, 25.7, Math.cos(yaw) * 18);
const targets = new Map<Stage, ReturnType<typeof makeMarketScene>>();
let current: View = 'start';
let phase = 0;
let animationId = 0;
let drawWidth = 0;
let drawHeight = 0;

function show(walking = false) {
  const stage = current === 'loop' ? (workerWalkthrough ? 'full' : 'start') : current;
  let target = targets.get(stage);
  if (!target) {
    target = makeMarketScene(stage, options);
    targets.set(stage, target);
  }
  const elapsed = performance.now();
  const person = target.paint(phase, elapsed, walking);
  const width = host.clientWidth;
  const height = host.clientHeight;
  const aspect = width / height;
  // The goods walkthrough uses the shipped 175% camera. Stage comparisons frame the complete fixture.
  let span = aspect < 0.8 ? 10.8 : aspect < 1.25 ? 11 : height < 460 ? 5 : 11.8;
  const focus = worldPosition(person, 0.5);
  camera.zoom = CAMERA_ZOOM.default;
  if (current !== 'loop') {
    const { floors, bays } = target.view;
    const left = Math.min(...floors.map((rect) => rect.left), ...bays.map(({ x }) => x - 65));
    const right = Math.max(...floors.map((rect) => rect.right), ...bays.map(({ x }) => x + 65));
    const top = Math.min(...floors.map((rect) => rect.top));
    const bottom = 1556;
    const w = (right - left) / 100;
    const d = (bottom - top) / 100;
    span = Math.max(((w * Math.cos(yaw) + d * Math.sin(yaw)) * 1.06) / aspect, d * 1.25 + 2.4);
    focus.copy(worldPosition({ x: (left + right) / 2, y: (top + bottom) / 2 }, 0.34));
    camera.zoom = 1;
  }
  camera.left = (-span * aspect) / 2;
  camera.right = -camera.left;
  camera.top = span / 2;
  camera.bottom = -camera.top;
  camera.position.copy(focus).add(offset);
  camera.lookAt(focus);
  camera.updateProjectionMatrix();
  if (width !== drawWidth || height !== drawHeight) {
    renderer.setSize(width, height, false);
    drawWidth = width;
    drawHeight = height;
  }
  renderer.render(target.scene, camera);
  const frame = flowFrame(phase);
  if (!actions.hidden && step.textContent !== frame.title) step.textContent = frame.title;
  Object.assign(host.dataset, {
    ready: 'true',
    view: current,
    capacity: String(target.parking.capacity),
    occupied: String(target.parking.occupied),
    modules: String(target.parking.modules),
    pallets: String(target.view.pallets.filter(({ visible }) => visible).length),
    listedPallets: String(target.view.listed.length),
    checkouts: String(target.view.lanes),
    rack: String(frame.rack),
    carried: String(frame.carry),
    stand: String(frame.stand),
    calls: String(renderer.info.render.calls),
    pixelRatio: String(renderer.getPixelRatio()),
    zoom: String(camera.zoom),
  });
}

function select(view: View, time?: number) {
  cancelAnimationFrame(animationId);
  current = view;
  const requested = time ?? (view === 'full' ? 0.34 : view === 'mid' ? 0.28 : 0.03);
  phase = options.reducedMotion
    ? stops.reduce((nearest, stop) =>
        Math.abs(stop - requested) < Math.abs(nearest - requested) ? stop : nearest,
      )
    : requested;
  title.textContent =
    view === 'loop' && workerWalkthrough ? 'Logistik im Vollausbau' : scenes[view].title;
  subtitle.textContent =
    view === 'loop' && workerWalkthrough
      ? 'Brot holen, den Stand auffüllen und den Rest zurückbringen.'
      : scenes[view].subtitle;
  actions.hidden = view !== 'loop' && view !== 'full';
  play.textContent = options.reducedMotion ? 'Nächster Schritt' : 'Ablauf zeigen';
  for (const button of buttons)
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  show();
}

play.addEventListener('click', () => {
  if (options.reducedMotion) {
    const next = stops.find((value) => value > phase + 1e-6) ?? stops[0];
    select(current, next);
    return;
  }
  cancelAnimationFrame(animationId);
  let elapsed = 0;
  let lastFrame = performance.now();
  play.textContent = 'Neu starten';
  function tick(now: number) {
    const delta = now - lastFrame;
    if (!options.lowPower || delta >= 33) {
      elapsed += Math.min(140, delta);
      phase = Math.min(1, elapsed / 9200);
      show(true);
      lastFrame = now;
    }
    if (phase < 1) animationId = requestAnimationFrame(tick);
    else play.textContent = 'Ablauf zeigen';
  }
  animationId = requestAnimationFrame(tick);
});
for (const button of buttons)
  button.addEventListener('click', () => select(button.dataset.view as View));
media.addEventListener('change', ({ matches }) => {
  options.reducedMotion = matches;
  select(current, phase);
});
window.addEventListener('resize', () => show());
const selected = query.get('view');
const requested = Number(query.get('phase'));
select(
  selected && Object.hasOwn(scenes, selected) ? (selected as View) : 'start',
  query.has('phase') && Number.isFinite(requested)
    ? Math.min(1, Math.max(0, requested))
    : undefined,
);
