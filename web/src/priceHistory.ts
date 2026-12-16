import { supabase } from "./supabase";

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 56;
const PAGE_SIZE = 1000;
export const ARTICLE_UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const berlinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export type HistoryObservation = {
  price: number | string;
  observed_at: string;
  offer_type: string | null;
  requires_app: boolean | null;
  is_personalized: boolean | null;
};

export type DailyMinimum = { day: string; price: number };

export function dailyMinima(rows: HistoryObservation[], now = new Date()): DailyMinimum[] {
  const end = now.getTime();
  const start = end - HISTORY_DAYS * DAY_MS;
  const byDay = new Map<string, number>();
  for (const row of rows) {
    if (row.requires_app || row.is_personalized || row.offer_type === "app_discount") continue;
    const time = Date.parse(row.observed_at);
    const price = Number(row.price);
    if (!Number.isFinite(time) || time < start || time > end || !Number.isFinite(price) || price <= 0) continue;
    const parts = berlinDay.formatToParts(time);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)?.value;
    const day = `${part("year")}-${part("month")}-${part("day")}`;
    byDay.set(day, Math.min(price, byDay.get(day) ?? price));
  }
  return [...byDay].map(([day, price]) => ({ day, price })).sort((a, b) => a.day.localeCompare(b.day));
}

export async function loadPriceHistory(articleId: string, signal: AbortSignal, now = new Date()): Promise<DailyMinimum[]> {
  if (!supabase || !ARTICLE_UUID.test(articleId)) return [];
  const start = new Date(now.getTime() - HISTORY_DAYS * DAY_MS).toISOString();
  const rows: HistoryObservation[] = [];
  for (let offset = 0; !signal.aborted; offset += PAGE_SIZE) {
    // RLS liefert nur veröffentlichte Beobachtungen. Die aktuellen Preise allein enthalten keinen Verlauf.
    const { data, error } = await supabase.from("price_observations")
      .select("price,observed_at,offer_type,requires_app,is_personalized")
      .eq("article_id", articleId)
      .eq("country_code", "DE")
      .eq("price_basis", "pack")
      .gte("observed_at", start)
      .lte("observed_at", now.toISOString())
      .order("observed_at", { ascending: false })
      .order("id")
      .range(offset, offset + PAGE_SIZE - 1)
      .abortSignal(signal)
      .returns<HistoryObservation[]>();
    if (error) throw new Error(error.message);
    if (!data?.length) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return dailyMinima(rows, now);
}
