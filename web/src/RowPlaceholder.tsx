import { useEffect, useRef } from "react";

// Platzhalter einer Startreihe (Messung 14.12.2026, 390 px, gedrosseltes Netz): Er hält die Höhe einer Reihe
// frei, bis ihre Bilder geladen sind, damit nichts darunter springt (CLS). Kommt er in die Nähe des
// sichtbaren Bereichs, meldet er das; erst dann lädt die Seite die Bilder dieser Reihe.
export function RowPlaceholder({ row, onNear }: { row: string; onNear: (row: string) => void }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      onNear(row);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      onNear(row);
    }, { rootMargin: "600px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [row, onNear]);
  return (
    <section ref={ref} className="home-section home-row-placeholder" aria-hidden="true">
      <span className="home-row-placeholder-title" />
      <span className="home-row-placeholder-cards">
        <span /><span /><span />
      </span>
    </section>
  );
}
