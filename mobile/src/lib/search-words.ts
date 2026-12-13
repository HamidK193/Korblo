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

// Wie gut die Wörter die Suche treffen, für „Empfohlen“ (kleiner = besser). 0: jedes Suchwort ist ein ganzes
// Wort, auch gebeugt („banane“ → „Bananen“), oder das Ende eines zusammengesetzten Worts („Vollmilch“);
// 1: mindestens ein Suchwort steht nur am Wortanfang („Milchschokolade“, „Milchreis“). Im Deutschen nennt
// der letzte Wortteil die Sache: Vollmilch ist Milch, Milchschokolade ist Schokolade (Durchgang 13.12.2026).
export function matchRank(terms: readonly string[], words: readonly string[]): number {
  const strong = (term: string, word: string) => (word.startsWith(term) && word.length - term.length <= 2)
    || (!word.startsWith(term) && wordMatches(term, word));
  return terms.every((term) => words.some((word) => strong(term, word))) ? 0 : 1;
}
