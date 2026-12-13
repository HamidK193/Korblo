import { matchesSearch, matchRank, searchWords } from '@/lib/search-words';

const names = ['Afri Cola', 'Coca-Cola Zero', 'Colabier', 'Chocolate Chips', 'Bio-Rucola', 'Amore Rucola',
  'Frische Vollmilch', 'Milchschokolade', 'Cherrytomaten', 'Mineralwasser mit Kohlensäure', 'Aktivkohle'];
const found = (query: string) => names.filter((name) => matchesSearch(searchWords(query), searchWords(name)));

test('Suchwörter treffen Wortanfang oder Ende zusammengesetzter Wörter, nicht die Wortmitte', () => {
  expect(found('Cola')).toEqual(['Afri Cola', 'Coca-Cola Zero', 'Colabier']);
  expect(found('coca-cola')).toEqual(['Coca-Cola Zero']);
  expect(found('milch')).toEqual(['Frische Vollmilch', 'Milchschokolade']);
  expect(found('Tomate')).toEqual(['Cherrytomaten']);
  expect(found('wasser')).toEqual(['Mineralwasser mit Kohlensäure']);
  expect(found('Kohle')).toEqual(['Mineralwasser mit Kohlensäure', 'Aktivkohle']);
  expect(found('KOHLENSÄURE')).toEqual(['Mineralwasser mit Kohlensäure']);
  expect(found('  ')).toEqual(names);
});

test('Wörter trennen an Satz- und Sonderzeichen, Umlaute bleiben im Wort', () => {
  expect(searchWords('Coca-Cola® Zero, 1,5 l')).toEqual(['coca', 'cola', 'zero', '1', '5', 'l']);
  expect(searchWords('Käse · Gouda')).toEqual(['käse', 'gouda']);
});

test('„Empfohlen“: die Sache selbst (ganzes Wort, gebeugt oder Ende eines Worts) vor bloßem Wortanfang', () => {
  const rank = (query: string, name: string) => matchRank(searchWords(query), searchWords(name));
  expect(rank('milch', 'H-Milch 1,5 %')).toBe(0);
  expect(rank('milch', 'Frische Vollmilch')).toBe(0);
  expect(rank('milch', 'Milchschokolade')).toBe(1);
  expect(rank('milch', 'Milchreis Klassik')).toBe(1);
  expect(rank('banane', 'Bananen')).toBe(0);
  expect(rank('bio milch', 'Bio Vollmilch')).toBe(0);
  expect(rank('bio milch', 'Bio Milchreis')).toBe(1);
});
