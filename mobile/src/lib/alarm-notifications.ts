import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import type { PriceObservation, Product } from '@/data/products';
import { getChain, type StoreId } from '@/data/stores';
import { alarmHits } from '@/lib/inbox';
import { observedDateText } from '@/lib/observed-date';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import type { NotificationSettings, PriceAlarm } from '@/state/app-state';

// Preisalarme als lokale Mitteilung, wie auf dem iPhone: das Handy erzeugt sie selbst, es gibt keinen
// Push-Dienst und keine Prüfung im Hintergrund. Geprüft wird, wenn Preise geladen werden, ein Alarm
// gespeichert wird oder Korblo wieder in den Vordergrund kommt. Je Treffer (Wunschpreis und
// Beobachtung) höchstens eine Mitteilung; die Inbox in der App zeigt die Treffer immer.
// Nach der Erlaubnis wird nur gefragt, wenn du Preisalarme unter „Mitteilungen einstellen“
// einschaltest oder einen Preisalarm mit Mitteilung speicherst, nie beim Start.

export const ALARM_CHANNEL_ID = 'preisalarme';
// Zuletzt gemeldeter Treffer je Artikel (klein, bleibt in AsyncStorage).
export const DELIVERED_KEY = 'preisfuchs-alarm-notified-v1';

// granted: erlaubt; undetermined: noch nie gefragt; denied: abgelehnt oder in den Einstellungen des
// Handys ausgeschaltet; unavailable: im Web oder bei einem Fehler.
export type NotificationPermission = 'granted' | 'undetermined' | 'denied' | 'unavailable';

const supported = Platform.OS === 'android' || Platform.OS === 'ios';

function warn(message: string, error: unknown) {
  console.warn(`Preisalarm-Mitteilungen: ${message}`, error);
}

// Geprüft wird nur, während Korblo offen ist: die Mitteilung auch dann zeigen.
if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

function toPermission(status: Notifications.NotificationPermissionsStatus): NotificationPermission {
  if (status.granted) return 'granted';
  return status.status === 'undetermined' && status.canAskAgain ? 'undetermined' : 'denied';
}

// Android-Kanal „Preisalarme“ (Ton, Wichtigkeit stellt man in den Android-Einstellungen um). Ab
// Android 13 erscheint die Abfrage der Erlaubnis erst, wenn es einen Kanal gibt.
async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ALARM_CHANNEL_ID, {
    name: 'Preisalarme',
    description: 'Wenn ein Wunschpreis deiner Preisalarme beobachtet wurde',
    importance: AndroidImportance.HIGH,
    lightColor: '#C2341D',
  });
}

// Liest die Erlaubnis, ohne zu fragen.
export async function notificationPermission(): Promise<NotificationPermission> {
  if (!supported) return 'unavailable';
  try {
    return toPermission(await Notifications.getPermissionsAsync());
  } catch (error) {
    warn('Erlaubnis nicht lesbar', error);
    return 'unavailable';
  }
}

// Gerade erlaubt: offene Treffer gleich melden (der AppStateProvider prüft dann noch einmal).
const allowedListeners = new Set<() => void>();

export function onNotificationsAllowed(listener: () => void): () => void {
  allowedListeners.add(listener);
  return () => {
    allowedListeners.delete(listener);
  };
}

// Fragt nach der Erlaubnis (POST_NOTIFICATIONS ab Android 13). Nur nach einer Aktion: Preisalarme
// einschalten, „Mitteilungen erlauben“ oder einen Preisalarm mit Mitteilung speichern.
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!supported) return 'unavailable';
  try {
    await ensureChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || !current.canAskAgain) return toPermission(current);
    const result = toPermission(await Notifications.requestPermissionsAsync());
    if (result === 'granted') allowedListeners.forEach((listener) => listener());
    return result;
  } catch (error) {
    warn('Erlaubnis nicht erfragt', error);
    return 'unavailable';
  }
}

function chainName(storeId: StoreId): string | undefined {
  try {
    return getChain(storeId).name;
  } catch {
    return undefined;
  }
}

// „Zielpreis beobachtet“ / „Milch 1,5 %: 0,99 € bei Lidl am 03.12.26“ (Datum wie am Preis).
export function alarmNotificationText(product: Product, hit: PriceObservation): { title: string; body: string } {
  const store = chainName(hit.storeId);
  return {
    title: 'Zielpreis beobachtet',
    body: `${productTitle(product)}: ${formatEuro(hit.price)}${store ? ` bei ${store}` : ''} am ${observedDateText(hit.observedAt)}`,
  };
}

// Ein neuer Wunschpreis oder eine andere Beobachtung meldet sich neu, dieselbe nicht noch einmal.
function signature(alarm: PriceAlarm, hit: PriceObservation): string {
  return `${alarm.targetPrice}|${hit.storeId}:${hit.price}:${hit.observedAt}`;
}

// Nachtruhe aus „Mitteilungen einstellen“: zwischen 22:00 und 07:00 Uhr keine Mitteilung. Der Treffer
// bleibt offen und meldet sich bei der nächsten Prüfung danach.
function quiet(settings: NotificationSettings, now: Date): boolean {
  const hour = now.getHours();
  return settings.quietHours && (hour >= 22 || hour < 7);
}

async function readDelivered(): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(DELIVERED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export type AlarmCheck = {
  // Preise schon auf den Umkreis begrenzt (wie in der Inbox).
  products: Product[];
  alarms: PriceAlarm[];
  activeStoreIds: StoreId[];
  notifications: NotificationSettings;
  now?: Date;
};

// Prüfungen nacheinander: zwei gleichzeitige Prüfungen könnten sonst denselben Treffer zweimal melden.
let queue: Promise<unknown> = Promise.resolve();

// Zeigt je neuem Treffer eine Mitteilung; gibt die Zahl der gezeigten Mitteilungen zurück.
export function notifyPriceAlarms(check: AlarmCheck): Promise<number> {
  const next = queue.then(() => notifyNow(check));
  queue = next.catch(() => undefined);
  return next;
}

async function notifyNow({ products, alarms, activeStoreIds, notifications, now = new Date() }: AlarmCheck): Promise<number> {
  if (!supported) return 0;
  const stored = await readDelivered();
  // Gelöschte Alarme vergessen: ein neuer Alarm für denselben Artikel meldet sich wieder.
  const delivered = Object.fromEntries(Object.entries(stored).filter(([id]) => alarms.some((alarm) => alarm.productId === id)));
  let changed = Object.keys(delivered).length !== Object.keys(stored).length;
  let sent = 0;

  // Demo-Preise sind erfunden: sie stehen nur in der Inbox (als Demo-Preis), nicht als Mitteilung.
  const hits = notifications.priceAlerts && !quiet(notifications, now)
    ? alarmHits(products, alarms.filter((alarm) => alarm.push), activeStoreIds)
      .filter(({ alarm, product, hit }) => !hit.demo && delivered[product.id] !== signature(alarm, hit))
    : [];

  if (hits.length > 0 && (await notificationPermission()) === 'granted') {
    await ensureChannel().catch((error: unknown) => warn('Kanal nicht angelegt', error));
    for (const { alarm, product, hit } of hits) {
      try {
        await Notifications.scheduleNotificationAsync({
          // Je Artikel eine Mitteilung: eine neuere ersetzt die ältere.
          identifier: `preisalarm:${product.id}`,
          content: { ...alarmNotificationText(product, hit), data: { productId: product.id } },
          trigger: Platform.OS === 'android' ? { channelId: ALARM_CHANNEL_ID } : null,
        });
        delivered[product.id] = signature(alarm, hit);
        changed = true;
        sent += 1;
      } catch (error) {
        // Nicht gemerkt: die nächste Prüfung versucht es noch einmal.
        warn('Mitteilung nicht gezeigt', error);
      }
    }
  }

  if (changed) {
    await AsyncStorage.setItem(DELIVERED_KEY, JSON.stringify(delivered)).catch((error: unknown) => warn('Stand nicht gespeichert', error));
  }
  return sent;
}

// Erlaubnis für die Anzeige in Einstellungen und Preisalarm (ohne zu fragen); neu gelesen, wenn du
// aus den Einstellungen des Handys zurückkommst.
export function useNotificationPermission(): [NotificationPermission | undefined, (value: NotificationPermission) => void] {
  const [permission, setPermission] = useState<NotificationPermission>();
  useEffect(() => {
    let active = true;
    const read = () => notificationPermission().then((value) => {
      if (active) setPermission(value);
    });
    void read();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void read();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return [permission, setPermission];
}

// Tippen auf die Mitteilung öffnet den Artikel (`openProduct`, in app/_layout.tsx über expo-router),
// auch wenn Korblo dafür erst startet. `ready`: die Navigation steht (Zustand geladen, Onboarding erledigt).
export function useAlarmNotificationTaps(ready: boolean, openProduct: (productId: string) => void) {
  useEffect(() => {
    if (!ready || !supported) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const productId = response?.notification.request.content.data?.productId;
      if (typeof productId !== 'string') return;
      Notifications.clearLastNotificationResponse();
      openProduct(productId);
    };
    try {
      open(Notifications.getLastNotificationResponse());
    } catch (error) {
      warn('Antwort nicht lesbar', error);
    }
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [ready, openProduct]);
}
