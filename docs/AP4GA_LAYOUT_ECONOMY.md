# AP4G-A: Layout, customer density and economy (audit and proposed contract)

Status: proposal for coordinator review and product-owner approval. Nothing in `src/` is changed.
Revision AP4G-A2: targeted layout and economy refinement after the coordinator review of PR #40
(plan variants §3.7–3.10, office contract §4, staged economy §5.3, rollback §7.9).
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

| File                               | What                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `docs/AP4GA_LAYOUT_ECONOMY.md`     | This document: analysis, proposals, contract drafts                                                    |
| `docs/ap4ga-measurements.md`       | Generated layout report: layout 8, plan A by stage, and the AP4G-A2 plan variants                      |
| `docs/ap4ga-economy.md`            | Generated economy report: baseline, density, automation, and the AP4G-A2 staged combination            |
| `docs/ap4ga/*.svg`                 | To-scale floor plans: layout 8, plan A, all six plans in full, plans D and B2 by stage                 |
| `tests/ap4ga-measure.test.ts`      | Opt-in layout audit (`AP4GA_MEASURE=<file>`, `AP4GA_SVG=<dir>`), with consistency checks of every plan |
| `tests/ap4ga-economy.test.ts`      | Opt-in economy runs (`AP4GA_ECONOMY=<file>`, `AP4GA_ONLY=baseline\|density\|automation\|staged`)       |
| `tests/ap4ga/proposal.ts`          | The plans A–D as isolated data, with the engine's wall rule, route search and clearance checks         |
| `tests/ap4ga/economy.ts`, `svg.ts` | Measurement probe and candidate switches (restored after each run); SVG plan writer                    |

Without their environment variables, the new tests are skipped. The default test run is unchanged.

## 0. Summary

### 0.1 AP4G-A2 (this revision)

**Layout: plan D, with B2 as the fallback** (§3.7–3.10). Six plans were measured with the same
purchases, route search and new clearance rules. A figure is 50 wide; front aisles need 100.

- **Plan A (the AP4G-A draft) fails clearance.** Its aisles are 82, its receiving doors 40, and 27
  measured routes pass a gap of 12. Its expansion 3 opens 256k (+40 %) with four empty places.
- **Plan D** combines:
  - AP4G-B department counters (two sections of 135 × 150; bakery 140 × 180 with the oven inside);
  - three product columns plus a back row for bakery and dairy;
  - a 50-slot snake with figure clearance;
  - a 45k office annex.

  Every module opens with the listing of a product it holds. The largest step is 163k, and
  expansion 3 adds 104k (+12 %). There are no prepared empty places from expansion 3 on, and no
  clearance problem.

- **Costs of D:**
  - the hall ends 1.06× layout 8's (0.71× with the office);
  - the free sales floor is 72 % instead of 79 %: the denser look comes from larger fixtures;
  - the shopper walk is 1.17× layout 8's.
- **Fallback B2** keeps engine stands: hall 0.96×, shopper walk 1.05×, the same snake and annex.
- **Back row:** −14 % shopper walk against plan A. **Snake:** checkout block 349k instead of 406k
  (−14 %), with 50 real slots.
- **Bake station:** inside the bakery counter; no floor of its own.

**Economy: the staged combination** (§5.3). The full D5 combination, introduced by expansion,
with A5's later automation and +10 % prices (S3):

- **Density.** In a new market (bot, active, 45 minutes): 23.3 shoppers in the hall instead of
  19.4 today, and 38.5 paid orders/min instead of 34.0. In the prepared 60-minute market: +34 %
  orders and +38 % shoppers, at −34 % revenue per order and −11 % revenue per minute.
- **Opening.** Staging protects it: expansion 1 at 7:24, against 9:15 with D5 from the start.
  Level 20 comes at 32:07 (today 33:29).
- **Checkout.** One lane carries the market to minute 45: 79–84 % scanning, 13–20 s line wait, a
  snake of at most 27, no checkout walkout.
- **Weak point: empty stands in minutes 5–15.** A shopper waits at an empty stand in 62–90 % of
  the seconds, against 44 % and 23 % today. The cause is the cashier's expansion gate, not D5.
  - With the cashier gated by its $800 price only (S7; bot 7:05, today 2:44), minutes 10–15 fall
    to 41 %.
  - Level 20 then comes at 30:28.
- **Parking** becomes the visible limit: 12–16 drive-pasts/min.
- **Price +20 %** also raises department upgrade costs and slows a new market. +10 % is the best
  measured correction.

Recommendation: S2's staging, prices +10 %, and A5's gates with the cashier by price (S7). PO
decision (§5.4).

**Office** (§4.3):

- The annex is a late, separate purchase: expansion 3, level 15, 2.5 income minutes. A price proxy
  in the bot costs about half a minute of progression.
- From its first hire, the accountant collects every lane's cash in the vault. The vault is one
  stop for all lanes and is never robbed. Its round from the till is 911, against 3,383 in
  layout 8.
- Automatic credit to the balance is a later, separate "bank transfer" achievement that needs PO
  approval.
- Marketing is bought on a pad at the entrance; Manage is optional.
- Exact-once ledger, robbery rules, income-based accountant prices and grandfathered ownership are
  in the contract.
- Before the layout migration, the original save is copied once to `.pre-layout9`. The migration
  writes only after a ledger check, and a rollback path keeps every balance (§7.9).

### 0.2 AP4G-A findings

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

A cap increase is not among them. One candidate, D5, gives +34 % paid orders and +38 % shoppers in
the hall in the 60-minute market, at −40 % revenue per order (−20 % revenue per minute without a
price correction). D5 is the whole combination D1–D4 plus 1.5× arrivals: smaller baskets, five
shoppers per stand, more bays, faster payment and more arrivals.

- Against today the gain is the combination's. Smaller baskets alone lower the shoppers inside
  (24.2 → 19.9).
- Against D4, the arrivals add +32 % orders and +69 % shoppers.
- Shoppers per stand and more bays alone change nothing in a prepared market.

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

§3.1–3.6 describe plan A, the AP4G-A draft. AP4G-A2 measured five alternatives against it
(§3.7–3.8) and recommends plan D, with B2 as the fallback (§3.9–3.10). Plan A's principles stay
valid for every plan except where §3.7 changes them: stand footprint, snake and office position.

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

### 3.5 Trade-offs and further levers (measured in AP4G-A2, §3.8)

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
- Measured in AP4G-A2 (§3.8, plans B, B2 and D): −14 % shopper walk against A with engine stands.

**The checkout block is large.**

- It keeps the 50-slot snake of layouts 7 and 8: 9 columns × 4 rows of overflow at spacing 46.
- Measured snakes stay at 17–22, but 50 shoppers can queue at once.
- A tighter overflow, spacing 38 or 7 columns, would shrink the queue hall by 15–20 %. That needs a
  new `queueSlot` and `queueApproach` for layout 9.
- Measured in AP4G-A2 (§3.8): three rows of 12 with figure clearance, checkout block −14 %.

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
| Marketing              | in the office                                              | **out of the office**: a pad by the entrance (plan D: 1250, 1050); Manage optional (§4.3, O2)                                                                                 |
| Office annex           | —                                                          | 1540, 595: queue hall, at the annex's future door (the top snake row at y 611 passes it only with 30+ shoppers queuing)                                                       |
| Accountant             | in the office                                              | in the annex, in front of the accountant desk (1540, 450)                                                                                                                     |

### 3.7 AP4G-A2: variants measured

The coordinator review of PR #40 asked for a targeted comparison before layout 9 is approved:

- a back-row variant;
- a tighter checkout block that still holds 50 shoppers, with figure clearance;
- no second large jump at expansion 3 (plan A: 638k → 894k, then 1,071k with the second checkout);
- smaller, product-linked steps with no large prepared empty floor;
- the bake station inside the bakery;
- stand footprints at the AP4G-B scale (PR #39) with player clearance.

Six plans are measured with the same purchases, route search and checks. Source of truth:
`tests/ap4ga/proposal.ts` (one generic plan engine; every plan is data). Full report:
`docs/ap4ga-measurements.md`, section "AP4G-A2: plan variants". Plans:
`docs/ap4ga/plans-final.svg`, `plan-D-stages.svg`, `plan-B2-stages.svg`.

| Plan | Idea                                                                                                                          | Stand footprint             | Snake slots 15–49                                       |
| ---- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------- |
| A    | AP4G-A draft (§3.1–3.6, PR #40 at `3e1cd05`): five columns; c3 and c4 open at expansion 3                                     | engine 156 × 88             | layout 8's `compactQueueSlot` (46 apart, rows 38 apart) |
| A1   | A, with c4 opened by the bakery or dairy listing instead of expansion 3                                                       | engine                      | as A                                                    |
| B    | back row: wheat, bread, milk, cheese above the queue hall with their own receiving strip; c4 dropped; annex east of the snake | engine                      | as A                                                    |
| B2   | B with figure clearance; every column opens with the listing of a product it holds                                            | engine                      | three rows of 12, 38 apart, rows 56 apart               |
| C    | AP4G-B department counters in four 360-wide columns, each opened in two halves by its departments                             | AP4G-B counters (see below) | four rows of 9, 42 apart, rows 56 apart                 |
| D    | C's counters in three columns, B's back row for bakery and dairy, B2's snake, small annex east of the queue hall              | AP4G-B counters             | as B2                                                   |

AP4G-B footprints used in C and D (1 m = 100 units, as `toWorld`):

- department counter 270 × 150: two product sections of 135 × 150 (the produce display is 2.68 ×
  1.52 m without its floor crates);
- bakery counter 280 × 180 with the oven inside (AP4G-B bakery 2.86 × 1.76 m with its integrated
  oven; the rear shelf stands on the receiving wall);
- the egg department has one product: one section.

**Clearance rules** (new in AP4G-A2; AP4G-B figures have an arm span of 0.46 m and a line pitch of
0.56 m at the till):

- a figure is 50 wide;
- in front of a stand, the pocket row plus a passing figure need 100;
- next-in-line snake slots at least 38 apart, every other pair of slots at least 50;
- no measured route (supply, shopper, opening loop) passes a gap narrower than 50.

### 3.8 AP4G-A2: measured comparison

**Floor added by each purchase** (hall, receiving and office; only purchases that add floor):

| Plan     | Steps                                                                                                                                                  | Largest step | Expansion 3 step | Final with office |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -----------: | ---------------: | ----------------: |
| Layout 8 | eggs +475k, expansion 1 +177k, expansion 2 +156k (office 688k from the start)                                                                          |         475k |                0 |             1955k |
| A        | expansion 1 +198k, expansion 2 +128k, expansion 3 +256k, second checkout +177k, office +123k                                                           |         256k |             256k |             1194k |
| A1       | expansion 1 +198k, expansion 2 +128k, expansion 3 +128k, bread oven +128k, second checkout +177k, office +123k                                         |         198k |             128k |             1194k |
| B        | expansion 1 +198k, expansion 2 +128k, expansion 3 +128k, wheat +152k, expansion 4 +67k, second checkout +104k, office +46k                             |         198k |             128k |             1136k |
| B2       | expansion 1 +86k, cans +159k, coffee machine +159k, expansion 3 +159k, wheat +156k, expansion 4 +67k, second checkout +104k, office +45k               |         159k |             159k |             1259k |
| C        | corn +148k, expansion 1 +101k, expansion 2 +104k, berries +148k, expansion 3 +104k, wheat +148k, expansion 4 +104k, second checkout +104k, office +92k |         148k |             104k |             1464k |
| D        | corn +148k, expansion 1 +86k, expansion 2 +104k, berries +148k, expansion 3 +104k, wheat +163k, expansion 4 +77k, second checkout +104k, office +45k   |         163k |             104k |             1390k |

Expansions 2–4 add floor in B2, C and D only through the products they list (coffee, carrots,
milk): every module opens with the listing of a product it holds, and the queue hall with
expansion 1.

**Hall by stage** (prepared empty stand places in brackets):

| Plan     |    Start |     Eggs |    Exp 1 |    Exp 2 |     Exp 3 |    Bakery |     Exp 4 | 2nd checkout |    Office |
| -------- | -------: | -------: | -------: | -------: | --------: | --------: | --------: | -----------: | --------: |
| Layout 8 |     459k |     934k |    1111k |    1267k |     1267k |     1267k |     1267k |        1267k |     1267k |
| A        | 312k (2) | 312k (1) | 510k (2) | 638k (1) |  894k (4) |  894k (2) |  894k (0) |    1071k (0) | 1071k (0) |
| B2       | 324k (2) | 324k (1) | 569k (2) | 728k (1) |  887k (0) | 1042k (0) | 1109k (0) |    1214k (0) | 1214k (0) |
| D        | 410k (2) | 410k (1) | 644k (1) | 896k (1) | 1001k (0) | 1164k (0) | 1241k (0) |    1345k (0) | 1345k (0) |

From expansion 1 on, each purchase in D adds 7–20 % of the hall (corn's second column at the start
adds 36 %). A's expansion 3 adds 40 %, with four empty places.

**Walks by stage** (shopper: inside the entrance → stand pocket → snake head; supply: pallet →
staff spot; means over listed stands):

| Walk    | Plan     | Start | Eggs | Exp 1 | Exp 2 | Exp 3 | Bakery | Exp 4 |
| ------- | -------- | ----: | ---: | ----: | ----: | ----: | -----: | ----: |
| Shopper | Layout 8 |   488 |  569 |   677 |  1006 |  1040 |   1042 |  1111 |
| Shopper | A        |   473 |  454 |   624 |   855 |   994 |   1138 |  1245 |
| Shopper | B2       |   532 |  481 |   681 |   944 |  1104 |   1105 |  1165 |
| Shopper | D        |   716 |  574 |   802 |  1157 |  1298 |   1263 |  1295 |
| Supply  | Layout 8 |   467 |  559 |   606 |   480 |   478 |    476 |   527 |
| Supply  | A        |   415 |  529 |   451 |   475 |   456 |    433 |   445 |
| Supply  | B2       |   429 |  552 |   469 |   493 |   476 |    456 |   441 |
| Supply  | D        |   300 |  518 |   457 |   534 |   564 |    543 |   523 |

**Full store** (15 products, second checkout, office):

| Plan | Hall / office | Free sales floor | Supply mean / max | Shopping mean / max | Opening loop | Vault walk | Checkout block | Snake pairs too close | Front aisle min | Narrow routes |
| ---- | ------------: | ---------------: | ----------------: | ------------------: | -----------: | ---------: | -------------: | --------------------: | --------------: | ------------: |
| A    |  1071k / 123k |             77 % |         445 / 643 |         1245 / 2137 |         1618 |        585 |           406k |                    25 |              82 |   27 (gap 12) |
| B    |   1089k / 46k |             76 % |         430 / 643 |         1076 / 1734 |         1618 |        550 |           333k |                    25 |              72 |   24 (gap 12) |
| B2   |   1214k / 45k |             79 % |         441 / 675 |         1165 / 1760 |         1703 |        545 |           349k |                     0 |             100 |             0 |
| C    |   1372k / 92k |             73 % |         566 / 923 |         1642 / 2781 |         1610 |        563 |           364k |                     0 |             100 |             0 |
| D    |   1345k / 45k |             72 % |         523 / 923 |         1295 / 2079 |         1610 |        545 |           349k |                     0 |             100 |             0 |

Layout 8 for reference: hall 1267k plus the 688k office, free sales floor 79 %, supply 527 / 1068,
shopping 1111, opening loop 1690, vault walk 1734.

**Cash collection round** (full store, manager routes from the lane 1 till):

| Plan     | Till → pile 1 → pile 2 → till | Till → vault → till | Vault / piles |
| -------- | ----------------------------: | ------------------: | ------------: |
| Layout 8 |                           853 |                3383 |         3.97× |
| A        |                           853 |                 900 |         1.06× |
| B2       |                           853 |                 911 |         1.07× |
| D        |                           853 |                 911 |         1.07× |

Readings:

1. **Plan A fails the clearance rules.** Its aisles are 82, its service gaps 44, its receiving
   doors 40, and its snake rows 38 apart: 27 measured routes pass a gap of 12. B, which keeps A's
   column pitch, fails for the same reason. A1 removes A's jump but keeps the clearance problems.
2. **The back row works.** It shortens the full store's shopper walk by 14 % against A (B: 1,076
   instead of 1,245) and fills the area above the queue hall instead of a fifth column. In D it
   keeps the AP4G-B counters at 1,295 instead of C's 1,642 with a fourth column.
3. **A tighter snake holds 50 with clearance in less floor.** Three rows of 12 at 38 in line and
   56 between rows (B2, D): checkout block 349k instead of 406k (−14 %), with no slot pair too
   close. Layout 8's overflow (46 apart, rows 38 apart) has 25 pairs closer than a figure.
4. **Product-linked steps remove the jump.** Largest step 159k (B2) and 163k (D) against 256k;
   expansion 3 adds 104k in D (+12 % of the hall) against 256k in A (+40 %). From expansion 3 on,
   B2, C and D have no prepared empty places.
5. **AP4G-B counters cost floor and walking.** D's counters take 48 % more floor per product than
   an engine stand (135 × 150 against 156 × 88, with service gaps sized for figures). The full hall
   is 1.06× layout 8's (0.71× with the office), the free sales floor falls to 72 %, and the shopper
   walk is 1.17× layout 8's. The store looks fuller because the fixtures are larger, not because
   the hall is smaller.
6. **The bake station adds no floor.** In every plan it is inside the bread stand or the bakery
   counter (layout 8: its own solid).
7. **The vault becomes a central collection point.** With both cash piles, the vault round is
   1.06–1.07× the two-pile round in every plan, against 3.97× in layout 8. §4.3 builds the office
   contract on this.

### 3.9 Plan D coordinates

World units, as §3.2. Stands are given by their section centres: a department counter is two
sections of 135 × 150 side by side, the bakery two sections of 140 × 180. Staff spot: section
bottom + 6; shopper pockets: section bottom + 31 (as `tests/ap4ga/proposal.ts`).

**Modules:**

| Module                     | Rect (left, right × top, bottom)                | Area | Opens with                      |
| -------------------------- | ----------------------------------------------- | ---: | ------------------------------- |
| `k0r` receiving            | 960, 1320 × 400, 500                            |  36k | start                           |
| `k0b`, `k0f`               | 960, 1320 × 500, 810 and 810, 1100              | 216k | start                           |
| `front` checkouts          | 1320, 1760 × 740, 1100                          | 158k | start                           |
| `k1r` + `k1b`              | 600, 960 × 400, 810                             | 148k | corn or coffee listed           |
| `k1f`                      | 600, 960 × 810, 1100                            | 104k | coffee listed (expansion 2)     |
| `queue` hall               | 1320, 1800 × 560, 740                           |  86k | expansion 1 (snake slots 15–49) |
| `k2r` + `k2b`              | 240, 600 × 400, 810                             | 148k | strawberry or carrot listed     |
| `k2f`                      | 240, 600 × 810, 1100                            | 104k | carrot listed (expansion 3)     |
| `rBack` receiving + bakery | 1320, 1960 × 185, 285 and 1320, 1680 × 285, 560 | 163k | wheat or milk listed            |
| `dairy`                    | 1680, 1960 × 285, 560                           |  77k | milk listed (expansion 4)       |
| `checkouts` (east)         | 1760, 2050 × 740, 1100                          | 104k | second checkout                 |
| `office` annex             | 1800, 2050 × 560, 740 (vault 1960, 2050)        |  45k | office purchase (§4.3)          |

A module that must open with whichever of two products comes first lists both (the bot's order
varies). Receiving strips are staff only, racks 10 inside their walls, pick line 30 above the
strip's south wall; each column's receiving door is its east service gap (60 wide, `right − 70`
to `right − 10`); the back row's door is at y 285, x 1615–1675.

**Stands and pallets:**

| Department | Products (east section, west section) | Section centres              | Pallet picks (y 470; back row y 255) |
| ---------- | ------------------------------------- | ---------------------------- | ------------------------------------ |
| tomato     | tomato, tomato cans                   | (1172.5, 595), (1037.5, 595) | 1240, 1180                           |
| egg        | egg (one section)                     | (1105, 905)                  | 1120                                 |
| corn       | corn, grilled corn                    | (812.5, 595), (677.5, 595)   | 880, 820                             |
| coffee     | coffee, ground coffee                 | (812.5, 905), (677.5, 905)   | 760, 700                             |
| berry      | strawberry, jam                       | (452.5, 595), (317.5, 595)   | 520, 460                             |
| garden     | carrot, carrot juice                  | (452.5, 905), (317.5, 905)   | 400, 340                             |
| bakery     | bread, wheat (oven inside bread)      | (1540, 385), (1400, 385)     | 1605, 1545                           |
| dairy      | milk, cheese                          | (1747.5, 370), (1882.5, 370) | 1685, 1745                           |

**Checkouts, doors and points:**

- Lanes, counters, cash piles and the first 15 snake slots are layout 8's. Slots 15–49:
  `wideQueueSlot`, three serpentine rows of 12 from x 1345, 38 apart, at y 707, 651, 595.
- Entrance y 1100, x 1060–1180; inside point (1120, 1060). Exits and leave apron as layout 8.
- Office annex: door from the queue hall at x 1800, y 600–680; vault room 1960–2050 with its door
  at x 1960, y 620–680; desk (1880, 600); vault collection point (1930, 650).
- Marketing pad: (1250, 1050), just inside between the entrance and the west exit. It is free floor
  at every stage, 130 from the inside point and 170 from the nearest snake slot. Pads are proximity
  triggers, not solids, so shoppers may cross it.

### 3.10 Recommendation

**Layout 9 base: plan D, if the PO accepts AP4G-B department counters as the stand standard.**
It is the only measured plan that meets every AP4G-A2 point at once:

- back row;
- a 50-slot snake with figure clearance in 349k;
- no jump (largest step 163k; expansion 3 +104k);
- product-linked modules, with no prepared empty places from expansion 3 on;
- the bake station inside the bakery;
- AP4G-B footprints with aisles of 100 and no narrow route;
- a 45k annex with a 545 vault walk.

Its costs are a hall that ends 6 % larger than layout 8's (the larger counters) and a shopper walk
17 % longer. Its 410k start hall is 0.89× layout 8's, not 0.68× as in A.

**Fallback: plan B2, if engine-sized stands stay.** Hall 1214k, shopper walk 1.05× layout 8's,
supply 441 / 675, the same snake and annex. It has the same clearance, but its expansion-3 step
is 159k.

Plan A is not recommended: it fails the clearance rules, and its expansion 3 opens 256k with four
empty places.

Either way, the stand footprint is a product decision: the engine works with any rectangle that
has a staff spot, pockets and a pallet. AP4G-C needs the PO's confirmation of the product details
before it starts (coordinator review).

## 4. Later office: contract proposal

### 4.1 Requirements

From the owner (playtests):

- The office is not present at the start. It is a separate, clearly visible building purchase later
  in the game.
- Accountant and cash vault come much later and must bring a real, large automation benefit.
- Early necessary upgrades must not depend on the office.

The PO's preferred concept (AP4G-A2):

1. a later, standalone office expansion;
2. the accountant collects the takings centrally in the vault;
3. automatic credit to the balance is a later, additional achievement;
4. marketing stays reachable through a physical purchase pad at the entrance;
5. existing saves and balances are kept completely;
6. a concrete rollback with a backup before the layout migration (§7.9).

From the coordinator review: no free automatic banking at the first hire without PO approval. The
contract must also cover robbery and security, an exact-once cash ledger, income-based accountant
costs, grandfathered ownership and rollback.

### 4.2 What the engine does today

**Cash path.** Every step moves an amount from one holder to the next; `OfficeSystem` "never earns
or spends it".

1. A sale's money goes to its lane's cash pile (`cashStacks`).
2. The accountant picks up at most `accountantCapacity` ($100 per level, with the AP2 price
   factor) into its bag (`office.accountant.carrying`).
3. It does the paperwork at the desk (2.4 s), then deposits the bag in the vault (1 s, into
   `office.vault`).
4. The player steps on the vault collection circle: the vault goes to the balance. The circle
   re-arms once the player steps away.

**Robbery** (`SecuritySystem`):

- A thief targets only a register pile that is open, holds cash, has stood unattended for 180 s
  and is more than 180 from the player.
- It steals at most $250 or 25 % of the pile. Loot recovered from a caught thief goes to the
  balance (`security.recovered`); an escaped thief's loot is booked to `security.lost`.
- The vault room admits only the manager and the accountant (`vaultAccessAllows`). The vault and
  the bag are never targets.
- Emptying a pile, by the player or by the accountant, resets its unattended time.

**Accountant price.** Flat: $200 × 1.5^level up to level 5, then ×1.12 per level, up to level 30.
XP bonus: 2 per tier for every 5 orders. With this price the bot buys all 30 levels within minutes
of the gate (§6.1, S-runs in §5.4).

**Save restore.** A bag without a working accountant is put into the vault, never into the balance.

### 4.3 Contract

**O1. Office annex: a new upgrade `office` (AP4 markets only, one level).**

- Gate: expansion 3 and player level 15.
- Price: 2.5 income minutes at the buyer's player level (`incomeScale`, like store capacity).
  Measured as a price proxy in §4.4: $115,540 at level 15.
- Before purchase: no office geometry, no office solids, no vault rule and no office pads. The
  annex site shows a dashed outline with its pad by the annex door in the queue hall, placed clear
  of the snake by AP4G-C.
- Plan D: 1800–2050 × 560–740 (45k) east of the queue hall, vault room 1960–2050, as §3.9. There is
  no manager room and no marketing room.

**O2. Marketing at the entrance.**

- The `customers` upgrade is bought on a pad just inside the entrance (plan D: 1250, 1050).
- The Manage panel stays an optional second way; no purchase requires it.
- Marketing never depends on the office.

**O3. Accountant after the office, at income-based prices.**

- `requires: { office: 1 }`.
- Price candidate: the larger of today's flat price and `(1 + 0.25 × (level − 1))` income minutes
  at the buyer's player level. The hire is then about 1 income minute; level 30 is about 8 income
  minutes.
  - Today the bot reaches level 30 by minute 45 in every late-accountant run.
  - Exact factors after acceptance.
- The XP bonus stays.

**O4. Central collection in the vault: the benefit from the first hire.**

- The accountant empties every open cash pile into the vault, as today. With the annex beside the
  snake, its trip from pile 1 to the vault is 545 instead of 1,734 (plan D, §3.8).
- The player collects all lanes at one point. The vault round from the till is 911, against 853
  for the two piles (layout 8: 3,383).
- What the player gains is not a shorter walk:
  - one stop for every lane;
  - no visits to the piles at all;
  - money that waits safely: the vault is never robbed, and a pile emptied by the accountant
    starts its 180-second robbery timer again.
- No automatic credit at the hire.

**O5. Automatic credit: a later, separate achievement ("bank transfer"). Needs PO approval.**

- A separate one-level upgrade `bankTransfer`.
- Candidate gate: accountant level 10 and player level 30. Candidate price: about 5 income
  minutes.
- Effect: at the end of the deposit step, the bag is credited to the balance instead of the vault,
  with a short "banked $X" event.
  - An existing vault balance stays in the vault until the player collects it. It is never
    converted.
  - The robbery rules do not change.
- Not measured. In the bot runs, player level 30 lies beyond minute 45.

**O6. Robbery and security: rules unchanged, geometry new.**

- Thieves keep targeting unattended register piles only. The bag, the vault and the transfer are
  never targets.
- The annex's vault room keeps `vaultAccessAllows` (manager and accountant only), with its new rect
  and door.
- Thief, police and guard routes use the new geometry. No escape route may cross the vault room.

**O7. Exact-once cash ledger.**

- Every dollar is in exactly one holder: a cash pile, the accountant's bag, the vault, the balance,
  a fleeing thief, or `security.lost`.
- Transfers:
  - pile → balance (player collects);
  - pile → bag (pickup);
  - bag → vault (deposit), or bag → balance (O5);
  - vault → balance (collection);
  - pile → thief → balance (recovered) or `security.lost` (escaped).
- Each transfer subtracts and adds in the same step, with today's safe-integer guards, and emits
  one event.
- A save at any moment holds each amount once. A reload credits nothing twice: a bag is either
  still carried or already deposited, and today's restore rule (bag → vault) stays.
- AP4G-C test: the ledger sum stays constant over a run with accountant, thief, collection and a
  save and reload in every accountant phase.

**O8. Grandfathered ownership** (migration §7.3):

- A save owns the annex (`upgrades.office = 1`, no charge) if it has accountant ≥ 1, a vault above
  0 or a bag above 0.
- Owned accountant levels stay. New gates and prices apply only to buying further levels.
- `bankTransfer` is never granted by migration. A positive vault stays in the vault.
- Marketing levels stay; they never required the office.

### 4.4 Bot timing of the office (price proxy)

The engine has no office. Candidate S5 (§5.4) stands in for it:

- The accountant stays locked until the bot has paid 2.5 income minutes, once level 15 and
  expansion 3 are reached.
- From the gate until that payment, the bot buys nothing else: it saves, as a player would.

It measures the price and its timing, not the annex: no geometry, and the engine's accountant
still walks 1,734 to its vault.

| Event (active / automation)        | S3 (accountant at level 15) | S5 (office proxy)       |
| ---------------------------------- | --------------------------- | ----------------------- |
| Office paid                        | —                           | 27:45 / 28:54, $115,540 |
| Accountant                         | 26:27 / 27:22               | 27:46 / 28:54           |
| Player level 20                    | 32:07 / 33:42               | 32:36 / 34:07           |
| Revenue in 45 minutes              | $10.4M / $6.7M              | $9.5M / $6.3M           |
| Longest stretch without a purchase | 0:42 / 0:42                 | 1:23 / 1:34 (saving)    |

The office fits after expansion 3 and costs about half a minute of progression at level 20.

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
3. Only D5, which adds 1.5× arrivals to D1–D4, brings more customers: +34 % orders and +38 %
   shoppers in the hall at 60 minutes against today, +39 % / +77 % at 20 minutes.
   - These gains belong to the combination, not to the arrivals alone. D4 alone has fewer shoppers
     inside than today (19.8 against 24.2); the arrivals then add +32 % orders and +69 % shoppers
     on top of D4.
   - With smaller baskets, revenue per minute is still −20 % at 60 minutes (+16 % at 20 minutes).
   - The new limits are:
     - parking: 39 bays, 9.3 drive-pasts/min at 60 minutes;
     - one checkout lane: snake 22 at 20 minutes;
     - supply: 32 % empty-stand waits in a new market.
4. In a new market, smaller baskets slow the opening. In D5, expansion 1 comes at 9:28 instead of
   5:24, because early receipts are smaller.

### 5.3 AP4G-A2: the staged combination with A5 automation

A5 (§6) was measured with D4, not D5. The coordinator asked for the whole combination, staged
rather than applied from minute 0:

- higher arrivals;
- smaller baskets;
- parking that follows;
- A5's later automation;
- the demand changes introduced step by step;
- a moderate price correction.

Every S candidate has A5's gates and five shoppers per stand:

- cashier after expansion 1 at $800;
- second checkout after expansion 4 and level 25, at 3 lane minutes;
- accountant at level 15;
- seller hires ×2;
- first stock worker $900.

| Id  | Demand and baskets                                                                                                                                                   | Prices | Other                                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -----: | -------------------------------------------------------------------- |
| E0  | today's engine, no gates (reference)                                                                                                                                 |      — | —                                                                    |
| S0  | D4 from the start (= A5 of §6)                                                                                                                                       |      — | —                                                                    |
| S1  | D5 from the start                                                                                                                                                    |      — | —                                                                    |
| S2  | **staged:** engine values until expansion 1; from expansion 1 D5's baskets, bays (12 + 4 per expansion), 1.0 s payment and 25 arrivals/min; from expansion 2, 30/min |      — | —                                                                    |
| S3  | S2                                                                                                                                                                   |  +10 % | —                                                                    |
| S4  | S2                                                                                                                                                                   |  +20 % | —                                                                    |
| S5  | S2                                                                                                                                                                   |  +10 % | office price proxy (§4.4)                                            |
| S6  | S2                                                                                                                                                                   |  +10 % | first stock worker at the engine price, $450                         |
| S7  | S2                                                                                                                                                                   |  +10 % | cashier without the expansion gate, $800 from the start (diagnostic) |

Prices are the products' base sale prices × the factor. In the engine, department upgrade costs
(quality, hire, speed) follow the base price, so a price correction also raises them. Capacity,
expansion and AP4 staff prices do not change.

Full report: `docs/ap4ga-economy.md`, section "AP4G-A2". About 8 minutes of wall time; no
campaign.

**New market, 45 minutes (bot; active / automation):**

| Measure                                  |               E0 |              S0 |              S1 |              S2 |              S3 |              S4 |              S6 |              S7 |
| ---------------------------------------- | ---------------: | --------------: | --------------: | --------------: | --------------: | --------------: | --------------: | --------------: |
| First cashier                            |      2:44 / 2:51 |   12:22 / 12:26 |   12:03 / 12:09 |   10:25 / 10:49 |     9:57 / 9:57 |   10:26 / 10:26 |     9:57 / 9:57 |     7:05 / 7:00 |
| Expansion 1                              |      5:24 / 8:01 |     9:44 / 9:39 |     9:15 / 9:16 |     7:51 / 8:04 |     7:24 / 7:24 |     7:24 / 7:24 |     7:24 / 7:24 |     7:16 / 7:00 |
| First stock worker                       |     7:37 / 12:47 |   16:23 / 16:08 |   16:05 / 16:00 |   15:04 / 14:53 |   15:06 / 15:06 |   15:27 / 15:27 |   13:11 / 13:11 |   11:18 / 10:52 |
| Expansion 4                              |    18:16 / 22:55 |   23:14 / 23:40 |   22:56 / 23:12 |   22:33 / 22:56 |   21:49 / 21:56 |   22:51 / 22:43 |   21:33 / 21:37 |   19:33 / 19:23 |
| Accountant                               |    10:31 / 15:53 |   28:38 / 29:02 |   28:12 / 28:28 |   27:09 / 28:23 |   26:27 / 27:22 |   27:22 / 27:32 |   26:40 / 26:37 |   24:33 / 24:45 |
| Player level 20                          |    33:29 / 37:39 |   34:59 / 35:39 |   34:28 / 35:08 |   32:51 / 34:42 |   32:07 / 33:42 |   33:02 / 33:42 |   33:30 / 32:27 |   30:28 / 30:59 |
| Paid orders/min                          |      34.0 / 28.8 |     34.6 / 33.0 |     35.7 / 33.8 |     37.9 / 33.8 |     38.5 / 35.1 |     36.6 / 35.0 |     36.4 / 37.1 |     40.1 / 37.1 |
| Items per order                          |      3.76 / 3.45 |     2.61 / 2.56 |     2.60 / 2.57 |     2.73 / 2.67 |     2.72 / 2.69 |     2.72 / 2.70 |     2.70 / 2.70 |     2.79 / 2.78 |
| Revenue per order                        | $12,517 / $5,923 | $3,887 / $3,053 | $4,278 / $3,287 | $5,447 / $3,515 | $5,978 / $4,236 | $5,386 / $4,601 | $4,517 / $4,930 | $7,273 / $5,141 |
| Shoppers in the hall                     |      19.4 / 18.0 |     18.2 / 18.3 |     19.7 / 19.5 |     23.2 / 18.1 |     23.3 / 20.0 |     19.9 / 19.7 |     19.7 / 23.1 |     21.7 / 19.9 |
| Seconds with a shopper at an empty stand |      11 % / 19 % |     24 % / 24 % |     27 % / 28 % |     24 % / 26 % |     25 % / 24 % |     25 % / 24 % |     21 % / 23 % |     16 % / 15 % |
| Staffed lanes scanning                   |      81 % / 79 % |     79 % / 79 % |     81 % / 79 % |     83 % / 80 % |     83 % / 79 % |     82 % / 81 % |     80 % / 84 % |     81 % / 80 % |
| Checkout line wait (s)                   |      15.6 / 17.1 |     13.9 / 15.1 |     13.9 / 14.6 |     18.8 / 12.9 |     18.2 / 15.7 |     13.9 / 14.8 |     15.2 / 19.5 |     16.0 / 15.1 |
| Snake max                                |          18 / 19 |         18 / 19 |         23 / 22 |         25 / 18 |         24 / 23 |         23 / 26 |         20 / 24 |         25 / 25 |
| Drive-pasts/min (no bay)                 |        4.2 / 7.3 |       2.0 / 3.1 |       8.1 / 6.6 |      12.8 / 4.6 |     12.3 / 15.6 |     14.5 / 16.2 |     15.5 / 11.6 |      14.6 / 6.3 |
| Walkouts (all causes; none at checkout)  |            0 / 2 |           0 / 1 |           0 / 3 |           3 / 4 |           2 / 2 |           2 / 2 |           1 / 1 |           0 / 2 |
| Revenue in 45 minutes                    |   $19.2M / $7.7M |   $6.0M / $4.5M |   $6.9M / $5.0M |   $9.3M / $5.3M |  $10.4M / $6.7M |   $8.9M / $7.2M |   $7.4M / $8.2M |  $13.1M / $8.6M |

**Early phase, active (minutes 0–5 / 5–10 / 10–15):**

| Candidate |            Revenue/min |    Items per order | Seconds with a shopper at an empty stand | Drive-pasts/min (no bay) |    Line wait (s) |
| --------- | ---------------------: | -----------------: | ---------------------------------------: | -----------------------: | ---------------: |
| E0        | $279 / $1,749 / $3,635 | 1.58 / 2.21 / 2.89 |                       30 % / 44 % / 23 % |          2.0 / 3.0 / 2.4 | 7.3 / 8.5 / 10.1 |
| S0        |   $146 / $182 / $1,303 | 1.00 / 1.00 / 1.49 |                       32 % / 66 % / 80 % |          0.4 / 1.8 / 3.2 | 6.3 / 10.7 / 8.5 |
| S1        |   $158 / $206 / $1,327 | 1.00 / 1.01 / 1.51 |                       39 % / 70 % / 91 % |        5.8 / 11.8 / 13.8 | 6.6 / 10.5 / 9.1 |
| S2        |   $177 / $270 / $2,101 | 1.49 / 1.50 / 1.69 |                       39 % / 61 % / 87 % |         3.4 / 7.4 / 10.0 | 6.7 / 10.4 / 9.2 |
| S3        |   $190 / $344 / $2,034 | 1.49 / 1.51 / 1.58 |                       44 % / 62 % / 90 % |          4.6 / 8.0 / 7.6 | 6.8 / 10.9 / 7.0 |
| S6        |   $190 / $344 / $2,019 | 1.49 / 1.51 / 1.66 |                       44 % / 62 % / 75 % |          4.6 / 8.0 / 5.0 | 6.8 / 10.9 / 7.2 |
| S7        | $362 / $1,536 / $5,736 | 1.57 / 1.57 / 2.35 |                       35 % / 66 % / 41 % |          3.4 / 6.6 / 8.0 | 6.0 / 9.7 / 10.0 |

**20-minute market, frozen (1 + 4 minutes):**

| Candidate | Shoppers in hall | Paid orders/min | Items per order | Revenue per order | Revenue/min | Drive-pasts/min (no bay) | Snake max | Limiting stage             |
| --------- | ---------------: | --------------: | --------------: | ----------------: | ----------: | -----------------------: | --------: | -------------------------- |
| E0        |             14.0 |            36.8 |            3.35 |              $174 |      $6,397 |                      0.0 |        10 | demand 88 %, checkout 12 % |
| S0        |             12.5 |            36.8 |            2.84 |              $143 |      $5,269 |                      0.0 |         8 | demand 91 %, checkout 9 %  |
| S1, S2    |             24.8 |            51.0 |            2.85 |              $145 |      $7,419 |                      2.3 |        22 | checkout 100 %             |
| S3        |             24.8 |            51.0 |            2.85 |              $162 |      $8,284 |                      2.3 |        22 | checkout 100 %             |
| S4        |             24.8 |            51.0 |            2.85 |              $174 |      $8,876 |                      2.3 |        22 | checkout 100 %             |

**60-minute market, frozen (1 + 4 minutes):**

| Candidate | Shoppers in hall | Paid orders/min | Items per order | Revenue per order | Revenue/min | Drive-pasts/min (no bay) | Snake max | Limiting stage                       |
| --------- | ---------------: | --------------: | --------------: | ----------------: | ----------: | -----------------------: | --------: | ------------------------------------ |
| E0        |             24.2 |            53.0 |            4.87 |           $65,079 |  $3,449,204 |                      0.0 |         9 | demand 79 %, none 18 %, checkout 3 % |
| S0        |             19.8 |            53.5 |            3.13 |           $39,157 |  $2,094,911 |                      0.0 |         8 | demand 100 %                         |
| S1, S2    |             33.5 |            70.8 |            3.12 |           $39,127 |  $2,768,227 |                      9.3 |        18 | parking 100 %                        |
| S3        |             33.5 |            70.8 |            3.12 |           $43,179 |  $3,054,929 |                      9.3 |        18 | parking 100 %                        |
| S4        |             33.5 |            70.8 |            3.12 |           $46,929 |  $3,320,214 |                      9.3 |        18 | parking 100 %                        |

Readings:

1. **Staging protects the opening without giving up density** (S2 against S1). Active /
   automation:
   - expansion 1 at 7:51 / 8:04 instead of 9:15 / 9:16;
   - level 20 at 32:51 / 34:42 instead of 34:28 / 35:08;
   - 23.2 shoppers in the hall instead of 19.7, and 37.9 paid orders/min instead of 35.7
     (active).

   Prepared markets are identical for S1 and S2: from expansion 2 the staged values are D5's.

2. **One checkout lane carries every S candidate to minute 45.**
   - Staffed lanes scan 79–84 % of the time; line wait 13–20 s; snake at most 27 of 50; no
     checkout walkout.
   - With large baskets, a lane alone scanned 87–93 % (A2, §6.1). The later second checkout
     needs the smaller baskets.
3. **Empty stands are the early weak point, and the cause is the cashier's expansion gate, not
   D5.**
   - In minutes 5–10 and 10–15, a shopper waits at an empty stand in 61–70 % and 86–91 % of the
     seconds for S0–S4, against 44 % and 23 % today (E0, active). S0, with smaller baskets and no
     extra arrivals, shows the same.
   - Until the gated cashier comes (≈ 10 minutes), the player is tied to the till. The first
     stock worker follows at ≈ 15 minutes.
   - A cheaper first stock worker (S6, $450) helps only from minute 10: 75 % in minutes 10–15,
     with the worker at 13:11.
   - **Without the cashier's expansion gate** (S7, still $800):
     - the bot hires the cashier at 7:05 (today 2:44) and the first stock worker at 11:18;
     - minutes 10–15 fall to 41 % (S3: 90 %);
     - expansion 4 comes at 19:33 and level 20 at 30:28, the fastest of all runs, today
       included;
     - over 45 minutes the empty-stand share is 16 % (S3 25 %, today 11 %).
4. **Parking becomes the visible limit.**
   - Drive-pasts for want of a bay over 45 minutes: 12–16/min in S2–S7 in active play (5–16 in
     automation play), against 4.2 today.
   - In the prepared 60-minute market: 9.3/min, and parking limits 100 % of the time.
   - Bays grow with expansions (12 + 4 per expansion), carts later. That is honest feedback, but
     it is lost demand. +5 bays per expansion would follow arrivals more closely (not measured).
5. **Prices: +10 % is the best measured correction.**
   - S3 reaches expansion 4 at 21:49 / 21:56 and level 20 at 32:07 / 33:42 (active /
     automation), the earliest of S0–S4 (S4 ties level 20 in automation play).
   - +20 % (S4) slows a new market, because department upgrades cost 20 % more: expansion 4 at
     22:51, level 20 at 33:02.
   - In prepared markets, against today, at 60 / 20 minutes:

     | Candidate | Revenue per minute | Revenue per order (60 min) |
     | --------- | -----------------: | -------------------------: |
     | S2        |      −20 % / +16 % |                      −40 % |
     | S3        |      −11 % / +29 % |                      −34 % |
     | S4        |       −4 % / +39 % |                      −28 % |

     Paid orders are +34 % and shoppers in the hall +38 % at 60 minutes in all three.
6. **New-market revenue at minute 45 falls with every gate**: $6.0–10.4M for S0–S6 and $13.1M for
   S7, against $19.2M today. As in §6.1, this is the income scale's answer to later milestones,
   not a lasting loss: level 20 comes as early as today or earlier.

### 5.4 Proposal (updated in AP4G-A2; for acceptance, exact numbers deferred)

- **Staged introduction (S2's schedule):**
  - until expansion 1, today's baskets, bays, payment and arrivals;
  - from expansion 1:
    - first-stand items 1 + stage, at most 4; second-stand items 1;
    - bays 12 + 4 per expansion;
    - payment 1.0 s;
    - 25 arrivals/min;
  - from expansion 2, 30 arrivals/min.
- **Shoppers per stand:** 5, so that busy stands show small crowds.
- **Prices: +10 %** on base sale prices (S3).
  - +20 % only if department upgrade costs are decoupled from sale prices (AP4G-C). Otherwise it
    slows a new market.
- **Early supply: the cashier by price, not by expansion gate** (S7).
  - The first cashier costs $800 and has no expansion gate. It still comes 4–5 minutes later than
    today (bot: 7:05 against 2:44), and the player is free to restock sooner.
  - Keeping the gate costs minutes 5–15: 62–90 % of the seconds with a shopper at an empty stand.
  - PO decision; the A5-faithful variant is S3.
- **Parking:** as measured (12 + 4); +5 per expansion is an option.
- **The cap stays 50.** Carts keep their role above the bays.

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
3. **Accountant late** (A3): no measurable progression loss. Its price must follow income (§4.3,
   O3).
4. **First seller ×2** (A5): the first seller at 2:49 instead of 0:43. Workers and cashier come
   1–3 minutes later, while expansion 4 and level 20 come at about A4's times.
5. The bot buys marketing at 0:58 in A1–A3, because it cannot buy the gated cashier and the demand
   rule fires. This is a bot rule, not a player need. With D4's bays it comes at 17–19 minutes.
6. **A5 was measured with D4, not D5.** The full combination, staged by expansion, with A5's
   gates, price corrections and an office price proxy, is in §5.3 (S candidates). Its result
   changes one gate: the first cashier by price, not by expansion (§5.4).

### 6.2 Proposal (updated in AP4G-A2)

Bot minutes are lower bounds; a person comes later. None of this raises a small regular quality
upgrade: stand quality, speed, seller speed, carry and worker speed keep their prices. Bot column:
the recommended S7 and the A5-faithful S3 (§5.3), active / automation.

| Step               | Today (bot)   | Proposal                                                                    | Bot: S7 / S3                   |
| ------------------ | ------------- | --------------------------------------------------------------------------- | ------------------------------ |
| First seller       | 0:43          | hire factor ×2 (48): after the first rush, by hand first                    | 2:00                           |
| First cashier      | 2:44 / 2:51   | hire $800; no expansion gate (S7), or after expansion 1 (S3)                | 7:05 / 7:00; 9:57 / 9:57       |
| First stock worker | 7:37 / 12:47  | first $900, growth unchanged                                                | 11:18 / 10:52; 15:06 / 15:06   |
| Office annex       | (start)       | after expansion 3 and level 15, 2.5 income minutes (§4.3, O1)               | proxy 27:45 / 28:54 (§4.4)     |
| Accountant         | 10:31 / 15:53 | after the office, income-based price, central vault (§4.3)                  | right after the office         |
| Second checkout    | 38:13 / 42:50 | after expansion 4 and player level 25, 3 lane minutes; needs §5.4's baskets | after minute 45 in every S run |
| Lanes 3, 4         | level 40/60   | unchanged                                                                   | —                              |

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

9. **Backup and rollback** (AP4G-A2; builds on today's save repository: the AP4 key with
   `.backup`, `.recovery` and `.import-source`, the "KurdMart-backup" export in Settings, and
   `protectOriginal`, which never saves over a market that failed to load).
   1. **Pre-migration copy.**
      - Before the first layout-9 write of a layout-8 market, the original save text is written
        unchanged to a new key, `<AP4 key>.pre-layout9`, together with the build, the time and
        the layout version.
      - It is written once: only if absent, never by autosave, never overwritten.
      - The rolling `.backup` is not enough, because it moves on with every save.
      - If the copy cannot be written (storage full), the migration does not write either. The
        market plays migrated in memory, the layout-8 save stays untouched, and the player sees a
        notice with the Settings export.
   2. **Migrate in memory, then verify, then write.** The migrated state is written only if both
      checks pass:
      - the ledger and ownership check: money, xp, vault, bag, every pile, `security`, every
        upgrade level, `unlockedProducts`, stock, pallets and department states are equal before
        and after;
      - every actor stands on free floor with a route.
   3. **On a failed check:**
      - the save stays layout 8 in storage (`protectOriginal`);
      - the market is repaired once more, with every actor at its safe spawn point (balances are
        position-free) and checked again;
      - if it still fails, the game shows the restore choice of step 5 and saves nothing.
   4. **Downgrade guard (exists today).** An AP4 save whose `layoutVersion` the build does not
      know fails `validateSave`. An older build therefore never reads or overwrites a layout-9
      save.
   5. **Rolling back a release.** If layout 9 has to be withdrawn:
      - **(a) Preferred: a rollback build that reads layout 9.** Geometry is derived from
        purchases, so 9 → 8 is the same position repair in reverse.
        - Balances, levels and stock carry over unchanged.
        - `upgrades.office` stays in the save, unused. Layout 8's office exists from the start, so
          the office price paid is refunded once, visibly, from a recorded `office.paid`. Layout
          9 must therefore record the price it charged.
        - `bankTransfer` is kept and has no effect in layout 8.
      - **(b) Fallback: restore the pre-migration copy.** Settings offers "restore the market from
        before the layout update" while `.pre-layout9` exists.
        - Before confirming, the player sees what is lost: the time and the money since the
          update.
        - The current market goes to `.recovery` first, so the restore itself can be undone.
   6. **Tests for AP4G-C:**
      - the copy is written once and not on later saves;
      - a failed copy blocks the write;
      - a failed check leaves storage byte-identical;
      - 8 → 9 → 8 keeps every balance;
      - restoring the copy makes the market of step 1, with the replaced one in `.recovery`.

## 8. Technical interfaces for ChatGPT (AP4G-B)

The visual slice may use §3.9 (plan D) as fixture data; §3.2 (plan A) is superseded. Production
authority stays with AP4G-C.

**Read-only view for layout 9** (an extension of `Ap4LayoutView`; built fresh per call as today):

```ts
interface Ap4gLayoutView {
  version: 9;
  modules: Array<{
    /** Plan D: k0r, k0b, k0f, k1r, …, front, queue, rBack, bakery, dairy, checkouts, office. */
    id: string;
    kind: 'hall' | 'receiving' | 'office' | 'vault';
    rects: Rect[];
    open: boolean;
    /** What opens it (any of them): for a "coming next" outline and its pad. */
    opens: Array<'start' | 'expansion1' | 'secondCheckout' | 'office' | ProductId>;
  }>;
  /** A department counter: one or two product sections (plan D: 135 × 150, bakery 140 × 180). */
  counters: Array<{
    department: DepartmentId;
    sections: Array<{ product: ProductId; at: Vec2; half: Vec2; listed: boolean }>;
    /** The bakery's oven, inside the bread section. */
    oven?: Rect;
  }>;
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
    door: { axis: 'vertical'; line: 1800; from: 600; to: 680 };
    accountantDesk: Vec2;
    vault: Rect;
    vaultDoor: { axis: 'vertical'; line: 1960; from: 620; to: 680 };
    vaultCollect: Vec2;
  };
  /** Lanes unchanged from layout 8; snake slots 15–49 from `wideQueueSlot`. */
  lanes: CheckoutLaneSpots[];
  queueSlots: Vec2[];
  lot: Ap4LayoutView['lot'];
}
```

Presentation rules (proposal):

- A closed module is not floor. Show at most its outline and its pad.
- An open stand place without a listed product is a "coming next" place.
- The bake station is drawn inside the bakery counter's bread section (no own solid).
- The annex does not exist before its purchase.

**Engine signals for presentation** (no new UI is required):

- the next floor-opening purchase and its pad position;
- office ownership;
- vault deposits and, with the later bank transfer (§4.3, O5), "banked" events (amount, bag →
  balance) for a short effect.

## 9. Open product decisions

1. **Layout 9 base:**
   - plan D (AP4G-B department counters, back row for bakery and dairy);
   - or B2 (engine stands, same back row, snake and annex).

   Plan A is withdrawn (§3.10).

2. **Stand footprint and product details for AP4G-C:**
   - department counters of two 135 × 150 sections;
   - the egg counter as one section;
   - the bakery 2 × 140 × 180 with the oven in the bread section.
3. **Checkout block:** the wide snake (three rows of 12, figure clearance, 50 real slots).
4. **Office annex:** gate (expansion 3 and level 15) and price (2.5 income minutes; proxy measured
   in §4.4).
5. **Accountant:** income-based price (O3) and central vault collection from the first hire (O4).
6. **Bank transfer** (automatic credit, O5): accept it as a later achievement, with its gate and
   price. Nothing auto-credits without this approval.
7. **Marketing:** a pad at the entrance (O2); Manage optional.
8. **Economy:** the staged combination of §5.3 and its price correction (§5.4).
9. **Early supply** (§5.3, reading 3): which protection, if any, before AP4G-C.
10. **Automation gates (A5):**
    - first seller ×2;
    - cashier after expansion 1 at $800;
    - second checkout after expansion 4 and level 25;
    - first stock worker at $900 or $450.
11. **Rollback (§7.9):**
    - the pre-migration copy;
    - a refund of the office price in a rollback build.
12. The offline-warning observation from the playtest is not part of AP4G-A. It needs its own check.

## 10. Risks

| Risk                                                                                                                      | Mitigation                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The income scale amplifies delays. The A5 gates halve a new market's revenue at minute 45 (S0 against E0)                 | Judge by milestones (expansions, level 20), not by revenue at a fixed minute. The staged combination recovers most of it (§5.3)                             |
| Later automation leaves the player alone with till and restocking: stands run empty in minutes 5–15                       | §5.4 early-supply protection; physical playtest with the prepared markets (AP4G-E)                                                                          |
| More arrivals make parking the visible limit: drive-pasts 12–16/min late in a new market, 9.3/min in the 60-minute market | Honest feedback with the cap of 50. Bays could follow arrivals more closely (+5 per expansion; not measured). A cap increase needs measured iPhone evidence |
| A price correction also raises department upgrade costs: +20 % slows a new market                                         | +10 %, or decouple department costs from sale prices in AP4G-C                                                                                              |
| AP4G-B counters make the full hall 6 % larger than layout 8's and the shopper walk 17 % longer (plan D)                   | Accepted as the price of larger fixtures, or plan B2 (5 % longer)                                                                                           |
| In plan D, shoppers reach the back row along the queue hall's west edge and through the tomato column's back aisle        | Measured without narrow gaps (snake slots are not solids). AP4G-C checks the route with a full snake in the physical playtest                               |
| The office price is a proxy, not a measured office                                                                        | AP4G-C measures the real annex with the bot (§11)                                                                                                           |
| Migration moves actors (accountant with money, shoppers in pockets)                                                       | §7 rules and tests, the pre-migration copy and the ledger check before writing (§7.9)                                                                       |
| Sim against fun: bot minutes are lower bounds, and the feel of an achievement is untested                                 | AP4G-E iPhone playtest with the prepared comparison markets                                                                                                 |
| A parallel visual slice diverges from these coordinates                                                                   | §8 interface (plan D); AP4G-C is the authority                                                                                                              |

## 11. Acceptance criteria proposed for AP4G-C

1. **Floor:**
   - floor per stage within ±5 % of §3.8 for the accepted plan;
   - no single purchase adds more than 165k;
   - no prepared empty stand place from expansion 3 on.
2. **Clearance and consistency:**
   - front aisles at least 100;
   - no measured route through a gap under 50;
   - snake pairs as §3.7;
   - `planProblems`-style checks on the production geometry: 0 problems at every stage.
3. **Walks:**
   - supply mean at most 1.2× layout 8's at every stage;
   - vault walk at most 600;
   - player's opening loop at most 1,650;
   - vault round at most 1.1× the two-pile round.
4. **Saves:** every case of §7 tested, including §7.9 (copy once, ledger check, 8 → 9 → 8), with
   exact balances.
5. **Economy:** run `tests/ap4ga-economy.test.ts` against the accepted candidate with the real
   office, and record it in the report.
   - New market (bot): cashier after expansion 1; second checkout not before expansion 4; no
     checkout walkouts; expansion 1 by minute 8; level 20 no later than today (33:29 active).
   - Prepared 60-minute market: paid orders per minute at least +30 % and revenue per order lower
     than today, revenue per minute within −15 %.
6. **Ledger:** exact-once cash ledger over a run with accountant, thief, collection and save and
   reload (O7).
7. **No regression** in Flight or AP2 layouts. The default test run is unchanged.
