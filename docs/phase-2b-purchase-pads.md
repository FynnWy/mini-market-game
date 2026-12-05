# Phase 2B – Physical upgrades and expansion

Goal: more of the game on the market floor and fewer trips to Manage. Five early upgrades can now be bought by walking onto a price pad. Manage stays a full alternative with the same prices, gates and saves.

## Pads

| Pad                   | Upgrade       | Where                                                          | Sells           |
| --------------------- | ------------- | -------------------------------------------------------------- | --------------- |
| Tomato plant          | `tomatoPlots` | On the next free tomato plot; the new plant grows on that spot | Levels 1–4      |
| Chicken coop / nest   | `eggPlots`    | At the egg-yard gate on the promenade, then on the next nest   | Levels 1–5      |
| Cashier               | `cashier`     | Beside checkout, clear of the serving spot and cash circle     | First cashier   |
| Harvest helper        | `helpers`     | South of the entrance, where helpers wait                      | First helper    |
| Production department | `expansion`   | At the gate of the fenced production lot                       | First expansion |

All pads sit 280–720 world units from the player start (the unit test caps them at 750), on open ground, and never under the serving spot or a cash circle. Once a pad has sold its last level, it disappears; later levels stay in Manage.

Each pad shows its title, the price (`formatMoney`) and a status line:

- **Gated:** `LEVEL 3`, `12/20 ORDERS` (grey tile and ring). The existing upgrade gates decide this.
- **Saving:** `NEED $30 MORE`; the stand-here circle fills as a green progress ring (cream tile).
- **Ready:** `STEP ON TO BUY` (light-gold tile, gold ring). While the player stands on it, a peach ring fills and the line reads `BUYING`.

## Purchase rules

- **Hold to buy.** The player must stay within 46 units of the pad centre for 900 ms. Walking across a pad takes about 0.4 s, so it never buys.
- **One purchase per deliberate entry.** After a purchase, a gate notice or a short-wallet notice, the pad is disarmed until the player is more than 71 units away. Standing still never buys again, even if money arrives meanwhile.
- **Notices.** A short wallet or a gate shows the existing notice (`Need $X more`, `Reach player level N…`, `Complete N paid orders…`) once per entry, placed on the pad.
- **Reloads.** Pad state is not saved. A market loaded with the player on a pad never buys by itself.
- **Moving pads.** A pad that moves under a standing player (for example, onto the next plot) starts disarmed.
- **Saving.** Every `upgrade` event now saves immediately, as Manage purchases already did.

## Locked areas

The egg yard and the production lot start fenced: cream posts and a peach rail, with an opening at the pad and a floor sign such as `CHICKEN COOP · $80`. When the area opens, the fence sinks and a short gold glow sweeps across the new ground (900 ms). Areas that are already open on load show no fence. Fences are visual only and do not block walking, so navigation and collision are unchanged. Floor signs follow the compact-label rule and hide on small screens. The pad at the gate keeps showing the price.

## Guidance

The goal hints now name the pads, and the "Next goal" marker points at them:

- first upgrade → tomato pad
- cashier → cashier pad
- coop → gate pad
- helper → helper pad
- production department → gate pad

## Modules

- `src/game/data/purchasePads.ts`: pad definitions, positions, `LOCKED_AREAS`, `purchasePadViews()`, and the sign copy (`purchasePadStatus`, `lockedAreaSign`).
- `src/game/systems/PurchasePadSystem.ts`: hold, arming and notice logic. Purchases go through `GameEngine.purchaseUpgrade`.
- `src/game/rendering/world/PurchasePadDisplays.ts`: pads, progress ring, hold ring, purchase burst, barriers and unlock animation. Each pad draws as one tile, one ring and three flat signs (plus the hold ring while buying); sign text is rebuilt only when it changes. Barriers are instanced: 2 draw calls per area.
- `src/i18n/purchasePads.ts`: Sorani and Arabic copy. These are drafts and need a native-speaker review.

## Integration notes (shared touch points)

These changes stay small so they merge with the parallel cash-bundle, animation and sound work:

- `src/game/systems/UpgradeSystem.ts`: `purchase(id, at?)`. The optional `at` places the notice and upgrade event at the pad. Without it, behaviour is unchanged.
- `src/game/systems/GameEngine.ts`:
  - New `pads` system.
  - `purchaseUpgrade(id, at?)`.
  - `pads.update(step)` runs right after cash collection in the update loop.
- `src/game/rendering/WorldRenderer.ts`:
  - Constructs `PurchasePadDisplays`.
  - `update(state, time, delta, trashProgress = 0, pads = purchasePadViews(state))`: the new last parameter is optional, so existing callers (`main.ts`, tests) are unchanged.
  - `resize()` forwards the compact-label flag.
- `src/game/GameRuntime.ts`:
  - Passes `engine.pads.views()` to `world.update`.
  - An `upgrade` event saves at once.
- `src/game/data/career.ts`: new hint text and `target`s for the five goals.
- `src/i18n/ar.ts`, `ckb.ts`, `patterns.ts`: one spread line each, the same pattern as `officeCopy`.
- Not changed: money animations, camera, sound, service worker and deployment. Pad purchases emit the existing `upgrade` event, so its coin burst and sound simply appear at the pad instead of the entrance.

## Tests

- Unit (`tests/purchase-pads.test.ts`):
  - hold purchase
  - walk-through without purchase
  - one purchase per entry while standing 8 s
  - short wallet: one notice, no charge, no purchase while money arrives
  - leaving cancels the hold
  - level and order gates of the expansion
  - coop gate → nest pad
  - save and restore while standing on a pad
  - a Manage purchase retires the pad
  - layout distances
  - Sorani/Arabic coverage of every sign, hint and notice
- Browser (`e2e/purchase-pads.spec.ts`):
  - keyboard walk-on with notice, standing still, re-entry hold and reload
  - Manage alternative
  - coop gate lowering its fence
  - mobile touch-joystick purchase at 390 × 844 with a sign legibility check
