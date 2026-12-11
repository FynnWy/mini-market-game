import { PRODUCTS } from './products';
import { MACHINES } from './machines';
import { farmStandSpot, machineStandSpot } from './standSpots';
import { GAME_CONFIG } from './gameConfig';
import { AP1_ENGAGEMENT, ap1Enabled, qualityPriceMultiplier } from './departments';
import { ap2SalePrice } from './departmentEconomy';
import { AP3C_CURVES, bayCurves, incomeScale } from './demandEconomy';
import { ap4Limit } from './supplyEconomy';
import { AP4_ECONOMY, AP4G_S7, s7Market } from './ap4Economy';
import { layout9OfficeOwned } from './layout9';
import type { GameState, ProductDefinition, UpgradeDefinition, UpgradeId } from '../types';
export const UPGRADES: UpgradeDefinition[] = [
  {
    id: 'sprint',
    name: 'Sprint endurance',
    description: '30 upgrades, each adds half a second of sprint time',
    cost: 90,
    costGrowth: 1.2,
    type: 'speed',
    maxLevel: 30,
    position: { ...GAME_CONFIG.playerStart },
    icon: 'leaf',
    category: 'store',
  },
  {
    id: 'strawberryBeds',
    name: 'Strawberry beds',
    description: 'Plant a bed of strawberries',
    cost: 300,
    costGrowth: 1.35,
    type: 'plot',
    maxLevel: 4,
    position: { x: 480, y: 1140 },
    icon: 'strawberry',
    category: 'farms',
    requires: { expansion: 2 },
    playerLevels: { 1: 7, 2: 10, 3: 13, 4: 16 },
  },
  {
    id: 'jamKettle',
    name: 'Jam kettle',
    description: 'Cook strawberries into jars of jam',
    cost: 480,
    costGrowth: 1.65,
    type: 'machine',
    maxLevel: 4,
    position: { x: 280, y: 1330 },
    icon: 'jam',
    category: 'machines',
    requires: { expansion: 2, strawberryBeds: 1 },
    playerLevels: { 1: 9, 2: 12, 3: 15, 4: 18 },
  },
  {
    id: 'wheatPlots',
    name: 'Wheat field',
    description: 'Plant a plot of wheat',
    cost: 420,
    costGrowth: 1.35,
    type: 'plot',
    maxLevel: 4,
    position: { x: 920, y: 1140 },
    icon: 'wheat',
    category: 'farms',
    requires: { expansion: 3 },
    playerLevels: { 1: 11, 2: 14, 3: 17, 4: 20 },
  },
  {
    id: 'breadOven',
    name: 'Bread oven',
    description: 'Bake wheat into loaves of bread',
    cost: 650,
    costGrowth: 1.65,
    type: 'machine',
    maxLevel: 4,
    position: { x: 720, y: 1330 },
    icon: 'bread',
    category: 'machines',
    requires: { expansion: 3, wheatPlots: 1 },
    playerLevels: { 1: 13, 2: 16, 3: 19, 4: 22 },
  },
  {
    id: 'juicePress',
    name: 'Juice press',
    description: 'Press carrots into bottles of juice',
    cost: 780,
    costGrowth: 1.65,
    type: 'machine',
    maxLevel: 4,
    position: { x: 1160, y: 1330 },
    icon: 'carrotJuice',
    category: 'machines',
    requires: { expansion: 3 },
    playerLevels: { 1: 15, 2: 18, 3: 21, 4: 24 },
  },
  {
    id: 'grillMachine',
    name: 'Corn grill',
    description: 'Turn corn into 2 / 4 / 6 / 8 grilled corn per batch',
    cost: 360,
    costGrowth: 1.65,
    type: 'machine',
    maxLevel: 4,
    position: { x: 900, y: 1065 },
    icon: 'grilledCorn',
    category: 'machines',
    requires: { expansion: 3, corn: 1 },
  },
  {
    id: 'machineSpeed',
    name: 'Equipment speed',
    description: 'Run all processors 20% faster per tier',
    cost: 180,
    costGrowth: 1.8,
    type: 'speed',
    maxLevel: 4,
    position: { x: 200, y: 1065 },
    icon: 'machine',
    category: 'machines',
    requires: { expansion: 1 },
    playerLevels: { 2: 5, 3: 10, 4: 20 },
  },
  {
    id: 'inventory',
    name: 'Bigger basket',
    description: 'Carry 4 more items per level',
    cost: 45,
    costGrowth: 1.65,
    type: 'capacity',
    maxLevel: 8,
    playerLevels: { 6: 20, 7: 25, 8: 30 },
    position: { ...GAME_CONFIG.playerStart },
    icon: 'basket',
    category: 'store',
  },
  {
    id: 'shelf',
    name: 'Shelf rows',
    description: 'Add a row of 4 spaces to every shelf, up to 6 rows and 24 items',
    cost: 180,
    costGrowth: 2.2,
    type: 'shelf',
    maxLevel: 3,
    playerLevels: { 1: 3, 2: 10, 3: 20 },
    position: { x: 260, y: 535 },
    icon: 'shelf',
    category: 'store',
  },
  {
    id: 'carts',
    name: 'Shopping carts',
    description: 'Add 1 cart per purchase; grow beyond 10 carts starting at player level 20',
    cost: 70,
    costGrowth: 1.45,
    type: 'capacity',
    maxLevel: 12,
    playerLevels: { 8: 20, 9: 22, 10: 24, 11: 26, 12: 28 },
    position: { ...GAME_CONFIG.cartStation },
    icon: 'basket',
    category: 'store',
  },
  {
    id: 'customers',
    name: 'Marketing director',
    description: 'Hire, then improve customer arrivals by 20% per level',
    cost: 80,
    costGrowth: 1.45,
    type: 'spawn',
    maxLevel: 13,
    playerLevels: { 11: 20, 12: 25, 13: 30 },
    position: { ...GAME_CONFIG.office },
    icon: 'heart',
    category: 'staff',
  },
  {
    id: 'corn',
    name: 'Corn farm',
    description: 'Unlock the first corn plot',
    cost: 150,
    costGrowth: 1,
    type: 'product',
    maxLevel: 1,
    position: { x: 1140, y: 1130 },
    icon: 'corn',
    category: 'farms',
  },
  {
    id: 'cashier',
    name: 'Cashier',
    description: 'Hire, then serve 25% faster per level',
    cost: 150,
    costGrowth: 1.5,
    type: 'worker',
    maxLevel: 8,
    playerLevels: { 6: 20, 7: 25, 8: 30 },
    position: { ...GAME_CONFIG.cashierSpot },
    icon: 'worker',
    category: 'staff',
  },
  {
    id: 'expansion',
    name: 'Expand the store',
    description: 'Production department → coffee corner → carrot garden → dairy meadow',
    cost: 250,
    costGrowth: 2,
    type: 'area',
    maxLevel: 4,
    playerLevels: { 1: 3, 2: 6, 3: 9, 4: 12 },
    ordersRequired: { 1: 20, 2: 65, 3: 140, 4: 260 },
    position: { ...GAME_CONFIG.playerStart },
    icon: 'shelf',
    category: 'store',
  },
  {
    id: 'secondCashier',
    name: 'Second checkout',
    description:
      'Add a second staffed checkout and a separate cash pile. Collect both piles yourself.',
    cost: 1500,
    costGrowth: 1,
    type: 'worker',
    maxLevel: 1,
    playerLevels: { 1: 20 },
    requires: { cashier: 1 },
    position: { ...GAME_CONFIG.secondCheckout },
    icon: 'worker',
    category: 'store',
  },
  {
    id: 'tomatoPlots',
    name: 'Tomato plants',
    description: 'Add one plant, up to 5; each grows 3 tomatoes / 3s',
    cost: 40,
    costGrowth: 1.35,
    type: 'plot',
    maxLevel: 4,
    playerLevels: { 2: 4, 3: 8, 4: 11 },
    position: { x: 260, y: 1130 },
    icon: 'tomato',
    category: 'farms',
  },
  {
    id: 'eggPlots',
    name: 'Chicken nests',
    description: 'Add one nest, up to 5; each lays 1 egg / 4s',
    // The first nest opens the egg stand, so a new market starts with tomatoes only.
    cost: 80,
    costGrowth: 1.35,
    type: 'plot',
    maxLevel: 5,
    playerLevels: { 3: 4, 4: 8, 5: 11 },
    position: { x: 700, y: 1130 },
    icon: 'egg',
    category: 'farms',
  },
  {
    id: 'cornPlots',
    name: 'Corn plots',
    description: 'Add one plot, up to 5; each grows 2 corn / 5s',
    cost: 90,
    costGrowth: 1.35,
    type: 'plot',
    maxLevel: 4,
    playerLevels: { 2: 5, 3: 9, 4: 13 },
    position: { x: 1140, y: 1130 },
    icon: 'corn',
    category: 'farms',
    requires: { corn: 1 },
  },
  {
    id: 'coffeePlots',
    name: 'Coffee plants',
    description: 'Add one plant, up to 5; each grows 2 beans / 4s',
    cost: 110,
    costGrowth: 1.35,
    type: 'plot',
    maxLevel: 4,
    playerLevels: { 2: 8, 3: 12, 4: 15 },
    position: { x: 260, y: 1390 },
    icon: 'coffee',
    category: 'farms',
    requires: { expansion: 2 },
  },
  {
    id: 'carrotPlots',
    name: 'Carrot beds',
    description: 'Add one bed, up to 8; each grows 1 carrot / 2s; prices rise 20%',
    cost: 60,
    costGrowth: 1.2,
    type: 'plot',
    maxLevel: 7,
    playerLevels: { 3: 11, 5: 14, 7: 17 },
    position: { x: 700, y: 1390 },
    icon: 'carrot',
    category: 'farms',
    requires: { expansion: 3 },
  },
  {
    id: 'cowPlots',
    name: 'Dairy cows',
    description: 'Add one cow, up to 5; each gives 2 milk bottles / 5s',
    cost: 160,
    costGrowth: 1.35,
    type: 'plot',
    maxLevel: 4,
    playerLevels: { 2: 14, 3: 16, 4: 18 },
    position: { x: 1140, y: 1390 },
    icon: 'milk',
    category: 'farms',
    requires: { expansion: 4 },
  },
  {
    id: 'pasteMachine',
    name: 'Tomato cannery',
    description: 'Make 2 / 4 / 6 / 8 cans per batch',
    cost: 220,
    costGrowth: 1.65,
    type: 'machine',
    maxLevel: 4,
    position: { x: 200, y: 1065 },
    icon: 'tomatoPaste',
    category: 'machines',
    requires: { expansion: 1 },
  },
  {
    id: 'coffeeMachine',
    name: 'Coffee grinder',
    description: 'Make 2 / 4 / 6 / 8 coffee bags per batch',
    cost: 280,
    costGrowth: 1.65,
    type: 'machine',
    maxLevel: 4,
    position: { x: 440, y: 1065 },
    icon: 'groundCoffee',
    category: 'machines',
    requires: { expansion: 2 },
  },
  {
    id: 'dairyMachine',
    name: 'Dairy kitchen',
    description: 'Turn milk into 2 / 4 / 6 / 8 cheese per batch',
    cost: 420,
    costGrowth: 1.65,
    type: 'machine',
    maxLevel: 4,
    position: { x: 1280, y: 1065 },
    icon: 'cheese',
    category: 'machines',
    requires: { expansion: 4 },
  },
  {
    id: 'helpers',
    name: 'Harvest helpers',
    description: 'Hire up to 3 helpers to harvest, process and stock',
    cost: 160,
    costGrowth: 1.8,
    type: 'worker',
    maxLevel: 3,
    playerLevels: { 2: 5, 3: 10 },
    position: { ...GAME_CONFIG.helperHub },
    icon: 'worker',
    category: 'staff',
  },
  {
    id: 'helperCapacity',
    name: 'Helper baskets',
    description: 'Carry 2 → 3 → 4 → 5 → 6 items',
    cost: 100,
    costGrowth: 1.5,
    type: 'worker',
    maxLevel: 4,
    position: { ...GAME_CONFIG.helperHub },
    icon: 'basket',
    category: 'staff',
    requires: { helpers: 1 },
  },
  {
    id: 'helperSpeed',
    name: 'Helper speed',
    description: '10 speed levels; each is 10% faster',
    cost: 80,
    costGrowth: 1.35,
    type: 'worker',
    maxLevel: 9,
    position: { ...GAME_CONFIG.helperHub },
    icon: 'play',
    category: 'staff',
    requires: { helpers: 1 },
  },
  {
    id: 'accountant',
    name: 'Accountant',
    description: 'Earn 2 bonus XP per tier for every 5 fulfilled orders; no idle XP',
    cost: 200,
    costGrowth: 1.5,
    type: 'staff',
    maxLevel: 5,
    position: { ...GAME_CONFIG.office },
    icon: 'coin',
    category: 'staff',
  },
  {
    id: 'driveThrough',
    name: 'Drive-through service',
    description: 'Open a lane for car and bike orders',
    cost: 350,
    costGrowth: 1,
    type: 'service',
    maxLevel: 1,
    ordersRequired: { 1: 10 },
    position: { ...GAME_CONFIG.driveThroughPlayerSpot },
    icon: 'car',
    category: 'store',
  },
  {
    id: 'driveRunner',
    name: 'Drive-through runner',
    description: 'Takes requested products from shelves to waiting vehicles',
    cost: 300,
    costGrowth: 1,
    type: 'worker',
    maxLevel: 1,
    position: { ...GAME_CONFIG.driveThroughPlayerSpot },
    icon: 'worker',
    category: 'staff',
    requires: { driveThrough: 1 },
  },
  {
    id: 'driveCashier',
    name: 'Drive-through cashier',
    description: 'Collects payment from completed drive-through orders',
    cost: 325,
    costGrowth: 1,
    type: 'worker',
    maxLevel: 1,
    position: { ...GAME_CONFIG.driveThroughPlayerSpot },
    icon: 'coin',
    category: 'staff',
    requires: { driveThrough: 1 },
  },
  {
    id: 'brand',
    name: 'Premium brand',
    description: 'Every level multiplies all sale prices by 1.5',
    cost: 400,
    costGrowth: 1.62,
    type: 'price',
    maxLevel: 50,
    position: { ...GAME_CONFIG.playerStart },
    icon: 'star',
    category: 'store',
    requires: { expansion: 1 },
  },
];
// Advanced tiers preserve all existing purchases and early unlocks. Costs grow more
// gently beyond the original tiers so late-game progression stays attainable.
const advanced: Partial<
  Record<UpgradeId, { max: number; previous: number; start: number; every: number }>
> = {
  carts: { max: 47, previous: 12, start: 30, every: 2 },
  helpers: { max: 20, previous: 3, start: 15, every: 5 },
  accountant: { max: 30, previous: 1, start: 3, every: 2 },
  helperCapacity: { max: 29, previous: 4, start: 12, every: 3 },
  helperSpeed: { max: 29, previous: 9, start: 20, every: 3 },
  customers: { max: 30, previous: 13, start: 32, every: 2 },
  cashier: { max: 30, previous: 8, start: 32, every: 2 },
  inventory: { max: 30, previous: 8, start: 32, every: 2 },
  machineSpeed: { max: 20, previous: 4, start: 24, every: 4 },
  shelf: { max: 5, previous: 3, start: 30, every: 10 },
  driveRunner: { max: 20, previous: 1, start: 10, every: 4 },
  driveCashier: { max: 20, previous: 1, start: 10, every: 4 },
};
for (const machine of MACHINES)
  advanced[machine.upgrade] = { max: 12, previous: 4, start: 25, every: 4 };
for (const upgrade of UPGRADES) {
  const tier = advanced[upgrade.id];
  if (!tier) continue;
  upgrade.maxLevel = tier.max;
  if (upgrade.id === 'driveRunner' || upgrade.id === 'driveCashier') upgrade.costGrowth = 1.18;
  upgrade.playerLevels = { ...upgrade.playerLevels };
  for (let n = tier.previous + 1; n <= tier.max; n++)
    upgrade.playerLevels[n] = tier.start + (n - tier.previous - 1) * tier.every;
}
const descriptions: Partial<Record<UpgradeId, string>> = {
  carts: 'Add one shopping cart per purchase, up to 50 with player-level unlocks',
  helpers: 'Hire up to 20 helpers as your player level grows',
  helperCapacity: 'Thirty carrying levels: 2 to 31 items per helper',
  helperSpeed: 'Thirty speed levels with steady improvements',
  accountant: 'Carry $100 more per level to the vault; collect it yourself',
  shelf: 'Expand every display up to 8 rows and 32 items',
  customers: 'Improve arrivals across 30 marketing levels',
  cashier: 'Thirty service levels for faster checkout',
  machineSpeed: 'Twenty equipment-speed tiers for all processors',
  driveRunner: 'Hire and train the delivery runner for faster loading',
  driveCashier: 'Hire and train the drive-through cashier for faster payments',
};
for (const upgrade of UPGRADES)
  if (descriptions[upgrade.id]) upgrade.description = descriptions[upgrade.id]!;
// Upgrade notices follow the remodeled stations; there are no purchase pads on the map.
for (const upgrade of UPGRADES) {
  const farm = PRODUCTS.find(
    (p) => p.kind === 'farm' && (p.plotUpgrade === upgrade.id || p.unlockUpgrade === upgrade.id),
  );
  const machine = MACHINES.find((m) => m.upgrade === upgrade.id);
  if (farm) upgrade.position = farmStandSpot(farm.id, 0);
  else if (machine) upgrade.position = machineStandSpot(machine);
  else if (
    ['helpers', 'helperSpeed', 'helperCapacity', 'accountant', 'customers'].includes(upgrade.id)
  )
    upgrade.position = { ...GAME_CONFIG.office };
  else if (['sprint', 'shelf', 'inventory', 'carts', 'expansion', 'brand'].includes(upgrade.id))
    upgrade.position = { ...GAME_CONFIG.playerStart };
}
export const upgradeById = (id: UpgradeId): UpgradeDefinition =>
  UPGRADES.find((entry) => entry.id === id)!;
/** AP2 (AP3C §5, D4): store capacity priced on the AP2 income scale. */
const AP2_CAPACITY: ReadonlySet<UpgradeId> = new Set([
  'carts',
  'customers',
  'cashier',
  'secondCashier',
]);
/**
 * Price of an upgrade's next level. AP2 markets price store capacity (bays, marketing, cashier
 * speed, checkout 2) at `capacityPrice` minutes of the income scale at the player level that
 * unlocks the level, never below the Flight Edition price; checkout 2 at the lane minutes.
 */
export const upgradeCost = (state: GameState, id: UpgradeId): number => {
  const flight = flightUpgradeCost(state, id);
  const ap2 =
    state.ap2 && AP2_CAPACITY.has(id)
      ? Math.max(
          flight,
          Math.round(capacityMinutes(state, id) * incomeScale(requiredPlayerLevel(state, id))),
        )
      : flight;
  return state.supply ? ap4StaffCost(state, id, ap2) : ap2;
};
/** Checkout 2 at the lane minutes (S7: 3; lanes 3 and 4 keep theirs, extraLaneCost). */
const capacityMinutes = (state: GameState, id: UpgradeId): number =>
  id !== 'secondCashier'
    ? AP3C_CURVES.capacityPrice.minutes
    : s7Market(state)
      ? AP4G_S7.secondCheckout.laneMinutes
      : AP3C_CURVES.capacityPrice.laneMinutes;
/**
 * AP4E BAL-02: AP4 markets hire staff at higher prices, never below the AP2 price. The first
 * cashier costs `cashierHire` (later cashier levels are speed and keep their price). Stock
 * worker n costs `first × growth^(n−1)`, and like store capacity at least `incomeMinutes` of
 * the income scale at the player level that unlocks it, so later workers keep a price that
 * matters. Every other upgrade keeps its AP2 price.
 */
const ap4StaffCost = (state: GameState, id: UpgradeId, ap2: number): number => {
  const level = state.upgrades[id];
  const s7 = s7Market(state);
  if (id === 'cashier' && level === 0)
    return Math.max(ap2, s7 ? AP4G_S7.staff.cashierHire : AP4_ECONOMY.staff.cashierHire);
  // AP4G-C2: the accountant follows income, at the buyer's player level.
  if (id === 'accountant' && s7) return Math.max(ap2, accountantIncomePrice(state));
  if (id !== 'helpers') return ap2;
  const { growth, incomeMinutes } = AP4_ECONOMY.stockWorkers;
  const first = s7 ? AP4G_S7.stockWorkers.first : AP4_ECONOMY.stockWorkers.first;
  const income = Math.round(incomeMinutes * incomeScale(requiredPlayerLevel(state, id)));
  return Math.max(ap2, Math.ceil(first * growth ** level), income);
};
/**
 * AP4G-C2 (contract §3, O3): accountant level n (the level this purchase buys, owned + 1) costs
 * `firstMinutes + perLevel × (n − 1)` income minutes at the buyer's player level now.
 */
const accountantIncomePrice = (state: GameState): number => {
  const { firstMinutes, perLevel } = AP4G_S7.accountant;
  const target = state.upgrades.accountant + 1;
  return Math.round((firstMinutes + perLevel * (target - 1)) * incomeScale(playerLevel(state.xp)));
};
const flightUpgradeCost = (state: GameState, id: UpgradeId): number => {
  const upgrade = upgradeById(id);
  const level = state.upgrades[id];
  const original = advanced[id]?.previous;
  const softStart = id === 'accountant' ? 5 : original;
  if (softStart !== undefined && level >= softStart)
    return Math.ceil(upgrade.cost * upgrade.costGrowth ** softStart * 1.12 ** (level - softStart));
  return Math.ceil(upgrade.cost * upgrade.costGrowth ** level);
};
export const upgradePrerequisitesMet = (state: GameState, id: UpgradeId): boolean =>
  Object.entries(upgradeById(id).requires ?? {}).every(
    ([key, level]) => state.upgrades[key as UpgradeId] >= level!,
  );
export const requiredPlayerLevel = (state: GameState, id: UpgradeId): number => {
  const next = state.upgrades[id] + 1;
  // AP4G-C2: an S7 market opens checkout 2 at player level 25.
  if (id === 'secondCashier' && next === 1 && s7Market(state))
    return AP4G_S7.secondCheckout.playerLevel;
  return upgradeById(id).playerLevels?.[next] ?? 1;
};
/**
 * AP4G-C2: the S7 purchase gates on top of `requires`. Checkout 2 needs expansion 4, the
 * accountant needs the office annex. Like player levels, they restrict buying the next level
 * only: loading a save never checks them (SaveSystem keeps what a market owns).
 */
export const s7GateMet = (state: GameState, id: UpgradeId): boolean => {
  if (!s7Market(state)) return true;
  if (id === 'secondCashier') return state.upgrades.expansion >= AP4G_S7.secondCheckout.expansion;
  if (id === 'accountant') return layout9OfficeOwned(state);
  return true;
};
/** Everything a purchase needs besides player level, orders and money. */
export const upgradeGateMet = (state: GameState, id: UpgradeId): boolean =>
  upgradePrerequisitesMet(state, id) && s7GateMet(state, id);
export const requiredOrders = (state: GameState, id: UpgradeId): number =>
  upgradeById(id).ordersRequired?.[state.upgrades[id] + 1] ?? 0;
/** Premium brand is retired in AP2 markets; Flight Edition and AP1 keep it. */
export const brandRetired = (state: GameState, id: UpgradeId): boolean =>
  id === 'brand' && Boolean(state.ap2);
export const upgradeAvailable = (state: GameState, id: UpgradeId): boolean =>
  !brandRetired(state, id) &&
  upgradeGateMet(state, id) &&
  playerLevel(state.xp) >= requiredPlayerLevel(state, id) &&
  state.totalServed >= requiredOrders(state, id);
export const playerLevel = (xp: number): number =>
  Math.max(1, Math.floor((1 + Math.sqrt(1 + (8 * Math.max(0, xp)) / 100)) / 2));
export const xpForLevel = (level: number): number => (level - 1) * level * 50;
export const shelfRows = (upgradeLevel: number): number => 3 + upgradeLevel;
export const SHELF_COLUMNS = 4;
/** Derived from purchase rules so the roadmap cannot drift from actual unlocks. */
export const LEVEL_MILESTONES = [
  ...new Set(UPGRADES.flatMap((upgrade) => Object.values(upgrade.playerLevels ?? {}))),
]
  .sort((a, b) => a - b)
  .map((level) => ({
    level,
    rewards: UPGRADES.flatMap((upgrade) =>
      Object.entries(upgrade.playerLevels ?? {})
        .filter(([, required]) => required === level)
        .map(([tier]) => ({ id: upgrade.id, tier: Number(tier) })),
    ),
  }));
export const cashierSpeedMultiplier = (level: number): number =>
  1.25 ** Math.min(7, Math.max(0, level - 1)) * 1.05 ** Math.max(0, level - 8);
export const checkoutDuration = (state: GameState): number =>
  (state.cashier ? 4500 : 1000) / cashierSpeedMultiplier(state.upgrades.cashier);
/** Premium brand: 1.5× per level, from $5 tomatoes to billion-dollar baskets at level 50. */
export const BRAND_PRICE_GROWTH = 1.5;
export const priceMultiplier = (level: number): number =>
  BRAND_PRICE_GROWTH ** Math.max(0, Math.floor(level));
/**
 * The only sale-price source for checkout, drive-through, contract rewards and department
 * views. AP2 markets price every item by its department's quality, without Premium brand.
 * Flight Edition and AP1: base × Premium brand; the AP1 tomato stand's quality adds its own
 * factor, exactly 1 at quality 1.
 */
export const salePrice = (state: GameState, product: ProductDefinition): number =>
  ap2SalePrice(state, product.id) ??
  Math.round(
    product.sellingPrice *
      priceMultiplier(state.upgrades.brand) *
      (product.id === 'tomato' ? qualityPriceMultiplier(state.departments.tomato.quality) : 1),
  );
/** Serving at checkout yourself earns a tip on top of the basket value. */
export const PERSONAL_SERVICE_TIP = 0.5;
export const personalServiceTip = (amount: number): number =>
  Math.ceil(amount * PERSONAL_SERVICE_TIP);
/**
 * Carts before any cart upgrade; AP1 starts busier and adds carts with each expansion. AP2
 * (AP3C §4.3): bays are carts, with their own start and per-expansion values (an S7 market's
 * from expansion 1, `bayCurves`).
 */
export const startCarts = (state: GameState): number =>
  state.ap2
    ? bayCurves(state).start + bayCurves(state).perExpansion * state.upgrades.expansion
    : ap1Enabled(state)
      ? AP1_ENGAGEMENT.startCarts + AP1_ENGAGEMENT.cartsPerExpansion * state.upgrades.expansion
      : GAME_CONFIG.customerStartCarts;
export const cartCapacity = (state: GameState): number =>
  Math.min(GAME_CONFIG.customerMax, startCarts(state) + state.upgrades.carts);
/**
 * Highest level of an upgrade that can still be bought. AP2 markets (AP3C §4.3): carts are
 * parking bays, and the last cart level is the one that reaches 50 bays, so no level is sold
 * that adds nothing. AP4 markets (AP4E BAL-03) hire at most `stockWorkers.cap` stock workers; a
 * save that already has more keeps them. Everything else, and Flight Edition and AP1, keep
 * `maxLevel`.
 */
export const upgradeLimit = (state: GameState, id: UpgradeId): number => {
  const max = upgradeById(id).maxLevel;
  // AP4 (contract §6.1): a listing id sells its first level only, plot-only ids are retired.
  const ap4 = ap4Limit(state, id);
  if (ap4 !== null) return Math.min(max, ap4);
  if (id === 'helpers' && state.supply)
    return Math.max(state.upgrades.helpers, Math.min(max, AP4_ECONOMY.stockWorkers.cap));
  if (id !== 'carts' || !state.ap2) return max;
  return Math.max(state.upgrades.carts, Math.min(max, GAME_CONFIG.customerMax - startCarts(state)));
};

/**
 * AP4G-C2 (contract §3): the office annex, a one-time purchase of an AP4 market on layout 9. It
 * is not an upgrade level (no other edition has it, and no save of another edition changes):
 * the market owns it as `state.officeAnnex`, with the amount paid for it.
 */
export const officeOffered = (state: GameState): boolean =>
  s7Market(state) && !layout9OfficeOwned(state);
/** The office's purchase pad shows from expansion 3; before it the annex is not for sale yet. */
export const officeVisible = (state: GameState): boolean =>
  officeOffered(state) && state.upgrades.expansion >= AP4G_S7.office.expansion;
/**
 * 2.5 income minutes at the buyer's player level (at least level 15, where it opens): the price
 * moves with the player's level until the purchase, and is fixed in `officeAnnex.paid` after.
 */
export const officePrice = (state: GameState): number =>
  Math.round(
    AP4G_S7.office.incomeMinutes *
      incomeScale(Math.max(AP4G_S7.office.playerLevel, playerLevel(state.xp))),
  );
/** Why the office cannot be bought yet, as short sign copy, or null when it is open. */
export function officeRequirement(state: GameState): string | null {
  if (state.upgrades.expansion < AP4G_S7.office.expansion) return 'Locked';
  if (playerLevel(state.xp) < AP4G_S7.office.playerLevel)
    return `Level ${AP4G_S7.office.playerLevel}`;
  return null;
}
