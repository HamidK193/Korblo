// Kurzer Grund für die rote Meldung, damit ein Fehlerbild sagt, woran es liegt: der Code, falls es einen gibt
// (Google-Fenster „10“, Supabase „bad_jwt“), sonst Status und Text („400: Bad ID token“, so meldet Supabase
// abgelehnte Google-Tokens ohne Code) oder nur der Text („no auth code“ beim Rückweg aus dem Browser).
// Eine Zeile, höchstens 60 Zeichen.
export function signInErrorReason(error: unknown): string | undefined {
  const { code, status, message } = (error ?? {}) as { code?: unknown; status?: unknown; message?: unknown };
  if ((typeof code === 'string' && code) || typeof code === 'number') return String(code);
  const line = typeof message === 'string' ? message.split('\n')[0].trim().replace(/\.$/, '') : '';
  const text = line.length > 60 ? `${line.slice(0, 59)}…` : line;
  if (typeof status === 'number' && status > 0) return text ? `${status}: ${text}` : String(status);
  return text || undefined;
}
