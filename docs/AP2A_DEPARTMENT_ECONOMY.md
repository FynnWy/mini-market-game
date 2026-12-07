# AP2A — Department progression and economy (contract proposal)

Status: **draft for coordinator review, 7 December 2026.** Answers PROG-01–07 of
[AP2_DEPARTMENT_PROGRESSION.md](AP2_DEPARTMENT_PROGRESSION.md). No runtime file changes:
`src/` is untouched. Every number below is a proposal, measured on the real engine (layout 7)
through a test-only adapter; none is a release value. The implementation (step 2) starts only
after this contract is approved.

Deliverables in this PR:

| File                                                  | Purpose                                                                                                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/AP2A_DEPARTMENT_ECONOMY.md`                     | This contract: model, curves, Brand retirement, saves, results, file plan, decisions.                                                      |
| `tests/sim/ap2/economy.ts`                            | The proposal as data and pure functions (department registry, curves, exact bulk sums). Moves to `src/game/data/departments.ts` in step 2. |
| `tests/sim/ap2/state.ts`                              | Proposal state and the two engine hooks (sale price, accountant trip).                                                                     |
| `tests/sim/ap2/market.ts`                             | Test-only adapter: a generic department system for any number of staffed stands on the real engine.                                        |
| `tests/sim/ap2/ap2Bot.ts`, `tests/sim/ap2/metrics.ts` | Simulation player (active, automation, help-only modes) and per-second probe.                                                              |
| `tests/ap2-economy.test.ts`                           | Unit tests of the curves and of x1/x10/MAX.                                                                                                |
| `tests/ap2-economy-sim.test.ts`                       | Engine smoke test (always) and the opt-in simulation report (`AP2_SIM=<file>`).                                                            |
| `docs/ap2a-simulation-report.md`                      | The generated report: every run, checkpoint and comparison quoted in §10.                                                                  |

## 1. Summary

- **Premium Brand is retired in AP2 only.** No global price multiplier, no replacement.
  Flight Edition and the AP1 economy keep Brand unchanged as the comparison baseline.
- **Each department has exactly three purchases:** product quality, sellers and work speed.
- **Quality is the value curve.** Each level adds 20 % of the base price. At 13 quality
  milestones (10, 25, 50, 75, then every 50 up to 500) the department develops automatically:
  - its prices double;
  - it gets one more seller place (up to 6) and four more speed levels;
  - its stand holds four more items (up to +24).
- **Sale stays central.** Stands hand goods into the basket. Revenue, the 50 % personal tip
  and XP still come only from the checkout or drive-through, through the one `salePrice` path.
- **Rollout 1:** tomato, egg and corn become three departments. **Rollout 2:** all 15
  existing products, grouped into 8 production families. No new products.
- **Saves:** AP2 runs only in its own test mode, with its own save key and save version 3.
  - Flight and AP1 saves are never read, converted or overwritten by AP2.
  - Old builds protect and refuse an AP2 save.
  - No Brand refund or conversion without a product-owner policy.
- **Measured on the real engine, layout 7 (§10; rollout 2, active play):**
  - **Investment rhythm.**
    - The first purchase comes within the first minute.
    - From minute 20, one purchase every 1–11 s (median), with the longest pause ≤ 44 s.
    - After 8 h, one purchase per ~40 s.
  - **Quality progress.**
    - About q100 after one hour, q200 after 2–3 h and q300 after 4–6.5 h.
    - After 8 h, 326–391 of 500.
  - **Income.** $200/min at 5 min, $3.4K at 20 min, $718K at 1 h, $52.6M at 4 h and $286M
    at 8 h. That is $41.2B earned in 8 h, and the peak balance stays more than 10⁷ times below
    the safe-integer limit.
  - **AP1 with Brand on the same layout** earns $17.7T in the first hour at Brand level 49
    of 50.
  - **Bottlenecks.** For the first half hour, checkout 1 (65–79 % busy) is the main bottleneck
    and the stands come second. From about 2 h the store runs at its existing demand ceiling
    (carts full 94–95 %); income then grows through quality, not volume (D13).
  - **Automation** works without the player: 75 % of the active earnings after 1 h, 93 % after
    8 h, no walkouts.
  - **Active help** pays. Staying at checkout 1 earns +35–55 % over staff alone at every
    checkpoint up to 8 h, through the personal tip. Helping where the line is longest earns
    +30–67 % in the first hour.

## 2. Department model

### 2.1 Three purchases

| Purchase                    | Effect                                                | Gate                                                             |
| --------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------- |
| **Quality** (product level) | Sale price of every stand of the department.          | Cap 500 in this proposal; more milestones can be appended later. |
| **Sellers**                 | Parallel services at each of the department's stands. | Seller places = stage + 1, at most 6.                            |
| **Speed**                   | One seller's time per item.                           | Open speed levels: 8 at stage 1, +4 per stage.                   |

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
- adds four items of stand space (to +24 at stage 7);
- emits a typed stage event `{ id, oldStage, newStage }`. The renderer may show a visibly
  bigger department; that is AP2B and ChatGPT's work.

Milestones: `10, 25, 50, 75, 100, 150, 200, 250, 300, 350, 400, 450, 500` (stage 2 … 14).

### 2.3 Service model (staffed stands)

The model generalises the AP1 tomato stand
([DEPARTMENT_CONTRACT.md](DEPARTMENT_CONTRACT.md)) to every department stand:

- **Single ownership.**
  - A service slot belongs to one shopper; a shopper holds at most one slot.
  - Slots go to waiting shoppers in stable order (customer id).
  - On completion the actual stock is moved into the basket once.
  - Revenue and XP come only at checkout.
- **Duration per item.** A service takes `items × itemServiceMs(speed)`:
  - 3.5 s per item at speed 1, so a two-item shopper takes 7 s, as at the AP1 tomato stand;
  - each speed level is 4.5 % faster, down to a 250 ms floor.
  - Per-item time makes bigger baskets load the stand realistically; a per-shopper time left
    sellers 3–14 % busy in the first trials.
- **Player help.**
  - Standing at the service spot adds the player's own rate (0.75 s per item) to slot 0.
  - Before the first hire this is the only service; after hiring it speeds a seller up.
  - Arriving or leaving never resets or slows the seller's progress, and there is no double
    service.
  - At a staffed checkout, help adds the existing assist rate plus the 50 % personal tip.
- **Sellers per stand.** In a family with two stands (for example eggs alone, corn + grilled
  corn), the seller count applies to **each** stand of the department.
  - This keeps one purchase per department meaningful.
  - The alternative, sellers shared between stands, is open decision D6.
- **Stock and empty stands.**
  - Service progresses only while the stand has stock.
  - The shopper at the head of an empty stand leaves the stand through the existing out-of-stock
    path.
  - Logistics, harvest, helpers and machines are unchanged.

### 2.4 Grouping

One department per **production family**: the raw product and what is made from it.

| Department | Stands                             | Rollout | Starting sellers                                      |
| ---------- | ---------------------------------- | ------- | ----------------------------------------------------- |
| Tomatoes   | tomato (+ tomato can in rollout 2) | 1       | 0: the player serves until the first hire, as in AP1  |
| Eggs       | egg                                | 1       | 1 (comes with the purchase that opens the department) |
| Corn       | corn (+ grilled corn in rollout 2) | 1       | 1                                                     |
| Coffee     | coffee, ground coffee              | 2       | 1                                                     |
| Berries    | strawberry, jam                    | 2       | 1                                                     |
| Garden     | carrot, carrot juice               | 2       | 1                                                     |
| Bakery     | wheat, bread                       | 2       | 1                                                     |
| Dairy      | milk, cheese                       | 2       | 1                                                     |

Why this grouping:

- **Tomato, egg and corn stay three departments (D2).**
  - They are the first three products, bought in that order within the first minutes.
  - Each gives the player a new set of three upgrades at the moment the market grows.
  - Merging them into one "farm" department would leave one panel for the whole early game and
    remove the frequent small decisions PROG-03 asks for.
- **Processed goods join their raw product's family.**
  - The family's quality prices both stands by the same factor, so a tomato can stays 3× a tomato.
  - One department per family means 8 implementations of one generic contract, not 15 bespoke
    stands (PROG-04).
- **In rollout 1 the processed members keep their AP1 rules:** self-service and base price.
  They join their family in rollout 2 with the other families.
- **Only the tomato stand starts without sellers.** It keeps the AP1 manual starter loop
  (ENG-03). Later departments bring one seller with their opening purchase; otherwise each new
  product would first stall the player at its stand.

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
| Seller places        | `min(6, stage + 1)`                                                                                              |
| Open speed levels    | `8 + 4 · (stage − 1)`                                                                                            |
| Extra stand space    | `min(24, 4 · (stage − 1))` on top of today's shelf rows                                                          |

The first purchases match the AP1 tomato stand: quality $30, first seller $60, speed $45.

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

The egg and corn departments get their first seller with the purchase that opens them, so their first paid seller is the 2nd in this table.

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
  - Hundreds of levels remain affordable without a global multiplier, with prices rising
    from dollars to millions.
- **Sellers are few and expensive (×5 each)** but open with the stage. Each seller is a clear
  decision that a queue at the stand makes visible.
- **Speed is cheap and frequent early.** It covers the "small, meaningful investment" between
  quality levels while the stand is the bottleneck.

## 4. Bulk purchases (x1, x10, MAX)

`planBulk(definition, levels, kind, mode, money)` returns `{ levels, cost, gated }`:

- **x1 and x10** buy that many levels, or fewer when a gate comes first:
  - the gates are the quality cap, the seller places and the open speed levels;
  - the button is available only when the whole summed cost is affordable.
- **MAX** buys as many levels as the money covers, up to the gate.
- **Milestones are not gates.** A purchase may cross several milestones; the department
  develops once for every milestone crossed, in the same purchase.
- **Cost** is the exact sum of the single-level costs, each rounded up to whole dollars. No
  closed-form approximation, so x10 always equals ten x1 purchases.
  - The loop stops before any sum would leave the safe integers.
  - The ledger debits the sum in one step. If the debit fails, nothing changes.
- **Every command re-plans from fresh state** at execution. UI-side cost labels are
  informational only.

Unit tests in `tests/ap2-economy.test.ts` cover:

- an exact x10 sum across the milestone at 10;
- MAX for several money amounts, including the exact boundary and $1 short;
- the three gates.

## 5. Economy flow and bottlenecks

- **One settlement path.**
  - Checkout, drive-through and career contracts keep calling `salePrice(state, product)`.
  - In AP2 that function reads the department's quality and never Brand.
  - Contract rewards and drive-through orders therefore follow department progress
    automatically.
  - There is no second price function and no basket quote.
- **Checkout is the shared bottleneck.**
  - Store purchases are unchanged: checkout speed, second checkout, carts, marketing, helpers,
    expansions and machines.
  - With AP2 stands, the checkout serves bigger and more valuable baskets.
  - Measured: 65–79 % busy in the first half hour. Later the store's demand ceiling takes over
    (§10.2, D13).
- **Stands are the second bottleneck.** Sellers and speed decide how many shoppers a stand
  serves per minute; quality decides what each item is worth.
- **Active play.**
  - Help at a stand: 0.75 s per item on top of the sellers.
  - Help at the checkout: assist rate and 50 % tip.
  - The help stays worth the walk because the tip and the stand rate scale with the price.
  - Measured: +35–55 % at checkout 1 at every checkpoint up to 8 h (§10.3).
- **Automation.** Sellers, cashier, helpers and the accountant keep the market earning
  without the player.
- **Accountant.**
  - The AP1 trip is `level × 100 × 1.5^brand`, sized for Brand prices.
  - AP2 proposal: `level × 100 × mean price factor of the open departments`. The trip grows
    with what the market actually sells, without Brand.

## 6. Premium Brand retirement (AP2 only)

Every Brand consumer in `src/` today and the AP2 plan for it:

| Consumer                                                                                                             | Today                                    | AP2 plan (step 2)                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `src/game/data/upgrades.ts:436` `brand` upgrade (×1.5 per level, max 50)                                             | Purchasable from expansion 1.            | Not offered in AP2: `upgradeAvailable` false, no pad, no store row. The id stays in `UpgradeId` for Flight/AP1 saves. |
| `src/game/data/upgrades.ts:553–567` `priceMultiplier`, `salePrice`                                                   | Base × 1.5^brand × tomato quality (AP1). | AP2 branch: base × department price factor (§3); no Brand factor. Flight/AP1 branch unchanged.                        |
| `src/game/data/upgrades.ts:505` cost-tier list                                                                       | Brand uses the gentle advanced tier.     | Unchanged (Flight/AP1 only).                                                                                          |
| `src/game/data/office.ts:94–97` accountant trip                                                                      | `level × 100 × 1.5^brand`.               | AP2: price factor of the open departments (§5).                                                                       |
| `src/game/data/laterGoals.ts:27–34, 75–94` Brand goals 10–50                                                         | Money rewards $25K … $2.5T.              | Replaced by AP2 department goals (§8); Brand goals hidden.                                                            |
| `src/game/data/laterGoals.ts:244–252` goal card                                                                      | "Grow your premium brand".               | AP2 card points at the next milestone of the cheapest department.                                                     |
| `src/game/data/career.ts:283–287` goal card                                                                          | "Launch your premium brand".             | Same replacement.                                                                                                     |
| `src/game/systems/CheckoutSystem.ts:76`, `DriveThroughSystem.ts:26`, `CareerSystem.ts:66`, `DepartmentSystem.ts:209` | Call `salePrice`.                        | No change: they follow the single path.                                                                               |
| `src/main.ts:388–394, 452–453` store text                                                                            | Brand and accountant labels.             | Coordinator/ChatGPT: hide the Brand row and label the trip in AP2. **Not changed by Claude.**                         |
| `src/i18n/office.ts:150–175`                                                                                         | Brand copy.                              | Unused in AP2; kept for Flight/AP1.                                                                                   |

Rules:

- A Brand level stored in an old save is never deleted, refunded or converted (§9).
- AP2 markets start with Brand 0 and cannot buy it.

## 7. Safe integers

- **Item prices.** The dearest item at the cap (bread, quality 500) costs $29.73M. A full
  six-item basket is $178.4M, or $267.5M with tip: more than 10⁷ times below
  `Number.MAX_SAFE_INTEGER` (9.0 × 10¹⁵).
- **Upgrade costs.**
  - The dearest single level is the last dairy quality level: $4.91B.
  - Summed MAX plans are capped by the safe-integer check in `planBulk`.
  - The unit test asserts every possible plan stays below `MAX_SAFE_INTEGER / 1000`.
- **Balances.** The ledger keeps clamping balances (`EconomySystem`). The longest simulated
  runs (8 h) peak at $385M cash or vault, with up to $41.2B earned in total.
- **Later milestones.** Appending them (for example to 1000) multiplies prices by 2 per
  milestone. Twenty more milestones would reach about 10¹³ per item, so the curve would need a
  gentler step past 500. That is a later decision; this proposal stops at 500.

## 8. XP, levels and goals

- **XP per order** stays `5 + 2 × items`. It counts items, not money, so AP2 prices do not
  change levelling. Player-level gates on store upgrades and order gates on expansions
  (20/65/140/260) and the drive-through (10) are unchanged.
- **Goals in AP2:**
  - Brand goals and the Brand-scale money rewards ($25K … $2.5T) do not fit AP2 and are
    replaced.
  - Proposal: department goals ("Reach stage 3 in a department", "All three departments at
    stage 4", "First department at quality 100", "Six sellers in one department").
  - AP2 keeps the earned and orders goals with thresholds re-measured on the AP2 curve.
  - Each money reward is about three minutes of the income the simulation measures at that
    point. Exact values follow in step 2 from the same report.
- **No goal blocks a purchase.** Milestones and goals reward; they never gate.

## 9. Saves and migration

**Recommendation: a separate AP2 test save, no automatic migration.**

|              | Flight Edition                | AP1 playtest                          | AP2 playtest (proposal)                               |
| ------------ | ----------------------------- | ------------------------------------- | ----------------------------------------------------- |
| Vite mode    | default                       | `ap1-test`                            | `ap2-test`                                            |
| Storage key  | `mini-market-manager.save.v1` | `….save.v1.ap1`                       | `….save.v1.ap2`                                       |
| Save version | 2                             | 2                                     | **3**, with `economy: 'ap2'` and an `economyRevision` |
| Engine       | default (layout 6)            | `{ ap1: true }`; layout 7 with PR #22 | `{ ap1: true, layout: 7, economy: 'ap2' }`            |
| Account sync | on                            | off (empty API URL)                   | off                                                   |
| Brand        | yes                           | yes                                   | no                                                    |

Why this is safe:

1. **Old builds cannot misread an AP2 save.**
   - `validateSave` accepts only versions 1 and 2 (`SaveSystem.ts:159`).
   - An AP2 save therefore loads as "unsupported version" in any Flight or AP1 build; the
     original is protected and never overwritten (`SaveSystem.load`, `protectOriginal`).
   - Backup import refuses it with "This backup version is not supported. Your market has not
     changed."
2. **The AP2 build never touches Flight or AP1 data.**
   - It uses its own key, so their saves, backups and recovery copies stay byte-identical.
   - Importing a version 1/2 backup into AP2 is refused with a clear message. Nothing is
     converted silently.
3. **Nothing is deleted, devalued or converted.**
   - No balance, Brand level, stock, unpaid basket, statistic or backup changes.
   - Account sync is off in the test mode, as for AP1, so no AP2 data reaches the server.
4. **Balancing revisions.**
   - `economyRevision` records the curve version a save was made with.
   - When the curves change during the playtest, a save keeps its levels and balance and simply
     plays on the new curve.
   - Nothing is re-priced or refunded retroactively; a reset is offered only as an explicit
     player choice.

**Later, only after a product-owner policy (D10):** an explicit "Start AP2 from this market"
action could copy a Flight/AP1 save into the AP2 key and keep the original as recovery. Options
to decide then:

- (a) fresh start only;
- (b) keep store purchases, machines, money and statistics, with departments starting at
  quality 1 and the Brand level kept in a legacy record without effect;
- (c) any Brand compensation.

This PR proposes (a) for the playtest and makes no conversion.

## 10. Simulation on the real engine (layout 7)

### 10.0 Setup

- **Engine.** `new GameEngine(createInitialState(), { ap1: true, layout: 7 })`, 50 ms steps,
  deterministic, AP1 active-demand settings on.
- **Test-only adapter.**
  - `salePrice` and `accountantCapacity` are mocked with the proposal functions.
  - The AP1 tomato department is replaced by the generic one for every department stand of
    the rollout.
  - Every other system is the shipped engine.
- **Bot** (`tests/sim/ap2/ap2Bot.ts`):
  - **active:** harvests, stocks, serves, helps at the longest line (checkout or stand) and
    collects cash;
  - **automation:** hands off once the checkout, a helper and every stand are staffed; then it
    only collects cash and invests;
  - **investing:** x1 only, never Brand.
    - First come openers, the goal card and bottlenecks; while saving, it buys quality levels
      by return.
    - Sellers and speed only where a line forms.
    - It claims only the early goal rewards, because the later ones are Brand-scale (§8).
- **Runs:** rollout 1 (3 departments) and rollout 2 (8 departments), active and automation;
  4 h for rollout 1, 8 h for rollout 2.
- **Full tables:** [ap2a-simulation-report.md](ap2a-simulation-report.md). They are written by
  `AP2_SIM=docs/ap2a-simulation-report.md npx vitest run tests/ap2-economy-sim.test.ts`
  (about 20 minutes, then Prettier).
- **Limits of the bot.** It shows where an average player waits and how far a market gets. It
  does not show whether the game is fun; the owner playtest decides that.

### 10.1 Pace and investment rhythm (rollout 2)

| Minute | Earned: active | Earned: automation | Income/min (active) | Purchases per 5 min (active) | Gap median / longest | Upgrade affordable | Department quality (active) |
| -----: | -------------: | -----------------: | ------------------: | ---------------------------: | -------------------: | -----------------: | --------------------------: |
|      5 |           $996 |               $911 |                $200 |                           12 |            20 / 63 s |               50 % |                         1–5 |
|     10 |         $3,667 |             $2,259 |                $534 |                           21 |            11 / 43 s |               55 % |                        3–10 |
|     20 |         $28.3K |             $16.2K |              $3,371 |                           59 |             4 / 23 s |               80 % |                        1–22 |
|     30 |        $268.3K |            $108.7K |              $34.5K |                          122 |             1 / 11 s |               95 % |                        7–49 |
|     60 |         $9.73M |             $7.26M |             $717.6K |                           75 |             3 / 15 s |              100 % |                      68–110 |
|    120 |        $210.3M |            $183.0M |              $6.21M |                           49 |             6 / 17 s |              100 % |                     148–195 |
|    240 |         $3.34B |             $2.96B |              $52.6M |                           27 |            11 / 29 s |              100 % |                     232–294 |
|    480 |        $41.20B |            $38.47B |             $286.1M |                           10 |            38 / 44 s |              100 % |                     326–391 |

Notes on the table:

- **Upgrade affordable** is the share of seconds in the window with at least one affordable x1
  upgrade (department or store).
- **Quality** shows the lowest and highest open department.
- **Rollout 1 (active):**
  - earned $996 / $3,165 / $13.2K / $42.5K / $1.01M / $29.9M / $440M at 5 / 10 / 20 / 30 / 60 /
    120 / 240 min;
  - automation: $562K at 60 min and $292M at 4 h.

**Milestones reached, first to last department (rollout 2, active; automation in brackets):**

| q10                      | q25         | q50         | q100                        | q200                      | q300                      |
| ------------------------ | ----------- | ----------- | --------------------------- | ------------------------- | ------------------------- |
| 9:28–30:00 (11:38–30:37) | 22:08–38:19 | 30:11–49:25 | 53:28–1:22 h (59:30–1:27 h) | 2:01–3:09 h (2:09–3:16 h) | 4:07–6:30 h (4:15–6:42 h) |

- Garden, bakery and dairy open with the later expansions, so they reach q10 last.
- The egg department, with one stand and no processed product, is always the slowest.
- **Rollout 1:** q100 at 1:04–1:27 h, q200 at 2:20–3:25 h.
- **After 8 h:** quality 326–391, stage 10–11. The cap at 500 is still far away.

What this shows:

- **First minutes.**
  - The first purchase comes within the first minute.
  - In the first 10 minutes an x1 upgrade is affordable about half the time.
  - The longest wait between purchases is about a minute (63 s).
- **Small investments.**
  - From 20 minutes on, purchases come every 1–11 s (median), and the longest pause is ≤ 44 s.
  - That is 27–122 purchases per 5 minutes until hour 4.
- **Late game.**
  - After 8 h the rhythm is one purchase per ~40 s.
  - Each level is then worth more. x10/MAX are the tools for a player who comes back with
    savings.
- **Long term.**
  - Income grows steadily and without a wall: $200/min, $3.4K, $718K, $6.2M, $52.6M and
    $286M per minute after 5 min, 20 min, 1 h, 2 h, 4 h and 8 h.

### 10.2 Bottlenecks and utilisation (rollout 2, active)

| Minute | Orders/min | Checkout 1 / 2 busy | Sellers busy | Waiting at stands (avg) | Empty stand | Carts full |
| -----: | ---------: | ------------------: | -----------: | ----------------------: | ----------: | ---------: |
|      5 |       13.0 |            65 % / – |         41 % |                     0.6 |        11 % |       80 % |
|     10 |       15.4 |            73 % / – |         40 % |                     0.1 |         0 % |       87 % |
|     20 |       24.0 |            75 % / – |         32 % |                     1.4 |        14 % |       97 % |
|     30 |       30.4 |            79 % / – |         33 % |                     0.3 |         0 % |       98 % |
|     60 |       34.2 |         49 % / 23 % |         35 % |                     0.2 |         0 % |       94 % |
|    120 |       44.2 |         34 % / 17 % |         46 % |                     0.5 |         0 % |       94 % |
|    240 |       61.6 |          23 % / 9 % |         36 % |                     1.8 |         0 % |       95 % |
|    480 |       64.2 |          22 % / 7 % |         37 % |                     1.6 |         0 % |       95 % |

There are no walkouts in any of the four runs.

- **First half hour.**
  - Checkout 1 is the main bottleneck (65–79 % busy).
  - The stands come second: sellers 32–41 % busy, with short lines that the player clears by
    helping.
  - Demand is at the cart limit most of the time.
- **From the first hour.**
  - The second checkout and rising cashier levels outgrow demand: checkout 1 is 22–49 % busy.
  - From about 2 h the store runs at its demand ceiling: carts are full 94–95 % of the time.
  - Orders level off at about 62–64 per minute once carts (47) and marketing (30) are at their
    maximum (4–8 h).
  - Income then grows through quality (price), not volume.
- **Sellers.**
  - With 15 stands sharing about 60 orders per minute, most stands need one or two sellers.
  - The bot bought more only for coffee: 6 sellers, speed 36.
  - Within the current demand ceiling, the upper seller places and speed levels are seldom
    needed (decision D13).

### 10.3 Active help (frozen markets, next five minutes, no purchases)

Each row takes one automation market at that minute and plays it on for five minutes:

- without purchases;
- without cash pickups, since revenue is booked at the checkout;
- in four variants.

There are no walkouts in any variant.

| Frozen market     | Staff only: income | Player helps where the line is longest | Player stays at checkout 1 | Active player (supply, then help) |
| ----------------- | -----------------: | -------------------------------------: | -------------------------: | --------------------------------: |
| rollout 1, 20 min |             $6,660 |                                  +67 % |                      +55 % |                             +22 % |
| rollout 1, 60 min |            $297.1K |                                  +32 % |                      +36 % |                             +28 % |
| rollout 1, 4 h    |             $25.1M |                                  +17 % |                      +42 % |                             +11 % |
| rollout 2, 20 min |             $15.7K |                                  +34 % |                      +52 % |                             +17 % |
| rollout 2, 60 min |             $3.28M |                                  +30 % |                      +41 % |                             +26 % |
| rollout 2, 4 h    |            $259.4M |                                   +4 % |                      +35 % |                              +4 % |
| rollout 2, 8 h    |             $1.32B |                                   +8 % |                      +40 % |                              +6 % |

- **Standing at checkout 1 earns +35–55 % at every checkpoint, up to 8 h.** The player adds the
  assist rate and earns the 50 % personal tip on every basket served there. This is the lasting
  active lever and stays above the ENG-03 aim of 25 %.
- **Helping where the line is longest** pays +30–67 % in the first hour, while checkout and
  stands are the bottlenecks. Late, at the demand ceiling, extra service adds few orders
  (+4–17 %), so the tip decides.
- **The full active bot gains less (+4–28 %).** It stocks first, and with 15 stands it spends
  most of its time on supply that the helpers already cover.
- **Whole runs.**
  - Rollout 2: active play earns 1.34× the automation run after one hour and 1.07× after 8 h.
  - Rollout 1: 1.5–1.8×, because the active bot helps more there.

### 10.4 AP1 baseline: Premium Brand on the same layout

| Minute | AP1 + Brand: earned | Brand level | AP2 rollout 1, active | AP2 rollout 2, active |
| -----: | ------------------: | ----------: | --------------------: | --------------------: |
|      5 |                $935 |           0 |                  $996 |                  $996 |
|     10 |              $3,053 |           0 |                $3,165 |                $3,667 |
|     20 |              $15.8K |           2 |                $13.2K |                $28.3K |
|     30 |              $1.54M |          14 |                $42.5K |               $268.3K |
|     60 |             $17.69T |          49 |                $1.01M |                $9.73M |

The baseline is the shipped AP1 bot (`tests/sim/marketBot.ts`) with Brand.

- **First 20 minutes:** AP2 matches the AP1 opening.
- **After that, Brand:**
  - every level multiplies all prices by 1.5;
  - Brand reaches level 49 of 50 within the first hour, at $17.7T earned;
  - Brand progression is used up after an hour of bot play.
- **AP2 spreads the rise over many hours:** after 8 h it stands at $41B, quality 326–391 of
  500, with every department still more than a hundred levels from the cap.

### 10.5 Rollout 1 and money safety

- **Rollout 1 dilution.**
  - Department stands' share of the value sold: 66 % at 20 min, 78 % at 30 min, 97 % at 60 min,
    100 % (rounded) from 2 h.
  - The 12 flat-priced products matter only in the first half hour.
  - Rollout 1 earns about a tenth of rollout 2 after one hour ($1.01M against $9.73M), because
    only three families grow.
- **Money safety.**
  - The highest cash or office-vault balance in any run is $385M (rollout 2, automation, 8 h).
  - At that point: earned $41.2B, top item price $2.65M, dearest next level $201M.
  - All of this is more than 10⁵ times below the ledger limit ($9,007T).

## 11. Ownership and file plan for step 2

**Claude (engine, data, saves, tests):**

| File                                                  | Change                                                                                                                                  |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `src/game/data/departments.ts`                        | Generic registry `DEPARTMENTS` (§2.4), curves (§3), `planBulk`, view types v2 (§12). AP1 `DepartmentId = 'tomato'` widens to the union. |
| `src/game/systems/DepartmentSystem.ts`                | From one tomato stand to every department stand of the rollout. Per-item service, player help, stage event, bulk purchase command.      |
| `src/game/systems/CustomerSystem.ts`                  | `staffedStand` reads the department registry instead of `id === 'tomato'`.                                                              |
| `src/game/data/upgrades.ts`                           | `salePrice` AP2 branch without Brand; `upgradeAvailable('brand')` false in AP2.                                                         |
| `src/game/data/office.ts`                             | Accountant trip from department prices in AP2.                                                                                          |
| `src/game/data/laterGoals.ts`, `career.ts`            | AP2 goal list and goal cards (§8).                                                                                                      |
| `src/game/systems/SaveSystem.ts`, `src/game/types.ts` | Save version 3, `economy`, `economyRevision`, AP2 department state; v1/v2 behaviour unchanged; v3 refused outside AP2.                  |
| `src/game/systems/GameEngine.ts`                      | Option `economy: 'ap2'`; `getDepartmentViews()` v2; `purchaseDepartmentUpgrade(id, kind, mode)`.                                        |
| `tests/`                                              | Engine tests for every rule above; Flight and AP1 snapshots unchanged; the simulation report rerun on the real code.                    |

**Coordinator / ChatGPT:**

- `main.ts` mode `ap2-test` with save key and account sync off;
- the npm script;
- store-row text;
- the department panel with a bulk selector;
- stage visuals in the renderer (AP2B).

**Not touched by Claude:** `main.ts`, `GameRuntime.ts`, rendering, UI, CSS. The AP1D layout
option, the `padPurchase` event and renderer ownership stay as they are.

## 12. Interface proposal (v2 of the department contract)

AP1 fields keep their meaning; new fields are additive.

```ts
type DepartmentId = 'tomato' | 'egg' | 'corn' | 'coffee' | 'berry' | 'garden' | 'bakery' | 'dairy';
type DepartmentUpgrade = 'quality' | 'staff' | 'speed';
type BulkMode = 1 | 10 | 'max';

interface DepartmentDefinition {
  id: DepartmentId;
  products: readonly ProductId[]; // first = primary product; buying it opens the department
  startingStaff: number;
  rollout: 1 | 2;
}

interface BulkPlanView {
  levels: number; // 0 when nothing can be bought
  cost: number; // exact sum, whole dollars
  available: boolean; // levels > 0 and affordable now
}

interface DepartmentUpgradeView {
  kind: DepartmentUpgrade;
  level: number;
  maxLevel: number; // current gate: quality cap, seller places or open speed levels
  cost: number | null; // x1, null at the gate (AP1 meaning)
  available: boolean;
  reason?: string;
  bulk: Record<'1' | '10' | 'max', BulkPlanView>; // new
}

interface DepartmentStandView {
  // new: one per stand of the department
  productId: ProductId;
  position: Vec2;
  servicePosition: Vec2;
  salePrice: number;
  stock: number;
  stockCapacity: number;
  waitingCustomers: number;
  activeServices: number;
}

interface DepartmentView {
  id: DepartmentId;
  productId: ProductId; // primary product (AP1: always 'tomato')
  position: Vec2;
  servicePosition: Vec2; // primary stand
  qualityLevel: number;
  staffCount: number;
  speedLevel: number;
  developmentStage: number;
  nextStageQuality: number | null;
  salePrice: number; // primary product
  serviceDurationMs: number; // per item in AP2 (AP1: per shopper)
  maxStaff: number;
  stock: number;
  stockCapacity: number;
  waitingCustomers: number; // sum over stands
  activeServices: number; // sum over stands
  stands: readonly DepartmentStandView[]; // new
  upgrades: readonly DepartmentUpgradeView[];
}

// GameEngine
getDepartmentViews(): readonly DepartmentView[];
purchaseDepartmentUpgrade(id: DepartmentId, kind: DepartmentUpgrade, mode?: BulkMode): DepartmentCommandResult;

// Events: existing 'upgrade' event plus a typed payload
// { department: DepartmentId, kind, levels, oldStage, newStage }
```

A compact income-per-minute indicator (PROG-07) is a candidate only:

- proposed definition: revenue settled in the last 60 s of game time, as `EconomySystem` books
  it (checkout, drive-through, contracts, tips);
- it is not shown until decision D9.

## 13. Decisions for the coordinator

| #   | Decision                                                                                                             | Proposal                                                                                                                                                                                                                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Retire Brand in AP2 only; Flight/AP1 keep it.                                                                        | Yes.                                                                                                                                                                                                                                                                                     |
| D2  | Rollout 1 = tomato, egg, corn as three departments; processed goods join their family in rollout 2.                  | Yes.                                                                                                                                                                                                                                                                                     |
| D3  | Quality: +20 % of base per level, ×2 at 13 milestones, cap 500.                                                      | Yes, as a playtest value.                                                                                                                                                                                                                                                                |
| D4  | Milestone effects: seller place, four speed levels, four stand-space items.                                          | Yes.                                                                                                                                                                                                                                                                                     |
| D5  | Costs: quality tied to price (factor 6, growth 1.01); sellers ×5; speed ×1.26.                                       | Yes, as a playtest value.                                                                                                                                                                                                                                                                |
| D6  | Seller count applies to each stand of a family.                                                                      | Yes; alternative: shared sellers.                                                                                                                                                                                                                                                        |
| D7  | Per-item service time 3.5 s, player 0.75 s per item.                                                                 | Yes.                                                                                                                                                                                                                                                                                     |
| D8  | Bulk: x1/x10 exact and gated; MAX to the gate; milestones are not stops.                                             | Yes; alternative: MAX stops at the next milestone.                                                                                                                                                                                                                                       |
| D9  | Income/min indicator definition (§12).                                                                               | Defer to AP2B.                                                                                                                                                                                                                                                                           |
| D10 | Saves: separate AP2 test save, version 3, no conversion.                                                             | Yes; conversion policy later.                                                                                                                                                                                                                                                            |
| D11 | AP2 goals replace Brand goals; rewards ≈ 3 min of measured income.                                                   | Yes.                                                                                                                                                                                                                                                                                     |
| D12 | Accountant trip from department prices.                                                                              | Yes.                                                                                                                                                                                                                                                                                     |
| D13 | Late game runs at the store's existing demand ceiling (§10.2): checkouts 22–49 % busy, most stands need 1–2 sellers. | Accept for the playtest: income then grows through quality and the checkout tip. Candidate for step 2 if the playtest shows idle sellers: shoppers prefer developed departments (stage-weighted stand choice; same total demand, no new customers). More demand (parking) stays backlog. |

### Open questions

- Rollout 1 markets still sell 12 products at flat base prices next to the three departments. Their share of the value sold falls from 34 % at 20 min to about 3 % after an hour (§10.5), but rollout 1 earns a tenth of rollout 2. Should the owner playtest start with rollout 1, the first implementation step, or go straight to rollout 2?
- Should a milestone purchase show a short development moment in the world (AP2B), and should x10/MAX pause at a milestone for that moment?
- Is quality 500 the right first cap for the playtest, or should it stop at 300 until playtest data exists?
