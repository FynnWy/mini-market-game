# AP4E — Economy & Customer Patience: Engine Implementation

Status: **draft for coordinator review**, PR #37, branch `claude/flight-edition-phase-1a-0t6atn`,
based on main `7a3e69d`. Contract: `docs/AP4EF_PLAYTEST_POLISH.md` (BAL-01 to BAL-05). The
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

| Purchase                         |            AP4D (main) |                 AP4E candidate | Rule                                                                |
| -------------------------------- | ---------------------: | -----------------------------: | ------------------------------------------------------------------- |
| First tomato seller              |                    $60 |                       **$120** | seller factor 12 → 24 × primary base price × step (1, 5, 120, 2600) |
| Second tomato seller             |                   $300 |                       **$600** | same                                                                |
| Third / fourth tomato seller     |      $7,200 / $156,000 |             $14,400 / $312,000 | same; they open at quality 25 and 100                               |
| Second seller, other departments |              $420–$840 |                    $840–$1,680 | same; these departments open with one seller                        |
| First cashier                    |                   $150 |                       **$350** | `cashierHire`; cashier levels 2+ are speed and keep $225, $338, …   |
| Stock worker 1, 2, 3, 4          | $160, $288, $519, $934 | **$450, $855, $1,625, $3,087** | `450 × 1.9^(n−1)`, never below the AP2 price                        |
| Stock worker 5–8                 |          $1,046–$1,469 |                 $5,865–$40,225 | same                                                                |

**Unchanged:**

- quality, e.g. tomato $30, $37, $44, …;
- department speed, e.g. tomato $45, $57, $72, …;
- worker carry and speed;
- bays, marketing, shelf, inventory and delivery rate;
- checkout lanes;
- every Flight and AP2 price.

Quality 30 → 50 and speed 45 → 80 were comparison candidates only. They are not applied: the
measurements show that the small upgrades are what keeps purchases regular.

- **Player-level gates are unchanged.** Stock worker n still needs its player level (5, 10, 15,
  …).
- **Owned levels are not re-priced or refunded.** A save keeps its levels, sellers, workers and
  exact balance. Only the next purchase uses the new price.

## 4. Stock-worker cap (BAL-03)

- **Cap.** An AP4 market hires at most **8** stock workers (`upgradeLimit`); AP2 keeps 20.
- **Larger teams.** A save that already has more keeps them all and can hire no more: the limit
  is the larger of its team and the cap.
- **Why 8.** See `docs/ap4e-measurements.md`, "Stock workers": the 4-h market sells the same with
  8 workers as with 17. Carry and speed levels keep their value.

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

## 6. Tests

| File                          | Covers                                                                                                                                                                                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/ap4e-economy.test.ts`  | AP4 vs AP2/Flight prices, view and purchase prices, unchanged small upgrades, saves keep levels and balance, worker cap and kept larger teams, preview = purchase for every button, quotes (stale, MAX, money), limits, closed departments, no side effects     |
| `tests/ap4e-patience.test.ts` | both budgets and causes, no patience while walking, served, scanned or paying, cumulative phases, walkout cleanup (goods, slot, lane, nothing booked), bay until departure, saves and clamping, older saves, the view and its warning, Flight/AP1/AP2 unchanged |
| `tests/ap4e-measure.test.ts`  | opt-in measurements (`AP4E_MEASURE=<file>`), see `docs/ap4e-measurements.md`                                                                                                                                                                                    |
