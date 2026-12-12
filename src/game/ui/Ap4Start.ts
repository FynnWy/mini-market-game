import { html, t } from '../../i18n';
import { formatLedger } from '../data/currency';
import { upgradeById } from '../data/upgrades';
import type { SaveSystem } from '../systems/SaveSystem';
import type { GameState } from '../types';

export function ap4CopySummary(state: GameState): string {
  const conversion = state.supply?.conversion;
  if (!conversion) return '';
  const levels = conversion.levels.map(
    ({ id, from, to, amount }) =>
      `<li>${upgradeById(id).name} · ${from} → ${to} · ${formatLedger(amount)}</li>`,
  );
  return `<p><strong>Credit for retired upgrades</strong> · ${formatLedger(conversion.credit)}</p>
    <p>The credit is reconstructed from upgrade prices. Your AP2 market stays intact.</p>
    ${levels.length ? `<details open><summary>Retired upgrade levels</summary><ul>${levels.join('')}</ul></details>` : '<p>No upgrade levels were retired.</p>'}`;
}

/** Opening the dialog does not write either market. Commit the selected copy only on confirmation. */
export function startAp4Market(
  host: HTMLElement,
  save: SaveSystem,
  fresh: GameState,
  readAp2: () => string | null,
  verified?: {
    writable: boolean;
    persist(state: GameState): boolean;
    restore(text: string): boolean;
  },
): Promise<GameState> {
  const dialog = document.createElement('dialog');
  dialog.className = 'game-dialog';
  dialog.innerHTML = html(`
    <div class="dialog-heading"><h2>Start your AP4 market</h2></div>
    <p>Open a new supermarket or continue from a copy of an AP2 market.</p>
    <div class="backup-actions">
      <button id="ap4-new" class="primary-button">Start a new supermarket</button>
      <button id="ap4-copy" class="secondary-button" hidden>Copy my AP2 market</button>
      <label class="secondary-button backup-picker">Choose AP2 backup<input id="ap4-file" type="file" accept=".json,application/json"></label>
    </div>
    <section id="ap4-copy-review"></section><p id="ap4-start-status" role="status"></p>`);
  host.replaceChildren(dialog);
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  const copy = dialog.querySelector<HTMLButtonElement>('#ap4-copy')!;
  const review = dialog.querySelector<HTMLElement>('#ap4-copy-review')!;
  const status = dialog.querySelector<HTMLElement>('#ap4-start-status')!;
  let local: string | null = null;
  try {
    local = readAp2();
    copy.hidden = !local || !save.copiesAp2(local) || !save.previewImport(local).supply?.conversion;
  } catch {
    // A missing or unreadable local save does not prevent a new market or a file import.
  }
  dialog.showModal();
  return new Promise((resolve) => {
    const finish = (state: GameState) => {
      dialog.close();
      dialog.remove();
      resolve(state);
    };
    const showCopy = (text: string, fromDevice: boolean) => {
      status.textContent = '';
      review.replaceChildren();
      try {
        if (!save.copiesAp2(text)) throw new Error('Choose a valid AP2 backup.');
        const state = save.previewImport(text);
        if (!state.supply?.conversion) throw new Error('Choose a valid AP2 backup.');
        review.innerHTML = html(`${ap4CopySummary(state)}
          <div class="dialog-actions">
            <button id="ap4-confirm-copy" class="primary-button">Confirm AP2 copy</button>
            <button id="ap4-cancel-copy" class="secondary-button">Cancel</button>
          </div>`);
        review.querySelector('#ap4-cancel-copy')!.addEventListener('click', () => {
          review.replaceChildren();
          (fromDevice ? copy : dialog.querySelector<HTMLInputElement>('#ap4-file')!)?.focus();
        });
        const confirm = review.querySelector<HTMLButtonElement>('#ap4-confirm-copy')!;
        confirm.addEventListener('click', () => {
          if (verified) {
            if (verified.restore(text)) return finish(state);
            if (!verified.writable) return finish(fresh);
          } else if (fromDevice) {
            const market = save.importFrom({ read: () => text });
            if (market) return finish(market);
          } else if (save.restore(text)) {
            return finish(save.load());
          }
          status.textContent = t('The AP2 copy could not be saved.');
        });
        confirm.focus();
      } catch {
        status.textContent = t('Choose a valid AP2 backup.');
      }
    };
    let selection = 0;
    copy.addEventListener('click', () => {
      selection++;
      if (local) showCopy(local, true);
    });
    dialog.querySelector('#ap4-new')!.addEventListener('click', () => {
      if (!verified) {
        save.save(fresh);
        return finish(fresh);
      }
      if (verified.persist(fresh) || !verified.writable) return finish(fresh);
      status.textContent = t(
        'Storage is unavailable. Your current game is still open; download a backup before closing it.',
      );
    });
    dialog
      .querySelector<HTMLInputElement>('#ap4-file')!
      .addEventListener('change', async (event) => {
        const field = event.currentTarget as HTMLInputElement;
        const file = field.files?.[0];
        field.value = '';
        const attempt = ++selection;
        review.replaceChildren();
        if (!file) return;
        try {
          if (file.size > 2_000_000) throw new Error();
          const text = await file.text();
          if (attempt === selection && dialog.open) showCopy(text, false);
        } catch {
          if (attempt === selection)
            status.textContent = t('Choose a valid AP2 backup under 2 MB.');
        }
      });
  });
}
