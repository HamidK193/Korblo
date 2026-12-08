import { useId, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { LIST_EMOJIS, LIST_NAME_MAX, LIST_NAME_SUGGESTIONS, familyErrorText, groupsOf } from "./cloudLists";
import { useModal } from "./GroupSharing";
import type { CloudBasket } from "./useCloudBasket";

// Neue Liste anlegen wie in der App (Name, Symbol), dazu: nur für mich oder für eine Gruppe.
// Die Liste liegt im Konto (App und Website) und wird danach im Korb geöffnet.

export function canCreateList(basket: CloudBasket) {
  const account = basket.account;
  if (!account) return false;
  return Boolean(account.personalId) || groupsOf(account.overview, account.personalId).length > 0;
}

export function NewListButton({ basket, className = "button button-soft", label = "Neue Liste", onCreated }: {
  basket: CloudBasket;
  className?: string;
  label?: string;
  onCreated?: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!canCreateList(basket)) return null;
  return (
    <>
      <button className={className} type="button" onClick={() => setOpen(true)}>
        <Plus size={16} aria-hidden="true" /> {label}
      </button>
      {open ? <NewListDialog basket={basket} onCreated={onCreated} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function NewListDialog({ basket, onCreated, onClose }: { basket: CloudBasket; onCreated?: (name: string) => void; onClose: () => void }) {
  const account = basket.account;
  const groups = account ? groupsOf(account.overview, account.personalId) : [];
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(LIST_EMOJIS[0]);
  const [target, setTarget] = useState(account?.personalId ?? groups[0]?.id ?? "");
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
