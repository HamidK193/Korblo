import { describe, expect, it } from "vitest";
import { createDelayedDelete } from "./delayedDelete";

function fakeTimers() {
  const queue = new Map<number, () => void>();
  let next = 1;
  return {
    timers: {
      set: (callback: () => void) => { const id = next++; queue.set(id, callback); return id; },
      clear: (handle: unknown) => { queue.delete(handle as number); }
    },
    fire: () => { const callbacks = [...queue.values()]; queue.clear(); callbacks.forEach((callback) => callback()); },
    count: () => queue.size
  };
}

describe("Löschen mit „Rückgängig“", () => {
  it("löscht erst nach Ablauf, nicht sofort", async () => {
    const clock = fakeTimers();
    const deleted: string[] = [];
    const shown: Array<string | null> = [];
    const deleter = createDelayedDelete<{ id: string }>(async (item) => { deleted.push(item.id); }, (item) => shown.push(item?.id ?? null), { timers: clock.timers });
    deleter.schedule({ id: "a" });
    expect(deleted).toEqual([]);
    expect(deleter.pending()?.id).toBe("a");
    clock.fire();
    await Promise.resolve();
    expect(deleted).toEqual(["a"]);
    expect(shown).toEqual(["a", null]);
  });

  it("Rückgängig verhindert das Löschen", () => {
    const clock = fakeTimers();
    const deleted: string[] = [];
    const deleter = createDelayedDelete<{ id: string }>(async (item) => { deleted.push(item.id); }, () => undefined, { timers: clock.timers });
    deleter.schedule({ id: "a" });
    expect(deleter.undo()?.id).toBe("a");
    expect(clock.count()).toBe(0);
    clock.fire();
    expect(deleted).toEqual([]);
  });

  it("zweites Löschen schreibt das erste sofort fest; flush schreibt beim Verlassen fest", async () => {
    const clock = fakeTimers();
    const deleted: string[] = [];
    const deleter = createDelayedDelete<{ id: string }>(async (item) => { deleted.push(item.id); }, () => undefined, { timers: clock.timers });
    deleter.schedule({ id: "a" });
    deleter.schedule({ id: "b" });
    expect(deleted).toEqual(["a"]);
    await deleter.flush();
    expect(deleted).toEqual(["a", "b"]);
    expect(deleter.pending()).toBeNull();
  });
});
