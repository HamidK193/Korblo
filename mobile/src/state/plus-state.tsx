import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';

import { loadPlusStatus, NO_PLUS, type PlusStatus } from '@/lib/plus';
import { useFamily } from '@/state/family-state';

type PlusState = PlusStatus & { refresh: () => Promise<void> };

const PlusContext = createContext<PlusState | null>(null);

// Lädt den Plus-Status nach jeder Anmeldung und beim Wechsel in den Vordergrund.
// Abgemeldet oder bei Fehlern gilt: kein Plus (Grenzen wie kostenlos).
export function PlusProvider({ children }: { children: ReactNode }) {
  const { session } = useFamily();
  const userId = session?.user.id;
  const [status, setStatus] = useState<{ userId?: string; value: PlusStatus }>({ value: NO_PLUS });

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const value = await loadPlusStatus();
      setStatus({ userId, value });
    } catch {
      // Letzten bekannten Stand behalten; beim nächsten Vordergrund erneut versuchen.
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const load = () => {
      loadPlusStatus()
        .then((value) => {
          if (!cancelled) setStatus({ userId, value });
        })
        .catch(() => {
          // Letzten bekannten Stand behalten; beim nächsten Vordergrund erneut versuchen.
        });
    };
    load();
    const subscription = RNAppState.addEventListener('change', (next) => {
      if (next === 'active') load();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [userId]);

  const value = userId && status.userId === userId ? status.value : NO_PLUS;
  return <PlusContext.Provider value={{ ...value, refresh }}>{children}</PlusContext.Provider>;
}

// Ohne Provider (z. B. in Tests einzelner Screens): kein Plus.
export function usePlus(): PlusState {
  return useContext(PlusContext) ?? { ...NO_PLUS, refresh: async () => {} };
}
