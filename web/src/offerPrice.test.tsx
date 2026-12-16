import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PriceObservation } from "./data";
import { OfferPrice } from "./ui";

const observation: PriceObservation = {
  id: "price",
  retailer: "Netto",
  storeLocation: "Deutschland",
  price: 1.99,
  observedAt: "2026-12-15",
  source: "Test",
  sourceDetail: "Test",
  confidence: 1,
};

describe("Angebotspreis", () => {
  it("zeigt den Streichpreis und den bezifferbaren Rabatt", () => {
    const html = renderToStaticMarkup(<OfferPrice price={{ ...observation, regularPrice: 2.69 }} />);
    expect(html).toContain("<del>");
    expect(html).toContain("−26 %");
    expect(html).not.toContain("Angebot");
  });

  it.each(["sale", "app_discount"] as const)("kennzeichnet %s auch ohne Vergleichspreis", (offerType) => {
    const html = renderToStaticMarkup(<OfferPrice price={{ ...observation, offerType }} />);
    expect(html).toContain(">Angebot<");
    expect(html).not.toContain("%");
    expect(html).not.toContain("<del>");
  });

  it("lässt einen gewöhnlichen Preis ohne Angebotsmarkierung", () => {
    const html = renderToStaticMarkup(<OfferPrice price={{ ...observation, offerType: "regular" }} tone="ink" />);
    expect(html).toContain("price-ink");
    expect(html).not.toContain("price-with-offer");
    expect(html).not.toContain("offer-badge");
  });
});
