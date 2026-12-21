import { useCallback, useEffect, useRef, useState } from "react";
import { createDelayedDelete } from "./delayedDelete";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { GroceryProduct } from "./data";
import { isBasicProduct } from "./basicProducts";
import { isMissingFunctionError, isPlusRequiredError } from "./cloudLists";
import { formatEuro, formatPackageSize } from "./format";
import { catalogArticleId, toListProductId } from "./listIds";
import { displayTitle } from "./productTitle";
import { translator, type Translate } from "./locales/messages";

// Preisalarme (Vertrag: docs/PREISALARME.md, Migration 20261209230000_price_alerts).
// item_id wie in Listen: Katalogartikel → article_id, Basics-Typ → Typ-ID (z. B. butter_250).
// Ohne Wunschpreis meldet der Alarm jeden Preis unter dem heutigen Bestpreis (baseline_price, setzt der Server).

export const FREE_ALERT_LIMIT = 3;
export const ALERT_PLUS_TEXT = "Kostenlos sind 3 Preisalarme. Mit Korblo Plus unbegrenzt.";
export const ALERT_NO_PRICE_TEXT = "Für diesen Artikel gibt es noch keinen Preis. Gib einen Wunschpreis an.";
export const ALERT_DUPLICATE_TEXT = "Für diesen Artikel hast du schon einen Alarm.";
export const ALERT_SIGN_IN_TEXT = "Bitte melde dich an, um Preisalarme zu nutzen.";

export type PriceAlert = {
  id: string;
  itemId: string;
  itemName: string;
  maxPrice: number | null;
  baselinePrice: number | null;
  createdAt: string;
  bestPrice: number | null;
  bestRetailer: string | null;
  bestObservedAt: string | null;
  matchPrice: number | null;
  matchRetailer: string | null;
  matchObservedAt: string | null;
  matchedAt: string | null;
  unread: boolean;
  paused: boolean;
};

// Wofür ein Alarm angelegt wird (aus dem Produktblatt).
export type AlertItem = {
  itemId: string;
  itemName: string;
  // Basics: Preise je Bezugsmenge des Typs („je 250 g“).
  reference?: string;
  // Heutiger Bestpreis wie auf dem Server (öffentlich, ohne App-Pflicht und Coupons), soweit die Seite ihn kennt.
  todayPrice?: number;
};

type Row = Record<string, unknown>;

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

export function parsePriceAlerts(data: unknown): PriceAlert[] {
  if (!Array.isArray(data)) return [];
  return (data as Row[])
    .filter((row) => row && typeof row.id === "string" && typeof row.item_id === "string")
    .map((row) => ({
      id: row.id as string,
      itemId: row.item_id as string,
      itemName: text(row.item_name) ?? "Artikel",
      maxPrice: num(row.max_price),
      baselinePrice: num(row.baseline_price),
      createdAt: text(row.created_at) ?? "",
      bestPrice: num(row.best_price),
      bestRetailer: text(row.best_retailer),
      bestObservedAt: text(row.best_observed_at),
      matchPrice: num(row.match_price),
      matchRetailer: text(row.match_retailer),
      matchObservedAt: text(row.match_observed_at),
      matchedAt: text(row.matched_at),
      unread: row.unread === true,
      paused: row.paused === true
    }));
}

// Wunschpreis aus dem Eingabefeld: „1,49“, „1.49“, „1,49 €“, „2“. Leer = kein Wunschpreis.
export type WishPrice = { ok: true; value: number | null } | { ok: false; message: string };

export function parseWishPrice(input: string): WishPrice {
  let clean = input.replace(/€|eur(o)?/gi, "").replace(/\s/g, "");
  if (!clean) return { ok: true, value: null };
  // „1.234,56“: Punkte sind Tausender; sonst gilt Punkt oder Komma als Dezimalzeichen.
  if (clean.includes(",")) clean = clean.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return { ok: false, message: "Gib den Wunschpreis als Betrag ein, z. B. 1,49." };
  const value = Math.round(Number(clean) * 100) / 100;
  if (value <= 0) return { ok: false, message: "Der Wunschpreis muss größer als 0 € sein." };
  if (value >= 10_000) return { ok: false, message: "Der Wunschpreis ist zu hoch." };
  return { ok: true, value };
}

// Für das Eingabefeld: 1.5 → „1,50“.
export function wishPriceInput(value: number | null) {
  return value === null ? "" : value.toFixed(2).replace(".", ",");
}

// „1,59 €“ bzw. bei Basics „1,59 € je 250 g“.
export function alertPriceText(value: number, reference?: string, t: Translate = translator("de")) {
  const price = formatEuro(value);
  return reference ? t("alert.price.reference", { price, reference: reference.replace(/\bStück$/u, t("price.unit.piece")) }) : price;
}

// Bedingung des Alarms: „Wunschpreis 1,49 €“ oder „günstiger als 1,79 €“.
export function alertTargetText(alert: Pick<PriceAlert, "maxPrice" | "baselinePrice">, reference?: string, t: Translate = translator("de")) {
  if (alert.maxPrice !== null) return t("alert.target.price", { price: alertPriceText(alert.maxPrice, reference, t) });
  if (alert.baselinePrice !== null) return t("alert.target.lower", { price: alertPriceText(alert.baselinePrice, reference, t) });
  return "";
}

export function unreadAlertCount(alerts: readonly PriceAlert[]) {
  return alerts.filter((alert) => alert.unread).length;
}

export function priceAlertErrorText(error: unknown): string {
  const { code, message = "" } = (error && typeof error === "object" ? error : { message: String(error ?? "") }) as { code?: string; message?: string };
  if (isPlusRequiredError(error)) return ALERT_PLUS_TEXT;
  if (message.includes("no_price")) return ALERT_NO_PRICE_TEXT;
  if (code === "23505" || /duplicate key|unique/i.test(message)) return ALERT_DUPLICATE_TEXT;
  if (/not authenticated|JWT/i.test(message)) return ALERT_SIGN_IN_TEXT;
  if (code === "23514") return "Dieser Wunschpreis geht nicht. Gib einen Betrag über 0 € ein.";
  if (isMissingFunctionError(error) || code === "42P01" || code === "PGRST205") return "Preisalarme sind gerade nicht verfügbar. Versuch es später noch einmal.";
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(message)) return "Keine Verbindung. Versuch es gleich noch einmal.";
  return "Das hat nicht geklappt. Versuch es gleich noch einmal.";
}

// Heutiger Bestpreis, wie ihn der Server vergleicht: öffentliche Preise ohne App-Pflicht und Coupons,
// bei Katalogartikeln nur Preise dieses Artikels (Vergleichsgruppen zeigen auch andere).
export function todayBestPrice(product: Pick<GroceryProduct, "prices">, articleId?: string): number | undefined {
  const prices = product.prices
    .filter((price) => !price.requiresApp && !price.personalized && price.price > 0)
    .filter((price) => !articleId || !price.articleId || price.articleId === articleId)
    .map((price) => price.price);
  return prices.length ? Math.min(...prices) : undefined;
}

// Alarm-Artikel eines Produkts: Basics-Typ oder geprüfter Katalogartikel; sonst kein Alarm möglich.
export function alertItemFor(product: GroceryProduct): AlertItem | undefined {
  const size = formatPackageSize(product.packageSize);
  // Name für Liste und Nachrichten mit normalen Leerzeichen („Butter 250 g“).
  const itemName = [displayTitle(product), size].filter(Boolean).join(" ").replace(/\u00a0/g, " ").slice(0, 120);
  if (isBasicProduct(product)) {
    return { itemId: product.id, itemName, reference: size || undefined, todayPrice: todayBestPrice(product) };
  }
  const listId = toListProductId(product.id, product);
  const articleId = listId ? catalogArticleId(listId) : undefined;
  return articleId ? { itemId: articleId, itemName, todayPrice: todayBestPrice(product, articleId) } : undefined;
}

export type PriceAlertService = {
  load(): Promise<PriceAlert[]>;
  create(item: Pick<AlertItem, "itemId" | "itemName">, maxPrice: number | null): Promise<void>;
  setMaxPrice(id: string, maxPrice: number | null): Promise<void>;
  markSeen(ids: string[]): Promise<void>;
  remove(id: string): Promise<void>;
};

export function supabasePriceAlertService(client: SupabaseClient): PriceAlertService {
  const check = ({ error }: { error: unknown }) => {
    if (error) throw error;
  };
  return {
    async load() {
      const { data, error } = await client.rpc("my_price_alerts");
      if (error) throw error;
      return parsePriceAlerts(data);
    },
    async create(item, maxPrice) {
      // Nur diese Spalten darf die App schreiben; Konto und Ausgangspreis setzt der Server.
      check(await client.from("price_alerts").insert({ item_id: item.itemId, item_name: item.itemName, max_price: maxPrice }));
    },
    async setMaxPrice(id, maxPrice) {
      check(await client.from("price_alerts").update({ max_price: maxPrice }).eq("id", id));
    },
    async markSeen(ids) {
      if (ids.length) check(await client.from("price_alerts").update({ seen_at: new Date().toISOString() }).in("id", ids));
    },
    async remove(id) {
      check(await client.from("price_alerts").delete().eq("id", id));
    }
  };
}

export type PriceAlerts = {
  // null: noch nicht geladen (oder abgemeldet)
  alerts: PriceAlert[] | null;
  error: string;
  available: boolean;
  unread: number;
  reload: () => Promise<void>;
  create: (item: AlertItem, maxPrice: number | null) => Promise<void>;
  setMaxPrice: (id: string, maxPrice: number | null) => Promise<void>;
  remove: (id: string) => Promise<void>;
  // Löschen mit „Rückgängig“: sofort ausgeblendet, nach etwa 5 s gelöscht (keine Rückfrage).
  removeWithUndo: (alert: PriceAlert) => void;
  undoRemove: () => void;
  // Gerade gelöschter Alarm, solange „Rückgängig“ geht.
  pendingRemoval: PriceAlert | null;
  // Beim Öffnen von „Alarme“: neue Treffer als gesehen markieren. Die Zahl am Einstieg verschwindet sofort,
  // „Neu“ an den Treffern bleibt bis zum nächsten Laden sichtbar.
  markSeen: () => Promise<void>;
};

// Alarme des angemeldeten Kontos; lädt nach der Anmeldung und beim Zurückkehren in den Tab neu.
export function usePriceAlerts(service: PriceAlertService | null, userId: string | null): PriceAlerts {
  const [state, setState] = useState<{ userId: string | null; alerts: PriceAlert[] | null; error: string }>({ userId: null, alerts: null, error: "" });
  const [seenIds, setSeenIds] = useState<ReadonlySet<string>>(() => new Set());

  const reload = useCallback(async () => {
    if (!service || !userId) return;
    try {
      const alerts = await service.load();
      setState({ userId, alerts, error: "" });
    } catch (error) {
      setState((current) => ({ userId, alerts: current.userId === userId ? current.alerts : null, error: priceAlertErrorText(error) }));
    }
  }, [service, userId]);

  useEffect(() => {
    setSeenIds(new Set());
    void reload();
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reload]);

  const [pendingRemoval, setPendingRemoval] = useState<PriceAlert | null>(null);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const serviceRef = useRef(service);
  serviceRef.current = service;
  const deleterRef = useRef<ReturnType<typeof createDelayedDelete<PriceAlert>> | null>(null);
  if (!deleterRef.current) {
    deleterRef.current = createDelayedDelete<PriceAlert>(
      async (alert) => {
        try {
          await serviceRef.current?.remove(alert.id);
        } catch (error) {
          setState((current) => ({ ...current, error: priceAlertErrorText(error) }));
        } finally {
          await reloadRef.current();
        }
      },
      setPendingRemoval
    );
  }
  // Beim Verlassen der Seite oder Abmelden: angefangenes Löschen festschreiben.
  useEffect(() => {
    const deleter = deleterRef.current!;
    const onHide = () => void deleter.flush();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      void deleter.flush();
    };
  }, [service, userId]);

  const loaded = userId && state.userId === userId ? state.alerts : null;
  const alerts = loaded && pendingRemoval ? loaded.filter((alert) => alert.id !== pendingRemoval.id) : loaded;
  const unseenKey = (alerts ?? []).filter((alert) => alert.unread && !seenIds.has(alert.id)).map((alert) => alert.id).join(",");

  const markSeen = useCallback(async () => {
    if (!service || !unseenKey) return;
    const ids = unseenKey.split(",");
    try {
      await service.markSeen(ids);
      setSeenIds((current) => new Set([...current, ...ids]));
    } catch {
      // Bleibt ungelesen; beim nächsten Öffnen noch einmal.
    }
  }, [service, unseenKey]);

  const run = async (action: () => Promise<void>) => {
    if (!service || !userId) throw new Error("not authenticated");
    try {
      await action();
    } finally {
      await reload();
    }
  };

  return {
    alerts,
    error: userId && state.userId === userId ? state.error : "",
    available: Boolean(service),
    unread: unseenKey ? unseenKey.split(",").length : 0,
    reload,
    create: (item, maxPrice) => run(() => service!.create(item, maxPrice)),
    setMaxPrice: (id, maxPrice) => run(() => service!.setMaxPrice(id, maxPrice)),
    remove: (id) => run(() => service!.remove(id)),
    removeWithUndo: (alert) => deleterRef.current!.schedule(alert),
    undoRemove: () => void deleterRef.current!.undo(),
    pendingRemoval,
    markSeen
  };
}
