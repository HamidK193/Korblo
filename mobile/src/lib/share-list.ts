import type { Product } from '@/data/products';
import type { CartLine } from '@/lib/pricing';
import type { ShoppingList } from '@/state/app-state';
import { productTitle } from '@/lib/product-title';

// Teilen ohne Konto: die Liste steckt im Link. Format für Web, Android und iPhone (Betreiberentscheidung
// 09.12.2026, docs/PRIVACY_DATA_FLOW.md „Geteilte Listen“): https://korblo.de/app/?cart=<id>:<menge>,…
// Der Link ist in jedem Messenger klickbar und öffnet die Web-App, die die Liste übernimmt.
// Name und Symbol der Liste stehen nur im Text, nicht im Link.
export const SHARE_BASE_URL = 'https://korblo.de/app/';
export const MAX_SHARED_ITEMS = 50;
const MAX_QUANTITY = 99;
const MAX_PRODUCT_ID_LENGTH = 200;
const MAX_CART_PARAM_LENGTH = 12_000;

const UNSAFE_IDS = new Set(['__proto__', 'prototype', 'constructor']);
const validId = (id: string) => Boolean(id) && id.length <= MAX_PRODUCT_ID_LENGTH && !UNSAFE_IDS.has(id);

export function shareLink(list: Pick<ShoppingList, 'lines'>): string {
  const items = list.lines
    .filter((line) => validId(line.productId))
    .slice(0, MAX_SHARED_ITEMS)
    // Wie im Web: die ID ist kodiert und wird als Wert des Parameters noch einmal kodiert
    // (web/src/cartShare.ts, buildCartShareUrl). „:“ und „,“ bleiben lesbar.
    .map((line) => `${encodeURIComponent(encodeURIComponent(line.productId))}:${Math.max(1, Math.min(MAX_QUANTITY, Math.round(line.quantity)))}`);
  return `${SHARE_BASE_URL}?cart=${items.join(',')}`;
}

// Wert von ?cart= (einmal dekodiert, wie ihn URLSearchParams bzw. der Router liefert) → Listenzeilen.
// Wie decodeCart im Web: ungültige Einträge fallen weg, höchstens 50 Artikel, Menge 1–99.
export function parseCartParam(value: string | undefined): CartLine[] {
  if (!value || value.length > MAX_CART_PARAM_LENGTH) return [];
  const lines = new Map<string, number>();
  for (const entry of value.split(',')) {
    const separator = entry.lastIndexOf(':');
    if (separator <= 0) continue;
    let productId: string;
    try {
      productId = decodeURIComponent(entry.slice(0, separator));
    } catch {
      continue;
    }
    const quantity = Number(entry.slice(separator + 1));
    if (!validId(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) continue;
    lines.set(productId, quantity);
  }
  return [...lines].slice(0, MAX_SHARED_ITEMS).map(([productId, quantity]) => ({ productId, quantity }));
}

// Früheres App-Format korblo://liste?n=…&e=…&a=<id*menge,…> (alte geteilte Links bleiben lesbar).
export function parseSharedItems(raw: string | undefined): CartLine[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((part) => {
      const [productId, quantity] = part.split('*');
      return { productId, quantity: Math.max(1, Math.min(MAX_QUANTITY, Number.parseInt(quantity, 10) || 1)) };
    })
    .filter((line) => line.productId);
}

// Kommt ein https-Link von korblo.de in die App (z. B. später über App Links), führt er zur
// Vorschau „Liste übernehmen“. Andere Links bleiben unverändert (null).
export function sharedListPath(url: string): string | null {
  const match = url.match(/^https?:\/\/(?:www\.)?korblo\.de\/app\/?\?([^#]*)/i);
  if (!match) return null;
  const cart = match[1].split('&').find((part) => part.startsWith('cart='));
  return cart ? `/liste?cart=${cart.slice('cart='.length)}` : null;
}

// Text zum Teilen mit denselben Titeln wie in der Liste. Unbekannte Artikel ohne rohe ID.
export function shareText(list: Pick<ShoppingList, 'name' | 'emoji' | 'lines'>, find: (id: string) => Product | undefined): string {
  const rows = list.lines.map((line) => {
    const product = find(line.productId);
    const size = product?.packageSize && product.packageSize !== 'Packung unbekannt' ? ` (${product.packageSize})` : '';
    return `• ${line.quantity} × ${product ? `${productTitle(product)}${size}` : 'Artikel'}`;
  });
  return [`${list.emoji} ${list.name}`, ...rows].join('\n');
}
