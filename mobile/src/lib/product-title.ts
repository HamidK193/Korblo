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
