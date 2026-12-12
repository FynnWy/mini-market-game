import {
  AP4_SAVE_KEY,
  SaveSystem,
  saveMatchesEconomy,
  type Ap4SaveLayout,
} from './systems/SaveSystem';
import { preLayout9Storage } from './systems/Layout9Migration';
import type { GameState, SaveRepository } from './types';

type WriteResult = 'written' | 'unchanged' | 'uncertain';

const UPGRADE_INTENT = `${AP4_SAVE_KEY}.upgrade-once`;

export type Ap4RecoveryAction = 'upgrade' | 'rollback' | 'restore';
export type Ap4RecoveryResult =
  | { status: 'done'; refund?: number; flushed: boolean }
  | { status: 'unchanged' | 'protected' | 'uncertain'; reason: string };

export function originalBackupDate(createdAt: string): Date | null {
  const date = new Date(createdAt);
  return Number.isFinite(date.getTime()) && date.toISOString() === createdAt ? date : null;
}

export function marketSnapshot(engine: { snapshot(): GameState }): GameState {
  const snapshot = engine.snapshot();
  delete snapshot.features;
  return snapshot;
}

/** One initialized C3 writer per page. The primary key is shared by the two AP4 builds. */
export class Ap4Session {
  readonly save: SaveSystem;
  readonly initial: GameState;
  readonly hasSessionMarket: boolean;
  private bridgeNeedsLayout9 = false;
  private baseline?: string;
  private busy = false;
  private protectedResult?: Ap4RecoveryResult;
  private expected: string | null = null;

  constructor(
    private readonly repository: SaveRepository,
    readonly layout9Build: boolean,
  ) {
    const repo: SaveRepository = {
      ...repository,
      ...preLayout9Storage(
        {
          getItem: (key) => localStorage.getItem(key),
          setItem: (key, value) => localStorage.setItem(key, value),
        },
        AP4_SAVE_KEY,
      ),
      write: (text) => {
        repository.write(text);
        this.expected = text;
      },
      clear: () => {
        repository.clear();
        this.expected = null;
      },
    };
    let layout: Ap4SaveLayout = 8;
    let read: () => string | null;
    const intent = this.takeIntent();
    try {
      const current = repo.read();
      this.expected = current;
      if (current === '') throw new SyntaxError('Empty AP4 save');
      if (current === null) {
        if (layout9Build) layout = 9;
      } else {
        try {
          const raw: unknown = JSON.parse(current);
          const storedLayout9 = saveMatchesEconomy(raw, 'ap4', 9);
          this.bridgeNeedsLayout9 = !layout9Build && storedLayout9;
          if (
            layout9Build &&
            (storedLayout9 || (intent === current && saveMatchesEconomy(raw, 'ap4', 8)))
          )
            layout = 9;
        } catch {
          // SaveSystem reports the invalid document and protects the key.
        }
      }
      // Mode selection and C3's load see the same primary, even when a different tab writes.
      read = () => current;
    } catch (error) {
      read = () => {
        throw error;
      };
    }
    let loading = true;
    const save = new SaveSystem({ ...repo, read: () => (loading ? read() : repo.read()) }, 'ap4', {
      layout,
    });
    this.initial = save.load();
    loading = false;
    this.save = save;
    this.hasSessionMarket = save.lock !== 'unreadable';
    if (save.migration?.status === 'migrated') {
      // C3 rechecks the backup and the primary before the first Layout 9 write.
      const snapshot = { ...this.initial };
      delete snapshot.features;
      const written = this.commitVerified(snapshot);
      if (written !== 'written' && save.lock === null)
        this.protectedResult =
          written === 'uncertain'
            ? { status: 'uncertain', reason: 'storage' }
            : { status: 'protected', reason: 'migration' };
    }
  }

  private takeIntent(): string | null {
    try {
      const intent = sessionStorage.getItem(UPGRADE_INTENT);
      if (intent !== null) sessionStorage.removeItem(UPGRADE_INTENT);
      return this.layout9Build ? intent : null;
    } catch {
      return null;
    }
  }

  get writable(): boolean {
    return this.save.writable && !this.busy && !this.protectedResult;
  }

  get result(): Ap4RecoveryResult | undefined {
    return this.protectedResult;
  }

  get reason(): string | undefined {
    if (this.save.lock === 'unreadable' && this.bridgeNeedsLayout9) return 'layout9-required';
    return this.protectedResult?.status === 'uncertain'
      ? 'uncertain'
      : this.protectedResult && 'reason' in this.protectedResult
        ? this.protectedResult.reason
        : (this.save.lock ?? undefined);
  }

  storedText(): string | null {
    try {
      return this.repository.read();
    } catch {
      return null;
    }
  }

  /** Used for immediate UI feedback. C3 still checks the primary at every write boundary. */
  onStorage(event: StorageEvent): boolean {
    if ((event.key !== AP4_SAVE_KEY && event.key !== null) || !this.writable) return false;
    try {
      if (event.storageArea !== localStorage || this.repository.read() === this.expected)
        return false;
    } catch {
      return false;
    }
    this.protectedResult = { status: 'protected', reason: 'stale' };
    return true;
  }

  remember(snapshot: GameState): void {
    this.baseline = JSON.stringify(snapshot);
  }

  persist(snapshot: GameState): boolean {
    if (!this.writable || !this.finishWrite(this.commitVerified(snapshot))) return false;
    this.remember(snapshot);
    return true;
  }

  restore(text: string, current?: GameState): boolean {
    if (!this.writable) return false;
    // The existing restore keeps the primary it replaces as the last recovery copy.
    if (current && !this.persist(current)) return false;
    return this.finishWrite(this.checkedWrite(() => this.save.restore(text)));
  }

  reset(): boolean {
    return this.writable && this.finishWrite(this.checkedWrite(() => this.save.reset()));
  }

  private finishWrite(result: WriteResult): boolean {
    if (result === 'uncertain' && this.save.lock === null)
      this.protectedResult = { status: 'uncertain', reason: 'storage' };
    return result === 'written';
  }

  private commitVerified(snapshot: GameState): WriteResult {
    return this.checkedWrite(() => this.save.save(snapshot));
  }

  /** Detect a write that threw after changing the primary, or could not be read back. */
  private checkedWrite(write: () => boolean): WriteResult {
    let before: string | null;
    try {
      before = this.repository.read();
    } catch {
      return 'unchanged';
    }
    const saved = write();
    try {
      const current = this.repository.read();
      if (saved && current === this.expected) return 'written';
      if (!saved && current === before) return 'unchanged';
    } catch {
      // The write result cannot be established.
    }
    return 'uncertain';
  }

  /** All recovery requests are synchronous and run with the game and ordinary writers paused. */
  perform(action: Ap4RecoveryAction, snapshot: GameState): Ap4RecoveryResult {
    if (!this.writable)
      return this.protectedResult ?? { status: 'protected', reason: this.save.lock ?? 'storage' };
    this.busy = true;
    try {
      const result = action === 'upgrade' ? this.upgrade(snapshot) : this.replace(action, snapshot);
      // A completed replacement and an uncertain result both require a new, explicit page load.
      if (result.status !== 'unchanged') this.protectedResult = result;
      return result;
    } catch {
      return (this.protectedResult = { status: 'uncertain', reason: 'storage' });
    } finally {
      this.busy = false;
    }
  }

  private upgrade(snapshot: GameState): Ap4RecoveryResult {
    if (!this.layout9Build || this.save.layout !== 8)
      return { status: 'unchanged', reason: 'invalid' };
    let flushed = false;
    // Leave the stored bytes intact when the open market has not changed since loading/saving.
    if (JSON.stringify(snapshot) !== this.baseline || this.expected === null) {
      const written = this.commitVerified(snapshot);
      if (written === 'uncertain') return { status: 'uncertain', reason: 'flush' };
      if (written === 'unchanged') return this.refused('flush');
      flushed = true;
    }
    const current = this.repository.read();
    if (current === null || current !== this.expected)
      return { status: 'protected', reason: 'stale' };
    try {
      // A single, tab-local consent for these exact bytes. Startup consumes it before C3 loads.
      sessionStorage.setItem(UPGRADE_INTENT, current);
    } catch {
      return { status: 'unchanged', reason: 'storage' };
    }
    return { status: 'done', flushed };
  }

  private replace(action: 'rollback' | 'restore', snapshot: GameState): Ap4RecoveryResult {
    if (action === 'restore') {
      // C3 verifies the contents of the copy. A damaged timestamp must also be
      // refused so the warning always describes a dated original.
      const meta = this.save.preLayout9Backup()?.meta;
      if (meta && !originalBackupDate(meta.createdAt)) return this.refused('damaged');
    }
    const result =
      action === 'rollback'
        ? this.save.rollbackLayout9(snapshot)
        : this.save.restorePreLayout9(true, snapshot);
    if (!result.ok)
      return result.outcome === 'uncertain'
        ? { status: 'uncertain', reason: result.reason }
        : this.refused(result.reason);
    return {
      status: 'done',
      flushed: result.flushed,
      ...('refund' in result && typeof result.refund === 'number' ? { refund: result.refund } : {}),
    };
  }

  private refused(reason: string): Ap4RecoveryResult {
    return {
      status: this.save.writable ? 'unchanged' : 'protected',
      reason: this.save.lock ?? reason,
    };
  }
}
