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
  if (until && new Date(until).getTime() <= Date.now()) return NO_PLUS;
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
