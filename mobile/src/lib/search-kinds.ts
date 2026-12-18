import type { Product } from '@/data/products';

type SearchFamily = 'chocolate' | 'water' | 'cat';
type SearchKind = { family: SearchFamily; label: string; query: string };

const kinds = new Map<string, SearchKind>([
  ['chocolate_tablet', { family: 'chocolate', label: 'Tafelschokolade', query: 'Tafelschokolade' }],
  ['chocolate_praline', { family: 'chocolate', label: 'Pralinen', query: 'Pralinen' }],
  ['chocolate_bar', { family: 'chocolate', label: 'Schokoriegel', query: 'Schokoriegel' }],
  ['water_still', { family: 'water', label: 'Still', query: 'Stilles Wasser' }],
  ['water_medium', { family: 'water', label: 'Medium', query: 'Wasser Medium' }],
  ['water_sparkling', { family: 'water', label: 'Sprudel', query: 'Spritziges Wasser' }],
  ['water_flavoured', { family: 'water', label: 'Mit Geschmack', query: 'Wasser mit Geschmack' }],
  ['cat_wet', { family: 'cat', label: 'Nassfutter', query: 'Katzen-Nassfutter' }],
  ['cat_dry', { family: 'cat', label: 'Trockenfutter', query: 'Katzen-Trockenfutter' }],
  ['cat_snack', { family: 'cat', label: 'Katzensnack', query: 'Katzensnacks' }],
  ['cat_supplement', { family: 'cat', label: 'Ergänzungsfutter', query: 'Katzen-Ergänzungsfutter' }],
]);

const broadQueries = new Map<string, SearchFamily>([
  ['schokolade', 'chocolate'],
  ['schokolade & riegel', 'chocolate'],
  ['wasser', 'water'],
  ['katzenfutter', 'cat'],
]);

export function searchKindLabel(kind: string | undefined): string | undefined {
  return kind ? kinds.get(kind)?.label : undefined;
}

export function searchKindSuggestions(query: string, shown: readonly Pick<Product, 'searchKind'>[]): SearchKind[] {
  const term = query.trim().toLocaleLowerCase('de').replace(/\s*&\s*/g, ' & ').replace(/\s+/g, ' ');
  const family = broadQueries.get(term);
  if (!family) return [];
  const suggestions = new Set<SearchKind>();
  for (const { searchKind } of shown) {
    const kind = searchKind ? kinds.get(searchKind) : undefined;
    if (kind?.family === family) suggestions.add(kind);
    if (suggestions.size === 3) break;
  }
  return [...suggestions];
}
