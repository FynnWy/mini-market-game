# Flight edition – Phase 1A: gameplay and progression

Phase 1A makes the first minutes of a new market compact and quick, and prepares the economy for very large numbers. Offline support, camera, mobile touch controls, PWA and installability come from the parallel Flight Edition branch (PR #1), which is merged into this branch.

## Compact starter area (R1)

A new market starts with **one tomato plant, one tomato stand and one checkout**, all beside the entrance:

| Station                               | Map position | Change                                       |
| ------------------------------------- | ------------ | -------------------------------------------- |
| Tomato field                          | (750, 1280)  | Moved to the yard closest to the entrance    |
| Tomato stand                          | (1200, 900)  | Moved between the entrance and checkout 1    |
| Egg coop (first purchase)             | (300, 1280)  | Swapped with the tomato yard                 |
| Egg stand (built with the first nest) | (850, 900)   | Just west of the entrance                    |
| Checkout 1, cash pile                 | unchanged    | —                                            |
| Trash bin                             | (620, 1000)  | Moved out of the egg shoppers' waiting spots |

Measured route times at the new walking speed (235, previously 205): start → field 1.8 s, field → stand 2.3 s, stand → checkout 1.7 s, checkout → cash 0.6 s, cash → field 3.7 s (sprinting shortens each leg). The thief got faster as well (255), so catching one still needs a sprint. The player model is drawn 12% larger (scale 1.35).

Every other area still opens through the existing systems: product purchases, farm plots, machines and the four `expansion` levels. Shoppers coming from the starter stands now join the checkout snake from the aisle below it instead of walking around the whole queue (`CustomerSystem.joinCheckout`). With ideal service this saves several seconds per shopper (measured +15–25% orders in the first minutes).

`LAYOUT_VERSION` is now **6**. Older saves migrate once: actors are moved to valid positions, and because eggs used to come with one free nest, `eggPlots` is raised by one so every market keeps its exact nest count.

## Pacing (R2)

`tests/flight-progression.test.ts` plays a new market headlessly with a simple bot (harvest → stock → serve → collect, buying from a short list). Current results:

| Milestone                          | Target   | Bot  |
| ---------------------------------- | -------- | ---- |
| First revenue                      | 20–30 s  | 16 s |
| First upgrade (tomato plant)       | < 2 min  | 24 s |
| First employee (cashier)           | 2–5 min  | 2:09 |
| Egg coop (first visible growth)    | —        | 3:19 |
| First helper                       | —        | 5:28 |
| First expansion (production dept.) | 5–10 min | 8:20 |

Price changes: tomato plant $60 → $40, bigger basket $60 → $45, shopping cart $125 → $70, marketing $90 → $80, cashier $220 → $150, harvest helper $180 → $160, first nest $80 (previously free). The goal chain adds _Buy your first upgrade_, _Open the chicken coop_ and _Launch your premium brand_.

## Economy (R3)

- **Active play pays best:** serving checkout 1 in person adds a 50% tip (rounded up) on top of the basket value. It is shown as a short "Tip +$X" floating label. A cashier is still slower (4.5 s) and earns no tip.
- **Premium brand** (`brand`, Manage → Store, after the first expansion): 50 levels, each multiplying all sale prices by 1.5 (×6.4·10⁸ at level 50). Costs start at $400 and grow ×1.62 per level, so the last level costs about $7 trillion. Every price and a full max-level basket remain safe integers.
- `salePrice(state, product)` in `upgrades.ts` is now the only source of sale prices (checkout, drive-through, contracts). Accountant trips scale with the same multiplier, rounded down to whole dollars, so automation keeps pace.
- Existing late-game content, level gates and order gates are unchanged.

### Currency tiers for Phase 2

`src/game/data/currency.ts` defines the shared tiers. The money ledger stays one exact integer; nothing new is stored in saves.

| Tier | Value | Bundle color |
| ---- | ----- | ------------ |
| K    | 10³   | green        |
| M    | 10⁶   | blue         |
| B    | 10⁹   | purple       |
| T    | 10¹²  | gold         |

`moneyTier(amount)`, `moneyBundles(amount)` (bundle counts per tier) and `formatMoney(amount)` (`$12.5K`, `$3.4M`, `$1.05B`) are ready for the bundle visuals. `formatLedger` keeps exact amounts below one million and is used for the HUD wallet, the uncollected label and Manage prices.

## Integration notes (shared touch points)

These changes touch presentation or shared entry points. They merged with PR #1 without textual conflicts; each file keeps both sides:

- `src/game/rendering/WorldRenderer.ts`: one line, player model scale 1.2 → 1.35. The camera follow, 160% default zoom and drive-through framing from PR #1 are unchanged.
- `src/game/ui/Hud.ts`: wallet and uncollected text use `formatLedger` (identical output below $1M), next to the offline status from PR #1.
- `src/main.ts`: Manage cost labels use `formatLedger`; new `brand` card; accountant trip text uses the scaled capacity. The offline registration and browser-gesture protection from PR #1 are unchanged.
- `src/i18n/office.ts`: new Arabic/Sorani rows for the new strings. They should be reviewed by a native speaker.
- No changes to the service worker, deployment, money animations or camera configuration.

## Open points for Phase 2

- Cash-bundle visuals (green K, blue M, purple B, gold T) using `currency.ts`.
- Visible fences or "coming soon" floor markings for locked areas, and physical upgrade pads (not built; the existing Manage flow is reused).
- Larger stand models, if the new camera framing still makes them feel small (the player model is already larger).
- The thief's $250 cap and the milestone rewards are fixed amounts; consider scaling them with Premium brand.
- Upgrade costs other than Premium brand do not inflate, so late in a run they become trivial. Level and order gates still pace them.
- Native-speaker review of the new Arabic and Sorani strings.
