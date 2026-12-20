import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuthService, AuthUser } from "./auth";
import { supabaseListService, type Household, type ListService, type Member, type SentInvite, type SharedList } from "./cloudLists";
import type { ListItem } from "./listSync";

// Vorschau ohne Netz für Bildschirmfotos und lokale Tests (nur im Build mit VITE_AUTH_PREVIEW=true).
// Es wird keine Mail verschickt; nur der Vorschau-Nutzer bleibt bis zum Schließen des Tabs im Session Storage. Code „123456“ meldet an.
// Adressen unter „@limit.example“ zeigen die Meldung für das Mail-Limit,
// Adressen unter „@ohne-listen.example“ einen Server ohne eigene Listen (Migration fehlt).
// Einladungscode „KORB2026“ zeigt eine Gruppe zum Beitreten.

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

// Die Vorschau-Anmeldung übersteht ein Neuladen des Tabs (nur Session Storage, nur im Vorschau-Build).
const PREVIEW_USER_KEY = "korblo-preview-user";

function readPreviewUser(): AuthUser | null {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(PREVIEW_USER_KEY) ?? "null") as AuthUser | null;
    return stored && typeof stored.id === "string" ? stored : null;
  } catch {
    return null;
  }
}

function storePreviewUser(next: AuthUser | null) {
  try {
    if (next) window.sessionStorage.setItem(PREVIEW_USER_KEY, JSON.stringify(next));
    else window.sessionStorage.removeItem(PREVIEW_USER_KEY);
  } catch {
    // Ohne Speicher endet die Vorschau-Anmeldung mit dem Neuladen.
  }
}

let user: AuthUser | null = null;

export function previewAuthService(): AuthService {
  user = readPreviewUser();
  const listeners = new Set<(user: AuthUser | null) => void>();
  const emit = () => {
    storePreviewUser(user);
    listeners.forEach((listener) => listener(user));
  };
  return {
    async currentUser() {
      return user;
    },
    onUserChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async sendCode(email) {
      await wait(400);
      if (email.endsWith("@limit.example")) {
        throw { status: 429, code: "over_email_send_rate_limit", message: "email rate limit exceeded" };
      }
    },
    async verifyCode(email, code) {
      await wait(400);
      if (code !== "123456") throw { status: 403, code: "otp_expired", message: "Token has expired or is invalid" };
      user = { id: "preview-user", email };
      emit();
    },
    async providers() {
      return ["apple", "google"];
    },
    async signInWithProvider(provider) {
      // Statt der Weiterleitung sofort als Vorschau-Nutzer anmelden.
      await wait(400);
      user = { id: "preview-user", email: provider === "apple" ? "vorschau@privaterelay.appleid.com" : "vorschau@gmail.com" };
      emit();
    },
    async completeRedirect() {
      return false;
    },
    async signOut() {
      user = null;
      emit();
    },
    async deleteAccount() {
      await wait(400);
      user = null;
      emit();
    }
  };
}

const PERSONAL = "preview-privat";
const FAMILY = "preview-familie";
const FRIENDS = "preview-freunde";
// Artikel-ID, die es im Katalog nicht gibt: erscheint als „Artikel aus der App“.
const UNKNOWN_ARTICLE = "00000000-0000-4000-8000-00000000c0de";

// Listen der Vorschau im Speicher; Katalogartikel liest sie (nur lesend) aus dem öffentlichen Katalog.
export function previewListService(client: SupabaseClient | null): ListService {
  const catalog = client ? supabaseListService(client) : null;
  const households: Household[] = [{ id: FAMILY, name: "Familie Beispiel", kind: "familie", emoji: "🏠" }];
  const members: Member[] = [
    { householdId: FAMILY, userId: "preview-mia", displayName: "Mia", role: "admin" },
    { householdId: FAMILY, userId: "preview-jonas", displayName: "Jonas", role: "mitglied" }
  ];
  const lists: SharedList[] = [{ id: "preview-wochenende", householdId: FAMILY, name: "Wochenende", emoji: "🧺" }];
  const items = new Map<string, ListItem[]>([
    // Von anderen hinzugefügt bzw. abgehakt („von Mia“, docs/UX_V3_EINFACH.md).
    ["preview-wochenende", [
      { productId: "eggs_10", quantity: 1, checked: false, addedBy: "preview-mia", checkedBy: null },
      { productId: "yogurt_500", quantity: 2, checked: false, addedBy: "preview-jonas", checkedBy: null },
      { productId: "bananas_1kg", quantity: 1, checked: true, addedBy: "preview-mia", checkedBy: "preview-jonas" }
    ]]
  ]);
  let seeded = false;
  let leftFamily = false;
  let declined = false;
  const sentInvites: Array<{ householdId: string; invite: SentInvite }> = [];

  async function seedPersonalList(listId: string) {
    if (seeded) return;
    seeded = true;
    const seed: ListItem[] = [
      { productId: "milk_15", quantity: 2, checked: false },
      { productId: "butter_250", quantity: 1, checked: false },
      { productId: UNKNOWN_ARTICLE, quantity: 1, checked: false },
      { productId: "bananas_1kg", quantity: 1, checked: true }
    ];
    try {
      // Ein echter Katalogartikel, den die Seite vermutlich nicht geladen hat (wird nachgeladen).
      const { data } = client ? await client.from("public_catalog_articles").select("article_id").order("article_id").range(500, 500) : { data: null };
      const articleId = (data as Array<{ article_id: string }> | null)?.[0]?.article_id;
      if (articleId) seed.splice(2, 0, { productId: articleId, quantity: 1, checked: false });
    } catch {
      // Ohne Katalog bleibt es bei den Standardprodukten.
    }
    items.set(listId, seed);
  }

  return {
    async ensurePersonalHousehold(displayName) {
      await wait(200);
      if (user?.email?.endsWith("@ohne-listen.example")) {
        throw { code: "PGRST202", message: "Could not find the function public.ensure_personal_household(p_display_name) in the schema cache" };
      }
      if (!households.some((household) => household.id === PERSONAL)) {
        households.unshift({ id: PERSONAL, name: "Meine Körbe", kind: "privat", emoji: "🧺" });
        members.push({ householdId: PERSONAL, userId: user?.id ?? "preview-user", displayName, role: "admin" });
      }
      return PERSONAL;
    },
    async loadOverview() {
      const me = user?.id ?? "preview-user";
      if (!leftFamily && !members.some((member) => member.householdId === FAMILY && member.userId === me)) {
        members.push({ householdId: FAMILY, userId: me, displayName: "Sam", role: "mitglied" });
      }
      return {
        households: households.map((household) => ({ ...household })),
        members: members.map((member) => ({ ...member })),
        lists: lists.map((list) => ({ ...list }))
      };
    },
    async createList(householdId, name, emoji, requestId) {
      const existing = requestId && lists.find((list) => list.id === requestId && list.householdId === householdId);
      if (existing) return { ...existing };
      const list = { id: requestId ?? `preview-list-${lists.length + 1}`, householdId, name, emoji };
      lists.push(list);
      if (householdId === PERSONAL) await seedPersonalList(list.id);
      return { ...list };
    },
    async loadItems(listId) {
      await wait(150);
      return (items.get(listId) ?? []).map((item) => ({ ...item }));
    },
    async pushChanges(listId, upserts, deletes) {
      await wait(150);
      const current = new Map((items.get(listId) ?? []).map((item) => [item.productId, item]));
      // Wie der Trigger touch_shared_list_item: wer hinzugefügt bzw. abgehakt hat, bleibt erhalten.
      const me = user?.id ?? "preview-user";
      for (const item of upserts) {
        const old = current.get(item.productId);
        current.set(item.productId, {
          productId: item.productId,
          quantity: item.quantity,
          checked: item.checked,
          addedBy: old ? old.addedBy ?? null : me,
          checkedBy: item.checked ? (old?.checked ? old.checkedBy ?? null : me) : null
        });
      }
      for (const id of deletes) current.delete(id);
      items.set(listId, [...current.values()]);
    },
    subscribe() {
      return () => undefined;
    },
    subscribeLists() {
      return () => undefined;
    },
    async previewInvite(code) {
      await wait(200);
      return code === "KORB2026" ? { householdId: FRIENDS, name: "Grillabend", kind: "freunde", emoji: "🔥", memberCount: 3 } : undefined;
    },
    async joinGroup(code, displayName) {
      await wait(200);
      if (code !== "KORB2026") throw new Error("invalid or expired code");
      if (!households.some((household) => household.id === FRIENDS)) {
        households.push({ id: FRIENDS, name: "Grillabend", kind: "freunde", emoji: "🔥" });
        members.push({ householdId: FRIENDS, userId: user?.id ?? "preview-user", displayName, role: "mitglied" });
        lists.push({ id: "preview-grillen", householdId: FRIENDS, name: "Grillen", emoji: "🌭" });
      }
      return FRIENDS;
    },
    async createGroup(name, kind, emoji, displayName) {
      await wait(200);
      const id = `preview-group-${households.length + 1}`;
      households.push({ id, name, kind, emoji });
      members.push({ householdId: id, userId: user?.id ?? "preview-user", displayName, role: "admin" });
      return id;
    },
    async createInvite() {
      await wait(200);
      return "KORB2026";
    },
    async moveList(listId, householdId) {
      await wait(150);
      const list = lists.find((entry) => entry.id === listId);
      if (list) list.householdId = householdId;
    },
    async renameList(listId, name, emoji) {
      await wait(150);
      const list = lists.find((entry) => entry.id === listId);
      if (list) Object.assign(list, { name, emoji });
    },
    async deleteList(listId) {
      await wait(150);
      const index = lists.findIndex((entry) => entry.id === listId);
      if (index >= 0) lists.splice(index, 1);
      items.delete(listId);
    },
    async inviteByEmail(householdId, email) {
      await wait(200);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("invalid email");
      sentInvites.push({ householdId, invite: { code: `MAIL${sentInvites.length + 1000}`, email: email.toLowerCase(), invitedBy: "Ich", expiresAt: new Date(Date.now() + 7 * 864e5).toISOString() } });
      return "MAIL1000";
    },
    async loadMyInvites() {
      await wait(150);
      return households.some((household) => household.id === FRIENDS) || declined
        ? []
        : [{ code: "KORB2026", householdId: FRIENDS, name: "Grillabend", kind: "freunde", emoji: "🔥", memberCount: 3, invitedBy: "Lea", expiresAt: new Date(Date.now() + 5 * 864e5).toISOString() }];
    },
    async declineInvite() {
      await wait(150);
      declined = true;
    },
    async loadGroupInvites(householdId) {
      await wait(100);
      return sentInvites.filter((entry) => entry.householdId === householdId).map((entry) => entry.invite);
    },
    async revokeInvite(code) {
      await wait(100);
      const index = sentInvites.findIndex((entry) => entry.invite.code === code);
      if (index >= 0) sentInvites.splice(index, 1);
    },
    async loadListCounts(listIds) {
      return Object.fromEntries(listIds.map((id) => {
        const entries = items.get(id) ?? [];
        return [id, { open: entries.filter((item) => !item.checked).length, checked: entries.filter((item) => item.checked).length }];
      }));
    },
    async leaveGroup(householdId) {
      await wait(150);
      const me = user?.id ?? "preview-user";
      const index = members.findIndex((member) => member.householdId === householdId && member.userId === me);
      if (index >= 0) members.splice(index, 1);
      if (householdId === FAMILY) leftFamily = true;
      if (!members.some((member) => member.householdId === householdId)) {
        households.splice(households.findIndex((household) => household.id === householdId), 1);
        for (let i = lists.length - 1; i >= 0; i -= 1) if (lists[i].householdId === householdId) lists.splice(i, 1);
      }
    },
    // Ohne Plus wie auf dem Server: 2 Personen, 1 live geteilte Liste (die älteste) je Gruppe.
    async loadHouseholdLimits() {
      return Object.fromEntries(households.filter((household) => household.kind !== "privat").map((household) => {
        const own = lists.filter((list) => list.householdId === household.id);
        return [household.id, {
          householdId: household.id,
          plus: false,
          members: members.filter((member) => member.householdId === household.id).length,
          memberLimit: 2,
          lists: own.length,
          listLimit: 1,
          liveListId: own[0]?.id ?? null
        }];
      }));
    },
    async loadListProducts(listProductIds) {
      return catalog ? catalog.loadListProducts(listProductIds.filter((id) => id !== UNKNOWN_ARTICLE)) : [];
    }
  };
}
