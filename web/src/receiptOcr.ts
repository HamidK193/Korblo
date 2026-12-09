// Texterkennung im Browser mit Tesseract (Betreiberentscheidung 09.12.2026: OCR auf dem Gerät).
// Nichts wird installiert: tesseract.js, Worker, WebAssembly-Kern und deutsche Sprachdaten kommen erst beim
// ersten Scan von jsDelivr, mit fester Version. Das Bild verlässt dabei den Browser nicht.
import { groupReceiptLines, wordFromBbox, type OcrWord } from "./receiptLines";

const CDN = "https://cdn.jsdelivr.net/npm";
const TESSERACT_URL = `${CDN}/tesseract.js@5.1.1/dist/tesseract.esm.min.js`;
const WORKER_PATH = `${CDN}/tesseract.js@5.1.1/dist/worker.min.js`;
const CORE_PATH = `${CDN}/tesseract.js-core@5.1.1`;
const LANG_PATH = `${CDN}/@tesseract.js-data/deu@1.0.0/4.0.0_best_int`;

type Bbox = { x0: number; y0: number; x1: number; y1: number };
type TesseractWord = { text: string; bbox: Bbox };
type TesseractPage = {
  words?: TesseractWord[];
  blocks?: { paragraphs: { lines: { words: TesseractWord[] }[] }[] }[] | null;
};
type TesseractWorker = {
  recognize(image: Blob, options?: Record<string, unknown>, output?: Record<string, boolean>): Promise<{ data: TesseractPage }>;
  terminate(): Promise<unknown>;
};
type TesseractModule = {
  createWorker(
    langs: string,
    oem: number,
    options: { workerPath: string; corePath: string; langPath: string; logger?: (message: { status: string; progress: number }) => void }
  ): Promise<TesseractWorker>;
};

export type OcrProgress = { label: string; progress: number };

// Wörter aus der Tesseract-Antwort (v5 liefert words direkt, sonst aus den Blöcken).
export function tesseractWords(page: TesseractPage): OcrWord[] {
  const words = page.words?.length
    ? page.words
    : (page.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)));
  return words.map((word) => wordFromBbox(word.text, word.bbox));
}

function progressLabel(status: string) {
  if (status.includes("load") || status.includes("initializ")) return "Texterkennung wird geladen …";
  return "Bon wird gelesen …";
}

// Bild → Bonzeilen. Wirft bei Ladefehlern (offline, CDN blockiert).
export async function recognizeReceipt(image: Blob, onProgress?: (progress: OcrProgress) => void): Promise<string[]> {
  const module = (await import(/* @vite-ignore */ TESSERACT_URL)) as { default?: TesseractModule } & Partial<TesseractModule>;
  const tesseract = (module.default ?? module) as TesseractModule;
  const worker = await tesseract.createWorker("deu", 1, {
    workerPath: WORKER_PATH,
    corePath: CORE_PATH,
    langPath: LANG_PATH,
    logger: (message) => onProgress?.({ label: progressLabel(message.status), progress: message.progress ?? 0 })
  });
  try {
    const { data } = await worker.recognize(image, {}, { text: false, blocks: true, hocr: false, tsv: false });
    return groupReceiptLines(tesseractWords(data));
  } finally {
    void worker.terminate();
  }
}
