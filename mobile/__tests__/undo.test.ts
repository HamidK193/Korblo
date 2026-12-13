import { act, renderHook } from '@testing-library/react-native';

import { commitUndo, offerUndo, undoNow, UNDO_MS, useUndoOffer } from '@/lib/undo';

// „Rückgängig“ (Regel 13.12.2026): sofort weg, festgeschrieben nach 5 s, beim nächsten Löschen oder im Hintergrund.
describe('undo', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    commitUndo();
    jest.useRealTimers();
  });

  test('commit runs after 5 seconds, undo instead cancels it', async () => {
    const commit = jest.fn();
    const undo = jest.fn();
    const { result } = await renderHook(() => useUndoOffer());
    await act(async () => offerUndo({ text: 'Preisalarm gelöscht', undo, commit }));
    expect(result.current?.text).toBe('Preisalarm gelöscht');
    await act(async () => jest.advanceTimersByTime(UNDO_MS - 1));
    expect(commit).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(commit).toHaveBeenCalledTimes(1);
    expect(result.current).toBeUndefined();

    const second = jest.fn();
    await act(async () => offerUndo({ text: 'Preisalarm gelöscht', undo, commit: second }));
    await act(async () => undoNow());
    expect(undo).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(UNDO_MS));
    expect(second).not.toHaveBeenCalled();
  });

  test('a new offer commits the previous one at once', async () => {
    const first = jest.fn();
    await act(async () => offerUndo({ text: 'A', undo: jest.fn(), commit: first }));
    await act(async () => offerUndo({ text: 'B', undo: jest.fn() }));
    expect(first).toHaveBeenCalledTimes(1);
  });
});
