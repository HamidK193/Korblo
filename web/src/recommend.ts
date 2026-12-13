// „Korblo weiterempfehlen“ (A5, docs/APP_ABGLEICH.md): derselbe Text wie in iPhone- und Android-App.
// Teilen über das System (navigator.share), sonst Text in die Zwischenablage. Keine Netzwerke, keine Zählung.
export const RECOMMEND_TEXT = "Korblo: Supermarkt-Angebote vergleichen, Korb planen, gemeinsam Preise sammeln. https://korblo.de";

export type ShareResult = "shared" | "copied" | "cancelled" | "failed";

type ShareNavigator = {
  share?: (data: { text: string }) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
};

export async function recommendKorblo(nav: ShareNavigator = navigator): Promise<ShareResult> {
  if (typeof nav.share === "function") {
    try {
      await nav.share({ text: RECOMMEND_TEXT });
      return "shared";
    } catch (error) {
      // Abgebrochen: nichts weiter tun. Andere Fehler (z. B. nicht erlaubt): Zwischenablage.
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
    }
  }
  try {
    if (!nav.clipboard) return "failed";
    await nav.clipboard.writeText(RECOMMEND_TEXT);
    return "copied";
  } catch {
    return "failed";
  }
}
