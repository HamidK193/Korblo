import { useSyncExternalStore } from "react";
import { chains, type ChainId } from "./chains";
import { supabase } from "./supabase";

// Markt-Logos nur aus der Datenbank: Tabelle chain_logos mit Bildern im öffentlichen Bucket logos
// (Betreiberentscheidung 12.12.2026, wie mobile/src/lib/chain-logos.ts). Die Website bringt keine
// Logos mit. Bis die Liste da ist, ohne Netz oder ohne Eintrag zeigt ChainLogo das Kürzel in
// Kettenfarbe (CHAIN_BADGES). Die zuletzt geladene Liste liegt im Browser und erscheint sofort;
// danach erneuert die Datenbank sie einmal je Seitenaufruf.
export const CHAIN_LOGOS_KEY = "korblo-chain-logos-v1";
const FETCH_TIMEOUT_MS = 8_000;

export type ChainLogos = ReadonlyMap<ChainId, string>;

// Ersatz für fehlende Logos: Kürzel in Kettenfarbe (Farben wie in der Android-App,
// mobile/src/data/chain-badges.ts; Kontrast mindestens 4,5:1).
export type ChainBadge = { short: string; bg: string; fg: string };

export const CHAIN_BADGES: Record<ChainId, ChainBadge> = {
  lidl: { short: "Li", bg: "#0050AA", fg: "#FFF000" },
  aldi: { short: "AS", bg: "#00005F", fg: "#FFFFFF" },
  aldi_nord: { short: "AN", bg: "#FFFFFF", fg: "#202878" },
  rewe: { short: "Re", bg: "#CC071E", fg: "#FFFFFF" },
  edeka: { short: "E", bg: "#027ABF", fg: "#FFFFFF" },
  kaufland: { short: "K", bg: "#FFFFFF", fg: "#E00810" },
  penny: { short: "P", bg: "#CD1414", fg: "#FFFFFF" },
  netto: { short: "N", bg: "#FFE000", fg: "#B0000F" },
  norma: { short: "No", bg: "#FFCC33", fg: "#A00010" },
  combi: { short: "Co", bg: "#E30613", fg: "#FFFFFF" }
};

const KNOWN = new Set<string>(chains.map((chain) => chain.id));

// Nur bekannte Ketten mit https-Adresse übernehmen; alles andere gilt als „keine Liste“.
export function parseChainLogos(rows: unknown): ChainLogos | undefined {
  if (!Array.isArray(rows)) return undefined;
  const result = new Map<ChainId, string>();
  for (const row of rows as Record<string, unknown>[]) {
    const id = row?.chain_id;
    const url = row?.logo_url;
    if (typeof id !== "string" || !KNOWN.has(id)) continue;
    if (typeof url !== "string" || !url.startsWith("https://")) continue;
    result.set(id as ChainId, url);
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

function readStored() {
  if (storedRead) return;
  storedRead = true;
  try {
    const raw = window.localStorage.getItem(CHAIN_LOGOS_KEY);
    const stored = raw ? parseChainLogos(JSON.parse(raw)) : undefined;
    if (stored && !fetched) logos = stored;
  } catch {
    // Kein oder kaputter Speicher: Kürzel bis zur Antwort der Datenbank.
  }
}

async function loadLogos() {
  if (loading || fetched || !supabase) return;
  loading = true;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const { data, error } = await supabase.from("chain_logos").select("chain_id,logo_url").abortSignal(controller.signal);
    // Fehlt die Tabelle oder gibt es einen Fehler, bleibt die gespeicherte bzw. leere Liste.
    const next = error ? undefined : parseChainLogos(data);
    if (next) {
      fetched = true;
      publish(next);
      try {
        const rows = [...next].map(([chain_id, logo_url]) => ({ chain_id, logo_url }));
        window.localStorage.setItem(CHAIN_LOGOS_KEY, JSON.stringify(rows));
      } catch {
        // Speicher voll oder gesperrt: nur diesmal ohne Zwischenspeicher.
      }
    }
  } catch {
    // Offline: beim nächsten Anzeigen neu versuchen.
  } finally {
    window.clearTimeout(timer);
    loading = false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadLogos();
  return () => {
    listeners.delete(listener);
  };
}

function snapshot() {
  readStored();
  return logos;
}

const serverSnapshot = () => undefined;

// Alle Logo-Adressen aus der Datenbank (oder undefined, solange keine Liste da ist).
export function useChainLogos(): ChainLogos | undefined {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

// Logo-Adresse einer Kette aus der Datenbank oder undefined (dann zeigt ChainLogo das Kürzel).
export function useChainLogo(chainId: ChainId | undefined): string | undefined {
  const current = useChainLogos();
  return chainId ? current?.get(chainId) : undefined;
}

// Nur für Tests: Zustand des Moduls zurücksetzen.
export function resetChainLogosForTests() {
  logos = undefined;
  loading = false;
  fetched = false;
  storedRead = false;
  listeners.clear();
}
