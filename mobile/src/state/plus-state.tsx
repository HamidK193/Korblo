import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';

import { loadPlusStatus, NO_PLUS, type PlusStatus } from '@/lib/plus';
import { useFamily } from '@/state/family-state';

type PlusState = PlusStatus & { confirmedNoPlus: boolean; refresh: () => Promise<void> };
type CheckedStatus = { session: Session | null; value: PlusStatus; confirmedNoPlus: boolean };
const noRefresh = async () => {};

const PlusContext = createContext<PlusState | null>(null);

// Die App nutzt weiter den zuletzt bekannten Plus-Status. Anzeigen brauchen eine aktuelle Bestätigung.
export function PlusProvider({ children }: { children: ReactNode }) {
  const { authReady, session } = useFamily();
  const userId = session?.user.id;
  const [status, setStatus] = useState<CheckedStatus>();
  const refreshRef = useRef(noRefresh);
  const refresh = useCallback(() => refreshRef.current(), []);

  useEffect(() => {
    if (!authReady) return;
    const lookup = { active: true, request: 0, foreground: RNAppState.currentState === 'active' };
    const load = async () => {
      const current = ++lookup.request;
      setStatus((previous) => ({
        session,
        value: previous?.session?.user.id === userId ? previous?.value ?? NO_PLUS : NO_PLUS,
        confirmedNoPlus: false,
      }));
      // Bei einem Fehler bleibt nur der zuletzt bekannte Plus-Status erhalten.
      const checked = await loadPlusStatus(session).catch(() => undefined);
      if (!checked || !lookup.active || current !== lookup.request) return;
      setStatus({ session, ...checked, confirmedNoPlus: lookup.foreground && checked.confirmedNoPlus });
    };
    refreshRef.current = load;
    void load();
    const subscription = RNAppState.addEventListener('change', (next) => {
      lookup.foreground = next === 'active';
      if (lookup.foreground) void load();
      else setStatus((previous) => previous?.confirmedNoPlus ? { ...previous, confirmedNoPlus: false } : previous);
    });
    return () => {
      lookup.active = false;
      refreshRef.current = noRefresh;
      subscription.remove();
    };
  }, [authReady, session, userId]);

  const value = userId && status?.session?.user.id === userId ? status.value : NO_PLUS;
  const confirmedNoPlus = authReady && status?.session === session && status.confirmedNoPlus;
  return <PlusContext.Provider value={{ ...value, confirmedNoPlus, refresh }}>{children}</PlusContext.Provider>;
}

// Ohne Provider (z. B. in Tests einzelner Screens): kein Plus.
export function usePlus(): PlusState {
  return useContext(PlusContext) ?? { ...NO_PLUS, confirmedNoPlus: false, refresh: noRefresh };
}
