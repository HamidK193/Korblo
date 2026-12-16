import { describe, expect, it } from "vitest";
import { dailyMinima, type HistoryObservation } from "./priceHistory";

const now = new Date("2026-12-16T10:00:00Z");
function observation(observed_at: string, price: number | string, overrides: Partial<HistoryObservation> = {}): HistoryObservation {
  return { observed_at, price, offer_type: null, requires_app: null, is_personalized: null, ...overrides };
}

describe("Tagesbestpreise", () => {
  it("vergleicht öffentliche Beobachtungen eines deutschen Kalendertags", () => {
    expect(dailyMinima([
      observation("2026-12-15T21:59:00Z", 2.99),
      observation("2026-12-15T23:15:00Z", "2.49", { offer_type: "sale" }),
      observation("2026-12-16T07:00:00Z", 3.49),
      observation("2026-12-16T07:00:00Z", 1.49, { offer_type: "app_discount" }),
      observation("2026-12-16T07:00:00Z", 1.39, { requires_app: true }),
      observation("2026-12-16T07:00:00Z", 1.29, { is_personalized: true }),
    ], now)).toEqual([
      { day: "2026-12-15", price: 2.99 },
      { day: "2026-12-16", price: 2.49 },
    ]);
  });

  it("verwirft ungültige Preise und Beobachtungen außerhalb der acht Wochen", () => {
    expect(dailyMinima([
      observation("2026-10-21T09:59:59Z", 0.79),
      observation("2026-10-21T10:00:00Z", 1.69),
      observation("2026-12-16T10:00:01Z", 0.89),
      observation("2026-12-16T08:00:00Z", "ungültig"),
      observation("2026-12-16T08:00:00Z", -1.49),
      observation("kein Datum", 1.49),
    ], now)).toEqual([{ day: "2026-10-21", price: 1.69 }]);
  });
});
