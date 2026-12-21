import { useLanguage } from "./locales/LanguageProvider";
import { localizeMessage, numberMessage } from "./locales/messages";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Check, ChevronRight, LogOut, Pencil, Plus, Share2, Trash2, UserPlus } from "lucide-react";
import {
  INVITE_CODE_LENGTH,
  familyErrorText,
  groupsOf,
  normalizeInviteCode,
  type Household,
  type InvitePreview,
  type SharedList
} from "./cloudLists";
import { CreateGroupForm, InvitePanel, LeaveGroupDialog, ShareListDialog } from "./GroupSharing";
import type { CloudBasket } from "./useCloudBasket";
import type { AuthController } from "./useAccount";
import { ActionError } from "./PlusHint";

// Profil, angemeldet: eigene Listen, Familie & Gruppen (beitreten per Code) und Konto löschen.

// Die ganze Zeile öffnet den Korb. Teilen und Bearbeiten sind eigene Aktionen darunter.
export function ListRow({ list, active, detail, onOpen, onShare, onEdit }: {
  list: SharedList;
  active: boolean;
  detail: string;
  onOpen: (listId: string) => void;
  onShare?: (list: SharedList) => void;
  onEdit: (list: SharedList) => void;
}) {
  const { t } = useLanguage();
  return (
    <li className="list-row">
      <button className="settings-row" type="button" onClick={() => onOpen(list.id)} aria-current={active ? "true" : undefined}>
        <span className="settings-icon list-emoji" aria-hidden="true">{list.emoji || "🛒"}</span>
        <span className="settings-copy">
          <strong>{list.name}</strong>
          <span>{detail}</span>
        </span>
        <span className="list-row-indicators">
          {active ? <Check className="active-basket-check" size={18} aria-hidden="true" /> : null}
          <span className="sr-only">{t("common.open")}</span>
          <ChevronRight size={18} aria-hidden="true" />
        </span>
      </button>
      <span className="list-row-actions">
        {onShare ? (
          <button className="button button-soft list-share-button" type="button" onClick={() => onShare(list)} aria-label={`${list.name} mit anderen teilen`}>
            <Share2 size={15} aria-hidden="true" /> {t("share.action")}
          </button>
        ) : null}
        <button className="icon-button list-edit-button" type="button" onClick={() => onEdit(list)} aria-label={t("basket.edit.aria", { basket: list.name })} title={t("basket.edit.short")}>
          <Pencil size={16} aria-hidden="true" />
        </button>
      </span>
    </li>
  );
}

// Eigene Liste in diese Gruppe holen (Auswahl, falls mehrere).
export function AddListToGroup({ basket, group, lists }: { basket: CloudBasket; group: Household; lists: SharedList[] }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [listId, setListId] = useState(lists[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectId = useId();

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!listId) return;
    setBusy(true);
    setError("");
    try {
      await basket.moveList(listId, group.id);
      setOpen(false);
    } catch (failure) {
      setError(familyErrorText(failure));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button className="button button-soft" type="button" onClick={() => { setListId(lists[0]?.id ?? ""); setOpen(true); }}>
        <Share2 size={15} aria-hidden="true" /> {t("share.title")}
      </button>
    );
  }
  return (
    <form className="add-list-form" onSubmit={add}>
      <label className="sr-only" htmlFor={selectId}>{t("groups.addPersonal", { group: group.name })}</label>
      <select id={selectId} className="text-input" value={listId} onChange={(event) => setListId(event.target.value)}>
        {lists.map((list) => <option key={list.id} value={list.id}>{list.emoji} {list.name}</option>)}
      </select>
      <button className="button button-primary" type="submit" disabled={busy || !listId}>{busy ? "…" : t("groups.move")}</button>
      <button className="button button-text" type="button" disabled={busy} onClick={() => setOpen(false)}>{t("common.cancel")}</button>
      <ActionError text={error} />
    </form>
  );
}

type JoinState =
  | { step: "code"; error?: string }
  | { step: "checking" }
  | { step: "confirm"; preview: InvitePreview; error?: string }
  | { step: "joining"; preview: InvitePreview }
  | { step: "done"; name: string };

export function JoinGroupForm({ basket, defaultDisplayName }: { basket: CloudBasket; defaultDisplayName: string }) {
  const { t } = useLanguage();
  const [code, setCode] = useState("");
  const [name, setName] = useState(defaultDisplayName);
  const [state, setState] = useState<JoinState>({ step: "code" });
  const codeId = useId();

  async function checkCode(value: string) {
    setState({ step: "checking" });
    try {
      const found = await basket.previewInvite(value);
      setState(found ? { step: "confirm", preview: found } : { step: "code", error: t("groups.error.invalidCode") });
    } catch (error) {
      setState({ step: "code", error: familyErrorText(error) });
    }
  }

  async function check(event: FormEvent) {
    event.preventDefault();
    if (code.length !== INVITE_CODE_LENGTH) {
      setState({ step: "code", error: t("groups.code.length", { count: INVITE_CODE_LENGTH }) });
      return;
    }
    await checkCode(code);
  }

  async function join(event: FormEvent) {
    event.preventDefault();
    if (state.step !== "confirm") return;
    const preview = state.preview;
    const displayName = name.trim();
    if (!displayName) {
      setState({ step: "confirm", preview, error: t("groups.member.enterName") });
      return;
    }
    setState({ step: "joining", preview });
    try {
      await basket.joinGroup(code, displayName);
      setState({ step: "done", name: preview.name });
      setCode("");
    } catch (error) {
      setState({ step: "confirm", preview, error: familyErrorText(error) });
    }
  }

  if (state.step === "confirm" || state.step === "joining") {
    const { preview } = state;
    return (
      <form className="join-form" onSubmit={join}>
        <p className="join-preview">
          <span aria-hidden="true">{preview.emoji}</span>
          <span><strong>{preview.name}</strong> · {t(`groups.kind.${preview.kind}`)} · {numberMessage(t, "groups.members.one", "groups.members.other", preview.memberCount)}</span>
        </p>
        <label className="field">
          <span className="field-label">{t("groups.member.name")}</span>
          <input
            className="text-input"
            value={name}
            onChange={(event) => setName(event.target.value.slice(0, 30))}
            maxLength={30}
            autoComplete="off"
            aria-invalid={state.step === "confirm" && state.error ? true : undefined}
            aria-describedby="join-name-hint"
          />
        </label>
        <p id="join-name-hint" className="note">{t("groups.member.privacy")}</p>
        {state.step === "confirm" && state.error ? <ActionError text={state.error} /> : null}
        <div className="join-actions">
          <button className="button button-primary" type="submit" disabled={state.step === "joining" || !name.trim()}>
            {state.step === "joining" ? t("groups.join.loading") : t("groups.join")}
          </button>
          <button className="button button-text" type="button" onClick={() => setState({ step: "code" })} disabled={state.step === "joining"}>{t("common.cancel")}</button>
        </div>
      </form>
    );
  }

  return (
    <form className="join-form" onSubmit={check}>
      {state.step === "done" ? <p className="login-sent" role="status">{t("groups.join.done", { group: state.name })}</p> : null}
      <div className="field">
        <label className="field-label" htmlFor={codeId}>{t("groups.code.label")}</label>
        <span className="join-row">
          <input
            id={codeId}
            className="text-input code-input"
            value={code}
            onChange={(event) => setCode(normalizeInviteCode(event.target.value))}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder={t("groups.code.placeholder", { count: INVITE_CODE_LENGTH })}
            aria-invalid={state.step === "code" && state.error ? true : undefined}
          />
          <button className="button button-outline" type="submit" disabled={state.step === "checking" || !code}>
            {state.step === "checking" ? t("auth.code.checking") : t("groups.code.check")}
          </button>
        </span>
      </div>
      {state.step === "code" && state.error ? <ActionError text={state.error} /> : null}
    </form>
  );
}

export function DeleteAccountCard({ auth }: { auth: AuthController }) {
  const { t } = useLanguage();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="surface-card" aria-labelledby="delete-account-title" role="region">
      <p id="delete-account-title" className="kicker">{t("auth.delete.title")}</p>
      <p className="note">
        Löscht dein Konto und deine eigenen Körbe endgültig, auch in der App. Gemeinsame Körbe bleiben bei den
        anderen Mitgliedern. Dein Korb bleibt als Kopie in diesem Browser.
      </p>
      <button className="button button-text danger-text" type="button" onClick={() => setConfirming(true)}>
        <Trash2 size={16} aria-hidden="true" /> {t("auth.delete.open")}
      </button>
      {confirming ? <DeleteAccountDialog auth={auth} onClose={() => setConfirming(false)} /> : null}
    </div>
  );
}

function DeleteAccountDialog({ auth, onClose }: { auth: AuthController; onClose: () => void }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const [attempted, setAttempted] = useState(false);
  const pending = auth.state.pending === "delete";
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => opener?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby="delete-account-dialog-title"
      aria-describedby="delete-account-dialog-text"
      onClose={onClose}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      <h2 id="delete-account-dialog-title" className="display-title">{t("auth.delete.confirm")}</h2>
      <p id="delete-account-dialog-text">
        Dein Konto und deine eigenen Körbe werden gelöscht, auf der Website und in der App. Das lässt sich nicht rückgängig machen.
      </p>
      {attempted && !pending && auth.state.error ? <p className="form-error" role="alert">{localizeMessage(t, auth.state.error)}</p> : null}
      <div className="confirm-actions">
        <button className="button button-outline" type="button" autoFocus disabled={pending} onClick={() => ref.current?.close()}>{t("common.cancel")}</button>
        <button
          className="button button-primary"
          type="button"
          disabled={pending}
          onClick={async () => {
            setAttempted(true);
            if (await auth.deleteAccount()) ref.current?.close();
          }}
        >
          {pending ? t("basket.delete.loading") : t("basket.delete")}
        </button>
      </div>
    </dialog>
  );
}
