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
import { ObservedDate, plural } from "./ui";
import type { AuthController } from "./useAccount";
import "./feedback.css";

// Preisalarme auf der Website (docs/PREISALARME.md): Dialog am Produkt und „Alarme“ im Profil.
// Preise sind Beobachtungen mit Datum (klein am Preis), keine Live-Preise; keine Quelle am Preis.

const CHECK_NOTE = "Korblo prüft einmal am Tag öffentliche Preise in ganz Deutschland, ohne App-Coupons. Preise sind Beobachtungen, keine Garantie.";
const PAUSED_NOTE = "Ohne Plus werden nur deine 3 ältesten Alarme geprüft, die anderen sind pausiert.";

function PriceWithDate({ label, price, retailer, observedAt, reference }: {
  label: string;
  price: number;
  retailer: string | null;
  observedAt: string | null;
  reference?: string;
}) {
  return (
    <span className="alert-price">
      <span>{label} <strong>{alertPriceText(price, reference)}</strong>{retailer ? ` · ${retailerLabel(retailer)}` : ""}</span>
      {observedAt ? <ObservedDate value={observedAt} /> : null}
    </span>
  );
}

// Stand eines Alarms: Bedingung, heutiger Bestpreis, Treffer und „pausiert“.
function AlertState({ alert, reference }: { alert: PriceAlert; reference?: string }) {
  return (
    <>
      <span className="alert-target">
        {alertTargetText(alert, reference)}
        {alert.paused ? <span className="tag tag-warn">pausiert</span> : null}
      </span>
      {alert.bestPrice !== null ? (
        <PriceWithDate label="Heute ab" price={alert.bestPrice} retailer={alert.bestRetailer} observedAt={alert.bestObservedAt} reference={reference} />
      ) : (
        <span className="muted">Gerade kein aktueller Preis beobachtet.</span>
      )}
      {alert.matchPrice !== null ? (
        <span className="alert-match">
          {alert.unread ? <span className="alert-new">Neu</span> : null}
          <PriceWithDate label="Treffer:" price={alert.matchPrice} retailer={alert.matchRetailer} observedAt={alert.matchObservedAt} reference={reference} />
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
  const ref = useRef<HTMLDialogElement>(null);
  const wishId = useId();
  const existing = alerts.alerts?.find((alert) => alert.itemId === item.itemId);
  const [wish, setWish] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => opener?.focus();
  }, []);

  // Bestehender Alarm: Wunschpreis ins Feld übernehmen.
  const existingId = existing?.id;
  const existingMax = existing?.maxPrice ?? null;
  useEffect(() => {
    setWish(wishPriceInput(existingMax));
  }, [existingId, existingMax]);

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    setError("");
    setDone("");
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
    if (existing) void run(() => alerts.setMaxPrice(existing.id, parsed.value), "Gespeichert.");
    else void run(() => alerts.create(item, parsed.value), "Preisalarm ist angelegt.");
  }

  const today = item.todayPrice !== undefined ? alertPriceText(item.todayPrice, item.reference) : "";
  let content;
  if (auth.state.phase === "loading") {
    content = <p className="note">Anmeldung wird geprüft …</p>;
  } else if (auth.state.phase !== "signed-in") {
    content = (
      <div className="feedback-login">
        <p className="feedback-hint">Für Preisalarme brauchst du ein kostenloses Konto. Melde dich kurz an, danach geht es hier weiter.</p>
        <LoginPanel auth={auth} />
      </div>
    );
  } else if (!alerts.alerts) {
    content = alerts.error ? <ActionError text={alerts.error} /> : <p className="note">Deine Preisalarme werden geladen …</p>;
  } else {
    content = (
      <form className="feedback-form" onSubmit={submit} noValidate>
        {existing ? (
          <div className="alert-current">
            <AlertState alert={existing} reference={item.reference} />
            {existing.paused ? <p className="note">{PAUSED_NOTE} <PlusLink /></p> : null}
          </div>
        ) : (
          <p className="feedback-hint">
            {today
              ? `Ohne Wunschpreis meldet Korblo sich, wenn es günstiger wird als heute (ab ${today}).`
              : "Für diesen Artikel kennen wir hier noch keinen Preis. Gib einen Wunschpreis an."}
          </p>
        )}
        <label className="field" htmlFor={wishId}>
          <span className="field-label">{existing ? "Wunschpreis" : "Wunschpreis (optional)"}{item.reference ? ` je ${item.reference}` : ""}</span>
          <input
            id={wishId}
            className="text-input"
            inputMode="decimal"
            autoComplete="off"
            placeholder="z. B. 1,49"
            value={wish}
            onChange={(event) => {
              setWish(event.target.value);
              setError("");
              setDone("");
            }}
          />
          {existing ? <span className="note">Leer lassen: melden, sobald es günstiger wird als beim Anlegen.</span> : null}
        </label>
        <ActionError text={error} />
        {done ? (
          <p className="login-sent" role="status">
            <span>{done} Alle Alarme und Treffer stehen im Profil unter <a href="#alarme">Mitteilungen</a>.</span>
          </p>
        ) : null}
        <button className="button button-primary button-block" type="submit" disabled={busy}>
          {busy ? "Wird gespeichert …" : existing ? "Wunschpreis speichern" : "Preisalarm anlegen"}
        </button>
        {existing ? (
          <button className="button button-text danger-text" type="button" disabled={busy} onClick={() => alerts.removeWithUndo(existing)}>
            <Trash2 size={15} aria-hidden="true" /> Preisalarm löschen
          </button>
        ) : null}
        <p className="note center">{CHECK_NOTE} Kostenlos {FREE_ALERT_LIMIT} Alarme, mit Plus unbegrenzt.</p>
        {alerts.pendingRemoval?.itemId === item.itemId ? (
          <p className="login-sent undo-inline" role="status">
            <span>Preisalarm gelöscht.</span>
            <button className="link-button" type="button" onClick={alerts.undoRemove}>Rückgängig</button>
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
          <button className="round-button" type="button" onClick={() => ref.current?.close()} aria-label="Schließen">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p className="kicker-plain">{item.itemName}</p>
        <h2 id="alert-title" className="display-title feedback-title">Preisalarm</h2>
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
  const error = "";
  const { markSeen, unread } = alerts;

  useEffect(() => {
    if (unread) void markSeen();
  }, [unread, markSeen]);


  const list = alerts.alerts;
  return (
    <div className="alerts-tab">
      <div className="surface-card">
        <div className="alerts-head">
          <h2 className="kicker">Preisalarme</h2>
          <p className="muted">
            {list ? `${plural(list.length, "Alarm", "Alarme")} · ` : ""}
            {plus ? "unbegrenzt mit Plus" : `kostenlos ${FREE_ALERT_LIMIT}, mit Plus unbegrenzt`}
          </p>
        </div>
        <ActionError text={error || (list ? "" : alerts.error)} />
        {!list ? (
          alerts.error ? null : <p className="note">Deine Preisalarme werden geladen …</p>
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
                  aria-label={`Preisalarm für ${alert.itemName} löschen`}
                  title="Löschen"
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note">Noch keine Preisalarme. Öffne ein Produkt und wähle „Preisalarm“, dann meldet sich Korblo hier, wenn es günstiger wird.</p>
        )}
        {list?.some((alert) => alert.paused) ? <p className="note">{PAUSED_NOTE} <PlusLink /></p> : null}
        <p className="note">{CHECK_NOTE}</p>
      </div>
      <UndoRemoval alerts={alerts} />
    </div>
  );
}

// „Rückgängig“ nach dem Löschen eines Preisalarms (etwa 5 s, keine Rückfrage).
function UndoRemoval({ alerts }: { alerts: PriceAlerts }) {
  if (!alerts.pendingRemoval) return null;
  return (
    <div className="undo-toast" role="status" aria-live="polite">
      <span>Preisalarm für {alerts.pendingRemoval.itemName} gelöscht.</span>
      <button onClick={alerts.undoRemove} type="button">Rückgängig</button>
    </div>
  );
}
