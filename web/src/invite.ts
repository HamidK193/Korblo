import { translator } from "./locales/messages";
import type { Language } from "./locales/preferences";
import { INVITE_CODE_LENGTH, INVITE_VALID_DAYS, normalizeInviteCode } from "./cloudLists";

// ?einladung= gehört zu Gruppen. ?code= bleibt der Rücksprung von Google/Apple.
export const INVITE_PARAM = "einladung";
const STORAGE_KEY = "korblo-pending-invite-v1";
export type LinkInvite = { code: string | null };

export function inviteLink(code: string) {
  const url = new URL(`${import.meta.env.BASE_URL}einladung/`, window.location.origin);
  url.searchParams.set(INVITE_PARAM, code);
  return url.toString();
}

export function inviteMessage(groupName: string, code: string, language: Language = "de") {
  const t = translator(language);
  return [
    t("groups.invite.message", { group: groupName }),
    inviteLink(code),
    t("groups.invite.message.code", { code, days: INVITE_VALID_DAYS })
  ].join("\n");
}

// Beim Laden der Seite: Code aus der Adresse merken und die Adresse aufräumen.
export function takeInviteFromUrl(): LinkInvite | null {
  const url = new URL(window.location.href);
  const raw = url.searchParams.get(INVITE_PARAM) ?? new URLSearchParams(url.hash.slice(1)).get(INVITE_PARAM);
  if (raw === null) return null;
  url.searchParams.delete(INVITE_PARAM);
  url.hash = "gruppen";
  window.history.replaceState(window.history.state, "", url);
  // Akzeptiert auch die frühere Schreibweise mit Bindestrich, aber keine abgeschnittenen Codes.
  const clean = raw.replace(/[ -]/g, "");
  if (clean.length !== INVITE_CODE_LENGTH || /[^a-z0-9]/i.test(clean)) {
    clearPendingInvite();
    return { code: null };
  }
  const code = normalizeInviteCode(clean);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ code, savedAt: Date.now() }));
  } catch {
    // Ohne Speicher gilt der Code nur für diesen Seitenaufruf.
  }
  return { code };
}

export function readPendingInvite(): string | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as { code?: unknown; savedAt?: unknown } | null;
    if (!stored || typeof stored.code !== "string" || typeof stored.savedAt !== "number") return null;
    if (Date.now() - stored.savedAt > INVITE_VALID_DAYS * 24 * 60 * 60 * 1000) return null;
    return stored.code.length === INVITE_CODE_LENGTH && /^[A-Z0-9]+$/.test(stored.code) ? stored.code : null;
  } catch {
    return null;
  }
}

export function clearPendingInvite(code?: string) {
  try {
    if (code && readPendingInvite() !== code) return;
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // nichts zu tun
  }
}
