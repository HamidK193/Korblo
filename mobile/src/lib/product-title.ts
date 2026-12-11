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

// Name ohne die Marke als ganzes Wort (vorn, mitten oder hinten); bleibt nichts übrig, der ganze Name.
function withoutBrand(name: string, brand: string): string {
  const lower = name.toLocaleLowerCase('de');
  const brandLower = brand.toLocaleLowerCase('de');
  if (!brandLower) return name;
  for (let index = lower.indexOf(brandLower); index !== -1; index = lower.indexOf(brandLower, index + 1)) {
    const before = lower[index - 1];
    const after = lower[index + brandLower.length];
    if ((!before || !WORD_CHAR.test(before)) && (!after || !WORD_CHAR.test(after))) {
      const rest = `${name.slice(0, index)} ${name.slice(index + brandLower.length)}`
        .replace(/\s+/g, ' ').replace(/ ([,;:])/g, '$1').replace(/^[\s,;:|–—-]+|[\s,;:|–—-]+$/g, '').trim();
      return rest || name;
    }
  }
  return name;
}

// Zeilen der Schrift-Kachel (Produkt ohne Foto, wie tileLines auf korblo.de): Marke, Name ohne die
// Marke, Packung.
export function tileLines({ brand, name, packageSize }: { brand?: string; name: string; packageSize?: string }) {
  const cleanBrand = (brand ?? '').replace(/\s+/g, ' ').trim();
  const cleanName = withoutBrand(name.replace(/\s+/g, ' ').trim(), cleanBrand);
  return { brand: cleanBrand || undefined, name: cleanName, packageSize: packageSize?.trim() || undefined };
}
