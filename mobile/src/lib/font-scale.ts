// Ab dieser Systemschrift planen Kopfzeilen und Karten eine Zeile mehr bzw. kürzere Texte (Durchgang 13.12.2026:
// „Angebote“ zweizeilig, Suchfeld ohne „suchen“, Einkaufsplan-Karte mit kurzem Knopf). Die App deckelt Fließtext
// bei 1,25 (components/ui.tsx), darum greift das schon ab der ersten größeren Stufe.
export const LARGE_FONT_SCALE = 1.1;

export function isLargeFont(fontScale: number): boolean {
  return fontScale > LARGE_FONT_SCALE;
}
