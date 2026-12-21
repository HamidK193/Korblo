import { timingSafeEqual } from "node:crypto";
import {
  accountId,
  fetchPlusUntil,
  isObject,
  type JsonObject,
  webhookAccounts,
} from "./revenuecat.ts";

export interface PlusStoreConfig {
  supabaseUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  revenueCatProject: string;
  revenueCatKey: string;
  webhookToken: string;
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

function authorizationMatches(header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const encoder = new TextEncoder();
  const received = encoder.encode(header);
  const expected = encoder.encode(`Bearer ${secret}`);
  return received.length === expected.length &&
    timingSafeEqual(received, expected);
}

export function createPlusHandlers(
  config: PlusStoreConfig,
  request: typeof fetch = fetch,
) {
  const configured = Boolean(
    config.supabaseUrl && config.anonKey && config.serviceRoleKey &&
      config.revenueCatProject && config.revenueCatKey,
  );

  function authHeaders(authorization: string, apikey: string) {
    return { authorization, apikey, "content-type": "application/json" };
  }

  async function rpc(
    name: string,
    parameters: JsonObject,
    authorization?: string,
  ): Promise<unknown> {
    const headers = authorization
      ? authHeaders(authorization, config.anonKey)
      : authHeaders(`Bearer ${config.serviceRoleKey}`, config.serviceRoleKey);
    const response = await request(
      `${config.supabaseUrl}/rest/v1/rpc/${name}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify(parameters),
        redirect: "error",
        signal: AbortSignal.timeout(4_000),
      },
    );
    if (!response.ok) throw new Error("Plus database operation failed");
    return await response.json();
  }

  async function reconcile(user: string, webhook: boolean): Promise<boolean> {
    const token = await rpc("begin_plus_store_sync", {
      p_user: user,
      p_webhook: webhook,
    });
    if (token === null) return true;
    if (!accountId(token)) {
      throw new Error("Plus database operation returned no sync token");
    }
    const expiry = await fetchPlusUntil(
      request,
      config.revenueCatProject,
      config.revenueCatKey,
      user,
    );
    return await rpc("finish_plus_store_sync", {
      p_user: user,
      p_token: token,
      p_valid_until: expiry,
    }) === true;
  }

  async function refresh(req: Request): Promise<Response> {
    if (req.method !== "POST") {
      return json({ error: "method_not_allowed" }, 405);
    }
    const authorization = req.headers.get("authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return json({ error: "unauthorized" }, 401);
    }
    if (!configured) return json({ error: "plus_unavailable" }, 503);

    try {
      const session = await request(`${config.supabaseUrl}/auth/v1/user`, {
        headers: authHeaders(authorization, config.anonKey),
        redirect: "error",
        signal: AbortSignal.timeout(4_000),
      });
      if (session.status === 401 || session.status === 403) {
        return json({ error: "unauthorized" }, 401);
      }
      if (!session.ok) return json({ error: "plus_unavailable" }, 503);
      const user: unknown = await session.json();
      const id = isObject(user) && user.is_anonymous !== true
        ? accountId(user.id)
        : null;
      if (!id) return json({ error: "unauthorized" }, 401);

      // Das aufrufende Konto wird allein aus der geprüften Auth-Sitzung bestimmt.
      await reconcile(id, false);
      return json(await rpc("my_plus", {}, authorization));
    } catch {
      return json({ error: "plus_unavailable" }, 503);
    }
  }

  async function webhook(req: Request): Promise<Response> {
    if (req.method !== "POST") {
      return json({ error: "method_not_allowed" }, 405);
    }
    if (!config.webhookToken) return json({ error: "plus_unavailable" }, 503);
    if (
      !authorizationMatches(
        req.headers.get("authorization"),
        config.webhookToken,
      )
    ) {
      return json({ error: "unauthorized" }, 401);
    }

    let payload: unknown;
    try {
      payload = await req.json();
    } catch {
      return json({ error: "invalid_event" }, 400);
    }
    if (
      !isObject(payload) || !isObject(payload.event) ||
      typeof payload.event.type !== "string"
    ) {
      return json({ error: "invalid_event" }, 400);
    }

    const users = webhookAccounts(payload.event);
    if (!users.length) return json({ ok: true });
    if (!configured) return json({ error: "plus_unavailable" }, 503);
    try {
      const completed = await Promise.all(
        users.map((user) => reconcile(user, true)),
      );
      if (completed.every(Boolean)) return json({ ok: true });
      // Wenn ein anderer Abgleich gewonnen hat, lässt ein Retry auch dessen
      // möglichen Fehler abdecken. Wiederholungen lesen den aktuellen Stand.
    } catch {
      // RevenueCat wiederholt fehlgeschlagene Webhook-Aufrufe.
    }
    return json({ error: "plus_unavailable" }, 503);
  }

  return { refresh, webhook };
}

export function plusStoreConfig(
  read: (key: string) => string | undefined,
): PlusStoreConfig {
  return {
    supabaseUrl: read("SUPABASE_URL") ?? "",
    anonKey: read("SUPABASE_ANON_KEY") ?? "",
    serviceRoleKey: read("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    revenueCatProject: read("REVENUECAT_PROJECT_ID") ?? "",
    revenueCatKey: read("REVENUECAT_V2_SECRET_KEY") ?? "",
    webhookToken: read("REVENUECAT_WEBHOOK_TOKEN") ?? "",
  };
}
