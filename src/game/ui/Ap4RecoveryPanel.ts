import { getLanguage, t } from '../../i18n';
import {
  originalBackupDate,
  type Ap4RecoveryAction,
  type Ap4RecoveryResult,
  type Ap4Session,
} from '../Ap4Session';
import { confirmAction } from './ConfirmDialog';

function failure(reason: string | undefined): string {
  switch (reason) {
    case 'uncertain':
      return t(
        'The saved market could not be verified. Download your current market before reopening.',
      );
    case 'stale':
      return t(
        'Another session changed this market. Download your current market before reopening.',
      );
    case 'migration':
      return t('The layout update was blocked. The market is open with saving disabled.');
    case 'missing':
      return t('The original backup is missing.');
    case 'damaged':
    case 'invalid-original':
      return t('The original backup could not be verified.');
    case 'flush':
      return t('Your current progress could not be saved and verified. The change was stopped.');
    case 'layout9-required':
      return t(
        'This market uses Layout 9. Reopen it with the Layout 9 build, where you can return to Layout 8 or restore the original.',
      );
    case 'unreadable':
      return t(
        'The stored market could not be opened. If its file is available, download it before checking storage or restoring a known backup in a compatible build.',
      );
    default:
      return t('The change could not be completed. You can download your current market.');
  }
}

export function mountAp4RecoveryPanel(
  host: HTMLElement,
  view: { layout: number; build: string; session: Ap4Session },
  actions: {
    exportCurrent(): void;
    exportStored(text: string): void;
    exportRecovery(text: string): void;
    reviewChanged(open: boolean): void;
    perform(action: Ap4RecoveryAction): Ap4RecoveryResult;
  },
): () => void {
  const { session } = view;
  const exactAmount = (amount: number) => `$${amount.toLocaleString(getLanguage())}`;
  const section = document.createElement('section');
  section.className = 'backup-settings';
  section.id = 'ap4-recovery';
  const heading = document.createElement('h3');
  heading.textContent = t('Market layout and backup');
  const summary = document.createElement('p');
  summary.textContent = session.hasSessionMarket
    ? `${t('Current layout')} ${view.layout} · ${view.build}`
    : view.build;
  const message = document.createElement('p');
  message.id = 'ap4-recovery-status';
  message.setAttribute('role', 'status');
  const details = document.createElement('p');
  details.textContent = t('Only the last replaced market is kept as a recovery copy.');
  const buttons = document.createElement('div');
  buttons.className = 'backup-actions';
  const controls: HTMLButtonElement[] = [];

  const button = (id: string, label: string, handler: () => void, primary = false) => {
    const element = document.createElement('button');
    element.id = id;
    element.type = 'button';
    element.className = primary ? 'primary-button' : 'secondary-button';
    element.textContent = t(label);
    element.addEventListener('click', handler);
    buttons.append(element);
    return element;
  };
  if (session.hasSessionMarket)
    button('ap4-export', 'Download market from this session', actions.exportCurrent);
  const stored = button('ap4-export-stored', 'Download stored market file', () => {
    const current = session.storedText();
    if (current !== null) actions.exportStored(current);
    else {
      stored.hidden = true;
      message.textContent = t('The browser could not read the stored market file.');
    }
  });

  const recovery = button('ap4-export-recovery', 'Download local recovery file', () => {
    const previous = session.save.previousBackup();
    if (previous !== null) actions.exportRecovery(previous);
    else recovery.hidden = true;
  });

  const reopen = () => {
    if (!buttons.querySelector('#ap4-reopen'))
      button('ap4-reopen', 'Reopen market', () => location.reload(), true).focus();
  };
  const show = (result?: Ap4RecoveryResult) => {
    stored.hidden = session.writable || session.storedText() === null;
    recovery.hidden = session.writable || session.save.previousBackup() === null;
    if (!session.writable)
      controls.forEach((element) => {
        element.disabled = true;
      });
    if (result?.status === 'done') {
      message.textContent =
        result.refund !== undefined
          ? `${t('Layout 8 is ready.')} ${t('Office refund')} ${exactAmount(result.refund)}.`
          : t('The original market is ready.');
      if (result.flushed)
        message.append(` ${t('The current market was saved and verified before replacement.')}`);
      reopen();
    } else {
      const reason =
        result?.status === 'uncertain' ? 'uncertain' : (session.reason ?? result?.reason);
      message.textContent = reason ? failure(reason) : '';
      if (!session.writable) reopen();
    }
  };

  let busy = false;
  async function run(action: Ap4RecoveryAction, question: string) {
    if (busy) return;
    if (!session.writable) {
      show();
      return;
    }
    busy = true;
    controls.forEach((element) => {
      element.disabled = true;
    });
    actions.reviewChanged(true);
    let confirmed: boolean;
    try {
      confirmed = await confirmAction(question);
    } finally {
      actions.reviewChanged(false);
    }
    if (confirmed) {
      const result = actions.perform(action);
      if (result.status === 'done' && action === 'upgrade') {
        location.reload();
        return;
      }
      show(result);
    }
    if (session.writable) {
      busy = false;
      controls.forEach((element) => {
        element.disabled = false;
      });
    }
  }

  section.append(heading, summary);
  const backup = session.save.preLayout9Backup();
  let original = '';
  const createdAt = backup?.meta && originalBackupDate(backup.meta.createdAt);
  if (backup?.meta && backup.intact && createdAt) {
    const date = new Intl.DateTimeFormat(getLanguage(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(createdAt);
    original = `${date} · ${exactAmount(backup.meta.money)}`;
    const info = document.createElement('p');
    info.textContent = `${t('Original backup')} · ${original}`;
    section.append(info);
  } else if (backup) {
    const info = document.createElement('p');
    info.textContent = failure('damaged');
    section.append(info);
  }

  if (session.writable) {
    if (view.layout === 8 && session.layout9Build)
      controls.push(
        button('ap4-upgrade', 'Upgrade to Layout 9', () => {
          void run('upgrade', t('Update your market to Layout 9?'));
        }),
      );
    if (view.layout === 9)
      controls.push(
        button('ap4-rollback', 'Return to Layout 8', () => {
          void run(
            'rollback',
            t('Return to Layout 8? The game must verify the current market before replacing it.'),
          );
        }),
      );
    if (backup || view.layout === 9)
      controls.push(
        button('ap4-restore', 'Restore the original', () => {
          void run(
            'restore',
            `${t('Restoring the original removes progress made since that backup. Continue?')} ${original}`,
          );
        }),
      );
  }
  section.append(details, buttons, message);
  show(session.result);
  host.append(section);
  return () => show(session.result);
}
