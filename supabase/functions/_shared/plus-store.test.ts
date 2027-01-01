import assert from "node:assert/strict";
import { createPlusHandlers, type PlusStoreConfig } from "./plus-store.ts";
import { fetchPlusUntil } from "./revenuecat.ts";

const userId = "11111111-1111-4111-8111-111111111111";
const otherId = "22222222-2222-4222-8222-222222222222";
const token = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const endsAt = Date.now() + 86_400_000;
const config: PlusStoreConfig = {
  supabaseUrl: "https://supabase.example.invalid",
  anonKey: "fixture-public-key",
  serviceRoleKey: "fixture-service-key",
  revenueCatProject: "fixture-project",
  revenueCatKey: "fixture-revenuecat-key",
  webhookToken: "fixture-webhook-secret",
};

function subscription(overrides: Record<string, unknown> = {}) {
  return {
    object: "subscription",
    customer_id: userId,
    original_customer_id: userId,
    environment: "production",
    store: "app_store",
    gives_access: true,
    ends_at: endsAt,
    entitlements: {
      object: "list",
      items: [{ lookup_key: "plus" }],
      next_page: null,
    },
    ...overrides,
  };
}

function fixtures(subscriptions = [subscription()]) {
  const starts: string[] = [];
  const commits: Array<{ user: string; expiry: string | null }> = [];
  let providerCalls = 0;
  let providerProblem = false;
  let signedIn = true;
  const respond = (...[input, init]: Parameters<typeof fetch>): Response => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    if (url.pathname === "/auth/v1/user") {
      assert.equal(headers.get("authorization"), "Bearer session");
      return signedIn
        ? Response.json({ id: userId, is_anonymous: false })
        : new Response(null, { status: 401 });
    }
    if (url.pathname.endsWith("/subscriptions")) {
      providerCalls++;
      assert.equal(url.origin, "https://api.revenuecat.com");
      assert.equal(url.searchParams.get("environment"), "production");
      assert.equal(
        headers.get("authorization"),
        "Bearer fixture-revenuecat-key",
      );
      return providerProblem
        ? new Response(null, { status: 503 })
        : Response.json({
          object: "list",
          items: subscriptions,
          next_page: null,
        });
    }
    const args = JSON.parse(String(init?.body));
    if (url.pathname.endsWith("/begin_plus_store_sync")) {
      assert.equal(headers.get("authorization"), "Bearer fixture-service-key");
      starts.push(args.p_user);
      return Response.json(token);
    }
    if (url.pathname.endsWith("/finish_plus_store_sync")) {
      assert.equal(args.p_token, token);
      commits.push({ user: args.p_user, expiry: args.p_valid_until });
      return Response.json(true);
    }
    if (url.pathname.endsWith("/my_plus")) {
      assert.equal(headers.get("authorization"), "Bearer session");
      const expiry = commits.at(-1)?.expiry ?? null;
      return Response.json({
        active: Boolean(expiry),
        source: expiry ? "abo" : null,
        until: expiry,
      });
    }
    assert.fail(`Unexpected operation ${url.pathname}`);
  };
  const request: typeof fetch = (...args) => Promise.resolve(respond(...args));
  return {
    ...createPlusHandlers(config, request),
    starts,
    commits,
    providerCalls: () => providerCalls,
    failProvider: () => providerProblem = true,
    failAuth: () => signedIn = false,
  };
}

function refreshRequest() {
  return new Request(
    "https://supabase.example.invalid/functions/v1/plus-refresh",
    {
      method: "POST",
      headers: { authorization: "Bearer session" },
      body: JSON.stringify({ user_id: otherId, valid_until: "2099-01-01" }),
    },
  );
}

function eventRequest(event: unknown, secret = config.webhookToken) {
  return new Request(
    "https://supabase.example.invalid/functions/v1/plus-revenuecat-webhook",
    {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
      body: JSON.stringify({ event }),
    },
  );
}

Deno.test("refresh grants store access to the verified account", async () => {
  const client = fixtures([subscription({ store: "play_store" })]);
  const response = await client.refresh(refreshRequest());
  assert.equal(response.status, 200);
  assert.deepEqual(client.starts, [userId]);
  assert.deepEqual(await response.json(), {
    active: true,
    source: "abo",
    until: new Date(endsAt).toISOString(),
  });
});

Deno.test("failed auth cannot start a plus reconciliation", async () => {
  const client = fixtures();
  client.failAuth();
  assert.equal((await client.refresh(refreshRequest())).status, 401);
  assert.deepEqual(client.starts, []);
});

Deno.test("sandbox, transfers, expired, promotions and revoked purchases cannot grant Plus", async () => {
  const client = fixtures([
    subscription({ environment: "sandbox" }),
    subscription({ original_customer_id: otherId }),
    subscription({ customer_id: otherId }),
    subscription({ ends_at: Date.now() - 1 }),
    subscription({ store: "promotional" }),
    subscription({ gives_access: false }),
    subscription({
      entitlements: {
        object: "list",
        items: [{ lookup_key: "other" }],
        next_page: null,
      },
    }),
  ]);
  await client.refresh(refreshRequest());
  assert.deepEqual(client.commits, [{ user: userId, expiry: null }]);
});

Deno.test("webhook checks its header and skips sandbox deliveries", async () => {
  const client = fixtures();
  const payload = {
    type: "RENEWAL",
    environment: "PRODUCTION",
    app_user_id: userId,
  };
  assert.equal(
    (await client.webhook(eventRequest(payload, "wrong"))).status,
    401,
  );
  assert.equal(
    (await client.webhook(eventRequest({ ...payload, environment: "SANDBOX" })))
      .status,
    200,
  );
  assert.equal(client.providerCalls(), 0);
  assert.deepEqual(client.starts, []);
});

Deno.test("webhook rereads current status on transfer and binds both accounts independently", async () => {
  const client = fixtures();
  const event = {
    type: "TRANSFER",
    transferred_from: [userId],
    transferred_to: [otherId, otherId],
  };
  assert.equal((await client.webhook(eventRequest(event))).status, 200);
  assert.deepEqual(client.starts, [userId, otherId]);
  assert.deepEqual(client.commits, [{
    user: userId,
    expiry: new Date(endsAt).toISOString(),
  }, {
    user: otherId,
    expiry: null,
  }]);
});

Deno.test("provider outage leaves existing access untouched and signals a retry", async () => {
  const client = fixtures();
  client.failProvider();
  const response = await client.webhook(
    eventRequest({ type: "EXPIRATION", app_user_id: userId }),
  );
  assert.equal(response.status, 503);
  assert.deepEqual(client.commits, []);
});

Deno.test("subscription pagination preserves the verified production scope", async () => {
  const seen: Array<string | null> = [];
  const request: typeof fetch = (input) => {
    const url = new URL(String(input));
    assert.equal(url.searchParams.get("environment"), "production");
    const after = url.searchParams.get("starting_after");
    seen.push(after);
    return Promise.resolve(Response.json({
      object: "list",
      items: after
        ? [subscription({ auto_renewal_status: "will_not_renew" })]
        : [],
      next_page: after
        ? null
        : `${url.pathname}?starting_after=after-expired-subscription`,
    }));
  };
  const expiry = await fetchPlusUntil(
    request,
    config.revenueCatProject,
    config.revenueCatKey,
    userId,
  );
  assert.equal(expiry, new Date(endsAt).toISOString());
  assert.deepEqual(seen, [null, "after-expired-subscription"]);
});

Deno.test("test events are acknowledged without contacting the provider", async () => {
  const client = fixtures();
  const response = await client.webhook(
    eventRequest({ type: "TEST", app_user_id: userId }),
  );
  assert.equal(response.status, 200);
  assert.equal(client.providerCalls(), 0);
  assert.deepEqual(client.commits, []);
});

Deno.test("event order and duplicates never override the verified purchase", async () => {
  const client = fixtures([
    subscription({ auto_renewal_status: "will_not_renew" }),
  ]);
  for (const type of ["CANCELLATION", "CANCELLATION", "EXPIRATION"]) {
    const response = await client.webhook(
      eventRequest({ type, environment: "PRODUCTION", app_user_id: userId }),
    );
    assert.equal(response.status, 200);
  }
  assert.equal(client.providerCalls(), 3);
  assert.deepEqual(
    client.commits,
    Array(3).fill({ user: userId, expiry: new Date(endsAt).toISOString() }),
  );
});

Deno.test("a stale renewal cannot restore a revoked entitlement", async () => {
  const client = fixtures([subscription({ gives_access: false })]);
  const response = await client.webhook(
    eventRequest({ type: "RENEWAL", app_user_id: userId }),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(client.commits, [{ user: userId, expiry: null }]);
});
