/**
 * AP1 department prototype: one staffed tomato stand, its three local upgrades and the
 * active-demand settings of the AP1 engagement amendment (ENG-01–04).
 *
 * Everything that changes how the market plays is behind one engine feature gate
 * (`GameEngine` option `ap1`, read through `ap1Enabled`). With the gate off the market plays
 * exactly like the Flight Edition. Department levels only rise through gated purchases;
 * a save that bought them keeps their price and stand-size effects (see docs/ap1-department-engine.md).
 *
 * All numbers below are provisional balancing proposals, tuned with the headless engine
 * simulation in tests/engagement-sim.test.ts.
 */
import { GAME_CONFIG } from './gameConfig';
import { productById } from './products';
import { shelfStandSpot } from './standSpots';
import type { GameState, Vec2 } from '../types';

export type DepartmentId = 'tomato';
export type DepartmentUpgrade = 'quality' | 'staff' | 'speed';

export interface DepartmentUpgradeView {
  kind: DepartmentUpgrade;
  level: number;
  maxLevel: number;
  /** null at the maximum level. */
  cost: number | null;
  /** All engine gates including affordability. */
  available: boolean;
  reason?: string;
}

export interface DepartmentView {
  id: DepartmentId;
  productId: 'tomato';
  /** Engine coordinates of the stand. */
  position: { x: number; y: number };
  /** Where the player stands to serve or help. */
  servicePosition: { x: number; y: number };
  qualityLevel: number;
  staffCount: number;
  speedLevel: number;
  developmentStage: number;
  nextStageQuality: number | null;
  salePrice: number;
  /** One seller's service time per shopper at the current speed level. */
  serviceDurationMs: number;
  maxStaff: number;
  stock: number;
  stockCapacity: number;
  /**
   * Shoppers at the stand who still need goods and whose service is not advancing right now:
   * no slot yet, a slot the player left before the first hire, or no stock. Shoppers who were
   * fully served and only wait to walk to the checkout are not counted.
   */
  waitingCustomers: number;
  /** Services advancing right now (a seller or the player works on them and there is stock). */
  activeServices: number;
  upgrades: readonly DepartmentUpgradeView[];
}

export type DepartmentCommandResult = { ok: true } | { ok: false; reason: string };

/** One service slot. It belongs to one shopper; a shopper holds at most one slot. */
export interface DepartmentService {
  customerId: number;
  /** 0–1 of one service. Sellers and the player add to the same progress. */
  progress: number;
}

export interface DepartmentState {
  quality: number;
  /** Paid sellers. The player is not counted. */
  staff: number;
  speed: number;
  services: DepartmentService[];
}

export type DepartmentsState = Record<DepartmentId, DepartmentState>;

export interface EngineFeatures {
  /** AP1 department prototype and active demand. */
  ap1: boolean;
}

export const ap1Enabled = (state: Pick<GameState, 'features'>): boolean =>
  state.features?.ap1 === true;

export const DEPARTMENT_IDS: readonly DepartmentId[] = ['tomato'];

/** ENG-01/02/03: demand, checkout and assistance with the AP1 gate on. */
export const AP1_ENGAGEMENT = {
  /** Carts at the start (Flight Edition: 3). Customers in transit still hold a cart. */
  startCarts: 8,
  /** Extra carts with each store expansion, so demand grows with the market. */
  cartsPerExpansion: 2,
  /** Base arrival interval (Flight Edition: 5 s); marketing and rush hours still shorten it. */
  spawnIntervalMs: 2500,
  /** Shoppers who may head for one stand at once (Flight Edition: 3). */
  shoppersPerStand: 6,
  /**
   * Personal help at a staffed checkout: the player adds one personal service rate
   * (one shopper per this many ms) to the cashier's progress. Unstaffed checkout is unchanged.
   */
  checkoutAssistMs: 1500,
  /**
   * Extra items per helper trip (Flight Edition: 2 at the start). With twice the shoppers,
   * logistics would otherwise become the only lasting bottleneck.
   */
  helperExtraCapacity: 2,
} as const;

export interface DepartmentStage {
  /** Quality level that reaches this stage. */
  quality: number;
  maxStaff: number;
  /** Extra stand capacity on top of the shelf upgrades. */
  extraStock: number;
  /** Price step for reaching the stage. */
  priceStep: number;
}

export const DEPARTMENT_CONFIG = {
  tomato: {
    productId: 'tomato' as const,
    /** One seller's service time per shopper at speed level 1. */
    serviceMs: 7000,
    /** The player's own service time per shopper, alone or helping a seller. */
    personalServiceMs: 1500,
    /** Each speed level shortens service by this factor. */
    speedFactor: 1.12,
    stages: [
      { quality: 1, maxStaff: 2, extraStock: 0, priceStep: 1 },
      { quality: 10, maxStaff: 3, extraStock: 4, priceStep: 1.5 },
      { quality: 25, maxStaff: 4, extraStock: 8, priceStep: 1.5 },
      { quality: 50, maxStaff: 5, extraStock: 12, priceStep: 1.5 },
    ] as readonly DepartmentStage[],
    /** Each quality level adds this share of the base price, before stage steps. */
    qualityPricePerLevel: 0.1,
    upgrades: {
      quality: { maxLevel: 60, cost: 30, growth: 1.18 },
      staff: { maxLevel: 5, cost: 60, growth: 2.6 },
      speed: { maxLevel: 20, cost: 45, growth: 1.42 },
    } satisfies Record<DepartmentUpgrade, { maxLevel: number; cost: number; growth: number }>,
  },
} as const;

export const createDepartmentState = (): DepartmentState => ({
  quality: 1,
  staff: 0,
  speed: 1,
  services: [],
});

export const createDepartments = (): DepartmentsState => ({ tomato: createDepartmentState() });

/** Level of each upgrade kind; staff counts sellers from 0, quality and speed from 1. */
export const departmentLevel = (department: DepartmentState, kind: DepartmentUpgrade): number =>
  department[kind];

const minimumLevel = (kind: DepartmentUpgrade): number => (kind === 'staff' ? 0 : 1);

export function departmentStage(quality: number): number {
  const stages = DEPARTMENT_CONFIG.tomato.stages;
  let stage = 1;
  stages.forEach((entry, index) => {
    if (quality >= entry.quality) stage = index + 1;
  });
  return stage;
}

const stageInfo = (quality: number): DepartmentStage =>
  DEPARTMENT_CONFIG.tomato.stages[departmentStage(quality) - 1];

export const nextStageQuality = (quality: number): number | null =>
  DEPARTMENT_CONFIG.tomato.stages[departmentStage(quality)]?.quality ?? null;

export const departmentMaxStaff = (quality: number): number => stageInfo(quality).maxStaff;

export const departmentExtraStock = (department: DepartmentState): number =>
  stageInfo(department.quality).extraStock;

/** Price factor of the tomato stand's quality; 1 at quality 1, so default saves are unchanged. */
export function qualityPriceMultiplier(quality: number): number {
  const config = DEPARTMENT_CONFIG.tomato;
  const level = Math.max(1, Math.floor(quality));
  const steps = config.stages
    .slice(0, departmentStage(level))
    .reduce((product, stage) => product * stage.priceStep, 1);
  return (1 + config.qualityPricePerLevel * (level - 1)) * steps;
}

export const departmentServiceMs = (department: DepartmentState): number =>
  Math.round(
    DEPARTMENT_CONFIG.tomato.serviceMs /
      DEPARTMENT_CONFIG.tomato.speedFactor ** Math.max(0, department.speed - 1),
  );

export const departmentUpgradeCost = (
  department: DepartmentState,
  kind: DepartmentUpgrade,
): number | null => {
  const config = DEPARTMENT_CONFIG.tomato.upgrades[kind];
  const level = department[kind];
  if (level >= config.maxLevel) return null;
  return Math.ceil(config.cost * config.growth ** (level - minimumLevel(kind)));
};

/** Engine gates for one upgrade, affordability included. */
export function departmentUpgradeView(
  state: GameState,
  department: DepartmentState,
  kind: DepartmentUpgrade,
): DepartmentUpgradeView {
  const config = DEPARTMENT_CONFIG.tomato.upgrades[kind];
  const level = department[kind];
  const cost = departmentUpgradeCost(department, kind);
  let reason: string | undefined;
  if (cost === null) reason = 'Maximum level';
  else if (kind === 'staff' && level >= departmentMaxStaff(department.quality))
    reason = `Reach quality ${nextStageQuality(department.quality)} to hire more sellers`;
  else if (state.money < cost) reason = `Need $${cost - state.money} more`;
  return {
    kind,
    level,
    maxLevel: config.maxLevel,
    cost,
    available: reason === undefined,
    ...(reason ? { reason } : {}),
  };
}

export const departmentPosition = (): Vec2 => ({ ...productById('tomato')!.shelf });

export const departmentServicePosition = (): Vec2 => shelfStandSpot(productById('tomato')!);

/** The player serves or helps inside this circle around the service position. */
export const DEPARTMENT_SERVICE_RADIUS = GAME_CONFIG.interactionRadius;
