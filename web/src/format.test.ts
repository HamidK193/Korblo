import { describe, expect, it } from "vitest";
import { decodeEntities, formatPackageSize, formatUnitPrice, keepUnitsTogether, observationDate } from "./format";

describe("observation date at the price", () => {
  const now = new Date("2026-12-08T12:00:00");

  it("shows only the short date and keeps the full meaning for screen readers", () => {
    expect(observationDate("2026-12-03T12:00:00", now)).toEqual({
      short: "03.12.26",
      full: "03.12.2026",
      stale: false,
      label: "Beobachtet am 03.12.2026"
    });
  });

  it("marks observations older than 30 days as possibly outdated", () => {
    expect(observationDate("2026-11-01", now)).toMatchObject({
      short: "01.11.26",
      stale: true,
      label: "Beobachtet am 01.11.2026, möglicherweise veraltet"
    });
    expect(observationDate("2026-11-11", now)?.stale).toBe(false);
  });

  it("uses the Berlin day even when a late UTC observation is still on the previous day", () => {
    const timestamp = "2026-12-14T23:44:21.989565+00:00";
    const thirtyDaysLater = new Date("2027-01-13T23:44:21.989Z");
    expect(observationDate(timestamp, thirtyDaysLater)).toEqual({
      short: "15.12.26",
      full: "15.12.2026",
      stale: false,
      label: "Beobachtet am 15.12.2026"
    });
    expect(observationDate(timestamp, new Date(thirtyDaysLater.getTime() + 1))?.stale).toBe(true);
    expect(observationDate("2026-12-14", now)?.short).toBe("14.12.26");
  });

  it("reads plain dates as the local day and rejects invalid values", () => {
    expect(observationDate("2026-01-01", now)?.short).toBe("01.01.26");
    expect(observationDate("kein Datum", now)).toBeUndefined();
  });
});

describe("package sizes", () => {
  it.each([
    ["200g", "200 g"],
    ["200 g", "200 g"],
    ["1l", "1 l"],
    ["1,25l", "1,25 l"],
    ["1.25 l", "1,25 l"],
    ["500ml", "500 ml"],
    ["1000 ml", "1 l"],
    ["1000g", "1 kg"],
    ["1500 ml", "1,5 l"],
    ["4x120g", "4 × 120 g"],
    ["2 × 500 g", "2 × 500 g"],
    ["10 Stück", "10 Stück"],
    ["245 gram", "245 g"],
    ["750 Gramm", "750 g"],
    ["3er Pack", "3er Pack"],
    ["20 WL", "20 WL"],
    ["", ""]
  ])("formats %s as %s", (input, expected) => {
    // Zahl und Einheit hängen mit einem geschützten Leerzeichen zusammen.
    expect(formatPackageSize(input).replace(/\u00a0/g, " ")).toBe(expected);
  });

  it("never breaks between number and unit", () => {
    expect(formatPackageSize("150g")).toBe("150\u00a0g");
    expect(formatPackageSize("4x120g")).toBe("4\u00a0×\u00a0120\u00a0g");
    expect(formatUnitPrice(16.13, "kg")).toBe("16,13\u00a0€\u00a0/\u00a0kg");
    expect(keepUnitsTogether("Kartoffeln · 2,5 kg")).toBe("Kartoffeln\u00a0· 2,5\u00a0kg");
    expect(keepUnitsTogether("Milch 3,5 % · 1 l")).toBe("Milch 3,5 %\u00a0· 1\u00a0l");
  });
});

describe("HTML entities from imports", () => {
  it("decodes once and keeps plain ampersands", () => {
    expect(decodeEntities("Donuts &quot;the Simpsons&quot;")).toBe("Donuts \"the Simpsons\"");
    expect(decodeEntities("Ben &amp; Jerry&#39;s")).toBe("Ben & Jerry's");
    expect(decodeEntities("&amp;quot;")).toBe("&quot;");
    expect(decodeEntities("Fritz&Felix Paprika&chili")).toBe("Fritz&Felix Paprika&chili");
  });
});
