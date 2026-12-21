import { useLanguage } from "./locales/LanguageProvider";
import { translator } from "./locales/messages";
import type { Language } from "./locales/preferences";
import { useEffect, useState, type MouseEvent } from "react";
import { Send, Users } from "lucide-react";
import { familyErrorText, type Household } from "./cloudLists";
import { InvitePanel, useModal } from "./GroupSharing";
import { ActionError } from "./PlusHint";
import {
  planTogether,
  shareInGroup
} from "./together";
import type { CloudBasket } from "./useCloudBasket";

// Blatt „Korb teilen“ (docs/UX_V3_EINFACH.md, Punkt 2): zuerst „Gemeinsam bearbeiten“, dann „Als Kopie senden“.
// „Gemeinsam bearbeiten“ legt den aktiven Korb in eine Gruppe (ohne Gruppe entsteht „Mein Haushalt“, bei
// mehreren wird gewählt) und bietet sofort den Einladungslink an. Ohne Konto geht es zur Anmeldung und danach hierher.

export type ShareStart = "choose" | "together";

// Die beiden Wege, der gemeinsame zuerst.
export function ShareChoices({ onTogether, onCopy, language = "de" }: { onTogether: () => void; onCopy: () => void; language?: Language }) {
  const t = translator(language);
  return (
    <div className="share-choices">
      <div className="share-choice">
        <button className="button button-primary button-block" type="button" aria-describedby="share-together-text" onClick={onTogether}>
          <Users size={18} aria-hidden="true" /> {t("share.together")}
        </button>
        <p id="share-together-text" className="share-choice-text">{t("share.together.detail")}</p>
      </div>
      <div className="share-choice">
        <button className="button button-outline button-block" type="button" aria-describedby="share-copy-text" onClick={onCopy}>
          <Send size={18} aria-hidden="true" /> {t("share.copy")}
        </button>
        <p id="share-copy-text" className="share-choice-text">{t("share.copy.detail")}</p>
      </div>
    </div>
  );
}

type Step =
  | { kind: "choose" }
  // „Gemeinsam bearbeiten“ läuft an (wartet ggf. auf die Körbe des Kontos).
  | { kind: "together" }
  | { kind: "busy" }
  | { kind: "pick"; groups: Household[] }
  | { kind: "invite"; groupId: string; moved: boolean }
  | { kind: "error"; text: string };

export function ShareBasketDialog({ basket, signedIn, displayName, start, onSignIn, onSendCopy, onInvited, onClose }: {
  basket: CloudBasket;
  signedIn: boolean;
  // Eigener Name in einer neuen Gruppe „Mein Haushalt“.
  displayName: string;
  start: ShareStart;
  // Ohne Konto: Wunsch merken und zur Anmeldung.
  onSignIn: () => void;
  // Bisheriger Link mit ?cart= (Kopie).
  onSendCopy: () => void;
  // Einladungslink steht bereit (blendet die Hinweis-Karte dauerhaft aus).
  onInvited: () => void;
  onClose: () => void;
}) {
  const { t, language } = useLanguage();
  const [step, setStep] = useState<Step>(start === "together" ? { kind: "together" } : { kind: "choose" });
  const { ref, props } = useModal(onClose, step.kind === "busy");
  const close = () => ref.current?.close();
  const list = basket.activeList;
  const plan = planTogether({ signedIn, mode: basket.mode, account: basket.account, list, note: basket.note });

  async function moveInto(groupId?: string) {
    if (!list) return;
    setStep({ kind: "busy" });
    try {
      const target = await shareInGroup(basket, { listId: list.id, groupId, displayName });
      setStep({ kind: "invite", groupId: target, moved: true });
    } catch (failure) {
      setStep({ kind: "error", text: familyErrorText(failure) });
    }
  }

  useEffect(() => {
    if (step.kind !== "together") return;
    if (plan.kind === "wait") return;
    if (plan.kind === "sign-in") onSignIn();
    else if (plan.kind === "unavailable") setStep({ kind: "error", text: plan.text });
    else if (plan.kind === "invite") setStep({ kind: "invite", groupId: plan.groupId, moved: false });
    else if (plan.kind === "choose") setStep({ kind: "pick", groups: plan.groups });
    else void moveInto(plan.kind === "move" ? plan.groupId : undefined);
    // Nur beim Start und sobald die Körbe des Kontos da sind.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.kind, plan.kind]);

  // Link zur Plus-Seite in einer Fehlermeldung: Blatt schließen, damit die Seite sichtbar ist.
  const closeOnLink = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest("a")) close();
  };
  const group = step.kind === "invite" ? basket.account?.overview.households.find((entry) => entry.id === step.groupId) : undefined;

  return (
    <dialog ref={ref} className="confirm-dialog share-dialog share-basket" aria-labelledby="share-basket-title" {...props}>
      <h2 id="share-basket-title" className="display-title">{t("share.title")}</h2>
      {step.kind === "choose" ? (
        <>
          <ShareChoices
            language={language}
            onTogether={() => setStep({ kind: "together" })}
            onCopy={() => {
              onSendCopy();
              close();
            }}
          />
          <div className="confirm-actions">
            <button className="button button-text" type="button" onClick={close}>{t("common.cancel")}</button>
          </div>
        </>
      ) : step.kind === "together" || step.kind === "busy" ? (
        <>
          <p className="note" role="status">{step.kind === "busy" ? t("share.loading") : t("share.baskets.loading")}</p>
          <div className="confirm-actions">
            <button className="button button-text" type="button" disabled={step.kind === "busy"} onClick={close}>{t("common.cancel")}</button>
          </div>
        </>
      ) : step.kind === "pick" ? (
        <>
          <p>{t("share.move.prompt")}</p>
          <ul className="share-targets">
            {step.groups.map((entry) => (
              <li key={entry.id}>
                <button className="settings-row" type="button" onClick={() => void moveInto(entry.id)}>
                  <span className="settings-icon list-emoji" aria-hidden="true">{entry.emoji || "🏠"}</span>
                  <span className="settings-copy">
                    <strong>{entry.name}</strong>
                    <span>{t(`groups.kind.${entry.kind}`)}</span>
                  </span>
                  <span className="row-action">{t("share.move.here")}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="confirm-actions">
            <button className="button button-text" type="button" onClick={() => setStep({ kind: "choose" })}>{t("common.back")}</button>
          </div>
        </>
      ) : step.kind === "invite" ? (
        <>
          {list && group ? <p>{t(step.moved ? "share.moved" : "share.inGroup", { basket: `${list.emoji} ${list.name}`, group: group.name })}</p> : null}
          {group ? <InvitePanel basket={basket} group={group} autoShare onInvite={onInvited} /> : <p className="note" role="status">{t("share.invite.loading")}</p>}
          <div className="confirm-actions">
            <button className="button button-outline" type="button" onClick={close}>{t("common.done")}</button>
          </div>
        </>
      ) : (
        <>
          <div onClick={closeOnLink}>
            <ActionError text={step.text} />
          </div>
          <div className="confirm-actions">
            <button className="button button-text" type="button" onClick={close}>{t("common.close")}</button>
            <button className="button button-outline" type="button" onClick={() => setStep({ kind: "together" })}>{t("common.retry")}</button>
          </div>
        </>
      )}
    </dialog>
  );
}
