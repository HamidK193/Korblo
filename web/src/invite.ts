import { INVITE_CODE_LENGTH, INVITE_VALID_DAYS, normalizeInviteCode } from "./cloudLists";

// Einladungslink zu einer Gruppe: https://korblo.de/app/?einladung=ABCD2345 (Web-App unter /app/;
// alte Links auf / leitet public/app-forward.js weiter)
// (nicht ?code=, das gehört zur Anmeldung mit Google/Apple). Der Code wird bis zum Beitritt gemerkt,
// auch über die Anmeldung per E-Mail-Link hinweg.
export const INVITE_PARAM = "einladung";
const STORAGE_KEY = "korblo-pending-invite-v1";

export function inviteLink(code: string) {
  const url = new URL(`${import.meta.env.BASE_URL}app/`, window.location.origin);
  url.searchParams.set(INVITE_PARAM, code);
  return url.toString();
}

export function inviteMessage(groupName: string, code: string) {
  return `Komm in unsere Korblo-Gruppe „${groupName}“! Dann haben wir dieselben Einkaufslisten.\n`
    + `${inviteLink(code)}\nOder in der Korblo-App unter Profil → Familie & Gruppen den Code ${code} eingeben (${INVITE_VALID_DAYS} Tage gültig).`;
}

// Beim Laden der Seite: Code aus der Adresse merken und die Adresse aufräumen.
export function takeInviteFromUrl(): string | null {
  const url = new URL(window.location.href);
  const raw = url.searchParams.get(INVITE_PARAM);
  if (raw === null) return null;
  url.searchParams.delete(INVITE_PARAM);
  window.history.replaceState(window.history.state, "", url);
  const code = normalizeInviteCode(raw);
  if (code.length !== INVITE_CODE_LENGTH) return null;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ code, savedAt: Date.now() }));
  } catch {
    // Ohne Speicher gilt der Code nur für diesen Seitenaufruf.
  }
  return code;
}

export function readPendingInvite(): string | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as { code?: unknown; savedAt?: unknown } | null;
    if (!stored || typeof stored.code !== "string" || typeof stored.savedAt !== "number") return null;
    if (Date.now() - stored.savedAt > INVITE_VALID_DAYS * 24 * 60 * 60 * 1000) return null;
    return normalizeInviteCode(stored.code);
  } catch {
    return null;
  }
}

export function clearPendingInvite() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // nichts zu tun
  }
}
