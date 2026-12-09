import { categories } from "./data";

// Linien-Symbole je Kategorie wie in der App (mobile/src/components/category-icon.tsx),
// 24er Raster, Strich 1,8.
type Shape = { paths: string[]; circles?: [number, number, number][] };

const SHAPES: Record<string, Shape> = {
  "obst-gemuese": { paths: ["M12 7.5V5M12 5c1-1.5 3-2 4.5-1.5"], circles: [[12, 14, 6.5]] },
  "brot-backwaren": { paths: ["M5 11a7 4.5 0 0 1 14 0v8H5z", "M9.5 11.5v3M14.5 11.5v3"] },
  "molkerei-eier": { paths: ["M8 3h8v3l2 3v12H6V9l2-3z", "M6 9h12"] },
  kaese: { paths: ["M3 10l11-5 7 5v9H3z", "M3 10h18"], circles: [[8, 14.5, 1.4], [15, 15, 1.8]] },
  "fleisch-fisch": { paths: ["M3 12c3-4.5 9-6 14-2l4-3v10l-4-3c-5 4-11 2.5-14-2z"], circles: [[8, 11.5, 0.8]] },
  vegan: { paths: ["M5 19c0-8 5-14 14-14 0 9-6 14-14 14z", "M5 19l8-8"] },
  tiefkuehl: { paths: ["M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9", "M9.5 4.5L12 6.5l2.5-2M9.5 19.5L12 17.5l2.5 2"] },
  "fertiges-feinkost": { paths: ["M4 11h16a8 8 0 0 1-16 0z", "M9.5 8c0-1.5 1-2 1-3.5M13.5 8c0-1.5 1-2 1-3.5"] },
  vorrat: { paths: ["M8 4h8v3H8z", "M7 7h10v13H7z", "M7 12h10"] },
  fruehstueck: { paths: ["M5 10h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z", "M16 11h1.5a2.5 2.5 0 0 1 0 5H16", "M9 4c0 1.5-1 2-1 3.5M12.5 4c0 1.5-1 2-1 3.5"] },
  "suesses-snacks": { paths: ["M7.8 10.3L4 8v8l3.8-2.3M16.2 10.3L20 8v8l-3.8-2.3"], circles: [[12, 12, 4.5]] },
  getraenke: { paths: ["M9 3h6M10 3v4l-3 4v10h10V11l-3-4V3", "M7 14h10"] },
  "drogerie-haushalt": { paths: ["M7 11a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v9H7z", "M11 9V6h2v3", "M12 6V3.5M12 3.5H8.5"] },
  baby: {
    paths: ["M6 11.5c0-1.5 2.5-2.5 6-2.5s6 1 6 2.5-2.5 2.5-6 2.5-6-1-6-2.5z", "M10.5 9c0-3 .5-5 1.5-5s1.5 2 1.5 5"],
    circles: [[12, 17.5, 3]]
  },
  tier: {
    paths: ["M8 17.5c0-3 2-5.5 4-5.5s4 2.5 4 5.5c0 2-1.8 2.5-4 2.5s-4-.5-4-2.5z"],
    circles: [[6.5, 10.5, 1.7], [10, 6.5, 1.7], [14, 6.5, 1.7], [17.5, 10.5, 1.7]]
  },
  sonstiges: { paths: ["M4 8l8-4 8 4v9l-8 4-8-4z", "M4 8l8 4 8-4", "M12 12v9"] }
};

// Pastellfarbe je Kategorie wie in der App; Nachbarn in der Reihe unterscheiden sich.
// CSS-Variablen aus shop.css, damit Hell und Dunkel je eigene Töne haben.
const MINT = "var(--tint-mint)";
const BUTTER = "var(--tint-butter)";
const PEACH = "var(--tint-peach)";
const LAVENDER = "var(--tint-lavender)";
export const WHITE = "var(--tint-white)";
const TILE = "var(--tint-tile)";
const TINTS: Record<string, string> = {
  "obst-gemuese": MINT,
  "brot-backwaren": PEACH,
  "molkerei-eier": BUTTER,
  kaese: LAVENDER,
  "fleisch-fisch": WHITE,
  vegan: MINT,
  tiefkuehl: LAVENDER,
  "fertiges-feinkost": PEACH,
  vorrat: WHITE,
  fruehstueck: BUTTER,
  "suesses-snacks": PEACH,
  getraenke: LAVENDER,
  "drogerie-haushalt": MINT,
  baby: BUTTER,
  tier: PEACH,
  sonstiges: WHITE
};

function normalizeKey(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();
}

// Alte Namen aus Zwischenspeichern und Listen, z. B. „Vorratsschrank“ (heute „Kochen & Backen“).
const LEGACY_NAMES: [string, string][] = [["Vorratsschrank", "vorrat"]];

const slugByName = new Map([
  ...categories.flatMap((category) => [
    [normalizeKey(category.id), category.slug],
    [normalizeKey(category.slug), category.slug]
  ]),
  ...LEGACY_NAMES.map(([name, slug]) => [normalizeKey(name), slug])
] as [string, string][]);

// Kategorie-Name („Milch, Molkerei & Eier“) oder Kennung („molkerei-eier“) → Kennung.
export function categorySlug(category: string | null | undefined) {
  return slugByName.get(normalizeKey(category ?? "")) ?? "sonstiges";
}

// Mit `surface` (Bildfläche auf weißer Karte) wird Weiß zu einem hellen Ton, damit die Fläche nicht leer wirkt.
export function categoryTint(slug: string, { surface = false }: { surface?: boolean } = {}) {
  const tint = TINTS[slug] ?? WHITE;
  return surface && tint === WHITE ? TILE : tint;
}

export function CategoryIcon({ slug, size = 26 }: { slug: string; size?: number }) {
  const shape = SHAPES[slug] ?? SHAPES.sonstiges;
  return (
    <svg
      aria-hidden="true"
      className="category-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shape.paths.map((d) => <path key={d} d={d} />)}
      {shape.circles?.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />)}
    </svg>
  );
}
