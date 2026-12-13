import type { PriceObservation, Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { discountPercent, formatDate, formatEuro, offerWeekLabel, sortedPrices } from '@/lib/pricing';
import type { NotificationSettings, PriceAlarm } from '@/state/app-state';
import { productTitle } from '@/lib/product-title';

// Eintrag der Benachrichtigungs-Inbox. Wird aus den aktuellen Preisen abgeleitet,
// nicht verschickt; gespeichert werden nur gelesene und entfernte IDs.
export type InboxItem = {
  id: string;
  kind: 'alarm' | 'offers';
  title: string;
  text: string;
  productId?: string;
  // ISO-Datum, ab dem der Eintrag gilt (Beobachtung bzw. Wochenbeginn).
  date: string;
  read: boolean;
};

// „Stand“ der Wochenangebote: Montag der Angebotswoche, aber nie in der Zukunft. Sonntags gilt schon die
// kommende Woche (offerWeekLabel), der Eintrag erscheint dann mit dem heutigen Datum. Ortszeit, nicht UTC.
export function offersEntryDate(today: Date): string {
  const monday = new Date(today);
  const weekday = today.getDay();
  monday.setDate(today.getDate() + (weekday === 0 ? 0 : 1 - weekday));
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
}

export type AlarmHit = { alarm: PriceAlarm; product: Product; hit: PriceObservation };

// Je Preisalarm die günstigste Beobachtung, die den Wunschpreis erreicht (in den Märkten des Alarms,
// ohne Auswahl in den aktiven Märkten). Grundlage der Inbox und der Mitteilungen (lib/alarm-notifications.ts).
export function alarmHits(products: Product[], alarms: PriceAlarm[], activeStoreIds: StoreId[]): AlarmHit[] {
  return alarms.flatMap((alarm) => {
    const product = products.find((item) => item.id === alarm.productId);
    if (!product) return [];
    const storeIds = alarm.storeIds.length > 0 ? alarm.storeIds : activeStoreIds;
    const hit = product.prices
      .filter((price) => storeIds.includes(price.storeId) && price.price <= alarm.targetPrice)
      .sort((a, b) => a.price - b.price)[0];
    return hit ? [{ alarm, product, hit }] : [];
  });
}

export function buildInbox({
  products,
  alarms,
  activeStoreIds,
  notifications,
  today = new Date(),
}: {
  products: Product[];
  alarms: PriceAlarm[];
  activeStoreIds: StoreId[];
  notifications: NotificationSettings;
  today?: Date;
}): InboxItem[] {
  const items: InboxItem[] = [];

  if (notifications.priceAlerts) {
    for (const { alarm, product, hit } of alarmHits(products, alarms, activeStoreIds)) {
      items.push({
        // Neuer Eintrag, sobald eine andere Beobachtung den Wunschpreis erreicht.
        id: `alarm:${product.id}:${hit.storeId}:${hit.price}:${hit.observedAt}`,
        kind: 'alarm',
        title: `Preisalarm: ${productTitle(product)}`,
        text: `${formatEuro(hit.price)} beobachtet (Wunschpreis ${formatEuro(alarm.targetPrice)}). Stand: ${formatDate(hit.observedAt.slice(0, 10))}${hit.demo ? ', Demo-Preis' : ''}.`,
        productId: product.id,
        date: hit.observedAt.slice(0, 10),
        read: false,
      });
    }
  }

  if (notifications.weeklyOffers) {
    const offers = products.filter((product) => discountPercent(sortedPrices(product, activeStoreIds)[0]) !== undefined);
    if (offers.length > 0) {
      const week = offerWeekLabel(today);
      items.push({
        id: `offers:${week}`,
        kind: 'offers',
        title: `Angebote ${week}`,
        text: `${offers.length} ${offers.length === 1 ? 'Angebot' : 'Angebote'} in deinen Märkten. Preise sind Beobachtungen, ohne Gewähr.`,
        date: offersEntryDate(today),
        read: false,
      });
    }
  }

  return items.sort((a, b) => b.date.localeCompare(a.date));
}
