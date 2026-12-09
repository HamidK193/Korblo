import { groupReceiptLines, wordsFromMlKit, type OcrWord } from '@/lib/receipt-lines';

const word = (text: string, x: number, y: number, width = 60, height = 20): OcrWord => ({ text, x, y, width, height });

test('two columns (names left, prices right) become one line per position', () => {
  // ML Kit liefert erst alle Namen, dann alle Preise (zwei Blöcke).
  const words = [
    word('MILCH', 10, 100), word('3,5%', 80, 100),
    word('Butter', 10, 130),
    word('1,19', 400, 101), word('A', 460, 101, 10),
    word('1,79', 400, 131), word('A', 460, 131, 10),
  ];
  expect(groupReceiptLines(words)).toEqual(['MILCH 3,5% 1,19 A', 'Butter 1,79 A']);
});

test('a slightly tilted receipt keeps name and price together', () => {
  // Rechte Seite liegt 8 px tiefer, die Zeilen haben 30 px Abstand.
  const words = [
    word('Gurke', 10, 200), word('0,69', 300, 206), word('A', 380, 208, 10),
    word('Tomaten', 10, 230), word('1,99', 300, 236), word('A', 380, 238, 10),
  ];
  expect(groupReceiptLines(words)).toEqual(['Gurke 0,69 A', 'Tomaten 1,99 A']);
});

test('empty input and blank words give no lines', () => {
  expect(groupReceiptLines([])).toEqual([]);
  expect(groupReceiptLines([word('   ', 0, 0), word('', 10, 10)])).toEqual([]);
});

test('lines are ordered top to bottom and words left to right, whatever the input order', () => {
  const words = [word('4,99', 300, 300), word('Kaffee', 10, 302), word('LIDL', 100, 10), word('A', 380, 300, 10)];
  expect(groupReceiptLines(words)).toEqual(['LIDL', 'Kaffee 4,99 A']);
});

test('caps the number of lines and the line length', () => {
  const many = Array.from({ length: 250 }, (_, index) => word(`Z${index}`, 0, index * 30));
  const lines = groupReceiptLines(many);
  expect(lines).toHaveLength(200);
  expect(lines[0]).toBe('Z0');
  expect(groupReceiptLines([word('x'.repeat(300), 0, 0)])[0]).toHaveLength(200);
});

test('ML Kit result: elements preferred, line frame as fallback', () => {
  const words = wordsFromMlKit({
    blocks: [
      { lines: [{ text: 'Quark 0,99 A', elements: [
        { text: 'Quark', frame: { left: 10, top: 50, width: 50, height: 20 } },
        { text: '0,99', frame: { left: 300, top: 50, width: 40, height: 20 } },
      ] }] },
      { lines: [{ text: 'SUMME 0,99', frame: { left: 10, top: 90, width: 300, height: 20 }, elements: [{ text: 'SUMME' }] }] },
      { lines: [{ text: 'ohne Rahmen', elements: [] }] },
    ],
  });
  expect(words.map((item) => item.text)).toEqual(['Quark', '0,99', 'SUMME 0,99']);
  expect(groupReceiptLines(words)).toEqual(['Quark 0,99', 'SUMME 0,99']);
  expect(wordsFromMlKit(undefined)).toEqual([]);
});
