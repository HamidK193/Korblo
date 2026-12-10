import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ImageSource } from 'expo-image';
import { useSyncExternalStore } from 'react';

import { KI_BASIC_HASHES, KI_BASIC_IMAGES } from '@/data/ki-basics';
import { withTimeout } from '@/lib/timeout';

// KI-Bilder der Standardprodukte (Basics): eingebaut in die App und zusätzlich auf korblo.de.
// korblo.de/ki-basics/manifest.json nennt je Bild eine Prüfsumme (scripts/install_basic_images.py).
// Weicht sie vom eingebauten Bild ab oder ist das Bild neu, lädt die App es von korblo.de nach; ein
// dort entferntes Bild (z. B. fehlerhaft) zeigt sie nicht mehr. So braucht ein neues oder getauschtes
// Basics-Bild keine neue App-Version (Betreiberwunsch 10.12.2026). Ohne Netz gilt das eingebaute Bild.
export const KI_BASICS_BASE_URL = 'https://korblo.de/ki-basics';
const MANIFEST_URL = `${KI_BASICS_BASE_URL}/manifest.json`;
const STORAGE_KEY = 'korblo-ki-basics-manifest-v1';
const FETCH_TIMEOUT_MS = 8_000;

export type KiBasicManifest = Readonly<Record<string, string>>;
export type KiBasicImage = { source: ImageSource | number; fallback?: number };

const HASH = /^[0-9a-f]{6,64}$/;
const ID = /^[a-z0-9_]{1,64}$/;

// Nur gültige Einträge übernehmen; alles andere gilt als „kein Manifest“.
export function parseManifest(value: unknown): KiBasicManifest | undefined {
  const images = (value as { images?: unknown } | null)?.images;
  if (!images || typeof images !== 'object' || Array.isArray(images)) return undefined;
  const result: Record<string, string> = {};
  for (const [id, hash] of Object.entries(images)) {
    if (ID.test(id) && typeof hash === 'string' && HASH.test(hash)) result[id] = hash;
  }
  return result;
}

// Welches Bild für einen Basics-Typ? Ohne Manifest das eingebaute; mit Manifest das eingebaute, wenn die
// Prüfsumme passt, sonst das Bild von korblo.de (das eingebaute bleibt Ersatz bei Ladefehlern).
export function resolveKiBasicImage(
  id: string,
  manifest: KiBasicManifest | undefined,
  bundled: Readonly<Record<string, number>> = KI_BASIC_IMAGES,
  bundledHashes: Readonly<Record<string, string>> = KI_BASIC_HASHES,
): KiBasicImage | undefined {
  const local = bundled[id];
  if (!manifest) return local === undefined ? undefined : { source: local };
  const remote = manifest[id];
  if (!remote) return undefined;
  if (local !== undefined && bundledHashes[id] === remote) return { source: local };
  return { source: { uri: `${KI_BASICS_BASE_URL}/${id}.jpg?v=${remote}`, cacheKey: `ki-basic-${id}-${remote}` }, fallback: local };
}

let manifest: KiBasicManifest | undefined;
let started = false;
const listeners = new Set<() => void>();

function publish(next: KiBasicManifest | undefined) {
  manifest = next;
  listeners.forEach((listener) => listener());
}

async function loadManifest() {
  const cached = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  if (cached && !manifest) {
    try {
      publish(parseManifest(JSON.parse(cached)));
    } catch {
      // Kaputter Zwischenspeicher: ignorieren, gleich neu laden.
    }
  }
  try {
    const controller = new AbortController();
    const response = await withTimeout(fetch(MANIFEST_URL, { signal: controller.signal }), FETCH_TIMEOUT_MS, () => controller.abort());
    if (!response.ok) return;
    const json: unknown = await response.json();
    const next = parseManifest(json);
    if (!next) return;
    publish(next);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ images: next })).catch(() => undefined);
  } catch {
    // Offline oder korblo.de nicht erreichbar: eingebaute bzw. zuletzt bekannte Bilder.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    void loadManifest();
  }
  return () => listeners.delete(listener);
}

const snapshot = () => manifest;

// KI-Bild eines Basics-Typs oder undefined, wenn es keins gibt.
export function useKiBasicImage(id: string | undefined): KiBasicImage | undefined {
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  return id ? resolveKiBasicImage(id, current) : undefined;
}
