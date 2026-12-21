import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { BellRing, Trash2, X } from "lucide-react";
import { retailerLabel } from "./chains";
import { LoginPanel } from "./LoginPanel";
import { ActionError, PlusLink } from "./PlusHint";
import {
  FREE_ALERT_LIMIT,
  alertPriceText,
  alertTargetText,
  parseWishPrice,
  priceAlertErrorText,
  wishPriceInput,
  type AlertItem,
  type PriceAlert,
  type PriceAlerts
} from "./priceAlerts";
import { ObservedDate } from "./ui";
import { useLanguage } from "./locales/LanguageProvider";
import { numberMessage, type MessageKey } from "./locales/messages";
import { localizedPackage } from "./locales/catalogLabels";
import type { AuthController } from "./useAccount";
import "./feedback.css";

// Preisalarme auf der Website (docs/PREISALARME.md): Dialog am Produkt und „Alarme“ im Profil.
// Preise sind Beobachtungen mit Datum (klein am Preis), keine Live-Preise; keine Quelle am Preis.

function PriceWithDate({ label, price, retailer, observedAt, reference }: {
  label: string;
  price: number;
  retailer: string | null;
  observedAt: string | null;
  reference?: string;
}) {
  const { t } = useLanguage();
  return (
    <span className="alert-price">
      <span>{label} <strong>{alertPriceText(price, reference, t)}</strong>{retailer ? ` · ${retailerLabel(retailer)}` : ""}</span>
      {observedAt ? <ObservedDate value={observedAt} /> : null}
    </span>
  );
}

// Stand eines Alarms: Bedingung, heutiger Bestpreis, Treffer und „pausiert“.
function AlertState({ alert, reference }: { alert: PriceAlert; reference?: string }) {
  const { t } = useLanguage();
  return (
    <>
      <span className="alert-target">
        {alertTargetText(alert, reference, t)}
        {alert.paused ? <span className="tag tag-warn">{t("alert.paused")}</span> : null}
      </span>
      {alert.bestPrice !== null ? (
        <PriceWithDate label={t("alert.today")} price={alert.bestPrice} retailer={alert.bestRetailer} observedAt={alert.bestObservedAt} reference={reference} />
      ) : (
        <span className="muted">{t("alert.today.empty")}</span>
      )}
      {alert.matchPrice !== null ? (
        <span className="alert-match">
          {alert.unread ? <span className="alert-new">{t("alert.new")}</span> : null}
          <PriceWithDate label={t("alert.match")} price={alert.matchPrice} retailer={alert.matchRetailer} observedAt={alert.matchObservedAt} reference={reference} />
        </span>
      ) : null}
    </>
  );
}

// Preisalarm am Produkt: abgemeldet → Anmelden; sonst anlegen oder den bestehenden ändern bzw. löschen.
export function PriceAlertDialog({ item, alerts, auth, onClose }: {
  item: AlertItem;
  alerts: PriceAlerts;
  auth: AuthController;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const wishId = useId();
  const existing = alerts.alerts?.find((alert) => alert.itemId === item.itemId);
  const [wish, setWish] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<MessageKey | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // Bestehender Alarm: Wunschpreis ins Feld übernehmen.
  const existingId = existing?.id;
  const existingMax = existing?.maxPrice ?? null;
  useEffect(() => {
    setWish(wishPriceInput(existingMax));
  }, [existingId, existingMax]);

  async function run(action: () => Promise<void>, message: MessageKey) {
    setBusy(true);
    setError("");
    setDone(null);
    try {
      await action();
      setDone(message);
    } catch (failure) {
      setError(priceAlertErrorText(failure));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = parseWishPrice(wish);
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }
    if (existing) void run(() => alerts.setMaxPrice(existing.id, parsed.value), "alert.saved");
    else void run(() => alerts.create(item, parsed.value), "alert.created");
  }

  const today = item.todayPrice !== undefined ? alertPriceText(item.todayPrice, item.reference, t) : "";
  const targetLabel = t(existing ? "alert.target" : "alert.target.optional");
  let content;
  if (auth.state.phase === "loading") {
    content = <p className="note" role="status">{t("alert.account.loading")}</p>;
  } else if (auth.state.phase !== "signed-in") {
    content = (
      <div className="feedback-login">
        <p className="feedback-hint">{t("alert.account.required")}</p>
        <LoginPanel auth={auth} />
      </div>
    );
  } else if (!alerts.alerts) {
    content = alerts.error ? <ActionError text={alerts.error} /> : <p className="note" role="status">{t("alert.loading")}</p>;
  } else {
    content = (
      <form className="feedback-form" onSubmit={submit} noValidate>
        {existing ? (
          <div className="alert-current">
            <AlertState alert={existing} reference={item.reference} />
            {existing.paused ? <p className="note">{t("alert.paused.note", { count: FREE_ALERT_LIMIT })} <PlusLink /></p> : null}
          </div>
        ) : (
          <p className="feedback-hint">
            {today
              ? t("alert.intro.today", { price: today })
              : t("alert.intro.noPrice")}
          </p>
        )}
        <label className="field" htmlFor={wishId}>
          <span className="field-label">{item.reference ? t("alert.target.reference", { label: targetLabel, reference: localizedPackage(t, item.reference) }) : targetLabel}</span>
          <input
            id={wishId}
            className="text-input"
            inputMode="decimal"
            autoComplete="off"
            placeholder={t("alert.target.example")}
            value={wish}
            onChange={(event) => {
              setWish(event.target.value);
              setError("");
              setDone(null);
            }}
          />
          {existing ? <span className="note">{t("alert.target.blank")}</span> : null}
        </label>
        <ActionError text={error} />
        {done ? (
          <p className="login-sent" role="status">
            <span>{t(done)} {t("alert.open.notifications")} <a href="#alarme">{t("profile.alerts")}</a>{t("alert.open.notifications.after")}</span>
          </p>
        ) : null}
        <button className="button button-primary button-block" type="submit" disabled={busy}>
          {t(busy ? "alert.saving" : existing ? "alert.target.save" : "alert.create")}
        </button>
        {existing ? (
          <button className="button button-text danger-text" type="button" disabled={busy} onClick={() => alerts.removeWithUndo(existing)}>
            <Trash2 size={15} aria-hidden="true" /> {t("alert.delete")}
          </button>
        ) : null}
        <p className="note center">{t("alert.check")} {t("alert.limit", { count: FREE_ALERT_LIMIT })}</p>
        {alerts.pendingRemoval?.itemId === item.itemId ? (
          <p className="login-sent undo-inline" role="status">
            <span>{t("alert.deleted")}</span>
            <button className="link-button" type="button" onClick={alerts.undoRemove}>{t("common.undo")}</button>
          </p>
        ) : null}
      </form>
    );
  }

  return (
    <dialog
      ref={ref}
      className="sheet feedback-sheet"
      aria-labelledby="alert-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
    >
      <div className="sheet-body">
        <div className="sheet-top">
          <button className="round-button" type="button" onClick={() => ref.current?.close()} aria-label={t("common.close")}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p className="kicker-plain">{item.itemName}</p>
        <h2 id="alert-title" className="display-title feedback-title">{t("detail.alert")}</h2>
        {content}
      </div>
    </dialog>
  );
}

// Profil → Mitteilungen: alle Preisalarme mit Bestpreis, Treffer und „pausiert“; neue Treffer gelten beim Öffnen als gesehen.
export function AlertsTab({ alerts, plus, basicReference }: {
  alerts: PriceAlerts;
  plus: boolean;
  // Bezugsmenge eines Basics-Typs („250 g“), sonst undefined.
  basicReference: (itemId: string) => string | undefined;
}) {
  const { t } = useLanguage();
  const { markSeen, unread } = alerts;

  useEffect(() => {
    if (unread) void markSeen();
  }, [unread, markSeen]);


  const list = alerts.alerts;
  return (
    <div className="alerts-tab">
      <div className="surface-card">
        <div className="alerts-head">
          <h2 className="kicker">{t("alert.title")}</h2>
          <p className="muted">
            {list ? `${numberMessage(t, "alert.count.one", "alert.count.other", list.length)} · ` : ""}
            {plus ? t("alert.limit.plus") : t("alert.limit", { count: FREE_ALERT_LIMIT })}
          </p>
        </div>
        <ActionError text={list ? "" : alerts.error} />
        {!list ? (
          alerts.error ? null : <p className="note" role="status">{t("alert.loading")}</p>
        ) : list.length ? (
          <ul className="alert-list">
            {list.map((alert) => (
              <li key={alert.id} className={alert.matchPrice !== null ? "alert-row has-match" : "alert-row"}>
                <span className="settings-icon alert-icon" aria-hidden="true"><BellRing size={18} /></span>
                <span className="alert-copy">
                  <strong>{alert.itemName}</strong>
                  <AlertState alert={alert} reference={basicReference(alert.itemId)} />
                </span>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => alerts.removeWithUndo(alert)}
                  aria-label={t("alert.delete.item", { name: alert.itemName })}
                  title={t("common.delete")}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note">{t("alert.empty")}</p>
        )}
        {list?.some((alert) => alert.paused) ? <p className="note">{t("alert.paused.note", { count: FREE_ALERT_LIMIT })} <PlusLink /></p> : null}
        <p className="note">{t("alert.check")}</p>
      </div>
      <UndoRemoval alerts={alerts} />
    </div>
  );
}

// „Rückgängig“ nach dem Löschen eines Preisalarms (etwa 5 s, keine Rückfrage).
function UndoRemoval({ alerts }: { alerts: PriceAlerts }) {
  const { t } = useLanguage();
  if (!alerts.pendingRemoval) return null;
  return (
    <div className="undo-toast" role="status" aria-live="polite">
      <span>{t("alert.deleted.item", { name: alerts.pendingRemoval.itemName })}</span>
      <button onClick={alerts.undoRemove} type="button">{t("common.undo")}</button>
    </div>
  );
}
