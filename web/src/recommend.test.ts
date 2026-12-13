import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { RECOMMEND_TEXT, recommendKorblo } from "./recommend";
import { RecommendRow } from "./ProfilePage";

describe("Korblo weiterempfehlen", () => {
  it("teilt genau den Text der Apps über das System", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn();
    expect(await recommendKorblo({ share, clipboard: { writeText } })).toBe("shared");
    expect(share).toHaveBeenCalledWith({ text: "Korblo: Supermarkt-Angebote vergleichen, Korb planen, gemeinsam Preise sammeln. https://korblo.de" });
    expect(writeText).not.toHaveBeenCalled();
  });

  it("kopiert ohne Teilen-Funktion in die Zwischenablage", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await recommendKorblo({ clipboard: { writeText } })).toBe("copied");
    expect(writeText).toHaveBeenCalledWith(RECOMMEND_TEXT);
  });

  it("kopiert, wenn Teilen scheitert, aber nicht nach Abbruch", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const denied = vi.fn().mockRejectedValue(Object.assign(new Error("nope"), { name: "NotAllowedError" }));
    expect(await recommendKorblo({ share: denied, clipboard: { writeText } })).toBe("copied");
    const aborted = vi.fn().mockRejectedValue(Object.assign(new Error("abort"), { name: "AbortError" }));
    writeText.mockClear();
    expect(await recommendKorblo({ share: aborted, clipboard: { writeText } })).toBe("cancelled");
    expect(writeText).not.toHaveBeenCalled();
    expect(await recommendKorblo({})).toBe("failed");
  });

  it("zeigt den Eintrag mit grünem Symbol", () => {
    const html = renderToStaticMarkup(createElement("ul", null, createElement(RecommendRow)));
    expect(html).toContain("Korblo weiterempfehlen");
    expect(html).toContain("var(--green)");
  });
});
