# AP4A — Compact Supermarket & Central Supply: Development Contract

Status: **draft for coordinator review** (2026-12-09). No production code changes. Basis: main
`8f5c984` (AP3C integrated revision 2 with #26/#30, roadmap #31). Binding inputs:
`docs/AP4_COMPACT_LOGISTICS.md` (LOG-01..03, MAP-07..09, SAVE-01, UX-01), `docs/ROADMAP.md`,
`docs/AP3C_GROWING_DEMAND.md`.

**Update (AP4B):** the coordinator released this contract with D1 = B, D2 = money credit, D3 =
`shelf`, and D4 as provisional values. The engine implementation, its refinements of §6 and §8,
and the results against §9 are in `docs/AP4B_ENGINE.md` and `docs/ap4b-measurements.md`.

This contract proposes two layouts, recommends one, and fixes the data, rules, migration,
interfaces and acceptance tests that AP4B (engine) and AP4C (rendering) build on. Every figure
below comes from the measurement tools added with it (§11) and can be regenerated.

## 0. Summary

|                                                       |      Today (AP3C, layout 7) |  A: front lot, layout-7 hall | **B: compact hall (recommended)** |
| ----------------------------------------------------- | --------------------------: | ---------------------------: | --------------------------------: |
| Late visit walking, mean / median / p90 (4-h market)  |        32.1 / 31.7 / 40.3 s | 24.4 / 23.8 / 32.8 s (−24 %) |  **19.0 / 18.9 / 23.9 s (−41 %)** |
| Late visit, whole (with the traced waits)             |                      39.9 s |                       32.2 s |                        **26.8 s** |
| 1-h market orders/min, same 31 bays (lot-bound today) |                        40.3 |                 48.6 (+21 %) |    **50.8 (+26 %, demand-bound)** |
| Staff leg supply → stand, sales-weighted (4 h)        | 844 units (3.6 s) + feeding |                  503 (2.1 s) |                   **500 (2.1 s)** |
| Start loop: tomato → stand → lane-1 cashier → tomato  |                       5.9 s |                        5.3 s |                         **6.0 s** |
| Hall                                                  |                  2000 × 720 |                   2000 × 720 |                    **1760 × 720** |

Customer speeds, the economy, the 50-visitor cap and the AP3C checkout are unchanged in all
rows: the gains come from geometry alone.

- **Layout B**: a broad ground lot in front of the store, carts at the doors, exits behind
  the lanes, and a compact department block. Each department's stands sit side by side. A
  coffee and dairy wall runs along the back above the checkout snake. Receiving runs along the
  back wall, starts as a small bay and grows with the market wing. **A** keeps the layout-7
  hall and puts a store room in its middle. It is the low-risk fallback.
- **Supply**: all 15 products are delivered finished to finite pallets, one pallet per product.
  The pallets refill continuously from one shared delivery stream that is bounded by capacity.
  The player and the existing helpers carry real goods from pallet to stand. Fields,
  processors and processor feeding are removed; the bake station stays as presentation only.
- **Upgrades**: nothing new. Product unlocks keep their ids and prices. `shelf` also sets
  pallet size, `machineSpeed` becomes the delivery rate, and the helper trio becomes the
  logistics staff. Farm and processor levels above an unlock are credited at their price.
- **Saves**: a separate `ap4-test` build mode with its own save key, layout 8 and economy
  `ap4`. An AP2 market comes in only by explicit import of a copy. Flight, AP1 and AP2 stay
  untouched.

## 1. Inventory: what depends on fields, processors and helpers

| Area                  | Consumers (src)                                                                                                                                                                                                                                              | AP4 treatment                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Farm state and growth | `types.ts` (`farms`, `FarmState`), `FarmingSystem`, `products.ts` (`plotCount`, `plotPosition`, plot upgrades), `layout.ts` (`COMPACT_FARMS`, `plotAt`), `walkThroughCrops.ts`, `InventorySystem` (harvest), `GameEngine` (walk harvest), `BusinessInsights` | Not run in AP4 (feature off). State kept only for import (§7).                              |
| Processors            | `machines.ts`, `MachineSystem`, `layout.ts` (`machinePosition`, `machineLoadingSpot`, `MACHINE_HALF`), `career.ts` (`machinePolicies`, `batchModes`), `validateCareer`, `BusinessPanels` (Machines tab), `StoreDisplays`                                     | Not run in AP4. Policies stay in the save (ignored). Machines tab hidden in AP4 (UI, AP4C). |
| Helpers               | `WorkerSystem` (tasks harvest/supply/collect/stock), `types.ts` (`workers`), `helperCapacity`, `helperSpeed`, `Navigation`, `SecuritySystem`, `UpgradeSystem` (hiring), `BusinessPanels`                                                                     | Reused: tasks become pick/stock/return (§5).                                                |
| Upgrades              | `upgrades.ts`: 8 plot ids, 7 processor ids, `machineSpeed`, `helpers`, `helperCapacity`, `helperSpeed`, `inventory`, `shelf`; categories `farms`/`machines`/`staff`/`store`                                                                                  | Mapping in §6.                                                                              |
| Unlocks               | `products.ts` (`unlockUpgrade`, `area`, `buildOnPurchase`, `unlockedProducts`), `shelfBuilt`, `layout.ts` (`shelfZone`, zones)                                                                                                                               | Same purchases list a product (§6).                                                         |
| Goals and hints       | `laterGoals.ts` (`made-here`, next steps with `manage: 'Farms'/'Machines'` and processor pads), `career.ts` (first-step hints `tomatoPlots`, `eggPlots`, `helpers`, `pasteMachine`; "harvest helper" texts)                                                  | Same predicates. New texts, unlock pads and targets (§6.3).                                 |
| Purchase pads         | `purchasePads.ts`: `tomatoPlant`, `chickenCoop`, `cornFarm`, `cornPlot`, `coffeePlant`, `strawberryBed`, `carrotBed`, `wheatField`, `dairyCow`, 7 processor pads, `helper`; positions in the future lot (helper pad, trash, helper hub)                      | Moved or retired (§6.3).                                                                    |
| Layout and navigation | `layout.ts` (layout 7 zones, doors, solids, west lot, deck, `trashPosition`), `Navigation` (graph cache key)                                                                                                                                                 | New layout version 8 (§2, §8).                                                              |
| Saves                 | `SaveSystem` (versions 2/3, economy check, farms/machines/workers validation, backup/recovery), `migrateLayout`, `main.ts` (modes and keys)                                                                                                                  | §7.                                                                                         |
| Renderer              | `WorldRenderer`, `StoreDisplays` (farms, machines, stands), `PurchasePadDisplays`, `GameRuntime`                                                                                                                                                             | AP4C draws layout 8 from §8.                                                                |
| Tests                 | 27 to 33 files touch farms, machines, helpers or plot and processor ids                                                                                                                                                                                      | Untouched for flight/AP2. AP4 gets its own suites.                                          |

## 2. Layout variants

Units are world units, as in `src/game/data/layout.ts`. Stands are the engine's 156 × 88 solids,
face south, and have their shopper pocket at y + 75 and their staff spot at y + 65. Drawings
(generated from the measured data): `docs/ap4a-layout-a.svg`, `docs/ap4a-layout-b.svg`.

### 2.1 Shared by A and B: outside, checkout, office, drive-through

- **Lot (MAP-07)**: one ground lot in front of the store, x 600–1880, y 1160–1510. It has 4
  modules, each two rows of 7 bays (100 × 50 per car) facing a 120-wide aisle; rows of
  neighbouring modules stand back to back. That gives 56 places, of which 50 are used. Bays
  are numbered by their walk to the carts: bay 0 is the nearest. The engine fills the lowest
  free bay, so the lot fills from the doors outwards. Only bays below `cartCapacity`
  (8 + 3 × expansion + carts, at most 50) exist, so **the lot grows in width with the store**.
  There is no deck and no hidden bay. The bays sit inside world bounds, off every solid and
  away from the drive-through (window at y 2390). This is checked by test.
- **Sidewalk**: y 1110–1160 along the front. Each aisle meets it at its _aisle head_.
- **Carts**: the corral is at (1230, 1135), right by the entrance on the sidewalk. Carts are
  returned at the aisle heads, which lie on the way back, so there is no detour or backtrack
  to a cart station.
- **Doors** (front wall y 1100): entrance x 1000–1200. Exit west x 1260–1340, behind lanes 1
  and 4. Exit east x 1810–1870, behind lanes 2 and 3, opening with the east wing.
- **Kept as is**: the four checkout lanes and the snake (`CHECKOUT_LANES`, queue slots), the
  cash points (1590, 1015) and (1920, 1015), the drive-through and its road. Customer and
  checkout rules are unchanged.
- **Moved out of the lot**: helper pad (1330, 1250), trash (1430, 1330) and helper hub
  (1330, 1360). They go to the receiving room (§6.3).
- **Removed**: farm plots, coops and fields, the 7 processors with their pads, the AP3C west
  lot and its deck, and the promenade spawn and cart station.

Customer route (both variants): curb of the bay → aisle head → corral (cart) → entrance →
first step inside → stands → lane → exit apron → exit → sidewalk → aisle head (cart return) →
curb. ENTERING and LEAVING keep the AP3C 3× pace (330 units/s); inside, 110 units/s. A
shopper appears at the curb of the bay assigned on arrival and leaves from it, so the car,
the visit and the bay stay one identity (AP3C §15).

### 2.2 Variant A: front lot, layout-7 hall, central store room

- Hall, walls, zones and doors are as in layout 7 (x 100–2100, y 380–1100); the office is
  unchanged.
- **Store room** (staff only): x 1000–1300, y 580–760. Doors: south (x 1110–1190), north and
  west (y 630–710). It holds 15 pallet places on a 55 grid from (1040, 615). The room joins the
  start zone (in layout 7 this rect belonged to the coffee zone).
- **Stands**: as `COMPACT_SHELVES`, except that coffee bags move to (1440, 460), jam to
  (1730, 460) and strawberry to (1960, 460), because the room covers their old places.
- Pallet places: tomato (1150, 725), egg (1205, 725), corn (1095, 725), paste (1260, 725),
  coffee (1150, 615), coffee bags (1205, 615), carrot (1040, 670), milk (1040, 615),
  cheese (1205, 670), grilled corn (1095, 615), strawberry (1260, 670), jam (1260, 615),
  wheat (1150, 670), bread (1040, 725), carrot juice (1095, 670).
- Weak points: the room in the middle blocks a shopper passage (+1 s of stand walking against
  today). The west wing (x 100–400) keeps three stands far from the doors. The late walking
  gain of −24 % sits just under the ≥25 % target.

### 2.3 Variant B (recommended): compact hall, back receiving

- **Hall**: x 340–2100, y 380–1100. That is layout 7 less 240 units of the west wing.
  **The office moves east with the west wall** (+240 in x: bounds x −540–260, entrance
  (260, 640), service door x 340, y 580–700). The walk from the service door to every office
  station stays exactly as today.
- **Receiving room** (staff only): x 340–1320, y 380–520 along the back wall.
  - Racks are a real solid at x 350–1310, y 390–425.
  - There are 15 rack places, 60 apart (x 440..1280); staff pick at y 455.
  - Doors on y 520 sit at the head of every aisle: x 560–640, 800–880, 1040–1120 and
    1240–1310.
  - The delivery dock is drawn on the north wall at x 1040–1160. It is a closed roller door:
    a wall for collision, presentation only.
  - **Start bay**: the room east of x 1000 (5 rack places). The west part opens with the
    market wing.
- **Stands** (centre x, y):

  | Row           | x 480                           | x 720 | x 960        | x 1200             |
  | ------------- | ------------------------------- | ----- | ------------ | ------------------ |
  | front, y 960  | grilled corn                    | corn  | egg          | tomato paste       |
  | middle, y 780 | **bake station** (presentation) | wheat | bread        | **tomato** (start) |
  | back, y 600   | strawberry                      | jam   | carrot juice | carrot             |

  Back wall, y 460, above the snake: coffee 1430, coffee bags 1610, milk 1790, cheese 1970.

  Every department sits together: tomato and paste in column 1200, corn and grilled corn,
  bakery counter (station, wheat, bread), berry pair, garden pair, coffee pair and the chilled
  dairy pair. The arrangement was chosen by searching every department-coherent placement on
  the traced four-hour baskets (§11). The start products sit by the entrance. Tomato sits in
  the middle row so the start loop stays as short as today. Swapping it with paste changes
  late walking by 0.06 s.

- **Rack places**: tomato 1280, paste 1040, coffee bags 1220, milk 1160, coffee 1100 (start
  bay); carrot 980, cheese 920, bread 860, egg 800, carrot juice 740, jam 680, wheat 620,
  corn 560, strawberry 500, grilled corn 440. The order minimises the sales-weighted
  pick → stand walk.
- **Zones** open with the same purchases as layout 7's, so no zone gets a price of its own:

  | Zone         | Rects                                             | Opens with                                   | Contents                                                                                           |
  | ------------ | ------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
  | shop (start) | x 1000–1760 × y 580–1100; x 1000–1320 × y 380–580 | always                                       | entrance, exit west, lane 1 and snake, tomato (paste, carrot as listed), start bay                 |
  | market       | x 340–1000 × y 380–1100                           | egg or corn bought (as layout 7)             | egg, corn, grilled corn, bakery counter, berry and garden places, receiving west part, office door |
  | east wing    | x 1760–2100 × y 580–1100                          | expansion 1 or second checkout (as layout 7) | lanes 2 and 3, exit east                                                                           |
  | back wall    | x 1320–2100 × y 380–580                           | expansion 2 (as layout 7's coffee zone)      | coffee, coffee bags, milk, cheese                                                                  |

  Expansions 3 and 4 open no floor in B. They list their products as today (area 3 and 4)
  and add bays. Stand places of products not yet listed show as empty display bases.

- Trade-offs: the office moves; the hall is 240 units shorter. The back-wall row is the
  longest staff leg (cheese 1070 units, 4.6 s). The start leg pick → tomato is 468 units
  (2.0 s), against 329 for the first tomato plot today, but no harvesting is needed.

### 2.4 Fit and camera

Both lots stay inside the world (x −820–2220, y 160–2370) and on free ground; the camera
stays as it is (zoom 1.75, follows the player). On a phone, the lot shows up when the player
walks out. The walk to the drive-through crosses the lot, which has no solids: it is as long
as today. In B the west part of the world (x −820 to −540) is empty lawn; bounds stay
unchanged for now.

### 2.5 Why B

B does better than A on every customer segment and on staff legs, has a smaller and fuller
hall, and puts the departments together. Its costs are moving the office and drawing a new
interior; A needs fewer renderer changes but misses the walking target. Recommendation:
**B**, with A as the fallback if moving the office is not approved.

## 3. Measured walkable routes

**Method.** Each frozen AP3C market (`tests/fixtures/ap4a`: 20-min, 60-min and 4-h
progression saves) runs for 1 min of warm-up and a 4-min window with the AP3C bot. Purchases
are off; the policy is automation (and active for 20 min). For every visit that starts in
the window, the tracer records each segment's time and distance and where it changed
segment. The replay then walks the same visits (same bay, stands and pocket offsets, lane,
waits, service, line and paying times) on each layout. It uses the engine's routing rule; the
test checks the router against `walkRoute` on layout 7 to 1e-6. Checkout lane approaches
are kept as traced. Throughput uses Little's law: lot capacity = 60 × bays / visit, and
orders = min(capacity, cars offered).

**Baseline (4-h market, 289 full visits).** 76.8 orders/min traced; 79.3 cars/min offered;
47.8 of 50 bays in use.

| approach | entry | stand travel | stand wait | service | to checkout | line |  pay | exit store | cart return | to car |
| -------: | ----: | -----------: | ---------: | ------: | ----------: | ---: | ---: | ---------: | ----------: | -----: |
|     4.90 |  1.60 |         8.88 |       0.10 |    4.01 |        8.69 | 2.93 | 0.76 |       2.08 |        0.72 | 5.25 s |

Walking is 32.1 s mean (median 31.7, p90 40.3) of a 39.9-s visit. The roadmap's ~31 s
counted unfinished visits too. 14.6 s of every visit is the walk between the west lot and
the first step inside, and back: 6.5 s in along the promenade and past the cart station,
8.0 s out the same way.

**Replay (seconds).** Walking is split into arrival / stands / checkout / departure.

| Market       | Layout | arrival | stands | checkout | departure | walking mean / median / p90 | visit mean / median / p90 | lot cap /min | orders /min | bays used |
| ------------ | ------ | ------: | -----: | -------: | --------: | --------------------------: | ------------------------: | -----------: | ----------: | --------: |
| 4 h          | L7     |    6.52 |   8.86 |     8.69 |      8.03 |          32.1 / 31.7 / 40.3 |        39.9 / 39.9 / 50.0 |         75.2 |        75.2 |      50.0 |
|              | A      |    2.81 |   9.87 |     8.78 |      2.96 |          24.4 / 23.8 / 32.8 |        32.2 / 31.9 / 42.1 |         93.1 |        79.3 |      42.6 |
|              | **B**  |    2.08 |   7.19 |     6.74 |      2.96 |      **19.0 / 18.9 / 23.9** |    **26.8 / 26.7 / 32.8** |        112.0 |        79.3 |      35.4 |
| 1 h          | L7     |    6.52 |   8.01 |     8.13 |      7.76 |          30.4 / 29.7 / 37.3 |        46.2 / 44.4 / 60.5 |         40.3 |        40.3 |      31.0 |
|              | A      |    2.47 |   9.01 |     8.27 |      2.75 |          22.5 / 21.7 / 29.0 |        38.3 / 36.4 / 55.1 |         48.6 |        48.6 |      31.0 |
|              | **B**  |    1.74 |   6.81 |     6.62 |      2.75 |      **17.9 / 17.9 / 23.1** |        33.7 / 32.6 / 47.6 |         55.2 |        50.8 |      28.5 |
| 20 min       | L7     |    6.52 |   7.04 |     6.77 |      7.18 |          27.5 / 26.5 / 35.7 |        46.0 / 44.0 / 63.8 |         31.3 |        31.3 |      24.0 |
| (automation) | A      |    2.35 |   8.10 |     6.97 |      1.87 |          19.3 / 18.7 / 26.5 |        37.8 / 35.5 / 56.0 |         38.1 |        32.5 |      20.5 |
|              | **B**  |    1.62 |   5.57 |     5.79 |      1.87 |      **14.9 / 15.2 / 20.7** |        33.4 / 33.2 / 48.9 |         43.2 |        32.5 |      18.1 |

Against the 31-s reference, B walks 19.0 s per late visit (−39 %; −41 % against 32.1). The
tail falls as much as the mean, because the long promenade walk is gone. Throughput:

- **4-h market**: demand-bound. L7 can serve 75.2/min of the 79.3 offered, so the cars it
  missed (28 in 4 min) would all be served: +5 %, using 35 instead of 50 bays.
- **1-h market**: lot-bound today, so a shorter visit turns directly into orders. L7 gets
  40.3/min, A 48.6/min (+21 %) and B 50.8/min (+26 %, capped by the cars offered). Against
  the traced 43.8 orders/min, B's gain is +16 %.

The cap stays 50 throughout.

**Staff legs** (supply point → stand staff spot, world units; player 235 units/s; helpers by
`helperSpeed`). L7 adds a second leg for each processed product (field → processor), plus
walking over the plots while harvesting.

|                                               | mean | sales-weighted (4 h) |           max |
| --------------------------------------------- | ---: | -------------------: | ------------: |
| L7 (supply = middle plot or processor output) |  883 |          844 (3.6 s) |          1237 |
| A                                             |  579 |          503 (2.1 s) |           945 |
| B                                             |  530 |          500 (2.1 s) | 1070 (cheese) |

**Helper load today.**

| Market | Helpers | Walking | Idle | Walked per item stocked |
| ------ | ------: | ------: | ---: | ----------------------: |
| 20 min |       3 |    91 % |  2 % |               433 units |
| 1 h    |       6 |    91 % |  2 % |               560 units |
| 4 h    |      17 |    51 % | 44 % |               612 units |

In 4 h, one helper delivery averages 4.2 items (it is bounded by free stand space) and
2600 units of walking with harvesting and feeding. In B, a pick → stand → pick round trip
averages about 1000 units, so the same deliveries take about 60 % less helper walking. The
20-min active run has the player walking 86 % of the time and stocking 106 of 471 items.

**Start loop** (player: tomato supply → stand → lane-1 cashier → back): L7 329 + 404 + 665
units = 5.9 s; A 324 + 404 + 510 = 5.3 s; B 468 + 414 + 528 = 6.0 s. The start legs of B
(tomato 2.0 s, paste 2.0 s, egg 2.8 s, corn 2.8 s) are all within the 1–3 s target. Picking
from a pallet needs no harvesting and no waiting for crops.

## 4. Supply model (LOG-01, LOG-02)

### 4.1 State

For each listed product p, the save holds:

- `stock[p]`: an integer, ≥ 0, real goods on the pallet.
- `refill[p]`: a fraction in [0, 1), delivery progress.
- `capacity(p) = 2 × shelfCapacity(p)`: the existing stand capacity, so one pallet fills its
  stand twice. Start: 24; 4-h market: 112.

Workers' reservations stay in worker data, as today.

### 4.2 Delivery

One shared stream:

```
R = 24 × listedProducts × (1 + 0.1 × machineSpeed)   items per minute
```

Each 50-ms step adds `R × dt` and shares it among the products below capacity in proportion
to their gap (`capacity − stock`). Each product's fraction accumulates in `refill[p]`; whole
items move into `stock[p]`. Full pallets take nothing, and the share goes to the others.
Delivery runs on game time only, so it stops in safe pause and offline. Stock is never
created anywhere else.

- **Bounded**: a product can never hold more than its capacity from delivery. The stream is
  finite, so a market that outgrows it runs short visibly (empty pallet, then stand wait and,
  if it lasts, walkouts) until the player buys delivery rate.
- **No permanent waits at sensible levels**:

  | Market                               | Sold /min | R at the save's levels | Ratio | R at `machineSpeed` 0 |             Ratio |
  | ------------------------------------ | --------: | ---------------------: | ----: | --------------------: | ----------------: |
  | 20 min (11 listed, `machineSpeed` 2) |       111 |                    317 |  2.9× |                   264 |              2.4× |
  | 1 h (15 listed, `machineSpeed` 6)    |       208 |                    576 |  2.8× |                   360 |              1.7× |
  | 4 h (15 listed, `machineSpeed` 20)   |       444 |                   1080 |  2.4× |                   360 | **0.81× (short)** |

  Early markets never wait for goods. Late markets need delivery-rate levels: four hours
  without any falls short by 19 %, and +30 % headroom needs `machineSpeed` 7. Today's
  fields and processors produce 2.6–6.7× what sells, so the binding limit was helper
  transport. It stays a real investment (§5).

- **The start** lists tomato only: 24/min with a 24-item pallet. That covers the first
  minutes' sales: 8 bays, single-stand visits of 1–2 items.
- **Rushes** draw the pallets down, and capacity (`shelf`) buffers them.

### 4.3 All 15 products direct

All 15 products are delivered finished, under their existing ids, prices, stands, departments
and curves. Nothing in the economy needs a production chain:

- department output, quality, sellers and speed act at the stand;
- checkout and booking act on sold items;
- processed goods keep their higher prices.

The value the processors used to add came from selling dearer goods, not from feeding them,
and it stays. The **bake station** in B is a real solid next to the bakery counter, drawn as
an oven with no state. Optional ambient animation is allowed when bread stock rises, and it
never changes stock. No cartons, supplier menus, paid waiting or new currency.

### 4.4 Missed demand

The AP3C reasons stay distinct:

- `parking`: lot full;
- `stands`: no open stand for the visitor.

An empty pallet shows as stand waiting and walkouts at that product. `DemandMonitor` already
has a `supply` stage, which in AP4 reads the shortest pallet coverage (stock ÷ sales rate).

## 5. Staff logic

- **Player.** Standing within 40 units of a rack place takes that product, up to free
  inventory and the stock there. Only the nearest place counts, since places are 60 apart.
  This works like walk-through harvesting today. Placing on stands is unchanged. Walking
  back over the product's own place returns carried items to the pallet; they may exceed
  capacity, and refill pauses. This replaces the trash, which moves into the room as the
  return point, so nothing is discarded.
- **Workers** (the existing helpers; count, carry and speed upgrades unchanged). The
  `WorkerSystem` tasks become:
  - `pick`: walk to a rack place and take items. The quantity is
    min(carry, stock − reserved, the target stand's free space − reserved).
  - `stock`: walk to the stand and place items, as today.
  - `return`: put leftovers back on the pallet.

  The assignment reserves stand space _and_ pallet stock, so two workers or a worker and a
  player plan the same goods only once. Goods leave the pallet when the worker arrives. If
  less is there, the worker takes what is there or re-plans. If the stand filled meanwhile,
  the worker places what fits and returns the rest. Harvest, supply and collect, and their
  machine targets, are dropped. Idle workers wait in the receiving room (the hub moves
  there). With no free stand space, workers stay idle and never hold goods.

- **Load.** Fewer and shorter trips. From the measured legs, B's 4-h market needs about 5–7
  busy workers where 17 are hired today. Worker count, carry and speed stay useful while
  supply is short or demand grows. Calibrating prices or limits waits for AP4E (curves
  unchanged in the first comparison).
- **Active play.** Before the first hire the player carries everything. After it, carrying
  remains a real speed-up when the stream outruns the workers, as at the 20-min market, where
  helpers walk 91 % of their time today.

## 6. Upgrades and unlocks (LOG-03)

### 6.1 Mapping (no new upgrade ids)

| Function        | Upgrade (id)                                                                                                                                                                                                   | In AP4                                                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Product unlocks | `eggPlots`, `corn`, `strawberryBeds`, `wheatPlots`, `pasteMachine`, `coffeeMachine`, `grillMachine`, `jamKettle`, `breadOven`, `juicePress`, `dairyMachine`; free with expansion: tomato, coffee, carrot, milk | **Level 1 lists the product** (same price, same requirements and area). Further levels are not sold.                                             |
| Pallet capacity | `shelf`                                                                                                                                                                                                        | Unchanged levels and prices: stands _and_ pallets (`capacity = 2 × stand`).                                                                      |
| Delivery rate   | `machineSpeed`                                                                                                                                                                                                 | Same levels, prices and requirements, new meaning: R × (1 + 0.1 L); 20 levels, up to 3× at L 20. Listed under _Store_ in AP4 (today _Machines_). |
| Logistics staff | `helpers`, `helperCapacity`, `helperSpeed`                                                                                                                                                                     | Unchanged: workers, carry, speed.                                                                                                                |
| Player          | `inventory`, `sprint`                                                                                                                                                                                          | Unchanged.                                                                                                                                       |
| Retired in AP4  | `tomatoPlots`, `cornPlots`, `coffeePlots`, `carrotPlots`, `cowPlots`; levels ≥ 2 of the plot and processor unlock ids                                                                                          | Not sold. Bought levels are credited (§7.3).                                                                                                     |
| Departments     | quality, sellers, speed per department                                                                                                                                                                         | **Exactly three per department**, unchanged; four regular sellers, grandfathered staff kept.                                                     |

**Minimal reuse vs new upgrades.** Two new ids, `storeCapacity` and `deliveryRate`, would add
two management entries and orphan `shelf` and `machineSpeed` in AP4; their behaviour would be
the same as the reuse above. Reuse keeps the menus as they are, the levels players already
bought, and the cost curves; only two descriptions change. Recommended: reuse.

**Cost/benefit, unchanged prices.**

- `machineSpeed`: +10 % delivery per level. It is needed from about the 2–3-h market, and
  becomes worthless once delivery exceeds demand plus headroom (visible as full pallets).
- `shelf`: +2 pallet items and +1 stand row per level. It buffers rushes and lets a carrier
  take bigger loads.
- Workers: each one adds roughly cap ÷ (2 × leg ÷ speed + 0.6 s) items per second while
  supply is short.

AP4E calibrates all three on evidence.

### 6.2 Staged physical expansion (B)

The start shows tomato, a small receiving bay with 5 rack places (one pallet in use), lane 1,
and 8 bays. Buying egg or corn opens the market wing and the full receiving room. Expansion
1 or the second checkout opens the east wing, expansion 2 the back wall, and expansions 3 and
4 list products and add bays. Pallets appear as products are listed, and bays as capacity
grows. No room is ever open and empty except stand bases waiting for a listed product.

### 6.3 Goals, hints and pads

- Predicates stay the same. `made-here` ("all seven machines" → _"Full range: list all 15
  products"_) still reads the seven processor ids at level ≥ 1.
- Next-step goals keep their upgrade ids; their pads become **listing pads at the stand's
  future place**, and their `manage` tab becomes _Products_.
- In AP4 the existing _Farms_ category shows the eleven unlock ids at level 1 only, as
  _Products_. The _Machines_ category is not shown: `machineSpeed` moves to _Store_.
  Categories are engine data (AP4B); their presentation is AP4C's.
- Career hints:
  - "harvest" becomes "pick up at receiving";
  - the first-upgrade hint `tomatoPlots` becomes `shelf`;
  - "harvest helper" becomes "stock worker".
- Pads:
  - the helper pad and the helper hub go in the start bay;
  - processor and plot pads are retired;
  - the trash becomes the return point inside the room;
  - other pads (cashier, expansion, checkouts, drive-through, marketing, accountant) stay
    where they are unless they fall in the lot.

  AP4B lists every moved pad with its new coordinates and checks it is walkable and outside
  the lot.

## 7. Saves and activation (SAVE-01)

### 7.1 Separate mode

`vite build --mode ap4-test` (script `build:ap4`) uses save key
`mini-market-manager.save.v1.ap4`, with `.backup` and `.recovery`. The engine option is
`{ economy: 'ap4' }`. Saves have `version: 4`, `economy: 'ap4'`, `layoutVersion: 8` and a
`supply` block (`stock`, `refill`). `saveMatchesEconomy` rejects AP4 saves in every other
build and every other save in the AP4 build, except through import. Flight, AP1 and AP2
builds, keys and save versions do not change, and their tests stay as they are. There is no
automatic activation; the AP4 build exists only as an explicit test artefact until AP4D.

### 7.2 Import (explicit, copy only)

An AP2 market comes in only through the existing save import, or an AP4 first-run choice
"new market / copy my AP2 test market". The source is read and never written, so its key,
backup and recovery stay byte-identical. The original is kept inside the AP4 save area as
`.ap4.import-source` for rollback. Import is idempotent: running it again replaces the AP4
save after confirmation.

### 7.3 Conversion table (nothing silent)

| Old                                                                                                    | AP4                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Money, xp, totals, career, goals, rush, office, cash stacks, security, drive-through orders, settings  | Copied                                                                                                                                                                                                            |
| Departments: quality, sellers (grandfathered > 4 kept), speed; booked sales; AP3C demand, lanes, carts | Copied                                                                                                                                                                                                            |
| Stands (`shelves`), player inventory, customers' baskets, belts, paid and unpaid orders                | Copied; customers mid-visit are re-routed on layout 8 (layout-migration rule of AP1D)                                                                                                                             |
| Farm plot `ready`                                                                                      | Added to `stock` of the product                                                                                                                                                                                   |
| Processor `input`                                                                                      | Added to `stock` of the input product                                                                                                                                                                             |
| Processor `processing` and `output`                                                                    | Added to `stock` of the output product (the batch completes)                                                                                                                                                      |
| Worker baskets                                                                                         | Kept. Goods for a stand finish as `stock` tasks; processor inputs go back as `return`                                                                                                                             |
| Unlock levels (level 1)                                                                                | Product stays listed                                                                                                                                                                                              |
| `machineSpeed`, `shelf`, helper trio, `inventory`                                                      | Same levels (new meaning for `machineSpeed`, §6)                                                                                                                                                                  |
| Retired levels (plots, levels ≥ 2 of unlock ids)                                                       | **Credited at the price paid for each level** (the same cost function, level by level). Fixtures: 20 min 2,305, 1 h 60,144, 4 h 327,339. Shown once in a migration summary listing each upgrade, level and amount |

Stock above capacity after import is kept (refill pauses), so no goods are cut. The summary
lists any count that changed place.

**Alternative for approval (D2).** Convert the credit into `machineSpeed` levels
automatically and pay the rest in money. It is not recommended, because it spends the
player's money for them.

## 8. Shared interfaces for ChatGPT (AP4C)

The engine owns all of these; the renderer reads them and never writes economy. Names are
fixed now so that AP4C can build its fixtures in parallel:

```ts
// src/game/data/ap4Layout.ts (layout 8, engine-owned)
export const AP4_LAYOUT = 8;
export interface Ap4Layout {
  hall: Rect; // final outline; open floor via zones
  zones: Array<{ id: 'shop' | 'market' | 'east' | 'back'; rects: Rect[]; open: boolean }>;
  doors: Array<{
    id: 'entrance' | 'exitWest' | 'exitEast' | 'office' | 'dock';
    axis: 'horizontal' | 'vertical';
    line: number;
    from: number;
    to: number;
    open: boolean;
  }>;
  receiving: { room: Rect; startLeft: number; racks: Rect; doors: Door[]; open: Rect[] };
  pallets: Record<ProductId, { pick: Vec2; listed: boolean }>;
  stands: Record<ProductId, Vec2>; // all face south (pocket y+75, staff y+65)
  bakeStation: Vec2; // presentation solid
  lot: {
    bays: Array<{
      index: number;
      x: number;
      y: number;
      curb: Vec2;
      aisleHead: Vec2;
      open: boolean;
    }>;
    modules: Rect[];
    aisles: Rect[];
    sidewalk: Rect;
    corral: Vec2;
  };
  office: { shift: number }; // B: +240 on every OFFICE coordinate
}
export function ap4Layout(state: GameState): Ap4Layout;

// src/game/systems/SupplySystem.ts (views)
export interface PalletView {
  product: ProductId;
  stock: number;
  capacity: number;
  reserved: number;
  refilling: boolean;
  coverSeconds: number;
} // coverSeconds: stock ÷ recent sales rate
export function palletViews(state: GameState): PalletView[];
export interface DeliveryView {
  ratePerMinute: number;
  deliveredLastMinute: number;
} // truck art only if > 0
export function deliveryView(state: GameState): DeliveryView;
// Workers: existing WorkerData; task is 'idle' | 'pick' | 'stock' | 'return', basket = real goods.
// Events: 'pick' and 'return' handoffs (actor, product, amount, station = rack place), like 'stock'.
// Visits: AP3C visit transitions unchanged; arrival/departure points are bay curbs and aisle heads.
```

Visual rules (UX-01):

- Pallets show `stock / capacity`.
- A truck at the dock only while `deliveredLastMinute > 0`.
- The bake station has no state.
- No new HUD element or menu. Offline, low power, reduced motion and the current camera stay.

AP4C owns the art for pallets and racks, the lot (cars, aisle markings, corral, cart returns)
and the shorter hall. It also handles hiding fields and machines in AP4 mode only.

## 9. Acceptance criteria (AP4B/AP4D)

Unless said otherwise, measured with the tools of §11 on the three fixtures, imported into
AP4 with an engine trace (no longer the replay), same seed and policy, curves unchanged.

1. **Walking (late)**: 4-h market walking mean ≤ 24.1 s (−25 % of 32.1), median ≤ 23.8,
   p90 ≤ 30.2. B is predicted at 19.0 / 18.9 / 23.9.
2. **Throughput without raising the cap**: 1-h market ≥ 48.2 orders/min (+10 % on the
   traced 43.8) with 31 bays; 4-h market missed-for-parking ≤ 7 per 4 min (from 28); cap 50.
3. **Early loop no worse**: start loop ≤ 6.2 s (L7 5.9 s + 5 %). In a new AP4 market (active
   bot, 20 min), the first sale, money at 10 and 20 min, and items stocked per minute by the
   player are each ≥ 95 % of L7.
4. **Player and staff legs**: every start-stage leg (tomato, paste, egg, corn pick → stand)
   ≤ 3 s at player speed (705 units); sales-weighted pick → stand ≤ 2.5 s; any leg ≤ 5 s.
5. **Supply bounded, not waiting**: at the save's levels, stand wait ≤ L7's + 0.5 s on every
   fixture, and no pallet is empty more than 10 % of the window. With `machineSpeed` 0 the
   4-h market falls short (delivery < sales), so the upgrade matters.
6. **Conservation**: per product, over every run, start goods + delivered = end goods + sold
   (stock + stands + carried + baskets + belts). No worker holds goods for more than 10 s
   while idle; pallet reservations never exceed stock; no deadlock over 30 min at 1, 4 and
   20 workers.
7. **Geometry (MAP-09)**: no overlaps; every bay, pocket, pick and queue slot is reachable
   (all 50 each); customers never enter receiving. Alternative purchase orders open valid
   walls: egg first, corn first, second checkout before expansion, expansions 1–4 in turn.
   The office, cash and drive-through routes are unchanged in length (office: shifted
   identically). The navigation graph has ≤ 1.2× layout 7's nodes.
8. **Saves**: Flight, AP1 and AP2 suites pass unchanged. Import of each fixture conserves
   money + credit, goods, levels, staff, orders, cash stacks and goals (property test), and
   leaves the source bytes identical. AP4 saves are rejected by the other builds.
9. **Staff upgrades useful**: in a supply-short market, the 2nd and 4th workers raise
   delivered items/min by ≥ 15 % each, and `machineSpeed` +5 levels raises sold/min.
10. **No regressions**: lint, typecheck, build, targeted vitest and Chromium/WebKit e2e of
    the AP4 build; Flight and AP2 e2e unchanged. Step time ≤ layout 7's, since farms and
    machines no longer run.

## 10. Plan, risks and open decisions

**AP4B (engine)**, after approval and in this order, each step with short measurements:

1. layout 8 data and navigation behind `economy: 'ap4'`;
2. lot, carts, exits and visit routes;
3. `SupplySystem` and worker tasks;
4. unlocks, pads and goals;
5. import and conversion;
6. acceptance tests 1–9.

**AP4C (rendering)** in parallel on fixtures from §8. Nobody edits `main.ts`, `GameRuntime.ts`
or `WorldRenderer.ts` at the same time; ChatGPT owns UI and rendering, Claude the engine and
shared types.

**Risks and limits.**

- The replay keeps each traced visit's waits and lanes. A real AP4 run will shift lane choice
  and service load, so criteria 1–2 are re-measured in the engine.
- Little's law ignores arrival bunching.
- Helpers become over-supplied late, a calibration question for AP4E.
- B moves the office, which touches the office data and renderer.
- The demand of the very first minutes is not traced. The 24/min start rate is checked by
  criterion 3.
- A1/A3/A4/A5/A6/A12 from AP3C stay open evidence.

**Open decisions for the coordinator.**

- **D1**: variant B (office +240) or A.
- **D2**: credit retired levels as money (recommended) or auto-convert.
- **D3**: pallet capacity tied to `shelf` (recommended) or a separate capacity upgrade.
- **D4**: delivery constant 24/min per listed product and +10 % per `machineSpeed` level, as
  the starting values for AP4E.

## 11. Tools (this PR)

- `tests/fixtures/ap4a/ap3c-{20,60,240}.json`: the frozen AP3C markets (AP3C lab saves).
- `tests/sim/ap4/router.ts`: the engine's visibility-graph rule on any set of solids.
- `tests/sim/ap4/visits.ts`: the visit and supply tracer.
- `tests/sim/ap4/candidates.ts`: L7, A and B as data, with plan checks.
- `tests/sim/ap4/replay.ts`: the replay and Little's law.
- `tests/sim/ap4/report.ts`: the report.
- `tests/sim/ap4/planSvg.ts`: the drawings.
- `tests/ap4a-routes.test.ts` runs in about 1 s. It checks:
  - router parity with `walkRoute`;
  - both plans: no overlaps, every checkpoint standable, all 50 bays in and out, every
    stand reachable, receiving closed to shoppers, bays ordered outwards;
  - one-stand visits and staff legs shorter on B than on A, and on A than today.

To regenerate:

- report: `AP4A_REPORT=<file> npx vitest run tests/ap4a-routes.test.ts` (about 20 s, all
  tables of §3);
- drawings: `AP4A_PLANS=docs`.

No long simulations were added.
