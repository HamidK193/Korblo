import { useLanguage } from "./locales/LanguageProvider";
import { categoryLabel, compactCategoryLabel } from "./locales/catalogLabels";
import type { ReactNode } from "react";
import { categories } from "./data";
import { CategoryIcon, WHITE, categoryTint } from "./categoryIcons";
import { ScrollRail } from "./ScrollRail";

// Pastellkreise mit Linien-Symbolen, die 14 Gänge („Sonstiges“ nur unter „Alle“).
// wrap: alle Kategorien als Raster (Suche ohne Suchwort) statt als Reihe zum Wischen (Start).
export function CategoryCircles({ activeId, onChoose, wrap = false, limit }: { activeId?: string; onChoose: (categoryId: string) => void; wrap?: boolean; limit?: number }) {
  const { t, language } = useLanguage();
  const circles = (
      <nav id={wrap ? "search-category-tiles" : undefined} className={wrap ? "category-circles wrap" : "category-circles"} aria-label={t("search.categories")}>
        {categories.filter((category) => category.id !== "Sonstiges").slice(0, limit).map((category) => {
          const tint = categoryTint(category.slug);
          return (
            <button
              key={category.id}
              type="button"
              className={activeId === category.id ? "category-circle active" : "category-circle"}
              onClick={() => onChoose(category.id)}
              aria-pressed={activeId === category.id}
              title={categoryLabel(t, category)}
            >
              <span className={tint === WHITE ? "circle outlined" : "circle"} style={{ background: tint }}>
                <CategoryIcon slug={category.slug} size={26} />
              </span>
              <span className="circle-label">{compactCategoryLabel(t, language, category, wrap)}</span>
            </button>
          );
        })}
      </nav>
  );
  return wrap ? circles : <ScrollRail label={t("search.categories")} className="rail-circles">{circles}</ScrollRail>;
}

// level 1: Hauptüberschrift einer Seite (Suche, Kategorie); jede Seite braucht genau eine h1 (Bedienungshilfen).
export function SectionHead({ id, title, meta, action, level = 2 }: { id: string; title: string; meta?: string; action?: ReactNode; level?: 1 | 2 }) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className="section-head">
      <div>
        <Heading id={id} className="display-title">{title}</Heading>
        {meta ? <p className="muted">{meta}</p> : null}
      </div>
      {action}
    </div>
  );
}
