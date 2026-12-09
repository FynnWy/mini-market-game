import type { GameState, OfficeState, Vec2 } from '../types';
import type { Rect } from './worldLayout';
import { priceMultiplier } from './upgrades';
import { ap2AccountantFactor } from './departmentEconomy';
import { AP4_LAYOUT, AP4_OFFICE_SHIFT } from './ap4Layout';

export const OFFICE = {
  bounds: { left: -780, right: 20, top: 220, bottom: 1080 },
  entrance: { x: 20, y: 640 },
  marketing: { x: -580, y: 420 },
  accountant: { x: -170, y: 420 },
  manager: { x: -580, y: 885 },
  vault: { x: -170, y: 885 },
  accountantSeat: { x: -170, y: 470 },
  marketingSeat: { x: -580, y: 470 },
  managerSeat: { x: -580, y: 935 },
  vaultDeposit: { x: -205, y: 925 },
  vaultCollect: { x: -85, y: 875 },
  paperworkMs: 2400,
  pickupMs: 900,
  depositMs: 1000,
} as const;
export const OFFICE_ROOMS = [
  {
    id: 'marketing',
    title: 'MARKETING',
    left: -780,
    right: -390,
    top: 220,
    bottom: 580,
    color: 0xe5dfed,
  },
  {
    id: 'accountant',
    title: 'ACCOUNTANT',
    left: -310,
    right: 20,
    top: 220,
    bottom: 580,
    color: 0xd9e9e6,
  },
  {
    id: 'manager',
    title: 'MANAGER',
    left: -780,
    right: -390,
    top: 700,
    bottom: 1080,
    color: 0xeee1c9,
  },
  {
    id: 'vault',
    title: 'CASH VAULT',
    left: -310,
    right: 20,
    top: 700,
    bottom: 1080,
    color: 0xcbd8d8,
  },
] as const;
// Open center hall and real door gaps. All rooms are roofless and walkable.
export const OFFICE_WALLS: Rect[] = [
  { left: -790, right: 30, top: 210, bottom: 230 },
  { left: -790, right: 30, top: 1070, bottom: 1090 },
  { left: -790, right: -770, top: 220, bottom: 1080 },
  { left: 10, right: 30, top: 220, bottom: 580 },
  { left: 10, right: 30, top: 700, bottom: 1080 },
  { left: -400, right: -380, top: 220, bottom: 580 },
  { left: -320, right: -300, top: 220, bottom: 580 },
  { left: -400, right: -380, top: 700, bottom: 1080 },
  { left: -320, right: -300, top: 700, bottom: 1080 },
  ...[-780, -310].flatMap((left) =>
    [580, 700].flatMap((y) => [
      { left, right: left + 100, top: y - 10, bottom: y + 10 },
      { left: left + 220, right: left === -780 ? -390 : 20, top: y - 10, bottom: y + 10 },
    ]),
  ),
];
export const OFFICE_FURNITURE: Rect[] = [
  ...[OFFICE.marketing, OFFICE.accountant, OFFICE.manager].map((p) => ({
    left: p.x - 62,
    right: p.x + 62,
    top: p.y - 30,
    bottom: p.y + 27,
  })),
  { left: -755, right: -705, top: 275, bottom: 425 },
  { left: -70, right: -20, top: 270, bottom: 385 },
  { left: -755, right: -705, top: 790, bottom: 960 },
  { left: -285, right: -35, top: 980, bottom: 1050 },
];
/**
 * Trips scale with Premium brand so automation keeps pace with higher sale prices.
 * The multiplier is fractional (1.5 per level): money must stay a safe whole number,
 * otherwise the vault deposit and save validation would reject the carried bag.
 */
export const accountantTripCapacity = (level: number, brand: number): number =>
  Math.min(Number.MAX_SAFE_INTEGER, Math.floor(level * 100 * priceMultiplier(brand)));
/**
 * AP2 markets have no Premium brand: the trip grows with the highest department price factor
 * (departmentEconomy.ts), which never falls. A bag picked up earlier is never cut down: the
 * accountant deposits what it carries, whatever today's capacity.
 */
export const accountantCapacity = (state: GameState): number => {
  const factor = ap2AccountantFactor(state);
  return factor === undefined
    ? accountantTripCapacity(state.upgrades.accountant, state.upgrades.brand)
    : Math.min(Number.MAX_SAFE_INTEGER, Math.floor(state.upgrades.accountant * 100 * factor));
};
export const accountantSpeed = (state: GameState): number =>
  140 * (1 + Math.max(0, state.upgrades.accountant - 1) * 0.025);
export function createOfficeState(
  state: Pick<GameState, 'layoutVersion'> = { layoutVersion: 6 },
): OfficeState {
  return {
    vault: 0,
    doorOpen: 0,
    collectionArmed: true,
    accountant: {
      ...officeAt(state).accountantSeat,
      phase: 'DESK',
      carrying: 0,
      target: null,
      lastTarget: null,
      path: [],
      elapsed: 0,
    },
  };
}

/**
 * Who walks: `public` (shoppers, thieves, police) and `staff` (workers) stay out of the vault;
 * the manager and the accountant may enter it. In layout 8 everyone but `public` may also enter
 * the receiving room (Navigation keeps a separate graph for each).
 */
export type VaultAccess = 'public' | 'staff' | 'manager' | 'accountant';
/** May this walker enter the vault? */
export const vaultAuthorized = (access: VaultAccess): boolean =>
  access === 'manager' || access === 'accountant';
export const VAULT_DOOR = {
  x: -150,
  y: 700,
  width: 120,
  openingMs: 450,
  barrier: { left: -210, right: -90, top: 690, bottom: 710 },
} as const;
export const VAULT_RESTRICTED: Rect = { left: -320, right: 30, top: 690, bottom: 1090 };

/**
 * The office in a layout. Layout 8 (AP4) moves the whole office east with the hall's west wall
 * (`AP4_OFFICE_SHIFT`), so every walk inside it and from its door stays as long as before;
 * layouts 6 and 7 keep the constants above.
 */
type OfficeLayout = {
  shift: number;
  spots: typeof OFFICE;
  walls: Rect[];
  furniture: Rect[];
  vaultDoor: typeof VAULT_DOOR;
  vaultRestricted: Rect;
};
const shiftRect = (rect: Rect, dx: number): Rect => ({
  ...rect,
  left: rect.left + dx,
  right: rect.right + dx,
});
function officeLayout(shift: number): OfficeLayout {
  const point = <T extends Vec2>(p: T): T => ({ ...p, x: p.x + shift });
  const spots = Object.fromEntries(
    Object.entries(OFFICE).map(([key, value]) => [
      key,
      typeof value !== 'object' ? value : 'left' in value ? shiftRect(value, shift) : point(value),
    ]),
  ) as unknown as typeof OFFICE;
  return {
    shift,
    spots,
    walls: OFFICE_WALLS.map((rect) => shiftRect(rect, shift)),
    furniture: OFFICE_FURNITURE.map((rect) => shiftRect(rect, shift)),
    vaultDoor: {
      ...VAULT_DOOR,
      x: VAULT_DOOR.x + shift,
      barrier: shiftRect(VAULT_DOOR.barrier, shift),
    } as typeof VAULT_DOOR,
    vaultRestricted: shiftRect(VAULT_RESTRICTED, shift),
  };
}
const OFFICE_LAYOUTS = { flight: officeLayout(0), ap4: officeLayout(AP4_OFFICE_SHIFT) };
const officeLayoutOf = (state: Pick<GameState, 'layoutVersion'>): OfficeLayout =>
  state.layoutVersion === AP4_LAYOUT ? OFFICE_LAYOUTS.ap4 : OFFICE_LAYOUTS.flight;
/** How far the office stands east of its layout-6/7 place: 0, or 240 in layout 8. */
export const officeShift = (state: Pick<GameState, 'layoutVersion'>): number =>
  officeLayoutOf(state).shift;
/** Office stations (`OFFICE`) in this state's layout. */
export const officeAt = (state: Pick<GameState, 'layoutVersion'>): typeof OFFICE =>
  officeLayoutOf(state).spots;
export const officeWallsAt = (state: Pick<GameState, 'layoutVersion'>): readonly Rect[] =>
  officeLayoutOf(state).walls;
export const officeFurnitureAt = (state: Pick<GameState, 'layoutVersion'>): readonly Rect[] =>
  officeLayoutOf(state).furniture;
export const vaultDoorAt = (state: Pick<GameState, 'layoutVersion'>): typeof VAULT_DOOR =>
  officeLayoutOf(state).vaultDoor;
export const vaultRestrictedAt = (state: Pick<GameState, 'layoutVersion'>): Rect =>
  officeLayoutOf(state).vaultRestricted;
/** An office point given in layout-6/7 coordinates, in this state's layout. */
export const officePoint = (state: Pick<GameState, 'layoutVersion'>, p: Vec2): Vec2 => ({
  x: p.x + officeShift(state),
  y: p.y,
});

export const nearVaultDoor = (
  p: Vec2,
  state: Pick<GameState, 'layoutVersion'> = { layoutVersion: 6 },
): boolean => {
  const door = vaultDoorAt(state);
  return Math.abs(p.x - door.x) <= 100 && Math.abs(p.y - door.y) <= 125;
};
export const vaultDoorRequested = (state: GameState): boolean =>
  nearVaultDoor(state.player, state) ||
  (state.upgrades.accountant > 0 && nearVaultDoor(state.office.accountant, state));
