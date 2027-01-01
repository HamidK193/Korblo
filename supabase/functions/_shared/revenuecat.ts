export type JsonObject = Record<string, unknown>;

export function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function accountId(value: unknown): string | null {
  return typeof value === "string" &&
      /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
    ? value
    : null;
}

function readList(value: unknown) {
  if (
    !isObject(value) || value.object !== "list" ||
    !Array.isArray(value.items) ||
    !(value.next_page == null || typeof value.next_page === "string")
  ) {
    throw new Error("Entitlement provider returned an invalid list");
  }
  return { items: value.items as unknown[], next: value.next_page ?? null };
}

function plusExpiry(item: unknown, user: string) {
  if (
    !isObject(item) || item.object !== "subscription" ||
    typeof item.gives_access !== "boolean"
  ) {
    throw new Error("Entitlement provider returned an invalid subscription");
  }
  if (
    !item.gives_access || item.environment !== "production" ||
    (item.store !== "app_store" && item.store !== "play_store") ||
    item.customer_id !== user || item.original_customer_id !== user
  ) return 0;

  const entitlements = readList(item.entitlements);
  if (
    !entitlements.items.some((entry) =>
      isObject(entry) && entry.lookup_key === "plus"
    )
  ) {
    if (entitlements.next) {
      throw new Error(
        "Entitlement provider returned an incomplete entitlement list",
      );
    }
    return 0;
  }

  if (typeof item.ends_at !== "number" || !Number.isSafeInteger(item.ends_at)) {
    throw new Error("Entitlement provider returned an invalid renewal date");
  }
  return item.ends_at;
}

export async function fetchPlusUntil(
  request: typeof fetch,
  project: string,
  secret: string,
  user: string,
): Promise<string | null> {
  const url = new URL(
    `/v2/projects/${encodeURIComponent(project)}/customers/${
      encodeURIComponent(user)
    }/subscriptions`,
    "https://api.revenuecat.com",
  );
  url.searchParams.set("environment", "production");
  url.searchParams.set("limit", "100");

  let latest = 0;
  for (let page = 0; page < 5; page++) {
    const response = await request(url, {
      headers: {
        authorization: `Bearer ${secret}`,
        accept: "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(4_000),
    });
    // Bei fehlenden oder widersprüchlichen Provider-Daten bleibt der bisherige
    // Stand bis zum nächsten Abgleich oder seinem regulären Ablauf erhalten.
    if (!response.ok) throw new Error("Entitlement provider is unavailable");
    const list = readList(await response.json());
    for (const item of list.items) {
      latest = Math.max(latest, plusExpiry(item, user));
    }
    if (!list.next) {
      return latest > Date.now() ? new Date(latest).toISOString() : null;
    }

    const next = new URL(list.next, url);
    const cursor = next.searchParams.get("starting_after");
    if (
      next.origin !== url.origin || next.pathname !== url.pathname || !cursor
    ) {
      throw new Error("Entitlement provider returned an invalid page cursor");
    }
    url.searchParams.set("starting_after", cursor);
  }
  throw new Error("Entitlement provider did not return a complete result");
}

export function webhookAccounts(event: JsonObject): string[] {
  if (event.environment === "SANDBOX" || event.type === "TEST") return [];

  // TRANSFER kann ohne environment eintreffen. Der anschließende Abgleich
  // überprüft für jede betroffene UUID stets ausschließlich Produktion.
  const candidates = event.type === "TRANSFER"
    ? [
      ...(Array.isArray(event.transferred_from) ? event.transferred_from : []),
      ...(Array.isArray(event.transferred_to) ? event.transferred_to : []),
    ]
    : [event.app_user_id, event.original_app_user_id];

  return Array.from(
    new Set(candidates.map(accountId).filter((value) => value !== null)),
  );
}
