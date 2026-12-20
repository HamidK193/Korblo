import { useSyncExternalStore } from 'react';

export const INVITATION_ROUTE = '/einladung';
export const INVITATION_URL = 'https://korblo.de/einladung/';
export const INVALID_INVITATION = 'Der Code ist ungültig oder abgelaufen.';

// undefined = anderer Link, null = Korblo-Einladungslink ohne gültigen Code.
// Den rohen Pfad prüfen, bevor eine URL-Bibliothek z. B. „../“ normalisiert.
export function invitationCode(url: string): string | null | undefined {
  const match = /^https:\/\/korblo\.de(\/[^?#]*)/i.exec(url);
  if (!match || match[1] !== '/einladung/') return undefined;
  const query = /^\?einladung=([^&#=]{8,24})$/.exec(url.slice(match[0].length));
  if (!query || query[0].length !== url.length - match[0].length) return null;
  try {
    const code = decodeURIComponent(query[1]);
    return code.length === 8 && /^[A-HJ-NP-Za-hj-np-z2-9]{8}$/.test(code) ? code.toUpperCase() : null;
  } catch {
    return null;
  }
}

type Invitation = {
  code: string | null;
  join: (userId: string, action: () => Promise<string>) => Promise<string>;
};

let pending: Invitation | undefined;
const listeners = new Set<() => void>();
let recentlyCompleted: { code: string; timer: ReturnType<typeof setTimeout> } | undefined;

function setPending(next: Invitation | undefined) {
  pending = next;
  listeners.forEach((listener) => listener());
}

export function receiveInvitation(code: string | null): boolean {
  if (pending?.code === code || recentlyCompleted?.code === code) return false;

  // Die Navigation bekommt nur den Routennamen. Der Einladungscode bleibt für
  // die Dauer der Anmeldung und des Beitritts im Speicher.
  let attempt: { userId: string; result: Promise<string> } | undefined;
  setPending({
    code,
    join(userId, action) {
      if (attempt?.userId === userId) return attempt.result;
      const result = action().catch((error: unknown) => {
        if (attempt?.result === result) attempt = undefined;
        throw error;
      });
      attempt = { userId, result };
      return result;
    },
  });
  return true;
}

export function currentInvitation() {
  return pending;
}

export function clearInvitation(invitation: Invitation, completed = false) {
  if (pending !== invitation) return;
  if (completed && invitation.code) {
    clearTimeout(recentlyCompleted?.timer);
    recentlyCompleted = {
      code: invitation.code,
      timer: setTimeout(() => { recentlyCompleted = undefined; }, 2_000),
    };
  }
  setPending(undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useInvitation() {
  return useSyncExternalStore(subscribe, currentInvitation, currentInvitation);
}
