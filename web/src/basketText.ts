import { numberMessage, translator } from "./locales/messages";
import type { Language } from "./locales/preferences";

// Kleine Texte für Korb und Karten, ohne die Korb-Ansichten zu laden (Start-Paket klein halten).
export function distanceLabel(km: number) {
  return `${km.toLocaleString("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: km < 10 ? 1 : 0 })} km`;
}

// „3 Artikel“ bzw. „3 Artikel (5 Stück)“.
export function basketCountText(lines: number, pieces: number, language: Language = "de") {
  const t = translator(language);
  const text = numberMessage(t, "basket.items.one", "basket.items.other", lines);
  return pieces > lines ? t("basket.items.pieces", { items: text, pieces: pieces.toLocaleString("de-DE") }) : text;
}
