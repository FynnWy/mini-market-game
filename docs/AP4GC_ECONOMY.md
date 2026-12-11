# AP4G-C2 — S7 economy, office annex, accountant and cash ledger

Contract: [AP4G_PRODUCT_QUALITY.md](AP4G_PRODUCT_QUALITY.md) §2 (S7) and §3 (office, cash and automation). Measured basis: [AP4GA_LAYOUT_ECONOMY.md](AP4GA_LAYOUT_ECONOMY.md) §§4.3, 5.3–5.4, 6.2. Geometry: [AP4GC_LAYOUT9.md](AP4GC_LAYOUT9.md) (C1). Measured results: [ap4gc-economy.md](ap4gc-economy.md).

C2 builds on the reviewed C1 state (PR #42). Like layout 9, it is **opt-in**:

- S7 applies to an AP4 market on layout 9 only (`s7Market(state)`: `state.supply` and `layoutVersion === 9`). Layout 9 itself runs only in an engine created with `{ economy: 'ap4', layout: 9 }`.
- A live AP4 market (layout 8) keeps every AP4E value: prices, gates, baskets, bays, arrivals and payment times are unchanged. Flight, AP1 and AP2 never reach any of it, and none of their saves changes.
- S7 goes live with layout 9, through the coordinated integration after C1–C3 and D1–D3 (contract §6). No release, no activation in C2.
- Saves: `validateSave` restores `officeAnnex`. AP4G-C3 adds 8 → 9 with backup, rollback (refund of `paid`) and restore for a SaveSystem built with `{ layout: 9 }` ([AP4GC_SAVES.md](AP4GC_SAVES.md)).

## 1. Code

| File                                                      | What                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/game/data/ap4Economy.ts`                             | `AP4G_S7` (every S7 value), `s7Market`, `s7Stage` (the staged values a market has reached). `AP4G_S7.stockWorkers.first` is $450, as AP4E's.                                                                                                                                          |
| `src/game/data/demandEconomy.ts`                          | `basketCurves`, `bayCurves`, `checkoutCurves`, `demandBase`: AP3C's values with the S7 stage. `demandPerMinute`, `firstStandItems`, `secondStandItems` read them; `laneScanMs`, `personalScanMs`, `assistScanMs`, `scanItemIndex` take the market's checkout curves (default AP3C's). |
| `src/game/data/departmentEconomy.ts`                      | `S7_PRICING` (hire factor 48, price factor 1.1), `salePriceFactor`; `basePrice`, `ap2Price`, `levelCost`, `ap2SalePrice` follow the S7 base.                                                                                                                                          |
| `src/game/data/upgrades.ts`                               | Cashier $800, checkout 2 (expansion 4, level 25, 3 lane minutes), accountant price, `s7GateMet`, `upgradeGateMet`; the office: `officeOffered`, `officeVisible`, `officePrice`, `officeRequirement`. `startCarts` reads `bayCurves`.                                                  |
| `src/game/data/cashLedger.ts`                             | `cashLedger(state)`: every holder of the market's money and their sum.                                                                                                                                                                                                                |
| `src/game/systems/UpgradeSystem.ts`                       | `purchaseOffice(at?, quote?)`: the office purchase through the ledger.                                                                                                                                                                                                                |
| `src/game/systems/PurchasePadSystem.ts`                   | The office pad (same hold and re-arm as every pad) and `officeView()`.                                                                                                                                                                                                                |
| `src/game/systems/GameEngine.ts`                          | `purchaseOffice`, `getOfficeOffer`, `getCashLedger`; walkers step out of new walls after any build (`afterBuild`).                                                                                                                                                                    |
| `src/game/systems/CheckoutSystem.ts`, `CustomerSystem.ts` | The lane times use `checkoutCurves`; five shoppers per stand in S7.                                                                                                                                                                                                                   |
| `src/game/systems/SaveSystem.ts`                          | `restoreOfficeAnnex`; an AP4 save keeps its annex.                                                                                                                                                                                                                                    |
| `src/game/types.ts`                                       | `GameState.officeAnnex?: OfficeAnnex` (`source: 'purchase' \| 'grant'`, `paid`, `at`).                                                                                                                                                                                                |
| `src/game/data/layout9.ts`, `layout9View.ts`, `office.ts` | Ownership reads `officeAnnex` (C1 read a raw `upgrades.office`). The stage fixtures keep `upgrades.office` as their description; `layout9StageState` turns it into a grant.                                                                                                           |
| `src/game/data/laterGoals.ts`, `purchasePads.ts`          | Goals and pads use `upgradeGateMet`, so they never point at a purchase S7 gates.                                                                                                                                                                                                      |
| `tests/ap4gc-economy.test.ts`                             | 29 checks on the real engine: where S7 applies, staged values, prices and quotes, all eight stock worker prices, gates and grandfathering, the office (gate, price, quote, debit, pad, a level-up during the hold), the accountant, the ledger (four targeted runs) and saves.        |
| `tests/ap4gc-economy-report.test.ts`                      | The measured comparison (opt-in, `AP4GC_ECONOMY=docs/ap4gc-economy.md`).                                                                                                                                                                                                              |
| `tests/sim/ap2/ap2Bot.ts`                                 | The bot picks at the layout's own pallet place (`pickPosition`); it picked at layout 8's places before, which on layout 9 sold nothing.                                                                                                                                               |

## 2. S7 values

All values are S7 as A2 measured it (`tests/ap4ga-economy.test.ts`, `STAGED`), except where §5 says otherwise.

| Value                   | Layout 8 (AP4E, unchanged)                   | Layout 9 (S7)                                                                   |
| ----------------------- | -------------------------------------------- | ------------------------------------------------------------------------------- |
| Arrivals (demand base)  | 20/min                                       | 20 before expansion 1, 25 from expansion 1, 30 from expansion 2                 |
| Basket, first stand     | 2 + expansions, at most 8                    | as layout 8 before expansion 1; from it 1 + expansions, at most 4               |
| Basket, second stand    | 2                                            | 2 before expansion 1; from it 1                                                 |
| Bays before cart levels | 8 + 3 per expansion                          | 8 before expansion 1; from it 12 + 4 per expansion; cap 50 with cart levels     |
| Payment per order       | 1.5 s (assisted 0.6 s)                       | 1.5 s before expansion 1; from it 1.0 s (assisted 0.4 s); 0.75 s per item stays |
| Shoppers per stand      | 6 (AP1 engagement)                           | 5 (one per pocket)                                                              |
| Sale prices             | base                                         | `round(base × 1.1)`; every quality price and department level cost follows      |
| Seller hire             | factor 24 × base × step (tomato $120)        | factor 48 × S7 base × step (tomato $288, §5.2)                                  |
| First cashier           | $350, no gate                                | $800, no gate                                                                   |
| Stock workers           | first $450, × 1.9, income floor, cap 8       | first $450 (coordinator, PR #43; S7 measured $900), × 1.9, income floor, cap 8  |
| Checkout 2              | cashier 1, level 20, 1.5 lane minutes at L20 | cashier 1, expansion 4, level 25, 3 lane minutes at L25 ($3,453,814)            |
| Lanes 3 and 4           | 1.5 lane minutes at their level              | unchanged                                                                       |
| Office annex            | — (layout 8 has its office)                  | expansion 3, level 15, 2.5 income minutes at the buyer's level (§3)             |
| Accountant              | $200 × 1.5^n curve, no gate                  | needs the office; income-based price (§4)                                       |

**Stock worker prices** (coordinator decision on PR #43: first worker $450 instead of S7's $900, no other change). Worker n costs `max(ceil(450 × 1.9^(n−1)), round(0.5 × incomeScale(level that unlocks it)))`:

| Worker               |   1 |     2 |     3 |      4 |       5 |       6 |         7 |         8 |
| -------------------- | --: | ----: | ----: | -----: | ------: | ------: | --------: | --------: |
| Unlock level         |   1 |     5 |    10 |     15 |      20 |      25 |        30 |        35 |
| Curve from $450      | 450 |   855 | 1,625 |  3,087 |   5,865 |  11,143 |    21,171 |    40,225 |
| Income floor         |  50 |   155 | 1,800 | 23,108 | 128,098 | 575,636 | 1,548,779 | 2,960,214 |
| **Price**            | 450 |   855 | 1,800 | 23,108 | 128,098 | 575,636 | 1,548,779 | 2,960,214 |
| With $900 (C2 first) | 900 | 1,710 | 3,249 | 23,108 | 128,098 | 575,636 | 1,548,779 | 2,960,214 |

The curve binds for workers 1 and 2, the income floor from worker 3. The change lowers workers 1–3 by $450, $855 and $1,449; workers 4–8 cost the same. Layout 9's prices now equal layout 8's (AP4E). `tests/ap4gc-economy.test.ts` pins all eight, the binding term and the difference.

**Gates restrict purchases only.** `s7GateMet` (checkout 2: expansion 4; accountant: the office) and the level 25 of checkout 2 are checked when buying (`upgradeAvailable`, pads, goals), never when loading: `SaveSystem` keeps every owned level, and a market with an accountant owns the annex. A test loads a save with checkout 2, three accountant levels and 45 cart levels before any S7 gate and keeps all of them.

## 3. Office annex

**Ownership.** `state.officeAnnex = { source, paid, at }` while the market owns the annex: `purchase` with the debited price, or `grant` (AP4G-C3, paid 0). An accountant also implies it (`layout9OfficeOwned`). Walls, desk, vault rules and the accountant's pad exist only while owned (C1).

This is a deviation in form from the contract's O1 ("a new upgrade `office`", [AP4GA_LAYOUT_ECONOMY.md](AP4GA_LAYOUT_ECONOMY.md) §4.3). An upgrade id would add `office: 0` to every save of every edition, list it in every edition's Manage panel and in the level roadmap, and the panel and roadmap are AP4G-D's. The behaviour is O1's: one level, its gate, its price, and the accountant's `requires: { office: 1 }` as `s7GateMet`. It also records the amount paid, which C3's rollback refunds.

**Gate and price.** Offered only in S7 (`officeOffered`). The pad shows from expansion 3 (`officeVisible`). It is locked below player level 15 (requirement `Level 15`; before expansion 3 `Locked`). Price: `round(2.5 × incomeScale(max(15, player level)))`, $115,540 at level 15, $640,492 at 20. The price follows the player's level until the purchase, then stays as `paid`.

**Purchase.** `engine.purchaseOffice(at?, quote?)` → `{ ok: true, cost }` or `{ ok: false, reason, cost }`:

- `unavailable`: not S7, or already owned.
- `locked`: gate missing.
- `changed`: `quote` is not today's price.
- `money`: the balance does not cover it.

A refusal debits nothing. A purchase debits exactly the price through the ledger (`EconomySystem.spend`), records `officeAnnex`, emits `upgrade` (`Office · level 1`, with `padPurchase` from the pad) and moves anyone standing in the new walls.

**Pad.** At `LAYOUT9_OFFICE_SPOTS.purchasePad` (1290, 640), the C1 pad place. It works like every pad (`PURCHASE_PAD`): stand on it 0.9 s; it re-arms only after the player has stepped off. It never fires under a player who stands on it when it appears. With the gate missing or the money short, one notice per entry.

**Quote binding on the pad.** The price follows the player's level, so a sale's XP can change it while the player stands on the pad. The hold captures the price shown when it begins and buys only at that quote (`purchaseOffice(at, quote)`). If the price changes during the hold, the hold ends without a debit and the pad re-arms only after the player has stepped off; standing on it again buys at the new price shown. Tests: a level-up mid-hold, and a level-up in the frame the hold completes, debit nothing; stepping off and on buys once at the new price.

**View for AP4G-D.** `engine.getOfficeOffer(): OfficeOfferView | null`, null when the market cannot buy one:

| Field         | Content                                             |
| ------------- | --------------------------------------------------- |
| `title`       | `'Office'`                                          |
| `visible`     | the pad shows (expansion 3)                         |
| `position`    | the pad, equal to `getLayout9().office.purchasePad` |
| `price`       | price now; pass it as `quote`                       |
| `status`      | `ready`, `saving` or `locked`, as `PurchasePadView` |
| `requirement` | `'Locked'`, `'Level 15'` or null                    |
| `savings`     | balance / price, 0–1                                |
| `hold`        | the pad's purchase process, 0–1                     |

The office pad is not in `getPurchasePads()`, which lists upgrade pads by `UpgradeId`; the renderer draws it from this view.

## 4. Accountant and cash

- **Gate.** S7 needs the annex (`s7GateMet`). Its pad shows only in the annex (C1). Layout 8 keeps no gate.
- **Price.** For level `n` (the level this purchase buys, owned + 1): `max(existing price, round((1 + 0.25 × (n − 1)) × incomeScale(player level)))`. At player level 20: level 1 costs $256,197, level 2 $320,246. The existing curve ($200 × 1.5^n up to level 5, then × 1.12 per level) is only the floor.
- **Preview equals debit.** Manage and the pad show `upgradeCost`, which is the price the purchase debits. A test buys levels 1, 2, 3 and 6 and compares each debit with its formula.
- **Unchanged.** The XP bonus, the carrying capacity ($100 per level, AP2 factor) and the walk.

**Cash ledger and security** (contract §3):

- **One holder per dollar.** Every amount sits in exactly one place: the balance (`state.money`), a cash pile (checkout 1, checkout 2, drive-through), the accountant's bag, the vault, or a thief who is still running. `cashLedger(state)` and `engine.getCashLedger()` return each holder and the total.
- **How money moves:**
  - a sale adds to a pile; a purchase takes from the balance;
  - the accountant carries pile → bag → vault;
  - the player collects pile or vault → balance, on the spot;
  - a theft moves pile → thief; it ends with recovery → balance, or escape → `security.lost`.
- **No automatic credit.** The vault pays only when the player collects it. No bank transfer: that stays AP6.
- **Security unchanged.** The thief targets cash piles only (`thief.target` is a cash point), never the vault or the bag. Robbery, recovery and loss work as before.
- **Tests.** Pile → bag → vault → balance with `total − totalEarned + security.lost` constant at every step. Every holder survives save and load with the same total. Targeted checks on the real engine (coordinator, PR #43), each tick checking the invariant and that the balance rises only where the player collects or catches the thief:
  - both checkouts' piles filled at once, the accountant carrying a bag while new sales land and the player takes the other pile; trip by trip into the vault; the player collects the vault: the balance ends at exactly every booked dollar;
  - a theft from one pile while the bag is carried: the thief holds exactly `min(250, ceil(pile × 0.25))`; catching it returns exactly that to the balance (`security.recovered`), `security.lost` stays 0;
  - an escaping thief: the ledger total drops by exactly the stolen amount, `security.lost` equals it, the balance is untouched;
  - five idle minutes with money in piles, bag and vault: the balance stays 0 and no pickup event fires (no automatic credit).

## 5. Findings and deviations for the coordinator

1. **Shoppers per stand: A2 measured up to ten, not five.**
   - A2's variants patched a shopper limit they took as 3 (`patchPerStand`). The AP4 engine's limit is AP1's 6, so S-runs with "5 per stand" allowed up to ten.
   - C2 implements the contract's five, which is also layout 9's pocket count (C1): fewer than today's six.
   - The real effect is in the C2 measurement (§6), not in A2's S7 tables.
2. **First seller price: $288, not $240.**
   - The contract names "48 vs 24; tomato $240 vs $120". S7 as measured raises the base price first (tomato $5 → $6), and the seller price follows the base, so 48 × $6 = $288.
   - C2 implements the measured S7 (contract §2: measured values win). Decoupling the seller price from the ×1.1 base would give $240.
3. **The office is `officeAnnex`, not an upgrade id** (§3). Same behaviour, no change to other editions.
4. **S7 is bound to layout 9** until the integration. Live AP4 on layout 8 stays AP4E.
5. **The A2 bot picked at layout 8's pallets.** This is fixed for layout 9 (§1). A2's layout 8 runs are unaffected.
6. **For AP4G-D (no UI change in C2):**
   - New player-facing strings without translations: `Office` and `Office · level 1`. The notices reuse existing sentences.
   - The level roadmap (`LEVEL_MILESTONES`) is static and still lists checkout 2 at level 20. `requiredPlayerLevel(state, id)` gives the market's real gate (25 in S7).

7. **First stock worker $450 (decided).** C2 proposed it as the measured relief for early supply; the coordinator approved it on PR #43 as a bounded adjustment, with no other tuning. Implemented as `AP4G_S7.stockWorkers.first = 450`; its effect on later workers is in §2. The contract records it in §2a. The remaining gap to the active level-20 comparison target (§6) is accepted for the playtest, not a passed target.
8. **Confirmed by the coordinator:** tomato's first seller $288 (S7 rounding, contract §2a), five shoppers per stand, cashier $800, checkout 2 at expansion 4 and level 25, `officeAnnex` (contract §3a), the accountant collecting centrally into the vault, no automatic credit.

## 6. Measurements

See [ap4gc-economy.md](ap4gc-economy.md); summary below. Rerun after the $450 decision on C2 merged with C1's final geometry (059c988).

The runs:

- Short, deterministic bot runs on the production engine: a new market for 45 minutes, active and automated, and the prepared 20- and 60-minute markets, frozen.
- About 3 minutes of wall time; no campaign.
- Layout 9 buys the real office: the bot saves from the gate until it can pay, then for the first accountant.
- The middle column is S7 as implemented (first stock worker $450). The third column is a **comparison, not implemented**: C2's first version with $900.

**New market, 45 minutes, active / automation:**

| Measure                                      | Layout 8, AP4E (today) | Layout 9, S7 + office ($450) | Layout 9, first stock worker $900 (comparison) |
| -------------------------------------------- | ---------------------: | ---------------------------: | ---------------------------------------------: |
| First cashier                                |            2:44 / 2:51 |                  6:59 / 5:16 |                                    6:59 / 5:16 |
| Expansion 1                                  |            5:24 / 8:01 |                  7:42 / 6:02 |                                    7:42 / 6:02 |
| First stock worker                           |           7:37 / 12:47 |                 10:02 / 7:33 |                                  13:49 / 11:13 |
| Expansion 4                                  |          18:16 / 22:55 |                18:51 / 17:45 |                                  21:29 / 18:50 |
| Office bought ($115,540 at level 15)         |                      — |                24:35 / 24:13 |                                  27:34 / 25:44 |
| First accountant                             |   10:31 / 15:53 ($200) |      25:11 / 24:45 ($46,216) |                        27:54 / 26:24 ($46,216) |
| Player level 20                              |          33:29 / 37:39 |                34:06 / 34:38 |                                  37:43 / 36:04 |
| Revenue in 45 minutes                        |         $19.2M / $7.7M |               $11.0M / $9.0M |                                  $7.7M / $7.5M |
| Paid orders/min                              |            34.0 / 28.8 |                  40.1 / 39.1 |                                    36.2 / 37.2 |
| Items per order                              |            3.76 / 3.45 |                  2.77 / 2.76 |                                    2.72 / 2.75 |
| Shoppers in the hall                         |            19.4 / 18.0 |                  25.6 / 25.3 |                                    23.6 / 25.4 |
| Drive-pasts/min (no bay)                     |              4.2 / 7.3 |                  14.3 / 11.3 |                                    16.1 / 18.4 |
| Walkouts, active (stock / seller / checkout) |              0 / 0 / 0 |                    1 / 0 / 0 |                                    12 / 18 / 0 |
| Walkouts, automation                         |              1 / 1 / 0 |                    0 / 0 / 0 |                                      3 / 8 / 0 |
| Seconds with a shopper at an empty stand     |            11 % / 19 % |                  14 % / 14 % |                                    25 % / 20 % |
| … minutes 5–10 / 10–15 (active)              |            44 % / 23 % |                  65 % / 23 % |                                    65 % / 98 % |
| Checkout line wait (s) / snake max, active   |              15.6 / 18 |                    20.0 / 24 |                                      18.6 / 22 |

**Prepared markets, frozen (1 + 4 minutes), layout 8 today → layout 9 S7:**

| Market | Paid orders/min     | Revenue per order | Revenue/min                    | Shoppers in hall | Drive-pasts/min (no bay) | Walkouts |
| ------ | ------------------- | ----------------- | ------------------------------ | ---------------- | ------------------------ | -------- |
| 20 min | 36.8 → 52.5 (+43 %) | $174 → $165       | $6,397 → $8,659 (135 %)        | 14.0 → 25.3      | 0.0 → 0.5                | none     |
| 60 min | 53.0 → 71.5 (+35 %) | $65,079 → $42,979 | $3,449,204 → $3,073,026 (89 %) | 24.2 → 33.7      | 0.0 → 8.3                | none     |

**Against the targets (contract §2):**

| Target                                          | Result                                                                                                                                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prepared 60 min: paid orders ≥ +30 %            | met: +35 % (20 min: +43 %)                                                                                                                                                                             |
| Prepared 60 min: receipt lower                  | met: $42,979 against $65,079 (−34 %)                                                                                                                                                                   |
| Prepared 60 min: income/min ≥ 85 %              | met: 89 % (20 min: 135 %)                                                                                                                                                                              |
| New market: expansion 1 by about 8 minutes      | met: 7:42 active, 6:02 automation                                                                                                                                                                      |
| New market: level 20 no later than 33:29 active | **not met: 34:06** (37 s later; C2's first $450 measurement on the older geometry: 34:16). Accepted for the playtest (contract §2a), not a passed target. Automation 34:38, earlier than today's 37:39 |
| No checkout walkouts                            | met in every run                                                                                                                                                                                       |
| Early supply (S7 in A2: 66 % / 41 %)            | 65 % / 23 % in minutes 5–10 / 10–15, active (with $900: 65 % / 98 %)                                                                                                                                   |

**Readings:**

1. **The $450 worker relieves early supply as measured.**
   - The active bot hires the first stock worker at 10:02 (automation 7:33) instead of 13:49 (11:13) with $900.
   - Minutes 10–15 drop from 98 % to 23 % of the seconds with a shopper at an empty stand; walkouts over the run from 12 / 18 to 1 / 0; revenue in 45 minutes from $7.7M to $11.0M (active).
   - Minutes 5–10 stay at 65 %: before the first worker the player stocks alone (the first cashier comes at 6:59, expansion 1 at 7:42). No further lever is proposed (contract: no further retuning).
   - The seller hire factor at AP4E's 24 (lever table in the report) brings the first seller to 0:55 and helps the active bot, but not automation play; not implemented.
2. **The office fits after expansion 3.**
   - The gate opens with level 15 (23:22 active, 23:05 automation), then about a minute of saving. The bot pays $115,540, its level-15 price, in every run.
   - The first accountant follows half a minute later at its income price, $46,216 (1 income minute at level 15). Today's first accountant costs $200 at about 10 minutes.
   - Further accountant levels cost 1.25, 1.5 … income minutes. The bot buys none in 45 minutes: it does not rank the accountant among its priorities, and a human player may well buy them.
3. **One checkout lane carries every layout 9 run to minute 45.**
   - Staffed lanes scan 79–84 % of the time, the line waits 20–22 s, and the snake holds at most 25 of 50.
   - Checkout 2 needs level 25, which no layout 9 run reaches by minute 45.
4. **Parking is the visible limit, as in A2.**
   - 11–18 drive-pasts/min for want of a bay in new markets, against 4–7 today. 8.3/min in the prepared 60-minute market.
   - Bays grow with expansions (12 + 4 per expansion) and with cart levels.
5. **Revenue in a new market is lower over 45 minutes when played actively** ($11.0M against $19.2M today): smaller baskets at higher prices, and later milestones on the income scale. In automation play layout 9 earns more than today ($9.0M against $7.7M).
6. **A2's S7 measurement is not the same market.**
   - A2 ran on layout 8, allowed up to ten shoppers per stand (§5.1), and bought no real office.
   - Its active run reached level 20 at 30:28. Minutes 10–15 showed 41 % of the seconds with a shopper at an empty stand, with the first stock worker at 11:18.
   - On layout 9, with five pockets per stand and the real office, the same prices give the figures above.

## 7. Verification

- `tests/ap4gc-economy.test.ts`: 29 checks, all passing. They include the eight stock worker prices, the two office pad checks with a level-up during the hold, and the four targeted ledger runs (§4).
- `tests/ap4gc-layout9.test.ts` (C1, 059c988, merged into this branch) passes on the C2 state. Two purchase orders changed:
  - checkout 2 before expansion 4 is now a held entitlement: set, not bought, as C3 carries it;
  - the engine plays at level 60 instead of an extreme XP, so level-based prices stay finite.
- The full suite passes except the known Sorani presentation test (`tests/i18n.test.ts`, unchanged by C2).
- `tsc`, ESLint and `npm run build` pass.
- The comparison in §6 is the opt-in report run (`AP4GC_ECONOMY=docs/ap4gc-economy.md npx vitest run tests/ap4gc-economy-report.test.ts`, about 3 minutes).
