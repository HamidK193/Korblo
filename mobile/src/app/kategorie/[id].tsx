import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { CatalogResults } from '@/components/search-screen';
import { ListState } from '@/components/system-states';
import { Colors, Spacing } from '@/constants/theme';
import { categories } from '@/data/products';
import { categoryLabel } from '@/i18n/catalog-labels';
import { DEFAULT_SEARCH_FILTERS, type SearchFilters } from '@/lib/search-filters';

// Ein Gang ist schon eine Auswahl: Standard ist „Preis“ (günstigster Packungspreis zuerst), „Empfohlen“ fehlt.
const CATEGORY_FILTERS: SearchFilters = { ...DEFAULT_SEARCH_FILTERS, sort: 'preis' };

// Kategorie-Seite: Titel im Kopf, darunter Anzahl, „Filter (n)“ und Kacheln ↔ Liste, dann die Artikel des Gangs.
export default function CategoryScreen() {
  const { language, t } = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const category = categories.find((item) => item.id === id);
  const [filters, setFilters] = useState<SearchFilters>(CATEGORY_FILTERS);
  return (
    <View style={{ flex: 1, paddingTop: Spacing.two, backgroundColor: Colors.background }}>
      <Stack.Screen options={{ title: category ? categoryLabel(category.id, category.label, language) : t('filter.category') }} />
      {category ? (
        <CatalogResults query="" categoryId={category.id} remote filters={filters} onFiltersChange={setFilters} defaults={CATEGORY_FILTERS} />
      ) : (
        <ListState status="empty" title={t('category.notFound')} text={t('category.gone')} />
      )}
    </View>
  );
}
