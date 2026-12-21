import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { translator } from "./locales/messages";
import type { Language } from "./locales/preferences";

// Korblo Plus auf der Website: Preise und Vergleich wie in der App (mobile/src/app/plus.tsx)
// und in docs/MONETARISIERUNG.md. Abschließen geht erst mit den Store-Apps (RevenueCat);
// die Website zeigt Angebot und Status, verkauft aber selbst nichts.

// Kauf freigeschaltet? Erst wenn App Store / Google Play Plus anbieten.
export const PLUS_PURCHASE_AVAILABLE = false;

export type PlusPlan = "jahr" | "monat";

export const PLUS_PLANS: Record<PlusPlan, { title: string; price: string; period: string; note?: string; offer?: string }> = {
  jahr: { title: "Jährlich", price: "12,99 €", period: "pro Jahr", note: "1,08 € pro Monat · 45 % sparen", offer: "Zum Start: erstes Jahr 9,99 €" },
  monat: { title: "Monatlich", price: "1,99 €", period: "pro Monat" }
};

// Preisalarme und der grundlegende Preisverlauf stehen in Apps und Web zur Verfügung.
export const PLUS_BENEFITS: { label: string; text: string }[] = [
  { label: "Werbefrei", text: "Keine Anzeigen in App und Website" },
  { label: "Unbegrenzte Preisalarme", text: "Statt 3 kostenlosen · in App und Website" },
  { label: "Familie bis 6", text: "Alle Körbe live geteilt" },
  { label: "12 Monate Preisverlauf", text: "Statt 8 Wochen · in der App" }
];

// Grenzen nach docs/MONETARISIERUNG.md (Betreiberentscheidung 08.12.2026): [Funktion, kostenlos, Plus].
export const PLUS_COMPARISON: [string, string, string][] = [
  ["Preisvergleich & Korb", "✓", "✓"],
  ["Preise melden", "✓", "✓"],
  ["Korb als Kopie senden", "✓", "✓"],
  ["Personen pro Gruppe", "2", "bis 6"],
  ["Gruppen (Familie, WG)", "1", "bis 3"],
  ["Live geteilte Körbe", "1", "unbegrenzt"],
  ["Wer kauft gerade was", "–", "✓"],
  ["Preisalarme", "3", "unbegrenzt"],
  ["Preisverlauf", "8 Wochen", "12 Monate in der App"],
  ["Aufteilen auf Märkte", "2", "3"],
  ["Ersparnis-Statistik", "Monat", "ausführlich"],
  ["Werbefrei", "–", "✓"]
];

// Plus-Status des angemeldeten Kontos (Server: public.my_plus(), Migration …_plus_grants.sql).
// „freigabe“ = ohne Abo freigeschaltet (Betreiber, Testkonten); „testphase“ = Plus für alle bis zur
// Bezahlschranke (Migration …_plus_open_phase.sql); „abo“ folgt mit den Stores.
export type PlusStatus = { active: boolean; source: "freigabe" | "testphase" | "abo" | null; until: string | null };
export const NO_PLUS: PlusStatus = { active: false, source: null, until: null };

export function parsePlusStatus(value: unknown, now = Date.now()): PlusStatus {
  if (!value || typeof value !== "object") return NO_PLUS;
  const raw = value as { active?: unknown; source?: unknown; until?: unknown };
  if (raw.active !== true) return NO_PLUS;
  const source = raw.source === "abo" || raw.source === "testphase" ? raw.source : "freigabe";
  const until = typeof raw.until === "string" && raw.until ? raw.until : null;
  if (until && new Date(until).getTime() <= now) return NO_PLUS;
  return { active: true, source, until };
}

// „31.12.26“ bzw. null für unbefristet. valid_until ist der Beginn des Folgetags.
export function plusUntilText(until: string | null): string | null {
  if (!until) return null;
  const last = new Date(new Date(until).getTime() - 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(last.getDate())}.${pad(last.getMonth() + 1)}.${String(last.getFullYear()).slice(2)}`;
}

// Kurzer Satz zum Status, z. B. „Ohne Abo freigeschaltet, gültig bis 31.12.26.“
export function plusStatusText(status: PlusStatus, language: Language = "de"): string {
  const t = translator(language);
  if (!status.active) return t("plus.status.free");
  const until = plusUntilText(status.until);
  const prefix = t(status.source === "abo" ? "plus.status.subscription" : status.source === "testphase" ? "plus.status.trial" : "plus.status.grant");
  return until
    ? t("plus.status.until", { status: prefix, date: until })
    : t(status.source === "testphase" ? "plus.status.trial.open" : "plus.status.open", { status: prefix });
}

// Lädt den Status nach jeder Anmeldung; abgemeldet oder bei Fehlern gilt: kein Plus.
// Vorschau-Build: Adressen, die mit „plus“ beginnen, haben Plus (zum Prüfen der Anzeige).
export function usePlusStatus(loadClient: (() => Promise<SupabaseClient | null>) | null, user: { id: string; email: string | null } | null, preview: boolean): PlusStatus {
  const [status, setStatus] = useState<{ userId?: string; value: PlusStatus }>({ value: NO_PLUS });
  const userId = user?.id;
  const email = user?.email ?? "";

  useEffect(() => {
    if (!userId) return;
    let active = true;
    if (preview) {
      setStatus({ userId, value: email.startsWith("plus") ? { active: true, source: "freigabe", until: null } : NO_PLUS });
      return;
    }
    if (!loadClient) return;
    loadClient()
      .then((client) => client?.rpc("my_plus"))
      .then((result) => {
        if (active && result && !result.error) setStatus({ userId, value: parsePlusStatus(result.data) });
      }, () => undefined);
    return () => {
      active = false;
    };
  }, [loadClient, userId, email, preview]);

  return userId && status.userId === userId ? status.value : NO_PLUS;
}
