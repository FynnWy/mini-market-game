# AP4G-C3 — AP4 saves: layout 8 → 9, backup, rollback and restore

Contract: [AP4G_PRODUCT_QUALITY.md](AP4G_PRODUCT_QUALITY.md) §4 (and §3a for the office annex). Geometry: [AP4GC_LAYOUT9.md](AP4GC_LAYOUT9.md) (C1). Office and ledger: [AP4GC_ECONOMY.md](AP4GC_ECONOMY.md) (C2).

C3 builds on `main` with C1 and C2 merged. Like layout 9 it is **opt-in**:

- Today's AP4 build (`new SaveSystem(repository, 'ap4')`) stays on layout 8. It reads and writes layout 8 only, and refuses a layout-9 save without writing over it. It now also has the stale-session guard of §6.
- The layout-9 build is `new SaveSystem(repository, 'ap4', { layout: 9 })`, with an engine on `{ economy: 'ap4', layout: 9 }`. Nothing in the game creates either yet; the coordinated integration (contract §6, AP4G-D/E) does.
- Flight, AP1 and AP2 saves, their keys, and the service worker's manifests and cache scopes are untouched. The guard of §6 runs for AP4 saves only.
- C3 changes no file outside these:
  - `src/game/systems/SaveSystem.ts` and `src/game/systems/Layout9Migration.ts`;
  - one comment in `GameEngine.ts`;
  - `src/game/types.ts` (`SaveRepository`);
  - tests and docs.

  It changes no rendering, UI, CSS, economy or layout.

- AP2 markets are never converted automatically. Only the explicit import ("copy my AP2 market", or restoring an AP2 backup) converts one, and in a layout-9 build it lands on layout 9.

Product decisions accepted by the coordinator:

- a free annex on a re-update for an eligible market (§7);
- no charge during migration;
- a paid annex refunded once only;
- one shared `.recovery` holding only the last replaced market;
- no further backup history;
- an immutable `.pre-layout9`.

## 1. Code

| File                                   | What                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/game/systems/Layout9Migration.ts` | Pure functions on validated states: `migrateToLayout9`, `rollbackToLayout8`, `layout9GrantEligible`, the equality checks `layout9MigrationProblems`, `layout8RollbackProblems` and `stateDifferences`, the backup metadata (`preLayout9Meta`, `readPreLayout9Meta`, `preLayout9Intact`, `textHash`) and `preLayout9Storage`.                                                  |
| `src/game/systems/SaveSystem.ts`       | `SaveSystemOptions.layout`; `saveMatchesEconomy` / `validateSave` take the AP4 layout (default 8); the load-time migration with backup; the write guard with `lock` / `writable` (§6); `rollbackLayout9`, `preLayout9Backup`, `restorePreLayout9` with the results `Layout9RollbackResult` / `PreLayout9RestoreResult` (§7–§9); imports land on layout 9 in a layout-9 build. |
| `src/game/types.ts`                    | `SaveRepository.readPreLayout9`, `writePreLayout9`, `readPreLayout9Meta`, `writePreLayout9Meta` (optional).                                                                                                                                                                                                                                                                   |
| `tests/ap4gc-migration.test.ts`        | 29 checks with a Web Storage stand-in that can fail writes, corrupt reads after a write, or let a second session write in between (§12).                                                                                                                                                                                                                                      |

## 2. Storage

Every key belongs to the AP4 save, `mini-market-manager.save.v1.ap4` (`AP4_SAVE_KEY`). The edition identity stays: save version 4, economy `ap4`, same key and origin.

| Key                         | Holds                                                                                                                       | Written by                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `…ap4`                      | The market (layout 8, or 9 after the first layout-9 save)                                                                   | `save`, imports, `restore`, `rollbackLayout9`, `restorePreLayout9`; `reset` removes it |
| `…ap4.backup`               | The previous autosave (rolling, one text, as before)                                                                        | `save`                                                                                 |
| `…ap4.recovery`             | Only the **last** market an import, a rollback, a restore or a repeated migration replaced; no history                      | imports, `rollbackLayout9`, `restorePreLayout9`, a repeated migration (§3)             |
| `…ap4.import-source`        | The AP2 text an import copied (as before)                                                                                   | imports                                                                                |
| **`…ap4.pre-layout9`**      | The byte-exact layout-8 original, copied once before the first layout-9 write                                               | the first migration only; never overwritten, never cleared                             |
| **`…ap4.pre-layout9.meta`** | `{ format: 'KurdMart-pre-layout9', formatVersion: 1, fromLayout: 8, toLayout: 9, length, hash, createdAt, elapsed, money }` | with the copy; completed only for a copy that has none (§3)                            |

`hash` is FNV-1a over the UTF-16 code units; with `length` it shows that the copy is the exact text. `elapsed` and `money` let the restore warning say what the copy holds, and the restore checks them against the copy (§8).

`preLayout9Storage(localStorage, AP4_SAVE_KEY)` gives the four repository methods for the integration's `localRepository`. A layout-9 build without them never migrates (§5).

## 3. The migration (layout-9 build, `load()`)

A stored layout-8 AP4 market is moved to layout 9 once, in this order. Nothing persistent is written before step 3.

1. **Load as today.** `validateSave(raw, 'ap4', 8)`, the same load the layout-8 build does. A save that fails it is refused as today (`invalid`, `lock` `unreadable`, original protected).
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
   - The main save still holds the layout-8 text until the first `save()` writes layout 9. The previous text also goes to `.backup`, as every save does.
   - Step 3 runs **again at that write** (§6.2): the approval of the load is not reused.

**Idempotent.** A layout-9 save loads without a move (`migration` null). `migrateToLayout9` refuses a market that is not on layout 8. Autosaves never touch `.pre-layout9`.

### 3a. Position repair

`relayout` (C1) moves only what has to move:

- the player, if it cannot reach the shop on layout 9;
- a worker who stands in a wall, or whose job moved (same job, same goods, new place);
- a shopper whose stand moved: it waits at the new pocket (`MOVING_TO_SHELF` may become `WAITING_FOR_PRODUCT`);
- a shopper whose queue slot moved: it takes the same place in the new line (`MOVING_TO_CHECKOUT` may become `QUEUEING`);
- the thief, the police and the accountant: walks repaired, the accountant to the same station in the annex.

These stay:

- phases, targets, goods and baskets;
- the line's order and paying progress;
- the thief's phase, target and stolen amount;
- the accountant's bag, phase and paperwork.

On the full-line market of the tests these move:

- 9 of 31 shoppers, one of them from `MOVING_TO_SHELF` to `WAITING_FOR_PRODUCT`;
- 5 of 6 workers;
- the accountant.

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
- The session is locked:
  - `migration` is `{ status: 'blocked', backup, problems }`;
  - `lock` is `migration` and `status` is `unavailable`;
  - this SaveSystem refuses every `save()`.
- `lastError` is the existing, translated notice: "Storage is unavailable. Your current game is still open; download a backup before closing it." Settings show it with the download button; `export()` works.
- `load()` returns:
  - the validated layout-8 market when validation failed;
  - the validated layout-9 market when only the copy failed.
- **For the integration:** a blocked migration stays fail-closed and exportable.
  - The integration must **not** silently create another, writable SaveSystem (layout 8 or 9) for the same key.
  - It shows the market `load()` returned with an engine of that market's layout (`state.layoutVersion`).
  - It keeps the session unsaved, with `lastError` and the export.
  - The next start tries again.
  - Going back to a writable layout-8 build is a separate, explicit decision for E (for example the player's choice to roll back or to restore, §7–§8). It is never an automatic fallback.

| Case (tests)                                     | `migration.backup` | Result                                                               |
| ------------------------------------------------ | ------------------ | -------------------------------------------------------------------- |
| The move changes the balance (injected migrator) | `not-attempted`    | blocked; storage byte-identical (every key)                          |
| The repository has no pre-layout-9 methods       | `failed`           | blocked; main untouched                                              |
| Writing the copy throws (quota)                  | `failed`           | blocked; main untouched; the next load with working storage migrates |
| Writing the metadata throws                      | `failed`           | blocked; main untouched; the next load migrates                      |
| The copy reads back altered                      | `failed`           | blocked; main untouched; the next load migrates                      |
| A damaged copy holds another text                | `failed`           | blocked; the copy and main untouched                                 |

**The layout-8 build refuses layout 9.** `saveMatchesEconomy` accepts exactly the build's layout.

- Today's build opens a layout-9 save as `invalid` (`lock` `unreadable`) and starts a fresh market in memory.
- It protects the original and refuses every save; the stored text stays byte-identical.
- A layout-9 build refuses an unknown layout (10) the same way.

## 6. The write boundary and stale sessions

### 6.1 What this session last saw

Every `load()` records the main save's text as this session's base. Every write of this session records the text it wrote.

Before **every** AP4 write, `guardWrite` reads the stored text again. This covers:

- `save`;
- `reset`;
- the imports;
- `restore` of a backup file;
- the save of the open game before a rollback or restore (§7, step 1).

1. A session locked `stale`, `replaced` or `uncertain` writes nothing.
2. If the stored text is not exactly the base, another tab or build changed it since. The session locks itself `stale` (`status` `unavailable`, `lastError` the notice of §5) and writes nothing.
3. If the stored text is this session's own last write, the write goes ahead.
4. Otherwise the checks of §6.2 run.
5. A session that never loaded may write into empty storage, but its autosave replaces no stored market of any layout: it locks `stale` and writes nothing (AP4G-E). The confirmed import and the restore of a backup file keep their contract without a load: they replace the stored market and keep it in `.recovery`.
6. A loaded session's autosave never replaces a market of another layout. The one exception is the layout-9 build's first write over a layout-8 market, which §6.2 secures first.

The check also runs in the layout-8 build, so an open layout-8 session of the new code cannot write over a market that another session migrated, rolled back or restored.

### 6.2 No cached approval

In a layout-9 build, when the stored text is a layout-8 AP4 market (a first write after the migration, or an import into a market never opened), step 3 of §3 runs again at that write against the text actually being replaced:

- **copy missing:** it is written and verified again;
- **copy intact and equal:** kept;
- **metadata missing or invalid:** completed only for exactly this text;
- **copy of an earlier original:** this text goes to `.recovery` and is read back;
- **copy damaged and holding another text:** refused.

Any failure refuses the write before anything is written, not even `.backup`. It blocks the session exactly like a migration blocked at load (§5):

- `lock` is `migration`, `writable` false;
- `migration` is `{ status: 'blocked', backup: 'failed', problems }`;
- the notice is shown and the export works.

There is no retry in this session, not even when storage works again; the next start tries again (AP4G-E). After this session's first own write, the stored text is layout 9 and its own, so no layout-8 original is replaced any more.

### 6.3 Locks

`saves.lock` says why nothing is written; `saves.writable` is `lock === null`.

| `lock`       | Set when                                                                         | Still allowed                                                                                                   | Ends     |
| ------------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------- |
| `unreadable` | `load()` could not open the stored market (other layout, damaged, storage error) | export; the explicit actions (import, `restore`, `reset`, `rollbackLayout9`, `restorePreLayout9`), each guarded | `load()` |
| `migration`  | the 8 → 9 move was blocked, at load (§5) or at the first layout-9 write (§6.2)   | as `unreadable`                                                                                                 | `load()` |
| `stale`      | the stored market changed since this session read or wrote it                    | export only                                                                                                     | `load()` |
| `replaced`   | this session rolled back or restored                                             | export only                                                                                                     | `load()` |
| `uncertain`  | a rollback, a restore or its save of the open game could not be verified (§9)    | export only                                                                                                     | `load()` |

Only the explicit actions can replace a market a session cannot open, so the recovery paths stay available in exactly those cases. An import, a backup `restore`, a rollback and a restore keep the replaced market in `.recovery`.

### 6.4 What `localStorage` can and cannot give

- `localStorage` has **no compare-and-set and no transaction**. The guard reads, compares and then writes in one synchronous call. Another tab runs in another process and can write between the read and the write. C3 narrows the window to that one call; it does not close it, and it does not claim atomic multi-tab writes.
- If that race happens, the last writer wins once. The previous text is in `.backup` until the next autosave. The losing session's next write sees the change and stops (`stale`). The tests show the detection, not the race.
- Writes to several keys are not atomic either. Each step is read back, and the order keeps the original safe if the page dies in between:
  - the copy and its metadata go before the main save;
  - `.recovery` goes before the main save.
- `storage` events are not used. The guard does not depend on them.

### 6.5 Clients already published

A build that players already run cannot be patched retroactively. Today's build checks only the market it writes, not what is stored.

- **An old tab opened before the update** keeps its layout-8 market and autosaves it without looking at storage.
  - If a new tab migrated the market meanwhile, the old tab's next autosave writes layout 8 over layout 9. The layout-9 text moves to `.backup` and is gone after the old tab's next autosave.
  - Progress on layout 9 since then is lost. The market falls back to the old tab's coherent state, which predates the migration: an office bought on layout 9 is lost together with its payment, so that state's ledger stays whole and no refund is owed.
  - The next start of a layout-9 build migrates again: `.pre-layout9` keeps the first original, and `.recovery` the old tab's text.
- **An old build opened after the migration** refuses the layout-9 save on load and writes nothing. But its explicit new game (`reset`) removes it, and its import replaces it without keeping it in `.recovery`: old builds keep recovery only for a readable save. `.pre-layout9` stays.
- **One active runtime is a deployment matter (D/E).**
  - The service worker already waits until every window of the previous build has closed before the new one activates (`scripts/service-worker.js`, no `skipWaiting`). A second tab therefore gets the old build while an old one is open.
  - Paths that bypass this include a hard reload, browsers or modes without a service worker, and a deployment served without the worker.
  - **Recommendation for the update procedure:** release the guarded layout-8 build of C3 first, which changes nothing visible. Turn on the layout-9 opt-in only once that release has replaced the old one. Then every tab that can still be open runs the guard of §6.1.
  - Web Locks or `BroadcastChannel` can keep one active runtime among new builds, but old builds do not take part.

## 7. Rollback 9 → 8

`saves.rollbackLayout9(current?)` is only an explicit action: the recovery path back to the layout-8 build. Nothing calls it automatically. The layout-8 build can call it too, for a layout-9 market it cannot open.

1. **Save the open game.**
   - With `current` (the open game), it is saved through the guard of §6 and read back (`flushed: true`).
   - If that save is refused or fails and storage still holds what it held, the result is `{ outcome: 'unchanged', reason: 'flush' }`. The reason is `stale` instead if another session changed the market.
   - If the result of that save cannot be verified, the result is `{ outcome: 'uncertain', reason: 'flush' }` (§9).
   - Without `current` nothing is saved first (`flushed: false`).
2. **Check the session.** A locked session (`stale`, `replaced`, `uncertain`) returns `locked`. Storage must still hold what this session last read or wrote; otherwise it returns `stale` and locks itself.
3. **Check the market.** A stored market that is not a layout-9 AP4 save returns `not-layout9` and changes nothing.
4. **Roll back and validate.**
   - `rollbackToLayout8` clones the market. It refunds `officeAnnex.paid` into the balance if the annex was purchased (nothing for a grant), removes the annex record and repairs positions for layout 8.
   - `layout8RollbackProblems` checks every field as in §3b. The balance may differ by the refund only, and the per-holder ledger likewise.
   - The result must reload on layout 8 unchanged.
   - Otherwise it returns `invalid` with the problems; nothing is written.
5. **Keep the replaced market.** The layout-9 text goes to `.recovery` and is read back. If it is not there, the result is `storage`; the main save is untouched.
6. **Replace** (§9): writes are frozen first, then the layout-8 market is written and read back.
7. It returns `{ ok: true, refund, flushed }`. This SaveSystem then writes nothing more (`replaced`) until the game loads again.

**Once only.**

- The rolled-back save has no annex and is on layout 8.
- A second rollback from the same session is `locked`. After a reload, or from another session, it finds no layout-9 market and refunds nothing.
- If the player updates again, the market is migrated again. The first original stays in `.pre-layout9`; the rolled-back text goes to `.recovery`.
- A market with an accountant then gets the annex free, as every existing market with an accountant does. A later rollback refunds 0.
- The refund is paid once in total.

**Compatible.** The rolled-back save holds only fields a layout-8 save has: no `officeAnnex`, `layoutVersion` 8. The layout-8 build reads it back unchanged (`JSON.stringify` equal) and plays on with the refunded balance. Other progress and entitlements are equal (§3b).

## 8. Restoring the original

`saves.preLayout9Backup()` returns the copy's metadata and whether the copy is a usable original. That is the information for the warning: the copy holds the market at `meta.elapsed` with `meta.money`, and every bit of progress since the update is lost.

`saves.restorePreLayout9(confirmed, current?)`:

1. Without `confirmed === true` it returns `unconfirmed` and touches nothing. A locked session returns `locked`.
2. **The original must be valid.** The copy must:
   - exist (`missing`);
   - match its metadata in length and hash, with valid metadata (`damaged`);
   - be a valid AP4 **layout-8** save whose `elapsed` and `money` are the metadata's (`invalid-original`).

   The copy and its metadata are never changed.

3. **Save the open game** and check the session as in §7 steps 1–2 (`flush`, `stale`, `uncertain`).
4. **Keep the replaced market.** It goes to `.recovery` and is read back (`storage`); this is skipped if the main save already is the original.
5. **Replace** (§9): writes are frozen, the original is written byte-exact and read back.
6. It returns `{ ok: true, flushed }`. This SaveSystem then writes nothing more (`replaced`).

The next `load()` opens the original: a layout-8 build plays it; a layout-9 build migrates it again, keeping the same copy.

## 9. Safe failure or uncertain result

A rollback or restore replaces the main save in `replaceMain`:

1. The session locks itself (`replaced`) **before** the write, so no save of the open game can follow while the outcome is open.
2. It writes and reads back:
   - **Storage holds the new text:** done (`ok: true`); the lock `replaced` stays until the next load.
   - **The write threw and storage verifiably holds the old text:** `outcome: 'unchanged'`, `reason: 'storage'`. The lock is lifted again and the session saves on. `.recovery` may already hold the old text, which is harmless.
   - **Anything else** (the read-back throws, or reads something else): `outcome: 'uncertain'`. The session stays locked (`uncertain`) with the notice; only export works. The main save holds either the old or the new market. `.recovery` holds the replaced one, and `.pre-layout9` is untouched. Loading again shows which.

Every failure says which of the two it is:

| `outcome`   | Meaning                                                              | `reason`                                                                                                                 |
| ----------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `unchanged` | The main save is verifiably as before; nothing was replaced.         | `unconfirmed`, `locked`, `stale`, `flush`, `not-layout9`, `invalid`, `missing`, `damaged`, `invalid-original`, `storage` |
| `uncertain` | The main save may or may not have changed. The session stays locked. | `flush` (the open game's save), `storage` (the replacement)                                                              |

A repeated attempt after `uncertain` needs a new load. In the tests, the layout-8 build then finds the rolled-back market with exactly one refund, and a second rollback refunds nothing.

## 10. Interface for AP4G-D (runtime) and E (browser)

C3 provides the save side. The browser integration (ChatGPT, through the coordinator) wires it. It adds no player-facing text; it reuses the translated notice of §5.

**Read:**

- `saves.lock`, `saves.writable`, `saves.status`, `saves.lastError`, `saves.migration`;
- `saves.preLayout9Backup()` (warning), `saves.previousBackup()` (recovery copy);
- `saves.export(state)` (download).

**Before a rollback or restore:**

1. Stop the game loop, the autosave timer and the `pagehide` / `visibilitychange` saves. Keep them stopped until the result is handled. No other write may come between the save of the open game and the replacement.
2. Call `saves.rollbackLayout9(engine.state)` or `saves.restorePreLayout9(true, engine.state)`.
   - Pass the open game only when `saves.writable`. Otherwise it is not the stored market and cannot be saved, and the call returns `flush`.
   - A caller may then proceed without it, after telling the player that the open game is not kept.

**Results:**

- **`ok: true`.**
  - Reload or restart the runtime with a coherent engine and save mode for the stored market:
    - after a rollback, the layout-8 build;
    - after a restore, the layout-8 build, or the layout-9 build (which migrates again).
  - Show the refund (`refund`).
  - Say that the latest progress was saved first only if `flushed` is true.
  - Say that `.recovery` keeps only the last replaced market (no history), that export is available, and that the pre-update original stays unchanged.
- **`outcome: 'unchanged'`.**
  - Nothing was replaced, so resume the loop. Resume autosave only if `saves.writable`.
  - `flush`: the latest progress could not be saved. Do **not** claim it is kept; offer the export.
  - `stale` / `locked`: another tab or action changed the market; offer a reload.
  - `storage`, `invalid`, `not-layout9`, `missing`, `damaged`, `invalid-original`: the action is not possible as asked.
- **`outcome: 'uncertain'`.** Keep the game open and unsaved. Offer the export of the open game and the recovery copy, then reload to see what landed. Never retry automatically.

**Starting the layout-9 build:**

- `main.ts` adds `preLayout9Storage(localStorage, AP4_SAVE_KEY)` to the AP4 repository.
- It builds the SaveSystem with `{ layout: 9 }` together with the layout-9 engine.
- It handles `migration.status === 'blocked'` as §5 says (fail-closed, exportable, no writable fallback), after `load()` and after every refused save: the first layout-9 write can block too (§6.2).
- Every SaveSystem is loaded before its first `save()`; one that never loaded writes only into empty storage (§6.1).
- It keeps one active runtime per origin (§6.5).

**Texts still needed (D/E, none in C3):**

- the refund notice;
- the restore warning and confirmation;
- the note that only the last replaced market is kept;
- the note that the latest progress could not be saved.

## 11. Contract §4 requirements

| Requirement                                                                                    | Section    |
| ---------------------------------------------------------------------------------------------- | ---------- |
| Only layout 8 → 9, once, idempotent                                                            | §3         |
| Byte-exact copy once, separate metadata, verified, never overwritten                           | §3, §6.2   |
| Backup failure: original kept, no migrated write, unsaved state, export                        | §5, §6.2   |
| Equality of balances, stock, inventory, XP, career, security, upgrades, holders, departments   | §3b        |
| Free annex for accountant, vault money or carrying; no charge; paid amount kept for a purchase | §4         |
| Actors keep phases, targets, goods; safe repair                                                | §3a        |
| Old build refuses an unknown layout                                                            | §5         |
| Rollback 9 → 8, refund once of what was paid, none for a grant                                 | §7         |
| Restore only with confirmation, replaced state saved first                                     | §8         |
| No automatic rollback or storage clearing                                                      | §7, §8, §5 |

## 12. Verification

`tests/ap4gc-migration.test.ts`, 29 checks, all passing (about 35 s). The markets are AP3C fixtures imported into AP4 and played on layout 8, so they are real engine states:

- **holder market:**
  - piles, a bag of 999 on its way to the vault, a vault, a fleeing thief with 250;
  - `security.lost` 1,234 and `recovered` 567;
- **full-line market:** two minutes with no checkout; 18 shoppers queueing;
- **escorted thief with the police**;
- **office-ready market:** expansion 3, level 15, no accountant; for the rollback tests it buys the annex on layout 9.

The storage stand-in can:

- make a key's writes throw;
- after a write, make reads of that key throw or return an altered text;
- let a second SaveSystem on the same storage write in between (a second tab).

| Shown                                                                                                                                                                                                                           | Tests                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Migration once, byte-exact copy and metadata, idempotent                                                                                                                                                                        | "validates, copies…", "is idempotent…"                                                                                             |
| Equality, every holder, safe position repair                                                                                                                                                                                    | "keeps every holder…", "repairs positions safely…", "reports any change beyond the annex…" (11 kinds of change caught)             |
| Annex grant and purchase                                                                                                                                                                                                        | "grants the annex free only to eligible markets…"                                                                                  |
| Fail closed on validation or copy failure; damaged copy kept                                                                                                                                                                    | "blocks a migration that fails validation…", "blocks when the copy cannot be written or read back…", "keeps a damaged copy…"       |
| Old build refuses layout 9; other editions untouched; AP2 only by import                                                                                                                                                        | "the layout-8 build refuses…", "leaves other editions alone…", "copies a never-opened layout-8 original…"                          |
| **Write boundary:** copy removed, altered, metadata missing or invalid, copy write failing, recovery replaced or failing, all after the load                                                                                    | "checks the original copy again at the first layout-9 write", "keeps the replaced text as verified recovery…"                      |
| **Stale sessions:** layout-8 session after a migration; older layout-9 session after a rollback or restore; two sessions of one build; a session that never loaded                                                              | "an open layout-8 session cannot overwrite…", "an older layout-9 session cannot undo…", "two sessions of the same build…"          |
| **Failure before the write** (recovery write fails; main write throws, old text readable): `unchanged`, the session saves on                                                                                                    | "fails safely before the primary write…"                                                                                           |
| **Write, then read-back throws or is altered:** `uncertain`, locked, export works, recovery kept; a new load finds one refund                                                                                                   | "a write followed by a failed or altered read-back…"                                                                               |
| **Open game saved first** (`flushed`); refused save; unverifiable save; stale save                                                                                                                                              | "flushes the open game first…", "refuses a rollback or restore whose stored market changed…"                                       |
| **Repeated rollback:** same session `locked`, new session and re-migration refund nothing                                                                                                                                       | "refunds a purchased office once…", "a write followed by a failed or altered read-back…"                                           |
| **Restore:** confirmation; a layout-9 text with recomputed hash, a wrong balance in the metadata, missing metadata refused; uncertain write locked; copy unchanged                                                              | "restores the byte-exact original only on confirmation…", "restores only a valid layout-8 original matching its metadata…"         |
| **AP4G-E:** an autosave without `load()` over a stored market of the same layout, of layout 9 over layout 9, or of layout 9 over layout 8 writes nothing; empty storage, the confirmed import and the backup restore still work | "an autosave of a session that never loaded replaces no stored market…"                                                            |
| **AP4G-E:** a backup failure at the first layout-9 write (altered copy, copy write failing) gives `lock` `migration` and `migration.backup` `failed`; no retry after storage recovers; the next start migrates                  | "a backup failure at the first layout-9 write blocks the session visibly…"                                                         |
| Rollback writes only layout-8 fields; refuses an incomplete market                                                                                                                                                              | "writes only layout-8 fields…", "refuses a rollback that would not keep the market whole", "refunds nothing for a granted office…" |

**Do the tests depend on the guards?** Each of these was switched off once, and the tests failed:

- the stale check: 2 tests;
- the AP4G-E guards: run against the C3 code as merged, both AP4G-E tests fail;
- the freeze before the write and the `uncertain` lock: 5 tests.

Also: `tsc`, ESLint and `npm run build` pass. The full suite passes except the known Sorani presentation test (`tests/i18n.test.ts`, unchanged).

**Not shown yet** (integration, AP4G-E, contract §6):

- the migration, the guard and the recovery in a real browser with `localStorage` and two real tabs;
- the race of §6.4;
- the runtime pause, the reload and the notices (AP4G-D);
- the `main.ts` wiring and the update procedure of §6.5.

C3 does not claim a release gate passed: the contract asks for the migration and recovery to be demonstrated in the browser before any release.
