# AP4E — Economy & Customer Patience: Engine Implementation

Status: **ready for coordinator review**, draft PR #37, branch
`claude/flight-edition-phase-1a-0t6atn`, based on main `7a3e69d`. Not merged, not released. Contract: `docs/AP4EF_PLAYTEST_POLISH.md` (BAL-01 to BAL-05). The
measurement report is `docs/ap4e-measurements.md`.

All values below are **candidates** from the AP4E measurements, not release values. They live in
one place, `src/game/data/ap4Economy.ts` (`AP4_ECONOMY`).

## 1. Scope

- **AP4 markets only.** Every rule here is gated by `state.supply`. Flight Edition, AP1 and AP2
  keep their prices, their single 120-s patience budget and their limits. Their suites pass
  unchanged.
- **Engine, data and shared types only.** No change to rendering, UI, CSS, i18n, world geometry,
  `main.ts`, `GameRuntime.ts` or `WorldRenderer.ts`. New player-facing text: none. The walkout
  notice keeps its translated text.
- **Kept:** individual department service times, four regular sellers per stand, sellers kept
  from older saves, at most 50 customers, central receiving and finite supply, and every
  purchased level and balance in existing saves.
- **No new features.** There are no new upgrades, currencies or menus.

## 2. Customer patience (BAL-01)

### Rule

A shopper in an AP4 market has two budgets per visit:

| Budget   | Candidate | Used while the shopper …                                                                                                           |
| -------- | --------: | ---------------------------------------------------------------------------------------------------------------------------------- |
| Stand    |      45 s | stands at a stand, still needs goods and is not served now: the stand is empty (`stock`) or no seller or player is free (`seller`) |
| Checkout |      60 s | has its goods and waits to join a line, or stands in a line (snake or lane) while no lane scans its order (`checkout`)             |

- **Cumulative per phase.** Each budget adds up every wait of its phase during the visit.
  Moving on to a second stand does not refill the stand budget. The checkout budget is
  separate: a shopper who used most of its stand budget still gets the full checkout budget.
- **No patience is used while:**
  - walking: to a stand, between stands, to and along a line, stepping up in a moving line, or
    leaving;
  - being served at a stand (`DepartmentSystem.servedShoppers`);
  - being scanned (`CheckoutSystem.scanned`: the lane's order has started);
  - paying.
- **Lines that cannot move** still use patience. This covers:
  - an unstaffed lane 1 with the player away;
  - a full cash pile, which halts scanning until it is collected.

### Walkout

When a budget runs out, the shopper walks out at once. There is no delay and no grace period.

1. Its basket goes back to the stands. Goods that do not fit stay in `returnedStock` and fill
   the stand as soon as there is room. No good is lost.
2. Its stand slot is released: the department drops it at its next step because the shopper no
   longer needs goods. Its line place is released too: the lane (`customer.lane`) is cleared and
   the shopper leaves the snake.
3. Nothing is booked: no sale, no tip, no XP, no served order.
4. It walks out through the entrance (`leaveRoute`) and keeps its parking bay until it has left
   the market. The bay is freed at the actual departure, with the usual `depart` transition.
5. `totalWalkouts` counts it. The notice keeps its translated text and adds
   `walkout: { customerId, phase, cause, waitedMs }`.

### Saves

- **New field.** Each customer saves its use per budget as `CustomerData.waited = { stand,
checkout }` (ms). On load, each value is clamped to `0 … budget`.
- **Older saves.** An AP4 save from before AP4E has no `waited` field, so its shoppers start with
  fresh budgets. Its old `patienceElapsed` is kept but no longer read in AP4.
- **Other markets.** Flight, AP1 and AP2 saves never carry `waited`.

### Interface for the cue (AP4F)

`GameEngine.getPatienceView(): PatienceView | null` (null outside AP4, read-only):

```ts
interface PatienceView {
  standLimitMs: number;
  checkoutLimitMs: number;
  warningShare: number; // 1/3
  customers: readonly CustomerPatienceView[]; // every shopper not leaving
}
interface CustomerPatienceView {
  customerId: number; // visit id, as in ParkingView
  phase: 'stand' | 'checkout'; // the budget that applies now
  waiting: boolean; // uses patience right now
  cause: 'stock' | 'seller' | 'checkout' | null;
  waitedMs: number;
  limitMs: number;
  remaining: number; // 0–1
  warning: boolean; // waiting, with at most a third of the budget left
}
```

The cue should follow `warning`. Served, scanned, paying or walking shoppers never show it,
whatever is left of their budget.

## 3. Staff prices (BAL-02)

The AP4 cost paths, as measured on a new market (`upgradeCost`, `levelCost`):

| Purchase                         |       AP4D (main) |      AP4E candidate | Rule                                                                |
| -------------------------------- | ----------------: | ------------------: | ------------------------------------------------------------------- |
| First tomato seller              |               $60 |            **$120** | seller factor 12 → 24 × primary base price × step (1, 5, 120, 2600) |
| Second tomato seller             |              $300 |            **$600** | same                                                                |
| Third / fourth tomato seller     | $7,200 / $156,000 |  $14,400 / $312,000 | same; they open at quality 25 and 100                               |
| Second seller, other departments |         $420–$840 |         $840–$1,680 | same; these departments open with one seller                        |
| First cashier                    |              $150 |            **$350** | `cashierHire`; cashier levels 2+ are speed and keep $225, $338, …   |
| Stock worker 1, 2                |        $160, $288 |      **$450, $855** | `450 × 1.9^(n−1)`, never below the AP2 price                        |
| Stock worker 3, 4                |        $519, $934 |     $1,800, $23,108 | at least half a minute of income at the unlocking player level      |
| Stock worker 5–8                 |     $1,046–$1,469 | $128,098–$2,960,214 | same (player level 20, 25, 30, 35)                                  |

**Unchanged:**

- quality, e.g. tomato $30, $37, $44, …;
- department speed, e.g. tomato $45, $57, $72, …;
- worker carry and speed;
- bays, marketing, shelf, inventory and delivery rate;
- checkout lanes;
- every Flight and AP2 price.

Quality 30 → 50 and speed 45 → 80 were comparison candidates only. They are not applied: the
measurements show that the small upgrades are what keeps purchases regular.

- **Why an income floor for workers.** In AP4D, workers 5–8 cost about $1,000–$1,500, less
  than a minute of income at the player level that unlocks them. They were bought at once and
  never felt like a decision. Workers now follow the store-capacity rule (bays, shelf, extra
  lanes): `incomeMinutes` (0.5) × `incomeScale(player level)`. A worker therefore costs about
  the same as other capacity unlocked at the same player level, e.g. worker 5 the same as
  cashier level 6. The setting is `AP4_ECONOMY.stockWorkers.incomeMinutes`; 0 turns the floor
  off.
- **Player-level gates are unchanged.** Stock worker n still needs its player level (5, 10, 15,
  …).
- **Owned levels are not re-priced or refunded.** A save keeps its levels, sellers, workers and
  exact balance. Only the next purchase uses the new price.

## 4. Stock-worker cap (BAL-03)

- **Cap.** An AP4 market hires at most **8** stock workers (`upgradeLimit`); AP2 keeps 20.
- **Larger teams.** A save that already has more keeps them all and can hire no more: the limit
  is the larger of its team and the cap.
- **Why 8.** See `docs/ap4e-measurements.md`, "Stock workers". On the 4-h market (carry and
  speed 29):
  - 17 workers are 29 % busy, 8 workers 64 %, 6 workers 90 %;
  - 4 to 17 workers all sell the same 492 items per minute.

  With early carry and speed (level 4), 6 to 10 workers still sell 492 per minute, 4 workers
  sell 463 (30 % of the time a shopper waits at an empty stand) and 2 workers 286. So 6 workers
  carry a late market, and 8 leaves room for weaker carry and speed levels.

- **Carry and speed keep their value.** With 4 workers, raising carry or speed from 4 to 14
  restores the full 492 per minute. Below the cap, these levels replace more workers.

## 5. Upgrade preview (BAL-05)

`GameEngine.previewDepartmentUpgrade(id, kind, mode): DepartmentOfferPreview | null`. It returns
null outside AP2 and AP4 markets and is read-only. Types are in `src/game/data/departments.ts`.
For one button (x1, x10 or MAX) of a department upgrade it returns:

- **Offer:**
  - `levels` and `cost`, the exact sum;
  - `available`;
  - `blocked`: `closed`, `limit` with `unlockQuality`, or `money` with `shortfall`;
  - `reason`: the text the purchase would return;
  - `quote`.
- **Before and after** (`PreviewChange { from, to }`):
  - `level` and `limit`, with `endsAtLimit`;
  - `stage`, the `milestones` crossed and `nextMilestone`;
  - the sale price of every product of the department (`products[]`, with `open`);
  - `itemServiceMs`;
  - `sellers` and `sellerPlaces`;
  - `speedLevels`;
  - `extraStock`.

**Levels covered:**

- **x1 and x10:** that many levels, fewer at the limit.
- **MAX:** what the money covers. When it covers none, the preview shows the next level with
  `blocked: money`.

Every value comes from the engine's own functions:

- the price path (`levelCost`/`planBulk` with the market's pricing);
- `ap2SalePrice`, `departmentItemMs`, `maxStaff`, `maxSpeed`, `ap2ExtraStock`, `upgradeGate`.

The UI computes nothing itself. A test checks every button of every upgrade against the purchase
that follows.

**Quotes are revalidated at purchase.** `purchaseDepartmentUpgrade(id, kind, mode, quote?)`
buys exactly the quoted levels at exactly the quoted cost, for MAX too, even if more money has
arrived. If the upgrade's level or that cost has changed, it refuses with `'The offer changed'`
and books nothing. Without a quote the purchase behaves as before.

## 6. Results (BAL-04)

Full tables: `docs/ap4e-measurements.md`. The bot is not a human player: its timings show where
an average player waits, not how the game feels.

### New market, first 60 minutes

| Measure                          | AP4D active | AP4D automated | AP4E active | AP4E automated |
| -------------------------------- | ----------: | -------------: | ----------: | -------------: |
| First paid order                 |        0:11 |           0:11 |        0:11 |           0:11 |
| First seller                     |        0:42 |           0:42 |        0:43 |           0:43 |
| First cashier                    |        1:13 |           1:06 |        2:44 |           2:51 |
| First stock worker               |        5:58 |           6:16 |        7:37 |          12:47 |
| Second stock worker              |       12:40 |          15:02 |       15:08 |          20:45 |
| Purchases, 0–10 min              |     12 + 20 |        12 + 17 |     24 + 43 |        24 + 16 |
| Longest stretch without purchase |        0:53 |           0:55 |        0:43 |           0:56 |
| Revenue by 60 min (without tips) |     $70.6 M |        $53.7 M |     $79.4 M |        $51.4 M |
| Tips by 60 min                   |     $1.03 M |         $358 k |     $1.26 M |          $68 k |
| Paid orders per minute           |        38.3 |           35.7 |        39.2 |           35.0 |
| Walkouts (stock / seller / till) |   0 / 0 / 0 |      0 / 0 / 0 |   0 / 0 / 0 |      1 / 1 / 0 |
| Shopper waits at an empty stand  |         5 % |            7 % |         9 % |           15 % |
| Stock workers at 60 min          |           7 |              7 |           6 |              5 |

- **Longer active early phase.** The first cashier and the first two workers come later, by
  1.5 to 6.5 minutes. In the meantime the active player buys quality and speed levels: twice
  as many purchases in the first 10 minutes, and never more than a minute without a purchase.
  Revenue by 30 minutes is $1.79 M instead of $1.05 M.
- **Automated play pays for less help.** It earns about the same, but hires workers later and
  sees more empty stands (15 %) and two walkouts. Active supply work now matters more.
- **The player is busy.** In every run the player walks (supply, cash, routes) 91–94 % of the
  time and stands idle 1–3 %.
- **No forced waiting.** Purchases stay regular in every 5-minute window. The slowest window
  in the first 30 minutes is 16 purchases (automated, 5–10 min).

### Patience

On the 1-h market, normal play has no walkouts with any budget from 120/120 s down to 30/45 s.
Walkouts only appear when the market is short of something:

| Budgets stand / checkout | Supply short | One slow lane | One seller per stand |
| ------------------------ | -----------: | ------------: | -------------------: |
| 120 s / 120 s (AP4D)     |      0.0/min |       0.8/min |              0.0/min |
| 60 s / 75 s              |      0.8/min |       4.4/min |              0.0/min |
| **45 s / 60 s** (AP4E)   |      2.0/min |       6.4/min |              0.0/min |
| 30 s / 45 s              |      4.8/min |      10.4/min |              0.0/min |

45 s / 60 s makes a shortage visible within a minute without punishing normal play. Orders per
minute stay the same within each scenario: walkouts are lost tips and goodwill, not lost
throughput.

### Prepared markets

The 20-min, 60-min and 240-min markets give the same orders, revenue and tips with the AP4D and
the AP4E values, frozen and investing, with no walkouts. The new prices only touch purchases
these markets have already made. Only worker busy share differs (81 % instead of 78 %, 32 %
instead of 31 %).

## 7. Tests

| File                          | Covers                                                                                                                                                                                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/ap4e-economy.test.ts`  | AP4 vs AP2/Flight prices, view and purchase prices, unchanged small upgrades, saves keep levels and balance, worker cap and kept larger teams, preview = purchase for every button, quotes (stale, MAX, money), limits, closed departments, no side effects     |
| `tests/ap4e-patience.test.ts` | both budgets and causes, no patience while walking, served, scanned or paying, cumulative phases, walkout cleanup (goods, slot, lane, nothing booked), bay until departure, saves and clamping, older saves, the view and its warning, Flight/AP1/AP2 unchanged |
| `tests/ap4e-measure.test.ts`  | opt-in measurements (`AP4E_MEASURE=<file>`), see `docs/ap4e-measurements.md`                                                                                                                                                                                    |
