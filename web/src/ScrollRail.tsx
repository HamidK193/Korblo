import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

// Waagerechte Leiste (Kategorien, Märkte, Karten) mit Pfeilknöpfen für Maus und Tastatur.
// Die Leiste selbst ist das erste Kind; auf Touch-Geräten blendet CSS die Pfeile aus (dort wischt man).
export function ScrollRail({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const prevButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const [edges, setEdges] = useState({ prev: false, next: false });

  useEffect(() => {
    const scroller = wrap.current?.firstElementChild;
    if (!(scroller instanceof HTMLElement)) return;
    const update = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      const prev = scroller.scrollLeft > 2;
      const next = scroller.scrollLeft < max - 2;
      // Verschwindet der Pfeil mit dem Fokus, wandert der Fokus zum anderen Pfeil.
      if (!prev && document.activeElement === prevButton.current) nextButton.current?.focus();
      if (!next && document.activeElement === nextButton.current) prevButton.current?.focus();
      setEdges((current) => (current.prev === prev && current.next === next ? current : { prev, next }));
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    resize?.observe(scroller);
    const mutation = typeof MutationObserver === "undefined" ? null : new MutationObserver(update);
    mutation?.observe(scroller, { childList: true, subtree: true });
    return () => {
      scroller.removeEventListener("scroll", update);
      resize?.disconnect();
      mutation?.disconnect();
    };
  }, []);

  function scroll(direction: -1 | 1) {
    const scroller = wrap.current?.firstElementChild;
    if (!(scroller instanceof HTMLElement)) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    scroller.scrollBy({ left: direction * Math.max(160, scroller.clientWidth * 0.8), behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <div className={className ? `scroll-rail ${className}` : "scroll-rail"} ref={wrap}>
      {children}
      <button
        ref={prevButton}
        type="button"
        className={edges.prev ? "rail-arrow prev" : "rail-arrow prev is-hidden"}
        aria-label={`${label} nach links scrollen`}
        onClick={() => scroll(-1)}
      >
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <button
        ref={nextButton}
        type="button"
        className={edges.next ? "rail-arrow next" : "rail-arrow next is-hidden"}
        aria-label={`${label} nach rechts scrollen`}
        onClick={() => scroll(1)}
      >
        <ChevronRight size={20} aria-hidden="true" />
      </button>
    </div>
  );
}
