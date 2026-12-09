import {
  AP4_LAYOUT,
  AP4_OFFICE_SHIFT,
  ap4ArrivalPath,
  ap4Bay,
  ap4LeaveApron,
  ap4UpgradeLimit,
} from '../data/ap4Layout';
import { createSupplyState } from '../data/supplyEconomy';
import { MACHINES } from '../data/machines';
import { OFFICE } from '../data/office';
import { PRODUCTS } from '../data/products';
import { UPGRADES, upgradeCost } from '../data/upgrades';
import type { Ap4GoodsMove, Ap4LevelCredit, GameState } from '../types';
import { relayout } from './migrateLayout';
import { leaveRoute } from './Navigation';
import { restoreOffice } from './OfficeSystem';
import { validateSave } from './SaveSystem';
import { applyUpgradeEffects } from './UpgradeSystem';

const safeAdd = (a: number, b: number): number => Math.min(Number.MAX_SAFE_INTEGER, a + b);

/**
 * The levels an AP2 market owns that an AP4 market cannot (contract §6.1): plot ids entirely,
 * levels ≥ 2 of the ids that list a product. Each is valued level by level with the market's
 * own cost function (`upgradeCost` at the level before it), in safe integers. A save keeps no
 * purchase history, so this is a reconstruction of what the levels cost, not a record of what
 * was paid.
 */
export function retiredLevelCredits(state: GameState): Ap4LevelCredit[] {
  const credits: Ap4LevelCredit[] = [];
  for (const { id } of UPGRADES) {
    const to = ap4UpgradeLimit(id);
    const from = state.upgrades[id];
    if (to === null || from <= to) continue;
    const probe: GameState = { ...state, upgrades: { ...state.upgrades } };
    let amount = 0;
    for (let level = to; level < from; level++) {
      probe.upgrades[id] = level;
      amount = safeAdd(amount, upgradeCost(probe, id));
    }
    credits.push({ id, from, to, amount });
  }
  return credits;
}

/**
 * Explicit copy import of an AP2 market into a new AP4 market (contract §7.2–§7.3). `value` is
 * an AP2 save (version 3) as stored or exported; anything else, an AP4 save included, gives
 * null. The source is only read: the caller keeps it as it was.
 *
 * - Goods: ready field goods and processor input go onto their product's pallet; a running
 *   batch is finished 1:1 and goes, with the processor's output, onto the output's pallet.
 *   Stands, baskets, carts and the player's inventory keep theirs. Pallets may hold more than
 *   their capacity afterwards (delivery pauses), so nothing is cut.
 * - Levels: retired levels are removed and credited once, in money (D2), with the amounts in
 *   `supply.conversion` labelled as reconstructed from the cost function.
 * - Everything else (money, xp, totals, career, departments, lanes, demand, office, cash,
 *   security, drive-through, settings) is copied.
 * - Places: the market moves to layout 8 by the AP1D rule (migrateLayout.relayout); workers
 *   start idle with their baskets at their places in the start bay; arriving shoppers start
 *   again at their bay's curb and leaving ones take their exit; the office moves with its rooms.
 *
 * Importing the same source again gives the same market: the AP4 save is replaced, never added
 * to, so the credit is paid once per conversion.
 */
export function importAp2Market(value: unknown): GameState | null {
  const state = validateSave(value, 'ap2');
  if (!state) return null;
  const levels = retiredLevelCredits(state);
  const credit = levels.reduce((total, entry) => safeAdd(total, entry.amount), 0);

  const supply = createSupplyState();
  const goods: Ap4GoodsMove[] = [];
  const move = (entry: Ap4GoodsMove) => {
    if (entry.amount <= 0) return;
    supply.stock[entry.product] = safeAdd(supply.stock[entry.product], entry.amount);
    goods.push(entry);
  };
  for (const { id } of PRODUCTS) {
    const farm = state.farms[id];
    move({
      from: 'farm',
      product: id,
      amount: farm.plots.reduce((sum, plot) => sum + plot.ready, 0),
    });
    farm.ready = 0;
    farm.elapsed = 0;
    for (const plot of farm.plots) {
      plot.ready = 0;
      plot.elapsed = 0;
    }
  }
  for (const machine of MACHINES) {
    const buffer = state.machines[machine.id];
    move({
      from: 'machineInput',
      machine: machine.id,
      product: machine.input,
      amount: buffer.input,
    });
    move({
      from: 'machineBatch',
      machine: machine.id,
      product: machine.output,
      amount: buffer.processing,
    });
    move({
      from: 'machineOutput',
      machine: machine.id,
      product: machine.output,
      amount: buffer.output,
    });
    state.machines[machine.id] = { input: 0, output: 0, processing: 0, elapsed: 0 };
  }

  for (const entry of levels) state.upgrades[entry.id] = entry.to;
  state.money = safeAdd(state.money, credit);
  state.version = 4;
  state.economy = 'ap4';
  supply.conversion = {
    source: 'ap2',
    sourceElapsed: state.elapsed,
    credit,
    creditBasis: 'reconstructed-from-cost-function',
    levels,
    goods,
  };
  state.supply = supply;

  // Workers re-plan from their place; their baskets stay as they are.
  for (const worker of state.workers) {
    worker.task = 'idle';
    worker.product = null;
    worker.machine = undefined;
    worker.plotIndex = undefined;
    worker.amount = undefined;
    worker.path = [];
    worker.actionElapsed = 0;
  }
  // The office keeps its rooms and moves as a whole: so does whoever is inside it.
  const office = structuredClone(state.office);
  const { bounds } = OFFICE;
  const accountant = office.accountant;
  if (
    accountant.x >= bounds.left &&
    accountant.x <= bounds.right &&
    accountant.y >= bounds.top &&
    accountant.y <= bounds.bottom
  )
    accountant.x += AP4_OFFICE_SHIFT;

  relayout(state, AP4_LAYOUT);
  applyUpgradeEffects(state);
  restoreOffice(office, state);
  for (const customer of state.customers) {
    if (customer.bay === undefined) continue;
    if (customer.state === 'ENTERING') {
      Object.assign(customer, ap4Bay(customer.bay).curb);
      customer.path = ap4ArrivalPath(customer.bay);
    } else if (customer.state === 'LEAVING') {
      // Paid: it leaves by its lane's exit (lanes 1 and 2 are not stored; lane 1's door).
      Object.assign(customer, ap4LeaveApron(customer.lane ?? 1));
      customer.path = leaveRoute(state, customer, customer.lane ?? 1);
    }
  }
  return state;
}
