# AP4B — Compact Layout & Central Supply: Engine Implementation

Status: **for coordinator review** (2026-12-09), PR #33, branch
`claude/flight-edition-phase-1a-0t6atn`. Basis: the AP4A contract
(`docs/AP4A_LAYOUT_SUPPLY_CONTRACT.md`, reviewed at `ff4508e`) and main `87439c1`.

Decisions applied:

- **D1**: variant B, a compact hall with back receiving, with the office moved +240.
- **D2**: retired levels are credited once, as money.
- **D3**: pallet capacity is tied to `shelf`.
- **D4**: delivery is 24 items/min per listed product, +10 % per `machineSpeed` level. These are
  provisional balancing values.

All 15 products arrive ready to sell. There is no unpacking, no new upgrade category, at most 50
customers, and a ground-level lot with no deck.

The measurement report is `docs/ap4b-measurements.md`.

## 1. Scope and activation

- **Engine and shared types only.**
  - No change to rendering, UI, CSS or i18n.
  - No change to `main.ts`, `GameRuntime.ts` or `WorldRenderer.ts`.
  - The game cannot start an AP4 market yet; AP4D wires that up (§9).
- **An AP4 market** is an AP2 market (`state.ap2`) plus central supply (`state.supply`). It has
  `version: 4`, `economy: 'ap4'` and `layoutVersion: 8`.
  - It is created with `createInitialState('ap4')`.
  - It runs with `new GameEngine(state, { economy: 'ap4' })`.
  - It is saved with `new SaveSystem(repository, 'ap4')`.
  - Each engine refuses the other's markets.
- **Flight, AP1 and AP2 are unchanged.**
  - Their suites pass unchanged.
  - Every AP4 path is gated by `state.supply` or by layout 8.
  - In layouts 6 and 7, shoppers and staff still share one navigation graph (tested).

## 2. What was built

| Step                   | Content                                                                                                                                                                                  | Main files                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1 Layout 8             | Hall 340–2100 × 380–1100; zones shop, market, east and back; doors; receiving room with racks and pick places; 15 stand places; bake station; office +240; staff and customer navigation | `src/game/data/ap4Layout.ts`, `layout.ts` (solids per audience, `geometryKey`), `office.ts`, `Navigation.ts`, `migrateLayout.ts` |
| 2 Lot and visits       | 50 ground bays in 4 modules; corral; aisle heads; arrival and departure paths by bay; lanes 1 and 4 leave by `exitWest`, lanes 2 and 3 by `exitEast`, walkouts by the entrance           | `ap4Layout.ts`, `CustomerSystem.ts`                                                                                              |
| 3 Supply               | Pallets, delivery by gap, player pick and return                                                                                                                                         | `src/game/systems/SupplySystem.ts`, `src/game/data/supplyEconomy.ts`                                                             |
| 4 Logistics staff      | The helpers become stock workers with the tasks pick, stock and return                                                                                                                   | `src/game/systems/LogisticsSystem.ts`                                                                                            |
| 5 Unlocks, pads, goals | Listing ids, retired plot ids, delivery rate, pads at the stands, goal copy                                                                                                              | `ap4Layout.ts`, `supplyEconomy.ts`, `purchasePads.ts`, `ap4Goals.ts`, `career.ts`, `laterGoals.ts`                               |
| 6 Saves and import     | AP4 saves and an explicit AP2 copy import with credit                                                                                                                                    | `SaveSystem.ts`, `src/game/systems/Ap4Import.ts`, `types.ts`                                                                     |

## 3. Rules as implemented

### 3.1 Layout 8

- **Zones.**
  - The shop zone, with the receiving room's start bay, is open from the start.
  - The market zone opens with eggs, corn or strawberries listed, or at `expansion` ≥ 3.
  - The east zone opens at `expansion` ≥ 1 or with the second checkout, as in layout 7.
  - The back zone opens at `expansion` ≥ 2.
- **Receiving room** (x 340–1320, y 380–520).
  - The start bay is x > 1000. The room opens to the west with the zones.
  - Racks stand at y 390–425. The pick places are at y 455.
  - Pick radius: 40.
- **Return point**: (1180, 545), radius 30, in front of the start bay.
- **Worker homes**: a 10-wide grid west of the helper hub (1160, 495).
  - x = 1045 + (n mod 10) · 25.
  - y = 495 − ⌊n/10⌋ · 25.
- **Navigation.**
  - There are two audiences, `customers` and `staff`, cached by `${audience}|${vaultAuthorized}`.
  - Everyone walking with `VaultAccess` `'public'` uses the customer graph: shoppers, thieves
    and police. They never enter receiving.
  - Everyone else uses the staff graph: the player, the accountant, and the logistics workers
    with the new access class `'staff'`.
  - Pallet places are never standable for shoppers.
  - The graph has 225 nodes for shoppers and 245 for staff, against 260 in layout 7.

### 3.2 Supply

- **Pallet capacity** = 2 × `shelfCapacity` (D3), for every listed product.
  - A new market starts with a full tomato pallet.
  - Stock above capacity is kept. It only happens after a return or an import, and refill
    pauses there.
- **Delivery.** R = 24 × listed × (1 + 0.1 × `machineSpeed`) items per minute (D4).
  - The stream is shared among the pallets below capacity by their gap (capacity − stock).
  - Each pallet has a fractional accumulator (`supply.refill`), so no item is rounded away.
  - Delivery runs on game time only.
- **Player.**
  - A pallet place only gives goods. Standing still for 200 ms within 40 of the nearest open
    place takes min(basket room, stock − reserved), and repeats each `harvestInterval` while
    both allow. Walking past never picks.
  - The return point only takes goods. Holding for `trashHoldTime` gives every carried item
    back to its own pallet, once per visit. The player must leave before the next return.
  - So nothing is booked back and forth. A full basket at a pallet shows the notice
    `Basket full — stock a shelf` (zone `pallet:<id>`).
- **Conservation.** Delivery is the only source of goods, and nothing is discarded. For every
  product and every run: start goods + delivered = end goods + sold. This is tested over
  30 minutes with 1, 4 and 20 workers.
  - "Goods" counts stock, stands, baskets, carts and belts.
  - `SupplySystem.deliveredThisSession` counts deliveries per product.

### 3.3 Logistics workers

The helpers keep their count, carry (`helperCapacity`) and speed (`helperSpeed`). They have
three tasks:

- **pick**: walk to a pallet place and take the planned amount.
  - Planning reserves pallet stock (`WorkerData.amount`, summed by `palletReserved`) and stand
    space in one step. Two workers, or a worker and the player, never plan the same goods.
  - The goods leave the pallet only on arrival. If less is there, the worker takes what is
    there.
- **stock**: carry to the stand and place what fits.
- **return**: carry the rest back to its own pallet place, or to the return point if that place
  is closed.

The rules that keep workers safe:

- A worker picks only with an empty basket, and a worker holding goods always has a stock or
  return job. So idle workers never hold goods; the tests allow at most 10 s.
- Idle workers wait at their home.
- An idle worker that finds no job looks again after 250 ms. A worker trying to get home
  retries after 1 s.

Job choice, in order:

1. carried goods;
2. a stand that is empty while a shopper waits at it;
3. the worker's product priority;
4. the lowest stand fill ((stand + planned) ÷ capacity), with ties broken by a per-worker
   rotation.

Staff routes are cached by their exact ends for the current geometry. The cache returns
exactly what `walkRoute` would, so it changes no walk.

### 3.4 Upgrades, pads and goals

- **Listing ids** (`AP4_LISTING_UPGRADES`, limit 1): `eggPlots`, `corn`, `strawberryBeds`,
  `wheatPlots` and the 7 processor ids. Each one lists a product.
  - Manage category: `farms`, which AP4C shows as "Products".
- **Retired ids** (`AP4_RETIRED_UPGRADES`, limit 0): `tomatoPlots`, `cornPlots`, `coffeePlots`,
  `carrotPlots`, `cowPlots`. These are hidden.
- **`machineSpeed`** is the delivery rate, in category `store`.
- **Unchanged**: every other id, department prices, service times and seller caps.
- **Pads.**
  - A listing pad stands in front of its product's stand place. While that place's zone is
    closed, it stands at the listing gate (1075, 590).
  - The helper pad (title "Stock worker") stands by receiving.
  - The coop pad is titled "Egg stand".
  - Machine loading spots are not created.
- **Goals** (`src/game/data/ap4Goals.ts`, English only, routed through `nextBusinessGoal` and
  `laterGoals`).
  - Predicates and order are unchanged.
  - The first-upgrade step asks for Shelf space and ends with any of shelf, inventory, carts or
    customers.
  - Cashier and helper steps are reworded.
  - Later unlocks read "List …" and point to Manage → Products.

### 3.5 Saves and import

- **Separate save.**
  - Key: `AP4_SAVE_KEY = 'mini-market-manager.save.v1.ap4'`.
  - `saveMatchesEconomy` needs version 4, economy `ap4`, layout 8 and supply.
  - The Flight, AP1 and AP2 builds refuse AP4 saves, and the AP4 build refuses theirs, except
    through the import below.
  - Saving over a market without supply is refused.
- **Import** (`importAp2Market`; `SaveSystem.importFrom(source)` and, for AP2 backups,
  `restore` / `previewImport`).
  - **Copy only.** `importFrom` only reads its source, so the AP2 save stays byte-identical.
    - The copied text is kept as the AP4 save's import source
      (`SaveRepository.writeImportSource`).
    - The replaced AP4 market goes to recovery.
    - Running the import again replaces the AP4 market with a fresh copy. The credit is never
      added twice.
    - An AP4 market is not importable.
  - **Credit (D2).** Levels above the AP4 limit are credited level by level with the source
    state's `upgradeCost`, summed as safe integers.
    - They are labelled `creditBasis: 'reconstructed-from-cost-function'`, because a save holds
      no purchase history and the credit is not the amount actually paid.
    - `supply.conversion.levels` lists `{ id, from, to, amount }`.
    - Fixture credits:
      - 20-min market: $2 305;
      - 1-h market: $60 144;
      - 4-h market: $327 339.
  - **Goods.** These move onto their product's pallet, each move listed in
    `supply.conversion.goods`:
    - ready field goods;
    - processor input;
    - running batches, finished 1:1 into output;
    - processor output.

    Baskets, stands, carts, belts, money, cash stacks, vault, orders, XP, goals, departments
    and booked sales stay exactly as they were.

  - **Staff and visits.**
    - Workers become idle and keep their baskets.
    - The accountant moves +240 when inside the old office.
    - Entering shoppers go to their bay curb. Leaving shoppers go to their lane's exit apron.

## 4. Coordinator review items → where checked

| Review item                                                               | Covered by                                                                                                                                                                 |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unambiguous pick and return, no back-and-forth                            | `ap4b-supply`: walk-past never picks; nearest place only; return once per visit; full basket changes nothing                                                               |
| Conservation with reservations, partial amounts, overflow and import      | `ap4b-supply`: reservations ≤ stock, leftovers returned, overfill kept, 30-min conservation at 1/4/20 workers; `ap4b-saves`: goods equal before/after import on 3 fixtures |
| One-time credit of retired levels, labelled, safe integers, original kept | `ap4b-saves`: credit = reconstruction, label, `isSafeInteger`, idempotent `importFrom`, read-only source, backup restore keeps the import source                           |
| Running machine batches moved 1:1                                         | `Ap4Import.ts` (`machineBatch` moves), conservation test                                                                                                                   |
| Every alternative purchase order with intermediate states                 | `ap4b-layout`: 5 orders, every rule after every step                                                                                                                       |
| Actual exit of each lane                                                  | `ap4b-layout`: lane 1–4 paths pass their own door and reach the curb                                                                                                       |
| All listed pallets and all 50 bays                                        | `ap4b-layout`: each listed pallet open, reachable by staff and player, never by shoppers; 50 bays × lanes 1–4 and the entrance                                             |
| Moved office, cash and pad targets                                        | `ap4b-layout`: office +240, vault, accountant from each cash point, every pad; `ap4b-routes`: office walk unchanged, cash runs shorter                                     |
| Separate navigation for customers and staff                               | `ap4b-layout`: separate graphs in layout 8, one in layouts 6/7                                                                                                             |
| Supply gaps per product                                                   | `ap4b-measure`: share of time each pallet was empty and a shopper waited at its empty stand                                                                                |

## 5. Acceptance criteria (contract §9)

| #   | Criterion                                                                        | Result                                                                                                                                                                     |
| --- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 4-h walking mean ≤ 24.1 / median ≤ 23.8 / p90 ≤ 30.2 s                           | 19.2 / 19.9 / 25.1 s (AP2: 31.1 / 32.1 / 41.3)                                                                                                                             |
| 2   | 1-h ≥ 48.2 orders/min with 31 bays; 4-h missed for parking ≤ 7 per 4 min         | 53.0 (AP2 44.5); 0                                                                                                                                                         |
| 3   | Start loop ≤ 6.2 s; first order ≤ 105 %, money and player stocking ≥ 95 %        | 6.09 s; first order 65 %; income by 10/20 min 98 % / 175 %; player stocking 116 % (before the first worker)                                                                |
| 4   | Start legs ≤ 3 s, mean ≤ 2.5 s, every leg ≤ 5 s                                  | Start legs 1.99–2.78 s; mean 2.24 s; max 4.54 s (cheese). The mean is unweighted                                                                                           |
| 5   | Stand wait no worse; no pallet empty > 10 %; `machineSpeed` 0 falls short        | Stand wait 0 % on every fixture (AP2 9 / 0 / 0 %); no pallet empty; at level 0 the 4-h market delivers 360/min and sells 476/min                                           |
| 6   | Conservation, idle goods ≤ 10 s, reservations ≤ stock, no deadlock               | Tested over 30 minutes at 1, 4 and 20 workers                                                                                                                              |
| 7   | Geometry, purchase orders, office, graph ≤ 1.2×                                  | Tested; graph 225 / 245 nodes vs 260                                                                                                                                       |
| 8   | Saves: suites unchanged, import conserves, source unchanged, cross-build refusal | Tested                                                                                                                                                                     |
| 9   | 2nd and 4th worker ≥ +15 % each; `machineSpeed` +5 raises sales                  | +78 % and +102 % stocked/min; 476 → 492 sold/min                                                                                                                           |
| 10  | Lint, typecheck, build, vitest, e2e; step time ≤ layout 7                        | Lint, typecheck and build pass. Vitest: 1 known failure (below). AP4 runs faster per game minute than AP2 on all three markets. An e2e test of an AP4 build waits for AP4D |

The known failure is `tests/i18n.test.ts` › "covers standalone player-facing sentences". It also
fails on main, with an identical list.

**Chromium e2e of the Flight and AP2 builds.** The run covered 10 specs:

- Flight: game, purchase pads, career, progression, guide, expansion and office.
- AP2: AP2 integration, AP2b departments and AP3C/D live.

Results: 44 passed, 7 failed, 1 skipped. The 7 failures are the same, with the same messages, on
a main `87439c1` build in this container. They are environment failures:

- a tap without a touch context;
- 419–420 draw calls against a limit of 400;
- a missing income element in the AP2b fixtures;
- timeouts in the level-30 Manage run.

So AP4B changes nothing in these builds' behaviour.

**1-h comparison, as required.** The AP4A replay gave 40.3 orders/min on layout 7 against 50.8 on
variant B. The measured AP3C trace gave 43.8. The target is ≥ 48.2 and is provisional. The engine
runs here gave AP2 44.5 and AP4 53.0.

## 6. Deviations from and refinements of the AP4A contract

1. **Market zone rule.** The zone also opens with any of the three first listings (eggs, corn or
   strawberries), so every alternative purchase order has a reachable stand.
2. **Listing gate.** A listing bought before its zone opens puts its pad at (1075, 590).
3. **Return point.** It is placed at (1180, 545), and the helper hub at (1160, 495), both in the
   start bay.
4. **§8 names.**
   - The layout view is `ap4LayoutView(state, openBays)`, exposed as `engine.getAp4Layout()`.
   - Pallets and delivery are the engine methods `getPalletViews()` and `getDeliveryView()`, not
     free functions.
   - `Ap4LayoutView` adds these fields: `receiving.openLeft`, `returnPoint`, `returnRadius`,
     `pickRadius`, `helperHub`, `pallets[id].open`, `bakeStation.built` and `bays[i].open`.
   - `PalletView` adds `pick`. Its `coverSeconds` is stock ÷ the last minute's picks, and null
     while nothing was picked.
5. **Hold progress.** `engine.trashProgress` reports the hold at the return point.
6. **Events.**
   - A pick emits a `harvest` event. A stock or return emits a `stock` event.
   - Each carries `handoff.kind` (`pick`, `stock` or `return`) and `handoff.amount`.
   - `handoff.station` is the pallet place or the stand.
   - Worker events carry `actor` = worker id. Player events carry `actor` = `'player'`.

## 7. Measurements (short runs only)

- **Early market**: a new market with the active bot for 20 minutes.
- **Frozen markets**: the three fixtures, 1 minute to settle, then 4 minutes measured.
- **Staff run**: the 1-h fixture with carry and speed reset, at 1, 2 and 4 workers.
- **Delivery rate**: the 4-h fixture at `machineSpeed` 0 and 5. The fixture itself is at level
  20, which delivers up to 3× the base rate.

There is no long campaign. The helper count is not calibrated; that is for AP4E. All tables, with
supply gaps per product, are in `docs/ap4b-measurements.md`.

## 8. Handoff to AP4C (presentation)

- **Read**: `engine.getAp4Layout()`, `getPalletViews()`, `getDeliveryView()`,
  `trashProgress`, `WorkerData.task` (`idle`, `pick`, `stock` or `return`) with `amount`, and the
  handoff events of §6.
- **Hide in AP4 markets.** Fields, coops, processors and their pads and loading spots do not exist
  in the state's layout. The renderer should not draw them when `state.supply` is set.
- **New English copy to translate** (it falls back through `t()`):
  - all of `src/game/data/ap4Goals.ts`;
  - the pad titles "Stock worker" and "Egg stand";
  - the notice "Basket full — stock a shelf".
- **Wording to change in AP4 markets** (not touched, because the i18n boundary scan covers these
  files):
  - `farms` → "Products";
  - `machineSpeed` → delivery rate;
  - the `first-team` milestone's "harvest helper";
  - the Hud and BusinessInsights hints that mention harvesting.

## 9. Handoff to AP4D (activation)

Not done here, because it needs `main.ts`:

- an AP4 build mode;
- a repository on `AP4_SAVE_KEY` that implements `writeImportSource` and `readImportSource`;
- the first-run choice: start new, or copy the AP2 test market with `importFrom` on a read-only
  AP2 repository;
- a confirmation that shows `supply.conversion`, with the credit labelled as reconstructed;
- the e2e tests of that build.

## 10. Open for AP4E (calibration)

- Worker count and price. Late markets are over-supplied: 29 % busy at 17 workers.
- The delivery constants of D4. At `machineSpeed` 20 the rate is ×3.
- Whether pallets should hold more than 2 stands.
- A1/A3/A4/A5/A6/A12 from AP3C remain open evidence.
