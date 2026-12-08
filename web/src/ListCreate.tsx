import { useId, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { LIST_EMOJIS, LIST_NAME_MAX, LIST_NAME_SUGGESTIONS, familyErrorText, groupsOf, type SharedList } from "./cloudLists";
import { useModal } from "./GroupSharing";
import type { CloudBasket } from "./useCloudBasket";

// Neue Liste anlegen wie in der App (Name, Symbol), dazu: nur für mich oder für eine Gruppe.
// Die Liste liegt im Konto (App und Website) und wird danach im Korb geöffnet.
// Bestehende Liste: umbenennen, Symbol ändern oder löschen (EditListDialog).

export function canCreateList(basket: CloudBasket) {
  const account = basket.account;
  if (!account) return false;
  return Boolean(account.personalId) || groupsOf(account.overview, account.personalId).length > 0;
}

export function NewListButton({ basket, className = "button button-soft", label = "Neue Liste", householdId, onCreated }: {
  basket: CloudBasket;
  className?: string;
  label?: string;
  // Vorauswahl „Für wen?“ (z. B. die geöffnete Gruppe); sonst die eigenen Listen.
  householdId?: string;
  onCreated?: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!canCreateList(basket)) return null;
  return (
    <>
      <button className={className} type="button" onClick={() => setOpen(true)}>
        <Plus size={16} aria-hidden="true" /> {label}
      </button>
      {open ? <NewListDialog basket={basket} householdId={householdId} onCreated={onCreated} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function NewListDialog({ basket, householdId, onCreated, onClose }: { basket: CloudBasket; householdId?: string; onCreated?: (name: string) => void; onClose: () => void }) {
  const account = basket.account;
  const groups = account ? groupsOf(account.overview, account.personalId) : [];
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(LIST_EMOJIS[0]);
  const [target, setTarget] = useState(householdId ?? account?.personalId ?? groups[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { ref, props } = useModal(onClose, busy);
  const nameId = useId();
  const targetId = useId();
  const used = new Set(account?.overview.lists.map((list) => list.name.toLowerCase()) ?? []);
  const suggestions = LIST_NAME_SUGGESTIONS.filter((entry) => !used.has(entry.toLowerCase()));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError("Gib der Liste einen Namen.");
      return;
    }
    if (!target) return;
    setBusy(true);
    setError("");
    try {
      await basket.createList(clean, emoji, target);
      onCreated?.(clean);
      ref.current?.close();
    } catch (failure) {
      setError(familyErrorText(failure));
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="confirm-dialog share-dialog" aria-labelledby="new-list-title" {...props}>
      <h2 id="new-list-title" className="display-title">Neue Liste</h2>
      <p>Die Liste liegt in deinem Konto, hier und in der Korblo-App, und wird gleich im Korb geöffnet.</p>
      <form className="new-list-form" onSubmit={submit}>
        <div className="field">
          <label className="field-label" htmlFor={nameId}>Name</label>
          <input
            id={nameId}
            className="text-input"
            value={name}
            onChange={(event) => setName(event.target.value.slice(0, LIST_NAME_MAX))}
            placeholder="z. B. Wocheneinkauf"
            maxLength={LIST_NAME_MAX}
            autoComplete="off"
            autoFocus
          />
          {suggestions.length ? (
            <span className="name-suggestions">
              {suggestions.map((entry) => (
                <button key={entry} className="chip-button" type="button" onClick={() => setName(entry)}>{entry}</button>
              ))}
            </span>
          ) : null}
        </div>
        <fieldset className="emoji-choices">
          <legend className="field-label">Symbol</legend>
          {LIST_EMOJIS.map((entry) => (
            <label key={entry} className={entry === emoji ? "emoji-choice selected" : "emoji-choice"}>
              <input type="radio" name="list-emoji" value={entry} checked={entry === emoji} onChange={() => setEmoji(entry)} />
              <span aria-hidden="true">{entry}</span>
              <span className="sr-only">Symbol {entry}</span>
            </label>
          ))}
        </fieldset>
        {groups.length ? (
          <div className="field">
            <label className="field-label" htmlFor={targetId}>Für wen?</label>
            <select id={targetId} className="text-input" value={target} onChange={(event) => setTarget(event.target.value)}>
              {account?.personalId ? <option value={account.personalId}>Nur für mich</option> : null}
              {groups.map((group) => <option key={group.id} value={group.id}>{group.emoji} {group.name} (gemeinsam)</option>)}
            </select>
          </div>
        ) : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="confirm-actions">
          <button className="button button-text" type="button" disabled={busy} onClick={() => ref.current?.close()}>Abbrechen</button>
          <button className="button button-primary" type="submit" disabled={busy || !name.trim()}>{busy ? "Wird angelegt …" : "Liste anlegen"}</button>
        </div>
      </form>
    </dialog>
  );
}

// Liste umbenennen, Symbol ändern oder löschen. Gruppenlisten ändern sich für alle Mitglieder.
export function EditListDialog({ basket, list, onClose }: { basket: CloudBasket; list: SharedList; onClose: () => void }) {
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
      setError("Gib der Liste einen Namen.");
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
        <h2 id="delete-list-title" className="display-title">„{list.name}“ löschen?</h2>
        <p id="delete-list-text">
          {group
            ? `Die Liste und ihre Artikel werden für alle in „${group.name}“ gelöscht, auf der Website und in der App.`
            : "Die Liste und ihre Artikel werden aus deinem Konto gelöscht, auf der Website und in der App."}
          {" "}Das lässt sich nicht rückgängig machen.
        </p>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="confirm-actions">
          <button className="button button-outline" type="button" autoFocus disabled={busy} onClick={() => setConfirmDelete(false)}>Zurück</button>
          <button className="button button-primary" type="button" disabled={busy} onClick={() => void run(() => basket.deleteList(list.id))}>
            {busy ? "Wird gelöscht …" : "Endgültig löschen"}
          </button>
        </div>
      </dialog>
    );
  }

  return (
    <dialog ref={ref} className="confirm-dialog share-dialog" aria-labelledby="edit-list-title" {...props}>
      <h2 id="edit-list-title" className="display-title">Liste bearbeiten</h2>
      {group ? <p>Gemeinsame Liste in „{group.name}“: Änderungen sehen alle Mitglieder.</p> : <p>Änderungen gelten auch in der Korblo-App.</p>}
      <form className="new-list-form" onSubmit={save}>
        <div className="field">
          <label className="field-label" htmlFor={nameId}>Name</label>
          <input id={nameId} className="text-input" value={name} onChange={(event) => setName(event.target.value.slice(0, LIST_NAME_MAX))} maxLength={LIST_NAME_MAX} autoComplete="off" />
        </div>
        <fieldset className="emoji-choices">
          <legend className="field-label">Symbol</legend>
          {emojis.map((entry) => (
            <label key={entry} className={entry === emoji ? "emoji-choice selected" : "emoji-choice"}>
              <input type="radio" name="edit-list-emoji" value={entry} checked={entry === emoji} onChange={() => setEmoji(entry)} />
              <span aria-hidden="true">{entry}</span>
              <span className="sr-only">Symbol {entry}</span>
            </label>
          ))}
        </fieldset>
        {lastPersonal ? <p className="note">Deine letzte eigene Liste lässt sich nicht löschen, nur umbenennen.</p> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="confirm-actions edit-list-actions">
          {lastPersonal ? null : (
            <button className="button button-text danger-text" type="button" disabled={busy} onClick={() => { setError(""); setConfirmDelete(true); }}>
              <Trash2 size={16} aria-hidden="true" /> Liste löschen …
            </button>
          )}
          <button className="button button-text" type="button" disabled={busy} onClick={() => ref.current?.close()}>Abbrechen</button>
          <button className="button button-primary" type="submit" disabled={busy || !name.trim()}>{busy ? "Wird gespeichert …" : "Speichern"}</button>
        </div>
      </form>
    </dialog>
  );
}
