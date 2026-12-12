import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useSyncExternalStore } from 'react';

import { chains, type StoreId } from '@/data/stores';
import { supabase } from '@/lib/supabase';
import { withTimeout } from '@/lib/timeout';

// Markt-Logos nur aus der Datenbank: Tabelle chain_logos mit Bildern im öffentlichen Bucket logos
// (Betreiberentscheidung 12.12.2026). Die App bringt keine Logos mit. Bis die Liste da ist, ohne Netz
// oder ohne Eintrag zeigt StoreBadge ein Kürzel in Kettenfarbe (data/chain-badges.ts). Ein neues
// Logo braucht so keine neue App-Version. Die zuletzt geladene Liste liegt auf dem Gerät und
// erscheint beim Start sofort; danach erneuert die Datenbank sie einmal je Start.
const FETCH_TIMEOUT_MS = 8_000;
export const CHAIN_LOGOS_KEY = 'korblo-chain-logos-v1';

export type ChainLogos = ReadonlyMap<StoreId, string>;

const KNOWN = new Set<string>(chains.map((chain) => chain.id));

// Nur bekannte Ketten mit https-Adresse übernehmen; alles andere gilt als „keine Liste“.
export function parseChainLogos(rows: unknown): ChainLogos | undefined {
  if (!Array.isArray(rows)) return undefined;
  const result = new Map<StoreId, string>();
  for (const row of rows as Record<string, unknown>[]) {
    const id = row?.chain_id;
    const url = row?.logo_url;
    if (typeof id !== 'string' || !KNOWN.has(id)) continue;
    if (typeof url !== 'string' || !url.startsWith('https://')) continue;
    result.set(id as StoreId, url);
  }
  return result;
}

let logos: ChainLogos | undefined;
let loading = false;
let fetched = false;
let storedRead = false;
const listeners = new Set<() => void>();

function publish(next: ChainLogos) {
  logos = next;
  listeners.forEach((listener) => listener());
}

function rowsOf(list: ChainLogos) {
  return [...list].map(([chainId, url]) => ({ chain_id: chainId, logo_url: url }));
}

// Bilder vorab in den Speicher des Geräts laden, damit sie ohne Nachrutschen erscheinen.
function prefetch(list: ChainLogos) {
  const urls = [...list.values()];
  if (!urls.length || typeof Image.prefetch !== 'function') return;
  Image.prefetch(urls, 'disk').catch(() => undefined);
}

async function loadStored() {
  if (storedRead) return;
  storedRead = true;
  try {
    const raw = await AsyncStorage.getItem(CHAIN_LOGOS_KEY);
    const stored = raw ? parseChainLogos(JSON.parse(raw)) : undefined;
    // Kam die Liste aus dem Netz schon an, gilt sie.
    if (stored && !fetched) publish(stored);
  } catch {
    // Kein oder kaputter Speicher: Kürzel bis zur Antwort der Datenbank.
  }
}

async function loadLogos() {
  if (loading || fetched || !supabase) return;
  loading = true;
  try {
    const controller = new AbortController();
    const { data, error } = await withTimeout(
      Promise.resolve(supabase.from('chain_logos').select('chain_id,logo_url').abortSignal(controller.signal)),
      FETCH_TIMEOUT_MS,
      () => controller.abort(),
    );
    // Fehlt die Tabelle oder gibt es einen Fehler, bleibt die gespeicherte bzw. leere Liste.
    const next = error ? undefined : parseChainLogos(data);
    if (next) {
      fetched = true;
      publish(next);
      prefetch(next);
      AsyncStorage.setItem(CHAIN_LOGOS_KEY, JSON.stringify(rowsOf(next))).catch(() => undefined);
    }
  } catch {
    // Offline: beim nächsten Anzeigen neu versuchen.
  } finally {
    loading = false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadStored();
  void loadLogos();
  return () => {
    listeners.delete(listener);
  };
}

const snapshot = () => logos;

// Logo-Adresse einer Kette aus der Datenbank oder undefined (dann zeigt StoreBadge das Kürzel).
export function useChainLogo(storeId: StoreId): string | undefined {
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  return current?.get(storeId);
}

// Nur für Tests: Zustand des Moduls zurücksetzen.
export function resetChainLogosForTests() {
  logos = undefined;
  loading = false;
  fetched = false;
  storedRead = false;
}
