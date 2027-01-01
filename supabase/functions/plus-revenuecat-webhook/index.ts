import { createPlusHandlers, plusStoreConfig } from "../_shared/plus-store.ts";

Deno.serve(
  createPlusHandlers(plusStoreConfig((key) => Deno.env.get(key))).webhook,
);
