import type { Language, TextKey, Translate } from '@/i18n/catalog';

const categories: Record<string, readonly [english: string, turkish: string]> = {
  'obst-gemuese': ['Fruit & vegetables', 'Meyve ve sebze'],
  'brot-backwaren': ['Bread & bakery', 'Ekmek ve unlu mamuller'],
  'molkerei-eier': ['Dairy & eggs', 'Süt ürünleri ve yumurta'],
  kaese: ['Cheese', 'Peynir'],
  'fleisch-fisch': ['Meat & fish', 'Et ve balık'],
  vegan: ['Vegetarian & vegan', 'Vejetaryen ve vegan'],
  tiefkuehl: ['Frozen food', 'Dondurulmuş gıda'],
  'fertiges-feinkost': ['Ready meals & deli', 'Hazır yemek ve şarküteri'],
  vorrat: ['Cooking & baking', 'Yemek ve hamur işi'],
  fruehstueck: ['Breakfast', 'Kahvaltı'],
  'suesses-snacks': ['Sweets & snacks', 'Tatlı ve atıştırmalık'],
  getraenke: ['Drinks', 'İçecekler'],
  'drogerie-haushalt': ['Personal care & household', 'Kişisel bakım ve ev'],
  baby: ['Baby', 'Bebek'],
  tier: ['Pet food', 'Evcil hayvan maması'],
  sonstiges: ['Other', 'Diğer'],
};

export function categoryLabel(id: string, german: string, language: Language): string {
  return language === 'de' ? german : categories[id]?.[language === 'en' ? 0 : 1] ?? german;
}

const sortKeys: Record<string, TextKey> = {
  empfohlen: 'filter.searchRecommended', preis: 'filter.searchPrice', grundpreis: 'filter.searchUnit',
  rabatt: 'filter.searchDiscount', neueste: 'filter.searchNewest', entfernung: 'filter.searchDistance',
  newest: 'filter.offerNewest', discount: 'filter.offerDiscount', price: 'filter.offerPrice',
};

export function sortLabel(id: string, fallback: string | undefined, t: Translate): string | undefined {
  const key = sortKeys[id];
  return key ? t(key) : fallback;
}

const groupKindKeys: Readonly<Record<string, TextKey>> = {
  familie: 'groups.family', wg: 'groups.housemates', freunde: 'groups.friends', privat: 'basket.own',
};

export function groupKindLabel(kind: string, t: Translate): string {
  return t(groupKindKeys[kind] ?? 'groups.group');
}
