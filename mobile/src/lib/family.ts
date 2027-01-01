import { clampQuantity, serverListEmoji, serverListName } from '@/lib/cloud-lists';
import { translate, type Translate } from '@/i18n/catalog';
import { INVALID_INVITATION, INVITATION_URL } from '@/lib/group-invitation';
import type { CartLine } from '@/lib/pricing';
import { supabase } from '@/lib/supabase';

// Zugriff auf Gruppen, gemeinsame und eigene Listen (Schema: supabase/migrations/…_households_and_shared_lists.sql
// und …_personal_lists.sql). Eigene Listen liegen im persönlichen Haushalt (kind 'privat').
// Artikel-IDs in shared_list_items.product_id: Katalogartikel → article_id, Standardprodukt → Typ-ID.

export type HouseholdKind = 'familie' | 'wg' | 'freunde';

// 'privat' ist der persönliche Haushalt „Meine Körbe“ und wird nie als Gruppe gezeigt.
export type Household = { id: string; name: string; kind: HouseholdKind | 'privat'; emoji: string };

export type Member = { householdId: string; userId: string; displayName: string; role: 'admin' | 'mitglied' };

export type SharedList = { id: string; householdId: string; name: string; emoji: string };

export type SharedItem = CartLine & { checked: boolean; addedBy: string | null; checkedBy: string | null; updatedAt: string };

export type InvitePreview = { householdId: string; name: string; kind: HouseholdKind; emoji: string; memberCount: number };

export const KIND_LABELS: Record<Household['kind'], string> = { familie: 'Familie', wg: 'WG', freunde: 'Freunde', privat: 'Meine Körbe' };

function client() {
  if (!supabase) throw new Error('Keine Verbindung zum Server konfiguriert.');
  return supabase;
}

// Server-Grenze ohne Plus (Migration 20261209220000_plus_limits, docs/MONETARISIERUNG.md).
export const PLUS_REQUIRED_TEXT =
  'Dafür brauchst du Korblo Plus. Kostenlos sind 1 Gruppe mit 2 Personen und 1 gemeinsamer Korb.';

export function isPlusRequiredError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
  return message.includes('plus_required');
}

// Grenzen je Gruppe aus public.my_household_limits(): ohne Plus 2 Personen und 1 gemeinsame Liste;
// nur die älteste Liste (liveListId) bleibt änderbar, die anderen sind nur lesbar.
export type HouseholdLimit = {
  householdId: string;
  plus: boolean;
  members: number;
  memberLimit: number;
  lists: number;
  listLimit: number | null;
  liveListId: string | null;
};

export const PLUS_MEMBER_LIMIT = 6;
export const READ_ONLY_LIST_TEXT = 'Nur lesen – mit Plus wieder bearbeitbar';
export const GROUP_FULL_TEXT = `Diese Gruppe hat schon ${PLUS_MEMBER_LIMIT} Mitglieder.`;

// „Gemeinsam bearbeiten“ ohne Gruppe: diese Gruppe entsteht ohne weitere Abfrage
// (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“ Punkt 2).
export const DEFAULT_GROUP = { name: 'Mein Haushalt', kind: 'familie', emoji: '🏠' } as const satisfies Pick<Household, 'name' | 'kind' | 'emoji'>;

const german: Translate = (key, values) => translate('de', key, values);

// Einladung per Nachricht: Web-Link (wie auf korblo.de, öffnet sich auf jedem Gerät), in der App gilt der Code.
export function inviteMessage(groupName: string, code: string, t: Translate = german): string {
  const link = `${INVITATION_URL}?einladung=${encodeURIComponent(code)}`;
  return `${t('groups.inviteIntro', { name: groupName })}\n${link}\n${t('groups.inviteCodeText', { code })}`;
}

// „Gemeinsam mit Anna“ bzw. „Gemeinsam mit Anna und 2 weiteren“ (Punkt 4). Solange noch niemand
// beigetreten ist, steht dort die Gruppe.
export function sharedWithText(names: readonly string[], group?: Pick<Household, 'name' | 'emoji'>, t: Translate = german): string {
  if (names.length === 0) return t('groups.sharedWith', { name: group ? `${group.emoji} ${group.name}` : t('groups.yourGroup') });
  if (names.length === 1) return t('groups.sharedWith', { name: names[0] });
  return t('groups.sharedWithMore', { name: names[0], count: names.length - 1 });
}

// Initialen für die kleinen Kreise: „Anna“ → „A“, „anna.mueller“ → „AM“.
export function initials(name: string): string {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean).slice(0, 2);
  return parts.map((part) => Array.from(part)[0].toLocaleUpperCase('de-DE')).join('') || '?';
}

export function parseHouseholdLimits(data: unknown): Record<string, HouseholdLimit> {
  if (!Array.isArray(data)) return {};
  const count = (value: unknown) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  };
  return Object.fromEntries(
    data
      .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row.household_id === 'string')
      .map((row) => [
        row.household_id as string,
        {
          householdId: row.household_id as string,
          plus: row.plus === true,
          members: count(row.members),
          memberLimit: count(row.member_limit) || 2,
          lists: count(row.lists),
          listLimit: row.list_limit === null || row.list_limit === undefined ? null : count(row.list_limit),
          liveListId: typeof row.live_list_id === 'string' ? row.live_list_id : null,
        },
      ]),
  );
}

// „2 von 2 Personen · bis 6 mit Plus“ bzw. „3 von 6 Personen“.
export function memberLimitText(limit: HouseholdLimit, t: Translate = german): string {
  const values = { count: limit.members, total: limit.memberLimit, max: PLUS_MEMBER_LIMIT };
  return t(limit.plus || limit.memberLimit >= PLUS_MEMBER_LIMIT ? 'groups.membersLimit' : 'groups.membersLimitPlus', values);
}

export function isGroupFull(limit: HouseholdLimit | undefined, memberCount: number): boolean {
  return memberCount >= (limit?.memberLimit ?? PLUS_MEMBER_LIMIT);
}

// Nur lesbar: Gruppe ohne Plus und nicht ihre Live-Liste. Unbekannte Grenzen (RPC fehlt): änderbar.
export function isReadOnlyList(limit: HouseholdLimit | undefined, listId: string): boolean {
  return Boolean(limit && !limit.plus && limit.liveListId && limit.liveListId !== listId);
}

// Nur-lesen-Liste: hochgeladen werden nur entfernte Artikel (erlaubt der Server immer); Hinzufügen
// und Ändern bleiben lokal, bis die Gruppe wieder Plus hat.
export function removalsOnly(base: { lines: CartLine[]; checked: string[] }, current: { lines: CartLine[] }): { lines: CartLine[]; checked: string[] } {
  const lines = base.lines.filter((line) => current.lines.some((item) => item.productId === line.productId));
  return { lines, checked: base.checked.filter((id) => lines.some((line) => line.productId === id)) };
}

// Grenzen laden; fehlt die Funktion (Migration nicht eingespielt) oder scheitert es: undefined.
export async function loadHouseholdLimits(accessToken: string): Promise<{
  value: Record<string, HouseholdLimit>;
  allWithoutPlus: boolean;
} | undefined> {
  if (!supabase) return undefined;
  try {
    const { data, error } = await supabase.rpc('my_household_limits').setHeader('Authorization', `Bearer ${accessToken}`);
    if (error) return undefined;
    const value = parseHouseholdLimits(data);
    const allWithoutPlus = Array.isArray(data) && data.length === Object.keys(value).length
      && data.every((row) => typeof row?.household_id === 'string' && row.household_id.length > 0 && row.plus === false);
    return { value, allWithoutPlus };
  } catch {
    return undefined;
  }
}

// Server-Fehler in verstaendliche Meldungen uebersetzen.
export function familyErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
  if (message.includes('plus_required')) return PLUS_REQUIRED_TEXT;
  if (message.includes('too many groups')) return 'Mit Plus kannst du in bis zu 3 Gruppen sein.';
  if (message.includes('invalid or expired code') || message.includes('personal household cannot be joined')) return INVALID_INVITATION;
  if (message.includes('household full')) return GROUP_FULL_TEXT;
  if (message.includes('not authenticated')) return 'Bitte melde dich zuerst an.';
  if (message.includes('Network request failed') || message.includes('fetch')) return 'Keine Verbindung. Versuch es gleich noch einmal.';
  return 'Das hat nicht geklappt. Versuch es gleich noch einmal.';
}

export async function loadHouseholds(): Promise<{ households: Household[]; members: Member[] }> {
  const db = client();
  const [households, members] = await Promise.all([
    db.from('households').select('id, name, kind, emoji').order('created_at'),
    db.from('household_members').select('household_id, user_id, display_name, role').order('joined_at'),
  ]);
  if (households.error) throw households.error;
  if (members.error) throw members.error;
  return {
    households: households.data as Household[],
    members: members.data.map((row) => ({
      householdId: row.household_id,
      userId: row.user_id,
      displayName: row.display_name,
      role: row.role,
    })),
  };
}

export async function createHousehold(name: string, kind: HouseholdKind, emoji: string, displayName: string): Promise<string> {
  const { data, error } = await client().rpc('create_household', {
    p_name: name,
    p_kind: kind,
    p_emoji: emoji,
    p_display_name: displayName,
  });
  if (error) throw error;
  return data as string;
}

export async function createInvite(householdId: string): Promise<string> {
  const { data, error } = await client().rpc('create_household_invite', { p_household: householdId });
  if (error) throw error;
  return data as string;
}

export async function previewInvite(code: string): Promise<InvitePreview | undefined> {
  const { data, error } = await client().rpc('preview_household_invite', { p_code: code });
  if (error) throw error;
  const row = (data as { household_id: string; name: string; kind: HouseholdKind; emoji: string; member_count: number }[])[0];
  return row
    ? { householdId: row.household_id, name: row.name, kind: row.kind, emoji: row.emoji, memberCount: Number(row.member_count) }
    : undefined;
}

export async function joinHousehold(code: string, displayName: string, expectedUserId?: string): Promise<string> {
  const db = client();
  const request = db.rpc('join_household', { p_code: code, p_display_name: displayName });
  if (expectedUserId) {
    const { data: { session }, error } = await db.auth.getSession();
    if (error) throw error;
    if (!session || session.user.id !== expectedUserId || session.user.is_anonymous) throw new Error('not authenticated');
    // Bindet den automatischen Beitritt an das Konto, das den Vorgang gestartet hat.
    request.setHeader('Authorization', `Bearer ${session.access_token}`);
  }
  const { data, error } = await request;
  if (error) throw error;
  if (typeof data !== 'string' || !data) throw new Error('missing household');
  return data;
}

export async function leaveHousehold(householdId: string): Promise<void> {
  const { error } = await client().rpc('leave_household', { p_household: householdId });
  if (error) throw error;
}

export async function deleteMyAccount(): Promise<void> {
  const { error } = await client().rpc('delete_my_account');
  if (error) throw error;
}

export async function loadSharedLists(): Promise<SharedList[]> {
  const { data, error } = await client().from('shared_lists').select('id, household_id, name, emoji').order('created_at');
  if (error) throw error;
  return data.map((row) => ({ id: row.id, householdId: row.household_id, name: row.name, emoji: row.emoji }));
}

export async function createSharedList(householdId: string, name: string, emoji: string, requestId?: string): Promise<string> {
  const db = client();
  const values: { id?: string; household_id: string; name: string; emoji: string } = {
    household_id: householdId,
    name: serverListName(name),
    emoji: serverListEmoji(emoji),
  };
  if (requestId) values.id = requestId;
  try {
    const { data, error } = await db.from('shared_lists')
      .insert(values)
      .select('id')
      .single();
    if (error) throw error;
    return data.id as string;
  } catch (failure) {
    // Nach einer verlorenen Antwort kann der Korb schon existieren. Dieselbe UUID
    // funktioniert auch dann, wenn inzwischen die Gruppen-Korbgrenze erreicht ist.
    if (requestId) {
      const confirmed = await db.from('shared_lists').select('id')
        .eq('household_id', householdId).eq('id', requestId).maybeSingle()
        .then(({ data, error }) => !error && data?.id === requestId, () => false);
      if (confirmed) return requestId;
    }
    throw failure;
  }
}

// Persönlichen Haushalt holen oder anlegen (idempotent, nur angemeldet).
export async function ensurePersonalHousehold(displayName: string): Promise<string> {
  const { data, error } = await client().rpc('ensure_personal_household', { p_display_name: displayName });
  if (error) throw error;
  return data as string;
}

export async function renameSharedList(listId: string, name: string, emoji: string): Promise<void> {
  const { error } = await client().from('shared_lists').update({ name: serverListName(name), emoji: serverListEmoji(emoji) }).eq('id', listId);
  if (error) throw error;
}

// Eigene Liste in eine Gruppe verschieben (oder zurück); Artikel bleiben erhalten.
export async function moveSharedList(listId: string, householdId: string): Promise<void> {
  const { error } = await client().from('shared_lists').update({ household_id: householdId }).eq('id', listId);
  if (error) throw error;
}

export async function deleteSharedList(listId: string): Promise<void> {
  const { error } = await client().from('shared_lists').delete().eq('id', listId);
  if (error) throw error;
}

export async function loadSharedItems(listId: string): Promise<SharedItem[]> {
  const { data, error } = await client()
    .from('shared_list_items')
    .select('product_id, quantity, checked, added_by, checked_by, updated_at')
    .eq('list_id', listId)
    .order('updated_at');
  if (error) throw error;
  return data.map((row) => ({
    productId: row.product_id,
    quantity: row.quantity,
    checked: row.checked,
    addedBy: row.added_by,
    checkedBy: row.checked_by,
    updatedAt: row.updated_at,
  }));
}

// Uebertraegt nur die Unterschiede zwischen dem letzten bekannten und dem neuen Stand.
export async function pushListChanges(
  listId: string,
  before: { lines: CartLine[]; checked: string[] },
  after: { lines: CartLine[]; checked: string[] },
): Promise<void> {
  const db = client();
  const changed = after.lines
    .filter((line) => {
      const old = before.lines.find((item) => item.productId === line.productId);
      return !old || old.quantity !== line.quantity || before.checked.includes(line.productId) !== after.checked.includes(line.productId);
    })
    .map((line) => ({
      list_id: listId,
      product_id: line.productId,
      quantity: clampQuantity(line.quantity),
      checked: after.checked.includes(line.productId),
    }));
  const removed = before.lines
    .filter((line) => !after.lines.some((item) => item.productId === line.productId))
    .map((line) => line.productId);

  if (changed.length > 0) {
    const { error } = await db.from('shared_list_items').upsert(changed, { onConflict: 'list_id,product_id' });
    if (error) throw error;
  }
  if (removed.length > 0) {
    const { error } = await db.from('shared_list_items').delete().eq('list_id', listId).in('product_id', removed);
    if (error) throw error;
  }
}
