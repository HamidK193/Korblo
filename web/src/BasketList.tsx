import { CheckCircle2, Cloud, CloudOff, ListChecks, Loader2, Smartphone, Trash2, Users } from "lucide-react";
import { displayTitle } from "./productTitle";
import { READ_ONLY_LIST_TEXT, groupsOf, isReadOnlyList } from "./cloudLists";
import { NOTE_READ_ONLY, type CloudBasket } from "./useCloudBasket";
import { PlusLink } from "./PlusHint";
import { plural } from "./ui";
import { NewListButton } from "./ListCreate";

const BROWSER_BASKET = "";

// Wortlaut wie in der App: eigener Korb „In deinem Konto“, Gruppenkorb mit Namen der Gruppe, dazu der letzte Abgleich.
// „Gemeinsam mit Anna“ steht mit Initialen im Korb-Kopf (TogetherLine), hier nicht noch einmal.
function statusText(basket: CloudBasket) {
  if (basket.mode === "connecting") return { icon: <Loader2 size={14} aria-hidden="true" />, text: "Deine Körbe werden geladen …", tone: "saving" };
  if (basket.mode === "local") return { icon: null, text: "Nur in diesem Browser", tone: "local" };
  if (basket.status === "offline") return { icon: <CloudOff size={14} aria-hidden="true" />, text: "Abgleich gerade nicht möglich – Änderungen werden nachgeholt", tone: "offline" };
  const account = basket.account;
  const list = basket.activeList;
  const personal = Boolean(list && account && list.householdId === account.personalId);
  const group = !personal && list ? account?.overview.households.find((household) => household.id === list.householdId) : undefined;
  const where = personal ? "In deinem Konto" : group ? `${group.emoji} ${group.name}` : "Gemeinsamer Korb";
  if (basket.status === "saving") return { icon: <Loader2 size={14} aria-hidden="true" />, text: `${where} · wird gespeichert …`, tone: "saving" };
  const time = basket.syncedAt ? new Date(basket.syncedAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "";
  return {
    icon: personal ? <Cloud size={14} aria-hidden="true" /> : <Users size={14} aria-hidden="true" />,
    text: `${where}${time ? ` · synchronisiert ${time}` : ""}`,
    tone: "saved"
  };
}

// Auswahl des Korbs („Meine Körbe“ und Körbe der Gruppen) mit Speicherstand, Hinweisen und geteiltem Korb.
export function ListBar({ basket, compact = false, showListPicker = true, onManage }: { basket: CloudBasket; compact?: boolean; showListPicker?: boolean; onManage?: () => void }) {
  const { account } = basket;
  if (basket.mode === "local" && !account) return basket.replacedCart ? <ReplacedNotice basket={basket} /> : null;
  const personal = account ? account.overview.lists.filter((list) => list.householdId === account.personalId) : [];
  const groups = account
    ? groupsOf(account.overview, account.personalId)
      .map((group) => ({ group, lists: account.overview.lists.filter((list) => list.householdId === group.id) }))
      .filter((entry) => entry.lists.length)
    : [];
  const optionCount = personal.length + groups.reduce((sum, entry) => sum + entry.lists.length, 0) + (account?.personalUnavailable ? 1 : 0);
  const status = statusText(basket);
  const current = basket.activeList;
  const readOnly = Boolean(current && isReadOnlyList(current, basket.limits));

  return (
    <div className={compact ? "list-bar compact" : "list-bar"}>
      <div className="list-bar-row">
        {showListPicker && (account && optionCount > 1 ? (
          <label className="list-picker">
            <span className="list-picker-label">Korb</span>
            <select
              value={current?.id ?? BROWSER_BASKET}
              onChange={(event) => void basket.selectList(event.target.value || null)}
              disabled={basket.mode === "connecting"}
            >
              {account.personalUnavailable ? <option value={BROWSER_BASKET}>Korb in diesem Browser</option> : null}
              {personal.length ? (
                <optgroup label="Meine Körbe">
                  {personal.map((list) => <option key={list.id} value={list.id}>{list.emoji} {list.name}</option>)}
                </optgroup>
              ) : null}
              {groups.map(({ group, lists }) => (
                <optgroup key={group.id} label={`${group.emoji} ${group.name}`}>
                  {lists.map((list) => <option key={list.id} value={list.id}>{list.emoji} {list.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
        ) : current ? (
          <span className="list-name">{current.emoji} {current.name}</span>
        ) : null)}
        {account && !compact ? <NewListButton basket={basket} className="button button-text button-small list-new" /> : null}
        {account && !compact && onManage ? (
          <button className="button button-text button-small list-manage" type="button" onClick={onManage}>
            <ListChecks size={16} aria-hidden="true" /> Körbe verwalten
          </button>
        ) : null}
        <span className={`sync-status ${status.tone}`} role="status" aria-live="polite">{status.icon}{status.text}</span>
      </div>
      {readOnly ? (
        <p className="list-note">{READ_ONLY_LIST_TEXT}. Entfernen geht weiter, Hinzufügen und Ändern nicht. <PlusLink /></p>
      ) : null}
      {basket.note && !(readOnly && basket.note === NOTE_READ_ONLY) ? <p className="list-note">{basket.note}</p> : null}
      {basket.sharedOffer ? <SharedOffer basket={basket} /> : null}
    </div>
  );
}

function SharedOffer({ basket }: { basket: CloudBasket }) {
  const count = Object.values(basket.sharedOffer ?? {}).reduce((sum, quantity) => sum + quantity, 0);
  return (
    <div className="shared-offer" role="region" aria-label="Geteilter Korb">
      <p><strong>Geteilter Korb mit {plural(count, "Artikel", "Artikeln")}.</strong> Möchtest du ihn in deinen Korb übernehmen?</p>
      <div className="shared-offer-actions">
        <button className="button button-primary button-small" type="button" onClick={basket.acceptShared}>In meinen Korb übernehmen</button>
        <button className="button button-text button-small" type="button" onClick={basket.dismissShared}>Meinen Korb anzeigen</button>
      </div>
    </div>
  );
}

// Abgemeldet geöffneter Link: Der geteilte Korb wird angezeigt, der eigene bleibt zum Zurückholen.
function ReplacedNotice({ basket }: { basket: CloudBasket }) {
  const count = Object.values(basket.replacedCart ?? {}).reduce((sum, quantity) => sum + quantity, 0);
  return (
    <div className="list-bar compact">
      <div className="shared-offer" role="region" aria-label="Geteilter Korb">
        <p><strong>Du siehst einen geteilten Korb.</strong> Dein bisheriger Korb mit {plural(count, "Artikel", "Artikeln")} ist gesichert.</p>
        <div className="shared-offer-actions">
          <button className="button button-primary button-small" type="button" onClick={() => basket.restoreReplaced(true)}>Beide zusammenführen</button>
          <button className="button button-text button-small" type="button" onClick={() => basket.restoreReplaced(false)}>Meinen Korb zurückholen</button>
          <button className="button button-text button-small" type="button" onClick={basket.dismissReplaced}>Geteilten behalten</button>
        </div>
      </div>
    </div>
  );
}

// Artikel im Korb, die die Website nicht zuordnen kann, und in der App Abgehaktes.
export function ListExtras({ basket }: { basket: CloudBasket }) {
  const { unresolved, checked } = basket;
  if (!unresolved.length && !checked.length) return null;
  return (
    <div className="list-extras">
      {unresolved.length ? (
        <>
          <p className="kicker">Aus der App</p>
          <ul className="basket-lines">
            {unresolved.map((item) => (
              <li key={item.productId} className="basket-line">
                <span className="basket-line-visual"><span className="visual visual-icon app-visual"><Smartphone size={20} aria-hidden="true" /></span></span>
                <div className="basket-line-copy">
                  <div className="basket-line-head">
                    <strong>Artikel aus der App</strong>
                    <span className="basket-line-total">–</span>
                  </div>
                  <div className="card-meta"><span>{item.quantity} × · auf der Website noch nicht bekannt</span></div>
                  <div className="basket-line-actions">
                    <span className="note">Den Namen siehst du in der App.</span>
                    <button className="icon-button" type="button" onClick={() => basket.removeUnresolved(item.productId)} aria-label="Artikel aus der App aus dem Korb nehmen">
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {checked.length ? (
        <details className="checked-list">
          <summary>In der App abgehakt ({checked.length})</summary>
          <ul>
            {checked.map(({ item, product, by }) => (
              <li key={item.productId}>
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>{item.quantity} × {product ? displayTitle(product) : "Artikel aus der App"}{by ? <span className="line-by"> · von {by}</span> : null}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
