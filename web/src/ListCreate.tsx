import { useLanguage } from "./locales/LanguageProvider";
import { useId, useRef, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { LIST_EMOJIS, LIST_NAME_MAX, LIST_NAME_SUGGESTIONS, familyErrorText, groupListsFull, groupsOf, type Household, type SharedList } from "./cloudLists";
import { useModal } from "./GroupSharing";
import type { CloudBasket } from "./useCloudBasket";
import { ActionError, PlusLink } from "./PlusHint";

// Neue Liste anlegen wie in der App (Name, Symbol), dazu: nur für mich oder für eine Gruppe.
// Die Liste liegt im Konto (App und Website) und wird danach im Korb geöffnet.
// Bestehende Liste: umbenennen, Symbol ändern oder löschen (EditListDialog).

export function canCreateList(basket: CloudBasket) {
  const account = basket.account;
  if (!account) return false;
  return Boolean(account.personalId) || groupsOf(account.overview, account.personalId).length > 0;
}

export function NewListButton({ basket, className = "button button-soft", label, group, personalOnly, onCreated }: {
  basket: CloudBasket;
  className?: string;
  label?: string;
  group?: Household;
  personalOnly?: boolean;
  onCreated?: (list: SharedList) => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  if (!canCreateList(basket)) return null;
  const buttonLabel = label ?? t("basket.new");
  const personalId = basket.account?.personalId;
  if (personalOnly && !personalId) return null;
  const householdId = group?.id ?? (personalOnly ? personalId ?? undefined : undefined);
  const full = group ? groupListsFull(basket.limits?.[group.id]) : false;
  return (
    <>
      <button className={className} type="button" aria-label={group ? t("basket.new.inGroup", { action: buttonLabel, group: group.name }) : undefined} disabled={full} onClick={() => setOpen(true)}>
        <Plus size={16} aria-hidden="true" /> {buttonLabel}
      </button>
      {full ? <p className="note">{t("groups.baskets.limit")} <PlusLink /></p> : null}
      {open ? <NewListDialog basket={basket} title={buttonLabel} group={group} householdId={householdId} onCreated={onCreated} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function NewListDialog({ basket, title, group, householdId, onCreated, onClose }: {
  basket: CloudBasket;
  title: string;
  group?: Household;
  householdId?: string;
  onCreated?: (list: SharedList) => void;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const account = basket.account;
  const groups = account ? groupsOf(account.overview, account.personalId) : [];
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(LIST_EMOJIS[0]);
  const [targetChoice, setTargetChoice] = useState(account?.personalId ?? groups[0]?.id ?? "");
  const target = householdId ?? targetChoice;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const requestId = useRef<string | undefined>(undefined);
  const { ref, props } = useModal(onClose, busy);
  const nameId = useId();
  const targetId = useId();
  const used = new Set(account?.overview.lists.map((list) => list.name.toLowerCase()) ?? []);
  const suggestions = LIST_NAME_SUGGESTIONS.filter((entry) => !used.has(entry.toLowerCase()));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError(t("basket.name.required"));
      return;
    }
    if (!target || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      if (group && !requestId.current) requestId.current = crypto.randomUUID();
      const list = await basket.createList(clean, emoji, target, requestId.current);
      ref.current?.close();
      onCreated?.(list);
    } catch (failure) {
      setError(familyErrorText(failure));
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="confirm-dialog share-dialog" aria-labelledby="new-list-title" {...props}>
      <h2 id="new-list-title" className="display-title">{title}</h2>
      {group ? (
        <p className="field"><span className="field-label">{t("groups.group")}</span><strong>{group.name}</strong></p>
      ) : (
        <p>{t("basket.new.description")}</p>
      )}
      <form className="new-list-form" onSubmit={submit}>
        <div className="field">
          <label className="field-label" htmlFor={nameId}>{t("common.name")}</label>
          <input
            id={nameId}
            className="text-input"
            value={name}
            onChange={(event) => setName(event.target.value.slice(0, LIST_NAME_MAX))}
            placeholder={t("basket.name.placeholder")}
            maxLength={LIST_NAME_MAX}
            autoComplete="off"
            autoFocus
          />
          {!group && suggestions.length ? (
            <span className="name-suggestions">
              {suggestions.map((entry) => (
                <button key={entry} className="chip-button" type="button" onClick={() => setName(entry)}>{entry}</button>
              ))}
            </span>
          ) : null}
        </div>
        {!group ? <fieldset className="emoji-choices">
          <legend className="field-label">{t("basket.symbol")}</legend>
          {LIST_EMOJIS.map((entry) => (
            <label key={entry} className={entry === emoji ? "emoji-choice selected" : "emoji-choice"}>
              <input type="radio" name="list-emoji" value={entry} checked={entry === emoji} onChange={() => setEmoji(entry)} />
              <span aria-hidden="true">{entry}</span>
              <span className="sr-only">{t("basket.symbol.option", { emoji: entry })}</span>
            </label>
          ))}
        </fieldset> : null}
        {!householdId && groups.length ? (
          <div className="field">
            <label className="field-label" htmlFor={targetId}>{t("basket.forWhom")}</label>
            <select id={targetId} className="text-input" value={target} onChange={(event) => setTargetChoice(event.target.value)}>
              {account?.personalId ? <option value={account.personalId}>{t("basket.personal.only")}</option> : null}
              {groups.map((group) => <option key={group.id} value={group.id}>{group.emoji} {group.name} (gemeinsam)</option>)}
            </select>
          </div>
        ) : null}
        <ActionError text={error} />
        <div className="confirm-actions">
          <button className="button button-text" type="button" disabled={busy} onClick={() => ref.current?.close()}>{t("common.cancel")}</button>
          <button className="button button-primary" type="submit" disabled={busy || !name.trim()}>
            {busy ? t("basket.new.loading") : group ? t("basket.create") : t("basket.create.one")}
          </button>
        </div>
      </form>
    </dialog>
  );
}

// Liste umbenennen, Symbol ändern oder löschen. Gruppenlisten ändern sich für alle Mitglieder.
export function EditListDialog({ basket, list, onClose }: { basket: CloudBasket; list: SharedList; onClose: () => void }) {
  const { t } = useLanguage();
  const account = basket.account;
  const group = account?.overview.households.find((household) => household.id === list.householdId && household.id !== account.personalId);
  const personalCount = account ? account.overview.lists.filter((entry) => entry.householdId === account.personalId).length : 0;
  const lastPersonal = !group && personalCount <= 1;
  const [name, setName] = useState(list.name);
  const [emoji, setEmoji] = useState(LIST_EMOJIS.includes(list.emoji) ? list.emoji : list.emoji || LIST_EMOJIS[0]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { ref, props } = useModal(onClose, busy);
  const nameId = useId();
  const emojis = LIST_EMOJIS.includes(emoji) ? LIST_EMOJIS : [emoji, ...LIST_EMOJIS];

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      ref.current?.close();
    } catch (failure) {
      setError(familyErrorText(failure));
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError(t("basket.name.required"));
      return;
    }
    if (name.trim() === list.name && emoji === list.emoji) {
      ref.current?.close();
      return;
    }
    void run(() => basket.renameList(list.id, name, emoji));
  }

  if (confirmDelete) {
    return (
      <dialog ref={ref} className="confirm-dialog" aria-labelledby="delete-list-title" aria-describedby="delete-list-text" {...props}>
        <h2 id="delete-list-title" className="display-title">{t("basket.delete.confirm", { basket: list.name })}</h2>
        <p id="delete-list-text">
          {group
            ? t("basket.delete.confirm.group", { group: group.name })
            : t("basket.delete.confirm.local")}
          {" "}{t("common.irreversible")}
        </p>
        <ActionError text={error} />
        <div className="confirm-actions">
          <button className="button button-outline" type="button" autoFocus disabled={busy} onClick={() => setConfirmDelete(false)}>{t("common.back")}</button>
          <button className="button button-primary" type="button" disabled={busy} onClick={() => void run(() => basket.deleteList(list.id))}>
            {busy ? t("basket.delete.loading") : t("basket.delete")}
          </button>
        </div>
      </dialog>
    );
  }

  return (
    <dialog ref={ref} className="confirm-dialog share-dialog" aria-labelledby="edit-list-title" {...props}>
      <h2 id="edit-list-title" className="display-title">{t("basket.edit")}</h2>
      {group ? <p>{t("basket.edit.group", { group: group.name })}</p> : <p>{t("basket.edit.personal")}</p>}
      <form className="new-list-form" onSubmit={save}>
        <div className="field">
          <label className="field-label" htmlFor={nameId}>{t("common.name")}</label>
          <input id={nameId} className="text-input" value={name} onChange={(event) => setName(event.target.value.slice(0, LIST_NAME_MAX))} maxLength={LIST_NAME_MAX} autoComplete="off" />
        </div>
        <fieldset className="emoji-choices">
          <legend className="field-label">{t("basket.symbol")}</legend>
          {emojis.map((entry) => (
            <label key={entry} className={entry === emoji ? "emoji-choice selected" : "emoji-choice"}>
              <input type="radio" name="edit-list-emoji" value={entry} checked={entry === emoji} onChange={() => setEmoji(entry)} />
              <span aria-hidden="true">{entry}</span>
              <span className="sr-only">{t("basket.symbol.option", { emoji: entry })}</span>
            </label>
          ))}
        </fieldset>
        {lastPersonal ? <p className="note">{t("basket.edit.last")}</p> : null}
        <ActionError text={error} />
        <div className="confirm-actions edit-list-actions">
          {lastPersonal ? null : (
            <button className="button button-text danger-text" type="button" disabled={busy} onClick={() => { setError(""); setConfirmDelete(true); }}>
              <Trash2 size={16} aria-hidden="true" /> Korb löschen …
            </button>
          )}
          <button className="button button-text" type="button" disabled={busy} onClick={() => ref.current?.close()}>{t("common.cancel")}</button>
          <button className="button button-primary" type="submit" disabled={busy || !name.trim()}>{busy ? t("basket.save.loading") : t("common.save")}</button>
        </div>
      </form>
    </dialog>
  );
}
