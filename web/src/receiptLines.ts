// Bonzeilen aus erkannten Wörtern (Texterkennung im Browser, docs/KASSENBON.md).
// Der Server braucht Name und Preis in EINEM String („MILCH 3,5% 1,19 A“). Tesseract liefert Name- und
// Preisspalte oft als getrennte Blöcke; deshalb fügen wir die Wörter selbst nach ihrer Höhe zusammen.
// Gleiche Regeln wie in der Android- und iPhone-App.

// Kasten mit Ursprung oben links (Bildpixel oder 0…1, Hauptsache einheitlich).
export type OcrWord = { text: string; x: number; y: number; width: number; height: number };

export const MAX_RECEIPT_LINES = 200;
export const MAX_RECEIPT_LINE_LENGTH = 200;

type Line = { words: OcrWord[]; top: number; bottom: number };

function overlap(word: OcrWord, line: Line) {
  return Math.min(word.y + word.height, line.bottom) - Math.max(word.y, line.top);
}

function center(word: OcrWord) {
  return word.y + word.height / 2;
}

// Wörter → Zeilen: nach vertikaler Mitte sortieren; ein Wort kommt in die Zeile mit der größten
// vertikalen Überlappung, wenn diese mindestens halb so hoch ist wie das kleinere von Wort und Zeile.
// Sonst beginnt es eine neue Zeile. Innerhalb der Zeile links nach rechts, Zeilen von oben nach unten.
export function groupReceiptLines(words: readonly OcrWord[]): string[] {
  const cleaned = words
    .map((word) => ({ ...word, text: word.text.trim() }))
    .filter((word) => word.text && Number.isFinite(word.y) && Number.isFinite(word.height) && word.height > 0)
    .sort((left, right) => center(left) - center(right) || left.x - right.x);

  const lines: Line[] = [];
  for (const word of cleaned) {
    let best: Line | undefined;
    let bestOverlap = 0;
    for (const line of lines) {
      const shared = overlap(word, line);
      if (shared > bestOverlap) {
        best = line;
        bestOverlap = shared;
      }
    }
    if (best && bestOverlap >= 0.5 * Math.min(word.height, best.bottom - best.top)) {
      best.words.push(word);
      // Mittelwert von Ober- und Unterkante aller Wörter der Zeile (schiefe Bons wandern so mit).
      best.top = best.words.reduce((sum, item) => sum + item.y, 0) / best.words.length;
      best.bottom = best.words.reduce((sum, item) => sum + item.y + item.height, 0) / best.words.length;
    } else {
      lines.push({ words: [word], top: word.y, bottom: word.y + word.height });
    }
  }

  return lines
    .sort((left, right) => left.top + left.bottom - (right.top + right.bottom))
    .slice(0, MAX_RECEIPT_LINES)
    .map((line) =>
      line.words
        .slice()
        .sort((left, right) => left.x - right.x)
        .map((word) => word.text)
        .join(" ")
        .slice(0, MAX_RECEIPT_LINE_LENGTH)
    );
}

// Tesseract-Wort mit bbox {x0, y0, x1, y1} (Pixel, oben links) → OcrWord.
export function wordFromBbox(text: string, bbox: { x0: number; y0: number; x1: number; y1: number }): OcrWord {
  return { text, x: bbox.x0, y: bbox.y0, width: bbox.x1 - bbox.x0, height: bbox.y1 - bbox.y0 };
}
