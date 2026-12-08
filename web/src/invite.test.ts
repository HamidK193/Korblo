import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Minimaler Browser-Ersatz: Adresse, Verlauf und Speicher.
function fakeWindow(href: string) {
  const store = new Map<string, string>();
  const win = {
    location: { href, origin: new URL(href).origin },
    history: { state: null, replaceState: vi.fn((_state: unknown, _title: string, url: URL) => { win.location.href = url.toString(); }) },
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key)
    }
  };
  return win;
}

describe("invite links", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("builds a link with ?einladung= (not ?code=, which belongs to sign-in)", async () => {
    vi.stubGlobal("window", fakeWindow("https://korblo.de/"));
    const { inviteLink } = await import("./invite");
    expect(inviteLink("ABCD2345")).toBe("https://korblo.de/app/?einladung=ABCD2345");
  });

  it("takes the code from the address, cleans the address and remembers the code", async () => {
    const win = fakeWindow("https://korblo.de/?einladung=abcd-2345&app=1");
    vi.stubGlobal("window", win);
    const { readPendingInvite, takeInviteFromUrl, clearPendingInvite } = await import("./invite");
    expect(takeInviteFromUrl()).toBe("ABCD2345");
    expect(win.location.href).toBe("https://korblo.de/?app=1");
    expect(readPendingInvite()).toBe("ABCD2345");
    clearPendingInvite();
    expect(readPendingInvite()).toBeNull();
  });

  it("ignores codes with the wrong length", async () => {
    vi.stubGlobal("window", fakeWindow("https://korblo.de/?einladung=ABC"));
    const { readPendingInvite, takeInviteFromUrl } = await import("./invite");
    expect(takeInviteFromUrl()).toBeNull();
    expect(readPendingInvite()).toBeNull();
  });
});
