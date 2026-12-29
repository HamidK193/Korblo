import type { Cart } from "./comparison";
import { isBrowserBasicId } from "./listIds";

const MAX_SHARED_ITEMS = 50;
// Im eigenen Browser darf der Korb (auch als Kopie einer Konto-Liste) größer sein als ein geteilter Link.
const MAX_STORED_ITEMS = 200;
const MAX_QUANTITY = 99;
const MAX_PRODUCT_ID_LENGTH = 200;
export const CART_STORAGE_KEY = "preisfuchs-cart-v1";

export function sanitizeCart(value: unknown, allowedProductIds?: ReadonlySet<string>, limit = MAX_SHARED_ITEMS): Cart {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  return Object.entries(value as Record<string, unknown>)
    .slice(0, limit)
    .reduce<Cart>((cart, [productId, rawQuantity]) => {
      const quantity = Number(rawQuantity);
      if (
        !productId ||
        isUnsafeProductId(productId) ||
        productId.length > MAX_PRODUCT_ID_LENGTH ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > MAX_QUANTITY ||
        (allowedProductIds && !allowedProductIds.has(productId))
      ) {
        return cart;
      }
      cart[productId] = quantity;
      return cart;
    }, {});
}

// Wert von ?cart= nach einmaligem Dekodieren (so liest ihn URLSearchParams, so liest ihn Android):
// „id:menge,id:menge“, die ID URL-kodiert. „:“ in der ID bleibt lesbar – die Menge steht hinter dem
// letzten Doppelpunkt, decodeCart trennt dort.
export function encodeCart(cart: Cart) {
  const shareable = Object.fromEntries(Object.entries(cart).filter(([id]) => !isBrowserBasicId(id)));
  return Object.entries(sanitizeCart(shareable))
    .map(([productId, quantity]) => `${encodeURIComponent(productId).replace(/%3A/gi, ":")}:${quantity}`)
    .join(",");
}

export function decodeCart(value: string | null, allowedProductIds?: ReadonlySet<string>): Cart {
  if (!value || value.length > 12_000) return {};

  const parsed = value.split(",").reduce<Record<string, number>>((cart, entry) => {
    const separator = entry.lastIndexOf(":");
    if (separator <= 0) return cart;
    try {
      const id = decodeURIComponent(entry.slice(0, separator));
      if (!isBrowserBasicId(id)) cart[id] = Number(entry.slice(separator + 1));
    } catch {
      return cart;
    }
    return cart;
  }, Object.create(null) as Record<string, number>);

  return sanitizeCart(parsed, allowedProductIds);
}

export function readStoredCart(): Cart | null {
  try {
    const stored = window.localStorage.getItem(CART_STORAGE_KEY);
    if (stored) return sanitizeCart(JSON.parse(stored), undefined, MAX_STORED_ITEMS);
  } catch {
    // Storage can be unavailable or contain stale data; start with an empty cart.
  }
  return null;
}

// Eigener Korb, den ein geteilter Link (abgemeldet) ersetzt hat – bis man ihn zurückholt oder verwirft.
const REPLACED_CART_STORAGE_KEY = "korblo-cart-before-share-v1";

export function readReplacedCart(): Cart | null {
  try {
    const stored = window.localStorage.getItem(REPLACED_CART_STORAGE_KEY);
    if (stored) {
      const cart = sanitizeCart(JSON.parse(stored), undefined, MAX_STORED_ITEMS);
      return Object.keys(cart).length ? cart : null;
    }
  } catch {
    // Ohne Speicher gibt es keine Sicherung.
  }
  return null;
}

export function persistReplacedCart(cart: Cart | null) {
  try {
    if (cart) window.localStorage.setItem(REPLACED_CART_STORAGE_KEY, JSON.stringify(sanitizeCart(cart, undefined, MAX_STORED_ITEMS)));
    else window.localStorage.removeItem(REPLACED_CART_STORAGE_KEY);
  } catch {
    // Ohne Speicher bleibt die Sicherung nur bis zum Neuladen.
  }
}

export function sameCart(left: Cart, right: Cart) {
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((id) => left[id] === right[id]);
}

// Korb aus einem geteilten Link (?cart=…), sonst null.
export function readSharedCart(): Cart | null {
  const params = new URLSearchParams(window.location.search);
  return params.has("cart") ? decodeCart(params.get("cart")) : null;
}

export function readInitialCart() {
  const params = new URLSearchParams(window.location.search);
  const shared = readSharedCart();
  if (shared) return shared;

  const stored = readStoredCart();
  if (stored) return stored;

  if (params.get("demo") === "app-rabatte") {
    return { bananas_1kg: 1, pears_1kg: 1, milk_15: 1, pasta_500: 1 };
  }
  return {};
}

export function persistCart(cart: Cart) {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(sanitizeCart(cart, undefined, MAX_STORED_ITEMS)));
  } catch {
    // The app remains usable when browser storage is disabled.
  }
}

export function buildCartShareUrl(
  cart: Cart,
  currentUrl = window.location.href,
  preferences?: { includeAppDiscounts: boolean; includePersonalizedDiscounts: boolean }
) {
  const url = new URL(currentUrl);
  const encoded = encodeCart(cart);
  url.searchParams.delete("cart");
  if (preferences?.includeAppDiscounts) url.searchParams.set("app", "1");
  else url.searchParams.delete("app");
  if (preferences?.includeAppDiscounts && preferences.includePersonalizedDiscounts) {
    url.searchParams.set("personalized", "1");
  } else {
    url.searchParams.delete("personalized");
  }
  // Den Korb selbst einsetzen statt über searchParams.set: das würde „:“ und „,“ noch einmal kodieren
  // (…%253A…%3A1%2C…). So bleibt der Link lesbar: ?cart=milk_15:2,article:…:1. Nur „%“ aus kodierten
  // IDs wird zu „%25“, damit der Wert nach einmaligem Dekodieren wieder encodeCart entspricht.
  if (encoded) {
    const rest = url.searchParams.toString();
    url.search = `?cart=${encoded.replace(/%/g, "%25")}${rest ? `&${rest}` : ""}`;
  }
  return url.toString();
}

function isUnsafeProductId(value: string) {
  return value === "__proto__" || value === "prototype" || value === "constructor";
}
