# AP4G-C3 — AP4 saves: layout 8 → 9, backup, rollback and restore

Contract: [AP4G_PRODUCT_QUALITY.md](AP4G_PRODUCT_QUALITY.md) §4 (and §3a for the office annex). Geometry: [AP4GC_LAYOUT9.md](AP4GC_LAYOUT9.md) (C1). Office and ledger: [AP4GC_ECONOMY.md](AP4GC_ECONOMY.md) (C2).

C3 builds on C2 (PR #43), which contains C1. Like layout 9 it is **opt-in**:

- Today's AP4 build (`new SaveSystem(repository, 'ap4')`) is unchanged. It reads and writes layout 8 only, and refuses a layout-9 save without writing over it.
- The layout-9 build is `new SaveSystem(repository, 'ap4', { layout: 9 })`, with an engine on `{ economy: 'ap4', layout: 9 }`. Nothing in the game creates either yet; the coordinated integration (contract §6) does.
- Flight, AP1 and AP2 saves, their keys, and the service worker's manifests and cache scopes are untouched. C3 changes no file outside `src/game/systems/SaveSystem.ts`, `src/game/systems/Layout9Migration.ts`, one comment in `GameEngine.ts`, `src/game/types.ts` (`SaveRepository`), tests and docs.
- AP2 markets are never converted automatically. Only the explicit import ("copy my AP2 market", or restoring an AP2 backup) converts one, and in a layout-9 build it lands on layout 9.

## 1. Code

| File                                   | What                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/game/systems/Layout9Migration.ts` | Pure functions on validated states: `migrateToLayout9`, `rollbackToLayout8`, `layout9GrantEligible`, the equality checks `layout9MigrationProblems`, `layout8RollbackProblems` and `stateDifferences`, the backup metadata (`preLayout9Meta`, `readPreLayout9Meta`, `preLayout9Intact`, `textHash`) and `preLayout9Storage`. |
| `src/game/systems/SaveSystem.ts`       | `SaveSystemOptions.layout`; `saveMatchesEconomy` / `validateSave` take the AP4 layout (default 8); the load-time migration with backup; `rollbackLayout9`, `preLayout9Backup`, `restorePreLayout9`; imports land on layout 9 in a layout-9 build.                                                                            |
| `src/game/types.ts`                    | `SaveRepository.readPreLayout9`, `writePreLayout9`, `readPreLayout9Meta`, `writePreLayout9Meta` (optional).                                                                                                                                                                                                                  |
| `tests/ap4gc-migration.test.ts`        | 17 checks with a Web Storage stand-in that can fail or corrupt writes (§8).                                                                                                                                                                                                                                                  |

## 2. Storage

Every key belongs to the AP4 save, `mini-market-manager.save.v1.ap4` (`AP4_SAVE_KEY`). The edition identity stays: save version 4, economy `ap4`, same key and origin.

| Key                         | Holds                                                                                                                       | Written by                                                                 |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `…ap4`                      | The market (layout 8, or 9 after the first layout-9 save)                                                                   | `save`, imports, `rollbackLayout9`, `restorePreLayout9`                    |
| `…ap4.backup`               | The previous autosave (rolling, as before)                                                                                  | `save`                                                                     |
| `…ap4.recovery`             | The market an import, a rollback or a restore replaced                                                                      | imports, `rollbackLayout9`, `restorePreLayout9`, a repeated migration (§3) |
| `…ap4.import-source`        | The AP2 text an import copied (as before)                                                                                   | imports                                                                    |
| **`…ap4.pre-layout9`**      | The byte-exact layout-8 original, copied once before the first layout-9 write                                               | the first migration only; never overwritten, never cleared                 |
| **`…ap4.pre-layout9.meta`** | `{ format: 'KurdMart-pre-layout9', formatVersion: 1, fromLayout: 8, toLayout: 9, length, hash, createdAt, elapsed, money }` | with the copy; completed only for a copy that has none (§3)                |

`hash` is FNV-1a over the UTF-16 code units; with `length` it shows that the copy is the exact text. `elapsed` and `money` let the restore warning say what the copy holds. `preLayout9Storage(localStorage, AP4_SAVE_KEY)` gives the four repository methods for the integration's `localRepository`. A layout-9 build without them never migrates (§5).

## 3. The migration (layout-9 build, `load()`)

A stored layout-8 AP4 market is moved to layout 9 once, in this order. Nothing persistent is written before step 3.

1. **Load as today.** `validateSave(raw, 'ap4', 8)`, the same load the layout-8 build does. A save that fails it is refused as today (`invalid`, original protected).
2. **Move and validate** (`toLayout9`):
   - `migrateToLayout9` clones the market, grants the annex if eligible (§4) and repairs positions with the existing `relayout` (§3a).
   - `layout9MigrationProblems(before, after)` compares the two (§3b).
   - The result is serialized and read back with `validateSave(…, 'ap4', 9)`. That reload must equal it, with the same annex and cash ledger.
   - The market returned is this reload, so the game plays exactly what a later load gives.
3. **Copy the original** (`secureOriginal`):
   - **No copy yet:** write the stored text to `.pre-layout9` and its metadata to `.pre-layout9.meta`. Read both back; the text must be identical and must match its metadata.
   - **An intact copy exists** (a market that was migrated, rolled back and is opened again): it is never overwritten. If it holds another text, the text being replaced goes to `.recovery` and is read back.
   - **A copy without valid metadata:** kept. Its metadata is completed only if it is exactly the text being replaced; otherwise the migration is blocked.
4. **Open the market.**
   - `status` is `loaded`, and `migration` is `{ status: 'migrated', annex, backup: 'written' | 'kept', problems: [] }`.
   - The main save still holds the layout-8 text until the first `save()` writes layout 9 (the previous text also goes to `.backup`, as every save does).

**Idempotent.** A layout-9 save loads without a move (`migration` null). `migrateToLayout9` refuses a market that is not on layout 8. Autosaves never touch `.pre-layout9`.

**Every layout-9 write is guarded.** `save()` and the import/restore path check the stored text before replacing it. If that text is a layout-8 AP4 market without its copy (for example an import into a build that never loaded it), step 3 runs first; if it fails, nothing is written.

### 3a. Position repair

`relayout` (C1) moves only what has to move:

- the player, if it cannot reach the shop on layout 9;
- a worker who stands in a wall, or whose job moved (same job, same goods, new place);
- a shopper whose stand moved: it waits at the new pocket (`MOVING_TO_SHELF` may become `WAITING_FOR_PRODUCT`);
- a shopper whose queue slot moved: it takes the same place in the new line (`MOVING_TO_CHECKOUT` may become `QUEUEING`);
- the thief, the police and the accountant: walks repaired, the accountant to the same station in the annex.

Phases, targets, goods, baskets, the line's order, paying progress, the thief's phase, target and stolen amount, and the accountant's bag, phase and paperwork stay. On the full-line market of the tests, 9 of 31 shoppers move, 5 of 6 workers and the accountant; one shopper moves from `MOVING_TO_SHELF` to `WAITING_FOR_PRODUCT`.

### 3b. What must be equal

`layout9MigrationProblems` deep-compares the whole state (as JSON) and lists every difference. Only these may differ:

- `layoutVersion`;
- `officeAnnex`: it must be exactly the grant of §4, or the record the market already had;
- `x`, `y` and `path` of the player, workers, shoppers, thief, police and accountant;
- a worker's `target` and `actionElapsed` (the job's place and its timer);
- a shopper's state, only by the two repairs of §3a.

Everything else is compared, so a change to any of these is a problem:

- balance and totals;
- piles, bag, vault and thief;
- `security.lost` and `recovered`;
- stock, pallets, inventory and baskets;
- XP, career, upgrades and entitlements;
- departments, demand, staff, orders and settings.

In addition, every cash holder is checked by name (`ledger wallet`, `pile store`, `bag`, `vault`, `thief`, `total`). Every actor must have a finite position.

## 4. The office annex

- **Grant** (contract §4): an existing market that has an accountant, money in the vault or money in the accountant's bag receives `officeAnnex = { source: 'grant', paid: 0, at }`. Nothing is charged; the balance is unchanged. On layout 8 the office came with the market; on layout 9 it is the annex.
- **Purchase** (C2): a market that bought the annex on layout 9 keeps `{ source: 'purchase', paid, at }` through every save and load; `paid` is the exact amount debited.
- **None**: a market without accountant and vault money gets no annex; it buys one from expansion 3 and level 15 (C2).

## 5. Fail closed

If validation or the copy fails, **nothing is written**.

- The original stays in the main save; storage is never cleared.
- `migration` is `{ status: 'blocked', backup, problems }`, `status` is `unavailable`, and this SaveSystem refuses every `save()`.
- `lastError` is the existing, translated notice: "Storage is unavailable. Your current game is still open; download a backup before closing it." Settings show it with the download button; `export()` works.
- `load()` returns the validated layout-8 market when validation failed, or the validated layout-9 market when only the copy failed.
- **Recommendation for the integration:** on `migration.status === 'blocked'`, open the market with the layout-8 engine and a layout-8 SaveSystem. The player then keeps playing and saving on layout 8, and the next start tries again.

| Case (tests)                                     | `migration.backup` | Result                                                               |
| ------------------------------------------------ | ------------------ | -------------------------------------------------------------------- |
| The move changes the balance (injected migrator) | `not-attempted`    | blocked; storage byte-identical (every key)                          |
| The repository has no pre-layout-9 methods       | `failed`           | blocked; main untouched                                              |
| Writing the copy throws (quota)                  | `failed`           | blocked; main untouched; the next load with working storage migrates |
| Writing the metadata throws                      | `failed`           | blocked; main untouched; the next load migrates                      |
| The copy reads back altered                      | `failed`           | blocked; main untouched; the next load migrates                      |
| A damaged copy holds another text                | `failed`           | blocked; the copy and main untouched                                 |

**The layout-8 build refuses layout 9.** `saveMatchesEconomy` accepts exactly the build's layout. Today's build opens a layout-9 save as `invalid`, starts a fresh market in memory, protects the original and refuses every save; the stored text stays byte-identical. A layout-9 build refuses an unknown layout (10) the same way.

## 6. Rollback 9 → 8

`saves.rollbackLayout9()` is only an explicit action (the integration's recovery path for going back to the layout-8 build); nothing calls it automatically.

1. It reads the stored market. If that is not a layout-9 AP4 save, it returns `{ ok: false, refund: 0, reason: 'not-layout9' }` and changes nothing.
2. `rollbackToLayout8` clones it and refunds `officeAnnex.paid` into the balance if the annex was purchased (nothing for a grant). It removes the annex record and repairs positions for layout 8.
3. `layout8RollbackProblems` checks every field as in §3b. The balance may differ by the refund only, and the per-holder ledger likewise. The result must reload on layout 8 unchanged.
4. The layout-9 text goes to `.recovery` and is read back. Then the layout-8 market is written and read back. A failure returns `storage` with the main save as it was; a failed check returns `invalid`.
5. It returns `{ ok: true, refund }`: the visible refund for the integration's notice (no new text in C3). This SaveSystem then refuses `save()`, so the open layout-9 game cannot write over the rollback.

**Once only.** The rolled-back save has no annex and is on layout 8, so a second rollback, from the same session or after a restart, finds no layout-9 market and refunds nothing.

- If the player updates again, the market is migrated again. The first original stays in `.pre-layout9`; the rolled-back text goes to `.recovery`.
- A market with an accountant is granted the annex free, as any existing market with an accountant is. It is not charged, and a later rollback refunds 0.
- The refund is therefore paid once in total.

**Compatible.** The rolled-back save holds only fields a layout-8 save has: no `officeAnnex`, `layoutVersion` 8. The layout-8 build reads it back unchanged (`JSON.stringify` equal) and plays on with the refunded balance. Other progress and entitlements are equal (§3b).

## 7. Restoring the original

`saves.preLayout9Backup()` returns the copy's metadata and whether it is intact. It is for the warning: the copy holds the market at `meta.elapsed` with `meta.money`, and every bit of progress since the update is lost.

`saves.restorePreLayout9(confirmed)`:

- Without `confirmed === true` it returns `unconfirmed` and touches nothing.
- With a missing copy, or one that does not match its metadata, it returns `missing` or `damaged` and writes nothing.
- Otherwise it first writes the current market to `.recovery` and reads it back. Then it writes the original byte-exact to the main save and reads it back. The copy itself stays.
- This SaveSystem then refuses `save()`. The next `load()` opens the original: a layout-8 build plays it; a layout-9 build migrates it again, keeping the same copy.

## 8. Verification

`tests/ap4gc-migration.test.ts`, 17 checks, all passing (about 20 s). The markets are AP3C fixtures imported into AP4 and played on layout 8, so they are real engine states:

- **holder market:**
  - piles, a bag of 999 on its way to the vault, a vault, a fleeing thief with 250;
  - `security.lost` 1,234 and `recovered` 567;
- **full-line market:** two minutes with no checkout; 18 shoppers queueing;
- **escorted thief with the police**;
- **office-ready market:** expansion 3, level 15, no accountant.

| Contract §4 requirement                                                                        | Shown by                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Only layout 8 → 9, once, idempotent                                                            | "validates, copies…", "is idempotent…"                                                                                                                                                         |
| Byte-exact copy once, separate metadata, verified, never overwritten                           | "validates, copies…" (text and metadata), "is idempotent…" (3 autosaves, a reload), "blocks when the copy cannot be written or read back…", "keeps a damaged copy…"                            |
| Backup failure: original kept, no migrated write, unsaved state, export                        | "blocks a migration that fails validation…", "blocks when the copy…"                                                                                                                           |
| Equality of balances, stock, inventory, XP, career, security, upgrades, holders, departments   | "validates, copies…" (`stateDifferences` empty, per-holder ledger), "keeps every holder through layout-9 save and reload…", "reports any change beyond the annex…" (11 kinds of change caught) |
| Free annex for accountant, vault money or carrying; no charge; paid amount kept for a purchase | "grants the annex free only to eligible markets and keeps a purchased one"                                                                                                                     |
| Actors keep phases, targets, goods; safe repair; routes; full line, thief, police              | "repairs positions safely…": every actor stands and routes on layout 9 with its access; the line keeps order and size; one minute of play keeps the ledger invariant                           |
| Old build refuses an unknown layout                                                            | "the layout-8 build refuses a layout-9 save and never writes over it"                                                                                                                          |
| Other editions untouched; AP2 only by explicit import, onto 9                                  | "leaves other editions alone…", "copies a never-opened layout-8 original before an import…"                                                                                                    |
| Rollback 9 → 8, refund once of what was paid, none for a grant, no duplicate                   | "refunds a purchased office once…", "refunds nothing for a granted office…", "writes only layout-8 fields…", "refuses a rollback that would not keep the market whole"                         |
| Restore only with confirmation, replaced state saved first                                     | "restores the byte-exact original only on confirmation…"                                                                                                                                       |
| No automatic rollback or storage clearing                                                      | No code path calls `rollbackLayout9`, `restorePreLayout9` or `clear` on its own; the blocked cases leave every key byte-identical                                                              |

Also: `tsc`, ESLint and `npm run build` pass. The full suite passes except the known Sorani presentation test (`tests/i18n.test.ts`, unchanged).

**Not shown yet** (integration, AP4G-E, contract §6):

- the migration and recovery in a real browser with `localStorage`;
- the integration's notices for the refund and the restore warning (AP4G-D);
- the `main.ts` wiring (`preLayout9Storage`, `{ layout: 9 }`).

C3 does not claim a release gate passed: the contract asks for the migration and recovery to be demonstrated before any release.

## 9. For the coordinator

1. **Re-granting after a rollback.**
   - A market that bought the annex, hired an accountant, rolled back (refund paid) and updated again receives the annex free on the second migration, like every existing market with an accountant.
   - The refund is not repeated, but the annex then cost nothing. This follows the grant rule; the alternative would be a charge during migration, which §4 forbids.
2. **`.recovery` is shared.** A rollback, a restore and a repeated migration each keep the text they replace there, as imports already do. The latest replaced market is kept, not a history.
3. **For AP4G-D/E (no UI in C3):**
   - Wiring:
     - `main.ts` adds `preLayout9Storage(localStorage, AP4_SAVE_KEY)` to the AP4 repository;
     - builds the SaveSystem with `{ layout: 9 }` together with the layout-9 engine;
     - handles `migration.status === 'blocked'` (§5 recommendation).
   - Texts still needed, none of them in C3:
     - the refund notice (`rollbackLayout9().refund`);
     - the restore warning (`preLayout9Backup()`);
     - the confirmation.
