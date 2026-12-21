import { useLanguage } from "./locales/LanguageProvider";
import { localizeMessage, numberMessage, type Translate } from "./locales/messages";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { ArrowLeft, ChevronRight, Crown, LogOut, Mail, Plus, UserPlus, X } from "lucide-react";
import {
  GROUP_MAX_MEMBERS,
  READ_ONLY_LIST_TEXT,
  familyErrorText,
  groupIsFull,
  groupListsFull,
  groupsOf,
  isMissingFunctionError,
  isReadOnlyList,
  type HouseholdLimit,
  type Household,
  type ReceivedInvite,
  type SentInvite,
  type SharedList
} from "./cloudLists";
import { CreateGroupForm, InvitePanel, LeaveGroupDialog } from "./GroupSharing";
import { inviteLink, inviteMessage } from "./invite";
import { EditListDialog, NewListButton } from "./ListCreate";
import { countDetail, useListCounts } from "./ListsPage";
import { AddListToGroup, JoinGroupForm, ListRow } from "./ProfileLists";
import type { CloudBasket } from "./useCloudBasket";
import { ActionError, PlusLink } from "./PlusHint";

// Profil → Gruppen: Einladungen an mich, meine Gruppen als Karten, eine Gruppe mit Mitgliedern,
// Listen (mit Artikelzahl), Einladen (Link, Code, E-Mail) und offenen Einladungen.

export type MyInvites = {
  invites: ReceivedInvite[];
  // Server kennt Adress-Einladungen noch nicht (Migration fehlt) oder ist nicht erreichbar.
  unavailable: boolean;
  reload: () => Promise<void>;
};

export function useMyInvites(basket: CloudBasket | undefined): MyInvites {
  const api = basket?.groupApi ?? null;
  const [invites, setInvites] = useState<ReceivedInvite[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const reload = useCallback(async () => {
    if (!api) {
      setInvites([]);
      return;
    }
    try {
      setInvites(await api.loadMyInvites());
      setUnavailable(false);
    } catch (error) {
      setUnavailable(true);
      if (!isMissingFunctionError(error)) setInvites([]);
    }
  }, [api]);
  useEffect(() => {
    void reload();
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reload]);
  return { invites, unavailable, reload };
}

function groupCapacity(t: Translate, limit: HouseholdLimit) {
  return limit.plus || limit.memberLimit >= GROUP_MAX_MEMBERS
    ? t("groups.members.capacity", { count: limit.members, limit: limit.memberLimit })
    : t("groups.members.capacity.plus", { count: limit.members, limit: limit.memberLimit, max: GROUP_MAX_MEMBERS });
}

function daysLeft(t: Translate, iso: string) {
  const days = Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000);
  return days <= 1 ? t("groups.invite.expires.today") : t("groups.invite.expires.days", { days });
}

function initials(name: string) {
  return name.trim().charAt(0).toUpperCase() || "?";
}

export function GroupsTab({ basket, userId, displayName, myInvites, onOpenList, initialGroup }: {
  basket: CloudBasket;
  userId: string;
  displayName: string;
  myInvites: MyInvites;
  onOpenList: (listId: string) => void;
  // Gleich diese Gruppe öffnen (z. B. aus Profil → Listen).
  initialGroup?: string | null;
}) {
  const { t } = useLanguage();
  const { account } = basket;
  const [selected, setSelected] = useState<string | null>(initialGroup ?? null);
  const [creating, setCreating] = useState(false);
  if (!account) {
    return <div className="surface-card"><p className="note">{basket.mode === "connecting" ? t("groups.loading") : localizeMessage(t, basket.note) || t("groups.unavailable")}</p></div>;
  }
  const groups = groupsOf(account.overview, account.personalId);
  const group = selected ? groups.find((entry) => entry.id === selected) : undefined;

  if (group) {
    return <GroupDetail basket={basket} group={group} userId={userId} onBack={() => setSelected(null)} onOpenList={onOpenList} />;
  }
  if (selected && selected === initialGroup) {
    return (
      <div className="surface-card">
        <p className="note" role="status">{t("groups.failed")}</p>
        <div className="group-actions">
          <button className="button button-outline" type="button" onClick={() => void basket.refreshOverview()}>{t("common.retry")}</button>
          <button className="button button-text" type="button" onClick={() => setSelected(null)}>{t("groups.all")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="groups-tab">
      <ReceivedInvitesCard basket={basket} myInvites={myInvites} displayName={displayName} onJoined={(id) => setSelected(id)} />

      <div className="surface-card" role="region" aria-labelledby="my-groups-title">
        <p id="my-groups-title" className="kicker">{t("groups.list")}</p>
        {groups.length ? (
          <ul className="group-cards">
            {groups.map((entry) => {
              const members = account.overview.members.filter((member) => member.householdId === entry.id);
              const others = members.filter((member) => member.userId !== userId).map((member) => member.displayName);
              const lists = account.overview.lists.filter((list) => list.householdId === entry.id);
              const limit = basket.limits?.[entry.id];
              return (
                <li key={entry.id}>
                  <button className="group-card" type="button" onClick={() => setSelected(entry.id)}>
                    <span className="group-card-emoji" aria-hidden="true">{entry.emoji || "🏠"}</span>
                    <span className="group-card-copy">
                      <strong>{entry.name}</strong>
                      <span>{t(`groups.kind.${entry.kind}`)} · {limit ? groupCapacity(t, limit) : numberMessage(t, "groups.members.one", "groups.members.other", members.length)} · {numberMessage(t, "basket.count.one", "basket.count.other", lists.length)}</span>
                      <span className="group-card-people">
                        <span className="avatar-stack" aria-hidden="true">
                          {members.slice(0, 5).map((member) => (
                            <span key={member.userId} className={member.userId === userId ? "mini-avatar me" : "mini-avatar"}>{initials(member.displayName)}</span>
                          ))}
                        </span>
                        {others.length ? t("groups.member.andYou", { names: others.join(", ") }) : t("groups.member.onlyYou")}
                      </span>
                    </span>
                    <ChevronRight size={20} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="note">{t("groups.empty")}</p>
        )}
        {creating ? (
          <CreateGroupForm
            basket={basket}
            defaultDisplayName={displayName}
            onCreated={(id) => {
              setCreating(false);
              setSelected(id);
            }}
            onCancel={() => setCreating(false)}
          />
        ) : (
          <button className="button button-outline group-create" type="button" onClick={() => setCreating(true)}>
            <Plus size={17} aria-hidden="true" /> {t("groups.create")}
          </button>
        )}
      </div>

      <div className="surface-card" role="region" aria-labelledby="join-code-title">
        <p id="join-code-title" className="kicker">{t("groups.code.enter")}</p>
        <p className="note">{t("groups.code.hint")}</p>
        <JoinGroupForm basket={basket} defaultDisplayName={displayName} />
      </div>
    </div>
  );
}

function ReceivedInvitesCard({ basket, myInvites, displayName, onJoined }: {
  basket: CloudBasket;
  myInvites: MyInvites;
  displayName: string;
  onJoined: (householdId: string) => void;
}) {
  const { t } = useLanguage();
  const { invites } = myInvites;
  if (!invites.length) return null;
  return (
    <div className="surface-card invites-card" role="region" aria-labelledby="received-invites-title">
      <p id="received-invites-title" className="kicker">{t("groups.invites")}</p>
      <ul className="received-invites">
        {invites.map((invite) => (
          <ReceivedInviteRow key={invite.code} basket={basket} invite={invite} displayName={displayName} onDone={myInvites.reload} onJoined={onJoined} />
        ))}
      </ul>
    </div>
  );
}

function ReceivedInviteRow({ basket, invite, displayName, onDone, onJoined }: {
  basket: CloudBasket;
  invite: ReceivedInvite;
  displayName: string;
  onDone: () => Promise<void>;
  onJoined: (householdId: string) => void;
}) {
  const { t } = useLanguage();
  const [joining, setJoining] = useState(false);
  const [name, setName] = useState(displayName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nameId = useId();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await onDone();
    } catch (failure) {
      setError(familyErrorText(failure));
      setBusy(false);
    }
  }

  function join(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError(t("groups.member.enterName"));
      return;
    }
    void run(async () => {
      const id = await basket.joinGroup(invite.code, name.trim());
      onJoined(id);
    });
  }

  return (
    <li className="received-invite">
      <div className="received-invite-head">
        <span className="group-card-emoji" aria-hidden="true">{invite.emoji || "🏠"}</span>
        <span className="group-card-copy">
          <strong>{invite.name}</strong>
          <span>{t(`groups.kind.${invite.kind}`)} · {numberMessage(t, "groups.members.one", "groups.members.other", invite.memberCount)}</span>
          <span>{invite.invitedBy ? `${t("groups.invite.from", { name: invite.invitedBy })} · ` : ""}{daysLeft(t, invite.expiresAt)}</span>
        </span>
      </div>
      {joining ? (
        <form className="received-invite-join" onSubmit={join}>
          <label className="field">
            <span className="field-label" id={nameId}>{t("groups.member.name")}</span>
            <input className="text-input" aria-labelledby={nameId} value={name} onChange={(event) => setName(event.target.value.slice(0, 30))} maxLength={30} autoFocus />
          </label>
          <div className="join-actions">
            <button className="button button-primary" type="submit" disabled={busy || !name.trim()}>{busy ? t("groups.join.loading") : t("groups.join")}</button>
            <button className="button button-text" type="button" disabled={busy} onClick={() => setJoining(false)}>{t("common.cancel")}</button>
          </div>
        </form>
      ) : (
        <div className="join-actions">
          <button className="button button-primary" type="button" disabled={busy} onClick={() => setJoining(true)}>{t("groups.invite.accept")}</button>
          <button className="button button-text" type="button" disabled={busy} onClick={() => void run(() => basket.groupApi?.declineInvite(invite.code) ?? Promise.resolve())}>
            {t("groups.invite.decline")}
          </button>
        </div>
      )}
      <ActionError text={error} />
    </li>
  );
}

function GroupDetail({ basket, group, userId, onBack, onOpenList }: {
  basket: CloudBasket;
  group: Household;
  userId: string;
  onBack: () => void;
  onOpenList: (listId: string) => void;
}) {
  const { t } = useLanguage();
  const account = basket.account!;
  const members = account.overview.members.filter((member) => member.householdId === group.id);
  const lists = account.overview.lists.filter((list) => list.householdId === group.id);
  const personal = account.overview.lists.filter((list) => list.householdId === account.personalId);
  const counts = useListCounts(basket, lists);
  const [editing, setEditing] = useState<SharedList | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [showLink, setShowLink] = useState(false);
  // Plus-Grenzen (unbekannt: alles wie bisher, der Server prüft trotzdem).
  const limit = basket.limits?.[group.id];
  const freeLimit = limit && !limit.plus ? limit : undefined;
  const full = groupIsFull(limit);

  const me = members.find((member) => member.userId === userId);
  return (
    <div className="groups-tab">
      <div className="surface-card group-detail-head">
        <button className="button button-text group-back" type="button" onClick={onBack}>
          <ArrowLeft size={17} aria-hidden="true" /> {t("groups.all")}
        </button>
        <div className="group-detail-title">
          <span className="group-card-emoji large" aria-hidden="true">{group.emoji || "🏠"}</span>
          <div>
            <h2 className="display-title">{group.name}</h2>
            <p className="muted">{t(`groups.kind.${group.kind}`)} · {limit ? groupCapacity(t, limit) : t("groups.members.capacity", { count: members.length, limit: GROUP_MAX_MEMBERS })}</p>
          </div>
        </div>
      </div>

      <div className="group-detail-grid">
        <div className="surface-card" role="region" aria-labelledby="group-lists-title">
          <p id="group-lists-title" className="kicker">{t("basket.shared")}</p>
          {lists.length ? (
            <ul className="settings-list">
              {lists.map((list) => {
                const detail = isReadOnlyList(list, basket.limits) ? localizeMessage(t, READ_ONLY_LIST_TEXT) : countDetail(counts[list.id], t("basket.group"), t);
                return <ListRow key={list.id} list={list} active={list.id === basket.activeList?.id} detail={detail} onOpen={onOpenList} onEdit={setEditing} />;
              })}
            </ul>
          ) : <p className="note">{t("groups.baskets.empty.detail")}</p>}
          <div className="managed-group-actions">
            <NewListButton basket={basket} group={group} label={t("basket.new.shared")} onCreated={(list) => onOpenList(list.id)} />
            {personal.length && !groupListsFull(limit) ? <AddListToGroup basket={basket} group={group} lists={personal} /> : null}
          </div>
        </div>

        <div className="surface-card" role="region" aria-labelledby="group-members-title">
          <p id="group-members-title" className="kicker">{t("groups.members")}</p>
          <ul className="member-list">
            {members.map((member) => (
              <li key={member.userId} className="member-row">
                <span className={member.userId === userId ? "mini-avatar large me" : "mini-avatar large"} aria-hidden="true">{initials(member.displayName)}</span>
                <span className="member-name">
                  <strong>{member.userId === userId ? t("groups.member.you", { name: member.displayName }) : member.displayName}</strong>
                  {member.role === "admin" ? <span className="member-role"><Crown size={12} aria-hidden="true" /> {t("groups.member.role")}</span> : null}
                </span>
              </li>
            ))}
          </ul>
          <button className="button button-text danger-text" type="button" onClick={() => setLeaving(true)}>
            <LogOut size={15} aria-hidden="true" /> {t("groups.leave")}
          </button>
          {me ? null : <p className="note">{t("groups.member.missing")}</p>}
        </div>
      </div>

      <div className="surface-card" role="region" aria-labelledby="group-invite-title">
        <p id="group-invite-title" className="kicker">{t("groups.invite.people")}</p>
        {full ? (
          freeLimit ? (
            <p className="note">{t("groups.full.free", { max: GROUP_MAX_MEMBERS })} <PlusLink /></p>
          ) : (
            <p className="note">{t("groups.full.max", { max: GROUP_MAX_MEMBERS })}</p>
          )
        ) : (
          <>
            {showLink ? (
              <InvitePanel basket={basket} group={group} />
            ) : (
              <button className="button button-soft group-link-button" type="button" onClick={() => setShowLink(true)}>
                <UserPlus size={16} aria-hidden="true" /> {t("groups.invite")}
              </button>
            )}
            <EmailInviteForm basket={basket} group={group} />
          </>
        )}
      </div>

      {editing ? <EditListDialog basket={basket} list={editing} onClose={() => setEditing(null)} /> : null}
      {leaving ? (
        <LeaveGroupDialog
          basket={basket}
          group={group}
          lastMember={members.filter((member) => member.userId !== userId).length === 0}
          listCount={lists.length}
          onClose={() => {
            setLeaving(false);
            if (!basket.account?.overview.households.some((entry) => entry.id === group.id)) onBack();
          }}
        />
      ) : null}
    </div>
  );
}

// Per E-Mail einladen: die Person sieht die Einladung nach dem Anmelden unter Profil → Gruppen.
// Der Server verschickt keine Mail; „E-Mail schreiben“ öffnet das eigene Mailprogramm mit dem Link.
function EmailInviteForm({ basket, group }: { basket: CloudBasket; group: Household }) {
  const { t, language } = useLanguage();
  const api = basket.groupApi;
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ email: string; code: string } | null>(null);
  const [pending, setPending] = useState<SentInvite[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const emailId = useId();

  const reload = useCallback(async () => {
    if (!api) return;
    try {
      setPending(await api.loadGroupInvites(group.id));
    } catch (failure) {
      if (isMissingFunctionError(failure)) setUnavailable(true);
    }
  }, [api, group.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!api) return;
    const clean = email.trim().toLowerCase();
    if (!clean) return;
    setBusy(true);
    setError("");
    try {
      const code = await api.inviteByEmail(group.id, clean);
      setSent({ email: clean, code });
      setEmail("");
      await reload();
    } catch (failure) {
      setError(isMissingFunctionError(failure) ? t("groups.invite.emailUnavailable") : familyErrorText(failure));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(code: string) {
    if (!api) return;
    try {
      await api.revokeInvite(code);
      await reload();
    } catch (failure) {
      setError(familyErrorText(failure));
    }
  }

  if (unavailable) return null;
  const mailto = sent
    ? `mailto:${encodeURIComponent(sent.email)}?subject=${encodeURIComponent(t("groups.invite.subject", { group: group.name }))}&body=${encodeURIComponent(inviteMessage(group.name, sent.code, language))}`
    : "";
  return (
    <div className="email-invite">
      <form className="email-invite-form" onSubmit={submit}>
        <label className="field-label" htmlFor={emailId}>{t("auth.email")}</label>
        <span className="join-row">
          <input
            id={emailId}
            className="text-input"
            type="email"
            inputMode="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@beispiel.de"
          />
          <button className="button button-primary" type="submit" disabled={busy || !email.trim()}>
            <Mail size={16} aria-hidden="true" /> {busy ? "…" : t("groups.invite.action")}
          </button>
        </span>
      </form>
      <p className="note">{t("groups.invite.envelope")}</p>
      <ActionError text={error} />
      {sent ? (
        <p className="login-sent invite-sent" role="status">
          {t("groups.invite.sent", { email: sent.email })}{" "}
          <a href={mailto}>{t("groups.invite.sendMail")}</a>{" "}
          <span dir="ltr">({inviteLink(sent.code)})</span>
        </p>
      ) : null}
      {pending?.length ? (
        <div className="pending-invites">
          <p className="field-label">{t("groups.invite.pending")}</p>
          <ul>
            {pending.map((invite) => (
              <li key={invite.code}>
                <span className="pending-invite-copy">
                  <strong>{invite.email}</strong>
                  <span>{invite.invitedBy ? `${t("groups.invite.from", { name: invite.invitedBy })} · ` : ""}{daysLeft(t, invite.expiresAt)}</span>
                </span>
                <button className="icon-button" type="button" onClick={() => void revoke(invite.code)} aria-label={t("groups.invite.revoke.aria", { email: invite.email })} title={t("groups.invite.revoke")}>
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
