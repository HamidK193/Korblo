import { plural } from "./ui";

// Kleine Texte für Korb und Karten, ohne die Korb-Ansichten zu laden (Start-Paket klein halten).
export function distanceLabel(km: number) {
  return `${km.toLocaleString("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: km < 10 ? 1 : 0 })} km`;
}

// „3 Artikel“ bzw. „3 Artikel (5 Stück)“.
export function basketCountText(lines: number, pieces: number) {
  const text = plural(lines, "Artikel", "Artikel");
  return pieces > lines ? `${text} (${pieces.toLocaleString("de-DE")} Stück)` : text;
}
