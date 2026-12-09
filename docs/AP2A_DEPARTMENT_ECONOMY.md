# AP2A — Department progression and economy (implemented contract)

Status: **implemented, 7 December 2026.** Answers PROG-01–07 of
[AP2_DEPARTMENT_PROGRESSION.md](AP2_DEPARTMENT_PROGRESSION.md). The coordinator approved the
contract at `faf42856` (decisions D1–D13, §13). This revision describes the shipped engine code:

- the generic department system;
- rollout 1 (tomatoes, eggs, corn) and rollout 2 (all 8 families and 15 products);
- AP2 saves (version 3);
- the AP2 goals;
- the income-per-minute data basis (D9).

**Revision B1, 8 December 2026.** The product owner approved two decisions as implemented:

- D11: rewards of about one minute of income;
- D12: the accountant trip from the highest open price factor.

Sales goals now read a saved booked-sales counter (`Ap2State.bookedSales`, §8.1, §8.3). Before,
they used total earned minus the claimed AP2 goal rewards. `SaveSystem.save` now refuses a
market of the other economy before it writes (§9). No curve, staff value or demand changed.
The 8-hour figures in §8.2 and §10 and in `docs/ap2a-simulation-report.md` were measured at
`25498d9`, before B1. §8.3 compares the first two hours before and after.

Every curve value is an approved **playtest value**, not a release value. The AP2 economy is
switched on only by the engine option `economy: 'ap2'` together with an AP2 save. Flight Edition
and AP1 play exactly as before. Nothing in rendering, UI, CSS, `main.ts` or `GameRuntime.ts`
changed: wiring the `ap2-test` mode is coordinator work (§11).

| File                                                                                                                       | Purpose                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/game/data/departmentEconomy.ts`                                                                                       | Department registry (§2.4), curves (§3), exact bulk plans (§4), AP2 state and the state hooks for price, stand space, accountant and sellers.               |
| `src/game/data/departments.ts`                                                                                             | Department contract v2: ids, views, results, engine features (§12). AP1 tomato prototype unchanged.                                                         |
| `src/game/systems/DepartmentSystem.ts`                                                                                     | One service core for AP1 and AP2: staffed stands, per-item service, player help, purchases with x1/x10/MAX and events.                                      |
| `src/game/systems/IncomeMeter.ts`, `EconomySystem.ts`, `CheckoutSystem.ts`                                                 | Income-per-minute data basis (D9, §12.4) and the booked-sales counter (§8.1).                                                                               |
| `src/game/systems/GameEngine.ts`                                                                                           | Option `economy: 'ap2'`, `purchaseDepartmentUpgrade(id, kind, mode)`, `getIncomeRate()`.                                                                    |
| `src/game/systems/SaveSystem.ts`, `src/game/types.ts`                                                                      | Save version 3, mutual refusal and the saved booked-sales counter (§9).                                                                                     |
| `src/game/data/upgrades.ts`, `office.ts`, `src/game/systems/UpgradeSystem.ts`, `CustomerSystem.ts`                         | The single price path, Brand retirement, accountant trip, stand space and staffed stands in AP2.                                                            |
| `src/game/data/laterGoals.ts`, `career.ts`, `src/game/systems/CareerSystem.ts`, `validateCareer.ts`, `BusinessInsights.ts` | AP2 goal list and goal card (§8); `businessMilestones(state)` picks the list of the market.                                                                 |
| `tests/ap2-economy.test.ts`                                                                                                | Registry, curves and x1/x10/MAX on the shipped module.                                                                                                      |
| `tests/ap2-departments.test.ts`                                                                                            | Engine integration: gate, AP1 compatibility, service, rollout 2, purchases and events, prices, Brand, accountant, saves, goals, booked sales, income meter. |
| `tests/ap2-economy-sim.test.ts`, `tests/sim/ap2/ap2Bot.ts`, `tests/sim/ap2/metrics.ts`                                     | Engine smoke test (always) and the opt-in simulation report on production code (`AP2_SIM=<file>`).                                                          |
| `docs/ap2a-simulation-report.md`                                                                                           | The generated report (at `25498d9`, before B1): every run, checkpoint and comparison quoted in §8.2 and §10.                                                |

## 1. Summary

- **Premium Brand is retired in AP2 only.** No global price multiplier, no replacement.
  Flight Edition and the AP1 economy keep Brand unchanged.
- **Each department has exactly three purchases:** product quality, sellers and work speed,
  each as x1, x10 or MAX with exact sums, one atomic debit and fresh re-validation.
- **Quality is the value curve.** Each level adds 20 % of the base price. At 13 quality
  milestones (10, 25, 50, 75, then every 50 up to 500) the department develops automatically:
  - its prices double;
  - it gets one more seller place (up to 6) and four more speed levels;
  - its stands hold four more items (up to +24).
- **Sale stays central.** Stands hand goods into the basket. Revenue, the 50 % personal tip
  and XP still come only from the checkout or drive-through, through the one `salePrice` path.
- **All 15 products in 8 production families** (rollout 2), served per item by sellers at
  each stand of the family. No new products.
- **Saves:** separate AP2 save, version 3. Flight/AP1 and AP2 refuse each other's saves and
  keep the original protected. No migration, no Brand refund.
- **Goals:** AP2 goals replace the Brand goals. Rewards are fixed amounts of about one minute
  of income (D11, approved). Sales goals count only booked sales, a saved counter that no reward
  or other money movement raises (B1, §8.1). The draft's three-minute rewards reinforced
  themselves (first hour 29 % faster). The shipped rewards give a lead that peaks at 11 % and
  fades to 5 % (§8.2, §8.3; 13 % as measured before B1).
- **Income per minute (D9):** `getIncomeRate()`, the booked revenue of the last 60 s of game
  time, with tips and orders, ready for the AP2B display (§12.4).
- **Measured on production code, layout 7, active play with goal rewards (§10):**
  - **Investment rhythm.** First purchase within the first minute; from minute 10 one purchase
    every 0–10 s (median), longest pause ≤ 43 s; after 8 h one per ~30–50 s.
  - **Quality.** q100 after 46 minutes to 1.2 h, q200 after 1.9–2.9 h, q300 after 3.9–6.2 h;
    after 8 h quality 331–395 of 500.
  - **Income.** $200/min at 5 min, $5.2K at 20 min, $1.45M at 1 h, $60.8M at 4 h and $297M
    at 8 h; $47.6B booked in 8 h. Balances stay more than 10⁷ times below the safe-integer
    limit.
  - **AP1 with Brand on the same layout** earns $17.7T in the first hour at Brand level 49
    of 50.
  - **Automation** earns 77 % of the active run after one hour and 92 % after 8 h, with no
    walkouts.
  - **Demand ceiling (D13, accepted for the first prototype).** From about 2 h carts are full
    and orders level off at about 64 per minute; income then grows through quality, not volume.
    From the first hour active work adds only 1–5 % throughput; its lasting gain is the
    checkout tip (+33–46 % revenue). The follow-up work package is mandatory (§14).

## 2. Department model

### 2.1 Three purchases

| Purchase                    | Effect                                                    | Gate                                            |
| --------------------------- | --------------------------------------------------------- | ----------------------------------------------- |
| **Quality** (product level) | Sale price of every stand of the department.              | Cap 500; more milestones can be appended later. |
| **Sellers**                 | Parallel services at **each** of the department's stands. | Seller places = stage + 1, at most 6.           |
| **Speed**                   | One seller's time per item.                               | Open speed levels: 8 at stage 1, +4 per stage.  |

There is no fourth purchase:

- no stand-size purchase;
- no department-wide multiplier;
- no Brand.

Stand space, seller places and speed levels grow only through quality milestones.

### 2.2 Milestones (automatic development)

A **stage** is 1 + the number of milestones reached. Reaching a milestone is part of a quality
purchase. It is never a separate purchase or a wait. Each new stage:

- doubles the department's price factor;
- opens one more seller place (to 6 at stage 5);
- opens four more speed levels;
- adds four items of stand space to every stand of the department (to +24 at stage 7);
  existing stock stays;
- is reported by its own milestone event (§12.3). The renderer may show a visibly bigger
  department; that is AP2B work.

Milestones: `10, 25, 50, 75, 100, 150, 200, 250, 300, 350, 400, 450, 500` (stage 2 … 14).

### 2.3 Service model (staffed stands)

One service core (`serveStand` in `DepartmentSystem.ts`) runs the AP1 tomato stand and every
AP2 stand. The AP1 fixes stay in it:

- progress snaps to complete just before 1, so float steps never stall a service;
- stock is taken once, at completion;
- a slot the player leaves before the first hire keeps its progress.

**Single ownership.**

- A service slot belongs to one shopper; a shopper holds at most one slot in the whole market.
- Slots go to waiting shoppers in stable order (customer id).
- On completion the actual stock is moved into the basket once. Revenue and XP come only at
  the checkout or the drive-through.
- Saves keep the slots. On load a slot survives only if its shopper still waits at that stand
  and still needs goods; at most `max(1, sellers)` slots per stand.

**Time per item (AP2) versus per shopper (AP1).**

| Economy | Service model  | One seller's service of a shopper                                                                                                                                                 | `DepartmentView.serviceDurationMs`                    |
| ------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| AP1     | `'perShopper'` | `departmentServiceMs(speed)`, whatever the basket                                                                                                                                 | that time                                             |
| AP2     | `'perItem'`    | `items × departmentItemMs(department, speed)`: per department 2.6–5.2 s per item at speed 1, 4.5 % faster per level, floor 0.35–0.70 s (AP3C §14.1; was 3.5 s and 250 ms for all) | reference shopper with two items: `2 × itemServiceMs` |

`items` is what the shopper still needs at the stand when the slot is assigned, at most 6.
The reference shopper keeps the AP1 meaning of `serviceDurationMs` ("one shopper, one
seller"): a two-item shopper at speed 1 takes 7 s in both economies.

**Sellers per stand (D6).**

- The seller count applies to **each** open stand of the department. A family with two open
  stands (corn and grilled corn) has `staff` sellers at each, `2 × staff` in total.
- Each stand serves up to `staff` shoppers at once, one per seller. With no seller (the tomato
  department before the first hire) the player is the only server.

**Player help.**

- The player serves or helps at **one** stand at a time: the nearest open department stand
  within `DEPARTMENT_SERVICE_RADIUS` (70) of its service spot. There is no parallel service
  at several stands.
- At that stand the player's own rate (0.75 s per item) adds to slot 0. Before the first hire
  this is the only service; afterwards it speeds a seller up.
- Arriving or leaving never resets or slows a seller's progress, and there is no double
  service or double stock booking.
- At a staffed checkout, help adds the existing assist rate plus the 50 % personal tip
  (unchanged from AP1).

**Stock and empty stands.**

- Service progresses only while the stand has stock.
- The shopper at the head of an empty stand leaves it through the existing out-of-stock path.
- Logistics, harvest, helpers and machines are unchanged.

**Which stands are staffed.** In AP2 every open department stand is a staffed stand: shoppers
wait for service there and never take goods themselves (`ap2StaffedStand`). Positions are the
real stand spots of layout 7 (`standSpot(state, product)`), which AP2 markets always use.

### 2.4 Grouping

One department per **production family**: the raw product (primary) and what is made from it.
Rollout 1 (tomatoes, eggs, corn) was the first implementation step; the shipped registry is
rollout 2, all 8 families, and that is the playtest state. "Rollout" below is the step in which
a stand joined its department.

| Department | Stands                | Rollout             | Starting sellers                                      |
| ---------- | --------------------- | ------------------- | ----------------------------------------------------- |
| Tomatoes   | tomato, tomato can    | 1 (can: 2)          | 0: the player serves until the first hire, as in AP1  |
| Eggs       | egg                   | 1                   | 1 (comes with the purchase that opens the department) |
| Corn       | corn, grilled corn    | 1 (grilled corn: 2) | 1                                                     |
| Coffee     | coffee, ground coffee | 2                   | 1                                                     |
| Berries    | strawberry, jam       | 2                   | 1                                                     |
| Garden     | carrot, carrot juice  | 2                   | 1                                                     |
| Bakery     | wheat, bread          | 2                   | 1                                                     |
| Dairy      | milk, cheese          | 2                   | 1                                                     |

- A department **opens** with the first of its stands to open (the existing product unlock or
  machine purchase). It is never a separate purchase.
- Its quality prices every stand by the same factor, so a tomato can stays 3× a tomato.
- **Later departments start with one seller** (D7 approval). The seller arrives with the
  opening purchase; a save never loses sellers it already has (`syncAp2Departments` only
  raises the count to the starting value).
- No product was added.

## 3. Curves

`P0` is the base price of the department's primary product (tomato $5, egg $7, corn $10,
coffee $12, strawberry $11, carrot $8, wheat $13, milk $14). `q` is quality, `stage(q)` as in §2.2.

| Curve                | Formula                                                                                                          |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Price factor         | `f(q) = (1 + 0.2·(q − 1)) · 2^(stage(q) − 1)`                                                                    |
| Sale price           | `round(basePrice(product) · f(q))`: whole dollars, base price at q = 1, at least +$1 per level for every product |
| Quality q → q+1      | `ceil(6 · P0 · f(q) · 1.01^(q − 1))`: tied to the current price, so the payback time grows slowly                |
| Seller n (n = 0 … 5) | `ceil(12 · P0 · 5^n)`                                                                                            |
| Speed s → s+1        | `ceil(9 · P0 · 1.26^(s − 1))`                                                                                    |
| Seller time per item | `max(250, round(3500 / 1.045^(s − 1)))` ms                                                                       |
| Player time per item | 750 ms                                                                                                           |
| Seller places        | `min(6, stage + 1)`                                                                                              |
| Open speed levels    | `8 + 4 · (stage − 1)`                                                                                            |
| Extra stand space    | `min(24, 4 · (stage − 1))` on top of today's shelf rows                                                          |

The first purchases match the AP1 tomato stand: quality $30, first seller $60, speed $45. All
values live in `AP2_CURVES`; `ECONOMY_REVISION` (now 1) is raised whenever one changes (§9).

### 3.1 Value table

Prices per item and the next quality level's cost (x1). Corn's costs are twice the tomato's, egg's 1.4×; later families scale with their `P0` the same way.

| Quality | Stage | Price factor |  Tomato |     Egg |    Corn | Tomato can |  Cheese | Next quality level: tomato / egg / corn | Seller places | Speed levels | Extra stand space |
| ------: | ----: | -----------: | ------: | ------: | ------: | ---------: | ------: | --------------------------------------: | ------------: | -----------: | ----------------: |
|       1 |     1 |          1.0 |      $5 |      $7 |     $10 |        $15 |     $29 |                         $30 / $42 / $60 |             2 |            8 |                 0 |
|       2 |     1 |          1.2 |      $6 |      $8 |     $12 |        $18 |     $35 |                         $37 / $51 / $73 |             2 |            8 |                 0 |
|       5 |     1 |          1.8 |      $9 |     $13 |     $18 |        $27 |     $52 |                        $57 / $79 / $113 |             2 |            8 |                 0 |
|       9 |     1 |          2.6 |     $13 |     $18 |     $26 |        $39 |     $75 |                       $85 / $119 / $169 |             2 |            8 |                 0 |
|  **10** |     2 |          5.6 |     $28 |     $39 |     $56 |        $84 |    $162 |                      $184 / $258 / $368 |             3 |           12 |                 4 |
|      24 |     2 |         11.2 |     $56 |     $78 |    $112 |       $168 |    $325 |                      $423 / $592 / $845 |             3 |           12 |                 4 |
|  **25** |     3 |         23.2 |    $116 |    $162 |    $232 |       $348 |    $673 |                  $884 / $1,238 / $1,768 |             4 |           16 |                 8 |
|      49 |     3 |         42.4 |    $212 |    $297 |    $424 |       $636 |  $1,230 |                $2,051 / $2,872 / $4,102 |             4 |           16 |                 8 |
|  **50** |     4 |         86.4 |    $432 |    $605 |    $864 |     $1,296 |  $2,506 |                $4,221 / $5,909 / $8,442 |             5 |           20 |                12 |
|  **75** |     5 |        252.8 |  $1,264 |  $1,770 |  $2,528 |     $3,792 |  $7,331 |                $15.8K / $22.2K / $31.7K |             6 |           24 |                16 |
| **100** |     6 |        665.6 |  $3,328 |  $4,659 |  $6,656 |     $9,984 |  $19.3K |               $53.5K / $74.9K / $107.0K |             6 |           28 |                20 |
| **150** |     7 |        1,971 |  $9,856 |  $13.8K |  $19.7K |     $29.6K |  $57.2K |             $260.5K / $364.6K / $520.9K |             6 |           32 |                24 |
| **200** |     8 |        5,222 |  $26.1K |  $36.6K |  $52.2K |     $78.3K | $151.4K |                $1.13M / $1.59M / $2.27M |             6 |           36 |                24 |
| **250** |     9 |       13,005 |  $65.0K |  $91.0K | $130.0K |    $195.1K | $377.1K |                $4.65M / $6.51M / $9.30M |             6 |           40 |                24 |
| **300** |    10 |       31,130 | $155.6K | $217.9K | $311.3K |    $466.9K | $902.8K |             $18.30M / $25.62M / $36.59M |             6 |           44 |                24 |
| **400** |    12 |      165,478 | $827.4K |  $1.16M |  $1.65M |     $2.48M |  $4.80M |             $263.1M / $368.3M / $526.2M |             6 |           52 |                24 |
|     499 |    13 |      412,058 |  $2.06M |  $2.88M |  $4.12M |     $6.18M | $11.95M |                $1.75B / $2.46B / $3.51B |             6 |           56 |                24 |
| **500** |    14 |      825,754 |  $4.13M |  $5.78M |  $8.26M |    $12.39M | $23.95M |                                 – (cap) |             6 |           60 |                24 |

Bold rows are milestones.

**Total quality spend to reach a level (tomato):**

|  q10 |    q25 |    q50 |    q100 |   q150 |   q200 |  q300 |   q400 |   q500 |
| ---: | -----: | -----: | ------: | -----: | -----: | ----: | -----: | -----: |
| $515 | $4,998 | $40.7K | $705.8K | $5.03M | $24.7M | $438M | $6.58B | $91.0B |

**Sellers** (tomato / egg / corn); seller places open with the stage:

| Seller   |              1st |                2nd |                      3rd |                      4th |                      5th |                         6th |
| -------- | ---------------: | -----------------: | -----------------------: | -----------------------: | -----------------------: | --------------------------: |
| Cost     | $60 / $84 / $120 | $300 / $420 / $600 | $1,500 / $2,100 / $3,000 | $7,500 / $10.5K / $15.0K | $37.5K / $52.5K / $75.0K | $187.5K / $262.5K / $375.0K |
| Opens at |          stage 1 |            stage 1 |                      q10 |                      q25 |                      q50 |                         q75 |

Later departments get their first seller with the purchase that opens them, so their first paid seller is the 2nd in this table.

**Speed** (tomato / egg / corn):

| Speed level          |       1 |      2 |      4 |              8 |     12 |     16 |     20 |     28 |      40 |     52 |     60 |
| -------------------- | ------: | -----: | -----: | -------------: | -----: | -----: | -----: | -----: | ------: | -----: | -----: |
| Seller time per item |  3.50 s | 3.35 s | 3.07 s |         2.57 s | 2.16 s | 1.81 s | 1.52 s | 1.07 s |  0.63 s | 0.37 s | 0.26 s |
| Next level (tomato)  |     $45 |    $57 |    $91 |           $227 |   $572 | $1,442 | $3,633 | $23.1K | $369.5K | $5.92M |      – |
| Open from            | stage 1 |        |        | stage 1 (last) |    q10 |    q25 |    q50 |   q100 |    q250 |   q400 |   q500 |

Why these shapes:

- **Quality is the main sink and the main value curve.**
  - A level costs a fixed number of sales at the current primary price:
    `6 × 1.01^(q − 1)` items, so 16 items at q100, 118 at q300 and 865 at q500.
  - The time to earn the next level therefore grows slowly and smoothly with q, never with a
    sudden wall.
  - At a milestone the price doubles, and so does the next level's cost. The milestone is the
    big jump in income; the ratio of cost to price stays smooth.
- **Sellers are few and expensive (×5 each)** but open with the stage. Each seller is a clear
  decision that a queue at the stand makes visible.
- **Speed is cheap and frequent early.** It covers the "small, meaningful investment" between
  quality levels while the stand is the bottleneck.

## 4. Bulk purchases (x1, x10, MAX)

`planBulk(definition, department, kind, mode, money)` returns `{ levels, cost, gated }`:

- **x1 and x10** buy that many levels, or fewer when a gate comes first:
  - the gates are the quality cap, the seller places and the open speed levels;
  - the purchase goes through only when the whole summed cost is affordable.
- **MAX** buys as many levels as the money covers, up to the gate.
- **Milestones are not gates (D8).** A purchase may cross several milestones; the department
  develops once for every milestone crossed, in the same purchase.
  - Seller places and speed levels opened by a milestone are **not** bought in the same
    purchase: x10/MAX of one kind never changes another kind.
- **Cost** is the exact sum of the single-level costs, each rounded up to whole dollars. No
  closed-form approximation, so x10 always equals ten x1 purchases.
  - The loop stops before any sum would leave the safe integers.
- **Atomic and re-validated.** `purchaseDepartmentUpgrade(id, kind, mode)` re-plans from the
  current state and the current balance at execution; UI cost labels are informational only.
  - The ledger debits the sum in one step.
  - If the gate, the plan or the debit fails, nothing changes: no level, no money, no event
    except a `notice`.
  - On success the levels, the exact cost and the crossed milestones come back in the result
    and in the events (§12.3).

## 5. Economy flow and bottlenecks

- **One settlement path.**
  - Checkout, drive-through and career contracts keep calling `salePrice(state, product)`.
  - In AP2 that function returns `ap2SalePrice`: the department's quality price, never Brand.
  - Contract rewards and drive-through orders therefore follow department progress
    automatically.
  - There is no second price function and no basket quote.
- **Checkout is the shared bottleneck.** Store purchases are unchanged: checkout speed, second
  checkout, carts, marketing, helpers, expansions and machines. With AP2 stands, the checkout
  serves bigger and more valuable baskets.
- **Stands are the second bottleneck.** Sellers and speed decide how many shoppers a stand
  serves per minute; quality decides what each item is worth.
- **Active play.**
  - Help at a stand: 0.75 s per item on top of the sellers.
  - Help at the checkout: assist rate and 50 % tip.
- **Automation.** Sellers, cashier, helpers and the accountant keep the market earning
  without the player.
- **Accountant (D12).**
  - AP1/Flight: `level × 100 × 1.5^brand`, unchanged.
  - AP2: `floor(level × 100 × highest price factor of the open departments)`. The product
    owner approved the highest factor as the basis (B1).
  - The trip size never shrinks. Quality never falls, and a newly opened department starts at
    factor 1, which can never lower the maximum. (The mean factor of the draft would have
    dropped whenever a new department opened.)
  - Cash the accountant already carries is never cut, not even by a save that loads into a
    smaller capacity: it is restored as saved and delivered in full.

## 6. Premium Brand retirement (AP2 only)

Implemented as planned. Flight Edition and AP1 keep Brand unchanged.

| Consumer                                                                               | Flight / AP1                             | AP2 (implemented)                                                                                                                                          |
| -------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `upgrades.ts` `brand` upgrade (×1.5 per level, max 50)                                 | Purchasable from expansion 1.            | `upgradeAvailable` false (`brandRetired`): no pad, no purchase. A direct `purchaseUpgrade('brand')` is refused with a notice. The id stays in `UpgradeId`. |
| `upgrades.ts` `salePrice`                                                              | Base × 1.5^brand × tomato quality (AP1). | `ap2SalePrice`: base × department price factor; no Brand factor.                                                                                           |
| `office.ts` accountant trip                                                            | `level × 100 × 1.5^brand`.               | Highest open department price factor (§5).                                                                                                                 |
| `laterGoals.ts` Brand goals 10–50                                                      | Money rewards $25K … $2.5T.              | Not in the AP2 goal list (§8).                                                                                                                             |
| `laterGoals.ts`, `career.ts` goal cards                                                | "Launch / Grow your premium brand".      | Department card: next milestone of the cheapest department, pointing at its stand.                                                                         |
| `CheckoutSystem.ts`, `DriveThroughSystem.ts`, `CareerSystem.ts`, `DepartmentSystem.ts` | Call `salePrice`.                        | No change: they follow the single path.                                                                                                                    |
| `main.ts` store text, `src/i18n/office.ts` Brand copy                                  | Brand and accountant labels.             | Coordinator: hide the Brand row in AP2 (§11). **Not changed by Claude.**                                                                                   |

Rules:

- A Brand level stored in a save is never deleted, refunded or converted (D10). AP2 markets
  start with Brand 0 and cannot buy it; an AP2 save never holds a Flight or AP1 market (§9).

## 7. Safe integers

- **Item prices.** The dearest item at the cap (bread, quality 500) costs $29.73M. A full
  six-item basket is $178.4M, or $267.5M with tip: more than 10⁷ times below
  `Number.MAX_SAFE_INTEGER` (9.0 × 10¹⁵).
- **Upgrade costs.**
  - The dearest single level is the last dairy quality level: $4.91B.
  - Summed MAX plans are capped by the safe-integer check in `planBulk`.
  - The unit test asserts every possible plan stays below `MAX_SAFE_INTEGER / 1000`.
- **Balances.** The ledger keeps clamping balances (`EconomySystem`). The longest simulated runs (8 h) peak at $768M cash or vault, with up to $47.7B earned in total (§10.5).
- **Later milestones.** Appending them (for example to 1000) multiplies prices by 2 per
  milestone. Twenty more milestones would reach about 10¹³ per item, so the curve would need a
  gentler step past 500. That is a later decision.

## 8. XP, levels and goals

- **XP per order** stays `5 + 2 × items`. It counts items, not money, so AP2 prices do not
  change levelling. Player-level gates on store upgrades and order gates on expansions
  (20/65/140/260) and the drive-through (10) are unchanged.
- **Goal list.** `businessMilestones(state)` returns `AP2_BUSINESS_MILESTONES` in an AP2
  market and `BUSINESS_MILESTONES` otherwise. Career, validation, business insights and the
  goal card all read it. The chapter goals are shared; the advanced list differs.
- **No goal blocks a purchase.** Milestones and goals reward; they never gate.

### 8.1 AP2 goals (D11)

The Brand goals and the Brand-scale rewards ($25K … $2.5T) are gone in AP2. The list mixes
department development with the earned and orders goals, re-measured on the AP2 curve.

In list order (the order in which the simulation reaches them). Rewards are fixed amounts;
"income then" is the income meter's last minute in the active run **without** department rewards
when the goal was first complete.

| Goal                     | Condition                          |   Reward |   XP | Reached (no department rewards) | Income/min then |
| ------------------------ | ---------------------------------- | -------: | ---: | ------------------------------: | --------------: |
| `orders-100`             | 100 paid orders                    |     $500 |  150 |                            7:10 |            $471 |
| `ap2-quality-10`         | One department at quality 10       |     $500 |  200 |                            9:28 |            $442 |
| `full-market`            | All four store expansions          |  $25,000 |  400 |                           24:58 |          $25.0K |
| `ap2-quality-50`         | One department at quality 50       |  $33,000 |  500 |                           28:26 |          $32.6K |
| `made-here`              | All seven machines                 |  $65,000 |  600 |                           31:58 |          $66.6K |
| `ap2-every-stage-3`      | Every department at stage 3 (q25)  |  $70,000 |  800 |                           34:18 |          $67.3K |
| `ap2-earned-1000000`     | $1M of booked sales                | $125,000 |  500 |                           38:12 |         $124.2K |
| `ap2-orders-1000`        | 1,000 paid orders                  | $190,000 |  800 |                           42:03 |         $187.4K |
| `ap2-two-lanes`          | Second checkout                    | $330,000 | 1000 |                           48:36 |         $330.7K |
| `ap2-full-team`          | Six sellers in one department      | $200,000 |  800 |                  not within 8 h |               – |
| `ap2-quality-100`        | One department at quality 100      |    $530K | 1000 |                           54:37 |         $532.7K |
| `ap2-every-stage-6`      | Every department at stage 6 (q100) |    $1.9M | 1500 |                          1:20 h |          $1.88M |
| `ap2-earned-100000000`   | $100M of booked sales              |    $4.5M | 1200 |                          1:39 h |          $4.51M |
| `ap2-orders-5000`        | 5,000 paid orders                  |   $12.5M | 2500 |                          2:22 h |         $12.46M |
| `ap2-quality-250`        | One department at quality 250      |     $20M | 2500 |                          2:56 h |         $20.39M |
| `ap2-earned-10000000000` | $10B of booked sales               |    $125M | 3000 |                          5:15 h |        $126.37M |
| `ap2-quality-500`        | One department at the quality cap  |    $300M | 5000 |                  not within 8 h |               – |

- The shared chapter goals stay as they are. `orders-100`, `full-market` and `made-here` keep
  their ids but carry AP2 rewards in the AP2 list. In AP2, "department" means a production
  family, so `full-market` says "Expand the store all four times".
- **Sales goals count booked sales** (`ap2BookedSales(state)`, which reads
  `Ap2State.bookedSales`; B1, §8.3):
  - **counted:** every paid order booked at checkout 1, checkout 2 or the drive-through, tips
    included. This is the income meter's definition (§12.4). The counter rises once per
    successful booking, in `EconomySystem.deposit`;
  - **never counted:** chapter, department and contract rewards, collecting cash piles or the
    vault, recovered cash and any other money movement;
  - **refused bookings** (closed cash point, invalid amount, past the safe-integer limit) change
    nothing.
- `ap2-full-team` pays less than the hires it asks for ($234K for tomato sellers 3–6), so
  hiring for the reward never pays. The bot never needs six sellers within today's demand
  ceiling (§14).
- `ap2-quality-500` is about one minute of the income after 8 h; the cap itself comes later.
- XP rewards are unchanged from the draft. XP counts items, so they bridge the long late-game
  levels as in Flight.

### 8.2 Reward check: no self-reinforcing acceleration

A reward speeds the market up only through the purchases it pays for. The acceleration
reinforces itself if a reward makes the next reward come sooner **and relatively bigger**: then
the lead grows from goal to goal instead of fading. The check compares the active run with goal
rewards claimed against the same run without department rewards (chapter goals claimed in
both), on production code.

**Finding with the draft rule (about three minutes of income per goal):** the rewards fed
themselves.

- **Sales goals counted rewards.** The earned goals read `totalEarned`, which includes the
  rewards. `ap2-earned-1000000` came 10 minutes early, at 4.5 minutes of income instead of 3.
- **Goals cluster around minute 22–28.** Store expansions, machines and the first quality
  goals have fixed costs or nearby thresholds. Reached sooner, they paid out at lower income:
  up to 3.8 minutes of income each.
- **Result.** At minute 30 the claimed rewards ($954K) equalled the sales ($981K). Booked sales
  reached $1M and $10M 27–29 % sooner, and the first hour ran almost a third faster than the
  pacing that was reviewed.

**Rules now in the code:**

- **Fixed amounts.** Every reward is a constant in `AP2_MILESTONES`, never a share of income,
  balance or price. Reaching a goal sooner never makes its reward bigger.
- **Sales goals ignore rewards.** They read the booked-sales counter (§8.1), so no reward can
  complete a sales goal. Until B1 they read total earned minus the claimed AP2 rewards, which
  still counted chapter and contract rewards (§8.3).
- **About one minute of income.** Each amount is about one minute of the income measured
  without department rewards when the goal is reached. A reward buys a short burst of
  upgrades: noticeable, but it moves the market only about a minute ahead.
- **Each goal once.** Claimed goals stay claimed.

**Measured (active bot, 8 h, production code) at `25498d9`, before B1.** Time until booked
sales (goal rewards not counted) first reached each amount. §8.3 has the corrected values for
the first two hours. Percentages are the time saved against the run without
department rewards. The two middle columns are calibration experiments
(`AP2_SIM_CALIBRATE=claimed`, rewards scaled in the test process only); the last column is the
shipped code.

| Booked sales | No department rewards | 3 min, sales goals count rewards (draft) | 3 min, sales goals count sales | ~1 min, sales goals count rewards | **Shipped: ~1 min, sales only** |
| -----------: | --------------------: | ---------------------------------------: | -----------------------------: | --------------------------------: | ------------------------------: |
|         $10K |                 14:21 |                              13:09 (8 %) |                    13:09 (8 %) |                       13:48 (4 %) |                 **13:48 (4 %)** |
|        $100K |                 24:57 |                             22:04 (12 %) |                   22:04 (12 %) |                       22:48 (9 %) |                 **22:48 (9 %)** |
|          $1M |                 38:12 |                             27:50 (27 %) |                   28:17 (26 %) |                      33:38 (12 %) |                 **34:36 (9 %)** |
|         $10M |                 59:40 |                             42:04 (29 %) |                   42:56 (28 %) |                      51:31 (14 %) |                **51:41 (13 %)** |
|        $100M |                1:39 h |                            1:19 h (20 %) |                  1:19 h (20 %) |                      1:31 h (8 %) |                **1:31 h (8 %)** |
|          $1B |                2:56 h |                            2:30 h (15 %) |                  2:30 h (15 %) |                      2:44 h (7 %) |                **2:43 h (7 %)** |
|         $10B |                5:15 h |                             4:46 h (9 %) |                   4:50 h (8 %) |                      5:02 h (4 %) |                **5:00 h (5 %)** |

| Minute | Booked sales, rewards claimed | No department rewards | Ratio |
| -----: | ----------------------------: | --------------------: | ----: |
|     10 |                        $3,606 |                $3,457 |  1.04 |
|     20 |                        $38.1K |                $27.2K |  1.40 |
|     30 |                       $382.9K |               $287.6K |  1.33 |
|     60 |                       $19.57M |               $10.24M |  1.91 |
|    120 |                      $289.27M |              $214.01M |  1.35 |
|    240 |                        $4.27B |                $3.46B |  1.24 |
|    480 |                       $47.58B |               $42.34B |  1.12 |

**Result: no self-reinforcing acceleration with the shipped rewards.**

- **The lead fades.** Time saved peaks at 13 % around the first hour (11 % after the B1
  measurement correction, §8.3) and falls to 7 % at
  $1B and 5 % at $10B. The sales ratio peaks at 1.91 after one hour and falls to 1.12 after
  8 h. A self-reinforcing loop would make both grow.
- **Rewards stay small when claimed early.** With rewards claimed, a goal paid 0.6–1.8 minutes of
  the income at the moment it was claimed: 1.8 for the store expansions, which fixed store
  prices let the bot finish early, and 0.7–1.1 for every goal from minute 35 on. With the draft
  rule, single goals paid up to 4.5 minutes.
- **The lead is a time shift, not faster growth.** Each claimed goal moves the market about a
  minute ahead. The lead in minutes grows slowly with every goal (8 minutes after one hour,
  15 minutes after five hours: about one minute per goal claimed by then). The market with
  rewards does not grow faster afterwards: ×11 from hour 4 to hour 8, against ×12 without.
- **What remains is the early cluster.** Expansions, machines, the first quality goals and the
  second checkout come between minute 22 and 50, so the first hour is 9–13 % faster than the
  pacing reviewed in the draft. All AP2 pacing figures in §10 include the rewards.
- **The draft rule's acceleration came mainly from the reward size.** Counting sales instead of
  rewards removed the worst single loop (`ap2-earned-1000000`), but with three-minute rewards
  the first hour stayed 28 % faster.
- Both runs claim the shared chapter goals ($810 in total), so the comparison isolates the
  department goals.

### 8.3 B1: booked-sales counter (short comparison)

**Defect.** Until B1, `ap2BookedSales` was total earned minus the claimed `AP2_MILESTONES`
rewards. Total earned also contains the shared chapter rewards ($810 in all) and every contract
reward, so these counted as sales for the sales goals. A contract reward could bring a sales goal
closer: a small form of the loop that D11 rules out.

**Fix.**

- `Ap2State.bookedSales` is a saved counter, defined in §8.1.
- `EconomySystem.deposit` is the only booking point for checkout 1, checkout 2 and the
  drive-through, and the only place the counter rises.
- `canDeposit` refuses a booking that would take the cash pile, total earned or the counter past
  `Number.MAX_SAFE_INTEGER`. A refused booking changes nothing.
- No balance, total or claimed goal changes; nothing is recalculated retroactively.

**Short comparison.** Active bot, rewards claimed, first 120 minutes. The simulation is
deterministic and the code is the same except B1.

- **Before:** `ac51fb9`, which has the same game code as `25498d9`.
- **After:** this revision.
- **Not re-run:** the 8-hour campaign.

| First 120 minutes                                                    | Before B1                                           | After B1  |
| -------------------------------------------------------------------- | --------------------------------------------------- | --------- |
| Goals reached (12 of 17) and their times                             | `orders-100` 7:10 … `ap2-earned-100000000` 1:31 h   | identical |
| `ap2-earned-1000000` complete                                        | 34:59                                               | 34:59     |
| Checkpoints 5–120 min: sales, rewards, income/min, department levels | 120 min: $289.27M sales, $7.77M rewards, $8.74M/min | identical |

**Why the market plays the same.** The bot takes no contracts, so before B1 only the $810 of
chapter rewards counted as sales. At the $136K per minute of income around the $1M goal, that
is less than one second. The 1-second probe does not show it, and the bot buys the same
upgrades in the same order. In real play every contract reward also counted; B1 removes both.

**Measurement correction: sales thresholds.** The simulation's own sales probe was also
indirect before B1. It subtracted goal rewards only at each checkpoint, so a reward claimed
since the last checkpoint counted as sales until the next one. The "booked sales reached"
times in §8.2 are therefore a little early. The simulation now reads the counter.

| Booked sales | No department rewards | Shipped, before B1 (§8.2) | **Shipped, after B1** |
| -----------: | --------------------: | ------------------------: | --------------------: |
|         $10K |                 14:21 |               13:48 (4 %) |       **13:54 (3 %)** |
|        $100K |                 24:57 |               22:48 (9 %) |       **23:37 (5 %)** |
|          $1M |                 38:12 |               34:36 (9 %) |       **34:59 (8 %)** |
|         $10M |                 59:40 |              51:41 (13 %) |      **52:59 (11 %)** |
|        $100M |                1:39 h |              1:31 h (8 %) |      **1:31 h (8 %)** |

The run without department rewards was repeated after B1 and gave the same times as in §8.2,
the same checkpoints and the same goal times. Percentages are the time saved against that run.

**Result.** The time saved by the department rewards peaks at about 11 % within the first two
hours, not 13 %. From $100M it is unchanged at 8 %. The later thresholds ($1B, $10B: 7 % and
5 %) were not re-measured; there each checkpoint segment's rewards are a few per cent of
sales, so the probe error is small. The conclusion of §8.2 stands: the lead fades and the
rewards do not reinforce themselves.

## 9. Saves (D10)

**A separate AP2 save, version 3, no automatic migration and no Brand refund.**

|              | Flight Edition                | AP1 playtest               | AP2 playtest                                              |
| ------------ | ----------------------------- | -------------------------- | --------------------------------------------------------- |
| Vite mode    | default                       | `ap1-test`                 | `ap2-test` (coordinator, §11)                             |
| Storage key  | `mini-market-manager.save.v1` | `….save.v1.ap1`            | `….save.v1.ap2`                                           |
| Save system  | `new SaveSystem(repo)`        | `new SaveSystem(repo)`     | `new SaveSystem(repo, 'ap2')`                             |
| New market   | `createInitialState()`        | `createInitialState()`     | `createInitialState('ap2')`                               |
| Save version | 2                             | 2                          | **3**, with `economy: 'ap2'`, `economyRevision` and `ap2` |
| Engine       | default (layout 6)            | `{ ap1: true, layout: 7 }` | `{ economy: 'ap2' }`: AP1 features and layout 7 implied   |
| Account sync | on                            | off (empty API URL)        | off                                                       |
| Brand        | yes                           | yes                        | no                                                        |

Implemented rules:

1. **The engine refuses a mismatch.** `new GameEngine(state, { economy: 'ap2' })` throws
   unless `state` is an AP2 market (version 3 with `ap2`), and an AP2 market throws without
   the option. No market changes economy silently.
2. **Mutual refusal of saves.** `validateSave(value, economy)` and `saveMatchesEconomy`:
   - Flight/AP1 (`'flight'`, the default) accepts versions 1 and 2 only, exactly as before.
     An AP2 save loads there as "unsupported version": the original is kept as a protected
     copy and never overwritten (`SaveSystem.load`, `protectOriginal`).
   - AP2 (`'ap2'`) accepts only version 3 with `economy: 'ap2'` and an `economyRevision` from
     1 to the build's `ECONOMY_REVISION`. A Flight/AP1 save, or one from a newer curve
     revision, is refused the same protected way.
   - Backup import (`previewImport`, used by file import and cloud restore) refuses the other
     economy with "This backup is from a market without departments. Your market has not
     changed." (AP2 build) or "This backup version is not supported. Your market has not
     changed." (Flight/AP1 build).
3. **The AP2 build never touches Flight or AP1 data.** It uses its own key, so their saves,
   backups and recovery copies stay byte-identical. Account sync stays off in the test mode,
   so no AP2 data reaches the server.
4. **Loading repairs, never invents.** Department levels are clamped to the curves (quality
   1–500, speed to the open levels, sellers to the seller places), services are kept only as
   described in §2.3, and the stand space follows the stage. The AP1 `departments` record of an
   AP2 market stays at its defaults.
5. **Balancing revisions.** `economyRevision` records the curve version a save was made with.
   When the curves change during the playtest, `ECONOMY_REVISION` rises; an older save keeps its
   levels and balance and plays on the new curve. Nothing is re-priced or refunded
   retroactively.
6. **Booked sales are saved (B1).** `ap2.bookedSales` is part of the save, the backup and the
   import. Loading keeps it as a whole number from 0 to the save's `totalEarned`: booked sales
   are part of total earned and never exceed it. Save version and `ECONOMY_REVISION` stay as
   they are, because the curves did not change.
7. **Internal AP2 test saves from before B1** have no `ap2.bookedSales`. AP2 has not been
   released, so only internal test saves can lack the counter. Such a save loads with the
   counter at 0:
   - the sales goals (`ap2-earned-…`) count sales booked from then on;
   - goals already claimed stay claimed;
   - money, cash piles, vault, total earned and every other value load unchanged;
   - no sales are reconstructed from total earned, because total earned contains rewards.
8. **Saving checks the economy first.** `SaveSystem.save` refuses a market that does not match
   its economy (`saveMatchesEconomy`) before it reads, backs up or writes anything:
   - status `invalid`, an error text, and the store and its backup unchanged;
   - the Flight/AP1 build saves no AP2 market, and the AP2 build saves no Flight/AP1 market
     and no version 3 market without `ap2`;
   - the same check now also refuses, on load and save, a version 1 or 2 record that carries
     AP2 data (`economy` or `ap2`). Both fields are new in this PR, so no released save has them.

   Loading already refused such saves; this closes the write path, for example a state passed
   in from the wrong engine.

**Later, only after a product-owner policy:** an explicit "Start AP2 from this market" action
could copy a Flight/AP1 save into the AP2 key and keep the original as recovery. Options to
decide then: (a) fresh start only; (b) keep store purchases, machines, money and statistics,
with departments starting at quality 1 and the Brand level kept in a legacy record without
effect; (c) any Brand compensation. This PR makes no conversion.

## 10. Simulation on production code (layout 7)

### 10.0 Setup

- **Version.** The figures in §10 and in `docs/ap2a-simulation-report.md` were measured at
  `25498d9`, before B1. The market plays the same after B1 (§8.3). Only the report's sales
  thresholds came out slightly early; there the simulation now reads the counter.
- **Engine.** `new GameEngine(createInitialState('ap2'), { economy: 'ap2' })`: the shipped AP2
  market on layout 7, 50 ms steps, deterministic.
- **No mocks.** No price, accountant or service function is replaced and no engine system is
  swapped. Prices, service, purchases, goal rewards and the income meter are production code.
  The test-only prototype of the draft (`tests/sim/ap2/economy.ts`, `state.ts`, `market.ts`) is
  deleted.
- **Bot** (`tests/sim/ap2/ap2Bot.ts`). It reads only the engine contract
  (`getDepartmentViews()`, `departments.servicePosition`, `purchaseDepartmentUpgrade`):
  - **active:** harvests, stocks, serves, helps at the longest line (checkout or stand) and
    collects cash;
  - **automation:** hands off once the checkout, a helper and every stand are staffed; then it
    only collects cash and invests;
  - **investing:** x1 only, never Brand (AP2 does not offer it). Openers, the goal card and
    bottlenecks come first; while saving, it buys quality levels by return. Sellers and speed
    only where a line forms;
  - **goals:** it claims every goal of the market's list as soon as it is complete, or with
    `claimGoals: false` only the shared chapter goals (the D11 comparison).
- **Runs** (rollout 2, 8 h each): active with goal rewards (the playtest state), active
  without department goal rewards, and automation with goal rewards.
- **Probe** (`tests/sim/ap2/metrics.ts`): one sample per second; income and tips come from the
  engine's income meter (§12.4), read at every full minute.
- **Full tables:** [ap2a-simulation-report.md](ap2a-simulation-report.md), written by
  `AP2_SIM=docs/ap2a-simulation-report.md npx vitest run tests/ap2-economy-sim.test.ts`
  (about 22 minutes, then Prettier). `AP2_SIM_QUICK=1` is a ten-minute dry run of every code
  path of the report.
- **Limits of the bot.** It shows where an average player waits and how far a market gets. It
  does not show whether the game is fun; the owner playtest decides that.

### 10.1 Pace and investment rhythm

| Minute | Booked sales: active | Active, no department rewards | Automation | Income/min (active) | Purchases per 5 min (active) | Gap median / longest | Department quality (active) |
| -----: | -------------------: | ----------------------------: | ---------: | ------------------: | ---------------------------: | -------------------: | --------------------------: |
|      5 |                 $886 |                          $886 |       $801 |                $200 |                           12 |            20 / 63 s |                         1–5 |
|     10 |               $3,606 |                        $3,457 |     $2,211 |                $779 |                           30 |             4 / 43 s |                        4–10 |
|     20 |               $38.1K |                        $27.2K |     $19.6K |              $5,245 |                           73 |             3 / 22 s |                        2–25 |
|     30 |              $382.9K |                       $287.6K |    $196.5K |              $69.2K |                          145 |             0 / 16 s |                       23–60 |
|     60 |              $19.57M |                       $10.24M |    $15.14M |              $1.45M |                           90 |             2 / 19 s |                      83–126 |
|    120 |             $289.27M |                      $214.01M |   $266.24M |              $8.74M |                           55 |             4 / 21 s |                     159–205 |
|    240 |               $4.27B |                        $3.46B |     $3.86B |             $60.75M |                           28 |            10 / 28 s |                     248–301 |
|    480 |              $47.58B |                       $42.34B |    $43.70B |            $297.00M |                            8 |            32 / 48 s |                     331–395 |

- **Booked sales** exclude goal rewards. Active play with rewards is the playtest state.
- **Quality** shows the lowest and highest open department.

**Milestones reached, first to last department:**

| Run                           | q10         | q25         | q50         | q100         | q200        | q300        |
| ----------------------------- | ----------- | ----------- | ----------- | ------------ | ----------- | ----------- |
| Active, goal rewards          | 9:47–28:07  | 19:36–30:00 | 27:27–42:01 | 46:08–1:12 h | 1:52–2:55 h | 3:51–6:12 h |
| Active, no department rewards | 9:28–28:02  | 20:57–34:18 | 28:26–47:22 | 54:37–1:20 h | 1:59–3:07 h | 4:05–6:19 h |
| Automation, goal rewards      | 10:21–30:00 | 25:22–37:04 | 31:44–44:42 | 49:03–1:14 h | 1:56–2:59 h | 4:02–6:32 h |

- Garden, bakery and dairy open with the later expansions, so they reach q10 last.
- The egg department, with one stand and no processed product, is always the slowest.
- After 8 h: quality 326–395, stage 10–11. The cap at 500 is still far away.

What this shows:

- **First minutes.** The first purchase comes within the first minute; the longest wait between
  purchases in the first 10 minutes is about a minute (63 s).
- **Small investments.** From 10 minutes on, purchases come every 0–10 s (median) with the
  longest pause ≤ 43 s, 28–145 per 5 minutes until hour 4.
- **Late game.** After 8 h the rhythm is one purchase per ~30–50 s. Each level is then worth
  more; x10/MAX are the tools for a player who comes back with savings.
- **Long term.** Income grows steadily and without a wall: $200/min, $5.2K, $1.45M, $8.7M,
  $60.8M and $297M per minute after 5 min, 20 min, 1 h, 2 h, 4 h and 8 h.
- **Automation** earns 77 % of the active run after one hour and 92 % after 8 h, with no
  walkouts.
- **Close to the draft.** Without department rewards the production code reproduces the
  draft prototype's pace within a few percent ($10.24M against $9.73M after one hour, $42.34B
  against $41.20B after 8 h). The goal rewards add the lead measured in §8.2.

### 10.2 Bottlenecks and utilisation (active, goal rewards)

| Minute | Orders/min | Checkout 1 / 2 busy | Sellers busy | Waiting at stands (avg) | Empty stand | Carts full | Tip share of revenue |
| -----: | ---------: | ------------------: | -----------: | ----------------------: | ----------: | ---------: | -------------------: |
|      5 |       13.0 |            63 % / – |         41 % |                     0.6 |        11 % |       79 % |                 20 % |
|     10 |       16.0 |            73 % / – |         42 % |                     0.2 |         4 % |       88 % |                 19 % |
|     20 |       26.4 |            71 % / – |         43 % |                     1.3 |         9 % |       97 % |                  1 % |
|     30 |       29.4 |            75 % / – |         39 % |                     1.2 |         4 % |       98 % |                  0 % |
|     60 |       35.0 |         41 % / 20 % |         44 % |                     1.5 |         0 % |       95 % |                  0 % |
|    120 |       48.0 |         37 % / 15 % |         37 % |                     0.4 |         0 % |       95 % |                  0 % |
|    240 |       63.4 |          25 % / 6 % |         37 % |                     1.1 |         0 % |       94 % |                  1 % |
|    480 |       65.2 |          22 % / 7 % |         37 % |                     1.3 |         0 % |       94 % |                  2 % |

There are no walkouts in any run.

- **First half hour.**
  - Checkout 1 is the main bottleneck (63–75 % busy).
  - The stands come second: sellers 39–43 % busy, with short lines that the player clears by
    helping.
  - Demand is at the cart limit most of the time from minute 20.
- **From the first hour.**
  - The second checkout and rising cashier levels outgrow demand: checkout 1 is 22–41 % busy,
    checkout 2 6–20 %.
  - From about 2 h the store runs at its demand ceiling: carts are full 94–95 % of the time.
  - Orders level off at about 62–65 per minute once carts (47) and marketing (30) are at their
    maximum (4–8 h; all three runs).
  - Income then grows through quality (price), not volume.
- **Sellers.**
  - With 15 stands sharing about 65 orders per minute, most stands need one or two sellers
    (sellers 35–48 % busy over all runs from the first hour).
  - The bot hired more only at the tomato (4) and coffee (3–5) stands.
  - Within the current demand ceiling, the upper seller places and speed levels are seldom
    needed (§14).
- **Tips.** The active bot earns tips only in the first ten minutes, when it serves checkout 1
  itself; later it spends its time on supply and the stands, so its tip share is 0–2 %.
  §10.3 measures the player who stays at the till.

### 10.3 Active work: throughput versus tips (frozen markets, next five minutes)

Each row takes one automation market at that minute and plays it on for five minutes without
purchases and without cash pickups (revenue is booked at the checkout). **Throughput gain**
compares the basket value at unchanged prices: more shoppers served. **Revenue gain** adds the
50 % personal tip, which only the player earns at checkout 1. No variant has walkouts.

| Frozen market | Staff only: orders · basket | Player helps at the longest line: throughput / revenue | Player stays at checkout 1: throughput / revenue | Active player (supply, then help): throughput / revenue |
| ------------- | --------------------------: | -----------------------------------------------------: | -----------------------------------------------: | ------------------------------------------------------: |
| 20 min        |                 99 · $14.4K |                                          +12 % / +16 % |                                     +1 % / +46 % |                                           +35 % / +37 % |
| 60 min        |                184 · $7.23M |                                           +2 % / +19 % |                                     +2 % / +33 % |                                            +3 % / +21 % |
| 4 h           |              320 · $271.75M |                                            +5 % / +8 % |                                     +2 % / +38 % |                                             +1 % / +3 % |
| 8 h           |                314 · $1.43B |                                            +2 % / +4 % |                                     +1 % / +38 % |                                             +2 % / +7 % |

- **Extra throughput from active work** is real only early: at minute 20 helping adds +12 % and
  supply plus help +35 %, while the checkout and the stands are still the bottleneck and the
  player's supply runs keep stands full. From the first hour it is +1–5 %: the store runs at its demand ceiling (§10.2), so
  there are hardly more shoppers to serve.
- **Extra revenue from tips** is what lasts. Staying at checkout 1 earns +33–46 % at every
  checkpoint up to 8 h, and almost all of it is the personal tip. That stays above the ENG-03
  aim of 25 %, but it is not more throughput.
- The demand work package (§14) has to change the first point, not the second.

### 10.4 AP1 baseline: Premium Brand on the same layout

| Minute | AP1 + Brand: earned | Brand level | AP2, active, goal rewards: booked sales |
| -----: | ------------------: | ----------: | --------------------------------------: |
|      5 |                $935 |           0 |                                    $886 |
|     10 |              $3,053 |           0 |                                  $3,606 |
|     20 |              $15.8K |           2 |                                  $38.1K |
|     30 |              $1.54M |          14 |                                 $382.9K |
|     60 |             $17.69T |          49 |                                 $19.57M |

The baseline is the shipped AP1 bot (`tests/sim/marketBot.ts`) with Brand.

- **First 10 minutes:** AP2 matches the AP1 opening.
- **After that, Brand:** every level multiplies all prices by 1.5; Brand reaches level 49 of 50
  within the first hour, at $17.7T earned. Brand progression is used up after an hour of bot
  play.
- **AP2 spreads the rise over many hours:** after 8 h it stands at $47.6B, quality 331–395 of
  500, with every department more than a hundred levels from the cap.

### 10.5 Money safety

- The highest cash or office-vault balance in any run is $768M (automation, 8 h).
- After 8 h: up to $47.7B earned, top item price $2.68M, dearest next level $220M.
- At the quality cap the dearest item is $29.73M, a full six-item basket $178.4M ($267.5M with
  tip) and the last quality level $4.91B.
- Balances stay more than 10⁷ times and total earnings more than 10⁵ times below the ledger
  limit ($9,007T).

## 11. Files and coordinator handoff

**Implemented by Claude (engine, data, saves, tests):** the files listed at the top. Flight
Edition and AP1 behaviour is unchanged; the existing test suites pass unchanged.

**Not touched:** rendering, UI, CSS, `main.ts`, `GameRuntime.ts`. The AP1D layout option, the
`padPurchase` event and renderer ownership stay as they are.

**Coordinator / ChatGPT, to make the playtest build:**

1. `main.ts` mode `ap2-test` (and its npm script), like `ap1-test`:
   - save key `….save.v1.ap2`;
   - `new SaveSystem(repository, 'ap2')`, which also starts fresh markets with
     `createInitialState('ap2')`;
   - `new GameEngine(save.load(), { economy: 'ap2' })`;
   - account sync off (empty API URL for `AuthClient`).
2. `BusinessPanels`: read the goal list through `businessMilestones(state)` instead of
   `BUSINESS_MILESTONES`, so the panel shows the AP2 goals.
3. Store: hide the Brand row in AP2 (`upgradeAvailable` is already false); label the accountant
   trip without Brand.
4. Department panel and world (AP2B):
   - list every view of `getDepartmentViews()`, not only `[0]`;
   - add the x1/x10/MAX selector from `upgrade.bulk` and pass the mode to
     `purchaseDepartmentUpgrade(id, kind, mode)`;
   - show sellers per stand (`stands[]`);
   - show stage development on `departmentMilestone` events;
   - the compact income display from `getIncomeRate()` (D9, §12.4).

**Compatibility of today's UI consumers in an AP2 market** (checked, nothing changed):

- `GameRuntime` reads `getDepartmentViews()[0]`: in AP2 that is the tomato department, the
  first open department, with every v1 field in its v1 meaning.
- `GameRuntime.showFloatingText` reads `event.department.newStage > oldStage`. The purchase
  event carries the stages, so a milestone purchase shows one floating text; the separate
  milestone event has no `department` field and adds none.
- Both events are `type: 'upgrade'`, so the HUD announces both texts and the runtime saves
  once per frame, as for any purchase.
- `DepartmentPanel` shows `serviceDurationMs` as "seconds per shopper": in AP2 that is the
  two-item reference shopper, the closest per-shopper figure.
- The panel's purchase callback calls `purchaseDepartmentUpgrade(id, kind)`: mode defaults to
  x1.

## 12. Interface (v2 of the department contract)

All v1 fields keep their meaning; v2 fields are additive. Source of truth:
`src/game/data/departments.ts`, `src/game/data/departmentEconomy.ts`, `src/game/types.ts`.

### 12.1 Engine

```ts
// GameEngine
constructor(state: GameState, options?: { ap1?: boolean; layout?: 6 | 7; economy?: 'ap2' });
getDepartmentViews(): readonly DepartmentView[]; // AP2: every open department, registry order
purchaseDepartmentUpgrade(id: DepartmentId, kind: DepartmentUpgrade, mode?: BulkMode): DepartmentCommandResult;
getIncomeRate(): IncomeRateView; // every economy, read-only

type DepartmentId = 'tomato' | 'egg' | 'corn' | 'coffee' | 'berry' | 'garden' | 'bakery' | 'dairy';
type DepartmentUpgrade = 'quality' | 'staff' | 'speed';
type BulkMode = 1 | 10 | 'max'; // default 1; AP1 refuses 10 and 'max'

type DepartmentCommandResult =
  | { ok: true; levels?: number; cost?: number; milestones?: readonly number[] } // AP2 fills all three
  | { ok: false; reason: string };
```

Refusal reasons in AP2: `Unknown department`, `Unknown upgrade`, `Unknown purchase amount`,
`Open the department first`, the gate texts (`Maximum quality`, `Reach quality X to hire more
sellers`, `Every seller place is filled`, `Reach quality X for faster service`, `Maximum service
speed`) and `Need $X more`.

### 12.2 Views

```ts
interface DepartmentView {
  id: DepartmentId;
  economy: 'ap1' | 'ap2'; // v2
  productId: ProductId; // primary product (AP1: 'tomato')
  position: Vec2; // primary stand
  servicePosition: Vec2; // primary stand
  qualityLevel: number;
  staffCount: number; // sellers at EACH stand of the department (AP1: at the tomato stand)
  totalSellers: number; // v2: staffCount × stands.length
  speedLevel: number;
  developmentStage: number;
  nextStageQuality: number | null;
  salePrice: number; // one primary item
  serviceDurationMs: number; // one seller, one shopper: AP1 any basket; AP2 two-item reference = 2 × itemServiceMs
  serviceModel: 'perShopper' | 'perItem'; // v2
  itemServiceMs: number | null; // v2: AP2 seller time per item; null in AP1
  personalItemMs: number | null; // v2: AP2 player time per item (750); null in AP1
  maxStaff: number; // seller places per stand now (AP3C §14.2: 2–4, or the sellers a save kept)
  stock: number; // primary stand
  stockCapacity: number; // primary stand
  waitingCustomers: number; // sum over stands
  activeServices: number; // sum over stands
  stands: readonly DepartmentStandView[]; // v2: every open stand, primary first
  upgrades: readonly DepartmentUpgradeView[];
}

interface DepartmentStandView {
  productId: ProductId;
  position: Vec2;
  servicePosition: Vec2;
  salePrice: number;
  stock: number;
  stockCapacity: number;
  sellers: number; // = staffCount
  playerServing: boolean; // true at no more than one stand of the market
  waitingCustomers: number;
  activeServices: number;
}

interface DepartmentUpgradeView {
  kind: DepartmentUpgrade;
  level: number;
  maxLevel: number; // the level that cannot be passed now (AP2: cap, seller places, open speed levels)
  cost: number | null; // next single level; null at maxLevel
  available: boolean; // x1 can be bought now
  reason?: string;
  bulk: Record<'1' | '10' | 'max', BulkPlanView>; // v2; AP1: '1' mirrors x1, '10'/'max' 0 levels
}

interface BulkPlanView {
  levels: number; // 0 when nothing can be bought
  cost: number; // exact sum, whole dollars
  available: boolean; // levels > 0 and the whole sum affordable now
}
```

Seller counts, summarised:

| Field               | Meaning                                                                           |
| ------------------- | --------------------------------------------------------------------------------- |
| `staffCount`        | Paid sellers at each stand; the player is never counted.                          |
| `stands[i].sellers` | The same number, per stand.                                                       |
| `totalSellers`      | Paid sellers of the department in the market.                                     |
| `maxStaff`          | Seller places per stand now (AP3C §14.2); `upgrades[staff].maxLevel` is the same. |

### 12.3 Events

Every successful AP2 purchase emits exactly one purchase event; a purchase that crossed at
least one milestone emits exactly one milestone event right after it. A refused purchase emits
one `notice` and nothing else.

```ts
// Purchase: one per successful purchase, x1, x10 or MAX
{ type: 'upgrade', text, x, y,
  department: { id, kind, oldStage, newStage, mode, levels, fromLevel, toLevel, cost } }

// Milestone: one per purchase that crossed milestones, right after the purchase event
{ type: 'upgrade', text, x, y,
  departmentMilestone: { id, oldStage, newStage, milestones /* every quality milestone crossed, in order */ } }
```

- `mode`, `levels`, `fromLevel`, `toLevel` and `cost` are optional in the type because AP1
  purchases (one level, no bulk) do not set them; AP2 always does.
- `x, y` is the primary stand.
- A consumer that counts purchases counts `department` events; one that celebrates development
  counts `departmentMilestone` events. Neither needs to compare stages.

### 12.4 Income per minute (D9 data basis)

`engine.getIncomeRate()` returns `IncomeRateView`; the AP2B display reads it, nothing else.

| Field             | Definition                                                                  |
| ----------------- | --------------------------------------------------------------------------- |
| `perMinute`       | Revenue booked in the last 60 s of game time, tips included, whole dollars. |
| `tipsPerMinute`   | The personal-service tip part of `perMinute`.                               |
| `ordersPerMinute` | Paid orders booked in the window.                                           |
| `measuredMs`      | Game time the window covers so far (0 … 60 000).                            |
| `windowMs`        | 60 000.                                                                     |

- **Counted:** every paid order when `EconomySystem.deposit` books it to a cash point:
  checkout 1, checkout 2 and the drive-through. The amount is the basket at `salePrice` plus
  the tip.
- **Not counted:** goal and contract rewards, collecting cash piles or the vault (that money
  was counted when it was booked), recovered stolen cash, purchases.
- **Window:** game time (`state.elapsed`); paused time does not pass. A booking leaves the
  window 60 s after it was made.
- **Start:** empty when the engine starts (new market or loaded save); nothing is saved. During
  the first minute `measuredMs < 60 000` and the values cover only that time, without
  extrapolation. A display may show "–" or the partial value until `measuredMs` reaches
  `windowMs`.
- Same definition in every economy; it changes no game state.
- **Lasting counterpart (AP2 only, B1).** `state.ap2.bookedSales`, read through
  `ap2BookedSales(state)` from `src/game/data/departmentEconomy.ts`, adds up the same bookings
  without a window. It is saved, and the sales goals read it (§8.1, §9).

## 13. Decisions (approved at `faf42856`)

| #   | Decision                                                                    | Status                                                                                                                           |
| --- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Retire Brand in AP2 only; Flight/AP1 keep it.                               | Approved, implemented (§6).                                                                                                      |
| D2  | 8 production families cover all 15 products.                                | Approved, implemented (§2.4).                                                                                                    |
| D3  | Quality: +20 % of base per level, ×2 at 13 milestones, cap 500.             | Approved, implemented.                                                                                                           |
| D4  | Price, cost and speed curves.                                               | Approved as provisional playtest values (§3).                                                                                    |
| D5  | Milestone effects: seller place, four speed levels, four stand-space items. | Approved, implemented (§2.2).                                                                                                    |
| D6  | Seller count applies to each open stand of a family.                        | Approved, implemented (§2.3).                                                                                                    |
| D7  | Later departments start with one seller; tomato with none.                  | Approved, implemented (§2.4).                                                                                                    |
| D8  | x1/x10/MAX exact; a bulk purchase may cross milestones.                     | Approved, implemented (§4).                                                                                                      |
| D9  | Income per minute.                                                          | Compact display in AP2B; data basis delivered (§12.4).                                                                           |
| D10 | Separate AP2 save, version 3; no automatic migration, no Brand refund.      | Approved, implemented (§9).                                                                                                      |
| D11 | AP2 goals replace Brand goals.                                              | Approved; rewards of about one minute of income approved by the product owner (B1). Checked for self-reinforcement (§8.2, §8.3). |
| D12 | Accountant trip from department prices.                                     | Approved; the highest open factor as its basis approved by the product owner (B1). Never shrinks (§5).                           |
| D13 | Late game runs at the store's existing demand ceiling.                      | Accepted for the first prototype only; follow-up work package §14 is mandatory.                                                  |

## 14. Mandatory follow-up: demand development (D13)

The demand ceiling is accepted for the first prototype, **not** as the final product. This PR
does not slow staff down and does not add customers. A later work package must develop demand.
The measurements it starts from (§10):

- **Volume stops growing.** From about 2 h the store runs at its existing demand ceiling:
  carts are full 91–96 % of the time, and orders level off at about 62–65 per minute once
  carts (47) and marketing (30) are at their maximum (4–8 h). Income then grows only through
  quality, that is price.
- **Staff has spare capacity.** After the first hour checkout 1 is 22–48 % and checkout 2
  5–22 % busy over all runs; sellers are busy 35–48 % of the time, most stands need one or two
  sellers, and the bot hires more only at the tomato and coffee stands. The upper seller places
  and speed levels have little to do.
- **Active work adds tips, not throughput.** From the first hour, helping, staying at the till
  or the full active loop serve only 1–5 % more baskets than staff alone. The lasting active
  gain is the personal tip at checkout 1 (+33–46 % revenue), see §10.3.

Requirements for that work package:

- **Keep the two effects of active work apart.** The report splits each active-help gain into
  extra throughput (more baskets served: basket value at the same prices) and extra revenue
  from the personal tip. At the ceiling, active work adds tips but hardly any throughput.
  A demand change is successful only if it restores a throughput gain from active work, not
  only a tip gain.
- **Give the upper seller places and speed levels a job.** Within today's ceiling most stands
  need one or two sellers.
- **Candidates** (to be measured there, not decided here):
  - shoppers prefer developed departments (stage-weighted stand choice; same total demand);
  - more demand with store growth (carts, arrivals, parking);
  - bigger baskets at developed departments.
- **Measure with the same report** (`tests/ap2-economy-sim.test.ts`) so results stay
  comparable: throughput and tip gain of active help, sellers busy, carts full, orders per
  minute, from 30 minutes to 8 hours.
