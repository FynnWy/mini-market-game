import { OrthographicCamera, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { loadMarketArt } from '../../../src/game/rendering/MarketArt';
import { loadPlayerArt } from '../../../src/game/rendering/PlayerCharacter';
import { makeMarketScene } from './MarketScene';
import { flowFrame, type View } from './scenes';

const scenes = {
  start: {
    title: 'Kleiner Startmarkt',
    subtitle: 'Eine Palette, ein Tomatenstand und eine Kasse.',
    focus: [0, 0.1, -0.6],
    span: 13.1,
  },
  grown: {
    title: 'Ausgebauter Markt',
    subtitle: 'Sechs Warenplätze hinter den Abteilungen. Kurzer Weg für die Logistik.',
    focus: [0, 0.2, 0.25],
    span: 25.4,
  },
  parking: {
    title: 'Breiter Parkplatz',
    subtitle: '50 Stellplätze auf einer Ebene mit einem Fußweg zum Eingang.',
    focus: [-0.28, 0.15, 3.48],
    span: 28.6,
  },
  loop: {
    title: 'Von der Palette zum Stand',
    subtitle: 'Tomaten aufnehmen, sichtbar tragen und die Auslage füllen.',
    focus: [-0.91, 0.25, -1.52],
    span: 9.9,
  },
} satisfies Record<
  View,
  { title: string; subtitle: string; focus: [number, number, number]; span: number }
>;

const query = new URLSearchParams(location.search);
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
const targets = new Map<boolean, ReturnType<typeof makeMarketScene>>();
let current: View = 'start';
let phase = 0;
let animationId = 0;
let drawWidth = 0;
let drawHeight = 0;

function show(walking = false) {
  const overview = scenes[current];
  const large = current === 'grown' || current === 'parking';
  let target = targets.get(large);
  if (!target) {
    target = makeMarketScene(large, options);
    targets.set(large, target);
  }
  const elapsed = performance.now();
  target.paint(phase, elapsed, walking);
  const width = host.clientWidth;
  const height = host.clientHeight;
  const aspect = width / height;
  const span = overview.span * Math.max(1, 402 / 874 / aspect);
  camera.left = (-span * aspect) / 2;
  camera.right = -camera.left;
  camera.top = span / 2;
  camera.bottom = -camera.top;
  const focus = new Vector3(...overview.focus);
  const offset = large ? new Vector3(4.4, 24.6, 20) : new Vector3(7.5, 23.4, 20);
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
    rack: String(frame.rack),
    carried: String(frame.carried),
    stand: String(frame.stand),
    calls: String(renderer.info.render.calls),
    pixelRatio: String(renderer.getPixelRatio()),
  });
}

function select(view: View, time?: number) {
  cancelAnimationFrame(animationId);
  current = view;
  const requested = time ?? (view === 'grown' ? 0.55 : 0.08);
  phase = options.reducedMotion
    ? requested < 0.29
      ? 0.08
      : requested < 0.71
        ? 0.54
        : 0.95
    : requested;
  const copy = scenes[view];
  title.textContent = copy.title;
  subtitle.textContent = copy.subtitle;
  actions.hidden = view !== 'loop' && view !== 'grown';
  play.textContent = options.reducedMotion ? 'Nächster Schritt' : 'Ablauf zeigen';
  for (const button of buttons)
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  show();
}

play.addEventListener('click', () => {
  if (options.reducedMotion) {
    const next = phase < 0.3 ? 0.54 : phase < 0.8 ? 0.95 : 0.08;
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
      // Keep every pickup and handoff leg visible on slower devices.
      elapsed += Math.min(140, delta);
      phase = Math.min(1, elapsed / 4000);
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
