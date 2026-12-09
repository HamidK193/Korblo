import { describe, expect, it } from "vitest";
import { MAX_RECEIPT_LINES, groupReceiptLines, wordFromBbox, type OcrWord } from "./receiptLines";

const word = (text: string, x: number, y: number, width = 40, height = 20): OcrWord => ({ text, x, y, width, height });

describe("Bonzeilen bilden", () => {
  it("fügt Namens- und Preisspalte zu einer Zeile zusammen", () => {
    // Tesseract liefert erst die ganze Namensspalte, dann die Preisspalte.
    const words = [
      word("MILCH", 10, 100), word("3,5%", 60, 100),
      word("Butter", 10, 130),
      word("1,19", 300, 101), word("A", 350, 101),
      word("1,79", 300, 131), word("A", 350, 131)
    ];
    expect(groupReceiptLines(words)).toEqual(["MILCH 3,5% 1,19 A", "Butter 1,79 A"]);
  });

  it("verträgt einen leicht schiefen Bon", () => {
    // Die Preisspalte liegt rechts je 6 px tiefer.
    const words = [
      word("Kaffee", 10, 100), word("4,99", 300, 106), word("A", 350, 107),
      word("Gurke", 10, 130), word("0,69", 300, 136), word("A", 350, 137)
    ];
    expect(groupReceiptLines(words)).toEqual(["Kaffee 4,99 A", "Gurke 0,69 A"]);
  });

  it("gibt bei leerer Eingabe keine Zeilen", () => {
    expect(groupReceiptLines([])).toEqual([]);
    expect(groupReceiptLines([word("  ", 0, 0)])).toEqual([]);
  });

  it("ordnet Zeilen von oben nach unten und Wörter von links nach rechts", () => {
    const words = [word("SUMME", 10, 300), word("4,86", 300, 300), word("LIDL", 10, 10), word("B", 200, 150), word("Brot", 10, 150)];
    expect(groupReceiptLines(words)).toEqual(["LIDL", "Brot B", "SUMME 4,86"]);
  });

  it("trennt Zeilen, die sich nur knapp berühren", () => {
    expect(groupReceiptLines([word("oben", 10, 100), word("unten", 10, 115)])).toEqual(["oben", "unten"]);
  });

  it("kürzt lange Zeilen und begrenzt die Anzahl", () => {
    const long = groupReceiptLines([word("x".repeat(250), 0, 0)]);
    expect(long[0]).toHaveLength(200);
    const many = Array.from({ length: 250 }, (_, index) => word(`Z${index}`, 0, index * 30));
    const lines = groupReceiptLines(many);
    expect(lines).toHaveLength(MAX_RECEIPT_LINES);
    expect(lines[0]).toBe("Z0");
  });

  it("rechnet Tesseract-Kästen um", () => {
    expect(wordFromBbox("Kaffee", { x0: 5, y0: 10, x1: 45, y1: 30 })).toEqual({ text: "Kaffee", x: 5, y: 10, width: 40, height: 20 });
  });
});
