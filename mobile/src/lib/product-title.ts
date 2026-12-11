import type { Product } from '@/data/products';

const WORD_CHAR = /[0-9a-zß-ÿ]/;

function containsWord(text: string, word: string): boolean {
  for (let index = text.indexOf(word); index !== -1; index = text.indexOf(word, index + 1)) {
    const before = text[index - 1];
    const after = text[index + word.length];
    if ((!before || !WORD_CHAR.test(before)) && (!after || !WORD_CHAR.test(after))) return true;
  }
  return false;
}

// „Marke Name“, aber ohne doppelte Marke: Steht die Marke schon im Namen
// (z. B. „Ehrmann Almighurt“), bleibt nur der Name. Groß-/Kleinschreibung egal.
export function productTitle({ brand, name }: Pick<Product, 'brand' | 'name'>): string {
  const cleanBrand = brand.trim();
  const cleanName = name.trim();
  if (!cleanBrand) return cleanName;
  if (!cleanName) return cleanBrand;
  if (containsWord(cleanName.toLocaleLowerCase('de'), cleanBrand.toLocaleLowerCase('de'))) return cleanName;
  return `${cleanBrand} ${cleanName}`;
}

// Zeilen der Schrift-Kachel (Produkt ohne Foto, wie tileLines auf korblo.de): Marke, Name ohne
// vorangestellte Marke, Packung.
export function tileLines({ brand, name, packageSize }: { brand?: string; name: string; packageSize?: string }) {
  const cleanBrand = (brand ?? '').replace(/\s+/g, ' ').trim();
  let cleanName = name.replace(/\s+/g, ' ').trim();
  const lower = cleanName.toLocaleLowerCase('de');
  const brandLower = cleanBrand.toLocaleLowerCase('de');
  if (cleanBrand && lower.startsWith(brandLower) && !WORD_CHAR.test(lower[brandLower.length] ?? '')) {
    const rest = cleanName.slice(cleanBrand.length).replace(/^[\s,;:|–—-]+/, '');
    if (rest) cleanName = rest;
  }
  return { brand: cleanBrand || undefined, name: cleanName, packageSize: packageSize?.trim() || undefined };
}
