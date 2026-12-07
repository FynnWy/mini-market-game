# AP1A — department engine and active demand

Status: engine prototype for AP1A plus the binding engagement amendment ENG-01–04 ([AP1_ACTIVE_DEMAND.md](AP1_ACTIVE_DEMAND.md)), implemented against the [department contract](DEPARTMENT_CONTRACT.md). All numbers are provisional balancing proposals backed by headless engine runs, not release values. Normal gameplay stays the Flight Edition until the coordinator integrates and the product owner playtests the first 15–20 minutes.

## Lessons from the reference video

The product owner's reference clip (a mobile carry-and-serve arcade game) was analysed frame by frame before any further tuning. It is the best-practice yardstick for this and later work. The point is not to copy its look; it shows why that kind of game feels satisfying and never leaves the player waiting:

1. **A crowd is always visible.** Customers queue at the counter and more walk past on the street. Demand is never the thing you wait for.
2. **Short, legible loops.** Pick up a tall stack at the oven, carry it a few steps, put it down at the counter. Each loop takes only seconds and ends with visible progress.
3. **Bottlenecks are obvious.** Capacity labels ("Maximum"), "No room!" bubbles and customers with an order bubble ("🌭 3") tell the player where the next useful step is.
4. **Your presence matters.** The player brings the goods to the counter where the crowd waits, and coins pile up right there. Active help is visible as money.
5. **Spend often.** Price pads start at 10 coins. There is nearly always something affordable or almost affordable, and every purchase opens the next small goal.
6. **Mistakes are cheap.** A trash bin takes a wrong load. Nothing blocks the loop for long.

For the engine (Claude's part) this translates into these rules: enough customers that tills and stands queue; staff relieve the player without making them useless; personal help at a staffed till or stand speeds it up and pays more; frequent affordable investments; no multi-minute stretches without a useful action. Making queues and help zones visible (ENG-05) belongs to the UI/rendering work.

## Feature gate

`new GameEngine(state, { ap1: true })` turns on the department prototype and every ENG-01–04 change. The engine writes `state.features = { ap1: true }`, or deletes it when the option is off. The flag is never read from or written to saves. Pure helpers read it through `ap1Enabled(state)`.

With the gate off, the market plays exactly like the Flight Edition. Department views are empty and purchases are rejected. Carts, spawn interval, per-stand limit, helper capacity and checkout speed are unchanged. Unit tests pin these values.

Department levels are persisted. A save that bought them keeps their price (quality) and stand-size (stage) effects even with the gate off. These are identity at the defaults, so old saves and Flight Edition saves are unaffected.

## Design

### Tomato stand (department `tomato`)

- **Single ownership.** Shoppers who reach the tomato stand wait in stable id order. Each service slot belongs to one shopper, and a shopper holds at most one slot.
- **Sellers.** Paid sellers (`staff`) each run one slot independently at `serviceMs / 1.12^(speed−1)`.
- **The player.**
  - Before the first hire, the player serves alone at personal speed (1.5 s) while standing in the service zone (`shelfStandSpot`, radius 70). Leaving pauses that slot without losing progress.
  - After hiring, the player adds their personal rate to slot 0 on top of the seller. Arriving or leaving never resets or slows the seller's work.
- **Completion.** When a service completes, the shelf's actual stock moves into the basket once. If another slot took the last tomato in the same step, the service stays complete until stock returns. Revenue and XP come only from the existing checkout.
- **Releasing slots.** A shopper who walks out, switches product or leaves releases their slot. Nothing has moved at that point.
- **View counts.** Every shopper at the stand who still needs tomatoes is counted exactly once. `activeServices` counts the services advancing right now. `waitingCustomers` counts all others: no slot yet, a slot the player left before the first hire, or no stock. A fully served shopper who only waits for a gap to the checkout lane counts in neither.
- **Shopping rules.** Self-service never happens at a staffed stand. Only the front shopper reacts to an empty shelf, using the existing alternative-product and walkout behaviour.
- **Upgrades.**
  - Quality raises the tomato price, through the single authoritative `salePrice` path and on top of Premium brand.
  - Staff adds sellers, capped by the stage.
  - Speed shortens service.
  - Quality milestones (10/25/50) raise the stage, which adds stand capacity and the seller cap. A stage change emits the existing `upgrade` event with a typed `department` payload `{id, kind, oldStage, newStage}`.

### Demand (ENG-01)

- **Carts.** 8 at the start instead of 3, plus 2 per store expansion. Customers in transit still hold a cart, so occupancy stays finite.
- **Arrivals.** The base interval is 2.5 s instead of 5 s. Marketing and rush hours still shorten it.
- **Stand limit.** Up to 6 shoppers may head for one stand instead of 3.

### Checkout (ENG-02/03)

- **Assist.** At a staffed till, the player adds their own service rate to the cashier's progress. The factor is `1 + checkoutDuration / 1500`, so a level-1 cashier (4.5 s) with the player present needs about 1.1 s.
- **Shared progress.** Progress belongs to the till, so arriving or leaving never resets the cashier.
- **Tip.** The existing 50% tip for in-person service at checkout 1 is unchanged.
- **Unstaffed tills.** These are unchanged at 1 s.

### Logistics (ENG-02)

Helpers carry 2 extra items per trip under the gate. With twice the shoppers, logistics would otherwise become the only lasting bottleneck.

### Saves

- **Levels.** Department levels default safely for old saves. Invalid values are clamped: quality 1–60, speed 1–20, staff 0 up to the stage cap.
- **Services.** In-flight services survive a save only while still valid: the shopper exists, waits at the stand and needs tomatoes. They keep at most max(1, staff) slots with progress clamped to 0–1. Anything else resets without touching stock or baskets.
- **Helper loads.** Because the gate is not part of the save, save validation allows helper loads up to the AP1 trip capacity (+2). A Flight Edition engine lets a helper finish a load that an AP1 session started rather than destroying goods.
- **Purchases.** No purchase happens on load.

## Balancing values

| Setting                             |        Flight Edition |                                                  AP1 |
| ----------------------------------- | --------------------: | ---------------------------------------------------: |
| Carts at start                      |                     3 |                                 8 (+2 per expansion) |
| Base arrival interval               |                   5 s |                                                2.5 s |
| Shoppers heading for one stand      |                     3 |                                                    6 |
| Helper items per trip (level 0)     |                     2 |                                                    4 |
| Staffed till with player present    | 4.5 s / cashier speed | ≈ 1.1 s at cashier level 1 (`checkoutAssistMs` 1500) |
| Tip for in-person service at till 1 |                   50% |                                      50% (unchanged) |
| Tomato seller service time          |                     — |                         7 s, ×1/1.12 per speed level |
| Player service time at the stand    |          self-service |                  1.5 s (alone or adding to seller 1) |

| Department upgrade |             Max level | First cost | Growth | Effect                                                 |
| ------------------ | --------------------: | ---------: | -----: | ------------------------------------------------------ |
| Quality            |                    60 |        $30 |  ×1.18 | +10% tomato base price per level, ×1.5 at stages 2/3/4 |
| Sellers            | 5 (stage cap 2/3/4/5) |        $60 |   ×2.6 | one more independent service slot                      |
| Service speed      |                    20 |        $45 |  ×1.42 | service ×1/1.12                                        |

| Stage | Quality | Max sellers | Extra stand capacity |
| ----: | ------: | ----------: | -------------------: |
|     1 |       1 |           2 |                    0 |
|     2 |      10 |           3 |                   +4 |
|     3 |      25 |           4 |                   +8 |
|     4 |      50 |           5 |                  +12 |

### Candidate sweep

These are 20-minute new markets with the same bots. The chosen values are carts 8, arrivals 2.5 s, seller 7 s and helper +2. "Busy" and "shortage" are averages over minutes 3–20.

| Variant                     | Active served / earned | Automation served / earned | Active vs automation | Till busy (auto) | Stand busy (auto) | Shortage (auto) |
| --------------------------- | ---------------------: | -------------------------: | -------------------: | ---------------: | ----------------: | --------------: |
| 6 carts, 2 s                |           300 / $6,017 |               239 / $4,201 |          +26% / +43% |              81% |               44% |             27% |
| 6 carts, 2.5 s              |           298 / $7,285 |               239 / $4,205 |          +25% / +73% |              81% |               52% |             22% |
| 6 carts, 3 s                |           292 / $7,485 |               232 / $3,947 |          +26% / +90% |              76% |               48% |             33% |
| 8 carts, 2 s                |           353 / $9,738 |               261 / $4,433 |         +35% / +120% |              85% |               51% |             26% |
| **8 carts, 2.5 s (chosen)** |       **319 / $7,426** |           **255 / $4,304** |      **+25% / +73%** |          **83%** |           **49%** |         **33%** |
| 8 carts, 3 s                |           311 / $6,756 |               262 / $4,400 |          +19% / +54% |              83% |               51% |             27% |
| seller 4 s                  |           326 / $9,473 |               266 / $4,483 |         +23% / +111% |              85% |               31% |             30% |
| seller 10 s                 |           316 / $7,930 |               243 / $4,032 |          +30% / +97% |              81% |               62% |             28% |
| helper +0                   |           318 / $7,876 |               201 / $2,748 |         +58% / +187% |              71% |               44% |             64% |

Every variant has 0 walkouts and a maximum till queue of 6–10, well within the carts owned. Carts are 96–99% in use in all of them.

- **8 carts over 6.** They serve 6–18% more shoppers with both bots and keep queues visible.
- **2.5 s arrivals.** At 3 s the advantage from active play falls below the 25% throughput target (+19%). At 2 s, active play earns 31% more than at 2.5 s, but automation gains little. That widens the late-game acceleration flagged under Risks without making the first minutes busier, since carts are already 99% in use.
- **Seller 7 s.** At 4 s the stand is busy only 31–35% and is no longer a bottleneck. At 10 s the automated market serves less (243 vs 255) while the stand is busy 62%.
- **Helper +2.** Without the extra trip capacity, shortage dominates the automated market (64%) and it serves 21% less. Supply would be the only lasting limit, which ENG-02 rules out.

Reproduce it with `SIM_SWEEP=/tmp/sweep.txt npx vitest run tests/engagement-sim.test.ts -t sweep`, which takes about 90 s.

## Simulation evidence (ENG-04)

### Method

Every run uses the real `GameEngine` in 50 ms steps without rendering.

**Policies.** `tests/sim/marketBot.ts` plays two policies:

- **Active:** supplies stands, works the till or stand by hand, and after hiring helps at whichever station has the longer line.
- **Automation:** works by hand only until a cashier, a helper and (under AP1) a seller exist, then only collects cash and invests.

**Investing.** Both policies invest like a player who follows the goal card. Under AP1 they hire the first seller and cashier first; Flight Edition runs keep the established purchase order. Both buy upgrades for the bottleneck they saw during the last minute.

**Metrics.** `tests/sim/engagementMetrics.ts` observes each step without changing the game:

- **Hands-on work:** a stand holds less than the shoppers heading for it still need and goods can be fetched, or a till needs a person, or (under AP1) a staffed till has two or more shoppers ready.
- **Nothing to do:** no hands-on work and no affordable upgrade.

**Controlled scenarios.** `tests/sim/engagementScenarios.ts` freezes a market played by the automation bot. It then continues identical copies for 5 minutes. The variants differ only in player policy, or in one free extra level of a single capacity. Thieves are disabled in these branches so cash timing cannot differ.

### New market, first 20 minutes

| Run                         | Served | Earned | Walkouts | Nothing to do (longest) | Purchases (longest gap) |
| --------------------------- | -----: | -----: | -------: | ----------------------: | ----------------------: |
| Flight Edition · active     |    179 | $2,691 |        0 |            337 s (53 s) |              19 (143 s) |
| Flight Edition · automation |    160 | $2,012 |        0 |            169 s (30 s) |              17 (143 s) |
| AP1 · active                |    319 | $7,426 |        0 |              48 s (7 s) |               49 (85 s) |
| AP1 · automation            |    255 | $4,304 |        0 |              17 s (2 s) |               34 (91 s) |

Overall, AP1 serves 1.8× as many shoppers as the Flight Edition with an active player. Active play in AP1 serves 25% more and earns 73% more than automation. The Flight Edition's active player had nothing worthwhile to do for about 5½ of 20 minutes. AP1's active player had 48 s.

**Flight Edition.** Carts are full from minute 2. After the cashier is hired (4:11), the single till is idle 19–46% of the time with an average queue of 1.2–2.9. The active player has nothing worthwhile to do in 17 of 20 minutes, up to 99% of a minute (minute 9). This matches the owner's playtest: after about five minutes the player waits.

**AP1.**

- **First hires.** Both bots hire the first seller at 0:37 and the cashier at about 2:00.
- **Carts and queues.** Carts stay near capacity. From minute 3 the till queue averages 2–6 shoppers with peaks of up to 8, never more than the carts owned.
- **Till.** After the cashier is hired, the till is busy 55–90% of each minute (automation: 68–92%).
- **Stand.** The tomato stand is the first bottleneck. It is busy 69–99% in minutes 2–3 (automation: up to minute 6) and again around minute 10, with up to 6 shoppers waiting.
- **Shortage.** Shortage recurs when production lags behind new products (active: minutes 4–5 and 14–17) but is not permanent. There are no walkouts.

### Controlled scenarios: same market, next 5 minutes

| Frozen market               | Idle player       | Active player            | Isolated +1 level (idle player)                                                           |
| --------------------------- | ----------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| Flight Edition after 10 min | 30 served, $288   | 45 (+50%), $463 (+61%)   | helper +40% served (+74% income); cashier, cart, marketing, production ≈ 0 (supply-bound) |
| Flight Edition after 15 min | 42 served, $494   | 45 (+7%), $510 (+3%)     | helper +7%, cart +5%; others ≤ 0                                                          |
| AP1 after 10 min            | 63 served, $810   | 79 (+25%), $1,535 (+90%) | cashier +8% served (+9% income); all others ≈ 0 (till 92% busy)                           |
| AP1 after 15 min            | 73 served, $1,387 | 90 (+23%), $2,076 (+50%) | cashier +3%, helper +4%, corn/egg +1–3%; seller/speed/cart ≈ 0                            |

What the scenarios show:

- **Active play pays.** In the stressed AP1 markets, active help raises income by 50–90% and throughput by 23–25%, both with zero walkouts. The Flight Edition only pays for active help while it is supply-bound; at 15 minutes it is +7% served and +3% income.
- **The till is the main lasting bottleneck.** At 10 minutes the AP1 till is busy 92% with an average queue of 3.5. One extra cashier level (25% faster) serves 8% more. The rest of the gain is capped because all 8 carts are then in use, so carts and till co-limit.
- **Co-limits at 15 minutes.** Production, carts and till each bind part of the time, so single grants are small. Buying in the right combination matters, and the player's time is the flexible resource.

### Stability

- **60 minutes.** Over 60 minutes of AP1, both policies have 0 walkouts and at least 9 completions per minute from minute 2. The longest queue is 16 with 26–27 carts owned. There is no deadlock and the ledger stays a safe integer.
- **Tests.** `tests/engagement-sim.test.ts` asserts the 15-minute version of these properties on every run.

### Bot results versus human fun

The bots measure capacity, utilisation and whether help pays. They do not measure fun: a human walks less efficiently, reacts to visuals and enjoys collecting.

The owner playtest of the first 15–20 minutes stays part of the AP1 gate. The 48 s "nothing to do" of the active bot is an upper bound on boredom only if the UI makes the next useful action obvious (ENG-05).

## Risks and open points

- **Late economy runs much faster under AP1.** About twice the shoppers feed Premium brand (×1.5 price per level, cost ×1.62 per level) earlier.
  - First 20 minutes: AP1 active buys brand 1 at 18:28. The Flight Edition reaches $2,691 total.
  - At 60 minutes: the active bot reaches brand 41 and quality 60 with about $403 B earned. The automation bot reaches about $38 B. The Flight Edition reaches about $1 M.
  - The contract forbids changing brand without approval, so this needs an explicit AP2 decision: rebalance brand under the gate, or slow quality/cart growth.
- **Stand constraint.** It binds mostly in the first minutes and whenever tomato demand bursts. Later, tomatoes are about 40% of demand, so an extra seller or speed level rarely beats a cashier level. More departments (AP2) would make stand bottlenecks recur.
- **Shortage.** It still reaches 50–70% of some minutes after a new product unlocks, until the bot buys plots. A human may react sooner or later than the bot.
- **WorkerSystem.** The helper trip capacity under the gate is a logistics balancing change outside the files named in the contract. It is logic-only, and with the gate off nothing changes.

## Integration instructions (coordinator)

1. **GameRuntime.** Create the engine with `new GameEngine(state, { ap1: true })` for the AP1 test build only. Default builds keep `{}`.
2. **main.ts.** The "Manage → Shopping carts" text currently uses `GAME_CONFIG.customerStartCarts` (3). It should use `startCarts(state)` from `src/game/data/upgrades.ts` so AP1 shows 8 (+2 per expansion). `cartCapacity(state)` already includes it.
3. **Department panel.** Use `engine.getDepartmentViews()` and `engine.purchaseDepartmentUpgrade('tomato', kind)`. `waitingCustomers` and `activeServices` drive the queue display. `servicePosition` is where the player stands to serve or help.
4. **WorldRenderer.** It draws carts from `cartCapacity`. Check that it handles 8–15 carts under AP1. The checkout help zone is the existing cashier spot (radius 70).
5. **Events.** `GameEvent.department` (`{id, kind, oldStage, newStage}`) arrives on the existing `upgrade` event.

## Running the simulations

```sh
# Default suite: 15-minute AP1 checks and one controlled scenario (a few seconds)
npx vitest run tests/engagement-sim.test.ts tests/departments.test.ts

# Full report: Flight Edition vs AP1, active vs automation, per-minute tables,
# controlled scenarios and isolated capacity upgrades (about 30 s)
SIM_REPORT=/tmp/engagement.txt npx vitest run tests/engagement-sim.test.ts -t report
# SIM_MINUTES=30 changes the length of the new-market runs (default 20)
```

## Per-minute tables (20-minute runs)

Column definitions:

- **Till busy:** time a shopper is paying at checkout 1.
- **Stand busy / blocked:** time the tomato stand serves, or has waiting shoppers it cannot serve (no stock).
- **Shortage:** time any shopper waits at an empty shelf.
- **Hands-on work** and **nothing to do:** as defined under Method above.

The Flight Edition automation run matches the active run for the first 8 minutes, because both bots play by hand until the first helper is hired.

### Flight Edition · active

| min | arrivals | completed | carts used/owned | till queue avg/max | till busy | shortage | hands-on work | nothing to do | income $ |
| --: | -------: | --------: | ---------------: | -----------------: | --------: | -------: | ------------: | ------------: | -------: |
|   1 |        9 |         7 |            2.6/3 |              0.6/2 |       11% |       0% |           28% |           34% |       97 |
|   2 |       11 |        10 |            3.7/4 |              1.0/2 |       16% |       0% |           47% |           29% |      155 |
|   3 |        6 |         7 |            3.8/4 |              1.2/3 |       11% |      41% |           88% |            9% |       99 |
|   4 |       10 |         8 |            3.5/4 |              1.1/3 |       13% |       0% |           43% |           15% |      117 |
|   5 |        7 |         8 |            3.9/4 |              1.4/3 |       46% |      20% |           55% |           45% |       91 |
|   6 |        9 |        10 |            4.0/4 |              1.4/3 |       71% |      10% |           25% |           51% |       75 |
|   7 |       10 |         9 |            4.0/4 |              1.3/3 |       66% |      10% |           44% |            0% |       65 |
|   8 |        9 |         8 |            4.0/4 |              1.2/2 |       64% |      20% |           38% |            8% |      110 |
|   9 |        8 |         9 |            4.0/4 |              1.8/3 |       67% |       0% |            0% |           99% |       84 |
|  10 |        8 |         8 |            4.2/5 |              1.9/4 |       54% |       0% |            0% |           85% |       74 |
|  11 |       10 |         9 |            5.0/5 |              2.0/4 |       67% |      18% |           34% |            3% |      112 |
|  12 |        9 |         9 |            5.0/5 |              2.4/4 |       70% |       0% |            0% |            0% |      249 |
|  13 |       10 |        11 |            5.0/5 |              1.8/3 |       78% |      10% |           52% |            0% |      123 |
|  14 |        9 |         8 |            5.0/5 |              1.6/4 |       59% |      42% |           77% |           23% |       98 |
|  15 |        9 |         9 |            5.0/5 |              1.6/3 |       67% |      41% |           96% |            4% |      122 |
|  16 |        8 |         8 |            5.0/5 |              2.1/4 |       59% |      32% |           76% |           23% |      172 |
|  17 |        9 |         9 |            5.1/6 |              2.4/4 |       67% |      10% |           26% |           19% |      246 |
|  18 |       11 |        11 |            6.0/6 |              2.9/4 |       81% |       0% |            0% |           45% |      276 |
|  19 |       11 |        11 |            6.0/6 |              2.9/4 |       80% |       0% |            0% |           22% |      174 |
|  20 |       11 |        10 |            6.0/6 |              2.8/4 |       62% |       0% |            0% |           49% |      152 |

### AP1 · active

| min | arrivals | completed | carts used/owned | till queue avg/max | stand queue avg/max | till busy | stand busy / blocked | shortage | hands-on work | nothing to do | income $ |
| --: | -------: | --------: | ---------------: | -----------------: | ------------------: | --------: | -------------------: | -------: | ------------: | ------------: | -------: |
|   1 |       15 |         9 |            6.3/8 |              0.9/3 |               2.5/6 |       16% |            37% / 43% |      19% |           85% |           15% |      120 |
|   2 |       10 |        11 |            7.5/8 |              1.1/3 |               3.6/6 |       20% |            69% / 31% |      30% |          100% |            0% |      193 |
|   3 |       15 |        13 |            7.8/8 |              2.4/4 |               1.8/4 |       77% |             91% / 4% |       5% |           91% |            5% |      138 |
|   4 |       11 |        12 |            8.0/8 |              2.9/5 |               1.8/4 |       82% |            30% / 65% |      68% |          100% |            0% |      126 |
|   5 |        9 |         9 |            8.0/8 |              2.4/5 |               1.9/4 |       64% |            14% / 40% |      62% |           98% |            0% |      133 |
|   6 |       14 |        15 |            7.9/8 |              2.0/5 |               1.4/5 |       61% |             63% / 1% |      30% |           90% |            9% |      294 |
|   7 |       15 |        12 |            8.8/9 |              3.1/6 |               1.3/3 |       55% |             66% / 1% |      25% |           93% |            6% |      209 |
|   8 |       15 |        18 |           8.8/11 |              3.0/5 |               1.0/3 |       68% |             60% / 1% |      18% |           82% |            2% |      337 |
|   9 |       20 |        17 |          10.3/11 |              3.8/7 |               1.1/3 |       62% |             73% / 1% |      23% |           94% |            5% |      523 |
|  10 |       12 |        12 |          10.9/11 |              4.9/8 |               2.4/5 |       80% |             88% / 1% |      28% |           97% |            4% |      193 |
|  11 |       22 |        20 |          10.6/11 |              3.2/6 |               1.0/5 |       55% |             52% / 1% |      26% |           77% |           18% |      541 |
|  12 |       13 |        14 |          11.0/11 |              4.2/8 |               2.2/6 |       83% |             45% / 2% |      26% |           94% |            5% |      358 |
|  13 |       18 |        21 |          10.9/11 |              3.9/7 |               1.9/5 |       76% |             72% / 1% |      20% |           89% |            1% |      627 |
|  14 |       16 |        17 |          11.0/11 |              4.6/7 |               1.3/4 |       82% |             44% / 8% |      54% |          100% |            0% |      342 |
|  15 |       13 |        17 |          11.4/12 |              2.7/5 |               3.5/6 |       61% |            70% / 10% |      57% |          100% |            0% |      401 |
|  16 |       14 |        17 |          12.0/12 |              4.0/7 |               2.8/8 |       66% |            38% / 47% |      71% |          100% |            0% |      369 |
|  17 |       15 |        18 |          12.0/12 |              3.6/6 |               2.9/5 |       67% |             49% / 7% |      52% |          100% |            0% |      559 |
|  18 |       18 |        21 |          12.0/12 |              5.5/7 |               1.1/3 |       90% |             64% / 4% |      19% |           96% |            3% |      433 |
|  19 |       18 |        22 |          12.0/12 |              6.0/8 |               0.9/4 |       85% |             54% / 1% |       0% |           91% |            5% |      559 |
|  20 |       22 |        24 |          12.6/14 |              5.9/7 |               0.7/3 |       85% |             55% / 1% |       1% |           89% |            3% |      971 |

### AP1 · automation

| min | arrivals | completed | carts used/owned | till queue avg/max | stand queue avg/max | till busy | stand busy / blocked | shortage | hands-on work | nothing to do | income $ |
| --: | -------: | --------: | ---------------: | -----------------: | ------------------: | --------: | -------------------: | -------: | ------------: | ------------: | -------: |
|   1 |       14 |         8 |            6.3/8 |              0.7/3 |               2.8/6 |       13% |            37% / 43% |      19% |           85% |           15% |      112 |
|   2 |        9 |         9 |            7.8/8 |              1.0/3 |               4.3/6 |       14% |            79% / 21% |      21% |          100% |            0% |      157 |
|   3 |       13 |        13 |            7.9/8 |              2.2/4 |               2.4/5 |       79% |             99% / 1% |       0% |           99% |            1% |      147 |
|   4 |       14 |        14 |            8.0/8 |              2.4/4 |               1.8/3 |       91% |             99% / 1% |      20% |           98% |            0% |      137 |
|   5 |       12 |        11 |            8.0/8 |              2.8/5 |               1.6/4 |       85% |            30% / 30% |      38% |           99% |            1% |      111 |
|   6 |       12 |        13 |            8.0/8 |              2.2/3 |               2.0/3 |       92% |             94% / 1% |      36% |           99% |            1% |      188 |
|   7 |       11 |        11 |            8.0/8 |              2.4/4 |               1.8/3 |       84% |            62% / 16% |      32% |           99% |            1% |      139 |
|   8 |       10 |         9 |            8.0/8 |              2.3/4 |               1.9/4 |       71% |            35% / 23% |      62% |          100% |            0% |      113 |
|   9 |       10 |        10 |            8.0/8 |              2.2/3 |               1.6/4 |       68% |            31% / 27% |      78% |          100% |            0% |      134 |
|  10 |       11 |        11 |            8.0/8 |              3.2/5 |               1.5/4 |       88% |             79% / 4% |       7% |           95% |            0% |      291 |
|  11 |       14 |        14 |            8.0/8 |              3.2/5 |               0.8/3 |       86% |             57% / 5% |       5% |           94% |            4% |      177 |
|  12 |       12 |        13 |            8.0/8 |              3.1/5 |               1.1/4 |       75% |            58% / 12% |      12% |           91% |            0% |      181 |
|  13 |       15 |        13 |           9.5/10 |              4.3/7 |               0.9/3 |       77% |            45% / 19% |      19% |           89% |            3% |      189 |
|  14 |       16 |        15 |          10.3/11 |              4.1/6 |               1.2/4 |       88% |            30% / 10% |      49% |           99% |            1% |      358 |
|  15 |       14 |        13 |          11.0/11 |              3.6/6 |               2.2/6 |       81% |            28% / 21% |      58% |          100% |            0% |      264 |
|  16 |       12 |        12 |          11.0/11 |              3.8/6 |               2.6/5 |       72% |            31% / 30% |      76% |          100% |            0% |      235 |
|  17 |       14 |        15 |          11.0/11 |              4.5/7 |               1.4/4 |       88% |            31% / 16% |      54% |           99% |            0% |      346 |
|  18 |       16 |        16 |          11.0/11 |              6.0/7 |               0.6/2 |       91% |             39% / 0% |      11% |           94% |            2% |      311 |
|  19 |       16 |        17 |          11.0/11 |              5.8/7 |               0.4/2 |       90% |             39% / 0% |       0% |           91% |            2% |      336 |
|  20 |       19 |        18 |          11.0/11 |              5.2/7 |               0.6/2 |       85% |            41% / 12% |      12% |           91% |            1% |      378 |
