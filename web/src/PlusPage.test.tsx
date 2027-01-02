import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import landing from "../index.html?raw";
import { PlusPage } from "./PlusPage";
import { NO_PLUS } from "./plus";

const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

function page(overrides: Partial<ComponentProps<typeof PlusPage>> = {}) {
  return renderToStaticMarkup(
    <PlusPage status={NO_PLUS} phase="ready" authPhase="signed-out" language="de"
      onClose={() => undefined} onSignIn={() => undefined} {...overrides} />
  );
}

describe("Plus-Ansicht im Web", () => {
  it("shows planned annual and monthly prices as information for a guest", () => {
    const html = page();
    for (const markup of [landing, html]) {
      const copy = text(markup);
      expect(copy).toContain("Geplante Tarife in Deutschland");
      expect(copy).toContain("0,99 € pro Monat");
      expect(copy).toContain("9,99 € pro Jahr");
      expect(copy).toContain("14 Tage");
      expect(copy).toMatch(/14 Tage (?:kostenlos|kostenlose Probe)/);
      expect(copy).toContain("automatisch");
      expect(copy).not.toContain("erstes Jahr");
    }
    expect(html.indexOf("0,99")).toBeGreaterThan(html.indexOf("9,99"));
    expect(html).toContain("Jetzt anmelden oder registrieren");
    expect(html).toContain("Alle Vorteile vergleichen");
    expect(html).not.toContain('role="radio"');
    expect(html).not.toContain('type="submit"');
    expect(html).not.toContain("Kostenlos testen");
  });

  it("separates an unresolved account or request from an inactive plan", () => {
    for (const html of [page({ authPhase: "loading" }), page({ authPhase: "signed-in", phase: "loading" })]) {
      expect(html).toContain("Plus-Status wird geprüft");
      expect(html).not.toContain("Geplante Tarife");
      expect(html).not.toContain("Jetzt anmelden");
      expect(html).not.toContain("Du nutzt Korblo kostenlos.");
      expect(html).not.toContain("Vielleicht später");
    }
    const error = page({ authPhase: "signed-in", phase: "error", onRetry: () => undefined });
    expect(error).toContain("Der Plus-Status konnte nicht geprüft werden.");
    expect(error).toContain("Erneut versuchen");
    expect(error).not.toContain("Geplante Tarife");
    expect(error).not.toContain("Vielleicht später");
    expect(page({ authPhase: "signed-in", phase: "loading", onRetry: () => undefined })).not.toContain("Erneut versuchen");
  });

  it("shows the real source and valid date for active access", () => {
    const html = page({
      authPhase: "signed-in",
      status: { active: true, source: "abo", until: new Date(2027, 1, 1).toISOString() }
    });
    expect(html).toContain("Store-Abo. Gültig bis 31.01.27.");
    expect(html).not.toContain("Geplante Tarife");
    expect(html).not.toContain("Jetzt anmelden");
    expect(html).not.toContain("Vielleicht später");
    expect(html).not.toContain("Kostenlos freigeschaltet");
    const grant = page({ authPhase: "signed-in", status: { active: true, source: "freigabe", until: null } });
    expect(grant).toContain("Kostenlos freigeschaltet");
    const trial = page({ authPhase: "signed-in", status: { active: true, source: "testphase", until: null } });
    expect(trial).toContain("Kostenlos in der offenen Testphase");
  });

  it.each([
    ["en-GB", "Compare all benefits", "Sign in or create an account"],
    ["tr-TR", "Tüm avantajları karşılaştır", "Giriş yap veya hesap oluştur"]
  ])("localizes the complete guest path for %s", (language, comparison, signIn) => {
    const html = page({ language });
    expect(html).toContain(comparison);
    expect(html).toContain(signIn);
    expect(html).toContain("9,99");
  });
});
