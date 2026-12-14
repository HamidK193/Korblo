import { afterEach, describe, expect, it } from "vitest";
import { hasPendingImage, imageState, preloadImages, setImageLoader, withLoadedImage } from "./imageReady";

afterEach(() => setImageLoader(null));

describe("Startseite: Karte erst mit geladenem Bild", () => {
  it("zeigt nur geladene Bilder, kaputte fallen weg, langsame warten", () => {
    const pending = new Map<string, (ok: boolean) => void>();
    let calls = 0;
    setImageLoader((url, done) => { calls += 1; pending.set(url, done); });
    const items = ["schnell", "kaputt", "langsam"].map((id) => ({ id, url: `https://example.org/${id}.webp` }));
    preloadImages(items.map((item) => item.url));
    preloadImages(items.map((item) => item.url));
    expect(calls).toBe(3); // jede Adresse nur einmal
    expect(withLoadedImage(items, (item) => item.url, 12)).toEqual([]);

    pending.get(items[0].url)!(true);
    pending.get(items[1].url)!(false);
    expect(imageState(items[1].url)).toBe("failed");
    expect(withLoadedImage(items, (item) => item.url, 12).map((item) => item.id)).toEqual(["schnell"]);

    pending.get(items[2].url)!(true);
    expect(withLoadedImage(items, (item) => item.url, 12).map((item) => item.id)).toEqual(["schnell", "langsam"]);
    expect(withLoadedImage(items, (item) => item.url, 1)).toHaveLength(1);
  });

  it("ohne Adresse keine Karte", () => {
    expect(withLoadedImage([{ url: undefined }], (item) => item.url, 12)).toEqual([]);
  });
});

describe("Reihe wächst nur am Ende (kein CLS)", () => {
  it("stoppt beim ersten Bild, das noch lädt, und wartet, solange Bilder offen sind", () => {
    const pending = new Map<string, (ok: boolean) => void>();
    setImageLoader((url, done) => { pending.set(url, done); });
    const items = ["a", "b", "c"].map((id) => ({ id, url: `https://example.org/${id}.webp` }));
    preloadImages(items.map((item) => item.url));
    pending.get(items[1].url)!(true);
    expect(withLoadedImage(items, (item) => item.url, 12)).toEqual([]);
    expect(hasPendingImage(items, (item) => item.url)).toBe(true);
    pending.get(items[0].url)!(false);
    expect(withLoadedImage(items, (item) => item.url, 12).map((item) => item.id)).toEqual(["b"]);
    pending.get(items[2].url)!(false);
    expect(withLoadedImage(items, (item) => item.url, 12).map((item) => item.id)).toEqual(["b"]);
    pending.get(items[1].url);
    expect(hasPendingImage([items[0], items[2]], (item) => item.url)).toBe(false);
  });
});

describe("preloadImages: Warteschlange", () => {
  it("lädt höchstens 4 gleichzeitig, dringende zuerst", () => {
    const started: string[] = [];
    const finish = new Map<string, (ok: boolean) => void>();
    setImageLoader((url, done) => { started.push(url); finish.set(url, done); });
    preloadImages(["a", "b", "c", "d", "e", "f"]);
    expect(started).toEqual(["a", "b", "c", "d"]);
    preloadImages(["f", "x"], { first: true });
    finish.get("a")!(true);
    finish.get("b")!(true);
    expect(started.slice(4)).toEqual(["f", "x"]);
    expect(imageState("a")).toBe("loaded");
    setImageLoader(null);
  });
});
