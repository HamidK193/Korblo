import { useSyncExternalStore } from "react";
import { supabase } from "./supabase";

// KI-Bilder der Basics nur aus der Datenbank (Tabelle basic_images, Bucket packshots; Betreiberentscheidung
// 11.12.2026): Die Website bringt keine eigenen Bilder mehr mit. Bis die Liste geladen ist (oder ohne Netz),
// zeigen die Karten das Seed-Bild bzw. die Schrift-Kachel.
export type BasicImageRow = { basic_type: string; image_url: string; thumb_url: string };

let images: ReadonlyMap<string, { full: string; thumb: string }> = new Map();
let version = 0;
let started = false;
const listeners = new Set<() => void>();

// Nur gültige Zeilen mit https-Adressen übernehmen.
export function setBasicImages(rows: readonly BasicImageRow[]) {
  images = new Map(rows
    .filter((row) => /^[a-z0-9_]{1,64}$/.test(row.basic_type) && row.image_url?.startsWith("https://") && row.thumb_url?.startsWith("https://"))
    .map((row) => [row.basic_type, { full: row.image_url, thumb: row.thumb_url }]));
  version += 1;
  listeners.forEach((listener) => listener());
}

export function loadBasicImages() {
  if (started || !supabase) return;
  started = true;
  void supabase.from("basic_images").select("basic_type,image_url,thumb_url").then(({ data, error }) => {
    if (error || !data) {
      started = false; // beim nächsten Aufruf neu versuchen
      return;
    }
    setBasicImages(data as BasicImageRow[]);
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Lädt die Liste beim ersten Aufruf und rendert neu, sobald sie da ist (als useMemo-Abhängigkeit nutzbar).
export function useBasicImagesVersion(): number {
  loadBasicImages();
  return useSyncExternalStore(subscribe, () => version, () => version);
}

export function kiBasicImageUrl(id: string, { thumb = false }: { thumb?: boolean } = {}): string | undefined {
  const entry = images.get(id);
  return entry ? (thumb ? entry.thumb : entry.full) : undefined;
}
