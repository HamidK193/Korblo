import { describe, expect, it } from "vitest";
import { formatPackageSize, observationDate } from "./format";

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
    ["3er Pack", "3er Pack"],
    ["20 WL", "20 WL"],
    ["", ""]
  ])("formats %s as %s", (input, expected) => {
    expect(formatPackageSize(input)).toBe(expected);
  });
});
