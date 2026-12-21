import { useLanguage } from "./locales/LanguageProvider";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Check, Copy, Share2, UserPlus } from "lucide-react";
import {
  GROUP_KINDS,
  GROUP_MAX_MEMBERS,
  INVITE_VALID_DAYS,
  familyErrorText,
  type GroupKind,
  type Household,
  type SharedList
} from "./cloudLists";
import { inviteLink, inviteMessage } from "./invite";
import type { CloudBasket } from "./useCloudBasket";
import { ActionError } from "./PlusHint";

// Leute einladen und Listen teilen (wie Profil → Familie & Gruppen in der App).
// Geteilt wird immer über eine Gruppe: Einladungscode bzw. -link für die Gruppe, eigene Listen
// werden in die Gruppe verschoben und sind dann für alle Mitglieder live dieselben.

type Invite = { code: string; link: string };

// Code und Link einer Gruppe, mit Kopieren und Teilen. Erstellt den Code beim Öffnen.
// autoShare: gleich danach das Teilen des Geräts öffnen (klappt nur kurz nach einem Tipp; sonst bleiben die Knöpfe).
// onInvite: der Einladungslink steht bereit.
export function InvitePanel({ basket, group, autoShare = false, onInvite }: { basket: CloudBasket; group: Household; autoShare?: boolean; onInvite?: () => void }) {
  const { t, language } = useLanguage();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const started = useRef(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function create() {
    setError("");
    setInvite(null);
    try {
      const code = await basket.createInvite(group.id);
      const next = { code, link: inviteLink(code) };
      setInvite(next);
      onInvite?.();
      if (autoShare && canShare) void shareInvite(next);
    } catch (failure) {
      setError(familyErrorText(failure));
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void create();
  }, []);

  async function copy() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(inviteMessage(group.name, invite.code, language));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError(t("groups.invite.copy.failed"));
    }
  }

  async function shareInvite(target: Invite | null = invite) {
    if (!target) return;
    try {
      await navigator.share({ title: t("groups.invite.groupTitle", { group: group.name }), text: inviteMessage(group.name, target.code, language) });
    } catch {
      // Abgebrochen oder ohne Tipp nicht erlaubt: Die Knöpfe bleiben.
    }
  }

  return (
    <div className="invite-panel" role="region" aria-label={`Einladung zu ${group.name}`}>
      {error ? (
        <>
          <ActionError text={error} />
          <button className="button button-soft" type="button" onClick={() => void create()}>{t("common.retry")}</button>
        </>
      ) : !invite ? (
        <p className="note" role="status">{t("share.invite.loading")}</p>
      ) : (
        <>
          <p className="invite-lead">{t("groups.invite.instructions", { group: group.name })}</p>
          <input className="text-input invite-link" value={invite.link} readOnly aria-label={t("groups.invite.link")} onFocus={(event) => event.currentTarget.select()} />
          <div className="invite-actions">
            {canShare ? (
              <button className="button button-primary" type="button" onClick={() => void shareInvite()}>
                <Share2 size={17} aria-hidden="true" /> {t("share.action")}
              </button>
            ) : null}
            <button className={canShare ? "button button-outline" : "button button-primary"} type="button" onClick={() => void copy()}>
              {copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />} {copied ? t("groups.invite.copied.short") : t("groups.invite.copy")}
            </button>
          </div>
          <p className="invite-code-line">
            {t("groups.invite.appCode")} <strong className="invite-code">{invite.code}</strong>
          </p>
          <p className="note">{t("groups.invite.valid", { days: INVITE_VALID_DAYS, max: GROUP_MAX_MEMBERS })}</p>
          <span className="sr-only" role="status">{copied ? t("groups.invite.copied") : ""}</span>
        </>
      )}
    </div>
  );
}

// Neue Gruppe: Art, Name der Gruppe und eigener Name darin.
export function CreateGroupForm({ basket, defaultDisplayName, submitLabel, onCreated, onCancel }: {
  basket: CloudBasket;
  defaultDisplayName: string;
  submitLabel?: string;
  onCreated: (householdId: string) => void | Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useLanguage();
  const [kind, setKind] = useState<GroupKind>("familie");
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState(defaultDisplayName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nameId = useId();
  const meId = useId();
  const example = GROUP_KINDS.find((entry) => entry.kind === kind)?.example;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !displayName.trim()) {
      setError(t("groups.create.invalid"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const id = await basket.createGroup(name.trim(), kind, displayName.trim());
      await onCreated(id);
    } catch (failure) {
      setError(familyErrorText(failure));
      setBusy(false);
    }
  }

  return (
    <form className="group-form" onSubmit={submit}>
      <fieldset className="kind-choices">
        <legend className="field-label">{t("groups.kind")}</legend>
        {GROUP_KINDS.map((entry) => (
          <label key={entry.kind} className={entry.kind === kind ? "kind-choice selected" : "kind-choice"}>
            <input type="radio" name="group-kind" value={entry.kind} checked={entry.kind === kind} onChange={() => setKind(entry.kind)} />
            <span aria-hidden="true">{entry.emoji}</span> {t(`groups.kind.${entry.kind}`)}
          </label>
        ))}
      </fieldset>
      <div className="field">
        <label className="field-label" htmlFor={nameId}>{t("groups.name")}</label>
        <input id={nameId} className="text-input" value={name} onChange={(event) => setName(event.target.value.slice(0, 40))} placeholder={example} autoComplete="off" maxLength={40} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor={meId}>{t("groups.member.name")}</label>
        <input id={meId} className="text-input" value={displayName} onChange={(event) => setDisplayName(event.target.value.slice(0, 30))} autoComplete="given-name" maxLength={30} />
      </div>
      <ActionError text={error} />
      <div className="join-actions">
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? t("groups.create.loading") : submitLabel ?? t("groups.create")}</button>
        <button className="button button-text" type="button" onClick={onCancel} disabled={busy}>{t("common.cancel")}</button>
      </div>
    </form>
  );
}

export function useModal(onClose: () => void, locked: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => opener?.focus();
  }, []);
  return {
    ref,
    props: {
      onClose,
      onCancel: (event: { preventDefault: () => void }) => {
        if (locked) event.preventDefault();
      }
    }
  };
}

type ShareStep = { step: "choose"; error?: string } | { step: "create" } | { step: "moving" } | { step: "invite"; groupId: string };

// Eigene Liste mit anderen teilen: Gruppe wählen oder gründen, Liste hinein, dann einladen.
export function ShareListDialog({ basket, list, groups, defaultDisplayName, onClose }: {
  basket: CloudBasket;
  list: SharedList;
  groups: Household[];
  defaultDisplayName: string;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [state, setState] = useState<ShareStep>(groups.length ? { step: "choose" } : { step: "create" });
  const { ref, props } = useModal(onClose, state.step === "moving");
  const close = () => ref.current?.close();

  async function moveTo(groupId: string) {
    setState({ step: "moving" });
    try {
      await basket.moveList(list.id, groupId);
      setState({ step: "invite", groupId });
    } catch (failure) {
      setState({ step: "choose", error: familyErrorText(failure) });
    }
  }

  const invited = state.step === "invite" ? groups.find((group) => group.id === state.groupId) ?? basket.account?.overview.households.find((group) => group.id === state.groupId) : undefined;
  return (
    <dialog ref={ref} className="confirm-dialog share-dialog" aria-labelledby="share-list-title" {...props}>
      <h2 id="share-list-title" className="display-title">
        {state.step === "invite" ? t("groups.invite.now") : t("groups.share.for", { basket: `${list.emoji} ${list.name}` })}
      </h2>
      {state.step === "choose" || state.step === "moving" ? (
        <>
          <p>{t("groups.share.detail")}</p>
          {state.step === "choose" && state.error ? <ActionError text={state.error} /> : null}
          <ul className="share-targets">
            {groups.map((group) => (
              <li key={group.id}>
                <button className="settings-row" type="button" disabled={state.step === "moving"} onClick={() => void moveTo(group.id)}>
                  <span className="settings-icon list-emoji" aria-hidden="true">{group.emoji || "🏠"}</span>
                  <span className="settings-copy">
                    <strong>{group.name}</strong>
                    <span>{t(`groups.kind.${group.kind}`)}</span>
                  </span>
                  <span className="row-action">{state.step === "moving" ? "…" : t("share.move.here")}</span>
                </button>
              </li>
            ))}
            <li>
              <button className="settings-row" type="button" disabled={state.step === "moving"} onClick={() => setState({ step: "create" })}>
                <span className="settings-icon" aria-hidden="true"><UserPlus size={18} /></span>
                <span className="settings-copy"><strong>{t("groups.create.new")}</strong><span>{t("groups.kind.examples")}</span></span>
              </button>
            </li>
          </ul>
          <div className="confirm-actions">
            <button className="button button-text" type="button" disabled={state.step === "moving"} onClick={close}>{t("common.cancel")}</button>
          </div>
        </>
      ) : state.step === "create" ? (
        <>
          <p>{t("groups.share.form")}</p>
          <CreateGroupForm
            basket={basket}
            defaultDisplayName={defaultDisplayName}
            submitLabel={t("groups.create.share")}
            onCreated={(groupId) => moveTo(groupId)}
            onCancel={() => (groups.length ? setState({ step: "choose" }) : close())}
          />
        </>
      ) : (
        <>
          <p>„{list.name}“ ist jetzt in {invited ? `„${invited.name}“` : "der Gruppe"}.</p>
          {invited ? <InvitePanel basket={basket} group={invited} /> : null}
          <div className="confirm-actions">
            <button className="button button-outline" type="button" onClick={close}>{t("common.done")}</button>
          </div>
        </>
      )}
    </dialog>
  );
}

// Gruppe verlassen. Als letztes Mitglied werden die Listen vorher zu den eigenen Listen geholt.
export function LeaveGroupDialog({ basket, group, lastMember, listCount, onClose }: {
  basket: CloudBasket;
  group: Household;
  lastMember: boolean;
  listCount: number;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { ref, props } = useModal(onClose, busy);
  const text = lastMember
    ? listCount
      ? t("groups.leave.last.withBaskets")
      : t("groups.leave.last")
    : t("groups.leave.other");

  async function leave() {
    setBusy(true);
    setError("");
    try {
      await basket.leaveGroup(group.id, lastMember);
      ref.current?.close();
    } catch (failure) {
      setError(familyErrorText(failure));
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="confirm-dialog" aria-labelledby="leave-group-title" aria-describedby="leave-group-text" {...props}>
      <h2 id="leave-group-title" className="display-title">{t("groups.leave.title", { group: group.name })}</h2>
      <p id="leave-group-text">{text}</p>
      <ActionError text={error} />
      <div className="confirm-actions">
        <button className="button button-outline" type="button" autoFocus disabled={busy} onClick={() => ref.current?.close()}>{t("common.cancel")}</button>
        <button className="button button-primary" type="button" disabled={busy} onClick={() => void leave()}>{busy ? t("groups.leave.loading") : t("groups.leave.action")}</button>
      </div>
    </dialog>
  );
}
