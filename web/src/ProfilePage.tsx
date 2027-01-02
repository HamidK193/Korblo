import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { StoreMapSection, type StoreMapData } from "./StoreMapSection";
import { ArrowLeft, BellRing, BookOpenText, ChevronRight, CircleHelp, Database, FileText, LogOut, MapPin, Moon, ReceiptText, Scale, Share2, ShoppingBasket, Sparkles, Store, UserRound, Users } from "lucide-react";
import { APPLE_BROWSER_LOGIN_READY, accountInitial } from "./auth";
import { LoginPanel } from "./LoginPanel";
import { DeleteAccountCard } from "./ProfileLists";
import { ListsTab } from "./ListsPage";
import { GroupsTab, useMyInvites } from "./GroupsPage";
import { groupsOf } from "./cloudLists";
import { personalDisplayName } from "./cloudLists";
import type { LinkInviteState } from "./useLinkInvite";
import { readShareIntent } from "./together";
import { THEME_OPTIONS, useTheme } from "./theme";
import { plural } from "./ui";
import type { CloudBasket } from "./useCloudBasket";
import { plusStatusText, type PlusStatus } from "./plus";
import { authPreviewMode, type AuthController } from "./useAccount";
import type { PriceAlerts } from "./priceAlerts";
import { AlertsTab } from "./PriceAlerts";
import { isPlausiblePostcode, postcodeHint } from "./stores";
import { chains, type ChainId } from "./chains";
import { recommendKorblo } from "./recommend";
import { isAllMarkets, type MarketSelection } from "./myMarkets";
import { MyMarkets } from "./MyMarkets";
import { ReceiptScanDialog } from "./ReceiptScanDialog";
import { ActionError } from "./PlusHint";
import "./korb-profil.css";

const BASE = import.meta.env.BASE_URL;

// Übersicht und Unterseiten. Standort und Meine Märkte haben keinen eigenen Anker (main.tsx kennt nur
// #profil, #listen, #gruppen, #alarme) und behalten #profil.
type ProfileTab = "overview" | "lists" | "groups" | "alerts" | "location" | "markets" | "legal";
const TAB_HASH: Record<ProfileTab, string> = { overview: "profil", lists: "listen", groups: "gruppen", alerts: "alarme", location: "profil", markets: "profil", legal: "profil" };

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

// Kopf der Unterseiten im Profil: Zurück, Titel, kurze Unterzeile (wie in den Apps).
export function SubpageHead({ title, subtitle, onBack, backLabel = "Zurück zum Profil", titleId = "profile-title" }: {
  title: string;
  subtitle?: ReactNode;
  onBack: () => void;
  backLabel?: string;
  titleId?: string;
}) {
  return (
    <div className="profile-subhead">
      <button className="round-button" type="button" onClick={onBack} aria-label={backLabel}>
        <ArrowLeft size={20} aria-hidden="true" />
      </button>
      <div className="profile-subhead-copy">
        <h1 id={titleId} className="display-title">{title}</h1>
        {subtitle ? <p className="muted">{subtitle}</p> : null}
      </div>
    </div>
  );
}

// Eine Zeile mit farbigem Symbol: Knopf (onClick) oder Link (href).
function ProfileRow({ icon, tint, ink, title, detail, badge, onClick, href, chevron = true }: {
  icon: ReactNode;
  tint: string;
  ink: string;
  title: string;
  detail?: ReactNode;
  badge?: number;
  onClick?: () => void;
  href?: string;
  chevron?: boolean;
}) {
  const inner = (
    <>
      <span className="settings-icon" style={{ background: tint, color: ink }}>{icon}</span>
      <span className="settings-copy">
        <strong>{title}</strong>
        {detail ? <span>{detail}</span> : null}
      </span>
      {badge ? <span className="tab-badge" aria-label={`${badge} neu`}>{badge}</span> : null}
      {chevron ? <ChevronRight size={18} aria-hidden="true" /> : null}
    </>
  );
  return (
    <li>
      {href ? (
        <a className="settings-row profile-row" href={href}>{inner}</a>
      ) : (
        <button className="settings-row profile-row" type="button" onClick={onClick}>{inner}</button>
      )}
    </li>
  );
}

// „Korblo weiterempfehlen“ wie in den Apps (Gruppe „Hilfe“, grünes Teilen-Zeichen). Ohne Teilen-Funktion des
// Browsers wird der Text kopiert; die Zeile meldet das kurz.
export function RecommendRow() {
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function recommend() {
    const result = await recommendKorblo();
    const text = result === "copied" ? "Text kopiert" : result === "failed" ? "Teilen hat nicht geklappt" : null;
    if (!text) return;
    setNote(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNote(null), 2500);
  }
  return (
    <ProfileRow icon={<Share2 size={18} aria-hidden="true" />} tint="var(--tint-mint)" ink="var(--green)"
      title="Korblo weiterempfehlen" detail={<span role="status" aria-live="polite">{note ?? "Link an Freunde und Familie"}</span>}
      chevron={false} onClick={() => void recommend()} />
  );
}

function RowGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <nav className="surface-card profile-group" aria-labelledby={id}>
      <h2 id={id} className="kicker">{title}</h2>
      <ul className="settings-list">{children}</ul>
    </nav>
  );
}

// „Profil“ wie der Profil-Tab der Apps (docs/APP_ABGLEICH.md, „Profil“): Kopf mit Konto, Karte „Korblo Plus“,
// danach Gruppen mit farbigen Symbolzeilen. Körbe, Gruppen, Mitteilungen, Standort und Meine Märkte als Unterseiten.
export function ProfilePage({ auth, location, lists, alerts, plus, onOpenPlus, markets, linkInvite }: {
  auth: AuthController;
  linkInvite: LinkInviteState;
  plus: PlusStatus;
  onOpenPlus: () => void;
  // Preisalarme (Profil → Mitteilungen, #alarme); basicReference: Bezugsmenge eines Basics-Typs.
  alerts?: { controller: PriceAlerts; basicReference: (itemId: string) => string | undefined };
  lists?: { basket: CloudBasket; onShowBasket: () => void; onBackToBasket?: () => void };
  // Meine Märkte (dieselbe Wahl wie im Filter); ohne diese Angabe fehlt die Zeile.
  markets?: { selection: MarketSelection; onChange: (next: Set<ChainId>) => void };
  location: {
    postcode: string;
    onPostcode: (value: string) => void;
    radiusKm: number;
    onRadius: (value: number) => void;
    radiusOptions: number[];
    placeLabel: string;
    status: string;
    map?: StoreMapData;
  };
}) {
  const { state } = auth;
  const signedIn = state.phase === "signed-in" && state.user;
  // Kurzer Hinweis nach dem Löschen des Kontos (danach ist man abgemeldet).
  const [deleted, setDeleted] = useState(false);
  useEffect(() => {
    if (signedIn) setDeleted(false);
  }, [signedIn]);
  // „Gemeinsam bearbeiten“ im Korb ohne Konto: nach der Anmeldung geht es dort weiter.
  const [shareIntent] = useState(() => readShareIntent());
  const displayName = signedIn ? personalDisplayName(state.user?.email) : "";
  // Ein Einladungslink öffnet die Gruppen. Ein bewusst geöffneter Korbmanager hat Vorrang.
  const [tab, setTab] = useState<ProfileTab>(() => {
    if (window.location.hash === "#anmelden") return "overview";
    const linkedTab = tabFromHash(window.location.hash);
    if ((linkInvite.waiting || linkInvite.error || linkInvite.groupId) && linkedTab !== "lists") return "groups";
    return linkedTab ?? "overview";
  });
  // Links auf #alarme usw., während das Profil schon offen ist.
  useEffect(() => {
    const onHash = () => {
      const next = tabFromHash(window.location.hash);
      if (next) setTab(next);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [scanning, setScanning] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const unreadAlerts = alerts?.controller.unread ?? 0;
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [groupsFromLists, setGroupsFromLists] = useState(false);
  const [listStatus, setListStatus] = useState<"opening" | "failed" | null>(null);
  const openingList = useRef(false);
  const myInvites = useMyInvites(signedIn && lists ? lists.basket : undefined);
  const account = lists?.basket.account;
  const groupCount = account ? groupsOf(account.overview, account.personalId).length : 0;
  const listCount = account?.overview.lists.length ?? 0;
  const chooseTab = (next: ProfileTab, groupId: string | null = null) => {
    setListStatus(null);
    setGroupsFromLists(next === "groups" && tab === "lists");
    setTab(next);
    setOpenGroup(groupId);
    try {
      const url = new URL(window.location.href);
      url.hash = TAB_HASH[next];
      window.history.replaceState(window.history.state, "", url);
    } catch {
      // nur Komfort
    }
    window.scrollTo({ top: 0 });
  };
  const back = () => chooseTab("overview");
  async function openList(listId: string | null) {
    if (!lists || openingList.current) return;
    openingList.current = true;
    setListStatus("opening");
    const opened = await lists.basket.selectList(listId);
    openingList.current = false;
    setListStatus(opened ? null : "failed");
    if (opened) lists.onShowBasket();
    else window.scrollTo({ top: 0 });
  }
  const listFeedback = listStatus === "opening" ? (
    <p className="note" role="status">Korb wird geöffnet …</p>
  ) : (
    <ActionError text={listStatus === "failed" ? "Der Korb konnte nicht geöffnet werden. Versuch es erneut." : ""} />
  );
  useEffect(() => {
    if (!linkInvite.groupId) return;
    chooseTab("groups", linkInvite.groupId);
    linkInvite.dismiss();
    // Nach erfolgreichem Beitritt genau einmal die zugehörige Gruppe öffnen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkInvite.groupId]);
  const deleteAccount = async () => {
    const ok = await auth.deleteAccount();
    if (ok) setDeleted(true);
    return ok;
  };
  const showAccount = useCallback(() => {
    accountRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    accountRef.current?.querySelector<HTMLElement>("button:not(:disabled), input")?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (window.location.hash === "#anmelden" && state.phase !== "loading") showAccount();
  }, [showAccount, state.phase]);

  const accountCard = (
    <div className="surface-card account-card" ref={accountRef}>
      {signedIn ? (
        <>
          <div className="account-card-head">
            <span className="account-avatar large" aria-hidden="true">{accountInitial(state.user)}</span>
            <div>
              <h2 className="display-title">{displayName || "Konto"} {plus.active ? <span className="plus-chip">Plus</span> : null}</h2>
              <p className="muted account-email">{state.user?.email}</p>
            </div>
          </div>
          <p className="note">Dasselbe Konto wie in der Korblo-App. Deine Körbe sind auf allen Geräten dieselben.</p>
          {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
        </>
      ) : (
        <>
          <div className="account-card-head">
            <span className="account-avatar large outline" aria-hidden="true"><UserRound size={26} /></span>
            <div>
              <h2 className="display-title">{state.phase === "code-sent" ? "Code eingeben" : "Anmelden oder registrieren"}</h2>
              <p className="muted">Ein Konto für Website und App. Neu hier? Es entsteht bei der ersten Anmeldung.</p>
            </div>
          </div>
          {tab === "groups" && linkInvite.waiting ? (
            <p className="login-sent invite-pending" role="status">Du wurdest in eine Korblo-Gruppe eingeladen. Nach der Anmeldung trittst du automatisch bei.</p>
          ) : tab === "groups" ? (
            <p className="login-sent" role="status">Melde dich an, um Gruppen zu öffnen und Einladungen zu nutzen.</p>
          ) : shareIntent ? (
            <p className="login-sent invite-pending" role="status">Melde dich an, dann kannst du deinen Korb gemeinsam bearbeiten.</p>
          ) : null}
          {deleted ? <p className="login-sent" role="status">Dein Konto wurde gelöscht. Dein Korb bleibt in diesem Browser.</p> : null}
          {state.phase !== "code-sent" ? (
            <p className="account-benefit">
              Mit Konto hast du deine Körbe auf allen Geräten und teilst sie mit Familie oder Freunden. Preise vergleichen geht auch ohne.
            </p>
          ) : null}
          {authPreviewMode ? (
            <p className="preview-note">Vorschau: Es wird keine E-Mail verschickt. Der Code ist 123456.</p>
          ) : null}
          <LoginPanel auth={auth} />
          <p className="note">
            Gespeichert werden deine E-Mail-Adresse ({APPLE_BROWSER_LOGIN_READY ? "bei Google oder Apple" : "bei Google"} die dort hinterlegte), ein internes Kennzeichen
            und deine Körbe. Mehr in der <a href={`${BASE}datenschutz/`}>Datenschutzerklärung</a>.
          </p>
        </>
      )}
    </div>
  );

  // Unterseiten; die Korbverwaltung ist auch ohne Anmeldung erreichbar.
  if (signedIn && alerts && tab === "alerts") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead title="Mitteilungen" subtitle="Preisalarme: Korblo meldet sich, wenn ein Produkt günstiger wird." onBack={back} />
        <AlertsTab alerts={alerts.controller} plus={plus.active} basicReference={alerts.basicReference} />
      </section>
    );
  }
  if (lists && tab === "lists") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead title="Meine Körbe" onBack={lists.onBackToBasket ?? back} backLabel={lists.onBackToBasket ? "Zurück zum Korb" : undefined} />
        {listFeedback}
        <ListsTab basket={lists.basket} displayName={displayName} inviteCount={myInvites.invites.length} onOpenList={openList} onOpenGroup={(id) => chooseTab("groups", id)} />
      </section>
    );
  }
  if (lists && tab === "groups") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead
          title="Gruppen & Einladungen"
          onBack={groupsFromLists ? () => chooseTab("lists") : back}
          backLabel={groupsFromLists ? "Zurück zur Korbverwaltung" : undefined}
        />
        {listFeedback}
        {linkInvite.error ? (
          <div className="surface-card">
            <ActionError text={linkInvite.error} />
            <div className="group-actions">
              {linkInvite.retry ? <button className="button button-outline" type="button" onClick={linkInvite.retry}>Erneut versuchen</button> : null}
              <button className="button button-text" type="button" onClick={linkInvite.dismiss}>Schließen</button>
            </div>
          </div>
        ) : null}
        {signedIn && linkInvite.waiting ? (
          <p className="surface-card note" role="status">{lists.basket.account ? "Deine Einladung wird geprüft …" : lists.basket.note || "Dein Konto wird geladen …"}</p>
        ) : signedIn ? <GroupsTab
          basket={lists.basket}
          userId={signedIn.id}
          displayName={displayName}
          myInvites={myInvites}
          onOpenList={openList}
          initialGroup={openGroup}
          key={openGroup ?? "all"}
        /> : accountCard}
      </section>
    );
  }
  if (tab === "location") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead title="Standort" subtitle="Postleitzahl, Umkreis und Märkte in deiner Nähe." onBack={back} />
        <div className="surface-card">
          <div className="location-fields">
            <PostcodeField postcode={location.postcode} onPostcode={location.onPostcode} />
            <label className="field">
              <span className="field-label">Umkreis</span>
              <select className="text-input" value={location.radiusKm} onChange={(event) => location.onRadius(Number(event.target.value))}>
                {location.radiusOptions.map((value) => <option key={value} value={value}>{value} km</option>)}
              </select>
            </label>
          </div>
          {location.map && location.postcode.length === 5 ? (
            <div className="profile-store-map"><StoreMapSection {...location.map} /></div>
          ) : null}
          <p className="note">{location.placeLabel ? `${location.placeLabel} · ` : ""}{location.status}</p>
          <p className="note">Postleitzahl und Umkreis bleiben nur in diesem Browser.</p>
        </div>
      </section>
    );
  }
  if (tab === "legal") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead title="Rechtliches" onBack={back} />
        <RowGroup id="profile-legal" title="Rechtliches">
          <ProfileRow href={`${BASE}impressum/`} icon={<FileText size={18} aria-hidden="true" />} tint="var(--tint-tile)" ink="var(--muted)" title="Impressum" />
          <ProfileRow href={`${BASE}datenschutz/`} icon={<Scale size={18} aria-hidden="true" />} tint="var(--tint-lavender)" ink="var(--ink-lavender)" title="Datenschutz" />
        </RowGroup>
        <p className="note center">Die Preis-Rangliste ist nicht käuflich. Werbung ist immer als „Anzeige“ gekennzeichnet.</p>
      </section>
    );
  }
  if (markets && tab === "markets") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead title="Meine Märkte" subtitle="Nur diese Märkte zählen bei Preisen und im Korb." onBack={back} />
        <div className="surface-card profile-markets">
          <MyMarkets selection={markets.selection} onChange={markets.onChange} />
        </div>
      </section>
    );
  }

  const marketsDetail = markets
    ? isAllMarkets(markets.selection) ? "Alle Märkte" : `${markets.selection.size} von ${chains.length} Märkten`
    : "";
  const alertsDetail = !signedIn
    ? "Preisalarme nach der Anmeldung"
    : `${unreadAlerts ? `${plural(unreadAlerts, "neuer Treffer", "neue Treffer")} · ` : ""}${alerts?.controller.alerts?.length
      ? plural(alerts.controller.alerts.length, "Preisalarm", "Preisalarme")
      : "Preisalarme"}`;

  return (
    <section className="profile" aria-labelledby="profile-title">
      <div className="profile-head">
        <h1 id="profile-title" className="display-title">Profil</h1>
      </div>

      <div className="profile-stack">
        {accountCard}

        {/* Gruppen wie im Profil der Android-App: Einkauf, App, Hilfe und (angemeldet) Konto. */}
        <RowGroup id="profile-shopping" title="Einkauf">
          {lists ? (
            <ProfileRow icon={<ShoppingBasket size={18} aria-hidden="true" />} tint="var(--tint-peach)" ink="var(--accent-text)"
              title="Körbe verwalten" detail={listCount ? plural(listCount, "Korb", "Körbe") : "Eigene und gemeinsame Körbe"} onClick={() => chooseTab("lists")} />
          ) : null}
          {signedIn && lists ? (
            <ProfileRow icon={<Users size={18} aria-hidden="true" />} tint="var(--tint-lavender)" ink="var(--ink-lavender)"
              title="Gruppen & Einladungen"
              detail={myInvites.invites.length ? plural(myInvites.invites.length, "neue Einladung", "neue Einladungen") : plural(groupCount, "Gruppe", "Gruppen")}
              badge={myInvites.invites.length} onClick={() => chooseTab("groups")} />
          ) : null}
          <ProfileRow icon={<MapPin size={18} aria-hidden="true" />} tint="var(--tint-peach)" ink="var(--accent-text)"
            title="Standort" detail={location.placeLabel ? `${location.placeLabel} · ${location.radiusKm} km` : "Ganz Deutschland · PLZ wählen"} onClick={() => chooseTab("location")} />
          {markets ? (
            <ProfileRow icon={<Store size={18} aria-hidden="true" />} tint="var(--tint-mint)" ink="var(--green)"
              title="Meine Märkte" detail={marketsDetail} onClick={() => chooseTab("markets")} />
          ) : null}
          {alerts ? (
            <ProfileRow icon={<BellRing size={18} aria-hidden="true" />} tint="var(--tint-sky)" ink="var(--ink-sky)"
              title="Mitteilungen" detail={alertsDetail} badge={signedIn ? unreadAlerts : 0}
              onClick={signedIn ? () => chooseTab("alerts") : showAccount} />
          ) : null}
          <ProfileRow icon={<ReceiptText size={18} aria-hidden="true" />} tint="var(--tint-butter)" ink="var(--accent-text)"
            title="Preis melden" detail="Kassenbon scannen und viele Preise auf einmal melden" onClick={() => setScanning(true)} />
        </RowGroup>

        <PlusCard plus={plus} onOpen={onOpenPlus} />

        <RowGroup id="profile-app" title="App">
          <ThemeRow />
          <ProfileRow href={`${import.meta.env.BASE_URL}datenquellen/`} icon={<Database size={18} aria-hidden="true" />} tint="var(--tint-mint)" ink="var(--green)" title="Datenquellen" detail="Herkunft der Preise und Lizenzen" />
          <ProfileRow icon={<FileText size={18} aria-hidden="true" />} tint="var(--tint-tile)" ink="var(--muted)" title="Rechtliches" detail="Impressum und Datenschutz" onClick={() => chooseTab("legal")} />
        </RowGroup>

        <RowGroup id="profile-help" title="Hilfe">
          <ProfileRow href={BASE} icon={<BookOpenText size={18} aria-hidden="true" />} tint="var(--tint-peach)" ink="var(--accent-text)" title="Einführung ansehen" detail="So funktioniert Korblo" />
          <ProfileRow href={`${BASE}support/`} icon={<CircleHelp size={18} aria-hidden="true" />} tint="var(--tint-sky)" ink="var(--ink-sky)" title="Hilfe & Feedback" detail="Fragen, Fehler, Wünsche: support@korblo.de" />
          <RecommendRow />
        </RowGroup>

        {signedIn ? (
          <>
            <RowGroup id="profile-account" title="Konto">
              <ProfileRow icon={<LogOut size={18} aria-hidden="true" />} tint="var(--tint-tile)" ink="var(--muted)"
                title={state.pending === "sign-out" ? "Wird abgemeldet …" : "Abmelden"} chevron={false}
                onClick={state.pending === "sign-out" ? undefined : () => void auth.signOut()} />
            </RowGroup>
            <DeleteAccountCard auth={{ ...auth, deleteAccount }} />
          </>
        ) : null}
        <p className="note center">Preise sind Beobachtungen, keine garantierten Marktpreise. Die Preis-Rangliste ist nicht käuflich.</p>
      </div>
      {scanning ? <ReceiptScanDialog auth={auth} onClose={() => setScanning(false)} /> : null}
    </section>
  );
}

// Plus im Profil: Kontostatus und Einstieg in die Details.
function PlusCard({ plus, onOpen }: { plus: PlusStatus; onOpen: () => void }) {
  return (
    <button className={plus.active ? "surface-card plus-card active" : "surface-card plus-card"} type="button" onClick={onOpen}>
      <span className="settings-icon plus-icon"><Sparkles size={18} aria-hidden="true" /></span>
      <span className="settings-copy">
        <strong>Korblo Plus {plus.active ? <span className="plus-chip">Aktiv</span> : null}</strong>
        <span>
          {plus.active ? plusStatusText(plus) : "Werbefrei, Familie bis 6 und unbegrenzte Preisalarme."}
        </span>
      </span>
      <span className="plus-card-action">Details</span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  );
}

// Darstellung als Zeile mit Umschalter: Automatisch, Hell, Dunkel (nur in diesem Browser gespeichert).
function ThemeRow() {
  const theme = useTheme();
  return (
    <li className="profile-theme">
      <div className="settings-row static">
        <span className="settings-icon" style={{ background: "var(--tint-lavender)", color: "var(--ink-lavender)" }}><Moon size={18} aria-hidden="true" /></span>
        <span className="settings-copy">
          <strong id="theme-title">Darstellung</strong>
          <span>„Automatisch“ folgt deinem Gerät.</span>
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
    </li>
  );
}
