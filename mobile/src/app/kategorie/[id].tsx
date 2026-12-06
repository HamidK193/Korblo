import { Stack, useLocalSearchParams } from 'expo-router';
import SearchScreen from '@/components/search-screen';
import { categories } from '@/data/products';

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const category = categories.find((item) => item.id === id);
  return (
    <>
      <Stack.Screen options={{ title: category?.label ?? 'Kategorie' }} />
      <SearchScreen initialCategory={category?.id} />
    </>
  );
}
