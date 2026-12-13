// Löschen mit „Rückgängig“ (gleiche Regel auf allen Plattformen, 13.12.2026): Der Eintrag verschwindet sofort,
// gelöscht wird erst nach `delayMs`. Bis dahin holt `undo()` ihn zurück. Ein zweites Löschen schreibt das erste
// sofort fest; `flush()` schreibt beim Verlassen der Seite fest.
export const UNDO_DELAY_MS = 5_000;

type Timers = { set: (callback: () => void, ms: number) => unknown; clear: (handle: unknown) => void };

const browserTimers: Timers = {
  set: (callback, ms) => window.setTimeout(callback, ms),
  clear: (handle) => window.clearTimeout(handle as number)
};

export function createDelayedDelete<T extends { id: string }>(
  commit: (item: T) => Promise<void>,
  onChange: (pending: T | null) => void,
  { delayMs = UNDO_DELAY_MS, timers = browserTimers }: { delayMs?: number; timers?: Timers } = {}
) {
  let pending: T | null = null;
  let handle: unknown = null;

  function take() {
    const item = pending;
    if (handle !== null) timers.clear(handle);
    pending = null;
    handle = null;
    return item;
  }

  async function flush() {
    const item = take();
    if (!item) return;
    onChange(null);
    await commit(item);
  }

  return {
    pending: () => pending,
    schedule(item: T) {
      const previous = take();
      if (previous) void commit(previous);
      pending = item;
      handle = timers.set(() => void flush(), delayMs);
      onChange(item);
    },
    undo() {
      const item = take();
      if (item) onChange(null);
      return item;
    },
    flush
  };
}
