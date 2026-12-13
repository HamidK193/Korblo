import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CatalogResults } from '@/components/search-screen';
import { ListState } from '@/components/system-states';
import { Colors, Spacing } from '@/constants/theme';
import { categories } from '@/data/products';
import { DEFAULT_SEARCH_FILTERS, type SearchFilters } from '@/lib/search-filters';

// Ein Gang ist schon eine Auswahl: Standard ist „Preis“ (günstigster Packungspreis zuerst), „Empfohlen“ fehlt.
const CATEGORY_FILTERS: SearchFilters = { ...DEFAULT_SEARCH_FILTERS, sort: 'preis' };

// Kategorie-Seite: Titel im Kopf, darunter Anzahl, „Filter (n)“ und Kacheln ↔ Liste, dann die Artikel des Gangs.
export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const category = categories.find((item) => item.id === id);
  const [filters, setFilters] = useState<SearchFilters>(CATEGORY_FILTERS);
  return (
    <View style={{ flex: 1, paddingTop: Spacing.two, backgroundColor: Colors.background }}>
      <Stack.Screen options={{ title: category?.label ?? 'Kategorie' }} />
      {category ? (
        <CatalogResults query="" categoryId={category.id} remote filters={filters} onFiltersChange={setFilters} defaults={CATEGORY_FILTERS} />
      ) : (
        <ListState status="empty" title="Kategorie nicht gefunden" text="Diese Kategorie gibt es nicht mehr." />
      )}
    </View>
  );
}
