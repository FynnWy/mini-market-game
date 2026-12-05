import { t } from './i18n';

export function registerOfflineGame(status: HTMLElement): void {
  if (!import.meta.env.PROD) return;
  status.hidden = false;
  const report = (state: 'preparing' | 'ready' | 'unavailable') => {
    status.dataset.offline = state;
    status.textContent = t(
      {
        preparing: 'Preparing offline play…',
        ready: 'Ready for offline play',
        unavailable: 'Offline setup incomplete. Reopen online.',
      }[state],
    );
  };
  if (!('serviceWorker' in navigator)) {
    report('unavailable');
    return;
  }

  const workers = navigator.serviceWorker;
  let timeout: number | undefined;
  let pendingCheck: MessagePort | undefined;
  let attempt = 0;
  const check = () => {
    const controller = workers.controller;
    if (!controller) return;
    window.clearTimeout(timeout);
    pendingCheck?.close();
    const { port1, port2 } = new MessageChannel();
    pendingCheck = port1;
    port1.onmessage = (event: MessageEvent<boolean>) => {
      window.clearTimeout(timeout);
      port1.close();
      report(event.data ? 'ready' : 'unavailable');
    };
    timeout = window.setTimeout(() => {
      port1.close();
      report('unavailable');
    }, 15_000);
    controller.postMessage('market-offline-status', [port2]);
  };

  const install = async () => {
    const currentAttempt = ++attempt;
    try {
      report('preparing');
      const base = new URL(import.meta.env.BASE_URL, document.baseURI);
      const registration = await workers.register(new URL('sw.js', base), {
        scope: base.pathname,
        updateViaCache: 'none',
      });
      if (currentAttempt !== attempt) return;
      if (workers.controller) {
        check();
        return;
      }
      const watch = (worker: ServiceWorker | null) => {
        worker?.addEventListener('statechange', () => {
          if (currentAttempt === attempt && worker.state === 'redundant' && !workers.controller)
            report('unavailable');
        });
      };
      watch(registration.installing);
      registration.addEventListener('updatefound', () => watch(registration.installing), {
        once: true,
      });
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => report('unavailable'), 60_000);
    } catch {
      if (currentAttempt === attempt) report('unavailable');
    }
  };

  workers.addEventListener('controllerchange', check);
  window.addEventListener('online', () => {
    if (workers.controller) check();
    else void install();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) check();
  });
  void install();
}
