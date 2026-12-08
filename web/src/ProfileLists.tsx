import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ChevronRight, Trash2 } from "lucide-react";
import {
  INVITE_CODE_LENGTH,
  KIND_LABELS,
  familyErrorText,
  groupsOf,
  normalizeInviteCode,
  type InvitePreview,
  type SharedList
} from "./cloudLists";
import type { CloudBasket } from "./useCloudBasket";
import type { AuthController } from "./useAccount";
import { plural } from "./ui";

// Profil, angemeldet: eigene Listen, Familie & Gruppen (beitreten per Code) und Konto löschen.

function ListRow({ list, active, detail, onOpen }: { list: SharedList; active: boolean; detail: string; onOpen: (listId: string) => void }) {
  return (
    <li>
      <button className="settings-row" type="button" onClick={() => onOpen(list.id)} aria-current={active ? "true" : undefined}>
        <span className="settings-icon list-emoji" aria-hidden="true">{list.emoji || "🛒"}</span>
        <span className="settings-copy">
          <strong>{list.name}</strong>
          <span>{active ? "Gerade im Korb" : detail}</span>
        </span>
        <span className="row-action">Öffnen</span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </li>
  );
}

export function MyListsCard({ basket, onOpenList }: { basket: CloudBasket; onOpenList: (listId: string) => void }) {
  const { account } = basket;
  const personal = account ? account.overview.lists.filter((list) => list.householdId === account.personalId) : [];
  return (
    <div className="surface-card" aria-labelledby="my-lists-title" role="region">
      <p id="my-lists-title" className="kicker">Meine Listen</p>
      {!account ? (
        <p className="note">{basket.mode === "connecting" ? "Deine Listen werden geladen …" : basket.note || "Deine Listen sind gerade nicht erreichbar."}</p>
      ) : account.personalUnavailable ? (
        <p className="note">{basket.note}</p>
      ) : (
        <>
          <ul className="settings-list">
            {personal.map((list) => (
              <ListRow key={list.id} list={list} active={list.id === basket.activeList?.id} detail="In deinem Konto" onOpen={onOpenList} />
            ))}
          </ul>
          <p className="note">Deine Listen sind auf allen Geräten dieselben, hier und in der Korblo-App. Neue Listen legst du in der App an.</p>
        </>
      )}
    </div>
  );
}

export function GroupsCard({ basket, userId, onOpenList }: { basket: CloudBasket; userId: string; onOpenList: (listId: string) => void }) {
  const { account } = basket;
  if (!account) return null;
  const groups = groupsOf(account.overview, account.personalId);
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
                      <ListRow key={list.id} list={list} active={list.id === basket.activeList?.id} detail={`Gemeinsame Liste · ${plural(members.length, "Mitglied", "Mitglieder")}`} onOpen={onOpenList} />
                    ))}
                  </ul>
                ) : <p className="note">Diese Gruppe hat noch keine Liste.</p>}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="note">Du bist noch in keiner Gruppe. Mit einem Einladungscode aus der App trittst du einer Familie, WG oder Freundesgruppe bei.</p>
      )}
      <JoinGroupForm basket={basket} />
      <p className="note">Gruppen gründen, Einladungscodes erstellen und Gruppen verlassen geht in der App.</p>
    </div>
  );
}

type JoinState =
  | { step: "code"; error?: string }
  | { step: "checking" }
  | { step: "confirm"; preview: InvitePreview; error?: string }
  | { step: "joining"; preview: InvitePreview }
  | { step: "done"; name: string };

function JoinGroupForm({ basket }: { basket: CloudBasket }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [state, setState] = useState<JoinState>({ step: "code" });
  const codeId = useId();

  async function check(event: FormEvent) {
    event.preventDefault();
    if (code.length !== INVITE_CODE_LENGTH) {
      setState({ step: "code", error: `Der Code hat ${INVITE_CODE_LENGTH} Zeichen.` });
      return;
    }
    setState({ step: "checking" });
    try {
      const preview = await basket.previewInvite(code);
      setState(preview ? { step: "confirm", preview } : { step: "code", error: "Der Code ist ungültig oder abgelaufen." });
    } catch (error) {
      setState({ step: "code", error: familyErrorText(error) });
    }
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
      setState({ step: "done", name: preview.name });
      setCode("");
      setName("");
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
          <button className="button button-text" type="button" onClick={() => setState({ step: "code" })} disabled={state.step === "joining"}>Abbrechen</button>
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
