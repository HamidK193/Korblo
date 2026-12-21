import { PLUS_OPEN_PHASE } from '@/constants/app';
import { supabase } from '@/lib/supabase';

// Plus-Status des angemeldeten Kontos (Server: public.my_plus(), Migration …_plus_grants.sql).
// 'freigabe' = ohne Abo freigeschaltet (Betreiber, Testkonten); 'testphase' = Plus für alle bis zur
// Bezahlschranke (Migration …_plus_open_phase.sql); Abos folgen später.
export type PlusStatus = { active: boolean; source: 'freigabe' | 'testphase' | 'abo' | null; until: string | null };

export const NO_PLUS: PlusStatus = { active: false, source: null, until: null };

export function parsePlusStatus(value: unknown): PlusStatus {
  if (!value || typeof value !== 'object') return NO_PLUS;
  const raw = value as { active?: unknown; source?: unknown; until?: unknown };
  if (raw.active !== true) return NO_PLUS;
  const source = raw.source === 'abo' || raw.source === 'testphase' ? raw.source : 'freigabe';
  const until = typeof raw.until === 'string' && raw.until ? raw.until : null;
  const expiry = until ? Date.parse(until) : Number.NaN;
  if (source === 'abo' && !Number.isFinite(expiry)) return NO_PLUS;
  if (until && expiry <= Date.now()) return NO_PLUS;
  return { active: true, source, until };
}

export async function loadPlusStatus(): Promise<PlusStatus> {
  if (!supabase) return NO_PLUS;
  const { data, error } = await supabase.rpc('my_plus');
  if (error) throw error;
  return parsePlusStatus(data);
}

// „bis 31.12.26“ bzw. null für unbefristet.
export function plusUntilText(until: string | null): string | null {
  if (!until) return null;
  // valid_until ist der Beginn des Folgetags; angezeigt wird der letzte gültige Tag.
  const last = new Date(new Date(until).getTime() - 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(last.getDate())}.${pad(last.getMonth() + 1)}.${String(last.getFullYear()).slice(2)}`;
}

// Texte der Plus-Karte im Profil und auf der Seite „Korblo Plus“, an einer Stelle.
export const PLUS_CARD = {
  openPhaseSignedOut: 'Testphase: mit Konto gerade für alle frei.',
  openPhaseSignedIn: 'Plus ist gerade für alle frei.',
  activeUntil: (date: string) => `Aktiv bis ${date}`,
  active: 'Plus ist für dein Konto aktiv.',
  pitch: 'Unbegrenzte Preisalarme, Familie bis 6 Personen und mehr.',
  signIn: 'Anmelden und Plus nutzen',
} as const;

// Ein Satz zum Plus-Stand. Abgemeldet zählt der feste Schalter PLUS_OPEN_PHASE, angemeldet der Server.
export function plusCardText(status: PlusStatus, signedIn: boolean, openPhase: boolean = PLUS_OPEN_PHASE): string {
  if (!signedIn) return openPhase ? PLUS_CARD.openPhaseSignedOut : PLUS_CARD.pitch;
  if (!status.active) return PLUS_CARD.pitch;
  if (status.source === 'testphase') return PLUS_CARD.openPhaseSignedIn;
  const until = plusUntilText(status.until);
  return until ? PLUS_CARD.activeUntil(until) : PLUS_CARD.active;
}
