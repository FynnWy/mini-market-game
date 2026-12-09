# AP3C — Growing customer demand (contract and implementation)

Status: **AP3C-B (engine) implemented on the PR branch, not merged, 8 December 2026.**
Sections 1–12 are the contract as approved (D1–D10 as recommended); §13 records what was
built, where it deviates, the engine views for rendering and the acceptance results.

Contract draft (AP3C-A), planning only, on main `61af8d3`:

- No engine, rendering, UI or curve change: the AP2 economy plays as merged.
- Answers the mandatory follow-up of [AP2A_DEPARTMENT_ECONOMY.md §14](AP2A_DEPARTMENT_ECONOMY.md) (D13).
- Evidence: the existing AP2 simulation report ([ap2a-simulation-report.md](ap2a-simulation-report.md))
  and one short probe on the production engine (`tests/ap3c-demand-probe.test.ts`, opt-in, about
  one minute, appendix A). No new long campaign.
- Genre reference: idle store tycoons. From the genre we take only the general pattern: a visible
  stream of arriving customers, parking as a capacity you can extend, checkouts as a recurring
  bottleneck, developed departments that draw shoppers. Names, art, numbers and layouts are
  our own.

## 1. Summary

**The diagnosis changes the plan.** The plateau of 62–65 orders per minute is not missing
demand. Arrivals never limit the AP2 market: carts are full 88–98 % of the time from minute 10
to 8 h. Three limits act together (§2):

1. **The checkout lanes.** At 8 h, checkout 1 stands idle 77 % of the time while 18 shoppers
   wait. Its
   cashier needs 0.3 s per order, but the next shopper needs about 1 s to step up. Checkout 2
   has no queue of its own: each shopper first walks over from the shared snake, so it serves
   only about 13 orders a minute. Together the two lanes manage 60–66 orders a minute, which is
   the measured plateau.
2. **A fixed visitor cap times a long visit.** At most 50 shoppers, each on site for about 50 s.
   28 % of that time is the walk outside the store.
3. **Service speed that matters but cannot be seen.** In mid-game, the fastest stand service
   would raise orders by 30–44 % (probe, 1–2 h). No queue shows it, so neither the bot nor a
   player buys it. Store capacity (carts, marketing, cashier levels) costs less than 0.01 min of
   income after a few hours. It follows the player level, not the player's decisions.

So more arrivals, or a parking lot alone, would add **no** orders. A parking system is worth
building only together with the changes that move the real limits.

**Recommendation: variant V3, a hybrid (§3, §4).**

- **Throughput first (engine):**
  - checkout lanes that start the next basket at once, each with its own next-customer spot;
  - scanning time per item;
  - lanes 3 and 4;
  - a personal register for the player;
  - baskets that grow with department development;
  - shoppers who prefer developed departments;
  - store capacity priced on the AP2 income scale.
- **Then make demand visible:**
  - a demand curve from store development and marketing;
  - a parking lot whose bays **are** the visitor capacity, the existing cart upgrade
    (one capacity, not two);
  - cars that drive past when the lot is full, counted as missed demand, never as sales.

**Targets (§9):**

- Orders per minute rise to at least 75 by 8 h (today 65) and still grow after 4 h.
- Items sold per minute reach at least 1.8 × today's 8-h value.
- From the first hour, active help adds at least 8 % throughput, not only tips (today 1–5 %).
- The first 30 minutes do not get slower.
- At developed departments, the upper seller places and speed levels are bought.
- The binding limit rotates between parking, stands and checkouts.
- At most 50 visible shoppers, as today.

## 2. Diagnosis from existing data

### 2.1 AP2 report (production code, active bot, goal rewards)

| Minute | Orders/min | Carts full | Till 1 / 2 busy | Sellers busy | Store levels (carts, marketing, cashier) |
| -----: | ---------: | ---------: | --------------: | -----------: | ---------------------------------------- |
|     10 |       16.0 |       88 % |        73 % / – |         42 % | 2, 2, 3                                  |
|     30 |       29.4 |       98 % |        75 % / – |         39 % | 7, 10, 5                                 |
|     60 |       35.0 |       95 % |     41 % / 20 % |         44 % | 11, 12, 7                                |
|    120 |       48.0 |       95 % |     37 % / 15 % |         37 % | 19, 19, 14                               |
|    240 |       63.4 |       94 % |      25 % / 6 % |         37 % | 34, 30, 29                               |
|    480 |       65.2 |       94 % |      22 % / 7 % |         37 % | 47, 30, 30                               |

"Busy" here is the time the cashier or seller actually works. Read on its own, the table
suggested spare staff capacity and a demand ceiling (AP2A §14). The probe shows what the busy
shares hide.

### 2.2 Probe: where a shopper's time goes

Markets with the store levels of the AP2 automation run, on the production engine, 5 minutes
measured (appendix A). "Checkout area" covers the walk to the snake, the wait in it and paying.

| Setup                                | Orders/min | Visit s: outside / to stand / at stand / checkout area | Queue | Till 1 / 2 orders/min | Till 1 idle while a queue waits |
| ------------------------------------ | ---------: | -----------------------------------------------------: | ----: | --------------------: | ------------------------------: |
| 60 min                               |       31.4 |                         55.7: 14.0 / 6.1 / 21.9 / 13.7 |   5.7 |            18.8 / 8.6 |                            64 % |
| 60 min, stands at top speed          |       40.8 |                          41.4: 14.0 / 5.9 / 4.6 / 16.9 |   9.7 |           26.2 / 10.6 |                            50 % |
| 60 min, player helps                 |       37.2 |                         47.1: 14.0 / 5.8 / 12.5 / 14.9 |   7.4 |           23.2 / 10.0 |                            64 % |
| 120 min                              |       37.4 |                         60.5: 14.0 / 6.5 / 26.0 / 14.0 |   7.2 |           23.0 / 10.4 |                            73 % |
| 120 min, stands at top speed         |       54.0 |                          41.7: 13.9 / 6.0 / 3.9 / 17.9 |  14.1 |           38.0 / 12.0 |                            55 % |
| 480 min                              |       63.6 |                         49.8: 13.9 / 6.0 / 11.0 / 18.9 |  17.9 |           46.6 / 13.0 |                            77 % |
| 480 min, player helps                |       64.0 |                          49.6: 13.9 / 5.9 / 9.5 / 20.3 |  19.3 |           46.6 / 13.4 |                            77 % |
| 480 min, stands at top speed         |       70.2 |                          45.4: 13.9 / 5.9 / 1.8 / 23.8 |  25.2 |           52.6 / 13.6 |                            74 % |
| 480 min, top speed, player at till 1 |       70.8 |                          45.0: 13.9 / 5.9 / 1.8 / 23.4 |  25.2 |           53.6 / 13.2 |                            78 % |
| 480 min, six sellers, top speed      |       70.2 |                          45.4: 13.9 / 5.9 / 1.8 / 23.8 |  25.2 |           52.6 / 13.6 |                            74 % |

The 480-minute probe matches the report: 63.6 against 65.2 orders per minute. With the helpers'
own supply instead of topped-up shelves it gives 61.0, and at 60 min it gives 30.2: supply is
not the late limit.

### 2.3 Findings

- **F1 – Arrivals never bind.** Marketing 30 brings a shopper every 0.36 s (168 per minute).
  From marketing level 9 on, arrivals exceed what the store can serve. The rest of the
  marketing levels, and rush hours, change nothing.
- **F2 – The late plateau is the checkout lanes.**
  - Checkout 1 serves about 47 orders a minute: 1.3 s per order, of which the cashier works
    0.3 s (level 30). The rest is the next shopper stepping up from the snake.
  - Checkout 2 takes one shopper at a time from the shared snake and serves about 13 orders a
    minute, whatever its level.
  - Faster stands only lengthen the snake: from 18 to 25 shoppers, for +10 % orders.
  - The player at checkout 1 adds +1 % orders: the tip, not throughput.
- **F3 – Mid-game, stand service limits throughput, invisibly.**
  - With carts full, every second at a stand is a cart not available to the next shopper.
  - The fastest stand service would add +30 % orders at 60 min and +44 % at 120 min.
  - A shopper being served is not "waiting", so nothing on screen shows the cost of slow
    service. The bot buys speed only where a line forms, and a player has no reason to do
    otherwise.
  - The player helping adds +18 % at 60 min (+13 % with the helpers' own supply). The report
    measured +2 % on the real minute-60 automation snapshot. Whether help pays depends on
    whether the stands are the limit at that moment.
- **F4 – Extra sellers matter only when several shoppers wait at one stand.** At top speed, six
  sellers per stand give exactly the same result as the bot's one to four (70.2 orders per
  minute): the checkout binds, and a stand seldom has two shoppers waiting. Bigger baskets and
  a preference for developed departments create that load (§4.4).
- **F5 – The visit is long and partly dead.** 14 s of a 50-s visit is the walk outside at three
  times walking speed. With at most 50 visitors, a 50-s visit allows at most 60 orders a
  minute.
- **F6 – Store capacity is not a decision late.**
  - Cart 47 costs $285K at about $297M income per minute.
  - Cart levels 35–47 add nothing in AP2 markets: 16 starting carts (8 + 2 per expansion) and
    34 levels already reach the cap of 50. The bots buy them anyway, because they are cheap.
  - Marketing 30 costs $61K at about $61M per minute (4 h).
  - Cashier 30 costs $42K.
  - These prices are Flight dollars, so after the first hour capacity follows the player-level
    gates, not the player's choices.

## 3. Variants

| Criterion                       | V1 Demand curve only | V2 Real parking, own bay cap      | **V3 Hybrid (recommended)**     | V4 One visible = k shoppers | V5 More visible shoppers (80+) |
| ------------------------------- | -------------------- | --------------------------------- | ------------------------------- | --------------------------- | ------------------------------ |
| Orders/min without checkout fix | +0 %                 | +0 %                              | –                               | +k ×, invisible             | +0 %                           |
| Throughput with the §4 fixes    | same as V3           | same as V3, minus longer walks    | ≥ 75 orders, ≥ 1.8 × items (§9) | –                           | higher, if lanes keep up       |
| Active help raises throughput   | via §4 only          | via §4 only                       | yes (§4.5, §4.6)                | no                          | via §4 only                    |
| Demand visible                  | no                   | yes                               | yes                             | no                          | partly                         |
| False queues / invisible sales  | none                 | car queues outside                | none (cars drive past)          | invisible sales             | none                           |
| Second capacity next to carts   | no                   | yes: two caps, misleading signals | no: bays are the carts          | no                          | no                             |
| Deadlock / crowding risk        | low                  | medium (car traffic)              | low (cars on fixed lanes)       | low                         | high (snake has 50 slots)      |
| iPhone cost                     | none                 | medium                            | low (instanced cars)            | none                        | high (50+ animated shoppers)   |
| Save impact                     | small                | car state                         | small (§7)                      | small                       | queue geometry, tests          |
| Effort                          | small                | large                             | medium                          | small                       | large                          |

- **V1 – demand curve only.** Arrivals from a formula; carts stay as they are.
  - Cheap.
  - Demand stays invisible.
  - Marketing becomes useful again only through the formula.
- **V2 – real parking with its own bay capacity.** Cars navigate, park and leave; bays are a
  second cap next to carts.
  - Two concurrency caps give misleading signals: a full lot looks like "buy bays" while the
    till is the limit.
  - Longer walks from far bays cost throughput.
  - Highest effort.
- **V3 – hybrid.** A demand curve sends visible cars. Each visitor has one bay and one cart, so
  bays **are** the existing visitor capacity. A car that finds no free bay drives past.
  - Honest: no waiting line outside, nothing booked without a shopper.
  - Cheap: cars are fixed-lane tokens tied to shoppers.
  - Needs the §4 throughput changes to raise orders; without them it only shows the limit.
- **V4 – representative shoppers** (one visible shopper books k orders): rejected; invisible
  sales.
- **V5 – more visible shoppers:**
  - rejected for now: rendering cost, and the 50-slot snake and its max-load tests;
  - a later option: 64 visitors, of which at most 50 inside the store, after an iPhone
    measurement (decision D3).

**What parking adds over a pure curve (V3 against V1):**

- it makes demand and the visitor capacity visible and legible;
- it gives the player a physical growth step;
- it gives missed demand an honest picture (cars driving past).

It does not add throughput. Throughput comes from §4.4–§4.6, which V1 would need as well.

## 4. Demand and capacity model (V3)

### 4.1 The chain

A visitor passes four stages, each visible on screen:

```
demand D ──► bays (= carts) V ──► stands (sellers × speed) ──► checkout lanes ──► exit
   cars        parked cars          shoppers at pockets          lane queues
```

- **Orders per minute** X = min(D, V × 60 / W, stand capacity, lane capacity), where W is the
  visit time in seconds.
- **W** grows with the queue in front of whichever stage limits. The limiting stage is the one
  that shows a queue while its servers work at least 80 % of the time (§4.8).
- **The late ceiling.** With at most 50 visitors, orders are bounded by 50 × 60 / W: about 75
  a minute at a 40-s visit and 86 at 35 s. Late growth therefore comes from shorter visits
  (faster stands and lanes) and from bigger baskets (more items per order), not from more
  shoppers. More visitors are decision D3.

### 4.2 Demand D (arrivals per minute)

Replaces today's arrival interval in AP2 markets (`2.5 s / (1 + 0.2 × marketing)`):

```
D = 12 × (1 + 0.06 × marketing) × (1 + 0.25 × expansions + 0.02 × S)    arrivals per minute
S = Σ over open departments of (stage − 1)                                 store development
```

- Arrivals stay deterministic: one car every 60 / D seconds, as today's spawn clock.
- Rush hours still double D for their duration.
- **Development raises demand on its own:** expansions and department stages.
- **Marketing (30 levels) multiplies it** up to 2.8 ×. That gives marketing a job: a store
  with lanes and bays but little marketing shows empty bays.

| Minute (active AP2 run levels) |  10 |  20 |  30 |  60 | 120 | 240 | 480 | 480 without marketing |
| ------------------------------ | --: | --: | --: | --: | --: | --: | --: | --------------------: |
| Today's arrivals (cap)         |  34 |  53 |  72 |  82 | 115 | 168 | 168 |                    24 |
| Today's orders                 |  16 |  26 |  29 |  35 |  48 |  63 |  65 |                     – |
| **D (proposal)**               |  17 |  30 |  45 |  57 |  77 | 110 | 120 |                    43 |

- D stays above today's orders at every checkpoint, so the capacities in §4.3–§4.6 stay worth
  buying.
- A new store's demand (12 per minute) still exceeds its first capacity: 8 carts with a
  50-s visit serve about 10 per minute.
- At 10 min, D is close to today's orders (17 against 16), so demand and visitor capacity take
  turns as the limit in the first half hour. A1 guards that this phase does not get slower.
- All coefficients are playtest values to be calibrated in AP3C-B (§10).

### 4.3 Visitors: parking bays = carts

- **One capacity.** Visitor capacity V is today's `cartCapacity`: 8 + 2 per expansion + cart
  levels, at most 50. In AP2 markets the cart upgrade is presented as **"Parking bay"**: each
  level adds one bay and its cart. Its last level is the one that reaches 50 bays, so no level
  is sold that adds nothing (F6).
- **Every visitor holds exactly one bay**, from the car's arrival until it leaves. It also holds
  one cart from the cart station until it returns it. Visible shoppers ≤ V ≤ 50, as today.
- **A full lot does not create a queue.** An arriving car that finds no free bay drives past.
  It is counted as missed demand; no money, XP or order is booked. At most two passing cars are
  on screen at once; others are counted without a car.
- **Nearest bay first.** Visitors take the free bay nearest the footpath, so walks stay short
  until the lot is nearly full (§6.1).

### 4.4 Stands: preference and basket size

- **Preference.** A new shopper picks its first stand by weight w = 1 + 0.25 × (stage − 1)
  among stands with a free pocket. A stage-11 department draws 3.5 times the shoppers of a new
  one.
  - Today's rules stay: pockets per stand (6), stock fallback, and the rule that a quarter of
    shoppers ignore stock.
  - The round-robin order breaks ties, so the result stays deterministic.
- **Items per stand visit.** At most min(8, 2 + expansions + ⌊(stage − 1) / 4⌋) at that stand.
  Today it is min(6, 2 + expansions).
- **A second stand** becomes more likely as the store develops: probability
  1/3 + (mean stage − 1) / 30, at most 2/3. It adds up to 2 + ⌊(stage − 1) / 4⌋ items there.
  Today it is 1/3 and up to 2 items.
- **Total basket at most 12 items.**
- **Expected average:** about 5 items per order at 1 h and about 6 at 8 h (today 3.9–4.0
  throughout).
- **Service stays per item** (AP2: 3.5 s at speed 1). Bigger baskets give the upper seller
  places and speed levels a job (F3, F4).

### 4.5 Checkout lanes

- **Lane spots.** Each open lane has a paying spot (lane 1: today's queue start) and a
  next-customer spot of its own directly behind it, on the side the snake comes from. The
  shared snake hands its head to the first lane whose next-customer spot is free, while that
  lane still serves its current shopper. Checkout 2 then no longer waits for a walk from the
  snake.
- **Belt rule.** A cashier starts the next basket as soon as the previous order is paid, if its
  shopper stands on the next-customer spot. The shopper steps up while being scanned, and the
  order completes once they reach the paying spot. This removes F2's step-up gap without making
  anything instant.
- **Scanning per item.**
  - Staffed lane: 1.5 s per order + 0.75 s per item at cashier level 1, divided by today's
    cashier speed multiplier. A four-item basket takes 4.5 s, exactly today's staffed time.
  - The player alone at an unstaffed lane: 0.4 s + 0.15 s per item, 1.0 s for four items, as
    today.
- **Lanes 3 and 4** are new purchases: counter and cashier in one, positions in §6.2. They open
  after the second checkout and expansion 4. They are priced like the other capacity (§5).
- **One cashier speed** (`upgrades.cashier`) applies to every staffed lane.
- **No lane is idle while the snake waits**, unless its next-customer spot is still occupied.
  This is a test, not a timer.

### 4.6 Active help that adds throughput

- **Stands (unchanged rule).** The player serves a slot at 0.75 s per item. Bigger baskets and
  preference make some stand the limit more often, so this help adds throughput there.
- **Personal register (new).** At a staffed lane, the player opens a second register at the
  same counter.
  - It serves its own customer from the lane's next-customer spot, while the cashier serves
    another. It is at least as fast as the lane's cashier (the player's own speed from §4.5
    otherwise).
  - Today, help at a staffed till only speeds up the cashier, and the step-up gap eats the gain.
  - While the checkout is the limit, the register adds about 1 / N of the checkout throughput,
    where N is the number of open lanes: +25 % with four lanes.
- **The tip stays as it is:** 50 % on orders the player serves personally at checkout 1.
  Neither tips nor their share rise.

### 4.7 Drive-through (optional, AP3C-B scope decision)

- The drive-through is a second order channel. It needs no bay and no shopper in the store,
  and it already has visible cars.
- Its order size could grow with department stages in the same way as baskets.
- It is not needed for the targets. It is listed because it adds orders without adding visible
  shoppers.

### 4.8 Bottleneck indicator (engine view, data only)

Over the last 60 s of game time (the income meter's window), the limiting stage is the most
downstream stage that is saturated:

| Stage    | Saturated when                                                               |
| -------- | ---------------------------------------------------------------------------- |
| checkout | shoppers wait in the snake and the open lanes work ≥ 80 % of the time        |
| stands   | shoppers wait in pockets behind a served shopper and the sellers work ≥ 80 % |
| supply   | a stand is empty while shoppers wait for it                                  |
| parking  | ≥ 5 % of arriving cars drove past                                            |
| demand   | nothing above, and ≥ 10 % of bays are free                                   |

The indicator only reports. It changes nothing in the game, and it exists so that UI and the
bot can show or act on the real limit (F3).

## 5. Investments

| Purchase                | Exists today                        | AP3C role                                       | Price rule (decision D4) |
| ----------------------- | ----------------------------------- | ----------------------------------------------- | ------------------------ |
| Parking bay (cart)      | `carts`, 47 levels; 34 count in AP2 | one bay + cart per level, visitor capacity V    | AP2 income scale         |
| Marketing               | `customers`, 30 levels              | multiplies demand D (§4.2)                      | AP2 income scale         |
| Cashier speed           | `cashier`, 30 levels                | scanning speed of every staffed lane            | AP2 income scale         |
| Checkout 2              | `secondCashier`                     | lane 2, now with its own next-customer spot     | AP2 income scale         |
| Checkout 3, 4           | –                                   | new lanes (§4.5, §6.2)                          | new, AP2 income scale    |
| Sellers, speed, quality | AP2 departments                     | unchanged curves; bigger baskets give them work | unchanged                |
| Store expansions        | `expansion`                         | open departments, raise D and starting bays     | unchanged                |

- **AP2 income scale.** Store capacity is priced so that a level costs about 0.5–3 minutes of
  the income at the time it is typically bought. The method is the D11 one: measure in the
  bot run and set fixed amounts per level.
  - Prices are fixed per level and never a share of income or balance.
  - Below Flight prices nothing gets cheaper: the price is the larger of the two.
  - The player-level gates stay as minimums.
- **Without D4** capacity stays XP-gated after the first hour, and §9's rotation criterion
  cannot be met by decisions, only by levels.
- **Payback rule (acceptance):** a capacity level bought while its stage is the limit returns
  its price within 5 minutes of extra income.

## 6. Spatial integration (layout 7)

### 6.1 Parking lot

| Candidate                     | Space                                                                                  | Verdict                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **L1 West lot** (recommended) | x −800…−450, y 1160…1760: free of solids (checked against `layoutSolids`); grass today | Next to today's spawn point, south of the office, seen from the promenade. Reached from the drive-through road.   |
| L2 In front of the entrance   | tomato field, helper hub and trash                                                     | Rejected for now: it would shorten visits by several seconds, but moves farm and stations (a new layout version). |
| L3 North strip (y 160–380)    | free                                                                                   | Rejected: behind the store, with no entrance; shoppers would walk around the building.                            |

**L1 in detail:**

- **Ground lot:** two rows of 12 bays (50 × 100 each) facing a 120-wide central aisle, from
  y 1160 to 1760. 24 bays.
- **Parking deck** on the same footprint for bays 25–50: a visible growth step that adds no
  ground distance. Without a deck, 50 bays in two rows would run past y 2360, into the
  drive-through road, and the farthest bay would add about 7.5 s per visit.
- **Cars:** enter from the drive-through road (y ≈ 2400) along an access lane that continues
  the central aisle (x ≈ −640) south of the lot.
- **Footpath:** from the aisle's north end (x ≈ −640, y 1150) onto today's promenade. From
  there the walk-in and walk-out routes are today's: cart station, entrance outside, entrance.
  - About 290 units more on the way in than today's spawn point (−350, 1150), and 190 more on
    the way out than today's exit (−450, 1150).
  - That adds about 1.5 s per visit at outside speed (110 × 3 units per second).
  - Up to 3.7 s more for the farthest bay. Nearest-bay-first keeps the average far below that
    until the lot is nearly full.
- **No solids for the player:** cars are visual, like shoppers. The manager can walk across.
- **Visible budget:**
  - parked cars ≤ 50, instanced;
  - moving cars on the access lane ≤ 4, plus ≤ 2 passing cars;
  - shoppers ≤ 50, unchanged.

### 6.2 Checkout lanes 3 and 4

Free floor around the checkouts, checked against `layoutSolids` with all expansions and
checkout 2:

| Lane | Counter           | Cashier   | Paying spot                     | Note                                                                                                                                                  |
| ---: | ----------------- | --------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
|    1 | 1510, 880 (today) | 1560, 880 | 1453, 915 (today's queue start) | Next-customer spot: today's first snake slot                                                                                                          |
|    2 | 1830, 880 (today) | 1880, 880 | 1773, 915 (today)               | Gets a next-customer spot of its own instead of one transfer at a time                                                                                |
|    3 | 1960, 880         | 2010, 880 | 1903, 915                       | Production wing, east of checkout 2. Free; the tomato-paste stand (1930, 660) must stay reachable north of it                                         |
|    4 | 1640, 880         | 1690, 880 | 1583, 915                       | Between checkouts 1 and 2. Free, but its paying spot is about 40 units from cashier 1 (1560, 880), and the cashier pad (1700, 960) would need to move |

- **Next-customer spots** lie directly behind each paying spot, on the side the snake comes
  from. Their exact positions are layout data in AP3C-B, checked by the route tests.

- **Lane 4 is tight.** If the layout tests (max load with 50 shoppers, organic load, every
  stand reachable) fail for it, lane 4 is replaced by a **packer** at each lane. A packer halves
  the per-item part of scanning, takes no new floor, and is decided in AP3C-B (decision D5).
- **Positions go into `layout.ts`** as layout data (AP1D MAP-03, one authoritative layout). They
  are not renderer constants.

### 6.3 What stays

- The 50-slot snake, the in-store routes, stand pockets, expansions and the drive-through.
- Layout version 7. The lot and lanes 3/4 are state-dependent additions to it, like
  checkout 2, with no new layout version.

## 7. Saves

AP2 has not been released, so AP3C ships as **AP2 economy revision 2** (`ECONOMY_REVISION`
1 → 2), with no new save version.

| Data                                 | Where                                 | Older (revision 1) save                                                        |
| ------------------------------------ | ------------------------------------- | ------------------------------------------------------------------------------ |
| Lanes 3 and 4                        | `ap2.checkoutLanes` (0–2 extra lanes) | 0                                                                              |
| Visitor's bay                        | `customers[].bay` (optional)          | Assigned on the first step, nearest free bay first                             |
| Visitor's lane                       | `customers[].lane` (optional)         | Shoppers in the snake keep their order and get a lane when they reach its head |
| Demand totals                        | `ap2.demand: { arrived, missed }`     | 0; safe integers, clamped like other counters                                  |
| Baskets, targets, in-flight services | unchanged fields                      | Kept as saved. New rules apply to new shoppers only                            |
| Demand window, bottleneck view       | not saved (like the income meter)     | Empty after loading                                                            |

- **Revision 1 saves load and play on revision 2.** Levels, balances, totals, claimed goals and
  baskets stay unchanged. Nothing is re-priced or refunded retroactively; this is the existing
  AP2 rule for revisions.
- **A revision-1 build refuses revision-2 saves**, as it does today for any later revision.
- **Flight Edition and AP1 are untouched:** no new field, rule or price outside `economy: 'ap2'`.
- **Save tests:** round trip with cars parked, shoppers at lanes 3/4 and a personal register
  mid-order; a revision-1 save mid-queue; a revision-2 save refused by a revision-1 build.

## 8. Balancing impact

- **Income rises with throughput.** Items per minute ×1.8–2.3 at 8 h would raise income by the
  same factor at equal prices.
- **Without compensation, quality runs ahead.** A quality level costs 1.01 × the previous one
  relative to income, so ×2.3 income reaches about ln 2.3 / ln 1.01 ≈ 84 quality levels further
  by 8 h. The leading department would stand at about 480 instead of 395, close to the cap of 500.
- **Compensation, in order:**
  1. Store capacity priced on the income scale (D4) becomes a real money sink competing with
     quality.
  2. If the pacing still leaves the corridor (q100 at 40–80 min, q300 at 3.5–6.5 h, quality cap
     not before 8 h), only the quality cost growth (1.01) is adjusted, in revision 2.
     Prices and milestones stay as approved in AP2.
  3. AP2 goal rewards stay about one minute of income (D11). They are re-measured on the
     revision-2 run.
- **Automation keeps working.** Every new mechanism has a staffed form: lanes with cashiers,
  sellers, bays, marketing. Only the personal register and stand help need the player.
- **Money safety.** A full 12-item basket at quality 500 is at most 12 × $29.73M ≈ $357M,
  far below `Number.MAX_SAFE_INTEGER`.

## 9. Acceptance criteria

> A4, A5, A7 (bay measure) and A12 (payback) are revised in §14.6.

Measured with the AP2 report (`tests/ap2-economy-sim.test.ts`), extended with the probe's
columns:

- visit time split;
- lane throughput;
- idle time while a queue waits;
- missed demand;
- free bays;
- the limiting stage.

Checkpoints from 10 min to 8 h, active and automation runs, frozen-market branches.

| #   | Criterion                                                                                                                                                                                | Today (AP2)                                       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| A1  | Orders per minute ≥ 35 at 1 h, ≥ 55 at 2 h, ≥ 70 at 4 h and ≥ 75 at 8 h, still growing by ≥ 5 % from 4 h to 8 h; at 10, 20 and 30 min at most 5 % below today's                          | 35, 48, 63, 65; +3 %                              |
| A2  | Items per minute at 8 h ≥ 1.8 × today's (≥ 460)                                                                                                                                          | ≈ 254                                             |
| A3  | Active help, frozen markets at 1, 2, 4, 8 h: throughput gain (basket value without tips) ≥ 8 % in the best help mode                                                                     | 1–5 %                                             |
| A4  | At 4 h and 8 h: ≥ 3 departments with ≥ 3 sellers per stand and ≥ 4 departments beyond speed 8; sellers work 50–85 %                                                                      | 1–2 with ≥ 3 sellers, 2–3 beyond speed 8; 35–48 % |
| A5  | Checkout is the limiting stage in ≥ 2 separate windows between 30 min and 8 h. In those windows the lanes work ≥ 50 % and stand idle while a queue waits ≤ 30 %                          | idle 64–83 %                                      |
| A6  | Every stage (demand, parking, stands, checkout) is limiting in at least one window; no stage limits for more than 60 consecutive minutes while its next level is affordable and unlocked | parking/carts always                              |
| A7  | Missed demand ≥ 5 % of arrivals in some windows; ≥ 10 % free bays in others                                                                                                              | –                                                 |
| A8  | No invisible sales: booked orders = shoppers who paid at a lane + drive-through orders; missed cars book nothing                                                                         | –                                                 |
| A9  | Visible shoppers ≤ visitor capacity ≤ 50 at every step; every shopper holds one bay                                                                                                      | ≤ 50                                              |
| A10 | Routes: max load (50 shoppers, all lanes, nobody serving for 60 s) and organic load as in AP1D; nobody stuck ≥ 15 s; 0 walkouts in bot runs                                              | passes                                            |
| A11 | Automation reaches ≥ 70 % of the active run's cumulative sales at 1 h and ≥ 80 % at 8 h, 0 walkouts                                                                                      | 77 %, 92 %                                        |
| A12 | Pacing corridor (§8); investment gap median ≤ 30 s up to 4 h; a capacity level costs ≥ 0.5 min of income when bought and pays back ≤ 5 min                                               | capacity < 0.01 min                               |
| A13 | Saves as in §7; Flight Edition and AP1 suites unchanged                                                                                                                                  | –                                                 |
| A14 | iPhone (WebKit phone projects): max-load fixture with 50 shoppers, full lot and 4 lanes; frame time no more than 10 % above today's 50-shopper fixture                                   | –                                                 |

## 10. Work split

| Package    | Owner                  | Content                                                                                                                                                                                                                                                                                          |
| ---------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **AP3C-B** | Claude (engine)        | Demand D, bays = carts, missed demand, preference, baskets, lane spots and belt rule, per-item scanning, lanes 3/4 (or packer), personal register, AP2 income-scale prices, bottleneck view, saves revision 2, layout data for lot and lanes, bot and report columns, calibration, tests A1–A13. |
| **AP3C-C** | ChatGPT (rendering/UI) | Lot, deck and bays from layout data; instanced parked, arriving, leaving and passing cars; lanes 3/4 counters and cashiers; personal register cue; fuller carts (up to 6 item models plus a heap); bottleneck cue from the view; purchase pads for lanes; A14.                                   |
| **AP3C-D** | Coordinator            | Integration on one baseline, owner playtest of the first 20 minutes and of a late market.                                                                                                                                                                                                        |

**Engine interface (proposal, additive; the implemented interface is in §13.3):**

```ts
engine.getDemandView(): {
  demandPerMinute: number;      // D from §4.2
  arrivalsPerMinute: number;    // cars that found a bay, last 60 s
  missedPerMinute: number;      // cars that drove past, last 60 s
  bays: { used: number; total: number };
  lanes: readonly { id: 1 | 2 | 3 | 4; open: boolean; staffed: boolean; busy: number; waiting: number; personalRegister: boolean }[];
  limitingStage: 'demand' | 'parking' | 'supply' | 'stands' | 'checkout';
  measuredMs: number;           // 0 … 60 000, as getIncomeRate()
};
// layout.ts: parkingBay(state, index), laneSpots(state, lane) — one authoritative layout (MAP-03)
```

- **Order inside AP3C-B:**
  1. checkout lanes, scanning per item, personal register (F2);
  2. baskets and preference (F3, F4);
  3. demand, bays and missed demand;
  4. prices (F6);
  5. calibration.
- Each step is measured with the report before the next.
- Rendering starts on the reviewed layout data and view (AP3C-B step 3).

## 11. Decisions for the product owner

| #   | Decision                                                                                                                   | Recommendation |
| --- | -------------------------------------------------------------------------------------------------------------------------- | -------------- |
| D1  | Accept the diagnosis (§2): fix lanes, service and prices first; parking makes demand visible but does not raise throughput | Yes            |
| D2  | Variant V3: parking bays are the cart capacity; full lot → cars drive past, no queue outside                               | Yes            |
| D3  | At most 50 visible shoppers; 64 (≤ 50 inside) only after an iPhone measurement                                             | Keep 50        |
| D4  | Price store capacity (bays, marketing, cashier, lanes) on the AP2 income scale; player-level gates stay as minimums        | Yes            |
| D5  | Belt rule and next-customer spots (§4.5); lanes 3 and 4 at the §6.2 positions; packer instead of lane 4 if its routes fail | Yes            |
| D6  | Demand curve, preference and basket parameters as playtest values (§4.2, §4.4)                                             | Yes            |
| D7  | Balancing corridor (§8), with only the quality cost growth as the compensating knob; D11 rewards re-measured               | Yes            |
| D8  | Ship as AP2 economy revision 2, no new save version                                                                        | Yes            |
| D9  | West lot L1 with a deck for bays 25–50                                                                                     | Yes            |
| D10 | Drive-through growth (§4.7) in AP3C-B or later                                                                             | Later          |

## 12. Risks

- **Lane geometry.** Lane 4 next to cashier 1 may crowd the aisle; packer fallback (D5).
- **Preference crowding.** Strong weights could fill the pockets of one department while others
  stay empty. The pocket limit (6) and stock fallback stay; weights are capped by the formula.
- **Bot bias.** The AP2 bot buys speed only at visible lines (F3). AP3C-B lets it read the
  bottleneck view, so the report measures the design, not the bot's blind spot.
- **Pacing.** §8 estimates assume income grows with throughput; the corridor and the single knob
  keep the reviewed pacing.
- **Rendering budget.** Cars must be instanced, and the deck must not hide shoppers on the
  footpath (A14).
- **Late ceiling.** 50 visitors bound orders by 50 × 60 / W (§4.1). If A1 fails at 8 h because
  visits stay long, the levers are faster stands and lanes, then decision D3 (more visitors),
  not more demand.
- **Lanes too fast.** Per-item scanning with today's cashier curve (up to 13.95 ×) may make the
  lanes so fast late that the checkout never limits again. A5 catches it; the calibration
  lever is the per-order part of scanning, not a slower cashier.

## 13. AP3C-B implementation (engine)

Status: **implemented on the PR branch, not merged.** AP2 markets only (`economy: 'ap2'`,
economy revision 2). Flight Edition and AP1 run none of these rules and show none of these
fields (`tests/ap3c-demand.test.ts`, last block).

### 13.1 What was built

| Contract                    | Implementation                                                                                                                                                                                                                           |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §4.2 demand D               | `demandPerMinute` (`src/game/data/demandEconomy.ts`); the AP2 spawn clock runs on it, rush doubles it                                                                                                                                    |
| §4.3 bays = carts           | every visitor holds `customers[].bay`, lowest free index first; a car without a free bay (or without a stand with room) drives past and counts in `ap2.demand.missed`; nothing is booked for it; cart levels stop at 50 (`upgradeLimit`) |
| §4.4 preference and baskets | first stand by stage weight (`weightedChoice`, deterministic per shopper id); items per visit and second-stand chance grow with expansions and stages; baskets up to 12                                                                  |
| §4.5 lanes                  | lanes 2–4 have their own lines (pay spot plus four next spots); shoppers join the shortest line; lanes also take the snake's next shopper; belt rule; scanning per item; lanes 3 and 4 for sale after checkout 2 and expansion 4         |
| §4.6 personal register      | the player at a staffed lane adds a second register's rate to the same order (see 13.2)                                                                                                                                                  |
| §4.8 bottleneck indicator   | `DemandMonitor`, read through `engine.getDemandView()`; data only                                                                                                                                                                        |
| §5 prices (D4)              | see 13.4                                                                                                                                                                                                                                 |
| §7 saves                    | revision 2 fields restored and clamped; revision-1 saves load (13.5)                                                                                                                                                                     |

### 13.2 Deviations from the draft

- **Personal register as a rate.** The player's register does not take a second shopper from
  the next-customer spot. It adds its rate to the order being scanned: order time
  `1 / (1 / cashier + 1 / register)`, the register never slower than the cashier. Same
  throughput gain while the checkout limits, no second paying spot per lane, and the progress
  ring the renderer already draws (`checkoutProgress / checkoutDuration`) stays correct.
- **Own lines instead of one shared next spot.** Lanes 2–4 each have a pay spot and four next
  spots south of it. A shopper who finishes shopping joins the shortest line with room
  (lanes 2–4 only while they are shorter than the snake). The snake's head also lets a shopper
  pass whose remaining walk is much shorter, so a far shopper never blocks the head.
- **Patience while being served.** A shopper whose stand service advances does not lose
  patience, like a paying shopper. Waiting for a free seller, or at an empty stand, still does.
  Without this, 12-item baskets at one seller produced walkouts that no purchase could explain.
- **Item counts.** First stand: 1 to its maximum, spread evenly over shoppers. Second stand:
  between half of and all of `2 + ⌊(stage − 1) / 4⌋`. The 12-item basket caps the sum.
- **Bays per expansion.** AP2 markets start with 8 bays and add 3 per expansion (draft: 2), so
  the lot reaches 50 bays with 30 cart levels. With 2 per expansion, the 2-h target (A1) was
  missed by the player-level gates on cart levels.
- **Lot as data.** `PARKING_LOT`, `PARKING_BAYS` and `parkingBay(index)` describe the lot and
  deck. Shoppers still arrive at and leave from the existing promenade points at the lot's
  footpath; the lot draws no solids, so no route changed.
- **Calibrated curve values** differ from the draft table; see 13.4.

### 13.3 Engine views for rendering (AP3C-C), additive and read-only

Nothing below changes the game when read. All of it is empty or `null` outside AP2.

```ts
// Checkout lanes, lane 1 first (open lanes only).
engine.getCheckoutLaneViews(): readonly {
  id: 1 | 2 | 3 | 4;
  counter: Vec2; cashier: Vec2; pay: Vec2; next: readonly Vec2[];
  staffed: boolean;            // lane 1 once a cashier is hired; lanes 2–4 always
  playerServing: boolean;      // the player stands at this lane's register
  servingCustomerId: number | null;
  progress: number;            // 0–1 of the current order
  waiting: number;             // shoppers bound for this lane, walking or standing
  queued: number;              // of those, standing in line now
  inLine: number;              // of `waiting`, in the line: standing or stepping up (§14.3)
}[];

// Lane 3/4 purchase (pads or menu).
engine.getCheckoutLaneOffer(): { lane: 3 | 4; cost: number; playerLevel: number; available: boolean; reason?: string } | null;
engine.purchaseCheckoutLane(): { ok: true; lane; cost } | { ok: false; reason };

// Demand and bottleneck, last 60 s of game time (not saved).
engine.getDemandView(): DemandView | null;   // src/game/data/demandEconomy.ts

// Per stand (DepartmentView.stands[]), in addition to sellers / waitingCustomers / activeServices:
activeSellers: number;          // sellers working on a shopper right now
slots: readonly {
  customerId: number;
  items: number;                // items this service hands over
  progress: number;             // 0–1
  seller: number | null;        // 0-based seller on this slot; null: the player alone
  player: boolean;              // the player serves or helps on this slot
  advancing: boolean;           // someone works on it and the stand has stock
}[];

// Shoppers: customers[].bay (0–49) from arrival to departure; customers[].lane (2–4) while in a
// lane's own line (states *SECOND*; absent there means lane 2), unset in the snake (lane 1).
// Layout: CHECKOUT_LANES, openCheckoutLanes(state), PARKING_LOT, PARKING_BAYS, parkingBay(i).
// Upgrades: upgradeLimit(state, id) is the last level for sale (carts stop at 50 bays in AP2).
```

The visit, parking, drive-past and scan-item views and the shared layout for lane offers and
the deck ramp were added for the PR #29 handoff: see §15.

Per stand the renderer can derive:

- sellers present: `sellers`;
- sellers serving now: `activeSellers` (idle sellers: `sellers − activeSellers`);
- whether shoppers wait: `waitingCustomers > 0`;
- which slots are served, by whom and how far: `slots`.

### 13.4 Calibrated values (revision 2)

All in `AP3C_CURVES` (`src/game/data/demandEconomy.ts`) unless noted. Calibrated with the AP2
bot on the production engine (`tests/ap2-economy-sim.test.ts`).

| Value                         | Draft (§4–§5)               | Revision 2                                                                                                      |
| ----------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Demand base                   | 12 per minute               | 20 per minute                                                                                                   |
| Demand per marketing level    | 0.06                        | 0.06                                                                                                            |
| Demand per expansion          | 0.25                        | 0.08                                                                                                            |
| Demand per stage above 1      | 0.02                        | 0.004                                                                                                           |
| Bays                          | 8 + 2 per expansion + carts | 8 + 3 per expansion + carts, at most 50                                                                         |
| Capacity price (D4)           | 0.5–3 min of income         | 0.5 min of the income scale at the unlocking player level; checkout 2 and lanes 3/4 1.5 min; never below Flight |
| Lanes 3 and 4                 | after checkout 2, exp. 4    | same, from player level 40 and 60                                                                               |
| Quality cost growth (§8 knob) | 1.01                        | 1.012 (`AP2_CURVES.qualityCost.growth`)                                                                         |
| Scanning, preference, baskets | §4.4–§4.5                   | unchanged                                                                                                       |

- **Income scale.** `capacityPrice.incomeByLevel` holds the bot's income per minute at
  player levels 1–130, interpolated geometrically (`incomeScale`). Prices are fixed per level
  and never read the market's income or balance.
- **Why demand grows less with development.** With the draft's coefficients, D ran at about
  twice the possible orders from minute 30 on: the lot was full all the time and marketing had
  no job. Now marketing decides whether the lot fills (D without marketing ≈ 33 at 8 h,
  with all 30 levels ≈ 92).

### 13.5 Saves

- Economy revision 2. Saved: `ap2.checkoutLanes` (0–2), `ap2.demand` (safe integers),
  `customers[].bay` (0–49, unique), `customers[].lane` (3–4 while open). Baskets and in-flight
  stand services accept up to 12 items in AP2.
- A revision-1 save loads with no extra lane, zero totals and bays assigned from 0; a shopper of
  a lane that is not open falls back to lane 2 or the snake. A save of a later revision is
  refused (`tests/ap3c-demand.test.ts`).
- Not saved: the demand window and the bottleneck samples (empty after loading).

### 13.6 Results and acceptance (revision 2)

Report: [ap3c-simulation-report.md](ap3c-simulation-report.md) (three 8-h runs on the production
engine, about 35 minutes). "Today" is the AP2 report the draft was measured against (§2.1).

| Minute                 |       10 |       20 |       30 |       60 |      120 |      240 |      480 |
| ---------------------- | -------: | -------: | -------: | -------: | -------: | -------: | -------: |
| Orders/min, today      |     16.0 |     26.4 |     29.4 |     35.0 |     48.0 |     63.4 |     65.2 |
| Orders/min, revision 2 |     16.6 |     32.2 |     34.8 |     44.2 |     55.6 |     78.6 |     78.0 |
| Items/min, revision 2  |       35 |       96 |      132 |      210 |      286 |      457 |      487 |
| Missed cars            |     23 % |     12 % |     30 % |     15 % |     12 % |     12 % |     15 % |
| Lanes open / busy      | 1 / 72 % | 1 / 77 % | 1 / 94 % | 2 / 56 % | 2 / 60 % | 4 / 19 % | 4 / 16 % |

Active run, goal rewards claimed. Walkouts: 0 in all three runs.

| #   | Status      | Measured                                                                                                                                                                                                                                                                                                                                |
| --- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | partly      | 44.2 / 55.6 / 78.6 / 78.0 orders per minute at 1 / 2 / 4 / 8 h: met. 10–30 min above today. Growth 4 h → 8 h −1 % (target ≥ +5 %): **not met**                                                                                                                                                                                          |
| A2  | met         | 487 items per minute at 8 h (1.9 × today)                                                                                                                                                                                                                                                                                               |
| A3  | **not met** | best help mode: 17 % at 20 min, 5 % at 1 h, 1 % at 4 h, 2 % at 8 h (report branches at 20, 60, 240, 480 min)                                                                                                                                                                                                                            |
| A4  | partly      | 4 h and 8 h: all 8 departments with ≥ 3 sellers per stand and speed > 8: met. Sellers work 8–10 % (target 50–85 %): **not met**                                                                                                                                                                                                         |
| A5  | **not met** | checkout limits in one window only (30 min: 25 % of the seconds, automation 16 %); there the lanes work 94 % and stand idle with a line 1 %                                                                                                                                                                                             |
| A6  | partly      | every stage limits at least once (supply, stands and demand up to 20 min, checkout at 30 min, parking). From 1 h on, parking limits all the time; up to 2:50 h the next cart level is locked by player level, then the lot is full                                                                                                      |
| A7  | met         | missed cars 11–36 % in every window; ≥ 10 % free bays only in the first window (10–11 %)                                                                                                                                                                                                                                                |
| A8  | met         | a car that drives past books nothing (money, sales, orders, XP unchanged); orders are booked when a shopper pays at a lane or the drive-through hands over an order (drive-through unchanged)                                                                                                                                           |
| A9  | met         | shoppers ≤ bays ≤ 50 at every step, one unique bay each (tests and the max-load fixture)                                                                                                                                                                                                                                                |
| A10 | met         | max load: 50 shoppers, 4 lanes, one minute without any service, then 239 orders in 3 min; longest stop on the way to a lane 2.2 s (limit 15 s); 0 walkouts. Bot runs: 0 walkouts. AP1D route suites unchanged                                                                                                                           |
| A11 | partly      | automation reaches 62 % of the active run's sales at 1 h (**not met**, today 77 %) and 91 % at 8 h (met); income per minute at 1 h is 78 % of the active run's                                                                                                                                                                          |
| A12 | partly      | corridor met: q100 at 42:48, q300 at 3:37 h, cap not reached by 8 h (tomato 400). Gap median 1–16 s up to 4 h: met. Bays cost 0.2–0.7 min of income when bought; marketing and cashier levels bought in bulk long after their unlock level 0.02–0.8 min (prices are fixed per level). A single bay cannot pay back within 5 min (below) |
| A13 | met         | revision-1 saves load, revision-2 round trip, later revisions refused; Flight Edition and AP1 suites pass unchanged                                                                                                                                                                                                                     |
| A14 | –           | rendering (AP3C-C)                                                                                                                                                                                                                                                                                                                      |

Goal rewards (D11) stay at 0.6–0.9 min of income for most goals; `full-market` 2.7 min,
`ap2-full-team` and `ap2-two-lanes` below 0.3 min.

**One cause behind A1 (late growth), A3, A4 (busy), A5 and A6.** From about 1 h on the lot is the
ceiling: orders per minute ≈ bays ÷ visit time. With 50 bays and visits of about 40 s it stops
near 78. Everything behind it idles (lanes 16–22 %, sellers 8–10 %), so help adds no
throughput, checkout never limits again and the stages stop rotating. Items per minute still
grow a little (bigger baskets), orders do not.

**A12 payback.** While parking limits, one cart level adds one bay of up to 50, about 2 % of
throughput. A price of at least 0.5 min of income then pays back after about 25 min, not 5.
The two parts of A12 cannot both hold for single-bay levels; revision 2 keeps the price rule
(D4) and accepts the longer payback.

**A11.** The automation run falls behind between 10 and 30 min, while the stands limit (one
seller, bigger first-stand baskets) and the active player serves at stands. At 1 h it trails by
a few minutes of growth, which the sales ratio at that steep point turns into 62 %.

### 13.7 How to measure

```
AP2_SIM_CALIBRATE=claimed AP2_SIM_LOG=<file> npx vitest run tests/ap2-economy-sim.test.ts -t writes
AP2_SIM=docs/ap3c-simulation-report.md npx vitest run tests/ap2-economy-sim.test.ts
AP3C_PROBE=1 AP3C_PROBE_OUT=<file> npx vitest run tests/ap3c-demand-probe.test.ts
npx vitest run tests/ap3c-demand.test.ts
```

The first prints one line per checkpoint (orders, items, demand, missed cars, lanes, limiting
stage, store levels), the capacity purchases with their price in minutes of income, and the
corridor times (q100, q300). `AP2_SIM_UNTIL=<minutes>` stops early.

### 13.8 Open levers (decisions, not built)

> Lever 2 (early automation) and lever 3 (A12 wording) are settled in §14.4 and §14.6.

1. **Late stage after the full lot (A1, A3, A5, A6).** One of: drive-through orders that grow
   with department stages and need no bay (§4.7, D10); 64 bays after the iPhone measurement
   (D3, A14), about a quarter more ceiling; or stand and lane times that grow with basket size,
   so that sellers, speed, lanes and help limit again once baskets reach 8–12 items.
2. **Early automation (A11).** A smaller first-stand basket in the first expansions, or faster
   stage-1 stands in AP2, so that the stands limit less while only the active player can help.
3. **A12 wording.** Payback ≤ 5 min for store capacity as a whole (for example bays from one
   expansion), not per single-bay level.

## 14. AP3C-B final balancing pass

Product review of PR #26 at 424c8a3: sellers and lanes idled, active help added little, and every
department served at one shared pace. This pass changes the department curves, the seller
places, the checkout measure and the sim bot's capacity rules. It adds no mechanic: no
drive-through work, no 64 bays, no new lane rule, no change to rendering or seller art.
Economy revision stays 2: PR #26 has not shipped, and nothing here needs a migration step.

### 14.1 Department service times

Before, every department served at 3.5 s per item, 4.5 % faster per speed level, down to
0.25 s: at quality 500 (speed 60) every seller handed over 230 items a minute, and a dairy seller
earned 2.8 × a tomato seller. Now each department has a base time and a floor of its own
(`AP2_CURVES.service`, `departmentItemMs(department, speed)`); the speed step stays 4.5 % per
level. Speed stays one of the three local upgrades.

| Department | Base price (q1) | s per item, speed 1 | Floor, s | Floor from speed | Items/min per seller, speed 1 → floor |
| ---------- | --------------: | ------------------: | -------: | ---------------- | ------------------------------------: |
| tomato     |              $5 |                 2.6 |     0.35 | 47 (quality 350) |                            23.1 → 171 |
| egg        |              $7 |                 3.2 |     0.40 | 49 (quality 400) |                            18.8 → 150 |
| corn       |             $10 |                 3.5 |     0.45 | 48 (quality 350) |                            17.1 → 133 |
| coffee     |             $12 |                 4.0 |     0.55 | 47 (quality 350) |                            15.0 → 109 |
| berry      |             $11 |                 4.0 |     0.55 | 47 (quality 350) |                            15.0 → 109 |
| garden     |              $8 |                 4.4 |     0.60 | 47 (quality 350) |                            13.6 → 100 |
| bakery     |             $13 |                 4.8 |     0.65 | 47 (quality 350) |                             12.5 → 92 |
| dairy      |             $14 |                 5.2 |     0.70 | 47 (quality 350) |                             11.5 → 86 |

One seller, primary product, at equal quality with every speed level open there
(`tests/ap3c-balance-lab.test.ts`, "Departments at equal levels"): price · s per item · items
per minute · revenue per minute.

| Department | q1, speed 8            | q25, speed 16            | q100, speed 28            | q300, speed 44              | q500, speed 60               |
| ---------- | ---------------------- | ------------------------ | ------------------------- | --------------------------- | ---------------------------- |
| tomato     | $5 · 1.91 · 31 · $157  | $116 · 1.34 · 45 · $5.2K | $3.3K · 0.79 · 76 · $252K | $156K · 0.39 · 153 · $23.8M | $4.13M · 0.35 · 171 · $708M  |
| egg        | $7 · 2.35 · 26 · $179  | $162 · 1.65 · 36 · $5.9K | $4.7K · 0.97 · 62 · $287K | $218K · 0.48 · 124 · $27.1M | $5.78M · 0.40 · 150 · $867M  |
| corn       | $10 · 2.57 · 23 · $233 | $232 · 1.81 · 33 · $7.7K | $6.7K · 1.07 · 56 · $375K | $311K · 0.53 · 114 · $35.4M | $8.26M · 0.45 · 133 · $1.10B |
| coffee     | $12 · 2.94 · 20 · $245 | $278 · 2.07 · 29 · $8.1K | $8.0K · 1.22 · 49 · $393K | $374K · 0.60 · 100 · $37.2M | $9.91M · 0.55 · 109 · $1.08B |
| berry      | $11 · 2.94 · 20 · $225 | $255 · 2.07 · 29 · $7.4K | $7.3K · 1.22 · 49 · $360K | $342K · 0.60 · 100 · $34.1M | $9.08M · 0.55 · 109 · $991M  |
| garden     | $8 · 3.23 · 19 · $148  | $186 · 2.27 · 26 · $4.9K | $5.3K · 1.34 · 45 · $238K | $249K · 0.66 · 90 · $22.5M  | $6.61M · 0.60 · 100 · $661M  |
| bakery     | $13 · 3.53 · 17 · $221 | $302 · 2.48 · 24 · $7.3K | $8.7K · 1.46 · 41 · $355K | $405K · 0.72 · 83 · $33.6M  | $10.73M · 0.65 · 92 · $991M  |
| dairy      | $14 · 3.82 · 16 · $220 | $325 · 2.69 · 22 · $7.3K | $9.3K · 1.58 · 38 · $353K | $436K · 0.78 · 77 · $33.4M  | $11.56M · 0.70 · 86 · $991M  |

- Tomato is the fastest department at every speed level; its floor is half of dairy's.
- A later department no longer gets both a higher price and the same item rate: its price per
  item is up to 2.8 × tomato's, its item rate at most 0.5–0.6 × tomato's. Per seller minute the
  best department earns 1.4–1.6 × tomato (was 2.8 ×), and garden earns less than tomato.
- No waiting time is added and nobody is slowed across the board. Tomato became faster than
  before (2.6 s, was 3.5 s), egg and corn serve near the old pace, the later departments take
  longer and reach their floor at quality 350.
- Realised booked revenue per department (frozen markets, staff only, §14.5): at 4 h tomato
  books $25.4M a minute, third of eight after coffee ($46.5M) and garden ($33.3M), and its
  seller minute is worth $6.4M (coffee $11.6M, garden $8.3M, dairy $2.7M). Egg stays the
  smallest department (one stand, $1.7M a minute).

### 14.2 Seller places

At most four sellers per stand (`AP2_CURVES.maxStaff`), per stand and not per department.
Two places from the start, a third at quality 25, a fourth at quality 100
(`AP2_CURVES.staffSlots`, `maxStaff(quality)`). Hiring gets steeply dearer: seller n + 1 costs
12 × base price × `hireCost.steps[n]` with steps 1, 5, 120, 2600 (before: 5ⁿ, six places).

| Seller | Opens at    | Tomato |   Corn |  Dairy |
| ------ | ----------- | -----: | -----: | -----: |
| 1st    | start       |    $60 |   $120 |   $168 |
| 2nd    | start       |   $300 |   $600 |   $840 |
| 3rd    | quality 25  |  $7.2K | $14.4K | $20.2K |
| 4th    | quality 100 |  $156K |  $312K |  $437K |

The purchase message names the quality that opens the next place ("Reach quality 25 to hire
more sellers"); a full stand says "Every seller place is filled". The goal `ap2-full-team`
(four sellers on a stand) now pays $150K (was $200K for six), and its progress counts towards
four. Nothing in the rendering changes.

**Transition rule for saves.** Before this pass a stand took stage + 1 sellers, at most six.

- A save keeps every seller it hired under that rule (`keptStaff`). Loading never removes a
  seller who was bought within the old rule, and those sellers serve.
- No seller beyond today's places can be bought: a stand with five or six sellers stays as it
  is, and a stand with three sellers at quality 10 hires again only at quality 100.
- The view reports `maxStaff` as the larger of today's places and the sellers on the stand,
  so a seller row never shows more sellers than places.
- Only sellers beyond even the old rule (an edited save) are cut, to the old rule's limit.
- Flight Edition and AP1 saves have no sellers per stand and are untouched.

### 14.3 Checkout: measure and investments

**Measure.** A shopper who steps up in a moving snake walks again (`MOVING_TO_CHECKOUT`), and
in a fast line shoppers walk at the line's pace without ever standing. The lane views counted
only standing shoppers (`queued`), so the bottleneck view and the bot saw almost no line while
a third of the bays were held at the checkout. Additive and read-only:

- `CheckoutLaneView.inLine` (and `CheckoutSystem.shoppersInLine()`): shoppers in the lane's
  line, standing, stepping up after standing, or walking within 2.5 queue spacings of their
  place. Only the walk from the shelves to the line is left out.
- The bottleneck view counts `inLine` as waiting, and a lane as busy while it scans or while a
  line steps up to it.
- Parking: `stages.demand.freeBays` counts every shopper on the lot, arriving and leaving
  ones too, because each holds a bay.

**Bot.** It no longer buys lanes or scanning speed because the lot is full. Each comes from
the checkout's own load, over the last minute:

- Scanning speed (cashier levels): the lanes scan at least 70 % of the time while a line waits
  at least half of it. A lane that waits for its next shopper to walk up gains nothing from a
  faster cashier.
- Another lane (second checkout, lanes 3 and 4): the lanes are at work (scanning or with a
  line stepping up) at least 85 % of the time and hold at least 1.5 shoppers in line per lane.
- Either, when the bottleneck view names the checkout a third of the minute (≥ 15 % of the
  visitors in line, lanes busy ≥ 80 %).

At a full lot the bot buys speed for the department where shoppers spend the most seller time,
and a seller there only where a line waits. Independently of the store's limit it hires where a
line waits while the department's sellers are busy 80 % of the time.

After buying scanning speed, a lane or a seller, the bot measures a full minute again before
the next such purchase (the checkout as a whole; sellers per department). Without that pause the
window still held the minute before the purchase: in the first final run it bought ten
scanning levels within one minute at 3:39 h.

**Two, three and four lanes under otherwise equal conditions** (frozen markets, staff only,
4 min each; "slow scanning" sets cashier level 1, a real checkout bottleneck):

| Market                     | Lanes, scanning as frozen: orders/min (busy · shoppers in line)  | Slow scanning: orders/min (busy · in line)               |
| -------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------- |
| 20 min (1 lane, cashier 5) | 1 lane 33.5 (80 % · 2.5); 2 lanes 33.5 (44 % · 1.4)              | –                                                        |
| 1 h (2 lanes, cashier 6)   | 2: 43.8 (59 % · 2.4); 3: 43.5 (39 % · 1.7); 4: 44.3 (30 % · 0.9) | 2: 26.8 (100 % · 13.6); 3: 35.3 (+32 %); 4: 39.0 (+46 %) |
| 4 h (3 lanes, cashier 9)   | 2: 74.8 (67 % · 3.3); 3: 76.8 (47 % · 3.4); 4: 78.5 (38 % · 2.8) | 2: 24.8 (100 % · 37.1); 3: 34.5 (+39 %); 4: 45.0 (+81 %) |

- Where the lanes limit (slow scanning), a third lane adds 32–39 % more orders and a fourth
  another 10–30 %. Where they do not, a further lane adds −1 to +2 % and costs 6–69 minutes of
  the market's income (20 min: second lane $384K, 69 min; 1 h: third lane 6.3 min, fourth
  35 min), so the bot leaves it.
- The 4-h market shows the case in between: its third lane, bought by the bot, is worth 2.7 %
  of orders against two lanes (74.8 → 76.8 a minute, 3.3 shoppers in line per lane with two);
  a fourth adds 2.3 % of orders and 1.4 % of basket value (payback 35.5 min, over the 15 min of
  A12′) and is not bought.
- Scanning follows the scanning share only: the 4-h bot market runs at cashier 9. Before the
  split of the two rules (lanes from the line, scanning from the scanning share) the same
  market had cashier 19 with the lanes busy 31 % of the time; under the old full-lot rule,
  cashier 30.

### 14.4 Early automation

`AP3C_LAB_EARLY`: an active and an automation run side by side to 60 min. "Behind by": how many
minutes earlier the active run reached the automation run's sales.

| Variant (bot as of this pass unless noted)            | Ratio 20 min | Ratio 60 min | Behind by at 60 min |
| ----------------------------------------------------- | -----------: | -----------: | ------------------: |
| Revision 2 as reviewed (one pace, 3.5 s; §13.6)       |            – |         62 % |                   – |
| Tomato 2.8 s, first-stand basket base 2 (earlier bot) |         72 % |         71 % |             3.6 min |
| Tomato 2.8 s, first-stand basket base 1 (earlier bot) |         65 % |         68 % |             4.4 min |
| Tomato 2.4 s (earlier bot)                            |        115 % |        103 % |        none (ahead) |
| Tomato 2.6 s (earlier bot)                            |         81 % |         79 % |             2.8 min |
| Tomato 2.6 s, bot before the one-minute re-measure    |         66 % |         93 % |             0.8 min |
| **Tomato 2.6 s, final**                               |     **62 %** |     **85 %** |         **2.1 min** |

- A smaller first-stand basket (base 1 instead of 2 items) does not help: service gets
  shorter, but every visit buys less, in the automation run too, which fell further behind
  (68 % instead of 71 %, 4.4 min instead of 3.6). The basket stays at base 2.
- The first stand's time is the lever: at 2.4 s the active player loses every lead, at 2.6 s
  the active run stays ahead at every checkpoint from 10 to 60 min (automation at 62–82 % of
  its sales between 10 and 45 min) while automation keeps up with its throughput by 1 h
  (39.1 orders a minute against 40.6).
- The one-minute re-measure (§14.3) costs the automation run about a minute at 1 h (2.1 min
  behind instead of 0.8): it waits after every lane, scanning level and seller. The rule stays,
  because without it the bot bought capacity on a line it had already served.
- The ratio at 1 h swings between runs (70–95 %): sales grow about tenfold between 45 and
  60 min, so a lead of one or two minutes moves it by a quarter. The lag in minutes is the
  steadier measure.

### 14.5 Frozen markets: marginal value of staff, lanes and help

Bot markets at 20, 60 and 240 min, loaded as saves, 60 s to settle, 4 min measured, one factor
changed at a time. Full tables: [ap3c-balance-lab.md](ap3c-balance-lab.md).

| Market | Orders/min | Visit s (walk · stand wait · served · line · pay) | Bays: arriving · shopping · checkout · leaving | Sellers · busy | Lanes · busy |
| ------ | ---------: | ------------------------------------------------- | ---------------------------------------------- | -------------- | -----------: |
| 20 min |       33.5 | 42.9 (25.5 · 1.8 · 9.2 · 5.1 · 1.2)               | 14 · 40 · 27 · 15 %                            | 13 · 40 %      |     1 · 80 % |
| 1 h    |       43.8 | 42.9 (28.1 · 0.5 · 9.6 · 3.5 · 1.3)               | 14 · 40 · 27 · 17 %                            | 26 · 26 %      |     2 · 59 % |
| 4 h    |       76.8 | 38.1 (30.6 · 0.1 · 3.8 · 2.9 · 0.8)               | 16 · 31 · 29 · 19 %                            | 30 · 16 %      |     3 · 47 % |

Marginal value against the market as frozen (staff only; orders and basket value per minute):

| Change                              | 20 min                                          | 1 h                                                | 4 h                                            |
| ----------------------------------- | ----------------------------------------------- | -------------------------------------------------- | ---------------------------------------------- |
| 1 seller per stand                  | −1 % orders, −1 % basket                        | −4 % orders, −4 % basket                           | −3 % orders, −4 % basket                       |
| 2 sellers per stand                 | +1 % orders, +4 % basket; $3.7K, payback 15 min | +1 % orders, +1 % basket; $1.3K, payback < 0.1 min | as frozen (2 per stand)                        |
| 3 sellers per stand                 | as 2; $98.7K, payback 415 min                   | −1 % orders, no gain over 2; $117K                 | ±0; $115K                                      |
| 4 sellers per stand                 | as 3; $2.16M                                    | as 3; $2.61M                                       | ±0; $2.61M                                     |
| Further lane                        | ±0 orders, +3 % basket; 69 min of income        | 3rd −1 % (6.3 min), 4th +1 % (35 min)              | 4th +2 % orders, +1 % basket, payback 35.5 min |
| Player helps (till or longest line) | +4 % orders, −4 % basket, tips 14 % of basket   | +2 % orders, +1 % basket, tips 0.7 %               | +1 % orders, +0.3 % basket, tips 1.4 %         |
| Active player (supply and help)     | +1 % orders, ±0 basket, tips 4 %                | +1 % orders, ±0 basket, tips 0.8 %                 | +1 % orders, +0.5 % basket, tips 0.4 %         |

Seller utilisation, per department and over all sellers (staff only, as frozen):

| Market | tomato |  egg | corn | coffee | berry | garden | bakery | dairy | All sellers |
| ------ | -----: | ---: | ---: | -----: | ----: | -----: | -----: | ----: | ----------: |
| 20 min |   20 % | 47 % | 27 % |   60 % |  45 % |   43 % |   81 % |     – |        40 % |
| 1 h    |   24 % | 22 % | 45 % |   33 % |  62 % |   16 % |   22 % |  11 % |        26 % |
| 4 h    |   17 % | 22 % | 11 % |   22 % |  10 % |   18 % |   17 % |  15 % |        16 % |

- A second seller per stand pays back at once at 1 h. At 20 min it takes 15 min: the lines
  wait at two stands only (coffee and bakery), and the checkout limits that market 59 % of the
  time, so a faster stand feeds a longer checkout line. A third or fourth seller adds nothing
  over the second in any of the three markets. The cap of four costs no throughput.
- At 4 h every stand has two sellers, 16 % busy, and neither fewer (−3 % orders with one) nor
  more sellers pay. Before the one-minute re-measure the bot's 4-h market had 46 sellers
  (10 % busy), under the six-place rule and the old bot 70 (10 %).
- Active help is small in all three markets: +4 % orders at 20 min (tips 14 % of the basket
  value), +1–2 % at 1 h and 4 h. A3 (≥ 8 % throughput gain) is not met (§14.7).
- Late markets: a visit takes 38 s, 31 s of it walking (80 %), and arriving and leaving
  shoppers hold 35 % of the bays. With all 50 bays full, orders ≈ 50 ÷ visit time. Service
  and checkout are 20 % of a visit; making them faster (sellers, speed, lanes, help) can
  shorten a visit by a few per cent at most. This is the limit behind low late utilisation.

### 14.6 Acceptance criteria, revised (P1)

Replaces A4, A5's lane measure, A7's bay measure and A12's payback in §9. A1–A3, A6, A8–A11 and
A13–A14 stay; the goals of active throughput gain (A3), stage rotation (A6) and the checkout
limiting in ≥ 2 windows (A5's first sentence) are unchanged.

| #    | Criterion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A4′  | No required number of sellers. Frozen markets (20 min, 1 h, 4 h) report the marginal value of 1–4 sellers per stand (orders, items, basket value per minute, price, payback) and seller utilisation per department and over all sellers, separately. Met when: a second seller pays back within 5 min wherever a line waits, the bot never hires where the department's line is short and its sellers idle, and no department runs above 90 % busy with a waiting line for a whole window. |
| A5′  | Checkout lines count shoppers stepping up and walking with a moving line. On frozen markets with 2, 3 and 4 lanes: a lane adds ≥ 10 % orders where the checkout limits (slow scanning) and the bot buys lanes and scanning only there; lanes bought by the bot are busy (scanning or with a line) ≥ 50 % in the window they were bought.                                                                                                                                                   |
| A7′  | Free bays count every shopper on the lot, arriving and leaving ones included.                                                                                                                                                                                                                                                                                                                                                                                                              |
| A12′ | Payback by type of capacity. Sellers and speed: ≤ 5 min where a line waits. Lanes: ≤ 15 min where the checkout limits. Bays: judged per expansion or for the lot as a whole; a single cart level may take longer than 5 min (one bay of up to 50 is ≤ 2 % of throughput). The price rule (D4) stays.                                                                                                                                                                                       |

### 14.7 Progression (final run) and acceptance

Report: [ap3c-simulation-report.md](ap3c-simulation-report.md), three 8-h runs with the final
curves and bot. Active run, goal rewards claimed; "as reviewed" is §13.6 (424c8a3).

| Minute                      |           10 |            20 |            30 |           60 |          120 |       240 |       480 |
| --------------------------- | -----------: | ------------: | ------------: | -----------: | -----------: | --------: | --------: |
| Orders/min, today           |         16.0 |          26.4 |          29.4 |         35.0 |         48.0 |      63.4 |      65.2 |
| Orders/min, as reviewed     |         16.6 |          32.2 |          34.8 |         44.2 |         55.6 |      78.6 |      78.0 |
| Orders/min, final           |         17.6 |          29.8 |          33.0 |         43.2 |         56.4 |      76.0 |      77.4 |
| Items/min, final            |           38 |            88 |           126 |          205 |          287 |       438 |       482 |
| Lanes open / busy, reviewed |     1 / 72 % |      1 / 77 % |      1 / 94 % |     2 / 56 % |     2 / 60 % |  4 / 19 % |  4 / 16 % |
| Lanes open / busy, final    |     1 / 79 % |      1 / 80 % |      1 / 88 % |     2 / 59 % |     2 / 60 % |  3 / 48 % |  4 / 39 % |
| Scanning (cashier level)    |            2 |             5 |             5 |            6 |            7 |         8 |         9 |
| Sellers · busy, all         |     4 · 50 % |     11 · 35 % |     18 · 31 % |    27 · 24 % |    28 · 31 % | 30 · 16 % | 30 · 15 % |
| Seller busy, per department |      42–58 % |        0–50 % |       16–52 % |      13–46 % |      19–57 % |   11–26 % |    8–24 % |
| Missed cars                 |         18 % |          11 % |          27 % |         10 % |         11 % |       4 % |       4 % |
| Limiting stage (top)        | parking 39 % | checkout 43 % | checkout 81 % | parking 97 % | parking 97 % | none 78 % | none 78 % |

- Throughput stays at the reviewed level (−1 to −3 % from 20 min on, within the spread between
  runs); 482 items a minute at 8 h.
- Lanes now work: three lanes at 4 h are busy 48 % of the time (reviewed: four lanes, 19 %).
  The bot bought 9 scanning levels in 8 h (reviewed 4-h market: cashier 30; the first final run
  before the one-minute re-measure: 20 by 3:40 h). Lanes: second at 46:41, third at 2:38 h,
  fourth at 6:34 h.
- Sellers: two per stand from 1 h on, 30 sellers at 4 h, 16 % busy (reviewed: every department
  with ≥ 3 per stand, 8–10 % busy). No stand gets a fourth seller, so the bot no longer reaches
  `ap2-full-team` (four sellers on a stand) within 8 h; a player can hire for it from quality 100.
- Corridor: tomato q100 at 43:25, q300 at 3:30 h, quality 400 at 8 h (cap 500 not reached).
  Investment gap median 0–8 s up to 4 h.
- Automation reaches 80 % of the active run's sales at 1 h and 96 % at 8 h (reviewed: 62 %,
  91 %); the side-by-side run of §14.4 gives 85 %, 2.1 min behind.
- Active help on frozen automation markets (5 min, report section "Active work"): best
  throughput gain 3 % at 20 min, 7 % at 1 h, 2 % at 4 h, 0 % at 8 h (reviewed: 17, 5, 1, 2 %).
  With tips the player at the till adds 42 %, 18 %, 16 % and 7 % of revenue. The drop at
  20 min: the stands no longer limit that market (tomato faster, sellers where lines wait), so
  help at a stand shortens nothing that limits.

| #    | Status      | Measured                                                                                                                                                                                                                                                                                                                          |
| ---- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1   | partly      | 43.2 / 56.4 / 76.0 / 77.4 orders a minute at 1 / 2 / 4 / 8 h and 17.6 / 29.8 / 33.0 at 10–30 min: met. Growth 4 h → 8 h +2 % (target ≥ +5 %): **not met** (the lot)                                                                                                                                                               |
| A2   | met         | 482 items a minute at 8 h                                                                                                                                                                                                                                                                                                         |
| A3   | **not met** | best help mode 3 / 7 / 2 / 0 % throughput at 20 min / 1 h / 4 h / 8 h; with tips +42 / +18 / +16 / +7 % revenue                                                                                                                                                                                                                   |
| A4′  | partly      | marginal value of 1–4 sellers and utilisation per department and overall reported (§14.5, report). Second seller pays back at once at 1 h, after 15 min at 20 min (checkout limits there); third and fourth add nothing. Bot hires only for a line, re-measured after each hire. No department above 86 % busy in any window: met |
| A5   | **not met** | checkout limits in one window per run (30 min: 81 % active, 93 % without rewards, 71 % automation); from 1 h on the lot limits                                                                                                                                                                                                    |
| A5′  | partly      | moving line counted (`inLine`). Slow scanning: third lane +32–39 %, fourth +10–30 %: met. Bot: 9 scanning levels in 8 h; third lane at 2:38 h pays back in 3.4 min (4-h lab market): met. Fourth lane at 6:34 h, then 39 % busy (target ≥ 50 %): **not met**                                                                      |
| A6   | partly      | every stage limits at least once (stands and supply at 5 min, demand at 10 min, checkout at 20–30 min, parking). From 1 h the lot limits; up to 2:50 h the next cart level is locked by player level, then the lot is full                                                                                                        |
| A7′  | met         | missed cars 4–27 % in every window; free bays count every shopper; ≥ 10 % free bays only in the first windows (12 % at 5 min)                                                                                                                                                                                                     |
| A8   | met         | unchanged (booking tests)                                                                                                                                                                                                                                                                                                         |
| A9   | met         | unchanged (capacity tests, max-load fixture)                                                                                                                                                                                                                                                                                      |
| A10  | met         | 0 walkouts in all bot runs; route and max-load suites pass                                                                                                                                                                                                                                                                        |
| A11  | met         | automation 80 % of the active run's sales at 1 h, 96 % at 8 h, 0 walkouts                                                                                                                                                                                                                                                         |
| A12′ | partly      | corridor and gap median: met. Sellers ≤ 5 min where a line waits: 1 h met, 20 min 15 min. Lanes where the checkout limits: third lane 3.4 min, met; fourth lane 35.5 min. Bays judged for the lot (D4 price rule kept)                                                                                                            |
| A13  | met         | save tests including a stand with six sellers under the old rule; Flight Edition and AP1 suites unchanged                                                                                                                                                                                                                         |
| A14  | –           | rendering (AP3C-C)                                                                                                                                                                                                                                                                                                                |

### 14.8 How to measure

```
AP3C_LAB=<report.md> AP3C_LAB_CACHE=<dir> npx vitest run tests/ap3c-balance-lab.test.ts -t frozen
AP3C_LAB_EARLY=<report.md> npx vitest run tests/ap3c-balance-lab.test.ts -t "side by side"
AP3C_LAB_SET='{"service.tomato.itemMs":2400}' …   # a candidate value, this process only
AP2_SIM=docs/ap3c-simulation-report.md npx vitest run tests/ap2-economy-sim.test.ts
```

`AP3C_LAB_PHASES` (default `20,60,240`) and `AP3C_LAB_MINUTES` (default 4) pick the markets
and the measured time. The cache directory keeps the bot markets as save files, so a second
lab run skips the bot runs. The lab is opt-in; without its variables it is skipped.

### 14.9 Open points

Decisions outside this pass; none is started here.

- **64 bays.** Only after the physical iPhone measurement (A14). From the full lot on,
  throughput is orders ≈ bays ÷ visit time.
- **Walking time.** 80 % of a late visit is walking, and arriving and leaving shoppers hold a
  third of the bays. Shorter routes (bays nearer the door, stands nearer the lanes) or faster
  shoppers would raise late throughput and, with it, the value of sellers, lanes and help. Each
  changes the layout or a mechanic.
- **Drive-through** unchanged, not extended.
- **Egg** stays the smallest department in every phase (one stand; $1.7M a minute at 4 h
  against $7.9M–$46.5M for the others). Its curve is untouched here; a second egg stand or a
  price step is a candidate for a later pass.
- **Throughput from active help (A3).** Help adds tips (7–42 % of revenue) but at most 7 % of
  throughput; late, nothing. A larger gain needs help to shorten what limits: the walk (layout)
  or the lot. A stronger checkout or stand boost from the player would be a new mechanic and is
  not built.
- **`ap2-full-team`.** The goal asks for four sellers on one stand, which no measured market
  needs; the bot no longer reaches it in 8 h. Decided (§15.6): it stays as an optional goal, a
  player's choice.
- **Fourth lane.** The bot bought it at 6:34 h for 0.19 min of income; it adds about 2 % and
  ran 39 % busy afterwards. Cheap, but not a real bottleneck: a stricter lane rule would need
  more measurements than this pass. Decided (§15.6): it stays available as built.
- **Early ratio.** The automation ratio at 1 h moves between 70 % and 95 % across close variants
  because sales grow tenfold from 45 to 60 min; the lag in minutes (§14.4) is the measure to
  judge.

## 15. Integration handoff (AP3C-C interfaces)

The balancing of §14 is accepted as the basis for the next product playtest; it is not a full
product acceptance. The unmet parts of A1, A3, A4′, A5, A6 and A12′ stay as documented in
§14.7. No further long-run simulation was made for this section; nothing below changes a price,
a service time, a curve or a measured number of §14.

This section closes the interfaces the presentation layer (PR #29, `src/game/rendering/world/ap3c/`)
asked of the engine. All of them are read-only views or shared layout data, empty or `null`
outside AP2, and none makes the engine wait for an animation. Tests: `tests/ap3c-integration.test.ts`.

### 15.1 Visits: one id for car and shopper

`customer.id` is the authoritative visit id. Within one engine session ids only grow, so no two
visits share one. A load starts a new session: the visits on the lot keep their ids, and new
ids continue above them (and above the market's served and walked-out count); an id of a visit
that left before the save can come again after the load, after its car is long gone from the
view. The shopper keeps its bay (`customer.bay`, saved) from arrival to departure. The car and
the shopper of one visit share that id: a car never exists without its shopper, and every AP2
shopper has a bay (revision-1 saves are given one on load).

```ts
engine.getParkingView(): ParkingView | null;   // src/game/data/demandEconomy.ts; null outside AP2
ParkingView {
  openBays: number;                 // bays bought: 0 … openBays − 1 (deck from index 24)
  visits: { visitId; bay; phase: 'arriving' | 'shopping' | 'leaving' }[];  // by bay, every
                                    // shopper in the market; arriving = ENTERING, leaving = LEAVING
  transitions: ParkingTransition[]; // last PARKING_LOG_MS (10 s) of game time, oldest first
  missed: MissedVisit[];            // same window
}
ParkingTransition { kind: 'arrive' | 'depart'; visitId; bay; at; point }
MissedVisit       { missId; at; reason: 'parking' | 'stands' }
```

- **Arrival.** `arrive` is logged in the step the car takes its bay. `at` is game time
  (`state.elapsed`, ms), `point` is where the shopper appears: `GAME_CONFIG.customerSpawn`, on
  the lot's footpath side of the promenade. The shopper is in the market from that step on.
- **Departure.** `depart` is logged in the step the shopper reaches `GAME_CONFIG.customerExit`
  (`point`) and is removed. The bay is free from that step on.
- **Window.** Each transition and drive-past stays in the view for 10 s of game time (at most
  256 entries), so a renderer reading every frame sees each one at least once and can key it by
  `kind` + `visitId` or by `missId`. The log is not saved: after a load the view starts with
  the visits on the lot and empty logs.

Mapping to the presentation types of PR #29 (`Presentation.ts`), done by the adapter:

| Presentation                                      | Engine                                                |
| ------------------------------------------------- | ----------------------------------------------------- |
| `ParkingView.openBays: number[]`                  | `0 … openBays − 1`                                    |
| `{ visitId, phase: 'parked', bay }`               | each entry of `visits` without a running animation    |
| `{ visitId, phase: 'arriving', bay, startedAt }`  | `transitions` with `kind: 'arrive'`, `startedAt = at` |
| `{ visitId, phase: 'departing', bay, startedAt }` | `transitions` with `kind: 'depart'`, `startedAt = at` |
| `{ missId, phase: 'passing', startedAt }`         | `missed`, `startedAt = at`                            |

Routes and keyframes stay with the adapter (`PARKING_LOT`, `parkingBay(i)`, `deckRamp`).

### 15.2 Drive-pasts and their reason

A car that finds no place drives past and leaves no visitor. `reason` says why:

- `parking`: every open bay was taken (more bays help);
- `stands`: a bay was free, but every open stand already had as many shoppers as it takes
  (`shoppersPerStand`; more sellers or stands help).

`missId` is the market's drive-past total after it (`DemandView.totals.missed`), so the ids run
on without gaps. `DemandView.missedPerMinuteBy { parking, stands }` splits the measured rate and
adds up to `missedPerMinute`. The parking stage of the bottleneck view
(`stages.parking.missed`) still counts both reasons, as in every run of §14.

### 15.3 The item being scanned

The engine scans an order as one timed task (§14.3); individual items are not simulated. The
item identity is defined from that task, deterministically:

- `scanOrder(basket)`: the basket's items in product order (`PRODUCTS`), one entry per item;
- the items come first and take equal shares of the order's item time; the fixed order time
  is the payment at the end (lane constants, or the player's own when they work an unstaffed
  lane alone);
- `CheckoutLaneView.item: { product; index; count; startedAt } | null`: the item being scanned
  now, `null` while the lane is idle and while the order is paid. `startedAt` is the game time
  the item began; the shopper is `servingCustomerId`.

This fills the prepared `CheckoutItemCue { lane, customerId, product, startedAt }` as
`{ lane: view.id, customerId: view.servingCustomerId, product: item.product, startedAt: item.startedAt }`,
one cue per change of `item.index`. A belt that empties, or a cash pile that cannot take the
sale, resets the order to its first item.

### 15.4 Shared layout data

- **Lane purchase.** `CHECKOUT_LANES[2 | 3].offer` is where lane 3 or 4 is offered while it is
  closed: south of the lane's cash pile, past the end of its future line, on open floor and at
  least 100 px from every spot of an open lane. `CheckoutLaneOffer.position` carries it, so the
  renderer's pad (`CheckoutView.offer.position`) needs no own coordinates. Lane 3:
  (1925, 1068), the value the preview was reviewed with; lane 4: (1605, 1068). The purchase
  itself stays `engine.purchaseCheckoutLane()`, called by the pad (`activateLaneOffer`).
- **Deck ramp.** `PARKING_LOT.deckRamp { entrance: (-640, 2015), deck: (-640, 1810) }`: a
  straight ramp on the aisle axis from the access road to the deck's south edge, drawn once a
  deck bay (index ≥ 24) is open. It matches the reviewed fixture (`e2e/fixtures/ap3c/scenario.ts`);
  a test keeps both in step with the lot.

### 15.5 Reduced scope (instead of larger mechanic changes)

- **No engine wait for cars.** The shopper appears at `customerSpawn` in the step the car takes
  its bay, and the bay is free in the step the shopper leaves. The car's drive in and out is
  presentation only and must run beside the shopper, never before it: the renderer starts the
  arrival animation at `at` and lets the shopper walk from the footpath at once; it never draws
  a pedestrian at a car without a visit, and never holds a shopper back.
- **Bay turnover.** A bay freed in the last `BAY_TURNOVER_MS` (8 s) is taken again only when no
  other open bay is free, so a departing car usually has time to clear it. When the lot is full,
  a just-freed bay is reused at once: the renderer may then shorten the departing animation or
  let the arriving car wait visually. Which bay a visitor takes has no effect on the game.
- **Item identity** is the engine's definition of §15.3, not individually scanned items. A real
  per-item scan (items leaving the basket one by one) would change the checkout mechanic and is
  not built.
- **Walking paths.** Shoppers still walk the existing promenade routes between `customerSpawn`,
  the stands, the lanes and `customerExit`; the lot's footpath and bays do not change routes.

### 15.6 Product decisions

- Four sellers stay an optional goal: no stand needs them, nothing forces the player to hire
  them, and `ap2-full-team` stays as it is, a player's choice.
- The fourth lane stays available as built (§14.3).
- No raise to 64 bays or customers before the physical iPhone measurement (A14).
- No new mechanic for active help; no further change to the price and service time curves.
- The drive-through is unchanged.

### 15.7 Follow-ups (open)

- **Customer walking paths.** 80 % of a late visit is walking (§14.9); shorter routes would
  raise late throughput and the value of sellers, lanes and help. A layout or mechanic change.
- **Long-term throughput of active help (A3).** Help adds tips but at most 7 % of throughput,
  late nothing (§14.9).
- **Live acceptance.** The engine is accepted together with the live presentation, so AP2 does
  not switch to economy revision 2 before the presentation is in.

## Appendix A. Probe

`tests/ap3c-demand-probe.test.ts`, opt-in:

```
AP3C_PROBE=1 npx vitest run tests/ap3c-demand-probe.test.ts --silent=false
```

- **Market.** For each setup a fresh AP2 market on the production engine, layout 7:
  - every store upgrade at least 1, expansion 4, checkout 2 and a cashier;
  - cart, marketing, cashier and helper levels from the AP2 automation run at that minute;
  - every department at quality 100 / 180 / 270 / 360 (stages 6 / 7 / 9 / 11), close to that
    run's departments;
  - one seller at speed 1 per stand, except where the setup says otherwise. The 8-h setups use
    the sellers and speed the active bot bought by then: tomato 4 / 28, egg 2 / 12,
    coffee 3 / 23.
- **Run.** The AP2 bot plays two minutes to settle, then five measured minutes, without
  purchases or goal claims.
- **Stock.** Shelves are topped up every step unless the setup uses the helpers' own supply.
- **What is measured:**
  - visit phases per finished visitor;
  - orders paid per lane;
  - queue length;
  - time checkout 1 does not progress while the snake holds a shopper.
- **Scope.** Probe only: no engine code is replaced or changed, and it is not a balance run.

Full output (main `61af8d3`):

| Setup                                    | Carts | Orders/min | Items/order | Visit s: outside / to stand / at stand / checkout area | Carts full | Queue | Till 1 / 2 orders/min | Till 1 busy | Till 1 idle with a queue |
| ---------------------------------------- | ----: | ---------: | ----------: | -----------------------------------------------------: | ---------: | ----: | --------------------: | ----------: | -----------------------: |
| 60 min                                   |    26 |       31.4 |         3.9 |                         55.7: 14.0 / 6.1 / 21.9 / 13.7 |       95 % |   5.7 |            18.8 / 8.6 |        36 % |                     64 % |
| 60 min, all stands at top speed          |    26 |       40.8 |         4.0 |                          41.4: 14.0 / 5.9 / 4.6 / 16.9 |       92 % |   9.7 |           26.2 / 10.6 |        50 % |                     50 % |
| 60 min, player helps                     |    26 |       37.2 |         3.9 |                         47.1: 14.0 / 5.8 / 12.5 / 14.9 |       93 % |   7.4 |           23.2 / 10.0 |        36 % |                     64 % |
| 60 min, helper supply                    |    26 |       30.2 |         3.9 |                         56.1: 14.0 / 7.1 / 20.9 / 14.1 |       96 % |   5.7 |            18.2 / 8.6 |        35 % |                     65 % |
| 60 min, helper supply, player helps      |    26 |       34.0 |         3.9 |                         50.5: 13.9 / 7.7 / 14.0 / 14.8 |       94 % |   6.8 |            22.0 / 8.8 |        39 % |                     61 % |
| 120 min                                  |    35 |       37.4 |         3.9 |                         60.5: 14.0 / 6.5 / 26.0 / 14.0 |       95 % |   7.2 |           23.0 / 10.4 |        27 % |                     73 % |
| 120 min, all stands at top speed         |    35 |       54.0 |         4.0 |                          41.7: 13.9 / 6.0 / 3.9 / 17.9 |       91 % |  14.1 |           38.0 / 12.0 |        45 % |                     55 % |
| 240 min                                  |    50 |       49.0 |         3.9 |                         63.5: 13.9 / 6.5 / 27.9 / 15.2 |       95 % |  10.6 |           34.4 / 10.6 |        17 % |                     83 % |
| 240 min, all stands at top speed         |    50 |       67.6 |         4.0 |                          46.5: 13.9 / 5.9 / 2.8 / 24.0 |       93 % |  24.8 |           50.2 / 13.4 |        25 % |                     75 % |
| 480 min                                  |    50 |       63.6 |         4.0 |                         49.8: 13.9 / 6.0 / 11.0 / 18.9 |       94 % |  17.9 |           46.6 / 13.0 |        23 % |                     77 % |
| 480 min, helper supply                   |    50 |       61.0 |         3.9 |                         51.6: 13.9 / 6.4 / 12.6 / 18.6 |       94 % |  16.6 |           44.6 / 12.4 |        22 % |                     78 % |
| 480 min, player helps                    |    50 |       64.0 |         4.0 |                          49.6: 13.9 / 5.9 / 9.5 / 20.3 |       93 % |  19.3 |           46.6 / 13.4 |        23 % |                     77 % |
| 480 min, all stands at top speed         |    50 |       70.2 |         4.0 |                          45.4: 13.9 / 5.9 / 1.8 / 23.8 |       93 % |  25.2 |           52.6 / 13.6 |        26 % |                     74 % |
| 480 min, top speed, player at checkout 1 |    50 |       70.8 |         4.0 |                          45.0: 13.9 / 5.9 / 1.8 / 23.4 |       92 % |  25.2 |           53.6 / 13.2 |        22 % |                     78 % |
| 480 min, six sellers, top speed          |    50 |       70.2 |         4.0 |                          45.4: 13.9 / 5.9 / 1.8 / 23.8 |       93 % |  25.2 |           52.6 / 13.6 |        26 % |                     74 % |
