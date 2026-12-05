# Phase 3B – Later pads, follow-up goals and progression

Goal: a stable, entertaining offline build for a long flight. More of the later game can be bought on the market floor, the goal card keeps naming a sensible next step up to the endgame, and a fast headless simulation estimates how long the progression lasts. No new systems, no new models, no desktop work.

## More purchase pads

Phase 2B's pad rules are unchanged ([pad notes](phase-2b-purchase-pads.md)): hold for 900 ms, one purchase per deliberate entry, same prices and gates as Manage. Phase 3B adds pads for existing later upgrades:

| Pad                                          | Upgrade                                                                                                 | Where                                                              | Sells                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------- |
| Expansion                                    | `expansion`                                                                                             | Production gate → coffee gate → first carrot bed → first cow stall | Levels 1–4, one area each |
| Corn farm                                    | `corn`                                                                                                  | First corn plot, once the coop is open                             | Build                     |
| Corn, coffee, strawberry, carrot, wheat, cow | `cornPlots`, `coffeePlots`, `strawberryBeds`, `carrotPlots`, `wheatPlots`, `cowPlots`                   | On the next free plot of that farm                                 | All levels                |
| Machines (7)                                 | `pasteMachine`, `coffeeMachine`, `grillMachine`, `jamKettle`, `breadOven`, `juicePress`, `dairyMachine` | 105 units south of the machine plate                               | Build only                |
| Second checkout                              | `secondCashier`                                                                                         | In front of the second checkout lane                               | Build                     |
| Drive-through                                | `driveThrough`, then `driveRunner` on the same spot                                                     | South road, once the production lot is open                        | Build, first runner       |
| Drive-through cashier                        | `driveCashier`                                                                                          | North of the drive-through pad                                     | First cashier             |
| Marketing director                           | `customers`                                                                                             | West side of the office                                            | All levels                |
| Accountant                                   | `accountant`                                                                                            | East side of the office                                            | Levels 1–5                |
| Cashier, harvest helper                      | `cashier`, `helpers`                                                                                    | Unchanged spots                                                    | Now up to level 8 and 3   |

- A pad shows only while its upgrade's prerequisites are met (`upgradePrerequisitesMet`) and its optional `when` condition holds, so pads appear as the market grows instead of all at once.
- Machine pads sell only the build. Later machine levels, speed, capacity, carts, brand and the rest stay in Manage.
- Pad visuals are created when a pad first appears and released (geometry and materials disposed) when it retires, so a grown market does not keep 25 idle pad meshes.
- `tests/purchase-pads-3b.test.ts` checks six market stages from a new market to the dairy meadow. Every visible pad stands on walkable ground, keeps the hold-and-leave distance to every other pad, and stays clear of checkouts, cash circles, the drive-through window and every plot, shelf and machine stand spot. Every pad sells exactly once at the Manage price without trapping the player.

## Follow-up goals

`src/game/data/laterGoals.ts` continues the goal card after the coffee-corner chapter:

1. **Later unlocks, in market order:** drive-through, corn farm, coffee corner, coffee grinder, strawberries, jam, carrot garden, corn grill, wheat, bread, juice, dairy meadow, dairy kitchen, second checkout. The card names the first step that can be bought now, points the "Next goal" marker at its pad and names the Manage tab as the alternative. If every remaining step is gated, it explains the nearest gate (`80/100 orders · Reach player level 8, then step on its pad.`).
2. **Premium brand** up to level 50 (`Brand level 23/50. Every level raises all prices by 50%.`).
3. **Advanced milestones** with money and XP rewards: 100, 1,000, 2,500 and 5,000 orders; all four departments; all seven machines; both checkouts; brand 10, 20, 30, 40, 50; $1M, $1B, $1T earned. The XP rewards (150–5,000) bridge the long late-game levels.

The cannery goal now also points at its pad.

**Language policy:** new player-facing text is English only. Arabic and Sorani fall back to English through `t()`; existing translations are unchanged. The i18n tests keep checking every earlier milestone and every sentence in the scanned UI sources; Phase 3B copy lives in `laterGoals.ts` and the new milestones carry `englishOnly: true`.

## Mobile goal pointer

On portrait phones the goal card sits 135 px above the bottom edge. The "Next goal" pointer was clamped 175 px above the bottom and covered the start of the goal title. It now stays 240 px above the bottom on narrow portrait screens (`GameRuntime.updateGuide`, shared entry point). `e2e/guide.spec.ts` mirrors the rule.

## Headless progression simulation

`tests/sim/marketBot.ts` plays the real `GameEngine` without rendering in 50 ms steps: harvest, stock, serve, collect cash and the vault, and buy upgrades by a simple priority (goal card, new areas and products first, cheap levels while saving). An **engaged** variant also keeps a variety contract running and starts the hardest rush hour it can open. Eight game hours take about 1–2 minutes.

```sh
npx vitest run tests/progression-sim.test.ts                                   # 30-minute check (default suite)
SIM_MINUTES=480 SIM_REPORT=/tmp/base.txt npx vitest run tests/progression-sim.test.ts -t long
SIM_MINUTES=480 SIM_ENGAGED=1 SIM_REPORT=/tmp/engaged.txt npx vitest run tests/progression-sim.test.ts -t long
```

The default suite keeps a 30-minute check: the production department opens within 12 minutes, the bot makes more than 25 purchases, and no wait between purchases exceeds 4 minutes.

### Results (bot, h:min)

| Milestone                             | Base               | Engaged            |
| ------------------------------------- | ------------------ | ------------------ |
| Production department                 | 0:10               | 0:10               |
| Drive-through                         | 0:18               | 0:16               |
| Premium brand                         | 0:25               | 0:23               |
| Coffee corner                         | 0:28               | 0:26               |
| Carrot garden                         | 0:39               | 0:37               |
| Dairy meadow                          | 0:52               | 0:46               |
| Second checkout                       | 1:16               | 1:03               |
| Brand 10 / 20 / 30                    | 0:54 / 1:05 / 1:26 | 0:54 / 1:03 / 1:21 |
| Brand 40 / 50                         | 2:00 / 2:57        | 1:51 / 2:37        |
| $1M / $1B / $1T earned                | 0:58 / 1:24 / 2:17 | 0:58 / 1:19 / 2:05 |
| Player level 10 / 20 / 30             | 0:43 / 1:16 / 1:54 | 0:27 / 1:03 / 1:29 |
| Everything maxed (level 98, 50 carts) | 7:18               | 5:55               |

- **First hour:** 138 purchases, the longest wait 2:54 min (saving for the cannery). No stretch where everything useful is gated.
- **After brand 50:** the remaining levels (machines, helpers, carts, speed) are gated every two player levels. The wait between purchases grows from about 4 minutes at level 50 to about 15 minutes at level 90–98.
- The bot never idles and walks optimal routes. A person who explores, reads and takes breaks plays slower; brand 50 after roughly 4–6 hours and the full market after 10+ hours are plausible estimates, enough for a long flight.

### Balance findings

- **Checkout deadlock (fixed).** The first long runs showed orders dropping from about 2,000 to 240 per hour after two hours. That was not demand: three shoppers locked each other near the queue head. The head stood one step above its slot, a later shopper covered that slot, and a third blocked the later shopper's way around. Every step was refused and no yield point was free, so the queue stopped and everyone behind left unhappy. A blocked queued shopper now squeezes past after 2 seconds of continuous blocking (`QUEUE_SQUEEZE_MS` in `CustomerSystem`). Normal queues never wait that long, so the existing no-overlap tests still hold. `tests/queue-regression.test.ts` replays the recorded positions. Real players with many customers would have hit this in long sessions.
- **Milestone XP.** The new milestones add about 7,700 XP in the first two hours (about 16 % of the XP by then) and about 23,000 XP in total. This smooths the gated stretches without skipping content.
- No further balance changes: after the fix the progression has no larger gaps. Brand 10→20 within about 10 minutes is a deliberate "numbers go up" moment.

## Three.js license

The production bundle includes Three.js (MIT). `esbuild.legalComments: 'inline'` keeps its `@license` header in the minified `three-*.js` chunk, and the full upstream text ships as `public/licenses/three.js.txt`, served at `licenses/three.js.txt`. Like the font licenses, the `.txt` file is copied into the build but not precached by the service worker. See [credits](credits.md).

## Browser checks (phones only)

Checked with `playwright.mobile.config.ts` (iPhone Pro 402 × 874, Pro Max 440 × 956, DPR 3, touch):

- `e2e/purchase-pads.spec.ts`: passes on both.
- `e2e/guide.spec.ts`: the 390 px variants pass on both. The 1440 px variants run at DPR 3 inside the phone projects and miss the frame count. They are out of scope for the phone checks.
- `e2e/career.spec.ts`: 85 and 151 are written for desktop. `#settings-button` is hidden in the phone toolbar, and the low-power throughput check misses 0.85 at DPR 3 in the container. 123 is a known baseline failure.
- Known baseline failures, not investigated again: `labels.spec.ts` 8/412/469, `camera-zoom.spec.ts` 84 (close to the timeout), `career.spec.ts` 123, `background-market.spec.ts`.
