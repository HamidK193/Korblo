import { useLanguage } from "./locales/LanguageProvider";
import { localizeMessage, type Translate } from "./locales/messages";
import { CheckCircle2, Cloud, CloudOff, ListChecks, Loader2, Smartphone, Trash2, Users } from "lucide-react";
import { displayTitle } from "./productTitle";
import { groupsOf, isReadOnlyList } from "./cloudLists";
import { NOTE_READ_ONLY, type CloudBasket } from "./useCloudBasket";
import { PlusLink } from "./PlusHint";
import { NewListButton } from "./ListCreate";

const BROWSER_BASKET = "";

// Wortlaut wie in der App: eigener Korb „In deinem Konto“, Gruppenkorb mit Namen der Gruppe, dazu der letzte Abgleich.
// „Gemeinsam mit Anna“ steht mit Initialen im Korb-Kopf (TogetherLine), hier nicht noch einmal.
function statusText(basket: CloudBasket, t: Translate) {
  if (basket.mode === "connecting") return { icon: <Loader2 size={14} aria-hidden="true" />, text: t("share.baskets.loading"), tone: "saving" };
  if (basket.mode === "local") return { icon: null, text: t("basket.sync.local"), tone: "local" };
  if (basket.status === "offline") return { icon: <CloudOff size={14} aria-hidden="true" />, text: t("basket.sync.offline"), tone: "offline" };
  const account = basket.account;
  const list = basket.activeList;
  const personal = Boolean(list && account && list.householdId === account.personalId);
  const group = !personal && list ? account?.overview.households.find((household) => household.id === list.householdId) : undefined;
  const where = personal ? t("basket.sync.account") : group ? `${group.emoji} ${group.name}` : t("basket.group");
  if (basket.status === "saving") return { icon: <Loader2 size={14} aria-hidden="true" />, text: t("basket.sync.saving", { where }), tone: "saving" };
  const time = basket.syncedAt ? new Date(basket.syncedAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "";
  return {
    icon: personal ? <Cloud size={14} aria-hidden="true" /> : <Users size={14} aria-hidden="true" />,
    text: time ? t("basket.sync.synced", { where, time }) : where,
    tone: "saved"
  };
}

// Auswahl des Korbs („Meine Körbe“ und Körbe der Gruppen) mit Speicherstand, Hinweisen und geteiltem Korb.
export function ListBar({ basket, compact = false, showListPicker = true, onManage }: { basket: CloudBasket; compact?: boolean; showListPicker?: boolean; onManage?: () => void }) {
  const { t } = useLanguage();
  const { account } = basket;
  if (basket.mode === "local" && !account) return basket.replacedCart ? <ReplacedNotice basket={basket} /> : null;
  const personal = account ? account.overview.lists.filter((list) => list.householdId === account.personalId) : [];
  const groups = account
    ? groupsOf(account.overview, account.personalId)
      .map((group) => ({ group, lists: account.overview.lists.filter((list) => list.householdId === group.id) }))
      .filter((entry) => entry.lists.length)
    : [];
  const optionCount = personal.length + groups.reduce((sum, entry) => sum + entry.lists.length, 0) + (account?.personalUnavailable ? 1 : 0);
  const status = statusText(basket, t);
  const current = basket.activeList;
  const readOnly = Boolean(current && isReadOnlyList(current, basket.limits));

  return (
    <div className={compact ? "list-bar compact" : "list-bar"}>
      <div className="list-bar-row">
        {showListPicker && (account && optionCount > 1 ? (
          <label className="list-picker">
            <span className="list-picker-label">{t("nav.basket")}</span>
            <select
              value={current?.id ?? BROWSER_BASKET}
              onChange={(event) => void basket.selectList(event.target.value || null)}
              disabled={basket.mode === "connecting"}
            >
              {account.personalUnavailable ? <option value={BROWSER_BASKET}>{t("basket.browser")}</option> : null}
              {personal.length ? (
                <optgroup label={t("basket.mine")}>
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
            <ListChecks size={16} aria-hidden="true" /> {t("basket.manage")}
          </button>
        ) : null}
        <span className={`sync-status ${status.tone}`} role="status" aria-live="polite">{status.icon}{status.text}</span>
      </div>
      {readOnly ? (
        <p className="list-note">{t("groups.sync.readOnly")} <PlusLink /></p>
      ) : null}
      {basket.note && !(readOnly && basket.note === NOTE_READ_ONLY) ? <p className="list-note">{localizeMessage(t, basket.note)}</p> : null}
      {basket.sharedOffer ? <SharedOffer basket={basket} /> : null}
    </div>
  );
}

function SharedOffer({ basket }: { basket: CloudBasket }) {
  const { t } = useLanguage();
  const count = Object.values(basket.sharedOffer ?? {}).reduce((sum, quantity) => sum + quantity, 0);
  return (
    <div className="shared-offer" role="region" aria-label={t("basket.share.offer")}>
      <p>{t("basket.share.offer.detail", { count })}</p>
      <div className="shared-offer-actions">
        <button className="button button-primary button-small" type="button" onClick={basket.acceptShared}>{t("basket.share.accept")}</button>
        <button className="button button-text button-small" type="button" onClick={basket.dismissShared}>{t("basket.share.dismiss")}</button>
      </div>
    </div>
  );
}

// Abgemeldet geöffneter Link: Der geteilte Korb wird angezeigt, der eigene bleibt zum Zurückholen.
function ReplacedNotice({ basket }: { basket: CloudBasket }) {
  const { t } = useLanguage();
  const count = Object.values(basket.replacedCart ?? {}).reduce((sum, quantity) => sum + quantity, 0);
  return (
    <div className="list-bar compact">
      <div className="shared-offer" role="region" aria-label={t("basket.share.offer")}>
        <p>{t("basket.share.offer.saved", { count })}</p>
        <div className="shared-offer-actions">
          <button className="button button-primary button-small" type="button" onClick={() => basket.restoreReplaced(true)}>{t("basket.share.merge")}</button>
          <button className="button button-text button-small" type="button" onClick={() => basket.restoreReplaced(false)}>{t("basket.share.restore")}</button>
          <button className="button button-text button-small" type="button" onClick={basket.dismissReplaced}>{t("basket.share.keep")}</button>
        </div>
      </div>
    </div>
  );
}

// Artikel im Korb, die die Website nicht zuordnen kann, und in der App Abgehaktes.
export function ListExtras({ basket }: { basket: CloudBasket }) {
  const { t } = useLanguage();
  const { unresolved, checked } = basket;
  if (!unresolved.length && !checked.length) return null;
  return (
    <div className="list-extras">
      {unresolved.length ? (
        <>
          <p className="kicker">{t("basket.sync.app")}</p>
          <ul className="basket-lines">
            {unresolved.map((item) => (
              <li key={item.productId} className="basket-line">
                <span className="basket-line-visual"><span className="visual visual-icon app-visual"><Smartphone size={20} aria-hidden="true" /></span></span>
                <div className="basket-line-copy">
                  <div className="basket-line-head">
                    <strong>{t("basket.sync.app.item")}</strong>
                    <span className="basket-line-total">–</span>
                  </div>
                  <div className="card-meta"><span>{item.quantity} × · auf der Website noch nicht bekannt</span></div>
                  <div className="basket-line-actions">
                    <span className="note">{t("basket.sync.app.hint")}</span>
                    <button className="icon-button" type="button" onClick={() => basket.removeUnresolved(item.productId)} aria-label={t("basket.sync.app.remove")}>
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
          <summary>{t("basket.sync.app.checked", { count: checked.length })}</summary>
          <ul>
            {checked.map(({ item, product, by }) => (
              <li key={item.productId}>
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>{item.quantity} × {product ? displayTitle(product) : t("basket.sync.app.item")}{by ? <span className="line-by"> · {t("basket.sync.by", { name: by })}</span> : null}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
