// Suchwörter treffen Wortteile, keine beliebigen Buchstabenfolgen: „cola“ findet „Cola“,
// „Coca-Cola“ und „Colabier“ (Wortanfang) sowie das Ende zusammengesetzter Wörter mit mindestens
// drei Zeichen davor und höchstens -n/-s danach („milch“ → „Vollmilch“, „tomate“ → „Cherrytomaten“),
// aber nicht „Chocolate“ oder „Rucola“. Gleiche Regel wie `catalog_page` in Supabase.

// Kleingeschriebene Wörter aus Buchstaben und Ziffern; alles andere trennt („Coca-Cola“ → coca, cola).
export function searchWords(text: string): string[] {
  return text.toLocaleLowerCase('de').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
}

function wordMatches(term: string, word: string): boolean {
  if (word.startsWith(term)) return true;
  return ['', 'n', 's'].some((ending) => word.length >= term.length + ending.length + 3 && word.endsWith(term + ending));
}

// Jedes Suchwort trifft mindestens ein Wort; ohne Suchwörter passt alles.
export function matchesSearch(terms: readonly string[], words: readonly string[]): boolean {
  return terms.every((term) => words.some((word) => wordMatches(term, word)));
}
