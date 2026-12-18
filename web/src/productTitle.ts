import { decodeEntities, formatPackageSize } from "./format";

// Wie mobile/src/lib/product-title.ts: „Marke Name“, aber ohne doppelte Marke.
const WORD_CHAR = /[0-9a-zß-ÿ]/;

function containsWord(text: string, word: string): boolean {
  for (let index = text.indexOf(word); index !== -1; index = text.indexOf(word, index + 1)) {
    const before = text[index - 1];
    const after = text[index + word.length];
    if ((!before || !WORD_CHAR.test(before)) && (!after || !WORD_CHAR.test(after))) return true;
  }
  return false;
}

const searchKindLabels = new Map([
  ["cat_wet", "Nassfutter"],
  ["cat_dry", "Trockenfutter"],
  ["cat_snack", "Katzensnack"],
  ["cat_supplement", "Ergänzungsfutter"],
  ["water_still", "Still"],
  ["water_medium", "Medium"],
  ["water_sparkling", "Sprudel"],
  ["water_flavoured", "Mit Geschmack"]
]);

export function searchKindSubtitle(kind: string | null | undefined, title: string, fallback?: string) {
  const label = kind ? searchKindLabels.get(kind) : undefined;
  if (!label) return fallback;
  return containsWord(title.toLocaleLowerCase("de"), label.toLocaleLowerCase("de")) ? undefined : label;
}

export function productTitle({ brand, name }: { brand?: string | null; name: string }): string {
  const cleanBrand = (brand ?? "").trim();
  const cleanName = name.trim();
  if (!cleanBrand) return cleanName;
  if (!cleanName) return cleanBrand;
  if (containsWord(cleanName.toLocaleLowerCase("de"), cleanBrand.toLocaleLowerCase("de"))) return cleanName;
  return `${cleanBrand} ${cleanName}`;
}

// Preisangabe am Namensende aus Prospekttiteln, z. B. „2.19€“, „2,19 EUR“ oder „€ 2,19“.
const PRICE_TAIL = /[\s,;:|–—-]*(?:€\s*\d+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?\s*(?:€|eur(?:o)?\b)\.?)\s*$/i;
// Mengenangabe am Namensende, z. B. „1kg“, „500 g“ oder „4x120g“.
const SIZE_TAIL = /[\s,;:|–—-]*((?:\d+\s*[x×]\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|ml|cl|l|liter|stück|stk)\.?)\s*$/i;

// Anzeigename ohne Preis am Ende („… 1kg 2.19€“) und ohne Größe, die ohnehin neben dem Namen steht.
export function cleanDisplayName(name: string, packageSize?: string | null): string {
  // Unterstriche am Anfang stammen aus Importen („_Muffins von Kathi“).
  const original = name.replace(/\s+/g, " ").replace(/^[\s_]+/, "").trim();
  let result = original;
  const withoutPrice = result.replace(PRICE_TAIL, "");
  const hadPrice = withoutPrice !== result;
  result = withoutPrice;
  const size = SIZE_TAIL.exec(result);
  if (size && (hadPrice || (packageSize && formatPackageSize(size[1]) === formatPackageSize(packageSize)))) {
    result = result.slice(0, size.index);
  }
  result = result.replace(/[\s,;:|–—-]+$/, "").trim();
  return result || original || name.trim();
}

// Titel für Karten, Korb und Vergleich: bereinigter Name, Marke höchstens einmal, HTML-Zeichen entschlüsselt.
export function displayTitle(product: { brand?: string | null; name: string; packageSize?: string | null }) {
  return productTitle({
    brand: product.brand ? decodeEntities(product.brand) : product.brand,
    name: cleanDisplayName(decodeEntities(product.name), product.packageSize)
  });
}

// Ein Vergleichsprodukt aus mehreren Artikeln (gleiche Packung, verschiedene Eigenmarken): Titel des
// Artikels, dessen Preis gezeigt wird, damit Name, Packung, Preis und Datum zur selben Beobachtung gehören.
export function offerTitle(
  product: { brand?: string | null; name: string; packageSize?: string | null; articleId?: string; basicType?: boolean },
  price?: { productName?: string; articleId?: string }
) {
  if (!product.basicType && price?.productName && price.articleId && product.articleId && price.articleId !== product.articleId) {
    return displayTitle({ name: price.productName, packageSize: product.packageSize });
  }
  return displayTitle(product);
}

// Name ohne die Marke als ganzes Wort (vorn, mitten oder hinten); bleibt nichts übrig, der ganze Name.
function withoutBrand(name: string, brand: string): string {
  const lower = name.toLocaleLowerCase("de");
  const brandLower = brand.toLocaleLowerCase("de");
  if (!brandLower) return name;
  for (let index = lower.indexOf(brandLower); index !== -1; index = lower.indexOf(brandLower, index + 1)) {
    const before = lower[index - 1];
    const after = lower[index + brandLower.length];
    if ((!before || !WORD_CHAR.test(before)) && (!after || !WORD_CHAR.test(after))) {
      const rest = `${name.slice(0, index)} ${name.slice(index + brandLower.length)}`
        .replace(/\s+/g, " ").replace(/ ([,;:])/g, "$1").replace(/^[\s,;:|–—-]+|[\s,;:|–—-]+$/g, "").trim();
      return rest || name;
    }
  }
  return name;
}

// Zeilen der Schrift-Kachel (Artikel ohne Foto): Marke, Name ohne die Marke, Packung („500 g“).
export function tileLines(product: { brand?: string | null; name: string; packageSize?: string | null }) {
  const brand = product.brand ? decodeEntities(product.brand).replace(/\s+/g, " ").trim() : "";
  const name = withoutBrand(cleanDisplayName(decodeEntities(product.name), product.packageSize), brand);
  return { brand: brand || undefined, name, packageSize: formatPackageSize(product.packageSize) || undefined };
}
