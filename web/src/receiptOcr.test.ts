import { describe, expect, it } from "vitest";
import { tesseractWords } from "./receiptOcr";

const word = (text: string, x0: number, y0: number) => ({ text, bbox: { x0, y0, x1: x0 + 40, y1: y0 + 20 } });

describe("Tesseract-Wörter", () => {
  it("nimmt die flache Wortliste", () => {
    expect(tesseractWords({ words: [word("Milch", 0, 10)] })).toEqual([{ text: "Milch", x: 0, y: 10, width: 40, height: 20 }]);
  });

  it("sammelt sonst die Wörter aus den Blöcken", () => {
    const blocks = [{ paragraphs: [{ lines: [{ words: [word("Milch", 0, 10)] }, { words: [word("1,19", 200, 10)] }] }] }];
    expect(tesseractWords({ blocks }).map((entry) => entry.text)).toEqual(["Milch", "1,19"]);
    expect(tesseractWords({ blocks: null })).toEqual([]);
  });
});
