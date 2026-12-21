import { categories, type ProductCategory } from "../data";
import { formatPackageSize } from "../format";
import { messages, type MessageKey, type Translate } from "./messages";
import type { Language } from "./preferences";

// Die deutsche Bezeichnung bleibt Teil des bisherigen Datenvertrags.
export function categoryLabel(t: Translate, category: ProductCategory) {
  const key = `category.${category.slug}`;
  return key in messages ? t(key as MessageKey) : category.label;
}

export function categoryLabelFromId(t: Translate, categoryId: string) {
  const category = categories.find(({ id, slug, label }) => id === categoryId || slug === categoryId || label === categoryId);
  return category ? categoryLabel(t, category) : categoryId;
}

const productTypeKeys = new Map<string, MessageKey>();
for (const [key, translations] of Object.entries(messages)) {
  if (key.startsWith("productType.")) productTypeKeys.set(translations[0], key as MessageKey);
}

export function productTypeLabel(t: Translate, type: string) {
  const key = productTypeKeys.get(type);
  return key ? t(key) : categoryLabelFromId(t, type);
}

export function compactCategoryLabel(t: Translate, language: Language, category: ProductCategory, wrap: boolean) {
  if (language === "de") return wrap && category.slug === "fleisch-fisch" ? "Fleisch & Fisch" : category.shortLabel;
  return categoryLabel(t, category);
}

export function localizedUnit(t: Translate, unit: string) {
  return unit === "Stück" ? t("price.unit.piece") : unit;
}

export function localizedPackage(t: Translate, value: string | null | undefined) {
  return formatPackageSize(value).replace(/(\d\s+)Stück$/u, (_, amount: string) => amount + localizedUnit(t, "Stück"));
}
