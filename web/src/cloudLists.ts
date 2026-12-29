import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { BrandType, GroceryProduct } from "./data";
import { packshotImageFields, type PackshotFields } from "./packshot";
import { articleWebId, catalogArticleId, isTypeId } from "./listIds";
import { mapBaseProduct, type ProductRow } from "./supabase";
import { clampQuantity, type ListItem } from "./listSync";

// Listen im Konto, wie in der App (Migration 20261208150000_personal_lists, Vertrag dort im Kopf):
// persönlicher Haushalt kind 'privat' („Meine Listen“) über ensure_personal_household,
// Listen in shared_lists, Artikel in shared_list_items. Gruppenlisten liegen in anderen Haushalten.
// Die Zugriffsregeln (RLS) erlauben nur Mitgliedern Lesen und Schreiben.

export type HouseholdKind = "familie" | "wg" | "freunde" | "privat";
export type Household = { id: string; name: string; kind: HouseholdKind; emoji: string };
export type Member = { householdId: string; userId: string; displayName: string; role: "admin" | "mitglied" };
export type SharedList = { id: string; householdId: string; name: string; emoji: string };
export type InvitePreview = { householdId: string; name: string; kind: HouseholdKind; emoji: string; memberCount: number };
export type Overview = { households: Household[]; members: Member[]; lists: SharedList[] };
// Einladung an die eigene Anmelde-Adresse (Profil → Gruppen).
export type ReceivedInvite = { code: string; householdId: string; name: string; kind: HouseholdKind; emoji: string; memberCount: number; invitedBy: string | null; expiresAt: string };
// Offene Einladung an eine Adresse, aus Sicht der Gruppe.
export type SentInvite = { code: string; email: string; invitedBy: string | null; expiresAt: string };
export type ListCounts = Record<string, { open: number; checked: number }>;

export const KIND_LABELS: Record<HouseholdKind, string> = { familie: "Familie", wg: "WG", freunde: "Freunde", privat: "Meine Körbe" };
export const DEFAULT_LIST = { name: "Wocheneinkauf", emoji: "🛒" };
export const INVITE_CODE_LENGTH = 8;
// Wie in der App (mobile/src/app/familie/neu.tsx); Einladungen gelten 7 Tage, Gruppen haben bis zu 6 Mitglieder.
export type GroupKind = Exclude<HouseholdKind, "privat">;
export const GROUP_KINDS: { kind: GroupKind; emoji: string; example: string }[] = [
  { kind: "familie", emoji: "🏠", example: "z. B. Familie Müller" },
  { kind: "wg", emoji: "🛋️", example: "z. B. WG Gartenstraße" },
  { kind: "freunde", emoji: "🎉", example: "z. B. Grillabend" }
];
// Wie in der App (mobile/src/app/liste-bearbeiten.tsx); Grenzen der Tabelle shared_lists: Name 1–40 Zeichen.
export const LIST_EMOJIS = ["🛒", "🎉", "🏠", "🥗", "🍝", "🧺", "👶", "🐶"];
export const LIST_NAME_SUGGESTIONS = ["Wocheneinkauf", "Party", "Grillen", "Vorrat"];
export const LIST_NAME_MAX = 40;
export const INVITE_VALID_DAYS = 7;
export const GROUP_MAX_MEMBERS = 6;

export type ListService = {
  ensurePersonalHousehold(displayName: string): Promise<string>;
  loadOverview(): Promise<Overview>;
  createList(householdId: string, name: string, emoji: string, requestId?: string): Promise<SharedList>;
  loadItems(listId: string): Promise<ListItem[]>;
  pushChanges(listId: string, upserts: ListItem[], deletes: string[]): Promise<void>;
  // Live-Abgleich: ruft onChange bei jeder Änderung an der Liste auf; gibt das Abmelden zurück.
  subscribe(listId: string, onChange: () => void): () => void;
  // Listen angelegt, umbenannt, gelöscht oder in eine Gruppe verschoben (household_id ändert sich).
  subscribeLists(onChange: (change: ListChange) => void): () => void;
  previewInvite(code: string): Promise<InvitePreview | undefined>;
  joinGroup(code: string, displayName: string): Promise<string>;
  createGroup(name: string, kind: GroupKind, emoji: string, displayName: string): Promise<string>;
  // Neuer Einladungscode (8 Zeichen) für eine Gruppe, nie für den persönlichen Haushalt.
  createInvite(householdId: string): Promise<string>;
  // Liste in einen anderen Haushalt verschieben (eigene Liste → Gruppe und zurück); Artikel bleiben.
  moveList(listId: string, householdId: string): Promise<void>;
  renameList(listId: string, name: string, emoji: string): Promise<void>;
  // Löscht die Liste mit allen Artikeln (bei Gruppenlisten für alle Mitglieder).
  deleteList(listId: string): Promise<void>;
  leaveGroup(householdId: string): Promise<void>;
  // Einladungen an eine E-Mail-Adresse (Migration 20261208200000).
  inviteByEmail(householdId: string, email: string): Promise<string>;
  loadMyInvites(): Promise<ReceivedInvite[]>;
  declineInvite(code: string): Promise<void>;
  loadGroupInvites(householdId: string): Promise<SentInvite[]>;
  revokeInvite(code: string): Promise<void>;
  // Offene und abgehakte Artikel je Liste (für die Gruppenübersicht).
  loadListCounts(listIds: string[]): Promise<ListCounts>;
  // Listenartikel aus der App, die die Website noch nicht geladen hat (ohne Preise):
  // Katalogartikel (article_id) und Produkttypen (z. B. milk_15).
  loadListProducts(listProductIds: string[]): Promise<GroceryProduct[]>;
  // Plus-Grenzen je Gruppe; null, wenn der Server sie noch nicht kennt.
  loadHouseholdLimits(): Promise<HouseholdLimits | null>;
};

export type ListChange = { event: "INSERT" | "UPDATE" | "DELETE"; listId: string };

// DELETE-Ereignisse auf shared_lists erreichen jeden Abonnenten ohne Rechteprüfung:
// nur auf bekannte Listen reagieren. INSERT und UPDATE kommen nur für sichtbare Listen.
export function isRelevantListChange(change: ListChange, overview: Overview | null | undefined) {
  if (change.event !== "DELETE") return true;
  return Boolean(overview?.lists.some((list) => list.id === change.listId));
}

type ErrorLike = { code?: string; message?: string };

// Die Funktion fehlt auf dem Server (Migration noch nicht eingespielt).
export function isMissingFunctionError(error: unknown) {
  const { code, message = "" } = (error && typeof error === "object" ? error : {}) as ErrorLike;
  return code === "PGRST202" || code === "42883" || /could not find the function|function .* does not exist/i.test(message);
}

// Server-Grenze ohne Plus (Migration 20261209220000_plus_limits, docs/MONETARISIERUNG.md).
export const PLUS_REQUIRED_TEXT =
  "Dafür brauchst du Korblo Plus. Kostenlos sind 1 Gruppe mit 2 Personen und 1 gemeinsamer Korb.";

export function isPlusRequiredError(error: unknown): boolean {
  return String((error as ErrorLike | null)?.message ?? error ?? "").includes("plus_required");
}

// Plus-Grenzen je Gruppe (public.my_household_limits(), Migration 20261209220000_plus_limits).
// listLimit/liveListId nur ohne Plus; liveListId ist die einzige änderbare Liste der Gruppe.
export type HouseholdLimit = {
  householdId: string;
  plus: boolean;
  members: number;
  memberLimit: number;
  lists: number;
  listLimit: number | null;
  liveListId: string | null;
};
export type HouseholdLimits = Record<string, HouseholdLimit>;

export const READ_ONLY_LIST_TEXT = "Nur lesen – mit Plus wieder bearbeitbar";

export function parseHouseholdLimits(data: unknown): HouseholdLimits {
  const result: HouseholdLimits = {};
  for (const row of Array.isArray(data) ? (data as Row[]) : []) {
    if (!row || typeof row.household_id !== "string") continue;
    const plus = row.plus === true;
    result[row.household_id] = {
      householdId: row.household_id,
      plus,
      members: Number(row.members) || 0,
      memberLimit: Number(row.member_limit) || (plus ? GROUP_MAX_MEMBERS : 2),
      lists: Number(row.lists) || 0,
      listLimit: row.list_limit === null || row.list_limit === undefined ? null : Number(row.list_limit),
      liveListId: typeof row.live_list_id === "string" ? row.live_list_id : null
    };
  }
  return result;
}

// „2 von 2 Personen“ (+ „bis 6 mit Plus“ ohne Plus).
export function memberLimitText(limit: HouseholdLimit) {
  const text = `${limit.members} von ${limit.memberLimit} ${limit.memberLimit === 1 ? "Person" : "Personen"}`;
  return limit.plus ? text : `${text} · bis ${GROUP_MAX_MEMBERS} mit Plus`;
}

// Ohne Plus bleibt nur die älteste Liste einer Gruppe änderbar; die anderen sind nur lesbar.
export function isReadOnlyList(list: Pick<SharedList, "id" | "householdId">, limits: HouseholdLimits | null | undefined) {
  const limit = limits?.[list.householdId];
  return Boolean(limit && !limit.plus && limit.liveListId && limit.liveListId !== list.id);
}

export function groupIsFull(limit: HouseholdLimit | undefined) {
  return Boolean(limit && limit.members >= limit.memberLimit);
}

export function groupListsFull(limit: HouseholdLimit | undefined) {
  return Boolean(limit && limit.listLimit !== null && limit.lists >= limit.listLimit);
}

export function familyErrorText(error: unknown): string {
  const message = String((error as ErrorLike | null)?.message ?? error ?? "");
  if (message.includes("invalid or expired code")) return "Der Code ist ungültig oder abgelaufen.";
  if (message.includes("plus_required")) return PLUS_REQUIRED_TEXT;
  if (message.includes("too many groups")) return "Mit Plus kannst du in bis zu 3 Gruppen sein.";
  if (message.includes("household full")) return "Diese Gruppe hat schon 6 Mitglieder.";
  if (message.includes("cannot be joined") || message.includes("cannot be shared")) return "Dieser Korb lässt sich nicht teilen.";
  if (message.includes("last personal list")) return "Dein letzter eigener Korb bleibt. Leere ihn oder lege vorher einen neuen an.";
  if (message.includes("invalid email")) return "Das sieht nicht nach einer E-Mail-Adresse aus.";
  if (message.includes("already a member")) return "Diese Person ist schon in der Gruppe.";
  if (message.includes("cannot invite yourself")) return "Das ist deine eigene Adresse.";
  if (message.includes("too many invites")) return "Zu viele offene Einladungen. Zieh erst ein paar zurück.";
  if (message.includes("not a member")) return "Du bist nicht (mehr) in dieser Gruppe.";
  if (message.includes("not authenticated") || message.includes("JWT")) return "Bitte melde dich zuerst an.";
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(message)) return "Keine Verbindung. Versuch es gleich noch einmal.";
  return "Das hat nicht geklappt. Versuch es gleich noch einmal.";
}

export function normalizeInviteCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, INVITE_CODE_LENGTH);
}

// Anzeigename im eigenen Haushalt (nur für einen selbst sichtbar): Teil der Adresse vor dem @, wie in der App.
export function personalDisplayName(email: string | null | undefined) {
  return ((email ?? "").split("@")[0].trim() || "Ich").slice(0, 30);
}

export type AccountLists = {
  personalId: string | null;
  // Server kennt die eigenen Listen noch nicht: der Korb bleibt in diesem Browser.
  personalUnavailable: boolean;
  overview: Overview;
  activeListId: string | null;
};

// Nach dem Anmelden: persönlichen Haushalt sichern, Listen laden, aktive Liste wählen
// (zuletzt genutzte, sonst die erste eigene; ohne eigene Liste wird „Wocheneinkauf“ angelegt).
export async function openAccountLists(service: ListService, input: { displayName: string; preferredListId?: string | null }): Promise<AccountLists> {
  let personalId: string | null = null;
  let personalUnavailable = false;
  try {
    personalId = await service.ensurePersonalHousehold(input.displayName);
  } catch (error) {
    if (!isMissingFunctionError(error)) throw error;
    personalUnavailable = true;
  }
  const overview = await service.loadOverview();
  if (personalId && !overview.lists.some((list) => list.householdId === personalId)) {
    overview.lists.push(await service.createList(personalId, DEFAULT_LIST.name, DEFAULT_LIST.emoji));
  }
  // Öffnen lassen sich nur die eigenen Listen und Gruppenlisten (nie ein fremder oder unbekannter 'privat'-Haushalt).
  const usable = usableLists(overview, personalId);
  const preferred = input.preferredListId ? usable.find((list) => list.id === input.preferredListId) : undefined;
  const firstPersonal = personalId ? usable.find((list) => list.householdId === personalId) : undefined;
  return { personalId, personalUnavailable, overview, activeListId: preferred?.id ?? firstPersonal?.id ?? null };
}

export async function copyListForShopping(service: ListService, input: {
  personalId: string;
  source: SharedList;
  currentItems?: ListItem[];
  existingNames: string[];
}) {
  const { personalId, source, currentItems, existingNames } = input;
  const items = (currentItems ?? await service.loadItems(source.id)).map((item) => ({ ...item, checked: false }));
  const base = source.name.trim() || "Korb";
  const names = new Set(existingNames);
  let name = "";
  for (let number = 1; ; number++) {
    const suffix = number === 1 ? " (Einkauf)" : ` (Einkauf ${number})`;
    name = base.slice(0, LIST_NAME_MAX - suffix.length) + suffix;
    if (!names.has(name)) break;
  }
  const list = await service.createList(personalId, name, source.emoji || "🛒");
  try {
    await service.pushChanges(list.id, items, []);
  } catch (error) {
    // Eine fehlgeschlagene Kopie entfernen, sofern die Verbindung noch steht.
    await service.deleteList(list.id).catch(() => undefined);
    throw error;
  }
  return { list, items };
}

export function usableLists(overview: Overview, personalId: string | null) {
  const groups = new Set(groupsOf(overview, personalId).map((household) => household.id));
  return overview.lists.filter((list) => list.householdId === personalId || groups.has(list.householdId));
}

// Gruppen ohne den persönlichen Haushalt.
export function groupsOf(overview: Overview, personalId: string | null) {
  return overview.households.filter((household) => household.kind !== "privat" && household.id !== personalId);
}

type Row = Record<string, unknown>;

function rows(result: { data: unknown; error: unknown }): Row[] {
  if (result.error) throw result.error;
  return Array.isArray(result.data) ? (result.data as Row[]) : [];
}

function toList(row: Row): SharedList {
  return { id: String(row.id), householdId: String(row.household_id), name: String(row.name), emoji: String(row.emoji ?? "") };
}

type ArticleRow = PackshotFields & {
  article_id: string;
  name: string;
  brand_name: string | null;
  brand_type?: BrandType | null;
  category: string | null;
  gtin?: string | null;
  labels_tags?: string[] | null;
  search_kind?: string | null;
  subcategory?: string | null;
  package_size: string | null;
};

export function articleProduct(row: ArticleRow): GroceryProduct {
  return {
    id: articleWebId(row.article_id),
    articleId: row.article_id,
    name: row.name,
    brand: row.brand_name ?? undefined,
    brandType: row.brand_type ?? undefined,
    category: row.category ?? "Sonstiges",
    gtin: row.gtin ?? undefined,
    labels: row.labels_tags ?? undefined,
    productType: row.subcategory ?? undefined,
    searchKind: row.search_kind,
    packageSize: row.package_size ?? "",
    symbolName: "",
    prices: [],
    ...(packshotImageFields(row) ?? {})
  };
}

export function supabaseListService(client: SupabaseClient): ListService {
  return {
    async ensurePersonalHousehold(displayName) {
      const { data, error } = await client.rpc("ensure_personal_household", { p_display_name: displayName });
      if (error) throw error;
      return String(data);
    },
    async loadOverview() {
      const [households, members, lists] = await Promise.all([
        client.from("households").select("id, name, kind, emoji").order("created_at"),
        client.from("household_members").select("household_id, user_id, display_name, role").order("joined_at"),
        client.from("shared_lists").select("id, household_id, name, emoji").order("created_at")
      ]);
      return {
        households: rows(households).map((row) => ({
          id: String(row.id),
          name: String(row.name),
          kind: row.kind as HouseholdKind,
          emoji: String(row.emoji ?? "")
        })),
        members: rows(members).map((row) => ({
          householdId: String(row.household_id),
          userId: String(row.user_id),
          displayName: String(row.display_name),
          role: row.role === "admin" ? "admin" : "mitglied"
        })),
        lists: rows(lists).map(toList)
      };
    },
    async createList(householdId, name, emoji, requestId) {
      const columns = "id, household_id, name, emoji";
      try {
        const { data, error } = await client
          .from("shared_lists")
          .insert({ id: requestId, household_id: householdId, name, emoji })
          .select(columns)
          .single();
        if (error) throw error;
        return toList(data as Row);
      } catch (error) {
        // Ein Commit kann trotz verlorener Antwort erfolgt sein. Dieselbe ID nur lesen,
        // damit ein späterer Versuch keinen zweiten Korb anlegt oder den ersten überschreibt.
        if (requestId) {
          const existing = await client.from("shared_lists").select(columns)
            .eq("id", requestId).eq("household_id", householdId).maybeSingle()
            .then((result) => result.error ? null : result.data, () => null);
          if (existing) return toList(existing as Row);
        }
        throw error;
      }
    },
    async loadItems(listId) {
      const result = await client.from("shared_list_items").select("product_id, quantity, checked, added_by, checked_by").eq("list_id", listId).order("updated_at");
      return rows(result).map((row) => ({
        productId: String(row.product_id),
        quantity: clampQuantity(Number(row.quantity)),
        checked: Boolean(row.checked),
        addedBy: typeof row.added_by === "string" ? row.added_by : null,
        checkedBy: typeof row.checked_by === "string" ? row.checked_by : null
      }));
    },
    async pushChanges(listId, upserts, deletes) {
      // Erst entfernen: das geht auch in Listen, die ohne Plus nur lesbar sind.
      if (deletes.length) {
        const { error } = await client.from("shared_list_items").delete().eq("list_id", listId).in("product_id", deletes);
        if (error) throw error;
      }
      if (upserts.length) {
        const { error } = await client.from("shared_list_items").upsert(
          upserts.map((item) => ({ list_id: listId, product_id: item.productId, quantity: clampQuantity(item.quantity), checked: item.checked })),
          { onConflict: "list_id,product_id" }
        );
        if (error) throw error;
      }
    },
    subscribe(listId, onChange) {
      // Wie in der App: Änderungen dieser Liste; gelöschte Zeilen lassen sich nicht filtern, tragen aber die list_id.
      const channels: RealtimeChannel[] = [
        client
          .channel(`web-list-${listId}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "shared_list_items", filter: `list_id=eq.${listId}` }, () => onChange())
          .subscribe(),
        client
          .channel(`web-list-deletes-${listId}`)
          .on("postgres_changes", { event: "DELETE", schema: "public", table: "shared_list_items" }, (payload) => {
            if ((payload.old as { list_id?: string }).list_id === listId) onChange();
          })
          .subscribe()
      ];
      return () => {
        channels.forEach((channel) => void client.removeChannel(channel));
      };
    },
    subscribeLists(onChange) {
      const channel = client
        .channel("web-shared-lists")
        .on("postgres_changes", { event: "*", schema: "public", table: "shared_lists" }, (payload) => {
          const row = (payload.eventType === "DELETE" ? payload.old : payload.new) as { id?: string };
          if (row?.id) onChange({ event: payload.eventType as ListChange["event"], listId: row.id });
        })
        .subscribe();
      return () => {
        void client.removeChannel(channel);
      };
    },
    async previewInvite(code) {
      const [row] = rows(await client.rpc("preview_household_invite", { p_code: code }));
      return row
        ? { householdId: String(row.household_id), name: String(row.name), kind: row.kind as HouseholdKind, emoji: String(row.emoji ?? ""), memberCount: Number(row.member_count) }
        : undefined;
    },
    async joinGroup(code, displayName) {
      const { data, error } = await client.rpc("join_household", { p_code: code, p_display_name: displayName });
      if (error) throw error;
      return String(data);
    },
    async createGroup(name, kind, emoji, displayName) {
      const { data, error } = await client.rpc("create_household", {
        p_name: name.trim().slice(0, 40),
        p_kind: kind,
        p_emoji: emoji,
        p_display_name: displayName.trim().slice(0, 30)
      });
      if (error) throw error;
      return String(data);
    },
    async createInvite(householdId) {
      const { data, error } = await client.rpc("create_household_invite", { p_household: householdId });
      if (error) throw error;
      return String(data);
    },
    async moveList(listId, householdId) {
      const { error } = await client.from("shared_lists").update({ household_id: householdId }).eq("id", listId);
      if (error) throw error;
    },
    async renameList(listId, name, emoji) {
      const { error } = await client.from("shared_lists").update({ name, emoji }).eq("id", listId);
      if (error) throw error;
    },
    async deleteList(listId) {
      const { error } = await client.from("shared_lists").delete().eq("id", listId);
      if (error) throw error;
    },
    async leaveGroup(householdId) {
      const { error } = await client.rpc("leave_household", { p_household: householdId });
      if (error) throw error;
    },
    async inviteByEmail(householdId, email) {
      const { data, error } = await client.rpc("invite_to_household_by_email", { p_household: householdId, p_email: email.trim().toLowerCase() });
      if (error) throw error;
      return String(data);
    },
    async loadMyInvites() {
      return rows(await client.rpc("my_household_invites")).map((row) => ({
        code: String(row.code),
        householdId: String(row.household_id),
        name: String(row.name),
        kind: row.kind as HouseholdKind,
        emoji: String(row.emoji ?? ""),
        memberCount: Number(row.member_count),
        invitedBy: row.invited_by ? String(row.invited_by) : null,
        expiresAt: String(row.expires_at)
      }));
    },
    async declineInvite(code) {
      const { error } = await client.rpc("decline_household_invite", { p_code: code });
      if (error) throw error;
    },
    async loadGroupInvites(householdId) {
      return rows(await client.rpc("household_email_invites", { p_household: householdId })).map((row) => ({
        code: String(row.code),
        email: String(row.invited_email),
        invitedBy: row.invited_by ? String(row.invited_by) : null,
        expiresAt: String(row.expires_at)
      }));
    },
    async revokeInvite(code) {
      const { error } = await client.rpc("revoke_household_invite", { p_code: code });
      if (error) throw error;
    },
    async loadListCounts(listIds) {
      const counts: ListCounts = Object.fromEntries(listIds.map((id) => [id, { open: 0, checked: 0 }]));
      if (!listIds.length) return counts;
      const result = rows(await client.from("shared_list_items").select("list_id, checked").in("list_id", listIds).limit(5000));
      for (const row of result) {
        const entry = counts[String(row.list_id)];
        if (entry) entry[row.checked ? "checked" : "open"] += 1;
      }
      return counts;
    },
    async loadHouseholdLimits() {
      const { data, error } = await client.rpc("my_household_limits");
      if (error) {
        if (isMissingFunctionError(error)) return null;
        throw error;
      }
      return parseHouseholdLimits(data);
    },
    async loadListProducts(listProductIds) {
      const unique = Array.from(new Set(listProductIds));
      const articleIds = unique.filter((id) => catalogArticleId(id)).slice(0, 150);
      const typeIds = unique.filter((id) => !catalogArticleId(id) && isTypeId(id)).slice(0, 150);
      const [articles, types] = await Promise.all([
        articleIds.length
          ? client
            .from("public_catalog_articles")
            .select("article_id, name, brand_name, category, package_size, image_url, image_thumb_url, image_source_url, image_license, image_attribution, image_ai")
            .in("article_id", articleIds)
          : { data: [], error: null },
        typeIds.length
          ? client.from("products").select("id, name, category, package_size").in("id", typeIds)
          : { data: [], error: null }
      ]);
      if (articles.error) throw articles.error;
      if (types.error) throw types.error;
      return [
        ...((articles.data ?? []) as ArticleRow[]).map(articleProduct),
        ...((types.data ?? []) as ProductRow[]).map((row) => mapBaseProduct(row, []))
      ];
    }
  };
}
