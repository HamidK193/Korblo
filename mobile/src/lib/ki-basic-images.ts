import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { supabase } from '@/lib/supabase';
import { withTimeout } from '@/lib/timeout';

// KI-Bilder der Standardprodukte (Basics) nur aus der Datenbank: Tabelle basic_images mit Bildern im
// Bucket packshots (Betreiberentscheidung 11.12.2026). Die App bringt keine eigenen Bilder mit und legt keine
// Bilder selbst ab; bis die Liste geladen ist oder ohne Netz zeigt sie das Kategorie-Symbol bzw. die
// Schrift-Kachel. Ein neues oder getauschtes Bild braucht so keine neue App-Version.
// Die zuletzt geladene Liste liegt auf dem Gerät und erscheint beim Start sofort (nichts rutscht nach);
// danach erneuert die Datenbank sie einmal je Start.
const FETCH_TIMEOUT_MS = 8_000;
export const BASIC_IMAGES_KEY = 'korblo-basic-images-v1';
const ID = /^[a-z0-9_]{1,64}$/;

export type KiBasicImage = { source: { uri: string }; thumb: { uri: string } };
export type KiBasicImages = ReadonlyMap<string, KiBasicImage>;

// Nur gültige Zeilen mit https-Adressen übernehmen; alles andere gilt als „keine Liste“.
export function parseBasicImages(rows: unknown): KiBasicImages | undefined {
  if (!Array.isArray(rows)) return undefined;
  const result = new Map<string, KiBasicImage>();
  for (const row of rows as Record<string, unknown>[]) {
    const id = row?.basic_type;
    const full = row?.image_url;
    const thumb = row?.thumb_url;
    if (typeof id !== 'string' || !ID.test(id)) continue;
    if (typeof full !== 'string' || !full.startsWith('https://')) continue;
    if (typeof thumb !== 'string' || !thumb.startsWith('https://')) continue;
    result.set(id, { source: { uri: full }, thumb: { uri: thumb } });
  }
  return result;
}

let images: KiBasicImages | undefined;
let loading = false;
let fetched = false;
let storedRead = false;
const listeners = new Set<() => void>();

function publish(next: KiBasicImages) {
  images = next;
  listeners.forEach((listener) => listener());
}

// Zeilen in der Form der Tabelle, damit parseBasicImages auch den gespeicherten Stand prüft.
function rowsOf(list: KiBasicImages) {
  return [...list].map(([id, image]) => ({ basic_type: id, image_url: image.source.uri, thumb_url: image.thumb.uri }));
}

async function loadStored() {
  if (storedRead) return;
  storedRead = true;
  try {
    const raw = await AsyncStorage.getItem(BASIC_IMAGES_KEY);
    const stored = raw ? parseBasicImages(JSON.parse(raw)) : undefined;
    // Kam die Liste aus dem Netz schon an, gilt sie.
    if (stored && !fetched) publish(stored);
  } catch {
    // Kein oder kaputter Speicher: auf das Netz warten.
  }
}

async function loadImages() {
  if (loading || fetched || !supabase) return;
  loading = true;
  try {
    const controller = new AbortController();
    const { data, error } = await withTimeout(
      Promise.resolve(supabase.from('basic_images').select('basic_type,image_url,thumb_url').abortSignal(controller.signal)),
      FETCH_TIMEOUT_MS,
      () => controller.abort(),
    );
    const next = error ? undefined : parseBasicImages(data);
    if (next) {
      fetched = true;
      publish(next);
      AsyncStorage.setItem(BASIC_IMAGES_KEY, JSON.stringify(rowsOf(next))).catch(() => undefined);
    }
  } catch {
    // Offline oder Datenbank nicht erreichbar: beim nächsten Anzeigen neu versuchen.
  } finally {
    loading = false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadStored();
  void loadImages();
  return () => listeners.delete(listener);
}

const snapshot = () => images;

// KI-Bild eines Basics-Typs aus der Datenbank oder undefined, solange es keins gibt.
export function useKiBasicImage(id: string | undefined): KiBasicImage | undefined {
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  return id ? current?.get(id) : undefined;
}

// Alle KI-Bilder der Basics-Typen (Start zeigt nur Karten mit Bild, auch bei Produkttypen).
export function useKiBasicImages(): KiBasicImages | undefined {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
