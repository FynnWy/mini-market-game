# AP1D-A — Layout contract, layout version 7 (proposal)

Status: **proposal for coordinator review.** Nothing in the engine, navigation, renderer or saves reads this layout yet. All shared coordinates stay as they are until the contract is approved (AP1D work sequence, step 1). Baseline: `main` @ `3ff9397e0640ea63d23844c448dce24d037c5453`.

The machine-readable form of everything below is [`tests/sim/compactLayoutProposal.ts`](../tests/sim/compactLayoutProposal.ts). [`tests/layout-contract.test.ts`](../tests/layout-contract.test.ts) checks it:

- routes are measured with the engine's own navigation algorithm;
- every station is reachable at every stage;
- the targets below hold.

## 1. Summary

- **Scope:** layout version 7 applies to the AP1 build only (`features.ap1`). The Flight Edition keeps layout version 6, byte for byte.
- **Starter:** the start is the old shop corner around the entrance, checkout and tomato stand (760 × 340 px plus the checkout snake). The tomato field moves straight south of the entrance. Every adjacent starter leg is at most 3.0 s, and the core loop drops from **8.3 s to 6.2 s**.
- **Growth:** the store grows by six fixed zones. Each one opens with a purchase that already exists:
  - eggs or corn;
  - expansions 1 to 4;
  - the second checkout.

  Closed zones are outdoor lawn, not empty shop floor. Opening a zone adds floor and walls together, plus a back door.

- **Early products:** eggs go from 4.1 s to **1.9 s** and corn from 6.6 s to **1.7 s**.
- **Later products:** every later leg is at most **4.4 s**, down from up to 8.8 s today, and every production chain is shorter than today. Each field sits next to its machine.
- **Unchanged stations:**
  - entrance, cart station, checkout 1 and 2, cashier spots;
  - queue snake, cash piles, tomato stand, back office and vault;
  - drive-through, customer spawn and exit.
- **Unchanged rules:** no new products, costs, prices, demand, staff speeds or level gates. Section 9 lists two rule clarifications and the open decisions.

| Start (starter shop only)          | Eggs and corn (market aisle open)  | All four expansions and the second checkout |
| ---------------------------------- | ---------------------------------- | ------------------------------------------- |
| ![start](ap1d-layout-v7-start.svg) | ![early](ap1d-layout-v7-early.svg) | ![final](ap1d-layout-v7-final.svg)          |

The diagrams are generated from the proposal data (`LAYOUT_REPORT=1 LAYOUT_SVG_DIR=docs npx vitest run tests/layout-contract.test.ts`). The world frame is unchanged: x to the east, y to the south, 1 unit = 1 px at zoom 1, world bounds x −820..2220, y 160..2370.

## 2. Zones (stable IDs)

The zones tile the store. The final store spans x 100–2100 and y 380–1100. The old strip at y 130–380 is not needed any more and stays outdoors. The opening rules reuse existing upgrade levels only.

| Zone ID      | Floor rectangles (x × y)                     | Opens with (existing purchase)                    | Contents                                                                                                           |
| ------------ | -------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `shop`       | 1000–1760 × 760–1100 and 1300–1760 × 580–760 | always                                            | Entrance, tomato stand, checkout 1, queue snake for 31 carts, cash pile, cashier pad, coop pad, expansion pads 1–2 |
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

| Item                         | AP1C          | Layout 7   | Why                                               |
| ---------------------------- | ------------- | ---------- | ------------------------------------------------- |
| Helper hub                   | 1100, 1210    | 1330, 1360 | The tomato field now lies south of the entrance   |
| Trash                        | 620, 1000     | 1430, 1330 | The old spot lies inside the closed market aisle  |
| Helper pad                   | 1100, 1300    | 1330, 1250 | Next to the hub, 2.8 s from the cash pile         |
| Chicken coop pad             | 400, 1190     | 1055, 960  | In the starter shop at the wall it opens (MAP-05) |
| Expansion pad 1 (production) | 1550, 1205    | 1700, 800  | Inside the shop, at the east wall                 |
| Expansion pad 2 (coffee)     | 1950, 1190    | 1075, 815  | Inside the shop, at the north wall                |
| Expansion pad 3 (garden)     | carrot plot 0 | 705, 805   | Inside the market aisle, at the north wall        |
| Expansion pad 4 (dairy)      | milk plot 0   | 705, 620   | Inside the garden hall, at the north wall         |

The remaining pads keep their rules:

- **Unchanged positions:** cashier pad, second checkout pad, drive pads, marketing and accountant pads.
- **Derived positions:**
  - tomato plant, corn farm and all plot pads use the next plot;
  - machine pads sit at machine + (0, 105).

The existing pad titles stay as they are, so no new copy is needed.

`LOCKED_AREAS` (visual fences only) has two entries:

- The egg-yard fence moves around the new egg field.
- The production-lot fence is dropped, because the closed production wing is now the locked area itself.

### Queue space and customer paths

The checkout snake is unchanged. It holds 31 carts, the AP1 maximum (8 start + 2 × 4 expansions + 15 cart levels), on open shop floor:

- slots 0–14 at x 1353–1453, y 763–915;
- slots 15+ at y 611–725, inside the shop's 1300–1760 × 580–760 extension.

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
2. **Navigation.** The cached visibility graph is keyed by the set of open zones, in addition to today's key.
3. **Repair.** Every actor standing inside a new solid moves to the nearest standable point. That point comes from the existing "loading side or player start" logic, generalised to stands and walls. Paths that cross a new solid are planned again. Goods, baskets, money, levels, service progress and order state are never touched.
4. **Never moved.** Established stations never move: a zone that opens only adds floor and walls around itself.

Two consequences of the stand rule:

- **Corn stand:** today it stands, empty, from the very start. In layout 7 it appears when the market aisle opens. Corn cannot be sold before its purchase today either, so economy and demand do not change (decision 9.2).
- **Opening an occupied boundary is safe.** A purchase pad never sits inside a future wall or stand (checked by the contract test). Helpers and the player can stand on closed lawn, and the repair step covers them.

## 5. Single authoritative layout (MAP-03)

Step 2 adds one pure module, `src/game/data/layout.ts`. Its entry point `layoutFor(state)` returns the active layout:

- `version`: 6 for Flight, 7 for AP1;
- `zones` with their open flag, `floor` rectangles, `walls` and `doors`;
- `stations`, `stands` by product, `farms`, `machines` and `pads`;
- `lockedAreas`.

It is memoised by the same topology key as navigation, plus the zone set. For Flight it wraps today's constants (`STORE_WALLS`, `GAME_CONFIG` positions, `products.ts` and `machines.ts` positions), so Flight output is identical.

Consumers then read positions through state-aware accessors instead of static constants. Products and machines keep their AP1C coordinates as the Flight (v6) values. The accessors are:

- `shelfOf(state, product)` and `farmOf(state, product)`, used by `plotPosition`;
- `machinePosition(state, machine)`;
- `station(state, id)`.

| Area                       | Consumers to switch (Step 2, Claude)                                                                                                                                                                                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Navigation and geometry    | `worldSolids`, `Navigation` cache key, `standSpots`, `plotPosition`                                                                                                                                                                                                                     |
| Engine                     | `GameEngine` (interactions, trash, machine loading side), `CustomerSystem`, `CheckoutSystem`, `WorkerSystem`, `CashCollectionSystem` (unchanged points), `BusinessInsights`, `purchasePads.ts`, `migrateLayout`, `SaveSystem`                                                           |
| Headless bot               | `tests/sim/marketBot.ts`: targets come from the layout. The policy and its decisions stay unchanged.                                                                                                                                                                                    |
| Renderer (AP1D-B, ChatGPT) | `WorldRenderer` (walls, store bounds, service door, checkout, entrance, cart station, trash), `StoreDisplays` (stands, plots, machines; build state through the same `shelfBuilt`), `PurchasePadDisplays`, `Hud` (trash). They all read `layoutFor(state)`: no second coordinate table. |

## 6. Save migration (MAP-04)

- **AP1 saves (`<saveKey>.ap1`):**
  - AP1 saves record `layoutVersion: 7`.
  - Loading an AP1 save with layout version 6 runs a targeted v6 → v7 migration exactly once, so a save never passes through two migrations.
  - `validateSave` learns the expected version from the build mode.
- **What the migration keeps:**
  - money, vault, cash piles, goods and shelf stock;
  - upgrades and levels, XP, orders and career;
  - department and service state, drive-through orders and security outcomes.

  Plot and machine state is keyed by index and id, not by position, so it carries over unchanged.

- **What the migration moves.** Only actors whose position became illegal or whose target moved:
  - **Player:** stays unless inside a solid or outside the bounds, else moves to player start.
  - **Customers** at the tomato stand, in the queue, at a checkout or walking in or out: unchanged, because those stations did not move.
  - **Customers waiting at a moved stand:** placed in that stand's new pockets, with their state and service progress kept.
  - **Helpers:** keep their carried goods and job. They are planned again from their position, or from the new hub if that position became illegal.
  - **Thief and police:** planned again, as today.
- **Flight saves:** stay on layout version 6. The Flight build never reads `.ap1` saves, and the AP1 build never writes the Flight key (the existing isolation).
- **Tests (Step 2):**
  - each stage saved and restored;
  - a save mid-service at the tomato stand;
  - a save mid-delivery with a helper carrying goods;
  - a save with a full checkout snake;
  - a save while a customer waits at a moved stand;
  - an expansion bought while an actor stands on the boundary;
  - no phantom purchase after the restore (pads re-arm only after stepping off, as today);
  - the Flight save round trip unchanged.

## 7. Route measurements (MAP-01, MAP-06)

**Method.** Every leg is a walkable route through the navigation visibility graph:

- **Solids:** walls, stands, counters, machines, the trash and the office.
- **Router check:** the proposal router reproduces the engine's `walkRoute` on today's geometry exactly (test "matches the engine navigation").
- **Endpoints:**
  - Stand and machine legs end on the nearer long side within the 70 px reach.
  - Field legs end at the field's stand spot (plot 0, y − 35).
  - Pads are measured to their centre.
- **Speeds:**
  - player 235 px/s, no sprint;
  - shoppers 110 px/s with the vault restriction;
  - helpers 140 px/s.

AP1C is today's AP1 build at the same stage.

### Starter (player)

| Leg                             | AP1C (s) | Layout 7 (s) |
| ------------------------------- | -------: | -----------: |
| tomato field → tomato stand     |      2.3 |          1.3 |
| tomato stand → checkout 1       |      1.7 |          1.7 |
| checkout 1 → cash pile          |      0.6 |          0.6 |
| cash pile → tomato field        |      3.7 |          2.6 |
| cash pile → tomato plant pad    |      4.2 |          3.0 |
| cash pile → cashier pad         |      0.5 |          0.5 |
| cash pile → helper pad          |      2.7 |          2.8 |
| cash pile → chicken coop pad    |      5.1 |          2.3 |
| cash pile → first expansion pad |      3.5 |          1.0 |

Core loop (field → stand → checkout → cash → field): **8.3 s → 6.2 s**.

### Shoppers and helpers in the starter shop

| Leg                                  | AP1C (s) | Layout 7 (s) |
| ------------------------------------ | -------: | -----------: |
| shopper: entrance → tomato stand     |      1.5 |          1.5 |
| shopper: tomato stand → queue        |      2.4 |          2.4 |
| shopper: checkout → entrance         |      3.6 |          3.6 |
| helper: hub → tomato field           |      2.5 |          1.8 |
| helper: tomato field → stocking spot |      3.8 |          2.2 |

Shopper legs are identical because the shop, its waypoints and the snake did not move. The compact start does not lengthen service or shopping.

### Production families, at the stage where they open

| Leg                                 | AP1C (s) | Layout 7 (s) |
| ----------------------------------- | -------: | -----------: |
| egg field → egg stand               |      4.1 |          1.9 |
| corn field → corn stand             |      6.6 |          1.7 |
| tomato field → paste machine        |      3.4 |          2.2 |
| paste machine → paste stand         |      4.1 |          2.5 |
| coffee field → coffee bean stand    |      8.5 |          4.3 |
| coffee field → grinder              |      7.3 |          1.5 |
| grinder → coffee bag stand          |      7.9 |          3.8 |
| strawberry field → strawberry stand |      8.8 |          3.7 |
| strawberry field → jam kettle       |      5.4 |          0.7 |
| jam kettle → jam stand              |      6.6 |          3.5 |
| corn field → grill                  |      7.0 |          1.4 |
| grill → grilled corn stand          |      7.6 |          4.2 |
| wheat field → wheat stand           |      7.9 |          3.4 |
| wheat field → oven                  |      5.2 |          0.9 |
| oven → bread stand                  |      7.2 |          3.2 |
| carrot field → carrot stand         |      6.0 |          4.4 |
| carrot field → juice press          |      4.7 |          0.9 |
| juice press → carrot juice stand    |      6.8 |          4.2 |
| milk field → milk stand             |      5.4 |          3.8 |
| milk field → dairy                  |      3.5 |          2.4 |
| dairy → cheese stand                |      4.0 |          4.3 |

**Other routes (start → all open):**

| Route                        | AP1C start (s) |                    Layout 7 start (s) | AP1C all open (s) | Layout 7 all open (s) |
| ---------------------------- | -------------: | ------------------------------------: | ----------------: | --------------------: |
| accountant pad → cash pile   |            8.0 | 8.3 (outdoors until the garden opens) |               8.0 |                   8.0 |
| cash pile → drive cash       |            7.0 |                                   7.1 |               7.0 |                   7.1 |
| cash pile → second cash pile |              — |                                     — |               1.4 |                   1.4 |

**Why later legs stop at about 4 s.** All production must sit south of the store: the world ends 220 px north of it, too little for a field, and the office fills the west. The 15 stands need three rows. Six stands are therefore at least 590 px (2.5 s) from the south wall before any outdoor walk. The layout puts the last expansion (dairy, two stands) in that deep row and keeps each field next to its machine, so the field → machine step is short and the remaining leg reaches 3–4.4 s.

**Contract test targets:**

- every starter leg ≤ 3.0 s, with a shorter core loop;
- eggs and corn ≤ 2.5 s;
- every later leg ≤ 4.6 s, with every production chain shorter than in AP1C;
- shopper and helper starter legs no longer than today;
- every station, pad, stand, machine side and field reachable at every stage;
- the queue snake and shopper pockets on open floor;
- no purchase pad overlapping a harvest, stocking, checkout, cash or trash spot (no phantom purchases).

## 8. Step 2 — implementation after approval

1. **Shared geometry:**
   - add `layout.ts` (section 5) and switch the engine, navigation, pads and bot consumers;
   - keep Flight on v6 constants and add a Flight geometry snapshot test.
2. **Saves:** AP1 layout version 7, targeted migration and the save tests in section 6.
3. **Transition repair** for stands and walls, with tests:
   - first and later expansion;
   - occupied boundary;
   - mid-service and mid-delivery.
4. **Engine-based tests:**
   - move the route measurements onto the engine (`walkRoute`) and keep this file's targets;
   - reachability of all stations, customer and helper routes per stage.
5. **Simulation (MAP-06):**
   - a 15–20 min headless AP1 sim, AP1C vs layout 7, with the same demand and price parameters, starting state and bot policy;
   - report checkout and stand busy, queues, walkouts, route failures, production and transport limits, and idle time.
   - Any bot change is limited to reading targets from the layout and will be documented.
6. **No changes** to rendering, UI, CSS, `main.ts` or `GameRuntime.ts`. AP1D-B renders from `layoutFor(state)` after the A merge.

## 9. Decisions for the coordinator

1. **The production wing also opens with the second checkout.** Checkout 2 sits in the production wing. In normal play, expansion 1 (level 3) always comes long before the second checkout (level 20). The OR rule makes sure checkout 2 never stands on lawn, without adding a gate. The alternative, a new requirement "second checkout needs expansion ≥ 1", would be a new gate and is not proposed.
2. **Stands appear with their zone.** The corn stand, today visible and empty from the start, appears when the market aisle opens. No other stand changes timing, because zones open exactly at today's area levels.
3. **Chicken coop pad inside the starter shop.** The coop pad moves into the starter shop at the market wall, and buying it opens the aisle. The corn farm pad stays on corn plot 0 (outdoors). Corn still shows only after the coop, as today.
4. **Expansion pads move indoors**, to the wall of the zone they open. Titles stay ("Production department", "Coffee corner", "Carrot garden", "Dairy meadow"). Renaming them to the zone names would be a copy change for AP1D-B.
5. **No new unlock costs, prices, gates, products, floors or parking.** The store's final footprint shrinks from 2000 × 970 to 2000 × 720 px. The strip north of the store stays lawn.
6. **The office is reached outdoors until the garden opens** (accountant 8.0 → 8.3 s).

## 10. Late Brand risk (reported separately)

The compact layout mainly speeds up the mid and late game: later production chains (field → stand plus field → machine → stand) get 20–65 % shorter, while shopping and service times stay the same. That can raise revenue after about 30–60 min, and with it the known AP2 risk that Brand becomes affordable or dominant too late or too strongly.

AP1D does not change Brand, prices, demand or staff to compensate. Step 2's 15–20 min simulation will report revenue and cash flow per minute against AP1C, and a separate 60 min run will show the effect on the Brand timing. The decision stays with AP2.
