import { useEffect, useState, type ReactElement } from "react";
import { Check, ChevronRight, ShoppingBasket, Users } from "lucide-react";
import { READ_ONLY_LIST_TEXT, groupsOf, isReadOnlyList, type Household, type ListCounts, type SharedList } from "./cloudLists";
import { ShareListDialog } from "./GroupSharing";
import { EditListDialog, NewListButton } from "./ListCreate";
import { ListRow } from "./ProfileLists";
import { TogetherLine } from "./ShareBasket";
import type { CloudBasket } from "./useCloudBasket";
import { plural } from "./ui";

// Profil → Meine Körbe: alle Körbe an einem Ort verwalten. Eigene Körbe und die Körbe jeder Gruppe,
// je Korb öffnen, teilen (eigene), umbenennen oder löschen; neuen Korb anlegen.

// Offene und erledigte Artikel je Korb (lädt nach jedem Abgleich neu).
export function useListCounts(basket: CloudBasket, lists: SharedList[]) {
  const [counts, setCounts] = useState<ListCounts>({});
  const listKey = lists.map((list) => list.id).join(",");
  const api = basket.groupApi;
  useEffect(() => {
    if (!api || !listKey) return;
    let cancelled = false;
    api.loadListCounts(listKey.split(",")).then((result) => {
      if (!cancelled) setCounts(result);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [api, listKey, basket.syncedAt]);
  return counts;
}

export function countDetail(count: ListCounts[string] | undefined, fallback: string) {
  if (!count) return fallback;
  if (!count.open && !count.checked) return "Noch leer";
  return [count.open ? plural(count.open, "Artikel offen", "Artikel offen") : "", count.checked ? `${count.checked} erledigt` : ""]
    .filter(Boolean)
    .join(" · ");
}

export function ListsTab({ basket, displayName, inviteCount, onOpenList, onOpenGroup }: {
  basket: CloudBasket;
  displayName: string;
  inviteCount: number;
  onOpenList: (listId: string | null) => void;
  onOpenGroup: (groupId?: string) => void;
}) {
  const { account } = basket;
  const [editing, setEditing] = useState<SharedList | null>(null);
  const [sharing, setSharing] = useState<SharedList | null>(null);
  const allLists = account?.overview.lists ?? [];
  const counts = useListCounts(basket, allLists);

  const personal = allLists.filter((list) => list.householdId === account?.personalId);
  const groups = account ? groupsOf(account.overview, account.personalId) : [];
  const browserBasket = account?.personalUnavailable || (!account && basket.mode === "local");
  const row = (list: SharedList, fallback: string, share: boolean) => (
    <ListRow
      key={list.id}
      list={list}
      active={list.id === basket.activeList?.id}
      detail={isReadOnlyList(list, basket.limits) ? READ_ONLY_LIST_TEXT : countDetail(counts[list.id], fallback)}
      onOpen={onOpenList}
      onShare={share ? setSharing : undefined}
      onEdit={setEditing}
    />
  );

  return (
    <div className="lists-tab">
      <div className="surface-card" role="region" aria-labelledby="lists-personal-title">
        <h2 id="lists-personal-title" className="kicker">Eigene Körbe</h2>
        {browserBasket ? (
          <button className="settings-row" type="button" onClick={() => onOpenList(null)} aria-current={basket.activeList ? undefined : "true"}>
            <span className="settings-icon list-emoji"><ShoppingBasket size={18} aria-hidden="true" /></span>
            <span className="settings-copy">
              <strong>Korb in diesem Browser</strong>
              <span>{basket.activeList ? "Auf diesem Gerät" : plural(Object.keys(basket.cart).length, "Artikel", "Artikel")}</span>
            </span>
            {basket.activeList ? <ChevronRight size={18} aria-hidden="true" /> : <Check className="active-basket-check" size={18} aria-hidden="true" />}
          </button>
        ) : null}
        {personal.length ? <ul className="settings-list">{personal.map((list) => row(list, "Nur für dich", true))}</ul> : null}
        {basket.note ? <p className="note">{basket.note}</p> : null}
        {!account && !browserBasket ? <p className="note" role="status">Deine Körbe werden geladen …</p> : null}
        {account && !personal.length && !browserBasket && !basket.note ? <p className="note">Du hast gerade keinen eigenen Korb.</p> : null}
        <div className="managed-group-actions">
          <NewListButton basket={basket} personalOnly onCreated={(list) => onOpenList(list.id)} />
        </div>
      </div>

      {account && groups.length ? (
        <section className="managed-groups" aria-labelledby="managed-groups-title">
          <h2 id="managed-groups-title" className="kicker">Gemeinsame Körbe</h2>
          {groups.map((group) => (
            <GroupLists
              key={group.id}
              basket={basket}
              group={group}
              lists={allLists.filter((list) => list.householdId === group.id)}
              names={account.overview.members.filter((member) => member.householdId === group.id && member.userId !== basket.userId).map((member) => member.displayName)}
              row={row}
              onOpenList={onOpenList}
              onOpenGroup={onOpenGroup}
            />
          ))}
        </section>
      ) : null}

      <button className="button button-text managed-group-navigation" type="button" onClick={() => onOpenGroup()}>
        <Users size={18} aria-hidden="true" /> Gruppen &amp; Einladungen
        {inviteCount ? (
          <>
            <span className="tab-badge" aria-hidden="true">{inviteCount}</span>
            <span className="sr-only">{plural(inviteCount, "neue Einladung", "neue Einladungen")}</span>
          </>
        ) : null}
      </button>

      {editing ? <EditListDialog basket={basket} list={editing} onClose={() => setEditing(null)} /> : null}
      {sharing ? <ShareListDialog basket={basket} list={sharing} groups={groups} defaultDisplayName={displayName} onClose={() => setSharing(null)} /> : null}
    </div>
  );
}

function GroupLists({ basket, group, lists, names, row, onOpenList, onOpenGroup }: {
  basket: CloudBasket;
  group: Household;
  lists: SharedList[];
  names: string[];
  row: (list: SharedList, fallback: string, share: boolean) => ReactElement;
  onOpenList: (listId: string) => void;
  onOpenGroup: (groupId: string) => void;
}) {
  const titleId = `lists-group-${group.id}`;
  return (
    <div className="surface-card" role="region" aria-labelledby={titleId}>
      <h3 id={titleId} className="managed-group-name">
        <button className="settings-row" type="button" onClick={() => onOpenGroup(group.id)} aria-description="Mitglieder und Einladungen ansehen">
          <span aria-hidden="true">{group.emoji || "🏠"}</span> {group.name} <ChevronRight size={18} aria-hidden="true" />
        </button>
      </h3>
      {lists.length ? (
        <ul className="settings-list">{lists.map((list) => row(list, "Gemeinsamer Korb", false))}</ul>
      ) : (
        <p className="note">Noch kein Korb in dieser Gruppe.</p>
      )}
      <div className="managed-group-actions">
        <NewListButton basket={basket} group={group} onCreated={(list) => onOpenList(list.id)} />
      </div>
      <TogetherLine names={names} />
    </div>
  );
}
