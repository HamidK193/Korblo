import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';

import { getProduct } from '@/data/products';
import { useLanguage } from '@/i18n/language';
import { notifyServerAlertHits, requestNotificationPermission } from '@/lib/alarm-notifications';
import type { InboxItem } from '@/lib/inbox';
import {
  createPriceAlert,
  deletePriceAlert,
  loadPriceAlerts,
  markPriceAlertsSeen,
  serverInboxItems,
  updatePriceAlert,
  uploadLocalAlarms,
  type PriceAlert,
} from '@/lib/price-alerts';
import { productTitle } from '@/lib/product-title';
import { registerPushToken } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { offerUndo } from '@/lib/undo';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';
import { usePlus } from '@/state/plus-state';

type Status = 'idle' | 'loading' | 'ready' | 'error';

type PriceAlertsState = {
  // Server konfiguriert (sonst gibt es keine Preisalarme).
  available: boolean;
  signedIn: boolean;
  alerts: PriceAlert[];
  status: Status;
  unreadCount: number;
  alertFor: (itemId: string) => PriceAlert | undefined;
  refresh: () => Promise<void>;
  // Werfen bei Fehlern; die Texte liefert alertErrorText.
  create: (itemId: string, itemName: string, maxPrice?: number) => Promise<void>;
  update: (id: string, maxPrice: number | null) => Promise<void>;
  remove: (id: string) => Promise<void>;
  // Sofort ausblenden, 5 Sekunden „Rückgängig“, erst danach auf dem Server löschen (lib/undo.ts).
  // Scheitert das Löschen, erscheint der Alarm wieder.
  removeWithUndo: (id: string) => void;
  markSeen: (alerts: PriceAlert[]) => Promise<void>;
};

const PriceAlertsContext = createContext<PriceAlertsState | null>(null);

// Preisalarme: angemeldet ist das Konto führend (my_price_alerts), abgemeldet gelten wie bisher die
// lokalen Alarme aus app-state (nur dieses Gerät, lokale Prüfung und Mitteilung).
// * Nach der Anmeldung werden lokale Alarme einmal ins Konto übernommen und lokal gelöscht
//   (bei plus_required bleiben die übrigen lokal).
// * Neue Treffer der Konto-Alarme erscheinen in der Inbox (useAlertsInbox) und als lokale Mitteilung.
// Neu geladen wird nach der Anmeldung, im Vordergrund und nach Plus-Änderungen (pausiert/aktiv).
export function PriceAlertsProvider({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const { session } = useFamily();
  const { alarms: localAlarms, removeAlarm, notifications, loaded } = useAppState();
  const uploadedFor = useRef<string | undefined>(undefined);
  const plus = usePlus();
  const userId = session?.user.id;
  const [data, setData] = useState<{ userId?: string; alerts: PriceAlert[]; status: Status }>({ alerts: [], status: 'idle' });
  // Gelöscht, aber noch mit „Rückgängig“: ausgeblendet, auf dem Server noch vorhanden.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const hide = (id: string, on: boolean) => setHidden((current) => {
    const next = new Set(current);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  });

  // Bis zur ersten Antwort für dieses Konto gilt „lädt“ (siehe status unten). Bei Fehlern bleibt der
  // letzte Stand (z. B. offline); ohne Stand: Fehler anzeigen.
  const load = useCallback((): Promise<void> => {
    if (!supabase || !userId) return Promise.resolve();
    return loadPriceAlerts()
      .then((alerts) => setData({ userId, alerts, status: 'ready' }))
      .catch(() => setData((current) => (current.userId === userId && current.status === 'ready' ? current : { userId, alerts: [], status: 'error' })));
  }, [userId]);

  useEffect(() => {
    if (!userId || !supabase) return;
    let active = true;
    const fetchNow = () => {
      loadPriceAlerts()
        .then((alerts) => {
          if (active) setData({ userId, alerts, status: 'ready' });
        })
        .catch(() => {
          if (active) setData((current) => (current.userId === userId && current.status === 'ready' ? current : { userId, alerts: [], status: 'error' }));
        });
    };
    fetchNow();
    const subscription = RNAppState.addEventListener('change', (next) => {
      if (next === 'active') fetchNow();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [userId, plus.active]);

  const current = userId && data.userId === userId;
  const alerts = current ? data.alerts.filter((alert) => !hidden.has(alert.id)) : [];
  const ready = current && data.status === 'ready';

  // Einmal je Anmeldung: lokale Alarme ins Konto übernehmen.
  useEffect(() => {
    if (!ready || !loaded || !userId || uploadedFor.current === userId) return;
    uploadedFor.current = userId;
    if (!localAlarms.length) return;
    const nameOf = (productId: string) => {
      const product = getProduct(productId);
      return product ? [productTitle(product), product.packageSize].filter(Boolean).join(' ') : productId;
    };
    void uploadLocalAlarms(localAlarms, data.alerts, nameOf).then((done) => {
      done.forEach((productId) => removeAlarm(productId));
      if (done.length) void load();
    });
  }, [ready, loaded, userId, localAlarms, data.alerts, removeAlarm, load]);

  // Neue Treffer als lokale Mitteilung (gleiche Regeln wie lokale Alarme).
  useEffect(() => {
    if (ready) void notifyServerAlertHits(data.alerts, notifications);
  }, [ready, data.alerts, notifications]);

  const value: PriceAlertsState = {
    available: supabase !== null,
    signedIn: Boolean(userId),
    alerts,
    status: current ? data.status : userId ? 'loading' : 'idle',
    unreadCount: alerts.filter((alert) => alert.unread).length,
    alertFor: (itemId) => alerts.find((alert) => alert.itemId === itemId),
    refresh: load,
    create: async (itemId, itemName, maxPrice) => {
      if (!userId) throw new Error('not authenticated');
      const first = alerts.length === 0;
      await createPriceAlert(itemId, itemName, maxPrice);
      await load();
      // Push vorbereiten: beim ersten Alarm nach der Erlaubnis fragen, sonst nur das Gerät auffrischen.
      // Ohne Push (Expo Go, kein EAS-Projekt) trotzdem fragen: Treffer kommen dann als lokale Mitteilung.
      void registerPushToken({ ask: first }).then((result) => {
        if (result === 'unavailable' && first && notifications.priceAlerts) void requestNotificationPermission();
      });
    },
    update: async (id, maxPrice) => {
      await updatePriceAlert(id, maxPrice);
      await load();
    },
    remove: async (id) => {
      await deletePriceAlert(id);
      setData((state) => ({ ...state, alerts: state.alerts.filter((alert) => alert.id !== id) }));
    },
    removeWithUndo: (id) => {
      hide(id, true);
      offerUndo({
        text: t('alerts.deleted'),
        undo: () => hide(id, false),
        commit: () => deletePriceAlert(id)
          .then(() => setData((state) => ({ ...state, alerts: state.alerts.filter((alert) => alert.id !== id) })))
          .finally(() => hide(id, false)),
      });
    },
    markSeen: async (seen) => {
      const unread = seen.filter((alert) => alert.unread);
      if (!unread.length) return;
      await markPriceAlertsSeen(unread);
      const ids = new Set(unread.map((alert) => alert.id));
      setData((state) => ({ ...state, alerts: state.alerts.map((alert) => (ids.has(alert.id) ? { ...alert, unread: false } : alert)) }));
    },
  };

  return <PriceAlertsContext.Provider value={value}>{children}</PriceAlertsContext.Provider>;
}

const NONE: PriceAlertsState = {
  available: false,
  signedIn: false,
  alerts: [],
  status: 'idle',
  unreadCount: 0,
  alertFor: () => undefined,
  refresh: async () => {},
  create: async () => {
    throw new Error('not authenticated');
  },
  update: async () => {},
  remove: async () => {},
  removeWithUndo: () => {},
  markSeen: async () => {},
};

// Ohne Provider (z. B. in Tests einzelner Screens): keine Preisalarme.
export function usePriceAlerts(): PriceAlertsState {
  return useContext(PriceAlertsContext) ?? NONE;
}

// Inbox („Mitteilungen“) mit den Treffern der Konto-Alarme neben den lokalen Treffern und Angeboten.
// Gelesen markieren setzt bei Konto-Treffern auch seen_at auf dem Server.
export function useAlertsInbox(): {
  inbox: InboxItem[];
  unreadCount: number;
  markRead: (ids: string[]) => void;
  dismiss: (id: string) => void;
} {
  const { inbox, inboxRead, inboxDismissed, notifications, markInboxRead, dismissInboxItem } = useAppState();
  const { alerts, markSeen } = usePriceAlerts();
  const server = notifications.priceAlerts ? serverInboxItems(alerts).filter((item) => !inboxDismissed.includes(item.id)) : [];
  const merged: InboxItem[] = [
    ...inbox,
    ...server.map(({ alertId: _alertId, ...item }) => ({ ...item, read: item.read || inboxRead.includes(item.id) })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return {
    inbox: merged,
    unreadCount: merged.filter((item) => !item.read).length,
    markRead: (ids) => {
      markInboxRead(ids);
      const seen = server.filter((item) => ids.includes(item.id)).map((item) => item.alertId);
      void markSeen(alerts.filter((alert) => seen.includes(alert.id))).catch(() => undefined);
    },
    dismiss: (id) => {
      dismissInboxItem(id);
      const alertId = server.find((item) => item.id === id)?.alertId;
      if (alertId) void markSeen(alerts.filter((alert) => alert.id === alertId)).catch(() => undefined);
    },
  };
}
