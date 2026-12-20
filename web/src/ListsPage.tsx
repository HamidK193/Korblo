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
  const [created, setCreated] = useState("");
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
      <div className="lists-tab-head korb-sub-actions">
        <NewListButton basket={basket} className="button button-primary" onCreated={setCreated} />
        <button className="button button-soft" type="button" onClick={() => onOpenGroup()}>
          <Users size={18} aria-hidden="true" /> Gruppen &amp; Einladungen
          {inviteCount ? (
            <>
              <span className="tab-badge" aria-hidden="true">{inviteCount}</span>
              <span className="sr-only">{plural(inviteCount, "neue Einladung", "neue Einladungen")}</span>
            </>
          ) : null}
        </button>
      </div>
      {created && allLists.some((list) => list.name === created) ? <p className="login-sent" role="status">„{created}“ ist angelegt und im Korb geöffnet.</p> : null}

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
      </div>

      {account && groups.length ? (
        <section className="managed-groups" aria-labelledby="managed-groups-title">
          <h2 id="managed-groups-title" className="kicker">Gemeinsame Körbe</h2>
          {groups.map((group) => (
            <GroupLists
              key={group.id}
              group={group}
              lists={allLists.filter((list) => list.householdId === group.id)}
              names={account.overview.members.filter((member) => member.householdId === group.id && member.userId !== basket.userId).map((member) => member.displayName)}
              row={row}
              onOpenGroup={onOpenGroup}
            />
          ))}
        </section>
      ) : null}

      {editing ? <EditListDialog basket={basket} list={editing} onClose={() => setEditing(null)} /> : null}
      {sharing ? <ShareListDialog basket={basket} list={sharing} groups={groups} defaultDisplayName={displayName} onClose={() => setSharing(null)} /> : null}
    </div>
  );
}

function GroupLists({ group, lists, names, row, onOpenGroup }: {
  group: Household;
  lists: SharedList[];
  names: string[];
  row: (list: SharedList, fallback: string, share: boolean) => ReactElement;
  onOpenGroup: (groupId: string) => void;
}) {
  const titleId = `lists-group-${group.id}`;
  return (
    <div className="surface-card" role="region" aria-labelledby={titleId}>
      <div className="lists-group-head">
        <h3 id={titleId} className="kicker"><span aria-hidden="true">{group.emoji || "🏠"}</span> {group.name}</h3>
        <button className="button button-text lists-group-link" type="button" onClick={() => onOpenGroup(group.id)} aria-label={`Mitglieder und Einladungen für ${group.name}`}>
          Mitglieder &amp; Einladungen <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
      <TogetherLine names={names} />
      {lists.length ? (
        <ul className="settings-list">{lists.map((list) => row(list, "Gemeinsamer Korb", false))}</ul>
      ) : (
        <p className="note">Noch kein Korb in dieser Gruppe.</p>
      )}
    </div>
  );
}
