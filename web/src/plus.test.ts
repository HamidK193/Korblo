import { describe, expect, it } from "vitest";
import { NO_PLUS, parsePlusStatus, plusStatusText, plusUntilText } from "./plus";

const NOW = Date.parse("2026-12-08T12:00:00Z");

describe("Korblo Plus status", () => {
  it("reads an unlimited grant", () => {
    expect(parsePlusStatus({ active: true, source: "freigabe", until: null }, NOW)).toEqual({ active: true, source: "freigabe", until: null });
  });

  it("treats missing, inactive and expired answers as free", () => {
    expect(parsePlusStatus(null, NOW)).toEqual(NO_PLUS);
    expect(parsePlusStatus({ active: false }, NOW)).toEqual(NO_PLUS);
    expect(parsePlusStatus({ active: true, until: "2026-12-01T00:00:00Z" }, NOW)).toEqual(NO_PLUS);
  });

  it("shows the last valid day and a short status sentence", () => {
    const until = new Date(2027, 0, 1).toISOString();
    expect(plusUntilText(until)).toBe("31.12.26");
    expect(plusStatusText({ active: true, source: "freigabe", until })).toBe("Ohne Abo freigeschaltet, gültig bis 31.12.26.");
    expect(plusStatusText({ active: true, source: "abo", until: null })).toBe("Abo aktiv, unbefristet.");
    expect(plusStatusText({ active: true, source: "testphase", until: null })).toBe("Testphase: Plus für alle, bis auf Weiteres.");
    expect(parsePlusStatus({ active: true, source: "testphase", until: null }, NOW)).toEqual({ active: true, source: "testphase", until: null });
    expect(plusStatusText(NO_PLUS)).toBe("Du nutzt Korblo kostenlos.");
  });
});
