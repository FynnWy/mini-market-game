import type { GameState, OfficeState, Vec2 } from '../types';
import type { Rect } from './worldLayout';
import { priceMultiplier } from './upgrades';
import { ap2AccountantFactor } from './departmentEconomy';
import { AP4_LAYOUT, AP4_OFFICE_SHIFT } from './ap4Layout';
import { LAYOUT9, LAYOUT9_OFFICE_SPOTS, layout9OfficeOwned, layout9Walls } from './layout9';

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

/** Office stations in a layout: `OFFICE` with plain numbers. */
export type OfficeSpots = {
  [K in keyof typeof OFFICE]: (typeof OFFICE)[K] extends number
    ? number
    : (typeof OFFICE)[K] extends Rect
      ? Rect
      : Vec2;
};
/** The vault door in a layout. */
export interface VaultDoor {
  /** Centre of the opening. */
  x: number;
  y: number;
  /** Length of the opening along its wall. */
  width: number;
  openingMs: number;
  /** Closed leaves: crossing it needs the door open. */
  barrier: Rect;
  /** Layouts 6–8: a door in a horizontal wall. Layout 9: in the vault's west wall. */
  axis: 'horizontal' | 'vertical';
  /** A safe spot outside the vault for a visitor found inside without access. */
  outside: Vec2;
}
/** The office geometry needs the purchases in layout 9 (the annex exists only once owned). */
export type OfficeLayoutState = Pick<GameState, 'layoutVersion'> &
  Partial<Pick<GameState, 'upgrades' | 'unlockedProducts' | 'officeAnnex'>>;

/**
 * The office in a layout. Layout 8 (AP4) moves the whole office east with the hall's west wall
 * (`AP4_OFFICE_SHIFT`), so every walk inside it and from its door stays as long as before;
 * layouts 6 and 7 keep the constants above.
 */
type OfficeLayout = {
  shift: number;
  spots: OfficeSpots;
  walls: readonly Rect[];
  furniture: readonly Rect[];
  vaultDoor: VaultDoor;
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
  ) as unknown as OfficeSpots;
  return {
    shift,
    spots,
    walls: OFFICE_WALLS.map((rect) => shiftRect(rect, shift)),
    furniture: OFFICE_FURNITURE.map((rect) => shiftRect(rect, shift)),
    vaultDoor: {
      ...VAULT_DOOR,
      x: VAULT_DOOR.x + shift,
      barrier: shiftRect(VAULT_DOOR.barrier, shift),
      axis: 'horizontal',
      outside: { x: VAULT_DOOR.x + shift, y: VAULT_DOOR.y - 60 },
    },
    vaultRestricted: shiftRect(VAULT_RESTRICTED, shift),
  };
}

/** Far outside the world: where layout 9 keeps vault rules while the market has no annex. */
const NOWHERE: Rect = { left: -100_000, right: -99_990, top: -100_000, bottom: -99_990 };
/**
 * Layout 9 (layout9.ts): one small annex east of the queue hall with the accountant's desk and
 * the vault room; no marketing or manager room (marketing is bought at the entrance). The
 * annex, its walls, desk and vault rules exist only while the market owns it. Its stations are
 * always given, so a pad or a view can point at the annex before it is built.
 */
function layout9Office(owned: boolean, walls: readonly Rect[]): OfficeLayout {
  const o = LAYOUT9_OFFICE_SPOTS;
  const door = o.vaultDoor;
  const vaultCentre = {
    x: (o.vault.left + o.vault.right) / 2,
    y: (o.vault.top + o.vault.bottom) / 2,
  };
  const spots: OfficeSpots = {
    bounds: { ...o.rect },
    entrance: { ...o.entrance },
    // No marketing or manager room in layout 9: these name the annex's own stations.
    marketing: { ...o.accountantPad },
    accountant: {
      x: (o.desk.left + o.desk.right) / 2,
      y: (o.desk.top + o.desk.bottom) / 2,
    },
    manager: { ...o.vaultCollect },
    vault: vaultCentre,
    accountantSeat: { ...o.accountantSeat },
    marketingSeat: { ...o.accountantSeat },
    managerSeat: { ...o.vaultCollect },
    vaultDeposit: { ...o.vaultDeposit },
    vaultCollect: { ...o.vaultCollect },
    paperworkMs: OFFICE.paperworkMs,
    pickupMs: OFFICE.pickupMs,
    depositMs: OFFICE.depositMs,
  };
  return {
    shift: 0,
    spots,
    walls: owned ? walls : [],
    furniture: owned ? [{ ...o.desk }] : [],
    vaultDoor: owned
      ? {
          x: door.x,
          y: door.y,
          width: door.width,
          openingMs: VAULT_DOOR.openingMs,
          barrier: { ...door.barrier },
          axis: 'vertical',
          outside: { ...door.outside },
        }
      : {
          x: NOWHERE.left,
          y: NOWHERE.top,
          width: door.width,
          openingMs: VAULT_DOOR.openingMs,
          barrier: { ...NOWHERE },
          axis: 'vertical',
          outside: { ...o.entrance },
        },
    vaultRestricted: owned ? { ...o.vaultRestricted } : { ...NOWHERE },
  };
}

const OFFICE_LAYOUTS = { flight: officeLayout(0), ap4: officeLayout(AP4_OFFICE_SHIFT) };
const officeLayoutOf = (state: OfficeLayoutState): OfficeLayout => {
  if (state.layoutVersion === LAYOUT9) {
    const owned =
      state.upgrades !== undefined &&
      layout9OfficeOwned({ upgrades: state.upgrades, officeAnnex: state.officeAnnex });
    if (!owned || !state.unlockedProducts) return layout9Office(owned, []);
    const walls = layout9Walls({
      upgrades: state.upgrades!,
      unlockedProducts: state.unlockedProducts,
      officeAnnex: state.officeAnnex,
    });
    return layout9Office(true, [...walls.office, ...walls.vault]);
  }
  return state.layoutVersion === AP4_LAYOUT ? OFFICE_LAYOUTS.ap4 : OFFICE_LAYOUTS.flight;
};
/** How far the office stands east of its layout-6/7 place: 0, or 240 in layout 8 (9: none). */
export const officeShift = (state: OfficeLayoutState): number => officeLayoutOf(state).shift;
/** Office stations (`OFFICE`) in this state's layout. */
export const officeAt = (state: OfficeLayoutState): OfficeSpots => officeLayoutOf(state).spots;
/** Office walls; layout 9: the annex's and the vault room's inner walls while it stands. */
export const officeWallsAt = (state: OfficeLayoutState): readonly Rect[] =>
  officeLayoutOf(state).walls;
export const officeFurnitureAt = (state: OfficeLayoutState): readonly Rect[] =>
  officeLayoutOf(state).furniture;
export const vaultDoorAt = (state: OfficeLayoutState): VaultDoor => officeLayoutOf(state).vaultDoor;
export const vaultRestrictedAt = (state: OfficeLayoutState): Rect =>
  officeLayoutOf(state).vaultRestricted;
/**
 * An office point given in layout-6/7 coordinates, in this state's layout. Layout 9 has no room
 * plan to map onto: every point lands at the annex door.
 */
export const officePoint = (state: OfficeLayoutState, p: Vec2): Vec2 =>
  state.layoutVersion === LAYOUT9
    ? { ...LAYOUT9_OFFICE_SPOTS.entrance }
    : { x: p.x + officeShift(state), y: p.y };

/** Near enough to the vault door to open it (layouts 6–8: a door in a horizontal wall). */
export const nearVaultDoor = (
  p: Vec2,
  state: OfficeLayoutState = { layoutVersion: 6 },
): boolean => {
  const door = vaultDoorAt(state);
  return door.axis === 'vertical'
    ? Math.abs(p.x - door.x) <= 125 && Math.abs(p.y - door.y) <= 100
    : Math.abs(p.x - door.x) <= 100 && Math.abs(p.y - door.y) <= 125;
};
export const vaultDoorRequested = (state: GameState): boolean =>
  nearVaultDoor(state.player, state) ||
  (state.upgrades.accountant > 0 && nearVaultDoor(state.office.accountant, state));
