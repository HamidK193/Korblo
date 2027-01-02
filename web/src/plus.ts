import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

// Geplante reguläre Store-Preise für Deutschland. Im Web gibt es keinen Checkout.
export const PLUS_PLANS = [
  { id: "year", price: "9,99\u00a0€" },
  { id: "month", price: "0,99\u00a0€" }
] as const;

// Plus-Status des angemeldeten Kontos (Server: public.my_plus(), Migration …_plus_grants.sql).
// „freigabe“ = ohne Abo freigeschaltet (Betreiber, Testkonten); „testphase“ = Plus für alle bis zur
// Bezahlschranke (Migration …_plus_open_phase.sql); „abo“ folgt mit den Stores.
export type PlusStatus = { active: boolean; source: "freigabe" | "testphase" | "abo" | null; until: string | null };
export const NO_PLUS: PlusStatus = { active: false, source: null, until: null };
export type PlusStatusPhase = "loading" | "ready" | "error";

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
export function plusStatusText(status: PlusStatus): string {
  if (!status.active) return "Du nutzt Korblo kostenlos.";
  const until = plusUntilText(status.until);
  const prefix = status.source === "abo" ? "Abo aktiv" : status.source === "testphase" ? "Testphase: Plus für alle" : "Ohne Abo freigeschaltet";
  const open = status.source === "testphase" ? "bis auf Weiteres" : "unbefristet";
  return `${prefix}, ${until ? `gültig bis ${until}` : open}.`;
}

// Rechte weiterhin erst nach serverseitiger Bestätigung anwenden. Die Plus-Seite unterscheidet den Abruf von „kein Plus“.
export function usePlusStatus(loadClient: (() => Promise<SupabaseClient | null>) | null, user: { id: string; email: string | null } | null, preview: boolean): { status: PlusStatus; phase: PlusStatusPhase; retry?: () => void } {
  const [read, setRead] = useState<{ userId: string; attempt: number; status: PlusStatus; phase: "ready" | "error" }>();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((previous) => previous + 1), []);
  const userId = user?.id;
  const email = user?.email ?? "";

  useEffect(() => {
    setRead(undefined);
    if (!userId || preview || !loadClient) return;
    const controller = new AbortController();
    const { signal } = controller;
    const fail = () => {
      if (!signal.aborted) setRead({ userId, attempt, status: NO_PLUS, phase: "error" });
    };
    void loadClient()
      .then((client) => signal.aborted ? undefined : client?.rpc("my_plus").abortSignal(signal))
      .then((result) => {
        if (signal.aborted) return;
        if (!result || result.error || typeof result.data?.active !== "boolean") return fail();
        setRead({ userId, attempt, status: parsePlusStatus(result.data), phase: "ready" });
      }, fail);
    return () => { controller.abort(); };
  }, [loadClient, userId, preview, attempt]);

  if (!userId) return { status: NO_PLUS, phase: "ready" };
  if (preview) {
    const status: PlusStatus = email.startsWith("plus") ? { active: true, source: "freigabe", until: null } : NO_PLUS;
    return { status, phase: "ready" };
  }
  if (!loadClient) return { status: NO_PLUS, phase: "error" };
  if (read?.userId === userId && read.attempt === attempt) return { status: read.status, phase: read.phase, retry };
  return { status: NO_PLUS, phase: "loading", retry };
}
