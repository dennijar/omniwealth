/**
 * Tiny cross-page UI action bus. Lets the global quick-action button navigate
 * to a page and still open its "add" sheet reliably (the pending action is
 * consumed by the target page on mount if the event fired before it mounted).
 */

export type UiAction = 'tx' | 'bank' | 'asset';

const EVENT_NAME = 'ow:ui-action';
let pending: UiAction | null = null;

export function requestUiAction(action: UiAction): void {
  pending = action;
  window.dispatchEvent(new CustomEvent<UiAction>(EVENT_NAME, { detail: action }));
}

export function consumePendingUiAction(): UiAction | null {
  const value = pending;
  pending = null;
  return value;
}

export function onUiAction(handler: (action: UiAction) => void): () => void {
  const listener = (event: Event) => {
    const action = (event as CustomEvent<UiAction>).detail;
    if (action) {
      pending = null;
      handler(action);
    }
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}
