// Bonzeilen aus den Wörtern der Texterkennung (ML Kit) bauen.
// Der Server braucht Name und Preis in EINER Zeile („MILCH 3,5% 1,19 A“, docs/KASSENBON.md).
// ML Kit liefert die linke Spalte (Namen) und die rechte (Preise) oft als getrennte Blöcke,
// deshalb werden alle Wörter neu nach ihrer Höhe im Bild zu Zeilen zusammengefügt.
// Gleiche Regeln wie im Web (Tesseract) und auf dem iPhone (Vision).

// Rahmen mit Ursprung oben links, in Bildpunkten.
export type OcrWord = { text: string; x: number; y: number; width: number; height: number };

export const MAX_RECEIPT_LINES = 200;
export const MAX_RECEIPT_LINE_LENGTH = 200;

type Line = { words: OcrWord[]; top: number; bottom: number };

function overlap(word: OcrWord, line: Line): number {
  return Math.min(word.y + word.height, line.bottom) - Math.max(word.y, line.top);
}

export function groupReceiptLines(input: readonly OcrWord[]): string[] {
  const words = input
    .map((word) => ({ ...word, text: word.text.replace(/\s+/g, ' ').trim() }))
    .filter((word) => word.text && Number.isFinite(word.x) && Number.isFinite(word.y) && word.height > 0 && word.width >= 0)
    .sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2) || a.x - b.x);

  const lines: Line[] = [];
  for (const word of words) {
    let best: Line | undefined;
    let bestOverlap = 0;
    for (const line of lines) {
      const shared = overlap(word, line);
      if (shared >= 0.5 * Math.min(word.height, line.bottom - line.top) && shared > bestOverlap) {
        best = line;
        bestOverlap = shared;
      }
    }
    if (best) {
      best.words.push(word);
      // Mittelwerte von Ober- und Unterkante, damit eine leicht schräge Zeile mitwandert.
      best.top = best.words.reduce((sum, item) => sum + item.y, 0) / best.words.length;
      best.bottom = best.words.reduce((sum, item) => sum + item.y + item.height, 0) / best.words.length;
    } else {
      lines.push({ words: [word], top: word.y, bottom: word.y + word.height });
    }
  }

  return lines
    .sort((a, b) => a.top + a.bottom - (b.top + b.bottom))
    .slice(0, MAX_RECEIPT_LINES)
    .map((line) => line.words
      .sort((a, b) => a.x - b.x)
      .map((word) => word.text)
      .join(' ')
      .slice(0, MAX_RECEIPT_LINE_LENGTH));
}

// Ergebnisform von @react-native-ml-kit/text-recognition (nur die genutzten Felder).
type MlKitFrame = { left: number; top: number; width: number; height: number };
type MlKitElement = { text: string; frame?: MlKitFrame };
type MlKitLine = { text: string; frame?: MlKitFrame; elements?: MlKitElement[] };
export type MlKitResult = { blocks?: { lines?: MlKitLine[] }[] };

function toWord(text: string, frame: MlKitFrame): OcrWord {
  return { text, x: frame.left, y: frame.top, width: frame.width, height: frame.height };
}

// Wörter (Elemente) bevorzugen; fehlen ihre Rahmen, die ganze ML-Kit-Zeile nehmen.
export function wordsFromMlKit(result: MlKitResult | null | undefined): OcrWord[] {
  const words: OcrWord[] = [];
  for (const block of result?.blocks ?? []) {
    for (const line of block.lines ?? []) {
      const elements = line.elements ?? [];
      if (elements.length && elements.every((element) => element.frame)) {
        for (const element of elements) words.push(toWord(element.text, element.frame as MlKitFrame));
      } else if (line.frame) {
        words.push(toWord(line.text, line.frame));
      }
    }
  }
  return words;
}
