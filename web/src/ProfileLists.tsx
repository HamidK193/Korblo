import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ChevronRight, LogOut, Pencil, Plus, Share2, Trash2, UserPlus } from "lucide-react";
import {
  INVITE_CODE_LENGTH,
  KIND_LABELS,
  familyErrorText,
  groupsOf,
  normalizeInviteCode,
  type Household,
  type InvitePreview,
  type SharedList
} from "./cloudLists";
import { CreateGroupForm, InvitePanel, LeaveGroupDialog, ShareListDialog } from "./GroupSharing";
import { clearPendingInvite } from "./invite";
import { EditListDialog, NewListButton } from "./ListCreate";
import type { CloudBasket } from "./useCloudBasket";
import type { AuthController } from "./useAccount";
import { plural } from "./ui";

// Profil, angemeldet: eigene Listen, Familie & Gruppen (beitreten per Code) und Konto löschen.

// Liste öffnen (ganze Zeile), daneben Teilen (nur eigene Listen) und Bearbeiten.
function ListRow({ list, active, detail, onOpen, onShare, onEdit }: {
  list: SharedList;
  active: boolean;
  detail: string;
  onOpen: (listId: string) => void;
  onShare?: (list: SharedList) => void;
  onEdit: (list: SharedList) => void;
}) {
  return (
    <li className="list-row">
      <button className="settings-row" type="button" onClick={() => onOpen(list.id)} aria-current={active ? "true" : undefined}>
        <span className="settings-icon list-emoji" aria-hidden="true">{list.emoji || "🛒"}</span>
        <span className="settings-copy">
          <strong>{list.name}</strong>
          <span>{active ? "Gerade im Korb" : detail}</span>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      <span className="list-row-actions">
        {onShare ? (
          <button className="button button-soft list-share-button" type="button" onClick={() => onShare(list)} aria-label={`${list.name} mit anderen teilen`}>
            <Share2 size={15} aria-hidden="true" /> Teilen
          </button>
        ) : null}
        <button className="icon-button list-edit-button" type="button" onClick={() => onEdit(list)} aria-label={`${list.name} umbenennen oder löschen`} title="Umbenennen oder löschen">
          <Pencil size={16} aria-hidden="true" />
        </button>
      </span>
    </li>
  );
}

export function MyListsCard({ basket, displayName, onOpenList }: { basket: CloudBasket; displayName: string; onOpenList: (listId: string) => void }) {
  const { account } = basket;
  const [sharing, setSharing] = useState<SharedList | null>(null);
  const [created, setCreated] = useState("");
  const [editing, setEditing] = useState<SharedList | null>(null);
  const personal = account ? account.overview.lists.filter((list) => list.householdId === account.personalId) : [];
  const groups = account ? groupsOf(account.overview, account.personalId) : [];
  return (
    <div className="surface-card" aria-labelledby="my-lists-title" role="region">
      <p id="my-lists-title" className="kicker">Meine Listen</p>
      {!account ? (
        <p className="note">{basket.mode === "connecting" ? "Deine Listen werden geladen …" : basket.note || "Deine Listen sind gerade nicht erreichbar."}</p>
      ) : account.personalUnavailable ? (
        <p className="note">{basket.note}</p>
      ) : (
        <>
          {!personal.length ? <p className="note">Alle deine Listen sind gerade in Gruppen (siehe unten).</p> : null}
          <ul className="settings-list">
            {personal.map((list) => (
              <ListRow key={list.id} list={list} active={list.id === basket.activeList?.id} detail="Nur für dich" onOpen={onOpenList} onShare={setSharing} onEdit={setEditing} />
            ))}
          </ul>
          {created && personal.some((list) => list.name === created) ? <p className="login-sent" role="status">„{created}“ ist angelegt und im Korb geöffnet.</p> : null}
          <NewListButton basket={basket} className="button button-outline list-create" onCreated={setCreated} />
          <p className="note">
            Deine Listen sind auf allen Geräten dieselben, hier und in der Korblo-App. Mit „Teilen“ lädst du Familie oder
            Freunde ein, dann bearbeitet ihr die Liste gemeinsam.
          </p>
          {editing ? <EditListDialog basket={basket} list={editing} onClose={() => setEditing(null)} /> : null}
          {sharing ? (
            <ShareListDialog basket={basket} list={sharing} groups={groups} defaultDisplayName={displayName} onClose={() => setSharing(null)} />
          ) : null}
        </>
      )}
    </div>
  );
}

export function GroupsCard({ basket, userId, displayName, pendingInvite, onOpenList }: {
  basket: CloudBasket;
  userId: string;
  displayName: string;
  pendingInvite?: string | null;
  onOpenList: (listId: string) => void;
}) {
  const { account } = basket;
  // Offenes Einladungs-Panel je Gruppe, Formular „Gruppe gründen“, Rückfrage „Verlassen“.
  const [inviteFor, setInviteFor] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [leaving, setLeaving] = useState<Household | null>(null);
  const [editing, setEditing] = useState<SharedList | null>(null);
  if (!account) return null;
  const groups = groupsOf(account.overview, account.personalId);
  const personal = account.overview.lists.filter((list) => list.householdId === account.personalId);
  return (
    <div className="surface-card" aria-labelledby="groups-title" role="region">
      <p id="groups-title" className="kicker">Familie &amp; Gruppen</p>
      {groups.length ? (
        <div className="group-blocks">
          {groups.map((group) => {
            const members = account.overview.members.filter((member) => member.householdId === group.id);
            const others = members.filter((member) => member.userId !== userId).map((member) => member.displayName);
            const names = others.length ? `${others.join(", ")} und du` : "nur du";
            const lists = account.overview.lists.filter((list) => list.householdId === group.id);
            return (
              <div key={group.id} className="group-block">
                <div className="group-head">
                  <span className="settings-icon list-emoji" aria-hidden="true">{group.emoji || "🏠"}</span>
                  <span className="settings-copy">
                    <strong>{group.name}</strong>
                    <span>{KIND_LABELS[group.kind] ?? "Gruppe"} · {names}</span>
                  </span>
                </div>
                {lists.length ? (
                  <ul className="settings-list">
                    {lists.map((list) => (
                      <ListRow key={list.id} list={list} active={list.id === basket.activeList?.id} detail={`Gemeinsame Liste · ${plural(members.length, "Mitglied", "Mitglieder")}`} onOpen={onOpenList} onEdit={setEditing} />
                    ))}
                  </ul>
                ) : <p className="note">Diese Gruppe hat noch keine Liste. Teile eine eigene Liste mit ihr.</p>}
                <div className="group-actions">
                  <button
                    className="button button-soft"
                    type="button"
                    aria-expanded={inviteFor === group.id}
                    onClick={() => setInviteFor(inviteFor === group.id ? null : group.id)}
                  >
                    <UserPlus size={16} aria-hidden="true" /> Leute einladen
                  </button>
                  {personal.length ? <AddListToGroup basket={basket} group={group} lists={personal} /> : null}
                  <button className="button button-text" type="button" onClick={() => setLeaving(group)}>
                    <LogOut size={15} aria-hidden="true" /> Verlassen
                  </button>
                </div>
                {inviteFor === group.id ? <InvitePanel key={group.id} basket={basket} group={group} /> : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="note">Du bist noch in keiner Gruppe. Gründe eine für deine Familie, WG oder Freunde und lade sie ein, oder tritt mit einem Einladungscode bei.</p>
      )}
      {creating ? (
        <CreateGroupForm
          basket={basket}
          defaultDisplayName={displayName}
          onCreated={(groupId) => {
            setCreating(false);
            setInviteFor(groupId);
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <button className="button button-outline group-create" type="button" onClick={() => setCreating(true)}>
          <Plus size={17} aria-hidden="true" /> Gruppe gründen
        </button>
      )}
      <JoinGroupForm basket={basket} initialCode={pendingInvite ?? undefined} defaultDisplayName={displayName} />
      {editing ? <EditListDialog basket={basket} list={editing} onClose={() => setEditing(null)} /> : null}
      {leaving ? (
        <LeaveGroupDialog
          basket={basket}
          group={leaving}
          lastMember={account.overview.members.filter((member) => member.householdId === leaving.id && member.userId !== userId).length === 0}
          listCount={account.overview.lists.filter((list) => list.householdId === leaving.id).length}
          onClose={() => setLeaving(null)}
        />
      ) : null}
    </div>
  );
}

// Eigene Liste in diese Gruppe holen (Auswahl, falls mehrere).
function AddListToGroup({ basket, group, lists }: { basket: CloudBasket; group: Household; lists: SharedList[] }) {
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
        <Share2 size={15} aria-hidden="true" /> Liste teilen
      </button>
    );
  }
  return (
    <form className="add-list-form" onSubmit={add}>
      <label className="sr-only" htmlFor={selectId}>Eigene Liste für {group.name}</label>
      <select id={selectId} className="text-input" value={listId} onChange={(event) => setListId(event.target.value)}>
        {lists.map((list) => <option key={list.id} value={list.id}>{list.emoji} {list.name}</option>)}
      </select>
      <button className="button button-primary" type="submit" disabled={busy || !listId}>{busy ? "…" : "In die Gruppe"}</button>
      <button className="button button-text" type="button" disabled={busy} onClick={() => setOpen(false)}>Abbrechen</button>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </form>
  );
}

type JoinState =
  | { step: "code"; error?: string }
  | { step: "checking" }
  | { step: "confirm"; preview: InvitePreview; error?: string }
  | { step: "joining"; preview: InvitePreview }
  | { step: "done"; name: string };

function JoinGroupForm({ basket, initialCode, defaultDisplayName }: { basket: CloudBasket; initialCode?: string; defaultDisplayName: string }) {
  const [code, setCode] = useState(initialCode ?? "");
  const [name, setName] = useState(defaultDisplayName);
  const [state, setState] = useState<JoinState>({ step: "code" });
  const codeId = useId();
  const autoChecked = useRef(false);
  const confirmRef = useRef<HTMLFormElement>(null);
  const fromLink = Boolean(initialCode) && code === initialCode;

  // Über einen Einladungslink gekommen: Code gleich prüfen.
  useEffect(() => {
    if (!initialCode || autoChecked.current) return;
    autoChecked.current = true;
    setCode(initialCode);
    void checkCode(initialCode);
  }, [initialCode]);

  async function checkCode(value: string) {
    setState({ step: "checking" });
    try {
      const found = await basket.previewInvite(value);
      if (!found) clearPendingInvite();
      setState(found ? { step: "confirm", preview: found } : { step: "code", error: "Der Code ist ungültig oder abgelaufen." });
      if (found && value === initialCode) window.setTimeout(() => confirmRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    } catch (error) {
      setState({ step: "code", error: familyErrorText(error) });
    }
  }

  async function check(event: FormEvent) {
    event.preventDefault();
    if (code.length !== INVITE_CODE_LENGTH) {
      setState({ step: "code", error: `Der Code hat ${INVITE_CODE_LENGTH} Zeichen.` });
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
      setState({ step: "confirm", preview, error: "Gib einen Namen ein, unter dem dich die Gruppe sieht." });
      return;
    }
    setState({ step: "joining", preview });
    try {
      await basket.joinGroup(code, displayName);
      clearPendingInvite();
      setState({ step: "done", name: preview.name });
      setCode("");
    } catch (error) {
      setState({ step: "confirm", preview, error: familyErrorText(error) });
    }
  }

  if (state.step === "confirm" || state.step === "joining") {
    const { preview } = state;
    return (
      <form ref={confirmRef} className="join-form" onSubmit={join}>
        {fromLink ? <p className="kicker">Deine Einladung</p> : null}
        <p className="join-preview">
          <span aria-hidden="true">{preview.emoji}</span>
          <span><strong>{preview.name}</strong> · {KIND_LABELS[preview.kind] ?? "Gruppe"} · {plural(preview.memberCount, "Mitglied", "Mitglieder")}</span>
        </p>
        <label className="field">
          <span className="field-label">Dein Name in der Gruppe</span>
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
        <p id="join-name-hint" className="note">Den Namen sehen nur die Mitglieder dieser Gruppe.</p>
        {state.step === "confirm" && state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
        <div className="join-actions">
          <button className="button button-primary" type="submit" disabled={state.step === "joining" || !name.trim()}>
            {state.step === "joining" ? "Wird beigetreten …" : "Beitreten"}
          </button>
          <button className="button button-text" type="button" onClick={() => { clearPendingInvite(); setState({ step: "code" }); }} disabled={state.step === "joining"}>Abbrechen</button>
        </div>
      </form>
    );
  }

  return (
    <form className="join-form" onSubmit={check}>
      {state.step === "done" ? <p className="login-sent" role="status">Du bist jetzt in „{state.name}“. Die Listen der Gruppe findest du oben und im Korb.</p> : null}
      <div className="field">
        <label className="field-label" htmlFor={codeId}>Einladungscode</label>
        <span className="join-row">
          <input
            id={codeId}
            className="text-input code-input"
            value={code}
            onChange={(event) => setCode(normalizeInviteCode(event.target.value))}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder={`${INVITE_CODE_LENGTH} Zeichen`}
            aria-invalid={state.step === "code" && state.error ? true : undefined}
          />
          <button className="button button-outline" type="submit" disabled={state.step === "checking" || !code}>
            {state.step === "checking" ? "Wird geprüft …" : "Code prüfen"}
          </button>
        </span>
      </div>
      {state.step === "code" && state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
    </form>
  );
}

export function DeleteAccountCard({ auth }: { auth: AuthController }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="surface-card" aria-labelledby="delete-account-title" role="region">
      <p id="delete-account-title" className="kicker">Konto löschen</p>
      <p className="note">
        Löscht dein Konto und deine eigenen Listen endgültig, auch in der App. Aus Gruppen trittst du aus; deren Listen
        bleiben für die anderen Mitglieder. Dein Korb bleibt als Kopie in diesem Browser.
      </p>
      <button className="button button-text danger-text" type="button" onClick={() => setConfirming(true)}>
        <Trash2 size={16} aria-hidden="true" /> Konto löschen …
      </button>
      {confirming ? <DeleteAccountDialog auth={auth} onClose={() => setConfirming(false)} /> : null}
    </div>
  );
}

function DeleteAccountDialog({ auth, onClose }: { auth: AuthController; onClose: () => void }) {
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
      <h2 id="delete-account-dialog-title" className="display-title">Konto endgültig löschen?</h2>
      <p id="delete-account-dialog-text">
        Dein Konto und deine eigenen Listen werden gelöscht, auf der Website und in der App. Das lässt sich nicht rückgängig machen.
      </p>
      {attempted && !pending && auth.state.error ? <p className="form-error" role="alert">{auth.state.error}</p> : null}
      <div className="confirm-actions">
        <button className="button button-outline" type="button" autoFocus disabled={pending} onClick={() => ref.current?.close()}>Abbrechen</button>
        <button
          className="button button-primary"
          type="button"
          disabled={pending}
          onClick={async () => {
            setAttempted(true);
            if (await auth.deleteAccount()) ref.current?.close();
          }}
        >
          {pending ? "Wird gelöscht …" : "Endgültig löschen"}
        </button>
      </div>
    </dialog>
  );
}
