import type { Session } from '@supabase/supabase-js';

import { translate, type Translate } from '@/i18n/catalog';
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

export async function loadPlusStatus(session: Session | null): Promise<{ value: PlusStatus; confirmedNoPlus: boolean }> {
  if (!supabase) return { value: NO_PLUS, confirmedNoPlus: false };
  if (!session) {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return { value: NO_PLUS, confirmedNoPlus: data.session === null };
  }
  // Die Antwort gehört zu genau dem Token, mit dem diese Prüfung gestartet wurde.
  const { data, error } = await supabase.rpc('my_plus').setHeader('Authorization', `Bearer ${session.access_token}`);
  if (error) throw error;
  const value = parsePlusStatus(data);
  const confirmedNoPlus = !session.user.is_anonymous && Boolean(session.access_token)
    && data?.active === false && data.source === null && data.until === null;
  return { value, confirmedNoPlus };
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
// Abgemeldet zählt der feste Schalter PLUS_OPEN_PHASE, angemeldet der Server.
export function plusCardText(
  status: PlusStatus,
  signedIn: boolean,
  openPhase: boolean = PLUS_OPEN_PHASE,
  t: Translate = (key, values) => translate('de', key, values),
): string {
  if (!signedIn) return t(openPhase ? 'plus.openPhaseGuest' : 'plus.summary');
  if (!status.active) return t('plus.summary');
  if (status.source === 'testphase') return t('plus.openPhaseUser');
  const until = plusUntilText(status.until);
  return until ? t('plus.activeUntil', { date: until }) : t('plus.activeSummary');
}
