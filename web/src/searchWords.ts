// Suche bei „Preise vergleichen“, nach derselben Wortregel wie catalog_page und die Apps
// (mobile/src/lib/search-words.ts): Ein Suchwort trifft einen Wortanfang („cola“ → Coca-Cola, Colabier)
// oder das Ende eines zusammengesetzten Worts mit mindestens drei Zeichen davor und höchstens -n/-s danach
// („milch“ → Vollmilch), aber nicht „Chocolate“ oder „Rucola“. Zusätzlich hier:
// - Umlaute und ß tolerant: „Musli“ und „Muesli“ finden „Müsli“, „Strasse“ findet „Straße“.
// - Relevanz: Treffer am Wortanfang vor Treffern am Wortende.
// - Nur wenn sonst nichts passt: ein Tippfehler je Suchwort ab vier Buchstaben („Joghrt“ → Joghurt).
// Kategorienamen zählen nicht als Treffer („Milch“ findet keine Butter aus „Milch, Molkerei & Eier“).

// Kleinschreibung ohne Akzente, ß → ss, ä/ae → a, ö/oe → o, ü/ue → u.
export function foldText(text: string): string {
  return text
    .toLocaleLowerCase("de")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ae/g, "a")
    .replace(/oe/g, "o")
    .replace(/ue/g, "u");
}

// Wörter aus Buchstaben und Ziffern; alles andere trennt („Coca-Cola“ → coca, cola). Dezimalzahlen
// bleiben ganz („1,5 %“ → 1,5; „1.5“ → 1,5), damit „Milch 1,5“ nicht auch 3,5 % trifft.
export function searchWords(text: string): string[] {
  return (foldText(text).match(/[\p{L}\p{N}]+(?:[.,]\d+)*/gu) ?? []).map((word) => word.replace(/\./g, ","));
}

// 0 = Wortanfang, 1 = Ende eines zusammengesetzten Worts, undefined = kein Treffer.
function wordTier(term: string, word: string): 0 | 1 | undefined {
  if (word.startsWith(term)) return 0;
  return ["", "n", "s"].some((ending) => word.length >= term.length + ending.length + 3 && word.endsWith(term + ending))
    ? 1
    : undefined;
}

// Höchstens ein Tippfehler (vertauscht, fehlend, zu viel, falsch) gegenüber dem Wortanfang.
function nearWordStart(term: string, word: string): boolean {
  if (term.length < 4) return false;
  for (const length of [term.length - 1, term.length, term.length + 1]) {
    if (length <= 0 || length > word.length) continue;
    if (editDistanceAtMostOne(term, word.slice(0, length))) return true;
  }
  return false;
}

function editDistanceAtMostOne(left: string, right: string): boolean {
  if (left === right) return true;
  if (Math.abs(left.length - right.length) > 1) return false;
  let i = 0;
  while (i < left.length && i < right.length && left[i] === right[i]) i += 1;
  if (left.length === right.length) {
    // Ersetzt oder zwei benachbarte Buchstaben vertauscht.
    if (left.slice(i + 1) === right.slice(i + 1)) return true;
    return left[i] === right[i + 1] && left[i + 1] === right[i] && left.slice(i + 2) === right.slice(i + 2);
  }
  return left.length > right.length ? left.slice(i + 1) === right.slice(i) : left.slice(i) === right.slice(i + 1);
}

// Stufe eines Eintrags: 0 alle Suchwörter am Wortanfang, 1 mindestens eines nur am Wortende,
// undefined = mindestens ein Suchwort trifft nicht.
export function matchTier(terms: readonly string[], words: readonly string[]): 0 | 1 | undefined {
  let tier: 0 | 1 = 0;
  for (const term of terms) {
    let best: 0 | 1 | undefined;
    for (const word of words) {
      const found = wordTier(term, word);
      if (found === 0) {
        best = 0;
        break;
      }
      if (found === 1) best = 1;
    }
    if (best === undefined) return undefined;
    if (best === 1) tier = 1;
  }
  return tier;
}

export type SearchResult<T> = {
  items: T[];
  // Relevanz je Eintrag (kleiner = besser), für „Empfohlen“.
  rank: Map<T, number>;
  // true: keine genauen Treffer, gezeigt werden Treffer mit einem Tippfehler.
  fuzzy: boolean;
};

// Filtert und ordnet nach Relevanz (stabil innerhalb einer Stufe). Ohne Suchwörter: alles, Stufe 0.
export function searchItems<T>(items: readonly T[], query: string, textOf: (item: T) => string): SearchResult<T> {
  const terms = searchWords(query);
  const rank = new Map<T, number>();
  if (!terms.length) {
    items.forEach((item) => rank.set(item, 0));
    return { items: [...items], rank, fuzzy: false };
  }
  const wordsOf = new Map<T, string[]>(items.map((item) => [item, searchWords(textOf(item))]));
  for (const item of items) {
    const tier = matchTier(terms, wordsOf.get(item)!);
    if (tier !== undefined) rank.set(item, tier);
  }
  let fuzzy = false;
  if (!rank.size) {
    fuzzy = true;
    for (const item of items) {
      const words = wordsOf.get(item)!;
      if (terms.every((term) => words.some((word) => wordTier(term, word) !== undefined || nearWordStart(term, word)))) {
        rank.set(item, 2);
      }
    }
  }
  const matched = items.filter((item) => rank.has(item));
  const ordered = matched
    .map((item, index) => ({ item, index }))
    .sort((left, right) => rank.get(left.item)! - rank.get(right.item)! || left.index - right.index)
    .map(({ item }) => item);
  return { items: ordered, rank, fuzzy: fuzzy && ordered.length > 0 };
}

// Kategorie, deren Name zur Suche passt (für „Alle Artikel in …“ statt Volltreffern über den Namen).
export function matchingCategory<C extends { id: string; label: string }>(categories: readonly C[], query: string): C | undefined {
  const terms = searchWords(query);
  if (!terms.length) return undefined;
  return categories.find((category) => matchTier(terms, searchWords(category.label)) === 0);
}
