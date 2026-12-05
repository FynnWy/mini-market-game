const game = '#app, .game-dialog';
const textField =
  'textarea, input:not([type]), input:is([type="text"], [type="search"], [type="email"], [type="password"], [type="tel"], [type="url"], [type="number"])';

export function protectGameGestures(signal?: AbortSignal): void {
  const options = { signal, passive: false };
  const gameTarget = (target: EventTarget | null): Element | null => {
    const element =
      target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
    return element?.closest(game) ? element : null;
  };
  for (const name of ['selectstart', 'contextmenu', 'dragstart'] as const)
    document.addEventListener(
      name,
      (event) => {
        const element = gameTarget(event.target);
        if (!element) return;
        const editing =
          element.matches(textField) ||
          (element instanceof HTMLElement && element.isContentEditable);
        if (!editing) event.preventDefault();
      },
      options,
    );

  // Safari can deliver multi-touch gesture events to the document.
  for (const name of ['gesturestart', 'gesturechange'])
    document.addEventListener(
      name,
      (event) => {
        if (event.target === document || gameTarget(event.target)) event.preventDefault();
      },
      options,
    );
  document.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey && gameTarget(event.target)) event.preventDefault();
    },
    options,
  );
}
