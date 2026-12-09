import { useEffect, useState, type ReactNode } from "react";
import { BellRing, ChevronRight, CircleHelp, FileText, ListChecks, LogOut, MapPin, Moon, ShieldCheck, Scale, Sparkles, UserRound, Users } from "lucide-react";
import { APPLE_BROWSER_LOGIN_READY, accountInitial } from "./auth";
import { LoginPanel } from "./LoginPanel";
import { DeleteAccountCard } from "./ProfileLists";
import { ListsTab } from "./ListsPage";
import { GroupsTab, useMyInvites } from "./GroupsPage";
import { groupsOf } from "./cloudLists";
import { personalDisplayName } from "./cloudLists";
import { readPendingInvite } from "./invite";
import { THEME_OPTIONS, useTheme } from "./theme";
import { plural } from "./ui";
import type { CloudBasket } from "./useCloudBasket";
import { plusStatusText, type PlusStatus } from "./plus";
import { authPreviewMode, type AuthController } from "./useAccount";
import type { PriceAlerts } from "./priceAlerts";
import { AlertsTab } from "./PriceAlerts";
import { isPlausiblePostcode, postcodeHint } from "./stores";

const BASE = import.meta.env.BASE_URL;

type ProfileTab = "overview" | "lists" | "groups" | "alerts";
const TAB_HASH: Record<ProfileTab, string> = { overview: "profil", lists: "listen", groups: "gruppen", alerts: "alarme" };

function tabFromHash(hash: string): ProfileTab | undefined {
  return (Object.keys(TAB_HASH) as ProfileTab[]).find((tab) => `#${TAB_HASH[tab]}` === hash);
}

// PLZ-Feld mit eigenem Entwurf: Erst eine mögliche PLZ (oder ein leeres Feld) gilt, halbe Eingaben
// laden keine Märkte. Ändert sich die PLZ woanders (Standort-Panel), zieht das Feld nach.
function PostcodeField({ postcode, onPostcode }: { postcode: string; onPostcode: (value: string) => void }) {
  const [draft, setDraft] = useState(postcode);
  useEffect(() => setDraft(postcode), [postcode]);
  const hint = postcodeHint(draft);
  return (
    <label className="field">
      <span className="field-label">Postleitzahl</span>
      <input
        className="text-input"
        value={draft}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, 5);
          setDraft(digits);
          if (!digits || isPlausiblePostcode(digits)) onPostcode(digits);
        }}
        inputMode="numeric"
        autoComplete="postal-code"
        placeholder="5 Ziffern"
        maxLength={5}
        aria-invalid={hint ? true : undefined}
        aria-describedby={hint ? "profile-postcode-hint" : undefined}
      />
      {hint ? (
        <span id="profile-postcode-hint" className={draft.length === 5 ? "location-error" : "location-hint"} role={draft.length === 5 ? "alert" : undefined}>{hint}</span>
      ) : null}
    </label>
  );
}

// „Mein Profil“ wie der Profil-Tab der App, soweit es im Web Sinn ergibt.
export function ProfilePage({ auth, location, lists, alerts, plus, onOpenPlus }: {
  auth: AuthController;
  plus: PlusStatus;
  onOpenPlus: () => void;
  // Preisalarme (Profil → Alarme, #alarme); basicReference: Bezugsmenge eines Basics-Typs.
  alerts?: { controller: PriceAlerts; basicReference: (itemId: string) => string | undefined };
  lists?: { basket: CloudBasket; onOpenList: (listId: string) => void };
  location: {
    postcode: string;
    onPostcode: (value: string) => void;
    radiusKm: number;
    onRadius: (value: number) => void;
    radiusOptions: number[];
    placeLabel: string;
    status: string;
  };
}) {
  const { state } = auth;
  const signedIn = state.phase === "signed-in" && state.user;
  // Kurzer Hinweis nach dem Löschen des Kontos (danach ist man abgemeldet).
  const [deleted, setDeleted] = useState(false);
  useEffect(() => {
    if (signedIn) setDeleted(false);
  }, [signedIn]);
  // Über einen Einladungslink gekommen (bleibt bis zum Beitritt gemerkt, auch über die Anmeldung).
  const [pendingInvite] = useState(readPendingInvite);
  const displayName = signedIn ? personalDisplayName(state.user?.email) : "";
  // Tabs „Übersicht“, „Listen“ (#listen) und „Gruppen“ (#gruppen); ein Einladungslink öffnet gleich „Gruppen“.
  const [tab, setTab] = useState<ProfileTab>(() => (pendingInvite ? "groups" : tabFromHash(window.location.hash) ?? "overview"));
  // Links auf #alarme usw., während das Profil schon offen ist.
  useEffect(() => {
    const onHash = () => {
      const next = tabFromHash(window.location.hash);
      if (next) setTab(next);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const unreadAlerts = alerts?.controller.unread ?? 0;
  const showTabs = Boolean(signedIn && (lists || alerts));
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const myInvites = useMyInvites(signedIn && lists ? lists.basket : undefined);
  const account = lists?.basket.account;
  const groupCount = account ? groupsOf(account.overview, account.personalId).length : 0;
  const listCount = account?.overview.lists.length ?? 0;
  const chooseTab = (next: ProfileTab, groupId: string | null = null) => {
    setTab(next);
    setOpenGroup(groupId);
    try {
      const url = new URL(window.location.href);
      url.hash = TAB_HASH[next];
      window.history.replaceState(window.history.state, "", url);
    } catch {
      // nur Komfort
    }
  };
  const deleteAccount = async () => {
    const ok = await auth.deleteAccount();
    if (ok) setDeleted(true);
    return ok;
  };

  return (
    <section className="profile" aria-labelledby="profile-title">
      <div className="profile-head">
        <h1 id="profile-title" className="display-title">Mein Profil</h1>
        <p className="muted">Konto, Listen, Gruppen, Standort und Hilfe an einem Ort.</p>
      </div>
      {showTabs ? (
        <div className="profile-tabs" role="tablist" aria-label="Bereiche im Profil">
          <button role="tab" type="button" id="tab-overview" aria-controls="panel-overview" aria-selected={tab === "overview"} className={tab === "overview" ? "profile-tab active" : "profile-tab"} onClick={() => chooseTab("overview")}>
            <UserRound size={16} aria-hidden="true" /> Übersicht
          </button>
          {lists ? (
          <>
          <button role="tab" type="button" id="tab-lists" aria-controls="panel-lists" aria-selected={tab === "lists"} className={tab === "lists" ? "profile-tab active" : "profile-tab"} onClick={() => chooseTab("lists")}>
            <ListChecks size={16} aria-hidden="true" /> Listen
          </button>
          <button role="tab" type="button" id="tab-groups" aria-controls="panel-groups" aria-selected={tab === "groups"} className={tab === "groups" ? "profile-tab active" : "profile-tab"} onClick={() => chooseTab("groups")}>
            <Users size={16} aria-hidden="true" /> Gruppen
            {myInvites.invites.length ? <span className="tab-badge" aria-label={`${myInvites.invites.length} neue Einladungen`}>{myInvites.invites.length}</span> : null}
          </button>
          </>
          ) : null}
          {alerts ? (
            <button role="tab" type="button" id="tab-alerts" aria-controls="panel-alerts" aria-selected={tab === "alerts"} className={tab === "alerts" ? "profile-tab active" : "profile-tab"} onClick={() => chooseTab("alerts")}>
              <BellRing size={16} aria-hidden="true" /> Alarme
              {unreadAlerts ? <span className="tab-badge" aria-label={`${unreadAlerts} neue Treffer`}>{unreadAlerts}</span> : null}
            </button>
          ) : null}
        </div>
      ) : null}

      {signedIn && alerts && tab === "alerts" ? (
        <div id="panel-alerts" role="tabpanel" aria-labelledby="tab-alerts">
          <AlertsTab alerts={alerts.controller} plus={plus.active} basicReference={alerts.basicReference} />
        </div>
      ) : signedIn && lists && tab === "lists" ? (
        <div id="panel-lists" role="tabpanel" aria-labelledby="tab-lists">
          <ListsTab basket={lists.basket} displayName={displayName} onOpenList={lists.onOpenList} onOpenGroup={(id) => chooseTab("groups", id)} />
        </div>
      ) : signedIn && lists && tab === "groups" ? (
        <div id="panel-groups" role="tabpanel" aria-labelledby="tab-groups">
          <GroupsTab
            basket={lists.basket}
            userId={state.user!.id}
            displayName={displayName}
            pendingInvite={pendingInvite}
            myInvites={myInvites}
            onOpenList={lists.onOpenList}
            initialGroup={openGroup}
            key={openGroup ?? "all"}
          />
        </div>
      ) : (
      <div id="panel-overview" role={showTabs ? "tabpanel" : undefined} aria-labelledby={showTabs ? "tab-overview" : undefined}>

      <div className="profile-grid">
        <div className="profile-main">
        <div className="surface-card account-card">
          {signedIn ? (
            <>
              <div className="account-card-head">
                <span className="account-avatar large" aria-hidden="true">{accountInitial(state.user)}</span>
                <div>
                  <h2 className="display-title">Konto {plus.active ? <span className="plus-chip">Plus</span> : null}</h2>
                  <p className="muted">Angemeldet als <strong className="account-email">{state.user?.email}</strong></p>
                </div>
              </div>
              <p className="note">Mit diesem Konto meldest du dich auch in der Korblo-App an. Deine Listen sind auf allen Geräten dieselben.</p>
              <button className="button button-outline" type="button" disabled={state.pending === "sign-out"} onClick={() => void auth.signOut()}>
                <LogOut size={17} aria-hidden="true" /> {state.pending === "sign-out" ? "Wird abgemeldet …" : "Abmelden"}
              </button>
              <p className="note">Abmelden gilt nur für diesen Browser. In der App bleibst du angemeldet. Dein Korb bleibt als Kopie in diesem Browser.</p>
              {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
            </>
          ) : (
            <>
              <div className="account-card-head">
                <span className="account-avatar large outline" aria-hidden="true"><UserRound size={26} /></span>
                <div>
                  <h2 className="display-title">{state.phase === "code-sent" ? "Code eingeben" : "Anmelden oder registrieren"}</h2>
                  <p className="muted">Du nutzt Korblo gerade ohne Konto. Neu hier? Dein Konto entsteht bei der ersten Anmeldung.</p>
                </div>
              </div>
              {pendingInvite ? (
                <p className="login-sent invite-pending" role="status">Du wurdest in eine Korblo-Gruppe eingeladen. Melde dich an, dann kannst du beitreten.</p>
              ) : null}
              {deleted ? <p className="login-sent" role="status">Dein Konto wurde gelöscht. Dein Korb bleibt in diesem Browser.</p> : null}
              {state.phase !== "code-sent" ? (
                <p className="account-benefit">
                  Mit einem Konto hast du deine Listen auf allen Geräten, hier und in der Korblo-App, und kannst sie mit Familie
                  oder Freunden teilen. Preise vergleichen und den Korb nutzen geht auch ohne. Es ist dasselbe Konto wie in der App.
                </p>
              ) : null}
              {authPreviewMode ? (
                <p className="preview-note">Vorschau: Es wird keine E-Mail verschickt. Der Code ist 123456.</p>
              ) : null}
              <LoginPanel auth={auth} />
              <p className="note">
                Gespeichert werden deine E-Mail-Adresse ({APPLE_BROWSER_LOGIN_READY ? "bei Google oder Apple" : "bei Google"} die dort hinterlegte), ein internes Kennzeichen und deine Listen. Angemeldet bleibst du in diesem
                Browser, bis du dich abmeldest. Mehr dazu in der <a href={`${BASE}datenschutz/`}>Datenschutzerklärung</a>.
              </p>
            </>
          )}
        </div>
        <PlusCard plus={plus} signedIn={Boolean(signedIn)} onOpen={onOpenPlus} />
        {signedIn && lists ? (
          <>
            <button className="surface-card groups-teaser" type="button" onClick={() => chooseTab("lists")}>
              <span className="settings-icon" style={{ background: "var(--tint-peach)", color: "var(--accent-text)" }}><ListChecks size={18} aria-hidden="true" /></span>
              <span className="settings-copy">
                <strong>Meine Listen</strong>
                <span>{listCount ? `${plural(listCount, "Liste", "Listen")} · öffnen, umbenennen, teilen, löschen` : "Listen anlegen und verwalten"}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <button className="surface-card groups-teaser" type="button" onClick={() => chooseTab("groups")}>
              <span className="settings-icon" style={{ background: "var(--tint-lavender)", color: "var(--ink-lavender)" }}><Users size={18} aria-hidden="true" /></span>
              <span className="settings-copy">
                <strong>Familie &amp; Gruppen</strong>
                <span>
                  {myInvites.invites.length
                    ? `${plural(myInvites.invites.length, "neue Einladung", "neue Einladungen")} · `
                    : ""}
                  {groupCount ? plural(groupCount, "Gruppe", "Gruppen") : "Gemeinsame Listen mit Familie, WG oder Freunden"}
                </span>
              </span>
              {myInvites.invites.length ? <span className="tab-badge">{myInvites.invites.length}</span> : null}
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </>
        ) : null}
        {signedIn && alerts ? (
          <button className="surface-card groups-teaser" type="button" onClick={() => chooseTab("alerts")}>
            <span className="settings-icon" style={{ background: "var(--tint-sky)", color: "var(--ink-sky)" }}><BellRing size={18} aria-hidden="true" /></span>
            <span className="settings-copy">
              <strong>Preisalarme</strong>
              <span>
                {unreadAlerts ? `${plural(unreadAlerts, "neuer Treffer", "neue Treffer")} · ` : ""}
                {alerts.controller.alerts?.length
                  ? plural(alerts.controller.alerts.length, "Alarm", "Alarme")
                  : "Melden lassen, wenn ein Produkt günstiger wird"}
              </span>
            </span>
            {unreadAlerts ? <span className="tab-badge">{unreadAlerts}</span> : null}
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        ) : null}
        {signedIn ? <DeleteAccountCard auth={{ ...auth, deleteAccount }} /> : null}
        </div>

        <div className="profile-side">
          <div className="surface-card">
            <p className="kicker">Einkaufen</p>
            <div className="settings-row static">
              <span className="settings-icon" style={{ background: "var(--tint-peach)", color: "var(--accent-text)" }}><MapPin size={18} aria-hidden="true" /></span>
              <span className="settings-copy">
                <strong>Standort &amp; Umkreis</strong>
                <span>{location.status}</span>
              </span>
            </div>
            <div className="location-fields">
              <PostcodeField postcode={location.postcode} onPostcode={location.onPostcode} />
              <label className="field">
                <span className="field-label">Umkreis</span>
                <select className="text-input" value={location.radiusKm} onChange={(event) => location.onRadius(Number(event.target.value))}>
                  {location.radiusOptions.map((value) => <option key={value} value={value}>{value} km</option>)}
                </select>
              </label>
            </div>
            {location.placeLabel ? <p className="note">{location.placeLabel}</p> : null}
            <p className="note">Postleitzahl und Umkreis bleiben nur in diesem Browser gespeichert.</p>
          </div>

          <ThemeCard />

          <nav className="surface-card" aria-labelledby="profile-about">
            <p id="profile-about" className="kicker">Über Korblo</p>
            <ul className="settings-list">
              <SettingsLink href={`${BASE}support/`} icon={<CircleHelp size={18} aria-hidden="true" />} tint="var(--tint-sky)" ink="var(--ink-sky)" label="Hilfe & Kontakt" />
              <SettingsLink href="#datenquellen" icon={<ShieldCheck size={18} aria-hidden="true" />} tint="var(--tint-mint)" ink="var(--green)" label="Datenquellen & Lizenzen" />
              <SettingsLink href={`${BASE}impressum/`} icon={<FileText size={18} aria-hidden="true" />} tint="var(--tint-tile)" ink="var(--muted)" label="Impressum" />
              <SettingsLink href={`${BASE}datenschutz/`} icon={<Scale size={18} aria-hidden="true" />} tint="var(--tint-lavender)" ink="var(--ink-lavender)" label="Datenschutz" />
            </ul>
          </nav>
          <p className="note center">Die Preis-Rangliste ist nicht käuflich.</p>
        </div>
      </div>
      </div>
      )}
    </section>
  );
}

// Plus im Profil: Status (aktiv, bis wann) oder der Weg zum Upgrade mit Preis.
function PlusCard({ plus, signedIn, onOpen }: { plus: PlusStatus; signedIn: boolean; onOpen: () => void }) {
  return (
    <button className={plus.active ? "surface-card plus-card active" : "surface-card plus-card"} type="button" onClick={onOpen}>
      <span className="settings-icon plus-icon"><Sparkles size={18} aria-hidden="true" /></span>
      <span className="settings-copy">
        <strong>Korblo Plus {plus.active ? <span className="plus-chip">Aktiv</span> : null}</strong>
        <span>
          {plus.active
            ? plusStatusText(plus)
            : `${signedIn ? "Dein Tarif: kostenlos. " : ""}Werbefrei, Familie bis 6, unbegrenzte Preisalarme – ab 1,08 € im Monat.`}
        </span>
      </span>
      <span className="plus-card-action">{plus.active ? "Details" : "Upgrade ansehen"}</span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  );
}

// Hell, Dunkel oder wie das Gerät (nur in diesem Browser gespeichert).
function ThemeCard() {
  const theme = useTheme();
  return (
    <div className="surface-card">
      <p className="kicker" id="theme-title">Darstellung</p>
      <div className="settings-row static">
        <span className="settings-icon" style={{ background: "var(--tint-lavender)", color: "var(--ink-lavender)" }}><Moon size={18} aria-hidden="true" /></span>
        <span className="settings-copy">
          <strong>Hell oder dunkel</strong>
          <span>„Automatisch“ folgt der Einstellung deines Geräts.</span>
        </span>
      </div>
      <div className="segmented" role="radiogroup" aria-labelledby="theme-title">
        {THEME_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={theme.choice === option.value}
            className={theme.choice === option.value ? "active" : undefined}
            onClick={() => theme.setChoice(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SettingsLink({ href, icon, tint, ink, label }: { href: string; icon: ReactNode; tint: string; ink: string; label: string }) {
  return (
    <li>
      <a className="settings-row" href={href}>
        <span className="settings-icon" style={{ background: tint, color: ink }}>{icon}</span>
        <span className="settings-copy"><strong>{label}</strong></span>
        <ChevronRight size={18} aria-hidden="true" />
      </a>
    </li>
  );
}
