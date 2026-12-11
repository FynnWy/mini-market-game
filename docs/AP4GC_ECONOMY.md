# AP4G-C2 — S7 economy, office annex, accountant and cash ledger

Contract: [AP4G_PRODUCT_QUALITY.md](AP4G_PRODUCT_QUALITY.md) §2 (S7) and §3 (office, cash and automation). Measured basis: [AP4GA_LAYOUT_ECONOMY.md](AP4GA_LAYOUT_ECONOMY.md) §§4.3, 5.3–5.4, 6.2. Geometry: [AP4GC_LAYOUT9.md](AP4GC_LAYOUT9.md) (C1). Measured results: [ap4gc-economy.md](ap4gc-economy.md).

C2 builds on the reviewed C1 state (PR #42). Like layout 9, it is **opt-in**:

- S7 applies to an AP4 market on layout 9 only (`s7Market(state)`: `state.supply` and `layoutVersion === 9`). Layout 9 itself runs only in an engine created with `{ economy: 'ap4', layout: 9 }`.
- A live AP4 market (layout 8) keeps every AP4E value: prices, gates, baskets, bays, arrivals and payment times are unchanged. Flight, AP1 and AP2 never reach any of it, and none of their saves changes.
- S7 goes live with layout 9, through the coordinated integration after C1–C3 and D1–D3 (contract §6). No release, no activation in C2.
- Saves: `validateSave` still accepts only layout 8 for AP4 saves. It already restores `officeAnnex`; AP4G-C3 adds 8 → 9 with backup and rollback.

## 1. Code

| File                                                      | What                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/game/data/ap4Economy.ts`                             | `AP4G_S7` (every S7 value), `s7Market`, `s7Stage` (the staged values a market has reached).                                                                                                                                                                                           |
| `src/game/data/demandEconomy.ts`                          | `basketCurves`, `bayCurves`, `checkoutCurves`, `demandBase`: AP3C's values with the S7 stage. `demandPerMinute`, `firstStandItems`, `secondStandItems` read them; `laneScanMs`, `personalScanMs`, `assistScanMs`, `scanItemIndex` take the market's checkout curves (default AP3C's). |
| `src/game/data/departmentEconomy.ts`                      | `S7_PRICING` (hire factor 48, price factor 1.1), `salePriceFactor`; `basePrice`, `ap2Price`, `levelCost`, `ap2SalePrice` follow the S7 base.                                                                                                                                          |
| `src/game/data/upgrades.ts`                               | Cashier $800, stock worker $900, checkout 2 (expansion 4, level 25, 3 lane minutes), accountant price, `s7GateMet`, `upgradeGateMet`; the office: `officeOffered`, `officeVisible`, `officePrice`, `officeRequirement`. `startCarts` reads `bayCurves`.                               |
| `src/game/data/cashLedger.ts`                             | `cashLedger(state)`: every holder of the market's money and their sum.                                                                                                                                                                                                                |
| `src/game/systems/UpgradeSystem.ts`                       | `purchaseOffice(at?, quote?)`: the office purchase through the ledger.                                                                                                                                                                                                                |
| `src/game/systems/PurchasePadSystem.ts`                   | The office pad (same hold and re-arm as every pad) and `officeView()`.                                                                                                                                                                                                                |
| `src/game/systems/GameEngine.ts`                          | `purchaseOffice`, `getOfficeOffer`, `getCashLedger`; walkers step out of new walls after any build (`afterBuild`).                                                                                                                                                                    |
| `src/game/systems/CheckoutSystem.ts`, `CustomerSystem.ts` | The lane times use `checkoutCurves`; five shoppers per stand in S7.                                                                                                                                                                                                                   |
| `src/game/systems/SaveSystem.ts`                          | `restoreOfficeAnnex`; an AP4 save keeps its annex.                                                                                                                                                                                                                                    |
| `src/game/types.ts`                                       | `GameState.officeAnnex?: OfficeAnnex` (`source: 'purchase' \| 'grant'`, `paid`, `at`).                                                                                                                                                                                                |
| `src/game/data/layout9.ts`, `layout9View.ts`, `office.ts` | Ownership reads `officeAnnex` (C1 read a raw `upgrades.office`). The stage fixtures keep `upgrades.office` as their description; `layout9StageState` turns it into a grant.                                                                                                           |
| `src/game/data/laterGoals.ts`, `purchasePads.ts`          | Goals and pads use `upgradeGateMet`, so they never point at a purchase S7 gates.                                                                                                                                                                                                      |
| `tests/ap4gc-economy.test.ts`                             | 22 checks on the real engine: where S7 applies, staged values, prices and quotes, gates and grandfathering, the office (gate, price, quote, debit, pad), the accountant, the ledger and saves.                                                                                        |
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
| Stock workers           | first $450, × 1.9, income floor, cap 8       | first $900, × 1.9, income floor, cap 8                                          |
| Checkout 2              | cashier 1, level 20, 1.5 lane minutes at L20 | cashier 1, expansion 4, level 25, 3 lane minutes at L25 ($3,453,814)            |
| Lanes 3 and 4           | 1.5 lane minutes at their level              | unchanged                                                                       |
| Office annex            | — (layout 8 has its office)                  | expansion 3, level 15, 2.5 income minutes at the buyer's level (§3)             |
| Accountant              | $200 × 1.5^n curve, no gate                  | needs the office; income-based price (§4)                                       |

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
- **Tests.** Pile → bag → vault → balance with `total − totalEarned + security.lost` constant at every step. Every holder survives save and load with the same total.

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

7. **Proposal: the first stock worker at $450 (AP4E) instead of $900 in S7.**
   - The measured relief for early supply (§6, reading 1). It changes no other value, gate or cap.
   - It meets the level-20 target nearly (34:16 against 33:29, active) and beats it in automation play (33:18).
   - The contract asks for a report before an accepted price changes, so C2 keeps $900 until the coordinator decides. The change is one value: `AP4G_S7.stockWorkers.first`.

## 6. Measurements

See [ap4gc-economy.md](ap4gc-economy.md); summary below.

The runs:

- Short, deterministic bot runs on the production engine: a new market for 45 minutes, active and automated, and the prepared 20- and 60-minute markets, frozen.
- About 3 minutes of wall time; no campaign.
- Layout 9 buys the real office: the bot saves from the gate until it can pay, then for the first accountant.
- The third column is a **diagnostic, not implemented**: S7 with the first stock worker at AP4E's $450 (§5.7).

**New market, 45 minutes, active / automation:**

| Measure                                      | Layout 8, AP4E (today) |   Layout 9, S7 + office | Layout 9, S7 + office, first stock worker $450 |
| -------------------------------------------- | ---------------------: | ----------------------: | ---------------------------------------------: |
| First cashier                                |            2:44 / 2:51 |             7:08 / 5:16 |                                    7:08 / 5:16 |
| Expansion 1                                  |            5:24 / 8:01 |             7:08 / 6:03 |                                    7:08 / 6:03 |
| First stock worker                           |           7:37 / 12:47 |           13:38 / 11:27 |                                    8:06 / 7:26 |
| Expansion 4                                  |          18:16 / 22:55 |           21:42 / 19:35 |                                  17:35 / 17:28 |
| Office bought ($115,540 at level 15)         |                      — |           28:45 / 26:10 |                                  24:32 / 23:39 |
| First accountant                             |   10:31 / 15:53 ($200) | 29:17 / 26:32 ($46,216) |                        25:04 / 24:08 ($46,216) |
| Player level 20                              |          33:29 / 37:39 |           38:36 / 36:48 |                                  34:16 / 33:18 |
| Revenue in 45 minutes                        |         $19.2M / $7.7M |           $6.8M / $8.8M |                                $10.2M / $11.9M |
| Paid orders/min                              |            34.0 / 28.8 |             34.8 / 36.6 |                                    39.8 / 40.4 |
| Items per order                              |            3.76 / 3.45 |             2.73 / 2.77 |                                    2.80 / 2.79 |
| Shoppers in the hall                         |            19.4 / 18.0 |             24.4 / 25.2 |                                    25.5 / 25.5 |
| Drive-pasts/min (no bay)                     |              4.2 / 7.3 |             18.0 / 18.5 |                                    15.4 / 10.7 |
| Walkouts, active (stock / seller / checkout) |              0 / 0 / 0 |             14 / 14 / 0 |                                      0 / 0 / 0 |
| Walkouts, automation                         |              1 / 1 / 0 |              1 / 10 / 0 |                                      0 / 0 / 0 |
| Seconds with a shopper at an empty stand     |            11 % / 19 % |             23 % / 19 % |                                    12 % / 11 % |
| … minutes 5–10 / 10–15 (active)              |            44 % / 23 % |             65 % / 89 % |                                    40 % / 28 % |
| Checkout line wait (s) / snake max, active   |              15.6 / 18 |               21.9 / 25 |                                      21.2 / 25 |

**Prepared markets, frozen (1 + 4 minutes), layout 8 today → layout 9 S7:**

| Market | Paid orders/min     | Revenue per order | Revenue/min                    | Shoppers in hall | Drive-pasts/min (no bay) | Walkouts |
| ------ | ------------------- | ----------------- | ------------------------------ | ---------------- | ------------------------ | -------- |
| 20 min | 36.8 → 52.5 (+43 %) | $174 → $165       | $6,397 → $8,659 (135 %)        | 14.0 → 25.3      | 0.0 → 0.5                | none     |
| 60 min | 53.0 → 71.5 (+35 %) | $65,079 → $42,979 | $3,449,204 → $3,073,026 (89 %) | 24.2 → 33.7      | 0.0 → 8.3                | none     |

**Against the targets (contract §2):**

| Target                                          | Result                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Prepared 60 min: paid orders ≥ +30 %            | met: +35 % (20 min: +43 %)                                                                                    |
| Prepared 60 min: receipt lower                  | met: $42,979 against $65,079 (−34 %)                                                                          |
| Prepared 60 min: income/min ≥ 85 %              | met: 89 % (20 min: 135 %)                                                                                     |
| New market: expansion 1 by about 8 minutes      | met: 7:08 active, 6:03 automation                                                                             |
| New market: level 20 no later than 33:29 active | **not met with S7 as agreed: 38:36** (+5:07). Automation 36:48, earlier than today's 37:39. Diagnostic: 34:16 |
| No checkout walkouts                            | met in every run                                                                                              |
| Early supply (S7 in A2: 66 % / 41 %)            | **65 % / 89 %** in minutes 5–10 / 10–15, active (diagnostic: 40 % / 28 %)                                     |

**Readings:**

1. **Early supply is the weak point of the real S7, and the first stock worker's price is the lever.**
   - With S7 as agreed, the active bot hires its first stock worker at 13:38. Until then the player alone stocks seven stands while 25–30 shoppers arrive per minute (from expansion 2 at 8:06).
   - Minutes 10–15: 89 % of the seconds with a shopper at an empty stand, 14 stock and 14 seller walkouts over the run, and 17 paid orders/min.
   - With the first worker at $450 it comes at 8:06 (automation 7:26). Minutes 10–15 fall to 28 % (19 %), no walkout, 39 paid orders/min, and level 20 comes at 34:16 (automation 33:18).
   - The seller hire factor is not the lever. At 24 instead of 48, the first seller comes at 0:55 instead of 2:27, but minutes 10–15 stay at 92 % (active) and the market earns less by minute 20 (lever table in the report).
   - C2 keeps $900 (contract §2: report before changing an accepted price). Proposal for the coordinator: §5.7.
2. **The office fits after expansion 3.**
   - The gate opens with level 15: at 27:11 active and 25:04 automation, then 1–1.5 minutes of saving. The bot pays $115,540, its level-15 price, in every run.
   - The first accountant follows half a minute later at its income price, $46,216 (1 income minute at level 15). Today's first accountant costs $200 at about 10 minutes.
   - Further accountant levels cost 1.25, 1.5 … income minutes. The bot buys none in 45 minutes: it does not rank the accountant among its priorities, and a human player may well buy them.
3. **One checkout lane carries every layout 9 run to minute 45.**
   - Staffed lanes scan 76–84 % of the time, the line waits 20–22 s, and the snake holds at most 25 of 50.
   - Checkout 2 needs level 25, which no layout 9 run reaches by minute 45.
4. **Parking is the visible limit, as in A2.**
   - 15–19 drive-pasts/min for want of a bay in new markets, against 4–7 today. 8.3/min in the prepared 60-minute market.
   - Bays grow with expansions (12 + 4 per expansion) and with cart levels.
5. **Revenue in a new market is lower over 45 minutes** ($6.8M active against $19.2M today): smaller baskets at higher prices, and later milestones on the income scale. In automation play layout 9 earns more than today ($8.8M against $7.7M).
6. **A2's S7 measurement is not the same market.**
   - A2 ran on layout 8, allowed up to ten shoppers per stand (§5.1), and bought no real office.
   - Its active run reached level 20 at 30:28. Minutes 10–15 showed 41 % of the seconds with a shopper at an empty stand, with the first stock worker at 11:18.
   - On layout 9, with five pockets per stand and the real office, the same prices give the figures above.

## 7. Verification

- `tests/ap4gc-economy.test.ts`: 22 checks, all passing.
- `tests/ap4gc-layout9.test.ts` (C1) passes on the C2 state. Two purchase orders changed: checkout 2 before expansion 4 is now a held entitlement (set, not bought, as C3 carries it), and the engine plays at level 60 instead of an extreme XP, so level-based prices stay finite.
- The full suite passes except the known Sorani presentation test (`tests/i18n.test.ts`, unchanged by C2).
- `tsc`, ESLint and `npm run build` pass.
