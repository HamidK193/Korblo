import { afterEach, describe, expect, it, vi } from "vitest";
import { messages, translator } from "./messages";
import { LANGUAGE_KEY, readLanguageChoice, resolveLanguage, saveLanguageChoice } from "./preferences";

afterEach(() => vi.unstubAllGlobals());

describe("Web language", () => {
  it("uses the first supported browser language and falls back to German", () => {
    expect(resolveLanguage("system", ["fr-FR", "tr-TR", "en-GB"])).toBe("tr");
    expect(resolveLanguage("system", ["es", "ru", "en-US"])).toBe("en");
    expect(resolveLanguage("system", ["it", "fr"])).toBe("de");
    expect(resolveLanguage("en", ["tr"])).toBe("en");
  });

  it("persists an explicit choice and restores automatic language selection", () => {
    const storage = new Map<string, string>([[LANGUAGE_KEY, "unknown"]]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key)
    });
    expect(readLanguageChoice()).toBe("system");
    saveLanguageChoice("tr");
    expect(readLanguageChoice()).toBe("tr");
    saveLanguageChoice("system");
    expect(readLanguageChoice()).toBe("system");
    expect(storage.has(LANGUAGE_KEY)).toBe(false);
  });

  it("retains names and date strings exactly where inserted", () => {
    expect(translator("tr")("plus.status.until", { status: "Plus", date: "03.12.26" })).toContain("03.12.26");
    expect(translator("en")("auth.code.sent", { count: 6, email: "örnek@example.test" })).toContain("örnek@example.test");
  });

  it("has a nonempty message and the same placeholders in all three languages", () => {
    for (const [key, values] of Object.entries(messages)) {
      const variables = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
      expect(values, key).toHaveLength(3);
      for (const value of values) {
        expect(value.trim()).not.toBe("");
        expect(variables(value), key).toEqual(variables(values[0]));
      }
    }
  });
});
