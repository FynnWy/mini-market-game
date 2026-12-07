# AP1D-A — Layout contract, layout version 7

Status: **approved and implemented (step 2).** Layout 7 is the AP1 compact world. It runs only when an AP1 engine asks for it explicitly with `{ ap1: true, layout: 7 }`. Every engine without that option, Flight and the AP1 playtest included, runs layout 6, which the renderer draws today (B4, section 12). The Flight Edition stays on layout 6, unchanged. Proposal baseline: `main` @ `3ff9397e0640ea63d23844c448dce24d037c5453`.

The single source of truth is [`src/game/data/layout.ts`](../src/game/data/layout.ts). Engine, navigation, purchase pads, saves and the headless bot read every layout position from it. Three test files cover it:

- [`tests/ap1d-layout.test.ts`](../tests/ap1d-layout.test.ts) runs layout 7 on the real engine:
  - the 50-slot checkout queue (B1);
  - purchase orders and reachability (B2);
  - routes between the real interaction points (B3);
  - save migration and unlock transitions;
  - the real save and load chain, `SaveSystem` → `GameEngine`, as `main.ts` wires it (section 6).
- [`tests/flight-layout-snapshot.test.ts`](../tests/flight-layout-snapshot.test.ts) compares layout 6 with a snapshot recorded before the module existed.
- [`tests/ap1d-layout-sim.test.ts`](../tests/ap1d-layout-sim.test.ts) is the opt-in simulation report (section 11).

## 1. Summary

- **Scope:** layout version 7 applies to the AP1 build only, and only when the engine is built with `{ ap1: true, layout: 7 }`. Until then AP1 runs layout 6 (B4). The Flight Edition keeps layout version 6, unchanged (snapshot test).
- **Starter:** the start is the old shop corner around the entrance, checkout and tomato stand (760 × 340 px plus the checkout snake). The tomato field moves straight south of the entrance. Every adjacent starter leg is at most 3.0 s. The core loop drops from **8.3 s to 6.3 s** by engine route, and from 8.4 s to 6.4 s when the engine walks it.
- **Growth:** the store grows by six fixed zones. Each one opens with a purchase that already exists:
  - eggs or corn;
  - expansions 1 to 4;
  - the second checkout.

  Closed zones are outdoor lawn, not empty shop floor. Opening a zone adds floor and walls together, plus a back door.

- **Early products:** eggs go from 4.1 s to **1.9 s** and corn from 6.6 s to **1.8 s**.
- **Later products:** every later leg is at most **4.4 s** at the stage where its family opens, down from up to 8.8 s today. Every production chain is shorter than today, and each field sits next to its machine.
- **Checkout queue:** all **50** shoppers (`GAME_CONFIG.customerMax`) queue inside the always-open starter shop, in every building state.
- **Unchanged stations:**
  - entrance, cart station, checkout 1 and 2, cashier spots;
  - the first 15 queue slots, cash piles, tomato stand, back office and vault;
  - drive-through, customer spawn and exit.
- **Unchanged rules:** no new products, costs, prices, demand, staff speeds, customer numbers or level gates. Section 9 lists the approved decisions.
- **Results:** layout 7 serves 22–29 % more orders in the first 20 min, with no walkouts (section 11). Premium Brand arrives about 15 min earlier: a risk for AP2, which this PR does not touch (section 10).
- **Integration:** `main.ts` needs no change, and section 12 documents the interface. Today's call, `{ ap1: ap1Test }`, keeps every build on layout 6, which the renderer draws. Layout 7 is switched on later, together with the renderer (AP1D-B), by adding `layout: 7` to that call.

| Start (starter shop only)          | Eggs and corn (market aisle open)  | All four expansions and the second checkout |
| ---------------------------------- | ---------------------------------- | ------------------------------------------- |
| ![start](ap1d-layout-v7-start.svg) | ![early](ap1d-layout-v7-early.svg) | ![final](ap1d-layout-v7-final.svg)          |

The diagrams are drawn from `layout.ts` game states (`LAYOUT_REPORT=1 LAYOUT_SVG_DIR=docs npx vitest run tests/ap1d-layout.test.ts -t "route tables"`). The world frame is unchanged: x to the east, y to the south, 1 unit = 1 px at zoom 1, world bounds x −820..2220, y 160..2370.

## 2. Zones (stable IDs)

The zones tile the store. The final store spans x 100–2100 and y 380–1100. The old strip at y 130–380 is not needed any more and stays outdoors. The opening rules reuse existing upgrade levels only.

| Zone ID      | Floor rectangles (x × y)                     | Opens with (existing purchase)                    | Contents                                                                                                           |
| ------------ | -------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `shop`       | 1000–1760 × 760–1100 and 1300–1760 × 580–760 | always                                            | Entrance, tomato stand, checkout 1, queue snake for 50 carts, cash pile, cashier pad, coop pad, expansion pads 1–2 |
| `market`     | 400–1000 × 760–1100                          | `eggPlots ≥ 1` or `corn ≥ 1`                      | Corn and egg stands, market door, expansion pad 3                                                                  |
| `production` | 1760–2100 × 580–1100                         | `expansion ≥ 1` (or `secondCashier ≥ 1`, see 9.1) | Paste stand, checkout 2 and its cash pile, loading door                                                            |
| `coffee`     | 1000–1300 × 580–760 and 1000–2100 × 380–580  | `expansion ≥ 2`                                   | Coffee bag, coffee bean, jam and strawberry stands                                                                 |
| `garden`     | 100–400 × 380–1100 and 400–1000 × 580–760    | `expansion ≥ 3`                                   | Bread, wheat, grilled corn, carrot juice and carrot stands, garden door, office door, expansion pad 4              |
| `dairy`      | 400–1000 × 380–580                           | `expansion ≥ 4`                                   | Milk and cheese stands                                                                                             |

The expansion level maps to product areas exactly as today: area n opens with expansion n. No product changes area.

### Walls and doors

Walls are derived, never listed by hand. Every edge of an open zone that does not border another open zone becomes a wall, 20 px thick and centred on the edge, as today. Edges between two open zones have no wall. The only exceptions are door openings:

| Door          | Zone       | Opening             | Notes                                                                                                       |
| ------------- | ---------- | ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `entrance`    | shop       | y 1100, x 1000–1200 | Unchanged sliding entrance; customer waypoints unchanged                                                    |
| `marketDoor`  | market     | y 1100, x 600–680   | Back door between the corn and egg fields                                                                   |
| `loadingDoor` | production | y 1100, x 1770–1850 | Back door to the east court                                                                                 |
| `gardenDoor`  | garden     | y 1100, x 110–190   | Back door to the west court                                                                                 |
| `officeDoor`  | garden     | x 100, y 580–700    | Today's service door. Before the garden opens, the office door faces the lawn and is reached from outdoors. |

Back doors are ordinary openings. They add no new access rule, and the vault restriction stays as it is. Customers never route through them: they enter and leave through the entrance waypoints and only navigate between points inside the store.

## 3. Coordinates

Stations that keep today's coordinates:

- entrance, entrance outside, cart station;
- player start (1100, 1020);
- checkout 1, cashier spot, queue start, cash pile;
- checkout 2, second cashier spot, second queue start, second cash pile;
- service door, back office, all office pads;
- drive-through, drive pads and drive cash;
- customer spawn and exit.

### Stands (all face south; stand spot y + 50, shopper pockets y + 75)

| Product                    | AP1C      | Layout 7              | Zone       |
| -------------------------- | --------- | --------------------- | ---------- |
| Tomato                     | 1200, 900 | 1200, 900 (unchanged) | shop       |
| Corn                       | 620, 250  | 560, 900              | market     |
| Egg                        | 850, 900  | 850, 900 (unchanged)  | market     |
| Tomato paste               | 940, 530  | 1930, 660             | production |
| Coffee bag (ground coffee) | 1900, 250 | 1150, 660             | coffee     |
| Coffee bean                | 1580, 250 | 1150, 460             | coffee     |
| Jam                        | 620, 530  | 1470, 460             | coffee     |
| Strawberry                 | 1260, 250 | 1790, 460             | coffee     |
| Bread                      | 1580, 530 | 250, 900              | garden     |
| Wheat                      | 300, 530  | 250, 660              | garden     |
| Grilled corn               | 1900, 530 | 250, 460              | garden     |
| Carrot juice               | 1260, 530 | 560, 660              | garden     |
| Carrot                     | 940, 250  | 850, 660              | garden     |
| Milk                       | 620, 740  | 560, 460              | dairy      |
| Cheese                     | 940, 740  | 850, 460              | dairy      |

### Fields (plot 0; later plots keep today's `plotPosition` pattern) and machines

The fields sit in an outdoor band south of the store:

- **First row (y 1290):** the tomato, egg and corn fields, plus the milk and wheat fields, along the customer promenade.
- **Second and third rows:** the machines and the later fields behind them.
- **East court (x > 1310):** no promenade runs here, so the paste machine and jam kettle stand at y 1210.

| Family                | Field AP1C → 7             | Machine AP1C → 7        |
| --------------------- | -------------------------- | ----------------------- |
| Tomato / paste        | 750, 1280 → **1100, 1290** | 1550, 1280 → 1620, 1210 |
| Egg                   | 300, 1280 → 770, 1290      | —                       |
| Corn / grilled corn   | 300, 1570 → 430, 1290      | 1950, 1570 → 190, 1530  |
| Coffee / coffee bag   | 300, 1860 → 1150, 1530     | 1950, 1280 → 1490, 1530 |
| Strawberry / jam      | 300, 2150 → 1840, 1430     | 1550, 1860 → 1940, 1210 |
| Carrot / carrot juice | 750, 1570 → 760, 1740      | 1550, 2150 → 410, 1690  |
| Milk / cheese         | 750, 1860 → 100, 1290      | 1550, 1570 → 610, 1530  |
| Wheat / bread         | 750, 2150 → −230, 1290     | 1950, 1860 → −290, 1530 |

Further constraints:

- Machine solids stay 236 × 72 px.
- The player keeps working a machine or stand from any side within the 70 px reach.
- Helpers keep using the loading side at y + 65.

### Moved helpers, trash and purchase pads

| Item                         | AP1C          | Layout 7   | Why                                                              |
| ---------------------------- | ------------- | ---------- | ---------------------------------------------------------------- |
| Helper hub                   | 1100, 1210    | 1330, 1360 | The tomato field now lies south of the entrance                  |
| Trash                        | 620, 1000     | 1430, 1330 | The old spot lies inside the closed market aisle                 |
| Helper pad                   | 1100, 1300    | 1330, 1250 | Next to the hub, 2.8 s from the cash pile                        |
| Chicken coop pad             | 400, 1190     | 1055, 960  | In the starter shop at the wall it opens (MAP-05)                |
| Expansion pad 1 (production) | 1550, 1205    | 1700, 800  | Inside the shop, at the east wall                                |
| Expansion pad 2 (coffee)     | 1950, 1190    | 1075, 815  | Inside the shop, at the north wall                               |
| Expansion pad 3 (garden)     | carrot plot 0 | 705, 805   | In the market aisle (lawn while it is closed), at the north wall |
| Expansion pad 4 (dairy)      | milk plot 0   | 705, 620   | Inside the garden hall, at the north wall                        |

The remaining pads keep their rules:

- **Unchanged positions:** cashier pad, second checkout pad, drive pads, marketing and accountant pads.
- **Derived positions:**
  - tomato plant, corn farm and all plot pads use the next plot;
  - machine pads sit at machine + (0, 105).

The existing pad titles stay as they are, so no new copy is needed.

`LOCKED_AREAS` (visual fences only) still holds the layout-6 entries. AP1D-B renders them and should make two changes for layout 7:

- The egg-yard fence moves around the new egg field.
- The production-lot fence is dropped, because the closed production wing is now the locked area itself.

### Queue space and customer paths (B1)

AP1 reaches **50 carts**, which is also `GAME_CONFIG.customerMax`:

- 8 at the start, plus 2 per expansion;
- carts levels up to 47, counting the advanced tiers.

The proposal counted only the first 15 carts levels (31 carts). The implemented queue holds all 50 in every building state, without fewer customers and without new gates:

- **Slots 0–14:** unchanged, the existing snake next to checkout 1 (x 1353–1453, y 763–915).
- **Slots 15–49:** four rows of nine in the starter shop's north extension (1300–1760 × 580–760). The rows are 46 px apart at x 1355–1723, y 725, 687, 649 and 611.
  - They fill as a snake: rows 0 and 2 run west → east, rows 1 and 3 east → west.
  - The extension belongs to the always-open shop, so the snake never stands on lawn or in a closed zone.
- **Approach lanes (`queueApproach`):** a shopper takes the first free slot, so every later slot is still empty. Each lane passes only those free slots, keeping more than the 26 px shopper spacing:
  - the first block is joined along the front lane at y 960;
  - rows are joined from their free end, through the west lane at x 1320;
  - shoppers from the production wing use the east lane at x 1768 or the front lane;
  - shoppers from the coffee hall enter the corridor at y 585.

`queueSlot(state, i)` and `queueApproach(state, from, i)` hold this geometry, with the old snake (`flightQueueSlot`) for layout 6. Tests in `tests/ap1d-layout.test.ts` cover every building state, including the alternative purchase orders:

- **Static checks:** every slot satisfies all of these:
  - it is standable floor in the shop zone;
  - it is at least 38 px from every other slot;
  - it is at least 30 px from every shopper pocket, stocking spot and the tomato service point, and from the walk-in line;
  - the walk between consecutive slots is clear.

  In addition, every lane from every built stand passes no occupied slot.

- **Maximum load:** 50 shoppers come from every stand of four stages, with nobody serving for 60 s:
  - all 50 settle in their slots, inside the shop, and none stands in a solid at any step;
  - a fast till then serves all 50, with no walkouts.
- **Organic load:** six minutes of play with 50 carts and a slow till:
  - the queue reaches at least 40 and nobody stands in a solid;
  - no shopper on the way to the queue stands still for 15 s or longer;
  - more than five orders are paid in every minute.

The customer walk-in and walk-out stay straight segments:

- in: spawn → cart station → entrance outside → entrance → (1100, 820);
- out: cart station → exit.

No solid crosses these segments at any stage. The promenade along y 1150 stays free from x −480 to the cart station: all west-court solids start at y ≥ 1244.

## 4. Unlock transitions

Opening a zone is part of the existing purchase transaction, using the same ledger, price and level checks. The layout is a pure function of the state, so geometry, walls, stands and navigation change in the same frame. In order:

1. **Floor and walls.**
   - Walls between the new zone and open floor disappear.
   - The new zone's outer walls and its back door appear.
   - Its stands are built: a stand counts as built when its zone is open and today's rule (`expansion ≥ area`, plus `buildOnPurchase`) holds.
2. **Navigation.** The cached visibility graph is keyed by `geometryKey(state)`. The key holds everything that changes walking geometry:
   - the layout version and the open zones;
   - the built stands and machines;
   - the second checkout and the drive-through.

   Flight and AP1 engines in one process, and every purchase that builds something, therefore never share a stale graph (section 12).

3. **Repair.** A purchase that puts a solid under an actor moves it one step aside:
   - **Player:** moves to the machine's loading side if there is one, else to the nearest standable point within 200 px (`nearestStandable`), else to the player start.
   - **Helpers, shoppers, thief, police and accountant:** take the nearest standable point and plan their walk again (`repairWalk`).

   Goods, baskets, money, levels, service progress and order state are never touched.

4. **Never moved.** Established stations never move: a zone that opens only adds floor and walls around itself.

Two consequences of the stand rule:

- **Corn stand:** today it stands, empty, from the very start. In layout 7 it appears when the market aisle opens. Corn cannot be sold before its purchase today either, so economy and demand do not change (decision 9.2).
- **Opening an occupied boundary is safe.** A purchase pad never sits inside a future wall or stand: the B2 tests check every pad in every state. Helpers and the player can stand on closed lawn, and the repair step covers them. A pad that appears or moves under the player does not fire until the player steps off it, so a purchase cannot buy anything by itself.

## 5. Single authoritative layout (MAP-03)

`src/game/data/layout.ts` is the only place that knows where things are. It is pure and works on any state:

- `layoutVersionOf(state)` returns 6 (Flight, AP1C) or 7 (AP1 compact).
- For layout 6 it returns today's constants unchanged: `STORE_WALLS`, the `GAME_CONFIG` stations, and the positions in `products.ts` and `machines.ts`.

The proposal's single `layoutFor(state)` object became a set of accessors, so consumers ask for exactly the point they use:

| Accessor                                                                          | Meaning                                                                                                                                |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `COMPACT_ZONES`, `COMPACT_DOORS`, `zoneAt`, `zoneOpen`, `openZones`, `shelfZone`  | Layout-7 zones (section 2) and their opening rules                                                                                     |
| `storeWalls(state)`, `layoutSolids(state)`                                        | Derived walls (cached per open-zone set), and everything that blocks walking                                                           |
| `geometryKey(state)`                                                              | Navigation cache key (section 4)                                                                                                       |
| `shelfPosition`, `standBuilt`, `standSpot(state, product, offset)`, `shopperSpot` | Stands: centre, build state (today's rule plus an open zone), the front point the player and helpers use (50 / 65 px), shopper pockets |
| `farmPosition`, `plotAt`, `farmSpot`                                              | Fields: centre, plot centres (today's pattern), the player's harvest point                                                             |
| `machinePosition`, `machineLoadingSpot`, `machineSpot`                            | Machines: centre, helper loading side (+65), the player's front point (+50)                                                            |
| `trashPosition`, `helperHubPosition`                                              | The two stations that move                                                                                                             |
| `queueSlot`, `queueApproach`, `flightQueueSlot`, `compactQueueSlot`               | Checkout queue (section 3)                                                                                                             |
| `COMPACT_PADS`, `upgradeFeedbackPosition`                                         | Pad positions; purchase-feedback position                                                                                              |

`purchasePadViews(state)` and `purchasePadPosition(state, id)` in `purchasePads.ts` already return layout-7 pad positions. `EXPANSION_AREAS` and `LOCKED_AREAS` stay layout-6 constants for the renderer until AP1D-B.

| Area                       | Consumers                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Navigation and geometry    | **Switched:** `Navigation` (solids, cache key, `nearestStandable`). `worldLayout.ts` keeps only the layout-6 primitives.                                                                                                                                                                                                                                                       |
| Engine                     | **Switched:** `GameEngine` (interactions, trash, loading side, purchase repair, `relayout` on load), `CustomerSystem`, `WorkerSystem`, `MachineSystem`, `UpgradeSystem` (hub, feedback), `BusinessInsights`, `career.ts` goal targets, `purchasePads.ts`, `SaveSystem`                                                                                                         |
| Headless bot               | **Switched:** `tests/sim/marketBot.ts` reads its targets through `farmSpot`, `standSpot`, `machineSpot` and `trashPosition`. Policy and decisions are unchanged.                                                                                                                                                                                                               |
| Renderer (AP1D-B, ChatGPT) | **Still layout 6.** These files read the static positions and must move to the accessors above: `WorldRenderer` (`STORE_WALLS`, `queuePosition`, `shelfStandSpot`), `StoreDisplays` (`product.shelf`, `plotPosition`, `machine.position`, stand-spot helpers), `PurchasePadDisplays` (`LOCKED_AREAS`), `Hud` (`GAME_CONFIG.trash`). Pads already come from `purchasePadViews`. |

**Engine and renderer stay on the same map.** Layout 7 runs only with the explicit engine option `layout: 7` (B4). `main.ts` does not pass it, so every build that people play runs layout 6, the map the renderer draws. The option is switched on together with the renderer in AP1D-B (section 12).

## 6. Save migration (MAP-04)

- **One conversion point.** The `GameEngine` constructor compares the state's `layoutVersion` with the layout it runs (`engineLayout(options)`). On a mismatch it calls `relayout(state, target)` once, before any system is created:
  - Flight engines always run 6;
  - AP1 engines run 6 by default, and 7 only with `options.layout: 7` (B4).

  Every way into a game builds a new engine from a validated state: load, import, restore, reset and restart. So every path converts exactly once, and the next save records the new version.

- **`validateSave`** keeps `layoutVersion` 6 and 7 as stored. Older saves (< 6) run the existing legacy migration to 6. An AP1 engine with `layout: 7` then takes them on to 7, so no save is migrated twice in one step.
- **Kept exactly (goods and progress):**
  - money, vault, cash piles, goods and shelf stock;
  - the goods each helper carries (basket), and the cash the accountant carries;
  - upgrades, levels, XP, orders and career;
  - department and service state, checkout and drive-through progress;
  - shoppers' baskets and states (waiting, queueing, paying).

  Plot and machine state is keyed by index and id, so it carries over unchanged.

- **Planned anew (staff jobs and walking paths):**
  - **Helper jobs are not part of a save.** `validateSave` restarts every helper as `idle` on every load and keeps its basket (existing behaviour, not new in AP1D). `WorkerSystem` then gives each helper a new job on the layout the engine runs, so after a real load every job target is a layout-7 field, stocking spot or loading side.
  - **Walking paths** of shoppers, helpers, thief, police and accountant are planned again from their current position. The player keeps its position.
  - `relayout`'s job handling below only matters for a state that is still in memory with a job (tests, or a future caller that skips `validateSave`).

- **What `relayout` moves:**
  - **Player:** stays where it is, unless unreachable, then moves to the player start.
  - **Helpers:** always keep their goods. An unreachable helper restarts at the hub. For an in-memory state with a job: a helper whose job target moved (plot, stocking spot or loading side) is sent to the new target; if that target cannot be reached, it drops the job but keeps its goods. Every other helper repairs its walk.
  - **Queue:**
    - shoppers whose slot did not move only repair their walk;
    - shoppers walking to the queue get the new approach lanes;
    - queued shoppers stand in their new slot;
    - the paying shopper keeps paying.
  - **Shoppers at a moved stand:** a waiting shopper takes the stand's new pocket and keeps waiting. A walking shopper walks there.
  - **Thief, police and accountant:** repair their walk.
- **No phantom purchases.** A pad that appears under the player after a load or a move does not fire until the player steps off and back on.
- **Tests** (`tests/ap1d-layout.test.ts`, "saves and transitions"):
  - **A busy AP1C save** after four minutes of play: queue, shoppers at stands, helpers on jobs, drive-through and accountant hired.
    - It goes through `snapshot`, JSON and `validateSave`, then into an AP1 engine with `layout: 7`.
    - Economy, goods, progress, baskets and shopper states stay identical, and nobody stands in a solid.
    - The queue stands in its slots, a paying shopper keeps paying, and the save stays on 7.
    - After 90 s nothing has been bought and more than 10 orders are paid.
  - **The way back:** layout 7 → 6 for default AP1 engines and for a Flight engine, losslessly.
  - **Legacy saves:** they go 5 → 6 → 7 when the engine asks for 7, and a new AP1 market then saves 7.
  - **Repairs on purchase:** the player stands on a new wall, and helpers and shoppers are walking while zones open.
- **Tests of the real chain** (`tests/ap1d-layout.test.ts`, "the save and load chain of main.ts"). These use `SaveSystem` with an in-memory store and build each engine as `new GameEngine(save.load(), options)`, like `main.ts`:
  - **Existing saves (B4):** Flight and AP1 saves, written by default engines, load on layout 6 with every position and all goods unchanged. The next autosave stays on 6.
  - **Opt-in to 7:** a busy AP1C save loads into `{ ap1: true, layout: 7 }` once. Goods and progress equal the stored save, and helpers keep their baskets. Helpers start idle and take new jobs whose targets are layout-7 spots. The autosave records 7, and reloading changes no position. 60 s of play buy nothing and serve orders. Loading that save into a default AP1 engine returns it to 6 with the same goods.
  - **Import, restore and reset:** each follows the engine option, 7 with `layout: 7` and 6 without it. `restore` keeps the previous backup.
- **Flight saves:** stay on layout 6. The Flight build never reads `.ap1` saves, and the AP1 build never writes the Flight key (the existing isolation).

## 7. Route measurements (MAP-01, MAP-06, B3)

**Method.** Every leg is the engine's own route (`walkRoute`) on the real game state, built by `GameEngine` for the same upgrades on layout 6 (AP1C) and on layout 7. The endpoints are the real interaction points:

- **Player at a stand or machine:** either long side, 50 px out. The engine accepts any point within `GAME_CONFIG.interactionRadius` (70 px), so the nearer side counts.
- **Player at a field:** the harvest point of plot 0 (`farmSpot`, y − 35).
- **Tomato stand:** its service point (`departmentServicePosition`), which is also where the player stocks it.
- **Helpers:** the fixed points they really use: plot centre, stocking spot (`standSpot` 65) and loading side (`machineLoadingSpot`).
- **Shoppers:** the entrance, their stand pocket and the queue head.
- **Pads:** their centre.

The speeds are 235 px/s for the player (no sprint), 140 px/s for helpers and 110 px/s for shoppers, with the vault restriction.

The connected starter loop is also **walked by the engine**:

- `GameEngine.update` runs in 50 ms steps with player movement and collision;
- the engine's walk agrees with the route length to within 0.5 s.

`LAYOUT_REPORT=1 LAYOUT_REPORT_PATH=routes.md npx vitest run tests/ap1d-layout.test.ts -t "route tables"` prints every table below.

### Starter (player)

| Leg                                 | AP1C (s) | Layout 7 (s) |
| ----------------------------------- | -------: | -----------: |
| tomato field → tomato service point |      2.3 |          1.4 |
| tomato service point → checkout 1   |      1.7 |          1.7 |
| checkout 1 → cash pile              |      0.6 |          0.6 |
| cash pile → tomato field            |      3.7 |          2.6 |
| cash pile → tomato plant pad        |      4.2 |          3.0 |
| cash pile → cashier pad             |      0.5 |          0.5 |
| cash pile → helper pad              |      2.7 |          2.8 |
| cash pile → chicken coop pad        |      5.1 |          2.3 |
| cash pile → first expansion pad     |      3.5 |          1.0 |

The core loop (field → service point → checkout → cash → field) takes **8.3 s → 6.3 s** by route, and **8.4 s → 6.4 s** when the engine walks it.

### Shoppers and helpers in the starter shop

| Leg                                 | AP1C (s) | Layout 7 (s) |
| ----------------------------------- | -------: | -----------: |
| shopper: entrance → tomato pocket   |      1.5 |          1.5 |
| shopper: tomato pocket → queue head |      2.4 |          2.4 |
| shopper: queue head → entrance      |      3.6 |          3.6 |
| helper: hub → tomato plot           |      2.5 |          1.7 |
| helper: tomato plot → stocking spot |      3.9 |          2.4 |

### Production families, at the stage where they open

Each family is measured with the typical earlier purchases: the coop and corn, plus the machines each expansion brings.

| Leg                                 | AP1C (s) | Layout 7 (s) | Helper leg (AP1C → 7)         |
| ----------------------------------- | -------: | -----------: | ----------------------------- |
| egg field → egg stand               |      4.1 |          1.9 | plot → stocking 6.9 → 3.3     |
| corn field → corn stand             |      6.6 |          1.8 | plot → stocking 11.3 → 3.0    |
| tomato field → paste machine        |      3.4 |          2.2 | plot → loading 5.7 → 3.7      |
| paste machine → paste stand         |      4.1 |          2.6 | loading → stocking 7.3 → 4.9  |
| coffee field → coffee bean stand    |      8.6 |          4.4 | plot → stocking 14.5 → 7.5    |
| coffee field → grinder              |      7.3 |          1.4 | plot → loading 12.3 → 2.5     |
| grinder → coffee bag stand          |      7.9 |          3.8 | loading → stocking 13.5 → 7.4 |
| strawberry field → strawberry stand |      8.8 |          3.8 | plot → stocking 15.0 → 6.5    |
| strawberry field → jam kettle       |      5.4 |          0.7 | plot → loading 9.1 → 1.3      |
| jam kettle → jam stand              |      6.6 |          3.5 | loading → stocking 12.1 → 6.7 |
| corn field → grill                  |      7.0 |          1.4 | plot → loading 11.8 → 3.1     |
| grill → grilled corn stand          |      7.6 |          4.3 | loading → stocking 13.2 → 8.8 |
| wheat field → wheat stand           |      8.0 |          3.5 | plot → stocking 13.5 → 5.8    |
| wheat field → oven                  |      5.2 |          1.0 | plot → loading 8.7 → 3.0      |
| oven → bread stand                  |      7.2 |          3.2 | loading → stocking 12.9 → 6.2 |
| carrot field → carrot stand         |      6.1 |          4.4 | plot → stocking 10.3 → 7.6    |
| carrot field → juice press          |      4.7 |          0.9 | plot → loading 8.3 → 1.4      |
| juice press → carrot juice stand    |      6.9 |          4.3 | loading → stocking 12.8 → 8.4 |
| milk field → milk stand             |      5.5 |          3.8 | plot → stocking 9.3 → 6.6     |
| milk field → dairy                  |      3.5 |          2.4 | plot → loading 5.9 → 4.3      |
| dairy → cheese stand                |      4.1 |          4.3 | loading → stocking 7.7 → 8.8  |

Every player chain and every helper chain is shorter than in AP1C. One leg is longer, as proposed: **dairy → cheese stand**, 4.1 → 4.3 s for the player and 7.7 → 8.8 s for the helper.

**Later stages and skipped purchases.** These values are reported, not contract targets:

- **Once all machines stand outdoors (expansion 4):** the dairy machine lies between the carrot field and the market door, so carrot field → carrot stand rises from 4.4 to **4.7 s**. Every other leg stays within 0.1 s.
- **If the coop and corn were never bought, the market aisle stays lawn.** Garden and dairy walks then go round through the garden door:
  - carrot field → carrot stand: 5.4 s;
  - juice press → carrot juice stand: 5.2 s;
  - dairy → cheese stand: 5.2 s.

  Every chain is still shorter than in AP1C, and everything stays reachable (B2).

**Other routes:**

| Route                        | AP1C start (s) |                    Layout 7 start (s) | AP1C all open (s) | Layout 7 all open (s) |
| ---------------------------- | -------------: | ------------------------------------: | ----------------: | --------------------: |
| accountant pad → cash pile   |            8.0 | 8.3 (outdoors until the garden opens) |               8.0 |                   8.0 |
| cash pile → drive cash       |            7.0 |                                   7.1 |               7.0 |                   7.1 |
| cash pile → second cash pile |              — |                                     — |               1.4 |                   1.4 |

**Why later legs stop at about 4 s.** All production must sit south of the store: the world ends 220 px north of it, too little for a field, and the office fills the west. The 15 stands need three rows. Six stands are therefore at least 590 px (2.5 s) from the south wall before any outdoor walk. The layout puts the last expansion (dairy, two stands) in that deep row and keeps each field next to its machine, so the field → machine step is short and the remaining leg reaches 3–4.4 s.

**Test targets** (`tests/ap1d-layout.test.ts`, unchanged from the proposal):

- every starter leg ≤ 3.0 s, with a shorter core loop, both by route and walked by the engine;
- eggs and corn ≤ 2.5 s;
- every later leg ≤ 4.6 s, with every player and helper production chain shorter than in AP1C;
- shopper and helper starter legs no longer than today (+0.05 s tolerance);
- every station, pad, stand, machine, field, hub and trash reachable in every building state and purchase order (B2);
- the queue snake, its lanes and shopper pockets on open floor (B1);
- no purchase pad overlapping another pad or a harvest, stocking, checkout, cash or trash spot.

### Purchase orders (B2)

The upgrade rules are unchanged. `upgrades.ts` has no new `requires`, and no zone has a price or gate of its own. The tests buy these orders through `GameEngine.purchaseUpgrade`, and every purchase must succeed:

- expansions 1–4 without the chicken coop;
- the second checkout before the production wing (it opens the wing);
- corn from Manage without the coop (it opens the market aisle);
- every expansion first, then all machines;
- the typical order through the drive-through and the second checkout.

After every purchase, and in 13 fixed building states, the tests check:

- every unlocked product has its stand;
- every stand, stocking spot, shopper pocket, plot, harvest point, loading side, machine side, checkout, cash pile, vault, trash and the helper hub can be reached;
- the walk-in and walk-out stay clear;
- every active pad is reachable, at least 92 px from other pads, and clear of every work spot (section 3).

## 8. Step 2 — what was implemented

1. **Shared geometry:**
   - `layout.ts` (section 5) is in place, and engine, navigation, pads, career targets, insights and the bot read it;
   - Flight stays on the layout-6 constants, guarded by `tests/flight-layout-snapshot.test.ts`.
2. **Saves:** an AP1 engine with `layout: 7` runs layout 7, with a one-time conversion in the engine constructor (section 6). Without the option every engine runs layout 6 (B4).
3. **Transition repair** on purchase and on load, with tests:
   - first and later expansion;
   - an occupied boundary;
   - mid-service and mid-delivery.
4. **Engine-based tests:**
   - B1, the 50-slot queue (section 3);
   - B2, purchase orders (section 7);
   - B3, routes on the engine (section 7);
   - saves.
5. **Simulation** (section 11).
6. **Unchanged:**
   - rendering, UI, CSS, `main.ts` and `GameRuntime.ts`;
   - Premium Brand, prices, demand, staff and customer numbers.

   The bot only reads its targets from the layout.

## 9. Decisions for the coordinator (approved)

1. **The production wing also opens with the second checkout.** Checkout 2 sits in the production wing. In normal play, expansion 1 (level 3) always comes long before the second checkout (level 20). The OR rule makes sure checkout 2 never stands on lawn, without adding a gate.
2. **Stands appear with their zone.** The corn stand, today visible and empty from the start, appears when the market aisle opens. No other stand changes timing, because zones open exactly at today's area levels.
3. **Chicken coop pad inside the starter shop.** The coop pad sits in the starter shop at the market wall, and buying it opens the aisle. The corn farm pad stays on corn plot 0 (outdoors).
4. **Expansion pads sit at the wall of the zone they open.** Titles stay ("Production department", "Coffee corner", "Carrot garden", "Dairy meadow").
5. **No new unlock costs, prices, gates, products, floors or parking.** The store's final footprint shrinks from 2000 × 970 to 2000 × 720 px. The strip north of the store stays lawn.
6. **The office is reached outdoors until the garden opens** (accountant 8.0 → 8.3 s).

## 10. Late Brand risk (for AP2)

The compact layout speeds up the mid and late game. Revenue rises, and Premium Brand (expansion 1, $400, ×1.5 prices per level) becomes affordable much earlier. Brand then compounds.

The 60 min run (section 11) with the same bot and economy:

- **First Brand level:** 10:57 on layout 7, 19:35 on AP1C.
- **Revenue at 20 min:** $23.7K against $6,714. At 30 min, $34.9M against $30.6K.
- **Brand level 41**, the AP1C level at 60 min: reached at 43:04 instead of 58:54.
- **At 60 min:** level 49 of 50 (AP1C: level 41), with $24.5T revenue against $475B.

So the existing AP2 risk is real and arrives about 15 min earlier. Brand dominates revenue from roughly minute 20. AP1D does not change Brand, prices, demand or staff to compensate. The decision stays with AP2.

## 11. Simulation (MAP-06)

`LAYOUT_SIM=layout-sim.md npx vitest run tests/ap1d-layout-sim.test.ts` runs the comparison. The setup is held equal on both maps:

- a new AP1 market;
- the same economy, demand, prices and starting state;
- the same headless bot (`tests/sim/marketBot.ts`, bottleneck investing on).

The only difference is `layout: 6` or `layout: 7`. Metrics come from `EngagementCollector` and a time-use probe.

### New market, 20 min

| Metric                                      | AP1C, active bot | Layout 7, active bot | AP1C, automation bot | Layout 7, automation bot |
| ------------------------------------------- | ---------------: | -------------------: | -------------------: | -----------------------: |
| Orders served                               |              310 |                  399 |                  258 |                      314 |
| Revenue                                     |           $6,714 |               $23.7K |               $4,398 |                   $6,476 |
| Walkouts                                    |                0 |                    0 |                    0 |                        0 |
| Orders per minute, last 5 min               |             20.4 |                 28.0 |                 16.4 |                     21.0 |
| Checkout 1 busy                             |             70 % |                 69 % |                 77 % |                     81 % |
| Tomato stand busy                           |             50 % |                 58 % |                 50 % |                     55 % |
| Shoppers waiting at an empty shelf          |             32 % |                 18 % |                 27 % |                     11 % |
| Queue, average / longest                    |          3.8 / 8 |             4.3 / 11 |              3.5 / 7 |                  4.1 / 7 |
| Player walking (share of time)              |             80 % |                 76 % |                 86 % |                     91 % |
| Helpers walking / idle                      |       94 % / 2 % |           92 % / 2 % |           95 % / 1 % |               92 % / 2 % |
| Shopper visit: walking                      |           17.9 s |               19.2 s |               18.6 s |                   18.9 s |
| Shopper visit: waiting at stands            |            6.3 s |                4.2 s |                6.7 s |                    4.2 s |
| Shopper visit: queueing / paying            |      5.3 / 2.9 s |          3.7 / 2.3 s |          4.9 / 3.6 s |              4.7 / 3.2 s |
| Player with nothing to do (total / longest) |         51 / 6 s |             76 / 8 s |             22 / 3 s |                 48 / 8 s |
| Purchases                                   |               47 |                   98 |                   34 |                       45 |
| Coop / corn bought                          |      2:39 / 5:49 |          2:14 / 3:04 |          3:10 / 4:19 |              2:24 / 3:41 |
| Expansion 1 / 2 bought                      |         8:50 / — |         6:30 / 13:20 |            12:02 / — |             8:13 / 19:46 |

The two runs diverge because the bot invests what it earns, so the 20 min tables mix the map effect with faster progression and earlier Brand.

**One frozen market, next 5 min.** This comparison isolates the map. One market is played to minute 10 or 15 on AP1C, frozen, then continued on each map with no purchases:

| Frozen after | Player | AP1C orders · revenue · walkouts | Layout 7 orders · revenue · walkouts |
| ------------ | ------ | -------------------------------- | ------------------------------------ |
| 10 min       | idle   | 63 · $800 · 0                    | 63 · $800 · 0                        |
| 10 min       | active | 77 · $1,431 · 0                  | 82 · $1,586 · 0                      |
| 15 min       | idle   | 76 · $1,469 · 0                  | 77 · $1,413 · 0                      |
| 15 min       | active | 88 · $2,134 · 0                  | 98 · $2,556 · 0                      |

**Reading:**

- **Throughput:** layout 7 serves 22–29 % more orders in 20 min, with no walkouts on either map.
- **Shelves and service:** the shorter supply walks cut the time shoppers wait at empty shelves to about half. Shoppers spend 3 s less per visit at stands and in the queue. They walk 0.3–1.3 s more, because the egg and corn stands sit further west in the market aisle.
- **Checkout:** utilisation is about equal (69–81 %). Queues get slightly longer because more shoppers arrive at the till, peaking at 11 of the 50 slots.
- **Player:**
  - with an active player, the frozen market serves 6–11 % more on layout 7;
  - with an idle player it is the same within one order, because the staffed market is limited by helpers and the till, not by the map;
  - the active player walks less (899 s against 953 s). The automation player walks a little more (91 % against 86 % of the time), because there is more cash to collect and more to buy;
  - time with nothing to do grows by about 25 s over 20 min, and the longest stretch stays at 8 s.
- **Helpers:** walking and idle shares are unchanged. Shorter legs turn into more deliveries, not into idle time.

## 12. Integration interface (`main.ts`, integration developer)

`main.ts` stays with the integration developer. Layout 7 needs only this contract:

1. **One construction.** Every way into a game builds the engine as `new GameEngine(state, { ap1, layout })`, today at `main.ts:77`, with the **same options**:
   - load, import, restore (`save.restore` writes the validated state, then reloads);
   - reset and restart.
2. **Options.**
   - `ap1: false` (Flight) always runs layout 6, and `layout` is ignored.
   - `ap1: true` runs layout 6 by default, the AP1C map the renderer draws.
   - `ap1: true, layout: 7` runs layout 7. This is the only way to activate it (B4). Tests and simulations pass it explicitly.
   - Today's call, `{ ap1: ap1Test }`, therefore gives Flight 6 and the AP1 playtest 6. Existing Flight and AP1 saves load unchanged.
3. **Saves.**
   - `validateSave` keeps the stored version (6 or 7).
   - The constructor converts once if it differs from the engine's layout. The next autosave records the new version.
   - Goods and progress are kept exactly. Helper jobs and walking paths are planned anew on load (section 6).
   - Switching the option back converts back losslessly. Nothing else in `main.ts` needs to know the layout.
4. **Navigation cache.** It is process-wide but keyed by `geometryKey(state)`, which starts with the layout version. Flight and AP1 engines, test runs, and states before and after any purchase never share a graph.

   The old key ignored the egg stand. A Flight graph built before the coop purchase could survive it, so shoppers could walk through the new egg stand. That is fixed for both layouts. The fix changes the Flight simulation slightly (one headless run: 98 → 96 orders), and the static Flight geometry is byte-identical.

5. **Rendering and activation (AP1D-B).** The renderer still draws layout-6 positions (section 5). Layout 7 is activated together with the renderer integration: the renderer reads the `layout.ts` accessors, and `main.ts` adds `layout: 7` to the AP1 call, `{ ap1: ap1Test, layout: ap1Test ? 7 : undefined }` or equivalent. Until then nothing needs to change.
