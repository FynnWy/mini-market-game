# AP4G-A: Layout, customer density and economy (audit and proposed contract)

Status: proposal for coordinator review and product-owner approval. Nothing in `src/` is changed.
Base: `main` at `e228fc3` (AP4E values, AP4F cash guidance). Contract:
`docs/AP4G_PRODUCT_QUALITY.md` (branch `coordinator/ap4g-quality-contract`, `8379b76`), section
AP4G-A. Sources: the two owner playtests and the coordinator comments on PR #38.

This work package produces evidence and a proposed contract only:

- No production change to the layout, the economy or saves.
- No change to rendering, UI, CSS or translations.
- No layout implementation before approval (AP4G-C).
- The regular cap of 50 shoppers stays until the physical iPhone performance check.
- AP5 stays deferred.

Deliverables in this PR:

| File                               | What                                                                                                     |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `docs/AP4GA_LAYOUT_ECONOMY.md`     | This document: analysis, proposals, contract drafts                                                      |
| `docs/ap4ga-measurements.md`       | Generated layout report: layout 8 and the proposal by stage                                              |
| `docs/ap4ga-economy.md`            | Generated economy report: baseline, density candidates, automation candidates                            |
| `docs/ap4ga/*.svg`                 | To-scale floor plans: layout 8 by stage, proposal by stage, proposal final state                         |
| `tests/ap4ga-measure.test.ts`      | Opt-in layout audit (`AP4GA_MEASURE=<file>`, `AP4GA_SVG=<dir>`), with consistency checks of the proposal |
| `tests/ap4ga-economy.test.ts`      | Opt-in economy runs (`AP4GA_ECONOMY=<file>`, `AP4GA_ONLY=baseline\|density\|automation`, `AP4GA_PICK`)   |
| `tests/ap4ga/proposal.ts`          | The proposed layout as isolated data, with the engine's wall rule and route search                       |
| `tests/ap4ga/economy.ts`, `svg.ts` | Measurement probe and candidate switches (restored after each run); SVG plan writer                      |

Without their environment variables, the new tests are skipped. The default test run is unchanged.

## 0. Summary

**Layout 8 grows in large steps that do not follow the goods on sale.**

- Listing the first egg opens the 660 × 720 market wing (+475k units²) for one stand. The wing is
  not filled until expansion 3, the bakery stage: wheat, bread, grilled corn, juice and the bake
  station. That is the "disproportionate expansion near the bakery".
- By expansion 2 the whole 1.27M hall is open for 8 stands, with 90 % of the sales floor empty.
- The office building (688k, larger than the start hall) stands from minute 0.
- Its vault is 1,690–1,780 units from the register cash. That is four times the walk to the cash
  pile, so the accountant moves money to a place that is further away.

**The proposal is a column grid that opens one module at a time with the purchase that lists its
goods.**

- Stands keep their size and grammar. Each pallet stands at the head of its own column.
- The checkouts and the snake are those of layout 8. The office is a small annex bought late.

Measured against layout 8 (same purchases, same route search):

| Measure                   | Change                                                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Hall                      | 0.68× at the start, 0.33× with eggs, 0.46× at expansion 1, 0.50× at expansion 2, 0.85× in the full store         |
| Office                    | 123k instead of 688k (0.18×)                                                                                     |
| Vault walk                | 585 instead of 1,734 (0.34×)                                                                                     |
| Supply walks              | 0.74–0.99× at every stage                                                                                        |
| The player's opening loop | 1,617 instead of 1,690 (pallet → tomato stand → till → cash pile → pallet)                                       |
| Shopper walk              | shorter up to expansion 2 (0.80–0.97×); **longer in the last two stages (1.09–1.12×)**, because the grid is wide |

**The economy runs out of bays, then out of checkout. Shoppers per stand are not the limit.**

- A new market (bot, active) misses 2–8 visitors a minute for want of a bay in its first 35
  minutes.
- From minute 15 to the second checkout at 38:13, it is checkout-bound (96–100 % of the time).
- Stand slots (3 per stand) turn shoppers away only in the first 5 minutes (≤ 0.6/min).
- Prepared markets (20, 60 and 240 minutes, frozen) are demand-bound.

So more customers at a lower revenue per visit needs four changes together:

- smaller baskets;
- a higher arrival rate;
- enough checkout throughput, which smaller baskets themselves raise;
- an optional price correction.

A cap increase is not among them. One candidate (60-minute market) gives +34 % paid orders and
+38 % shoppers in the hall at −40 % revenue per order (−20 % revenue per minute without a price
correction): smaller baskets plus 1.5× arrivals. Shoppers per stand and more bays alone change
nothing in a prepared market.

**Automation can be made a clear step without slowing quality upgrades.**

- Gating the first cashier behind expansion 1 moves the hire from 2:44 to 10:42–11:14 (bot).
- A second checkout behind expansion 4 and player level 25 moves it past minute 45.
- An accountant after an office purchase around player level 15 comes at about minute 29.
- With the density candidate, one lane stays at 76–79 % scanning instead of 87–93 %.

Every recommended number in §6 is still a candidate for product-owner (PO) acceptance.

## 1. Method and evidence

Tools:

- Short, deterministic runs on the production engine with the AP2 bot (`tests/sim/ap2/ap2Bot.ts`).
- No 8-hour campaigns. In total about 9 minutes of wall time: 45-minute new markets, 30-minute
  candidate runs, and 1 + 4 minutes on prepared markets.

Prepared markets:

- The AP3C fixtures `tests/fixtures/ap4a/ap3c-20|60|240.json`, imported into AP4 with
  `importAp2Market` and frozen: the bot helps at the till and at the busiest stand, and buys
  nothing.

Probe (`tests/ap4ga/economy.ts`):

- Counts, per window: arrivals, drive-pasts by reason (no bay, all stands full), paid orders,
  items, revenue, tips and walkouts by cause.
- Samples once a second:
  - shoppers in the market and in the hall, at stands and in lines;
  - bays and snake length;
  - the engine's own limiting stage (demand, parking, stands, supply, checkout, none);
  - lane scanning, seller and worker activity, waits at empty stands.

Candidates and layout:

- Candidates change the exported curve objects for one run and restore them. The shopper limit per
  stand is a CustomerSystem constant: one engine instance counts shoppers as `3 / limit` of their
  number where the limit is checked.
- Layout routes use the engine's own wall rule and visibility-graph search. On layout 8 the
  proposal's search reproduces `walkRoute` exactly: 0.0 units difference over 15 supply routes.

**Simulation is not fun.**

- The bot buys greedily, never idles, knows every price and walks perfect routes.
- Its minutes are lower bounds for a person: a real player reaches every gate later.
- What it shows reliably is where a market stalls: bays, checkout, supply, demand.
- Whether a gate feels like an achievement or a wall needs the physical iPhone playtest (AP4G-E).

## 2. Current state (layout 8, AP4E economy)

### 2.1 Floor and routes by stage

Stages follow the bot's opening order. Lengths are in world units:

- player 235/s;
- shoppers 110/s indoors;
- workers 140/s at speed level 0.

| Stage                                   | Stands | Hall  | Free sales floor | Hall per stand | Supply mean / max | Shopping | Cash walk | Vault walk |
| --------------------------------------- | -----: | ----- | ---------------: | -------------: | ----------------: | -------: | --------: | ---------: |
| Start: tomatoes, checkout 1             |      1 | 459k  |             95 % |           459k |         467 / 467 |      488 |       432 |      1,776 |
| Eggs listed                             |      2 | 934k  |             96 % |           467k |         559 / 652 |      569 |       432 |      1,689 |
| Corn, cashier, expansion 1, tomato cans |      4 | 1111k |             94 % |           278k |         606 / 652 |      677 |       432 |      1,691 |
| Expansion 2: coffee, berries, jam       |      8 | 1267k |             90 % |           158k |         480 / 652 |    1,006 |       432 |      1,691 |
| Expansion 3 (bakery) + second checkout  |     13 | 1267k |             82 % |            97k |         476 / 740 |    1,042 |       432 |      1,734 |
| Expansion 4: dairy, all 15              |     15 | 1267k |             79 % |            84k |        527 / 1068 |    1,111 |       432 |      1,734 |

Column definitions:

- Supply: pallet to the stand's staff spot.
- Shopping: entrance to stand pocket, then to the head of the snake.
- Cash walk: tomato stand to the checkout-1 cash pile.
- Vault walk: that pile to the vault collection point.

Full table and plans: `docs/ap4ga-measurements.md`, `docs/ap4ga/layout8-stages.svg`.

### 2.2 Why the expansion near the bakery looks disproportionate

`ap4MarketOpen` opens the whole market wing for any of these:

- the first egg;
- corn;
- strawberries;
- expansion 3.

The wing is 340–1000 × 380–1100 = 475k: 9 stand places, the bake station and the west part of the
receiving room.

| Bot time | What appears                                                 | Stands in the wing |
| -------- | ------------------------------------------------------------ | -----------------: |
| 2:33     | the wing opens with the egg stand                            |                  1 |
| 2:59     | corn                                                         |                  2 |
| 9:37     | expansion 2: strawberries and jam                            |                  4 |
| 13:26    | expansion 3: wheat, bread, juice, grilled corn, bake station |   8 + bake station |

So the wing stands mostly empty for 11 minutes and fills at the bakery stage. Without the egg
listing (a player who skips eggs or corn), the wing opens at the bakery stage itself.

Two more steps follow the same pattern:

- **East wing (177k):** opens with expansion 1 or the second checkout. It holds no stand, only the
  place of lanes 2 and 3, which the bot buys at 38–43 minutes.
- **Back hall (156k):** opens with expansion 2 for coffee and ground coffee. Dairy follows two
  stages later.

### 2.3 Receiving, pallets and departments

The receiving room is 980 × 140:

- start bay 45k;
- full room 137k once the market wing opens.

Its 15 pallets are ordered by listing, not by stand:

- dairy pallets lie at x 920 and 1160, their stands at 1790 and 1970;
- the coffee pallets are similar.

So the longest supply walk grows from 652 to 1,068 units at expansion 4 (cheese).

Departments spread over x 480–1970 and y 460–960: the coffee and dairy back row lies east, above
the snake.

### 2.4 The office today

The office building:

- 800 × 860 = 688k, at x −540…260 west of the hall;
- four rooms (marketing, accountant, manager, vault; 533k);
- present at the start, larger than the start hall.

Its door on the hall's west wall opens with the market wing; before that the route runs outdoors.

**What lives there:**

- the marketing desk and pad (`MARKETING_PAD`, the 'customers' upgrade);
- the accountant desk and pad (`ACCOUNTANT_PAD`);
- the manager room (decoration);
- the cash vault.

**Prices:**

- Accountant: $200, growth 1.5, up to 5 levels (advanced tiers to 30 with 1.12 growth after level 5).
- Marketing: $80, up to 13 levels (advanced to 30).
- Neither has a level gate.

**What the accountant does:**

- Phases: DESK → TO_CASH → PICKUP → TO_DESK → PAPERWORK 2.4 s → TO_VAULT → DEPOSIT → RETURNING.
- It carries up to `level × 100 × department factor` from a cash pile into the vault.
- It earns bonus XP: 2 per tier for every 5 orders, every 10 s.

The player still walks to the vault (`vaultCollect`) to bank the money. In layout 8 that walk is
1,689–1,776 units against 432 to the cash pile. The accountant replaces short walks with one long
one; its practical benefit is the XP.

**Every dependency on the office in the code (for AP4G-C):**

| Area                     | Code                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Geometry                 | `data/office.ts` (`OFFICE`, rooms, walls, furniture, vault door and restricted rect, `officePoint`, AP4 shift +240 via `AP4_OFFICE_SHIFT`)                          |
| Walls and solids         | `layout.ts` `layoutSolids` (office walls and furniture always), `upgradeFeedbackPosition`, layout-7 `officeDoor`                                                    |
| Navigation and movement  | `Navigation.ts` (vault restriction per audience), `vaultAccessAllows` in CustomerSystem, WorkerSystem, LogisticsSystem, SecuritySystem; `GameEngine` `canWalk`      |
| Accountant, vault, cash  | `OfficeSystem`, `CashCollectionSystem` (vault collection), `EconomySystem.collectVault`, `cashPoints.uncollectedCash` (vault and carried money)                     |
| Progression and guidance | `ProgressionSystem` (accountant XP), `BusinessInsights` (vault guidance), `IncomeMeter` (excludes vault collection)                                                 |
| Purchase pads            | `purchasePads.ts`: marketing and accountant pads in the office                                                                                                      |
| Saves                    | `SaveSystem` `createOfficeState` / `restoreOffice` (vault, door, accountant phase, carrying, path), `migrateLayout` (manager access), `Ap4Import`, `validateCareer` |
| Presentation             | `WorldRenderer`, `OfficeDisplays`, `VaultDoorDisplay`, `CashSecurityDisplays`, `Hud`, `HelpPanel`, i18n `office.ts` (ChatGPT's side; listed for completeness)       |

### 2.5 Economy baseline (new market, 45 minutes)

**Timeline (bot):**

| Event                   |                      Active |                   Automation |
| ----------------------- | --------------------------: | ---------------------------: |
| First seller            |                        0:43 |                         0:43 |
| Eggs / corn listed      |                 2:33 / 2:59 |                  2:48 / 3:14 |
| **First cashier**       |                        2:44 |                         2:51 |
| Expansion 1 / 2 / 3 / 4 | 5:24 / 9:37 / 13:26 / 18:16 | 8:01 / 15:17 / 18:16 / 22:55 |
| Stock workers 1 / 2 / 3 |        7:37 / 15:08 / 18:17 |        12:47 / 20:45 / 21:02 |
| Accountant / marketing  |               10:31 / 10:42 |                15:53 / 16:50 |
| **Second checkout**     |                       38:13 |                        42:50 |
| Player level 10 / 20    |               14:16 / 33:29 |                18:13 / 37:39 |

**What limits the market (active run, 5-minute windows; automation is similar, shifted later):**

| Minutes | Shoppers in hall |  Bays | Arrivals/min | Drive-pasts/min (no bay / stands full) | Paid orders/min | Items/order | Limiting stage                     |
| ------- | ---------------: | ----: | -----------: | -------------------------------------: | --------------: | ----------: | ---------------------------------- |
| 0–5     |              5.6 |     8 |         17.6 |                              2.0 / 0.4 |            16.2 |        1.58 | supply 45 %, stands 36 %           |
| 5–10    |              9.1 |    11 |         18.6 |                              3.0 / 0.0 |            20.4 |        2.21 | stands 67 %, checkout 17 %         |
| 10–15   |             15.7 |  19.4 |         29.6 |                              2.4 / 0.0 |            30.4 |        2.89 | checkout 37 %, demand 21 %         |
| 15–35   |        22.4–25.0 | 25–27 |       ≈ 32.5 |                          4.2–8.0 / 0.0 |       35.8–36.8 |   3.45–4.08 | **checkout 96–100 %**, snake 17–18 |
| 35–40   |             23.6 |    27 |         38.6 |                              3.2 / 0.0 |            42.8 |        4.65 | second checkout at 38:13           |
| 40–45   |             23.4 |    29 |         47.6 |                              0.6 / 0.0 |            51.2 |        4.70 | none 64 %, demand 28 %             |

Notes:

- "Stands" as a limiting stage means shoppers waiting for service at a stand, not full stands.
- The automation run is stand-bound from 10 to 15 minutes (100 %) and checkout-bound from 25 to
  40 minutes (100 %). It turns away 12–14 shoppers a minute for want of a bay.

**Prepared markets (frozen, the bot helps):**

| Market     | Shoppers in hall | Bays | Arrivals/min | Paid orders/min | Items/order | Revenue/order | Limiting stage |
| ---------- | ---------------: | ---: | -----------: | --------------: | ----------: | ------------: | -------------- |
| 20 minutes |             14.0 |   24 |         32.5 |            36.8 |        3.35 |          $174 | demand 88 %    |
| 60 minutes |             24.2 |   31 |         50.8 |            53.0 |        4.87 |       $65,079 | demand 79 %    |
| 240 min    |             29.3 |   50 |         79.3 |            84.3 |        5.84 |    $2,045,980 | demand 100 %   |

**Bottleneck reading:**

| Possible limit           | Finding                                                                                                                                                                                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admission (arrival rate) | The binding limit of every prepared market. Base 20/min × marketing × expansions.                                                                                                                                                                     |
| Parking (bays)           | The binding limit of new markets before the second checkout: 2–8 drive-pasts a minute (active), up to 14 (automation). Bays: 8 + 3 per expansion + carts (levels 1–7 free, level 8 at player level 20). The cap of 50 is reached only in old markets. |
| Concurrent shoppers      | 5–25 in the hall during the first 45 minutes, 24 at 60 minutes, 29 at 240 minutes: far below 50.                                                                                                                                                      |
| Per-stand limit (3)      | Turns shoppers away only in the first 5 minutes (≤ 0.6/min). Raising it to 5 changes nothing in prepared markets (§5).                                                                                                                                |
| Basket size              | 1.6 items at the start, 3.8–4.7 at 20–45 minutes, 5.8 at 240 minutes. Large baskets lengthen stand service (2.6–5.2 s per item, no per-order part) and checkout (1.5 s + 0.75 s per item at cashier level 1).                                         |
| Prices                   | Revenue per order follows the income scale ($17 at the start, $41k at 40–45 minutes).                                                                                                                                                                 |
| Checkout                 | One staffed lane, helped by the player, saturates at about 36 orders a minute with 3.5–4 items per order. It is the limit for about 20 minutes before the second checkout.                                                                            |
| Supply                   | The limit in the first 5 minutes (45 %). Later, shoppers wait at an empty stand 11 % (active) to 19 % (automation) of the time.                                                                                                                       |
| Walk times and patience  | Walkouts 0–2 in 45 minutes. AP4E patience does not bind at these loads.                                                                                                                                                                               |

## 3. Compact staged layout (proposal, "layout 9 draft")

### 3.1 Principles

1. Keep the engine's grammar:
   - stands 156 × 88 facing south, staff spot at y + 50, shopper pockets from y + 75;
   - staff-only receiving with pallets;
   - the snake and the checkout lanes of layout 8;
   - the front wall at y 1100, so the lot, sidewalk, corral and car routes stay as they are.
2. Stands sit in **column modules**: 200 wide (the start column 240), three stands deep, with their
   own receiving strip and pallets at the head.
   - A module opens with the purchase that lists its first product, and with nothing else.
   - The floor grows in proportion to the departments: one module per one to three new stands.
3. Each department sits together (pairs side by side or one above the other). Each pallet lies at
   the head of its own column: the front row's goods nearest the column's receiving door, the
   tomatoes in the start column.
4. The checkout block opens in parts:
   - lane 1 with the snake's first 15 slots at the start;
   - the snake's other 35 slots once bays can exceed 15 (expansion 1);
   - layout 8's east wing with lanes 2 and 3 only with the second checkout itself.
5. No office at the start. A 440 × 280 annex is bought late, above the queue hall, next to the
   cash piles.

### 3.2 Coordinates

All coordinates are world units (x right, y down), as in `src/game/data/ap4Layout.ts`. Source of
truth: `tests/ap4ga/proposal.ts`.

**Modules (floor rectangles; the hall is their union, with walls by layout.ts's `zoneWalls` rule):**

| Module             | Rect (left, right × top, bottom) | Area | Opens with                                        |
| ------------------ | -------------------------------- | ---: | ------------------------------------------------- |
| `c0` start column  | 1080, 1320 × 460, 1100           | 154k | start                                             |
| `front` checkouts  | 1320, 1760 × 740, 1100           | 158k | start                                             |
| `c1`               | 880, 1080 × 460, 1100            | 128k | expansion 1                                       |
| `queue` hall       | 1320, 1760 × 580, 740            |  70k | expansion 1 (snake slots 15–49)                   |
| `c2`               | 680, 880 × 460, 1100             | 128k | expansion 2                                       |
| `c3`               | 480, 680 × 460, 1100             | 128k | expansion 3                                       |
| `c4`               | 280, 480 × 460, 1100             | 128k | expansion 3                                       |
| `checkouts` (east) | 1760, 2100 × 580, 1100           | 177k | second checkout (layout 8's east zone, unchanged) |
| `office` annex     | 1320, 1760 × 300, 580            | 123k | office purchase (§4)                              |

**Receiving:**

- Each column module's top strip, y 460–560, is receiving: staff only, closed to shoppers as today.
- Racks: y 470–500. Pick line: y 530 (pick radius 40, pallets 60 apart).
- South wall at y 560, with one 40-wide door per column at its east service gap:

  | Column | Door x    |
  | ------ | --------- |
  | c0     | 1270–1310 |
  | c1     | 1060–1100 |
  | c2     | 860–900   |
  | c3     | 660–700   |
  | c4     | 460–500   |

- East wall at x 1320 (y 450–580), towards the queue hall and the annex.

**Stands and pallets:**

- Rows: front y 960, middle y 790, back y 620 (pitch 170: 82 aisle units with pocket rows at y + 75
  and y + 97).
- Column centres: 1180, 980, 780, 580, 380.

| Product      | Department | Stand     | Pallet (pick) | Listed by                  |
| ------------ | ---------- | --------- | ------------- | -------------------------- |
| tomato       | tomato     | 1180, 790 | 1260, 530     | start                      |
| egg          | egg        | 1180, 960 | 1200, 530     | eggs                       |
| corn         | corn       | 1180, 620 | 1140, 530     | corn                       |
| tomatoPaste  | tomato     | 980, 790  | 990, 530      | expansion 1 (cans machine) |
| coffee       | coffee     | 980, 960  | 1050, 530     | expansion 2                |
| grilledCorn  | corn       | 980, 620  | 930, 530      | expansion 3                |
| strawberry   | berry      | 780, 960  | 850, 530      | expansion 2                |
| jam          | berry      | 780, 790  | 790, 530      | expansion 2                |
| groundCoffee | coffee     | 780, 620  | 730, 530      | expansion 2                |
| carrot       | garden     | 580, 960  | 650, 530      | expansion 3                |
| carrotJuice  | garden     | 580, 790  | 590, 530      | expansion 3                |
| wheat        | bakery     | 580, 620  | 530, 530      | expansion 3                |
| milk         | dairy      | 380, 960  | 450, 530      | expansion 4                |
| cheese       | dairy      | 380, 790  | 390, 530      | expansion 4                |
| bread        | bakery     | 380, 620  | 330, 530      | expansion 3                |

Stand placement notes:

- Every department's two stands are neighbours:
  - tomatoes/cans, berries/jam, carrots/juice and dairy share a row or a column;
  - coffee/ground coffee and corn/grilled corn are diagonal or side by side;
  - wheat and bread are side by side in the back row.
- Before their listing, c1's coffee and grilled-corn places and c4's dairy places stay empty slots.
  The renderer can show them as "coming next" places, not as floor.

**Bake station:**

- In layout 8 it is a presentation-only solid at its own stand place.
- Proposal: draw it as part of the bread stand (oven behind the counter, inside the 156 × 88
  solid), or as wall equipment in the receiving strip behind c4. Either way it adds no floor.
- PO decision (§9).

**Checkouts, snake, doors and points:**

- Lanes 1–4, counters, cashier and pay spots, the second lane's line and both cash piles are those
  of layout 8 (`CHECKOUT_LANES`, `GAME_CONFIG`). Snake slots: `compactQueueSlot`, unchanged.
- Entrance: y 1100, x 1120–1240 (layout 8: 1000–1200). It moves 120 east into the start column.
  Inside point (1180, 1060).
- Exit west: x 1260–1340, unchanged. Exit east: x 1810–1870 (opens with the east wing).
- Exit apron (1300, 1075), unchanged.
- Return point: (1300, 600), in c0's service gap below its receiving door. Worker hub: (1300, 530).
- Office annex:
  - door from the queue hall at y 580, x 1500–1580;
  - marketing desk (1400, 400) and accountant desk (1540, 400);
  - vault room 1620–1760 × 300–460 with its door at y 460, x 1660–1720;
  - vault collection point (1690, 510).

The full plan is `docs/ap4ga/proposal-final.svg`; every stage is in `docs/ap4ga/proposal-stages.svg`.

### 3.3 Stages and triggers

| Purchase                    | Floor that opens       | Stands added                        |
| --------------------------- | ---------------------- | ----------------------------------- |
| Start                       | c0 + front             | tomato                              |
| Eggs, corn                  | — (places in c0)       | egg, corn                           |
| Expansion 1                 | c1 + queue hall        | tomato cans                         |
| Expansion 2                 | c2                     | coffee, ground coffee, berries, jam |
| Expansion 3                 | c3 + c4                | carrot, juice, wheat, bread, grill  |
| Expansion 4                 | —                      | milk, cheese (places in c4)         |
| Second checkout             | east wing (lanes 2, 3) | —                                   |
| Office annex (new purchase) | annex                  | —                                   |

All floor is a pure function of purchases, as today: no stored zone state.

Open choices for the expansion stages:

- **Expansion 4 adds no floor**: the dairy fills prepared places.
- **Alternative:** open c4 only at expansion 4 and put bread at c1's back place. Grilled corn then
  needs another place: the c2 back row is taken by ground coffee, so the coffee pair would split.
  Not recommended.

### 3.4 Comparison with layout 8

| Stage                            | Hall: layout 8 → proposal |       Supply mean |            Shopping |         Cash walk |
| -------------------------------- | ------------------------: | ----------------: | ------------------: | ----------------: |
| Start                            |       459k → 312k (0.68×) | 467 → 415 (0.89×) |   488 → 473 (0.97×) | 432 → 446 (1.03×) |
| Eggs listed                      |       934k → 312k (0.33×) | 559 → 529 (0.95×) |   569 → 454 (0.80×) | 432 → 446 (1.03×) |
| Corn, cashier, expansion 1, cans |      1111k → 510k (0.46×) | 606 → 451 (0.74×) |   677 → 624 (0.92×) | 432 → 446 (1.03×) |
| Expansion 2                      |      1267k → 638k (0.50×) | 480 → 475 (0.99×) |  1006 → 855 (0.85×) | 432 → 446 (1.03×) |
| Expansion 3 + second checkout    |     1267k → 1071k (0.85×) | 476 → 433 (0.91×) | 1042 → 1138 (1.09×) | 432 → 446 (1.03×) |
| Expansion 4                      |     1267k → 1071k (0.85×) | 527 → 445 (0.84×) | 1111 → 1245 (1.12×) | 432 → 446 (1.03×) |
| Office: building / vault walk    |              688k / 1,734 |                 — |                   — |        123k / 585 |

Other measures:

- **Longest supply walk:** 643 in every proposal stage. In layout 8 it is 652, then 740, then 1,068.
- **Player's opening loop** (pallet → tomato stand → till → cash pile → pallet): 1,617 against
  1,690 (−4 %).
  - With tomatoes in the front row the loop would be 1,906; in the back row, 1,726. So the middle
    row is chosen for the start column.
- **Free share of the sales floor:** 93 % / 88 % / 87 % / 80 % / 80 % / 77 % by stage, against
  95 % / 96 % / 94 % / 90 % / 82 % / 79 % in layout 8.
  - The full store is only slightly denser per unit area.
  - 38 % of its hall is the checkout block (snake for 50, four lanes).

Consistency checks for every stage are run by `proposalProblems`, with no problem found:

- every listed stand's pallet, staff spot and pocket lies on free floor;
- every snake slot the stage can need lies on open floor (15 before expansion 1, 50 after);
- every supply and shopper route exists;
- no two stands overlap.

### 3.5 Trade-offs and further levers (not measured)

**The full store's shopper walk is 12 % longer.**

- The cause is the far west columns (x 380–580), more than 800 units from the snake head.
- Lever (variant "back row"):
  - wheat, bread, milk and cheese go to a row above the queue hall, like layout 8's coffee/dairy
    row;
  - c4 is dropped;
  - the annex moves north of the receiving strip.
- Expected effect: the shopper walk falls to about layout 8's value, with a smaller full hall.
- Cost:
  - a second receiving bay or longer supply walks for the back row;
  - the office further from the cash piles.
- To be measured in AP4G-C if the PO prefers it.

**The checkout block is large.**

- It keeps the 50-slot snake of layouts 7 and 8: 9 columns × 4 rows of overflow at spacing 46.
- Measured snakes stay at 17–22, but 50 shoppers can queue at once.
- A tighter overflow, spacing 38 or 7 columns, would shrink the queue hall by 15–20 %. That needs a
  new `queueSlot` and `queueApproach` for layout 9.

**A denser look also needs fuller fixtures, not only less floor.**

- With aisles of 82 and service gaps of 44, there is little room left for bigger walk-in fixtures.
- Visual fullness should come from the stand art inside its solid: full shelves, back panels and
  wall shelving along the receiving wall.

### 3.6 Purchase pads and stand-upgrade affordance (positions only)

| Pad                    | Layout 8                                                   | Proposal                                                                                                                                                                      |
| ---------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eggs (`chickenCoop`)   | 1050, 960                                                  | 1180, 1045: in front of its stand place (stand y + 85, the rule of today's listing pads)                                                                                      |
| Other listings         | stand y + 85, or the market wing's wall while it is closed | stand y + 85 (corn: 1180, 705); every listing needs the expansion that opens its column, so its place is always open                                                          |
| Expansion              | 1700, 800; then 1075, 815 / 700 / 590                      | 1700, 800 in the checkout block for every level (layout 8's first place; stand places leave no room by the west wall); the next module's dashed outline shows where it builds |
| Cashier                | 1700, 960                                                  | 1560, 880: the cashier spot                                                                                                                                                   |
| Second checkout        | 1830, 990                                                  | 1730, 990: east wall of the front block (its wing is still closed)                                                                                                            |
| Stock workers (helper) | 1300, 690                                                  | 1300, 640: service gap of c0, below the receiving door                                                                                                                        |
| Marketing              | in the office                                              | **out of the office**: Manage panel, plus a pad by the entrance at 1380, 1060 (§4.2)                                                                                          |
| Office annex           | —                                                          | 1540, 595: queue hall, at the annex's future door (the top snake row at y 611 passes it only with 30+ shoppers queuing)                                                       |
| Accountant             | in the office                                              | in the annex, in front of the accountant desk (1540, 450)                                                                                                                     |

## 4. Later office: contract proposal

### 4.1 Requirements from the owner

- The office is not present at the start. It is a separate, clearly visible building purchase later
  in the game.
- Accountant and cash vault come much later and must bring a real, large automation benefit.
- Early necessary upgrades must not depend on the office.

### 4.2 Contract

**O1. New upgrade `office` (AP4 markets only, 1 level).**

- Gate: expansion 3 and player level 15 (candidate). In candidate A3 the bot bought the $200
  accountant as soon as level 15 opened it, at 28:34–28:52, well after expansion 3 (17:51–18:12).
- Price: income-based like store capacity (`AP3C_CURVES.capacityPrice`), about 2–3 income minutes at
  its player level. That is the "significant expansion". The exact price follows acceptance.
- Before purchase:
  - no office geometry, no office solids, no vault restriction, no office pads;
  - the annex site is drawn as a dashed outline with its pad in the queue hall.

**O2. Marketing leaves the office.** The 'customers' upgrade is early and needed (bot: 10–17
minutes). It is sold:

- in the Manage panel (already possible today);
- on a pad by the entrance.

After the annex is built, the marketing desk in the annex is decoration for the owned level. No
other early upgrade depends on the office today (cashier, workers, carts, expansions and stands
have their pads in the hall).

**O3. Accountant after the office.**

- `requires: { office: 1 }`.
- Price income-based from level 1. Today its flat price (200 × 1.5^n, then 1.12^n) lets the bot buy
  all 30 levels within minutes once the gate opens: accountant level 30 at the end of candidates A3
  to A5.
- The XP bonus stays.

**O4. Real automation benefit.** The accountant's trip becomes short (vault walk 585 instead of
1,734), and the money no longer waits in the vault:

| Level    | Benefit                                                                                                                                                                                                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Level 1  | The accountant empties the cash piles into the vault as today. Each deposit is credited to the money balance when the accountant finishes the paperwork: no vault collection walk for the player. The vault stays visible as the store's safe (and the robbery target, SecuritySystem). |
| Level 2+ | Carry capacity and speed as today. The candidate "vault transfer" (one more level or a separate upgrade) credits immediately at the pile, a remote collection.                                                                                                                          |
| Vault    | Keeps `office.vault` as a buffer for robberies and the existing collection. With O4 it is usually 0.                                                                                                                                                                                    |

The player keeps physical cash transport until then: collecting piles by hand is the early game's
core loop. The accountant is the late automation that removes it.

PO decision (§9): automatic credit at level 1, or only with a later "vault transfer" level.

**O5. Annex geometry.** As in §3.2: 440 × 280 above the queue hall, three rooms (marketing desk,
accountant desk, vault). The manager room is dropped. Access:

- the vault room for the manager (player) and the accountant;
- the annex for staff;
- shoppers never.

### 4.3 Bot timing of a late accountant (candidate A3)

| Event                  | A0 (today) | A3 (accountant at player level 15)                     |
| ---------------------- | ---------- | ------------------------------------------------------ |
| Accountant, active     | 10:31      | 28:34                                                  |
| Accountant, automation | 15:53      | 28:52                                                  |
| Revenue, XP            | —          | about unchanged against A2 (level 20 at 36:54 / 36:45) |

The XP bonus was not what carried progression.

## 5. Customer density: analysis and candidates

### 5.1 The aim

More real customers and lower revenue per visit; the regular cap of 50 stays. Three channels:

- **More arrivals:** a higher demand rate.
- **Higher turnover per bay:** shorter visits through smaller baskets, faster service and payment.
- **More shoppers visible inside:** longer stays per visit. That is not the aim: no artificial
  waiting.

### 5.2 Candidates (each builds on the one before)

| Id  | Change                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------- |
| D0  | engine values                                                                                                           |
| D1  | smaller baskets: first stand 1 + n items, at most 4 (engine: 2 + expansions, at most 8); second stand 1 item (engine 2) |
| D2  | D1 + 5 shoppers per stand (engine 3)                                                                                    |
| D3  | D2 + bays 12 at the start, +4 per expansion (engine 8 / +3)                                                             |
| D4  | D3 + payment 1.0 s per order (engine 1.5 s; assist 0.4 s instead of 0.6 s)                                              |
| D5  | D4 + 30 arrivals/min base (engine 20)                                                                                   |

**60-minute market, frozen:**

| Candidate | Shoppers in hall | Paid orders/min | Items/order | Revenue/order | Revenue/min | Limiting stage |
| --------- | ---------------: | --------------: | ----------: | ------------: | ----------: | -------------- |
| D0        |             24.2 |            53.0 |        4.87 |       $65,079 |  $3,449,204 | demand 79 %    |
| D1        |             19.9 |            53.8 |        3.12 |       $39,096 |  $2,101,429 | demand 98 %    |
| D2        |             19.9 |            53.8 |        3.12 |       $39,096 |  $2,101,429 | demand 98 %    |
| D3        |             20.0 |            54.3 |        3.12 |       $39,112 |  $2,121,852 | demand 97 %    |
| D4        |             19.8 |            53.5 |        3.13 |       $39,157 |  $2,094,911 | demand 100 %   |
| D5        |         **33.5** |        **70.8** |        3.12 |       $39,127 |  $2,768,227 | parking 100 %  |

**20-minute market, frozen:**

| Candidate | Shoppers in hall | Paid orders/min | Items/order | Revenue/order | Revenue/min | Limiting stage           |
| --------- | ---------------: | --------------: | ----------: | ------------: | ----------: | ------------------------ |
| D0        |             14.0 |            36.8 |        3.35 |          $174 |      $6,397 | demand 88 %              |
| D1        |             12.8 |            37.0 |        2.84 |          $144 |      $5,327 | demand 90 %              |
| D5        |         **24.8** |        **51.0** |        2.85 |          $145 |      $7,419 | checkout 100 %, snake 22 |

**New market, active, 30 minutes (investing):**

| Candidate | Paid orders/min | Items/order | Revenue/order | Shoppers in hall | Expansion 1 | Waits at an empty stand |
| --------- | --------------: | ----------: | ------------: | ---------------: | ----------: | ----------------------: |
| D0        |            29.3 |        3.20 |        $1,675 |             17.1 |        5:24 |                    17 % |
| D2        |            34.1 |        2.59 |        $1,256 |             16.5 |        4:32 |                    12 % |
| D4        |            34.2 |        2.54 |        $1,098 |             17.2 |        5:26 |                    15 % |
| D5        |            35.8 |        2.35 |          $947 |             20.7 |        9:28 |                **32 %** |

Readings:

1. Smaller baskets alone (D1) do what the owner asked per visit: −40 % revenue per order in the
   60-minute market. They do not bring more customers, since prepared markets are demand-bound.
   Shorter visits even show fewer shoppers inside (24 → 20).
2. More shoppers per stand (D2), more bays (D3) and faster payment (D4) change nothing in prepared
   markets, because none of them binds there.
   - In new markets they act early, where the baseline shows stand turn-aways (≤ 0.6/min in the
     first 5 minutes) and drive-pasts for want of a bay. The 30-minute runs do not count these
     separately; with D3–D5's start bays the bot bought no carts.
3. Only more arrivals (D5) bring more customers: +34 % orders and +38 % shoppers in the hall at 60
   minutes, +39 % / +77 % at 20 minutes. With smaller baskets, revenue per minute is still −20 % at
   60 minutes (+16 % at 20 minutes). The new limits are:
   - parking: 39 bays, 9.3 drive-pasts/min at 60 minutes;
   - one checkout lane: snake 22 at 20 minutes;
   - supply: 32 % empty-stand waits in a new market.
4. In a new market, smaller baskets slow the opening. In D5, expansion 1 comes at 9:28 instead of
   5:24, because early receipts are smaller.

### 5.3 Proposal (for acceptance; exact numbers deferred)

- **Baskets:** first-stand items 1 + stage, at most 4. Second-stand items 1. The second-stand
  chance stays.
- **Arrivals:** base about 1.5× (20 → 30/min), with the same marketing and expansion multipliers.
- **Bays** follow arrivals: start 10–12, +4 per expansion. The cap stays 50, and carts keep their
  role above that.
  - Parking becomes the visible limit in older markets: shoppers drive past a full lot. That is
    honest and needs no waiting rule.
- **Shoppers per stand:** 4–5, so that busy stands show small crowds (in prepared markets this does
  not change throughput).
- **Payment:** 1.0 s per order. It matters only while lanes are the limit, which they are in new
  markets.
- **Prices:**
  - Variant 1: unchanged. −20 % income per minute in old markets, with slower progression unless
    upgrade prices follow; capacity prices already follow the income scale.
  - Variant 2: product prices +20–25 %. About neutral income, while revenue per visit stays 25–30 %
    lower than today.
  - PO decision.
- **Early phase protection:** keep the start basket (1–2 items) and the start arrivals as today
  until expansion 1, so that the first minutes do not slow down (D5 delayed expansion 1 by 4
  minutes).

## 6. Automation progression

### 6.1 Candidates (bot, 45 minutes)

| Id  | Change                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------- |
| A0  | engine values                                                                                                           |
| A1  | first cashier `requires: { expansion: 1 }`, hire $800 (engine: no gate, $350)                                           |
| A2  | A1 + second checkout `requires: { cashier: 1, expansion: 4 }`, player level 25 (engine 20), 3 lane minutes (engine 1.5) |
| A3  | A2 + accountant at player level 15 (stand-in for "after the office")                                                    |
| A4  | A3 + density candidate D4                                                                                               |
| A5  | A4 + seller hire factor ×2 (24 → 48), first stock worker $900 (engine $450)                                             |

| Event (active / automation) | A0            | A1            | A2            | A3            | A4            | A5            |
| --------------------------- | ------------- | ------------- | ------------- | ------------- | ------------- | ------------- |
| First seller                | 0:43 / 0:43   | 0:43 / 0:43   | 0:43 / 0:43   | 0:43 / 0:43   | 1:07 / 1:07   | 2:49 / 2:49   |
| First cashier               | 2:44 / 2:51   | 11:14 / 10:42 | 11:14 / 10:42 | 11:14 / 10:29 | 12:36 / 10:40 | 12:22 / 12:26 |
| Expansion 1                 | 5:24 / 8:01   | 8:33 / 8:03   | 8:33 / 8:03   | 8:33 / 8:03   | 9:47 / 6:52   | 9:44 / 9:39   |
| First stock worker          | 7:37 / 12:47  | 13:22 / 13:02 | 13:22 / 13:02 | 13:55 / 13:10 | 14:58 / 13:17 | 16:23 / 16:08 |
| Expansion 4                 | 18:16 / 22:55 | 22:53 / 22:31 | 22:53 / 22:31 | 23:22 / 23:06 | 23:57 / 23:23 | 23:14 / 23:40 |
| Accountant                  | 10:31 / 15:53 | 10:44 / 10:00 | 10:44 / 10:00 | 28:34 / 28:52 | 29:11 / 28:42 | 28:38 / 29:02 |
| Second checkout             | 38:13 / 42:50 | 42:15 / 42:31 | — / —         | — / —         | — / —         | — / —         |
| Player level 20             | 33:29 / 37:39 | 38:06 / 36:59 | 38:06 / 36:59 | 36:54 / 36:45 | 35:41 / 34:32 | 34:59 / 35:39 |
| Lane 1 scanning             | 81 % / 79 %   | 83 % / 88 %   | 87 % / 93 %   | 84 % / 89 %   | 76 % / 79 %   | 79 % / 79 %   |
| Paid orders/min             | 34.0 / 28.8   | 29.1 / 29.4   | 28.0 / 28.9   | 27.9 / 28.7   | 33.7 / 34.3   | 34.6 / 33.0   |
| Walkouts in 45 min          | 0 / 2         | 0 / 0         | 0 / 0         | 0 / 0         | 1 / 1         | 0 / 1         |

Readings:

1. **First cashier behind expansion 1** (A1): the hire moves from 2:44 to 10:42–11:14. The player
   runs the till for the first ten minutes. That is the active phase; the cashier then frees them.
   - Expansion 1 comes 3 minutes later in active play (the player is at the till). In automation
     play it does not move.
   - Revenue at minute 45 halves in active play ($19.2M → $9.4M). This is the income scale's
     sensitivity to a few minutes' delay, not a lasting loss: player level 20 comes 4.6 minutes
     later.
2. **Second checkout behind expansion 4 and level 25** (A2): none in 45 minutes. Lane 1 then scans
   87–93 % of the time; the queue holds, with no checkout walkouts.
   - With smaller baskets (A4, A5), lane 1 stays at 76–79 % and the market serves about as many
     paid orders over 45 minutes (33.0–34.6/min) as A0 with its second checkout (28.8–34.0/min).
   - **So a later second checkout is viable only together with the basket change.**
3. **Accountant late** (A3): no measurable progression loss. Its price must follow income (§4.2,
   O3).
4. **First seller ×2** (A5): the first seller at 2:49 instead of 0:43. Workers and cashier come
   1–3 minutes later, while expansion 4 and level 20 come at about A4's times.
5. The bot buys marketing at 0:58 in A1–A3, because it cannot buy the gated cashier and the demand
   rule fires. This is a bot rule, not a player need. With D4's bays it comes at 17–19 minutes.

### 6.2 Proposal

Bot minutes are lower bounds; a person comes later. None of this raises a small regular quality
upgrade: stand quality, speed, seller speed, carry and worker speed keep their prices.

| Step               | Today (bot) | Proposal                                                                     | Bot with proposal |
| ------------------ | ----------- | ---------------------------------------------------------------------------- | ----------------- |
| First seller       | 0:43        | hire factor ×2 (48): after the first rush, by hand first                     | ≈ 2:50            |
| First cashier      | 2:44        | after expansion 1, hire $800 (or income-based)                               | ≈ 10–12 min       |
| First stock worker | 7:37–12:47  | first $900, growth unchanged                                                 | ≈ 16 min          |
| Office annex       | (start)     | after expansion 3, level 15, about 2–3 income minutes                        | ≈ 28–29 min       |
| Accountant         | 10:31–15:53 | after the office, income-based price, automatic banking (§4.2)               | ≈ 29 min          |
| Second checkout    | 38–43 min   | after expansion 4 and player level 22–25, 3 lane minutes; needs §5.3 baskets | ≥ 45 min          |
| Lanes 3, 4         | level 40/60 | unchanged                                                                    | —                 |

## 7. Saves and migration

Principle: **nothing owned or earned is lost or changed in value**. Geometry is derived from
purchases, so a migration only moves actors.

1. **Layout version 9 for AP4 markets.**
   - An AP4 save at layout 8 migrates once on load, in `migrateLayout`, versioned and idempotent.
   - AP2 and Flight saves keep their layouts. No automatic AP2 → AP4 conversion; the explicit import
     (`Ap4Import`) maps to layout 9.
2. **Kept exactly** (unit tests on the AP4A fixtures and a layout-8 save with every feature):
   - money, xp, `totalServed`, career;
   - every upgrade level, `unlockedProducts`;
   - department states (staff, speed, services);
   - stand stock, pallets and supply state (product-keyed, independent of positions);
   - cash piles (lane-keyed amounts);
   - `office.vault`, `office.accountant.carrying`;
   - `ap2` counters, security state, goals and contracts.
3. **Office ownership.** A save owns the annex (`upgrades.office = 1`, set by the migration, no
   charge) if any of these is true:
   - accountant ≥ 1;
   - `office.vault > 0`;
   - `accountant.carrying > 0`.

   Otherwise the annex is for sale under the new gate. Marketing levels never require the annex.

4. **Owned items above new gates stay owned:** a cashier before expansion 1, a second checkout
   before expansion 4, an accountant level. Gates govern buying only, as AP4E's worker cap does.
5. **Positions:**
   - Player, workers, sellers and shoppers move by `nearestStandable` and `repairWalk`, as in the
     layout-7 transition repair. Shoppers keep their phase and target stand, recomputed to the
     layout-9 spot.
   - The accountant:
     - at the old desk or in an idle phase → the annex desk;
     - carrying money → the same phase with a new route to the annex vault deposit;
     - the carried amount stays the same.
   - Items in hands stay in hands.
   - Thieves and police are re-routed, or reset to their spawn if no route exists.
6. **No silent credit or debit.** If an amount cannot be placed (for example a pile position that
   no longer exists), it is added to the same holder: a pile to the pile, the vault to the vault.
   It is never converted to money.
7. **Downgrade guard.** A layout-9 save opened by an older build must be refused like any unknown
   layout version, not misread.
8. **Tests for AP4G-C:**
   - fixture saves at layout 8 → load → exact balances;
   - a second load is idempotent;
   - every actor on free floor with a route;
   - office auto-ownership cases;
   - an import of AP2 fixtures into layout 9.

## 8. Technical interfaces for ChatGPT (AP4G-B)

The visual slice may use §3.2 as fixture data. Production authority stays with AP4G-C.

**Read-only view for layout 9** (an extension of `Ap4LayoutView`; built fresh per call as today):

```ts
interface Ap4gLayoutView {
  version: 9;
  modules: Array<{
    id: 'c0' | 'c1' | 'c2' | 'c3' | 'c4' | 'front' | 'queue' | 'checkouts' | 'office';
    rect: Rect;
    open: boolean;
    /** What opens it: for a "coming next" outline and its pad. */
    opens: 'start' | 'expansion1' | 'expansion2' | 'expansion3' | 'secondCheckout' | 'office';
    receiving?: { rect: Rect; door: { from: number; to: number; line: 560 } };
  }>;
  stands: Record<
    ProductId,
    { at: Vec2; column: number; row: 0 | 1 | 2; listed: boolean; placeOpen: boolean }
  >;
  pallets: Record<ProductId, { pick: Vec2; open: boolean; listed: boolean }>;
  doors: Array<{
    id: string;
    axis: 'horizontal' | 'vertical';
    line: number;
    from: number;
    to: number;
    open: boolean;
  }>;
  office: {
    open: boolean;
    rect: Rect;
    door: { line: 580; from: 1500; to: 1580 };
    marketingDesk: Vec2;
    accountantDesk: Vec2;
    vault: Rect;
    vaultDoor: { line: 460; from: 1660; to: 1720 };
    vaultCollect: Vec2;
  };
  /** Unchanged from layout 8. */
  lanes: CheckoutLaneSpots[];
  queueSlots: Vec2[];
  lot: Ap4LayoutView['lot'];
}
```

Presentation rules (proposal):

- A closed module is not floor. Show at most its outline and its pad.
- An open stand place without a listed product is a "coming next" place.
- The bake station is drawn within the bread stand or as wall equipment.
- The annex does not exist before its purchase.

**Engine signals for presentation** (no new UI is required):

- the next floor-opening purchase and its pad position;
- office ownership;
- accountant automatic banking events (amount, pile → balance), for a short "banked" effect.

## 9. Open product decisions

1. Accept the column grid and the stand order of §3.2 (tomatoes in the middle row of the start
   column), or ask for the "back row" variant (§3.5) to shorten the full store's shopper walk.
2. Expansion 4 adding no floor (dairy in prepared places), or a separate dairy module.
3. Bake station: within the bread stand, or as wall equipment.
4. Office annex: gate (expansion 3 + level 15?) and price (2–3 income minutes?).
5. Accountant benefit: automatic banking at level 1, or only with a later "vault transfer" level.
6. Marketing: Manage panel only, or also the entrance pad.
7. Baskets: at most 4 first-stand items? Arrivals ×1.5? Price correction: none, or +20–25 %?
8. Automation gates:
   - first seller ×2;
   - cashier after expansion 1 at $800 or income-based;
   - second checkout after expansion 4 at level 22 or 25;
   - first stock worker $900.
9. Checkout block: keep the 50-slot snake geometry, or tighten it (§3.5).
10. The offline-warning observation from the playtest is not part of AP4G-A. It needs its own check.

## 10. Risks

| Risk                                                                                          | Mitigation                                                                                                    |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| The income scale amplifies delays: a later cashier halves revenue at minute 45 in active play | Prefer income-based gate prices; judge by milestones (expansions, level 20), not by revenue at a fixed minute |
| Smaller baskets slow the opening (expansion 1 at 9:28 instead of 5:24 in D5)                  | Keep start baskets and arrivals until expansion 1 (§5.3)                                                      |
| More arrivals make parking the visible limit (9.3 drive-pasts/min at 60 minutes)              | Honest feedback with the cap of 50. A cap increase needs measured iPhone evidence (contract)                  |
| More customers empty stands more often (32 % empty-stand waits in D5)                         | Worker timing and stock levels in AP4G-C; measure with prepared markets                                       |
| A later second checkout overloads lane 1 with large baskets (93 % scanning in A2)             | Only together with §5.3 baskets; checkout patience (AP4E) watched by walkouts                                 |
| Migration moves actors (accountant with money, shoppers in pockets)                           | §7 rules and tests; nothing is converted to money                                                             |
| The full store's shopper walk is 12 % longer                                                  | "Back row" variant (§3.5), to be measured                                                                     |
| Sim vs fun: bot minutes are lower bounds; achievement feel is untested                        | AP4G-E iPhone playtest with the prepared comparison markets                                                   |
| Parallel visual slice diverges from these coordinates                                         | §8 interface; AP4G-C is the authority                                                                         |

## 11. Acceptance criteria proposed for AP4G-C

1. Floor per stage within ±5 % of §3.4. No purchase opens more than one module per three new stands,
   except c3 + c4 at expansion 3.
2. `proposalProblems`-style checks on the production geometry: 0 problems at every stage.
3. Supply mean at most layout 8's at every stage. Vault walk at most 700. Player's opening loop at
   most 1,650.
4. Saves: every case of §7 tested, exact balances.
5. Economy: run `tests/ap4ga-economy.test.ts` against the accepted candidate, and record it in the
   report.
   - new market: cashier after expansion 1, second checkout not before expansion 4;
   - prepared 60-minute market: more paid orders per minute than today, revenue per order lower.
6. No regression in Flight or AP2 layouts; the default test run is unchanged.
