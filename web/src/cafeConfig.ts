// Seite korblo.de/cafe für den Café-Partner (docs/marketing/partner-vor-ort.md, Auftrag W-E).
// Der Name des Cafés steht nirgends im Repository (öffentlich) – erst mit Zustimmung des Betreibers.
//
// Store-Start: nur `storesLive` auf true setzen und `appStoreUrl` eintragen (Kampagnen-Link aus
// App Store Connect mit ct=cafe-lb). Dann erkennt die Seite das Gerät und zeigt den passenden Store oben;
// „Die Apps kommen in Kürze“ verschwindet. Der Gutschein-Block (MONETARISIERUNG.md §7, Weg A) kommt erst
// nach der Testphase dazu.
export type StoreLinks = {
  storesLive: boolean;
  appStoreUrl: string;
  playStoreUrl: string;
};

export const CAFE_PAGE = {
  // Name für den Zähler (public.count_page_view), nur Tagessumme, ohne Tracking.
  page: "cafe",
  campaign: "cafe-lb",
  storesLive: false,
  appStoreUrl: "",
  playStoreUrl: "https://play.google.com/store/apps/details?id=de.korblo.app&referrer=utm_source%3Dpartner%26utm_campaign%3Dcafe-lb"
} as const satisfies StoreLinks & { page: string; campaign: string };

export type Platform = "ios" | "android" | "other";

// iPadOS meldet sich als Mac; erkennbar an Touch.
export function platformOf(userAgent: string, maxTouchPoints = 0): Platform {
  if (/android/i.test(userAgent)) return "android";
  if (/iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1)) return "ios";
  return "other";
}

export type StoreButton = { store: "app_store" | "google_play"; label: string; url: string; primary: boolean };

// Store-Knöpfe in Reihenfolge: der passende Store zuerst (hervorgehoben), danach der andere.
// Vor dem Store-Start oder ohne Adresse: keine Knöpfe.
export function storeButtons(links: StoreLinks, platform: Platform): StoreButton[] {
  if (!links.storesLive) return [];
  const buttons: StoreButton[] = [];
  if (/^https:\/\//.test(links.appStoreUrl)) {
    buttons.push({ store: "app_store", label: "Im App Store laden", url: links.appStoreUrl, primary: platform === "ios" });
  }
  if (/^https:\/\//.test(links.playStoreUrl)) {
    buttons.push({ store: "google_play", label: "Bei Google Play laden", url: links.playStoreUrl, primary: platform === "android" });
  }
  return buttons.sort((left, right) => Number(right.primary) - Number(left.primary));
}
