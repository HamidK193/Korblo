import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import landing from "../index.html?raw";
import { PlusPage } from "./PlusPage";
import { NO_PLUS, type PlusStatus } from "./plus";

const noop = () => undefined;
const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

function renderPlus(status: PlusStatus, signedIn = true) {
  return renderToStaticMarkup(<PlusPage status={status} signedIn={signedIn} onBack={noop} onSignIn={noop} />);
}

describe("Korblo Plus im Web", () => {
  it("nennt auf der Startseite und in der Plus-Ansicht dieselben geplanten Tarife und Probebedingungen", () => {
    for (const markup of [landing, renderPlus(NO_PLUS, false)]) {
      const copy = text(markup);
      expect(copy).toContain("Geplante Tarife in Deutschland");
      expect(copy).toContain("0,99 € pro Monat");
      expect(copy).toContain("9,99 € pro Jahr");
      expect(copy).toContain("Für berechtigte Store-Konten sind die ersten 14 Tage kostenlos");
      expect(copy).toContain("kostenpflichtig und verlängert sich automatisch, sofern es nicht fristgerecht gekündigt wird");
      expect(copy).not.toContain("erstes Jahr");
    }
  });

  it("bietet Gästen den Kontoeinstieg ohne Tarifwahl oder Checkout an", () => {
    const markup = renderPlus(NO_PLUS, false);
    expect(text(markup)).toContain("Jetzt anmelden oder registrieren");
    expect(markup).not.toContain('role="radio"');
    expect(markup).not.toContain('type="submit"');
  });

  it("trennt kostenlose Konto-Freigaben von einem aktiven Abo", () => {
    const test = text(renderPlus({ active: true, source: "testphase", until: null }));
    expect(test).toContain("Testphase: Plus für alle");
    expect(test).toContain("Diese Freigabe ist kostenlos.");
    const grant = text(renderPlus({ active: true, source: "freigabe", until: new Date(2027, 3, 1).toISOString() }));
    expect(grant).toContain("Ohne Abo freigeschaltet, gültig bis 31.03.27.");
    expect(grant).toContain("Diese Freigabe ist kostenlos.");
    const subscription = text(renderPlus({ active: true, source: "abo", until: null }));
    expect(subscription).toContain("Abo aktiv");
    expect(subscription).not.toContain("Diese Freigabe ist kostenlos.");
    expect(subscription).not.toContain("Store-Abos geplant");
  });
});
