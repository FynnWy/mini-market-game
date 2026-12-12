import { AP4_LABELS, ap4UpgradeDisplay, ap4UpgradeName } from './game/ui/Ap4Presentation';
import { AP4G_S7, s7Market } from './game/data/ap4Economy';
import { ap4UpgradeCategory } from './game/data/supplyEconomy';
import { COMPACT_LAYOUT, FLIGHT_LAYOUT } from './game/data/layout';
import { html, initializeLanguage, getLanguage, t } from './i18n';
import { loadPlayerArt } from './game/rendering/PlayerCharacter';
import { loadMarketArt } from './game/rendering/MarketArt';
import { confirmAction } from './game/ui/ConfirmDialog';
import '../styles/main.css';
import '../styles/department-panel.css';
import { ap1Enabled } from './game/data/departments';
import { AccountController } from './auth/AccountController';
import { helpContent } from './game/ui/HelpPanel';
import { AuthClient } from './auth/AuthClient';
import { GAME_CONFIG } from './game/data/gameConfig';
import { MACHINES, equipmentSpeed } from './game/data/machines';
import { plotCount, PRODUCTS } from './game/data/products';
import {
  playerLevel,
  startCarts,
  cartCapacity,
  upgradeLimit,
  UPGRADES,
  upgradeAvailable,
  upgradeGateMet,
  upgradeById,
  upgradeCost,
  requiredPlayerLevel,
  requiredOrders,
  checkoutDuration,
  cashierSpeedMultiplier,
  LEVEL_MILESTONES,
  SHELF_COLUMNS,
  shelfRows,
  xpForLevel,
  priceMultiplier,
} from './game/data/upgrades';
import { formatLedger, formatMoney } from './game/data/currency';
import { accountantCapacity } from './game/data/office';
import { helperCapacity, helperSpeedMultiplier } from './game/systems/WorkerSystem';
import { GameRuntime } from './game/GameRuntime';
import { Ap4Session, marketSnapshot } from './game/Ap4Session';
import { mountAp4RecoveryPanel } from './game/ui/Ap4RecoveryPanel';
import { AudioManager } from './game/managers/AudioManager';
import { GameEngine } from './game/systems/GameEngine';
import { startAp4Market } from './game/ui/Ap4Start';
import { AP4_SAVE_KEY, SaveSystem } from './game/systems/SaveSystem';
import { Hud } from './game/ui/Hud';
import { icon, productIcon } from './game/ui/icons';
import { goalsPanel, insightPanel, productionPanel, staffPanel } from './game/ui/BusinessPanels';
import { recommendedUpgrades } from './game/systems/BusinessInsights';
import { RUSH_TIERS, rushRequirement, type RushTier } from './game/systems/RushHourSystem';
import { workerPriority } from './game/systems/validateCareer';
import { downloadJson, mountSettingsExtras } from './game/ui/SettingsExtras';
import { isPhone } from './game/ui/phone';
import { registerOfflineGame } from './pwa';
import { protectGameGestures } from './game/ui/BrowserGestures';
import type {
  BusinessContract,
  MachineId,
  SaveRepository,
  ProductId,
  ShopStyle,
  UpgradeDefinition,
  UpgradeId,
} from './game/types';

const browserGestures = new AbortController();
protectGameGestures(browserGestures.signal);

const ap1Test = import.meta.env.MODE === 'ap1-test';
const ap2Test = import.meta.env.MODE === 'ap2-test';
const layout9Build = import.meta.env.MODE === 'ap4-layout9';
const ap4Build = layout9Build
  ? 'AP4GE-Layout9-2'
  : import.meta.env.MODE === 'ap4-bridge'
    ? 'AP4GE-Bridge-2'
    : null;
const ap4Test = import.meta.env.MODE === 'ap4-test' || ap4Build !== null;
const localOnly = ap2Test || ap4Test;
const ap2SaveKey = `${GAME_CONFIG.saveKey}.ap2`;
const saveKey = ap4Test
  ? AP4_SAVE_KEY
  : ap2Test
    ? ap2SaveKey
    : `${GAME_CONFIG.saveKey}${ap1Test ? '.ap1' : ''}`;

await initializeLanguage(ap4Test);
const app = document.querySelector<HTMLElement>('#app')!;
app.textContent = t('Opening the market…');
if (ap1Test || localOnly)
  document.title = `Mini Market · ${ap4Test ? 'AP4' : ap2Test ? 'AP2' : 'AP1'} Playtest`;

function localRepository(key: string): SaveRepository {
  return {
    read: () => localStorage.getItem(key),
    write: (value) => localStorage.setItem(key, value),
    clear: () => localStorage.removeItem(key),
    backup: (value) => localStorage.setItem(`${key}.backup`, value),
    readBackup: () => localStorage.getItem(`${key}.backup`),
    backupRecovery: (value) => localStorage.setItem(`${key}.recovery`, value),
    readRecovery: () => localStorage.getItem(`${key}.recovery`),
    ...(key === AP4_SAVE_KEY
      ? {
          writeImportSource: (text: string) => localStorage.setItem(`${key}.import-source`, text),
          readImportSource: () => localStorage.getItem(`${key}.import-source`),
        }
      : {}),
  };
}

const repository = localRepository(saveKey);
const ap4Session = ap4Build ? new Ap4Session(repository, layout9Build) : undefined;
const save =
  ap4Session?.save ?? new SaveSystem(repository, ap4Test ? 'ap4' : ap2Test ? 'ap2' : 'flight');
let initialMarket = ap4Session?.initial ?? save.load();
if (ap4Build) app.dataset.ap4Build = ap4Build;
if (ap4Test && save.status === 'idle')
  initialMarket = await startAp4Market(
    app,
    save,
    initialMarket,
    () => localStorage.getItem(ap2SaveKey),
    ap4Session,
  );
app.textContent = t('Opening the market…');
await Promise.all([loadMarketArt(), loadPlayerArt()]);
const engine = new GameEngine(
  initialMarket,
  ap4Test
    ? { economy: 'ap4', layout: initialMarket.layoutVersion }
    : ap2Test
      ? { economy: 'ap2' }
      : { ap1: ap1Test, layout: ap1Test ? COMPACT_LAYOUT : FLIGHT_LAYOUT },
);
ap4Session?.remember(marketSnapshot(engine));
const canWrite = () => !recoveryReview && !resetting && (ap4Session?.writable ?? true);
const audio = new AudioManager();
audio.setEnabled(engine.state.soundEnabled);
audio.setVolumes(engine.state.effectsVolume, engine.state.musicVolume);
let paused = false;
let ready = false;
let resetting = false;
let recoveryReview = false;
let refreshRecovery: (() => void) | undefined;
let protectionScheduled = false;
let dialogWasPaused = false;
let managementWasPaused = false;
let departmentWasPaused = false;
let managementSessionActive = false;
type ManagementCategory = UpgradeDefinition['category'] | 'goals';
let managementCategory: ManagementCategory = 'store';
let selectedRushTier: RushTier = 'gentle';
let managementMessage = '';
let managementStateKey = '';
let accountWasPaused = false;
const hud = new Hud(
  document.querySelector('#app')!,
  {
    account: () => accountController?.open(),
    sound: toggleSound,
    pause: () => setPaused(!paused),
    settings: () => showDialog('settings'),
    help: () => showDialog('help'),
    manage: showManagement,
  },
  ap4Test,
);
let runtime: GameRuntime;
try {
  runtime = new GameRuntime(document.querySelector('#game-canvas')!, {
    engine,
    save,
    audio,
    hud,
    refreshMenus: refreshManagement,
    ...(ap4Session
      ? {
          persistSnapshot: (snapshot) => {
            if (!canWrite()) return false;
            const saved = ap4Session.persist(snapshot);
            if (!saved) reflectSaveProtection();
            return saved;
          },
        }
      : {}),
    departmentDialog:
      ap1Test || localOnly
        ? {
            opened: () => {
              if (!ready || (ap4Session && !canWrite()) || document.querySelector('dialog[open]'))
                return false;
              departmentWasPaused = paused;
              setPaused(true);
              return true;
            },
            closed: () => {
              if (!departmentWasPaused) setPaused(false);
              else document.querySelector<HTMLButtonElement>('#resume-button')!.focus();
            },
          }
        : undefined,
  });
  ready = true;
  document.querySelector('#loading')!.remove();
  hud.setSaved(save.lastError === null && (ap4Session?.writable ?? true));
  registerOfflineGame(document.querySelector('#offline-status')!);
} catch (error) {
  console.error('The 3D market could not start.', error);
  document.querySelector('#loading')!.innerHTML = html(
    '<strong>The 3D market needs WebGL 2.</strong><p>Try an updated browser with hardware acceleration enabled. Your saved market is safe.</p><button class="primary-button" id="retry-game">Try again</button>',
  );
  document.querySelector('#retry-game')!.addEventListener('click', () => location.reload());
}

const accountController = localOnly
  ? undefined
  : new AccountController(
      document.querySelector<HTMLDialogElement>('#account-dialog')!,
      document.querySelector<HTMLButtonElement>('#account-button')!,
      new AuthClient(ap1Test ? '' : (import.meta.env.VITE_API_URL ?? '')),
      {
        opened: () => {
          accountWasPaused = paused;
          setPaused(true);
        },
        closed: () => {
          if (!accountWasPaused) setPaused(false);
        },
        cloud: {
          snapshot: () => JSON.parse(JSON.stringify(engine.snapshot())) as Record<string, unknown>,
          preview: (text) => {
            const state = save.previewImport(text);
            return `level ${playerLevel(state.xp)}, $${state.money.toLocaleString()}, ${state.totalServed} paid orders`;
          },
          restore: (text) => {
            if (!save.restore(text))
              throw new Error(save.lastError ?? 'Could not restore this backup.');
            resetting = true;
            runtime.setPaused(true);
            location.reload();
          },
        },
      },
    );
if (localOnly) document.querySelector<HTMLElement>('#account-button')!.hidden = true;
void accountController?.initialize();

function setPaused(value: boolean): void {
  if (!ready) return;
  paused = value;
  runtime.setControlsBlocked(paused);
  runtime.setPaused((paused && engine.state.safePause) || (ap4Session ? !canWrite() : false));
  if (paused) {
    runtime.persist();
  } else {
    audio.unlock();
    document.querySelector<HTMLElement>('#game-canvas')!.focus({ preventScroll: true });
  }
  hud.setPaused(paused, engine.state.safePause);
}

function toggleSound(): void {
  if (!ready || (ap4Session && !canWrite())) return;
  audio.unlock();
  engine.state.soundEnabled = !engine.state.soundEnabled;
  audio.setEnabled(engine.state.soundEnabled);
  hud.update(engine.state);
  runtime.persist();
  if (!document.querySelector('dialog[open]'))
    document.querySelector<HTMLElement>('#game-canvas')!.focus({ preventScroll: true });
}

function showDialog(kind: 'settings' | 'help'): void {
  if (!ready || document.querySelector('dialog[open]')) return;
  const dialog = document.querySelector<HTMLDialogElement>('#settings-dialog')!;
  dialogWasPaused = paused;
  if (ap4Session && kind === 'settings') {
    // Recovery confirmation sees a stable snapshot. Opening or closing Settings does not write.
    paused = true;
    runtime.setPaused(true);
    runtime.setControlsBlocked(true);
    hud.setPaused(true, engine.state.safePause);
  } else setPaused(true);
  dialog.innerHTML = html(
    `<div class="dialog-heading"><h2>${kind === 'settings' ? 'Make yourself at home.' : 'Small steps. Fresh starts.'}</h2><button class="icon-button" id="dialog-close" aria-label="Close dialog">${icon('close')}</button></div>` +
      (kind === 'help'
        ? '<p>Gold footprint circles show a place to stand. They turn green when you are close enough to collect, stock, or load items.</p>'
        : '') +
      (kind === 'help'
        ? helpContent(ap4Test)
        : `${localOnly ? '' : '<div class="setting-row phone-only"><span>Player account<small>Sign in for cloud backups</small></span><button id="dialog-account" class="secondary-button">Open account</button></div>'}<div class="setting-row"><span>Market sounds<small>Original melodies & little rewards</small></span><button id="dialog-sound" class="secondary-button">${engine.state.soundEnabled ? 'Sound on' : 'Sound off'}</button></div><div class="setting-row audio-setting"><label for="effects-volume">Sound effects<small>Pickups, stocking and register chimes</small></label><input id="effects-volume" type="range" min="0" max="100" value="${Math.round(engine.state.effectsVolume * 100)}" aria-label="Sound effects volume"></div><div class="setting-row audio-setting"><label for="music-volume">Background music<small>Cheerful original tune · set to 0 to mute</small></label><input id="music-volume" type="range" min="0" max="100" value="${Math.round(engine.state.musicVolume * 100)}" aria-label="Background music volume"></div><div class="setting-row"><span>Your little business<small>${engine.state.totalServed} customers · $${engine.state.totalEarned} lifetime earned</small></span>${icon('leaf')}</div><div class="setting-row"><span>A fresh beginning<small>Erase this device’s market progress</small></span><button id="reset-button" class="danger-button">Reset game</button></div><p id="market-save-note">Your market is saved automatically in this browser. Clearing browser data also clears your save.</p>`),
  );
  dialog.querySelector('#dialog-close')!.addEventListener('click', () => dialog.close());
  if (kind === 'settings')
    mountSettingsExtras(dialog, engine, save, {
      persist: () => runtime.persist(),
      pauseChanged: () => {
        if (!ap4Session) setPaused(paused);
      },
      restoreReady: () => {
        resetting = true;
        runtime.setPaused(true);
        location.reload();
      },
      ...(ap4Session
        ? {
            canWrite,
            persistLanguage: () => runtime.persist(),
            restoreBackup: (text) => {
              const restored = ap4Session.restore(text, marketSnapshot(engine));
              if (!restored) reflectSaveProtection();
              return restored;
            },
          }
        : {}),
    });
  if (kind === 'settings' && ap4Build && ap4Session) {
    refreshRecovery = mountAp4RecoveryPanel(
      dialog,
      { layout: engine.state.layoutVersion, build: ap4Build, session: ap4Session },
      {
        exportCurrent: () =>
          downloadJson('mini-market-ap4-session.json', save.export(marketSnapshot(engine))),
        exportStored: (text) => downloadJson('mini-market-ap4-stored.json', text),
        exportRecovery: (text) => downloadJson('mini-market-ap4-recovery.json', text),
        reviewChanged: (open) => {
          recoveryReview = open;
        },
        perform: (action) => {
          runtime.setPaused(true);
          const result = ap4Session.perform(action, marketSnapshot(engine));
          if (!ap4Session.writable) {
            hud.setSaved(false);
            syncProtectedSettings();
          }
          return result;
        },
      },
    );
    syncProtectedSettings();
  }
  // Phones: the account button lives here instead of the main view, and the language
  // choice moves below the everyday settings.
  dialog.querySelector('#dialog-account')?.addEventListener('click', () => {
    // Open the account once Settings has closed and restored the pause state.
    dialog.addEventListener('close', () => accountController?.open(), { once: true });
    dialog.close();
  });
  const language = dialog.querySelector('.language-setting');
  if (language && isPhone()) dialog.append(language);
  for (const [id, field] of [
    ['effects-volume', 'effectsVolume'],
    ['music-volume', 'musicVolume'],
  ] as const) {
    dialog.querySelector<HTMLInputElement>(`#${id}`)?.addEventListener('input', (event) => {
      engine.state[field] = Number((event.target as HTMLInputElement).value) / 100;
      audio.setVolumes(engine.state.effectsVolume, engine.state.musicVolume);
      runtime.persist();
    });
  }
  dialog.querySelector('#dialog-sound')?.addEventListener('click', () => {
    toggleSound();
    dialog.querySelector('#dialog-sound')!.textContent = t(
      engine.state.soundEnabled ? 'Sound on' : 'Sound off',
    );
  });
  dialog.querySelector('#reset-button')?.addEventListener('click', () => {
    if (ap4Session && !canWrite()) return;
    dialog.innerHTML = html(
      `<div class="dialog-heading"><h2>Start fresh?</h2></div><p>${ap4Test ? AP4_LABELS.reset : 'This will erase your money, upgrades, and farm progress on this device. This cannot be undone.'}</p><div class="dialog-actions"><button id="cancel-reset" class="secondary-button">Keep my market</button><button id="confirm-reset" class="danger-button">Yes, reset game</button></div>`,
    );
    dialog.querySelector('#cancel-reset')!.addEventListener('click', () => dialog.close());
    dialog.querySelector('#confirm-reset')!.addEventListener('click', () => {
      if (ap4Session && !canWrite()) return;
      const cleared = ap4Session ? ap4Session.reset() : save.reset();
      if (cleared) {
        resetting = true;
        // Stop background autosaves during navigation so they cannot recreate the deleted save.
        runtime.setPaused(true);
        location.reload();
      } else if (ap4Session && !ap4Session.writable) {
        reflectSaveProtection();
      } else
        dialog.innerHTML = html(
          '<h2>Reset unavailable</h2><p>Your browser blocked access to storage. Please check site storage permissions and reload.</p><form method="dialog"><button class="secondary-button">Close</button></form>',
        );
    });
  });
  dialog.showModal();
}

const allManagementTabs: Array<{
  id: ManagementCategory;
  title: string;
  icon: string;
  subtitle: string;
}> = [
  { id: 'goals', title: 'Goals', icon: 'star', subtitle: 'Build a business at your own pace.' },
  { id: 'store', title: 'Store', icon: 'manage', subtitle: 'Make room for the next good thing.' },
  {
    id: 'farms',
    title: ap4Test ? AP4_LABELS.products : 'Farms',
    icon: 'leaf',
    subtitle: ap4Test ? AP4_LABELS.productsDetail : 'Every plot grows its own fresh harvest.',
  },
  {
    id: 'machines',
    title: 'Machines',
    icon: 'machine',
    subtitle: 'Turn fresh ingredients into something more.',
  },
  {
    id: 'staff',
    title: 'Staff',
    icon: 'worker',
    subtitle: 'A little help makes a growing market easier.',
  },
];

const managementTabs = ap4Test
  ? allManagementTabs.filter(({ id }) => id !== 'machines')
  : allManagementTabs;

function showManagement(): void {
  if (!ready || (ap4Session && !canWrite()) || document.querySelector('dialog[open]')) return;
  managementWasPaused = paused;
  managementSessionActive = true;
  managementMessage = '';
  setPaused(true);
  renderManagement();
  document.querySelector<HTMLDialogElement>('#management-dialog')!.showModal();
}

function upgradePresentation(upgrade: UpgradeDefinition): {
  current: string;
  next: string;
  detail: string;
  level: string;
} {
  const state = engine.state;
  const level = state.upgrades[upgrade.id];
  const limit = upgradeLimit(state, upgrade.id);
  const next = Math.min(limit, level + 1);
  const result = {
    current: `Level ${level}`,
    next: `Level ${next}`,
    detail: upgrade.description,
    level: `LEVEL ${level} / ${limit}`,
  };
  if (state.supply) {
    const presentation = ap4UpgradeDisplay(state, upgrade);
    if (presentation) return presentation;
  }
  const farm = PRODUCTS.find((product) => product.plotUpgrade === upgrade.id);
  if (farm) {
    const plots = plotCount(state, farm.id);
    const unit =
      farm.id === 'egg'
        ? 'nests'
        : farm.id === 'milk'
          ? 'cows'
          : farm.id === 'carrot' || farm.id === 'strawberry'
            ? 'beds'
            : farm.id === 'corn' || farm.id === 'wheat'
              ? 'plots'
              : 'plants';
    const nextPlots = Math.min(farm.maxPlots, plots + 1);
    result.current = `${plots} ${plots === 1 ? unit.slice(0, -1) : unit}`;
    result.next = `${nextPlots} ${nextPlots === 1 ? unit.slice(0, -1) : unit}`;
    result.level = `${plots} / ${farm.maxPlots} ${unit.toUpperCase()}`;
    result.detail = `Each ${unit.slice(0, -1)} produces ${farm.yieldPerPlot} ${(farm.yieldPerPlot === 1 ? farm.name : farm.plural).toLowerCase()} every ${farm.productionTime / 1000}s. ${farm.maxPlots} maximum.${farm.id === 'carrot' ? ' Each new bed costs 20% more.' : ''}`;
    return result;
  }
  const machine = MACHINES.find((entry) => entry.upgrade === upgrade.id);
  if (machine) {
    result.current = level ? `Up to ${2 * level} ${machine.outputUnit}` : 'Not built';
    result.next = `Up to ${2 * next} ${machine.outputUnit} / batch`;
    result.detail = `${t(machine.recipe)} · ${t('Twelve machine levels, from 2 to 24 items per batch. Upgrade production speed separately.')}`;
    return result;
  }
  switch (upgrade.id) {
    case 'sprint':
      result.current = `${GAME_CONFIG.sprintDuration / 1000 + level * 0.5} ${t('seconds')}`;
      result.next = `${GAME_CONFIG.sprintDuration / 1000 + next * 0.5} ${t('seconds')}`;
      break;
    case 'inventory':
      result.current = `${state.inventoryCapacity} items`;
      result.next = `${GAME_CONFIG.playerStartCapacity + next * 4} items`;
      result.detail =
        'Four more spaces in your own basket. Carry any mix of raw and finished products.';
      break;
    case 'shelf':
      result.current = `${shelfRows(level)} rows · ${shelfRows(level) * SHELF_COLUMNS} items`;
      result.next = `${shelfRows(next)} rows · ${shelfRows(next) * SHELF_COLUMNS} items`;
      result.detail =
        'Add four spaces to every shelf at player levels 3, 10, 20, 30 and 40. Maximum: 8 rows, 32 items. Keep your existing stock.';
      if (state.supply) result.detail = `Adds space to each stand and its receiving pallet.`;
      break;
    case 'carts':
      result.current = `${cartCapacity(state)} ${state.ap2 ? 'parking bays' : 'carts'}`;
      result.next = `${Math.min(GAME_CONFIG.customerMax, startCarts(state) + next)} ${state.ap2 ? 'parking bays' : 'carts'}`;
      result.detail = state.ap2
        ? `${startCarts(state)} bays with current expansion. One parking bay and cart per shopper.`
        : ap1Enabled(state)
          ? `${startCarts(state)} base carts with current expansion. Buy one extra cart to admit another shopper.`
          : 'Start with 3 carts and buy one more at a time. After 10 carts, unlock another every two player levels from level 20. Reach 50 carts at player level 98.';
      break;
    case 'expansion': {
      const areas = [
        'Original market',
        'Production department',
        'Coffee corner',
        'Carrot garden',
        'Dairy meadow',
      ];
      result.current = areas[level];
      result.next = areas[next];
      result.detail =
        level === 0
          ? 'Open the production department and unlock the option to build a tomato cannery.'
          : level === 1
            ? 'Add the first coffee plant, a bean shelf, and room to build a coffee grinder.'
            : level === 2
              ? 'Open a carrot garden with its first bed and a carrot shelf. Grow up to eight beds.'
              : level === 3
                ? 'Open the dairy meadow with one cow and a milk shelf. Add cows or build the dairy kitchen for cheese.'
                : 'All four departments are open. Keep improving your farms, machines, and staff.';
      break;
    }
    case 'brand': {
      const label = (value: number) =>
        value < 10_000 ? `×${+value.toFixed(2)}` : `×${formatMoney(value).slice(1)}`;
      result.current = `${label(priceMultiplier(level))} sale prices`;
      result.next = `${label(priceMultiplier(next))} sale prices`;
      result.detail =
        'Fifty brand levels. Each multiplies every sale price by 1.5, from single dollars up to billions per basket. Serving checkout yourself still adds a 50% tip.';
      break;
    }
    case 'corn':
      result.current = level ? 'Corn unlocked' : 'Not planted';
      result.next = '1 corn plot';
      result.level = level ? 'UNLOCKED' : 'NEW PRODUCT';
      result.detail = 'The first plot grows 2 corn every 5s. Add more with the Corn plots upgrade.';
      break;
    case 'machineSpeed':
      result.current = `${equipmentSpeed(level).toFixed(2)}× production speed`;
      result.next = `${equipmentSpeed(next).toFixed(2)}× production speed`;
      result.detail =
        'Twenty production-speed upgrades. The first four add 20% each; later tiers add 6% each. Applies to every processor.';
      break;
    case 'helpers':
      result.current = `${level} ${state.supply ? t(level === 1 ? AP4_LABELS.worker : AP4_LABELS.workers) : level === 1 ? 'helper' : 'helpers'}`;
      result.next = `${next} ${state.supply ? t(next === 1 ? AP4_LABELS.worker : AP4_LABELS.workers) : next === 1 ? 'helper' : 'helpers'}`;
      result.detail = state.supply
        ? `Each stock worker carries goods from receiving to the stands and returns leftovers.`
        : 'Hire up to 20 helpers. After the first three, another hire unlocks every five player levels, starting at level 15. They harvest, process and restock.';
      break;
    case 'helperCapacity':
      result.current = `${helperCapacity(state)} items each`;
      result.next = `${helperCapacity({ ...state, upgrades: { ...state.upgrades, helperCapacity: next } })} items each`;
      result.level = `LEVEL ${level + 1} / ${upgrade.maxLevel + 1}`;
      result.detail = state.supply
        ? `Each upgrade adds one space to every stock worker’s basket.`
        : ap1Enabled(state)
          ? 'Each upgrade adds one space to every helper’s basket.'
          : 'Thirty carrying levels: start with 2 items, then add one space per level for every helper, up to 31 items.';
      break;
    case 'helperSpeed':
      result.current = `${helperSpeedMultiplier(level).toFixed(2)}× speed`;
      result.next = `${helperSpeedMultiplier(next).toFixed(2)}× speed`;
      result.level = `LEVEL ${level + 1} / ${upgrade.maxLevel + 1}`;
      result.detail =
        'Thirty walking-speed levels. Early upgrades add 10%; advanced upgrades add 2.5% to keep movement controllable.';
      break;
    case 'cashier':
      result.current = level
        ? `${(checkoutDuration(state) / 1000).toFixed(2)}s / customer`
        : 'Not hired';
      result.next = `${(4.5 / cashierSpeedMultiplier(next)).toFixed(2)}s / customer`;
      result.detail = level
        ? 'Thirty checkout levels. Early upgrades add 25% service speed; advanced tiers add 5%. Cash stays in the pile until you or your accountant collect it.'
        : 'You serve in 1 second. A new cashier takes 4.5 seconds but keeps selling while you harvest. Collect the cash yourself.';
      break;
    case 'secondCashier':
      result.current = level ? '2 staffed checkouts' : '1 checkout';
      result.next = 'Second cashier + cash pile';
      result.detail = state.supply
        ? `The second cashier opens a separate queue and cash pile. Cashier speed upgrades apply to both.`
        : 'Unlock at player level 20 after hiring your first cashier. The second employee shares cashier speed upgrades and serves from the same queue. Each has a separate cash pile with no storage limit; collect both yourself.';
      break;
    case 'customers':
      result.current = level ? `+${level * 20}% arrivals` : 'Not hired';
      result.next = `+${next * 20}% arrivals`;
      result.detail =
        'Thirty marketing levels. Each adds 20% of the base arrival rate. Shoppers still need available carts and stocked shelves.';
      break;
    case 'accountant': {
      result.current = level ? `${formatLedger(accountantCapacity(state))} / trip` : 'Not hired';
      const nextState = { ...state, upgrades: { ...state.upgrades, accountant: next } };
      result.next = `${formatLedger(accountantCapacity(nextState))} / trip`;
      result.detail = state.ap2
        ? 'Trip capacity grows with accountant levels and the highest department price factor. Collect deposited cash from the vault before spending it.'
        : 'Thirty accountant levels. Carry $100 per level from registers to the office, complete paperwork, then deposit in the vault. Collect from the vault yourself to spend it. Audits still earn bonus XP from paid orders.';
      break;
    }
    case 'driveThrough':
      result.current = level ? 'Lane open' : 'Not built';
      result.next = 'Cars & bikes enabled';
      result.level = level ? 'OPEN' : 'NEW SERVICE';
      result.detail =
        'Cars and bikes arrive with two to four requested items. Load each item at the drive window, then collect payment.';
      break;
    case 'driveRunner':
      result.current = level ? `${(1.07 ** (level - 1)).toFixed(2)}× speed` : 'Not hired';
      result.next = `${(1.07 ** (next - 1)).toFixed(2)}× speed`;
      result.detail =
        'Twenty runner levels. Take requested items from shelves and load vehicles. Each training level adds 7% loading speed.';
      break;
    case 'driveCashier':
      result.current = level ? `${(1.07 ** (level - 1)).toFixed(2)}× speed` : 'Not hired';
      result.next = `${(1.07 ** (next - 1)).toFixed(2)}× speed`;
      result.detail =
        'Twenty drive-through cashier levels. Each training level adds 7% payment speed. Cash waits for you or the accountant to collect it.';
      break;
  }
  return result;
}

function upgradeRequirement(upgrade: UpgradeDefinition): string {
  const requirements = Object.entries(upgrade.requires ?? {})
    .filter(([id, level]) => engine.state.upgrades[id as UpgradeId] < level!)
    .map(([id, level]) => {
      if (id === 'expansion')
        return ap4Test
          ? `${t('Expansion')} ${level}`
          : [
              'the original market',
              'the production department',
              'the coffee corner',
              'the carrot garden',
              'the dairy meadow',
            ][level!];
      if (id === 'helpers') return ap4Test ? t(AP4_LABELS.worker) : 'at least one harvest helper';
      if (id === 'driveThrough') return 'the drive-through service';
      return `${ap4Test ? ap4UpgradeName(upgradeById(id as UpgradeId)) : upgradeById(id as UpgradeId).name} level ${level}`;
    });
  const level = requiredPlayerLevel(engine.state, upgrade.id);
  if (playerLevel(engine.state.xp) < level) requirements.unshift(t(`Player level ${level}`));
  if (s7Market(engine.state) && !upgradeGateMet(engine.state, upgrade.id)) {
    if (
      upgrade.id === 'secondCashier' &&
      engine.state.upgrades.expansion < AP4G_S7.secondCheckout.expansion
    )
      requirements.push(`${t('Expansion')} ${AP4G_S7.secondCheckout.expansion}`);
    if (upgrade.id === 'accountant' && engine.getOfficeOffer()) requirements.push(t('Office'));
  }
  const orders = requiredOrders(engine.state, upgrade.id);
  if (engine.state.totalServed < orders)
    requirements.push(`${orders} paid orders (${engine.state.totalServed}/${orders})`);
  return requirements.join(' and ');
}

function milestoneReward(id: UpgradeId, tier: number): string {
  if (id === 'carts')
    return `${Math.min(GAME_CONFIG.customerMax, startCarts(engine.state) + tier)} carts`;
  if (id === 'shelf')
    return `${shelfRows(tier)} shelf rows (${shelfRows(tier) * SHELF_COLUMNS} items)`;
  if (id === 'inventory') return `${GAME_CONFIG.playerStartCapacity + tier * 4}-item basket`;
  const title = ap4Test ? ap4UpgradeName(upgradeById(id)) : upgradeById(id).name;
  if (id === 'secondCashier' && s7Market(engine.state))
    return `${title} (${t('Expansion')} ${AP4G_S7.secondCheckout.expansion})`;
  return `${title} tier ${tier}`;
}

function progressionMilestones() {
  const state = engine.state;
  if (!s7Market(state)) return LEVEL_MILESTONES;
  const checkout = 'secondCashier';
  const required = requiredPlayerLevel(
    { ...state, upgrades: { ...state.upgrades, [checkout]: 0 } },
    checkout,
  );
  const levels = new Map(
    LEVEL_MILESTONES.map(({ level, rewards }) => [
      level,
      rewards.filter(({ id }) => id !== checkout),
    ]),
  );
  levels.set(required, [...(levels.get(required) ?? []), { id: checkout, tier: 1 }]);
  return [...levels]
    .filter(([, rewards]) => rewards.length > 0)
    .sort(([a], [b]) => a - b)
    .map(([level, rewards]) => ({ level, rewards }));
}

function progressionOverview(): string {
  const state = engine.state;
  const level = playerLevel(state.xp);
  const milestones = progressionMilestones();
  const next = milestones.find((milestone) => milestone.level > level);
  const remaining = xpForLevel(level + 1) - state.xp;
  const headline = next
    ? `Level ${next.level} unlocks ${next.rewards
        .slice(0, 2)
        .map(({ id, tier }) => milestoneReward(id, tier))
        .join(' · ')}${next.rewards.length > 2 ? ' and more' : ''}`
    : 'All milestone tiers unlocked — finish your upgrades in Manage.';
  return `<section class="progression-overview" aria-label="Player progression"><strong>${headline}</strong><p>${remaining.toLocaleString()} XP to level ${level + 1} · ${state.totalServed.toLocaleString()} customers served</p><p>Every paid order: <b>5 XP for the customer + 2 XP per item.</b> Store and drive-through sales both count. Reaching a level unlocks upgrades to buy with money.</p><details><summary>View level rewards</summary><ol class="milestone-list">${milestones.map((milestone) => `<li class="${milestone.level <= level ? 'unlocked' : ''}"><span>Level ${milestone.level}<small>${milestone.level <= level ? 'Unlocked' : `${Math.max(0, xpForLevel(milestone.level) - state.xp).toLocaleString()} XP away`}</small></span><span>${milestone.rewards.map(({ id, tier }) => milestoneReward(id, tier)).join(' · ')}</span></li>`).join('')}</ol></details></section>`;
}

function renderManagement(): void {
  const dialog = document.querySelector<HTMLDialogElement>('#management-dialog')!;
  const openDetails = new Set(
    [...dialog.querySelectorAll('details[open]')].map(
      (d) => d.querySelector('summary')?.textContent,
    ),
  );
  const previousFocus = dialog.contains(document.activeElement)
    ? document.activeElement?.id
    : undefined;
  const scrollTop = dialog.querySelector('.management-content')?.scrollTop ?? 0;
  const tab = managementTabs.find((entry) => entry.id === managementCategory)!;
  const state = engine.state;
  const recommended = recommendedUpgrades(state);
  const rushCard = `<section class="rush-card" aria-label="Rush hour challenge">
    <div><strong>Optional rush hour · 90 seconds</strong><p>Pick a challenge that fits your shop. No cash penalty. ${state.safePause ? 'Safe pause freezes challenge timers in menus.' : 'Timers keep running in Manage.'}</p></div>
    <fieldset class="rush-choices"><legend>Challenge</legend><div class="rush-choice-grid">${RUSH_TIERS.map(
      (tier) => `<label class="rush-choice" for="rush-tier-${tier.id}">
        <input type="radio" name="rush-tier" id="rush-tier-${tier.id}" value="${tier.id}" ${selectedRushTier === tier.id ? 'checked' : ''}>
        <span class="rush-choice-tile"><span class="rush-choice-heading"><strong>${tier.name}</strong><span class="rush-choice-check" aria-hidden="true">${icon('check', 14)}</span></span><span class="rush-choice-stats"><span>${tier.goal} orders</span><span class="rush-choice-reward">${icon('star', 14)}<span>${tier.xp} XP</span></span></span></span>
      </label>`,
    ).join('')}</div></fieldset>
    <div class="rush-card-footer"><small id="management-rush-result" role="status"></small><button id="start-rush" class="primary-button"></button></div>
  </section>`;
  dialog.innerHTML =
    html(`<div class="management-header"><div><span class="eyebrow">YOUR LITTLE BUSINESS</span><h2>Make room to grow.</h2></div><button class="icon-button" id="management-close" aria-label="Close management">${icon('close')}</button></div>
    <div class="management-summary"><span>${icon('coin', 18)} <strong id="management-money">${formatLedger(state.money)}</strong></span><span>${icon('star', 16)} <span id="management-xp"></span></span><span>${state.workers.length} ${ap4Test ? t(state.workers.length === 1 ? AP4_LABELS.worker : AP4_LABELS.workers) : state.workers.length === 1 ? 'helper working' : 'helpers working'}</span></div>
    <div class="management-tabs" role="tablist" aria-label="Management categories">${managementTabs.map((entry) => `<button id="management-tab-${entry.id}" role="tab" aria-selected="${entry.id === managementCategory}" aria-controls="management-panel" tabindex="${entry.id === managementCategory ? 0 : -1}" data-category="${entry.id}">${icon(entry.icon, 18)}${entry.title}</button>`).join('')}</div>
    <div class="management-content" id="management-panel" role="tabpanel" aria-labelledby="management-tab-${managementCategory}" tabindex="0">${managementCategory === 'goals' ? `${goalsPanel(state)}${rushCard}<details class="future-upgrades"><summary>Player-level roadmap</summary>${progressionOverview()}</details>` : insightPanel(state)}${managementCategory === 'staff' ? staffPanel(state) : ''}${managementCategory === 'machines' ? productionPanel(state) : ''}<p class="management-intro">${tab.subtitle}</p><div class="upgrade-grid">${UPGRADES.filter(
      ({ id }) => !state.ap2 || id !== 'brand',
    )
      .filter(
        (upgrade) =>
          (state.supply ? ap4UpgradeCategory(upgrade) : upgrade.category) === managementCategory,
      )
      .sort(
        (a, b) =>
          Number(upgradeAvailable(state, b.id)) - Number(upgradeAvailable(state, a.id)) ||
          Number(recommended.includes(b.id)) - Number(recommended.includes(a.id)),
      )
      .map((upgrade) => {
        const presentation = upgradePresentation(upgrade);
        const name = state.supply ? ap4UpgradeName(upgrade) : upgrade.name;
        const maxed = state.upgrades[upgrade.id] >= upgradeLimit(state, upgrade.id);
        const available = upgradeAvailable(state, upgrade.id);
        const cost = upgradeCost(state, upgrade.id);
        const affordable = state.money >= cost;
        const product = PRODUCTS.find((entry) => entry.id === upgrade.icon);
        const buttonLabel = maxed
          ? 'Fully upgraded'
          : !available
            ? playerLevel(state.xp) < requiredPlayerLevel(state, upgrade.id)
              ? `Player level ${requiredPlayerLevel(state, upgrade.id)}`
              : 'Unlock first'
            : !affordable
              ? `Need ${formatLedger(cost - state.money)} more`
              : state.upgrades[upgrade.id] === 0 &&
                  [
                    'cashier',
                    'customers',
                    'accountant',
                    'helpers',
                    'driveRunner',
                    'driveCashier',
                  ].includes(upgrade.id)
                ? `Hire · ${formatLedger(cost)}`
                : `Buy · ${formatLedger(cost)}`;
        const card = `<article class="upgrade-card ${maxed ? 'maxed' : ''} ${available ? '' : 'unavailable'}" data-upgrade="${upgrade.id}"><div class="upgrade-card-heading"><span class="upgrade-symbol">${product ? productIcon(product.id) : icon(upgrade.icon, 25)}</span><div><small>${recommended.includes(upgrade.id) ? 'SUGGESTED · ' : ''}${presentation.level}</small><h3>${name}</h3></div></div><div class="upgrade-effect"><span>${presentation.current}</span>${maxed ? icon('check', 16) : `${icon('arrow', 16)}<strong>${presentation.next}</strong>`}</div><p>${presentation.detail}</p>${!available && !maxed ? `<div class="upgrade-requirement">${icon('lock', 13)} Requires ${upgradeRequirement(upgrade)}</div>` : ''}<div class="upgrade-purchase"><span class="upgrade-cost">${maxed ? 'All set' : formatLedger(cost)}</span><button id="buy-${upgrade.id}" class="upgrade-buy" data-buy-upgrade="${upgrade.id}" ${maxed || !available || !affordable ? 'disabled' : ''} aria-label="${maxed ? `${name}: fully upgraded` : `Buy ${name} for $${cost}`}">${buttonLabel}</button></div></article>`;
        return !available && !maxed
          ? `<details class="locked-upgrade"><summary>${name}<small>${upgradeRequirement(upgrade)}</small></summary>${card}</details>`
          : card;
      })
      .join(
        '',
      )}</div></div><div id="management-status" class="management-status" role="status" aria-live="polite">${managementMessage || (state.safePause ? 'Safe pause is on. Your market and timers are paused.' : 'Your market keeps running. Theft is protected while menus are open.')}</div>`);
  dialog.querySelectorAll('details').forEach((d) => {
    d.open = openDetails.has(d.querySelector('summary')?.textContent);
  });
  managementStateKey = currentManagementStateKey();
  refreshManagementValues(dialog);
  dialog.querySelector<HTMLElement>('.management-content')!.scrollTop = scrollTop;
  if (previousFocus) {
    const replacement = dialog.querySelector<HTMLButtonElement>(`#${previousFocus}`);
    (replacement && !replacement.disabled
      ? replacement
      : dialog.querySelector<HTMLElement>(`#management-tab-${managementCategory}`)
    )?.focus({ preventScroll: true });
  }
}

function currentManagementStateKey(): string {
  const state = engine.state;
  // Only rebuild upgrade cards when their prices, requirements or affordability change.
  return JSON.stringify([
    state.money,
    playerLevel(state.xp),
    state.totalServed,
    state.workers.length,
    state.upgrades,
    state.officeAnnex,
    state.ap2 ? Object.values(state.ap2.departments).map(({ quality }) => quality) : null,
    state.career.claimed,
    state.career.contractsCompleted,
    state.career.style,
  ]);
}

function refreshManagementValues(dialog: HTMLDialogElement): void {
  const { rush, xp, totalServed } = engine.state;
  const setText = (selector: string, text: string) => {
    const node = dialog.querySelector(selector);
    const translated = t(text);
    if (node && node.textContent !== translated) node.textContent = translated;
  };
  const start = dialog.querySelector<HTMLButtonElement>('#start-rush');
  const requirement = rushRequirement(engine.state, selectedRushTier);
  if (start) start.disabled = rush.remainingMs > 0 || rush.cooldownMs > 0 || Boolean(requirement);
  setText(
    '#start-rush',
    rush.remainingMs
      ? `In progress · ${Math.ceil(rush.remainingMs / 1000)}s · ${rush.completed}/${rush.goal} orders`
      : rush.cooldownMs
        ? `Ready in ${Math.ceil(rush.cooldownMs / 1000)}s`
        : requirement || 'Start rush hour',
  );
  setText(
    '#management-rush-result',
    rush.result === 'won'
      ? `Last rush: completed! +${rush.rewardXp} XP.`
      : rush.result === 'missed'
        ? `Last rush: ${rush.completed}/${rush.goal} orders. Restock and try again.`
        : 'Optional challenge. Stock your shelves before starting.',
  );
  setText('#management-xp', `Level ${playerLevel(xp)} · ${xp.toLocaleString()} XP`);
  setText(
    '.progression-overview > p',
    `${(xpForLevel(playerLevel(xp) + 1) - xp).toLocaleString()} XP to level ${playerLevel(xp) + 1} · ${totalServed.toLocaleString()} customers served`,
  );
  for (const [index, milestone] of progressionMilestones().entries())
    setText(
      `.milestone-list > li:nth-child(${index + 1}) small`,
      milestone.level <= playerLevel(xp)
        ? 'Unlocked'
        : `${Math.max(0, xpForLevel(milestone.level) - xp).toLocaleString()} XP away`,
    );
}

function refreshManagement(): void {
  const dialog = document.querySelector<HTMLDialogElement>('#management-dialog')!;
  if (!managementSessionActive || !dialog.open) return;
  // Do not replace a native picker or partially typed target when a sale arrives.
  if (
    dialog.contains(document.activeElement) &&
    document.activeElement?.matches('select, input:not([type="radio"])')
  ) {
    refreshManagementValues(dialog);
    return;
  }
  if (managementStateKey !== currentManagementStateKey()) renderManagement();
  else refreshManagementValues(dialog);
}

const managementDialog = document.querySelector<HTMLDialogElement>('#management-dialog')!;
function restoreManagementPause(): void {
  if (!managementSessionActive) return;
  managementSessionActive = false;
  if (!managementWasPaused) setPaused(false);
  else document.querySelector<HTMLButtonElement>('#resume-button')!.focus();
}
function closeManagement(): void {
  managementDialog.close();
  restoreManagementPause();
}
managementDialog.addEventListener('click', async (event) => {
  const target = event.target as Element;
  if (ap4Session && !canWrite() && !target.closest('#management-close')) return;
  const pinButton = target.closest<HTMLButtonElement>('[data-pin-goal]');
  if (pinButton && engine.career.togglePin(pinButton.dataset.pinGoal!)) {
    runtime.persist();
    hud.update(engine.state);
    renderManagement();
    return;
  }
  const adjust = target.closest<HTMLButtonElement>('[data-stock-adjust]');
  if (adjust) {
    if (adjust.disabled) return;
    const input = document.getElementById(
      adjust.getAttribute('aria-controls')!,
    ) as HTMLInputElement;
    const current = Number(input.value);
    input.value = String(
      Math.max(
        0,
        Math.min(
          Number(input.max),
          (Number.isFinite(current) ? current : 0) + Number(adjust.dataset.stockAdjust),
        ),
      ),
    );
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  if (target.closest('#start-rush')) {
    if (engine.rush.start(selectedRushTier)) {
      runtime.persist();
      managementWasPaused = false;
      closeManagement();
    }
    return;
  }
  if (target.closest('#management-close')) {
    closeManagement();
    return;
  }
  const tab = target.closest<HTMLButtonElement>('[data-category]');
  if (tab) {
    managementCategory = tab.dataset.category as ManagementCategory;
    managementMessage = '';
    managementDialog.querySelector('.management-content')!.scrollTop = 0;
    renderManagement();
    managementDialog.querySelector<HTMLElement>(`#management-tab-${managementCategory}`)!.focus();
    return;
  }
  const goal = target.closest<HTMLButtonElement>('[data-claim-goal]');
  const contract = target.closest<HTMLButtonElement>('[data-contract]');
  const style = target.closest<HTMLButtonElement>('[data-style]');
  if (goal || contract || style || target.closest('#claim-contract, #cancel-contract')) {
    if (target.closest('button:disabled')) return;
    let changed = false;
    if (goal) changed = engine.career.claimMilestone(goal.dataset.claimGoal!);
    else if (contract)
      changed = engine.career.acceptContract(contract.dataset.contract as BusinessContract['kind']);
    else if (style) changed = engine.career.setStyle(style.dataset.style as ShopStyle);
    else if (target.closest('#claim-contract')) changed = engine.career.claimContract();
    else if (
      await confirmAction(
        'Abandon this optional contract? Progress on it will be cleared; no money is lost.',
      )
    ) {
      if (ap4Session && !canWrite()) return;
      engine.career.cancelContract();
      changed = true;
    }
    if (changed) {
      const saved = runtime.persist();
      hud.update(engine.state);
      managementMessage = saved
        ? 'Saved. Your next goal is ready when you are.'
        : 'Saving is unavailable. Download a backup in Settings.';
    }
    renderManagement();
    return;
  }
  const button = target.closest<HTMLButtonElement>('[data-buy-upgrade]');
  if (!button || button.disabled || (ap4Session && !canWrite())) return;
  const id = button.dataset.buyUpgrade as UpgradeId;
  if (!UPGRADES.some((upgrade) => upgrade.id === id)) return;
  const upgrade = upgradeById(id);
  const name = ap4Test ? ap4UpgradeName(upgrade) : upgrade.name;
  const purchased = engine.purchaseUpgrade(id);
  managementMessage = purchased
    ? `${name} upgraded. Saved to this device.`
    : 'That upgrade is not available yet.';
  if (purchased) {
    const saved = runtime.persist();
    hud.update(engine.state);
    runtime.render();
    if (!saved) managementMessage = `${name} upgraded. Saving is unavailable; keep this tab open.`;
    else if (id === 'cashier' && engine.state.upgrades.cashier === 1)
      managementMessage = ap1Enabled(engine.state)
        ? 'Your cashier is on duty. Stand beside checkout to help them serve faster.'
        : 'Your cashier is on duty. Restock a shelf while they serve, then collect the cash.';
    hud.announce(managementMessage);
  }
  renderManagement();
});
managementDialog.addEventListener('change', (event) => {
  if (ap4Session && !canWrite()) return;
  const control = event.target as HTMLInputElement | HTMLSelectElement;
  if (control.name === 'rush-tier') {
    if (RUSH_TIERS.some((t) => t.id === control.value))
      selectedRushTier = control.value as RushTier;
    refreshManagementValues(managementDialog);
    return;
  }
  if (control.dataset.workerPriority) {
    const worker = engine.state.workers.find(
      (w) => w.id === Number(control.dataset.workerPriority),
    );
    if (worker) {
      worker.priority = workerPriority(control.value, engine.state);
      const note = managementDialog.querySelector(`#helper-${worker.id}-focus-note`);
      if (note && control.dataset.focusDescription)
        note.textContent = t(control.dataset.focusDescription);
    }
  } else if (control.dataset.machinePolicy) {
    const id = control.dataset.machinePolicy as MachineId;
    if (
      MACHINES.some((m) => m.id === id) &&
      ['balanced', 'shelf-first', 'processing-first', 'paused'].includes(control.value)
    )
      engine.state.career.machinePolicies[id] =
        control.value as (typeof engine.state.career.machinePolicies)[MachineId];
  } else if (control.dataset.batchMode) {
    const id = control.dataset.batchMode as MachineId;
    if (MACHINES.some((m) => m.id === id))
      engine.state.career.batchModes[id] = control.value === 'full' ? 'full' : 'quick';
  } else if (control.dataset.stockTarget) {
    const id = control.dataset.stockTarget as ProductId;
    const value = Number(control.value);
    if (PRODUCTS.some((p) => p.id === id) && Number.isFinite(value))
      engine.state.career.stockTargets[id] = Math.max(
        0,
        Math.min(engine.state.shelfCapacities[id], Math.floor(value)),
      );
    control.value = String(engine.state.career.stockTargets[id]);
    control
      .closest('.stock-stepper')
      ?.querySelectorAll<HTMLButtonElement>('[data-stock-adjust]')
      .forEach((button) => {
        button.disabled =
          Number(button.dataset.stockAdjust) < 0
            ? Number(control.value) <= 0
            : Number(control.value) >= engine.state.shelfCapacities[id];
      });
  } else return;
  const saved = runtime.persist();
  managementMessage = saved
    ? 'Plan saved. Helpers finish their current delivery before following the new priority.'
    : 'Saving is unavailable. Download a backup in Settings.';
  const status = managementDialog.querySelector('#management-status');
  if (status) status.textContent = t(managementMessage);
});
managementDialog.addEventListener('keydown', (event) => {
  if (!(event.target instanceof HTMLElement) || event.target.getAttribute('role') !== 'tab') return;
  const index = managementTabs.findIndex((tab) => tab.id === managementCategory);
  const forwardKey = getLanguage() !== 'en' ? 'ArrowLeft' : 'ArrowRight';
  const backwardKey = getLanguage() !== 'en' ? 'ArrowRight' : 'ArrowLeft';
  const nextIndex =
    event.key === forwardKey
      ? (index + 1) % managementTabs.length
      : event.key === backwardKey
        ? (index + managementTabs.length - 1) % managementTabs.length
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? managementTabs.length - 1
            : -1;
  if (nextIndex < 0) return;
  event.preventDefault();
  managementCategory = managementTabs[nextIndex].id;
  managementDialog.querySelector('.management-content')!.scrollTop = 0;
  renderManagement();
  managementDialog.querySelector<HTMLElement>(`#management-tab-${managementCategory}`)!.focus();
});
managementDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeManagement();
});
managementDialog.addEventListener('close', restoreManagementPause);

function syncProtectedSettings(): void {
  if (!ap4Session || ap4Session.writable) return;
  document.querySelector<HTMLElement>('#market-save-note')?.setAttribute('hidden', '');
  document
    .querySelectorAll<HTMLButtonElement | HTMLInputElement>(
      '#reset-button, #confirm-reset, #import-backup, #recover-backup, #confirm-import, [data-language]',
    )
    .forEach((control) => {
      control.disabled = true;
    });
}

function reflectSaveProtection(): void {
  if (!ap4Session || ap4Session.writable || !ready) return;
  runtime.setPaused(true);
  runtime.setControlsBlocked(true);
  hud.setSaved(false);
  syncProtectedSettings();
  const settings = document.querySelector<HTMLDialogElement>('#settings-dialog')!;
  if (settings.open && refreshRecovery) {
    refreshRecovery();
    return;
  }
  if (protectionScheduled) return;
  protectionScheduled = true;
  queueMicrotask(() => {
    protectionScheduled = false;
    document
      .querySelectorAll<HTMLDialogElement>('dialog[open]')
      .forEach((dialog) => dialog.close());
    showDialog('settings');
    document.querySelector('#ap4-recovery')?.scrollIntoView({ block: 'center' });
  });
}

const settingsDialog = document.querySelector<HTMLDialogElement>('#settings-dialog')!;
settingsDialog.addEventListener('close', () => {
  if (settingsDialog.open) return;
  refreshRecovery = undefined;
  if (ap4Session || !dialogWasPaused) setPaused(dialogWasPaused);
});
if (ap4Session) {
  window.addEventListener('storage', (event) => {
    if (ap4Session.onStorage(event)) reflectSaveProtection();
  });
  reflectSaveProtection();
}
window.addEventListener('pagehide', () => {
  if (ready && canWrite()) runtime.persist();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ready && canWrite()) runtime.persist();
});
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', (event) => {
  audio.unlock();
  if (event.key === 'Escape' && !document.querySelector('dialog[open]')) setPaused(!paused);
});

if (import.meta.hot)
  import.meta.hot.dispose(() => {
    browserGestures.abort();
    runtime?.dispose();
  });

// Explicitly opt-in inspection surface for reproducible development and browser tests.
if (new URLSearchParams(location.search).get('debug') === 'true') {
  Object.assign(window, {
    __MARKET__: {
      engine,
      save,
      get world() {
        return runtime?.world;
      },
      // Test fixtures may freeze time explicitly; the real menu buttons only block input.
      setPaused(value: boolean) {
        setPaused(value);
        runtime.setPaused(value);
      },
      get ready() {
        return ready;
      },
    },
  });
}
