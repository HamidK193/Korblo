import { useEffect, useState, type ReactElement } from "react";
import { ChevronRight } from "lucide-react";
import { READ_ONLY_LIST_TEXT, groupsOf, isReadOnlyList, type Household, type ListCounts, type SharedList } from "./cloudLists";
import { ShareListDialog } from "./GroupSharing";
import { EditListDialog, NewListButton } from "./ListCreate";
import { ListRow } from "./ProfileLists";
import type { CloudBasket } from "./useCloudBasket";
import { plural } from "./ui";

// Profil → Listen: alle Listen an einem Ort verwalten. Eigene Listen und die Listen jeder Gruppe,
// je Liste öffnen, teilen (eigene), umbenennen oder löschen; neue Liste anlegen.

// Offene und erledigte Artikel je Liste (lädt nach jedem Abgleich neu).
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

export function ListsTab({ basket, displayName, onOpenList, onOpenGroup }: {
  basket: CloudBasket;
  displayName: string;
  onOpenList: (listId: string) => void;
  onOpenGroup: (groupId: string) => void;
}) {
  const { account } = basket;
  const [editing, setEditing] = useState<SharedList | null>(null);
  const [sharing, setSharing] = useState<SharedList | null>(null);
  const [created, setCreated] = useState("");
  const allLists = account?.overview.lists ?? [];
  const counts = useListCounts(basket, allLists);

  if (!account) {
    return <div className="surface-card"><p className="note">{basket.mode === "connecting" ? "Deine Listen werden geladen …" : basket.note || "Deine Listen sind gerade nicht erreichbar."}</p></div>;
  }
  const personal = allLists.filter((list) => list.householdId === account.personalId);
  const groups = groupsOf(account.overview, account.personalId);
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
      <div className="surface-card lists-tab-head">
        <div>
          <h2 className="display-title">Meine Listen</h2>
          <p className="muted">{plural(allLists.length, "Liste", "Listen")} · Liste öffnen, teilen oder mit dem Stift umbenennen und löschen.</p>
        </div>
        <NewListButton basket={basket} className="button button-primary" onCreated={setCreated} />
      </div>
      {created && allLists.some((list) => list.name === created) ? <p className="login-sent" role="status">„{created}“ ist angelegt und im Korb geöffnet.</p> : null}

      <div className="surface-card" role="region" aria-labelledby="lists-personal-title">
        <p id="lists-personal-title" className="kicker">Nur für mich</p>
        {account.personalUnavailable ? (
          <p className="note">{basket.note}</p>
        ) : personal.length ? (
          <ul className="settings-list">{personal.map((list) => row(list, "Nur für dich", true))}</ul>
        ) : (
          <p className="note">Alle deine Listen liegen gerade in Gruppen.</p>
        )}
      </div>

      {groups.map((group) => <GroupLists key={group.id} group={group} lists={allLists.filter((list) => list.householdId === group.id)} row={row} onOpenGroup={onOpenGroup} />)}

      <p className="note">Deine Listen sind auf allen Geräten dieselben, hier und in der Korblo-App. Gruppenlisten ändern sich für alle Mitglieder.</p>
      {editing ? <EditListDialog basket={basket} list={editing} onClose={() => setEditing(null)} /> : null}
      {sharing ? <ShareListDialog basket={basket} list={sharing} groups={groups} defaultDisplayName={displayName} onClose={() => setSharing(null)} /> : null}
    </div>
  );
}

function GroupLists({ group, lists, row, onOpenGroup }: {
  group: Household;
  lists: SharedList[];
  row: (list: SharedList, fallback: string, share: boolean) => ReactElement;
  onOpenGroup: (groupId: string) => void;
}) {
  const titleId = `lists-group-${group.id}`;
  return (
    <div className="surface-card" role="region" aria-labelledby={titleId}>
      <div className="lists-group-head">
        <p id={titleId} className="kicker"><span aria-hidden="true">{group.emoji || "🏠"}</span> {group.name} · gemeinsam</p>
        <button className="button button-text lists-group-link" type="button" onClick={() => onOpenGroup(group.id)}>
          Gruppe <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
      {lists.length ? (
        <ul className="settings-list">{lists.map((list) => row(list, "Gemeinsame Liste", false))}</ul>
      ) : (
        <p className="note">Noch keine Liste in dieser Gruppe.</p>
      )}
    </div>
  );
}
