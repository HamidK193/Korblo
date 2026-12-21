import { useEffect, useRef, useState, type ReactNode } from "react";
import { StoreMapSection, type StoreMapData } from "./StoreMapSection";
import { ArrowLeft, BellRing, BookOpenText, ChevronRight, Globe2, CircleHelp, Database, FileText, LogOut, MapPin, Moon, ReceiptText, Scale, Share2, ShoppingBasket, Sparkles, Store, UserRound, Users } from "lucide-react";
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
import { useLanguage } from "./locales/LanguageProvider";
import { LANGUAGES, LANGUAGE_NAMES } from "./locales/preferences";
import { localizeMessage, numberMessage } from "./locales/messages";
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
  const { t } = useLanguage();
  const [draft, setDraft] = useState(postcode);
  useEffect(() => setDraft(postcode), [postcode]);
  const hint = postcodeHint(draft);
  return (
    <label className="field">
      <span className="field-label">{t("location.postcode")}</span>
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
        placeholder={t("location.digits")}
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
export function SubpageHead({ title, subtitle, onBack, backLabel, titleId = "profile-title" }: {
  title: string;
  subtitle?: ReactNode;
  onBack: () => void;
  backLabel?: string;
  titleId?: string;
}) {
  const { t } = useLanguage();
  return (
    <div className="profile-subhead">
      <button className="round-button" type="button" onClick={onBack} aria-label={backLabel ?? t("profile.back")}>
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
  const { t } = useLanguage();
  const inner = (
    <>
      <span className="settings-icon" style={{ background: tint, color: ink }}>{icon}</span>
      <span className="settings-copy">
        <strong>{title}</strong>
        {detail ? <span>{detail}</span> : null}
      </span>
      {badge ? <span className="tab-badge" aria-label={t("profile.alerts.badge", { count: badge })}>{badge}</span> : null}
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
  const { t } = useLanguage();
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function recommend() {
    const result = await recommendKorblo();
    const text = result === "copied" ? t("profile.link.copied") : result === "failed" ? t("profile.share.failed") : null;
    if (!text) return;
    setNote(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNote(null), 2500);
  }
  return (
    <ProfileRow icon={<Share2 size={18} aria-hidden="true" />} tint="var(--tint-mint)" ink="var(--green)"
      title={t("profile.recommend")} detail={<span role="status" aria-live="polite">{note ?? t("profile.recommend.detail")}</span>}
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
  const { t } = useLanguage();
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
    <p className="note" role="status">{t("basket.loading")}</p>
  ) : (
    <ActionError text={listStatus === "failed" ? t("basket.open.failed") : ""} />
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
  const showAccount = () => {
    accountRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    accountRef.current?.querySelector<HTMLElement>("button, input")?.focus({ preventScroll: true });
  };

  const accountCard = (
    <div className="surface-card account-card" ref={accountRef}>
      {signedIn ? (
        <>
          <div className="account-card-head">
            <span className="account-avatar large" aria-hidden="true">{accountInitial(state.user)}</span>
            <div>
              <h2 className="display-title">{displayName || t("auth.account")} {plus.active ? <span className="plus-chip">Plus</span> : null}</h2>
              <p className="muted account-email">{state.user?.email}</p>
            </div>
          </div>
          <p className="note">{t("auth.account.synced")}</p>
          {state.error ? <p className="form-error" role="alert">{localizeMessage(t, state.error)}</p> : null}
        </>
      ) : (
        <>
          <div className="account-card-head">
            <span className="account-avatar large outline" aria-hidden="true"><UserRound size={26} /></span>
            <div>
              <h2 className="display-title">{state.phase === "code-sent" ? t("auth.code.enter") : t("auth.choose")}</h2>
              <p className="muted">{t("auth.account.new")}</p>
            </div>
          </div>
          {tab === "groups" && linkInvite.waiting ? (
            <p className="login-sent invite-pending" role="status">{t("invite.signin")}</p>
          ) : tab === "groups" ? (
            <p className="login-sent" role="status">{t("invite.groups.signin")}</p>
          ) : shareIntent ? (
            <p className="login-sent invite-pending" role="status">{t("invite.share.signin")}</p>
          ) : null}
          {deleted ? <p className="login-sent" role="status">{t("auth.account.deleted")}</p> : null}
          {state.phase !== "code-sent" ? (
            <p className="account-benefit">
              {t("auth.account.benefit")}
            </p>
          ) : null}
          {authPreviewMode ? (
            <p className="preview-note">{t("auth.preview")}</p>
          ) : null}
          <LoginPanel auth={auth} />
          <p className="note">
            {t("profile.privacy.storage", { provider: APPLE_BROWSER_LOGIN_READY ? "Google / Apple" : "Google" })}{" "}
            {t("profile.privacy.more.before")}<a href={`${BASE}datenschutz/`} hrefLang="de">{t("profile.privacy.policy")}</a>{t("profile.privacy.more.after")}
          </p>
        </>
      )}
    </div>
  );

  // Unterseiten; die Korbverwaltung ist auch ohne Anmeldung erreichbar.
  if (signedIn && alerts && tab === "alerts") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead title={t("profile.alerts")} subtitle={t("profile.alerts.tooltip")} onBack={back} />
        <AlertsTab alerts={alerts.controller} plus={plus.active} basicReference={alerts.basicReference} />
      </section>
    );
  }
  if (lists && tab === "lists") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead title={t("basket.mine")} onBack={lists.onBackToBasket ?? back} backLabel={lists.onBackToBasket ? t("basket.back") : undefined} />
        {listFeedback}
        <ListsTab basket={lists.basket} displayName={displayName} inviteCount={myInvites.invites.length} onOpenList={openList} onOpenGroup={(id) => chooseTab("groups", id)} />
      </section>
    );
  }
  if (lists && tab === "groups") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead
          title={t("groups.title")}
          onBack={groupsFromLists ? () => chooseTab("lists") : back}
          backLabel={groupsFromLists ? t("basket.manage.back") : undefined}
        />
        {listFeedback}
        {linkInvite.error ? (
          <div className="surface-card">
            <ActionError text={linkInvite.error} />
            <div className="group-actions">
              {linkInvite.retry ? <button className="button button-outline" type="button" onClick={linkInvite.retry}>{t("common.retry")}</button> : null}
              <button className="button button-text" type="button" onClick={linkInvite.dismiss}>{t("common.close")}</button>
            </div>
          </div>
        ) : null}
        {signedIn && linkInvite.waiting ? (
          <p className="surface-card note" role="status">{lists.basket.account ? t("invite.checking") : localizeMessage(t, lists.basket.note) || t("auth.account.loading")}</p>
        ) : signedIn ? <GroupsTab
          basket={lists.basket}
          userId={signedIn.id}
          displayName={displayName}
          myInvites={myInvites}
          onOpenList={openList}
          initialGroup={openGroup}
          key={openGroup ?? "all"}
        /> : <>
          {accountCard}
          <ul className="surface-card settings-list"><LanguageRow /></ul>
        </>}
      </section>
    );
  }
  if (tab === "location") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead title={t("profile.location")} subtitle={t("profile.location.detail")} onBack={back} />
        <div className="surface-card">
          <div className="location-fields">
            <PostcodeField postcode={location.postcode} onPostcode={location.onPostcode} />
            <label className="field">
              <span className="field-label">{t("location.radius")}</span>
              <select className="text-input" value={location.radiusKm} onChange={(event) => location.onRadius(Number(event.target.value))}>
                {location.radiusOptions.map((value) => <option key={value} value={value}>{value} km</option>)}
              </select>
            </label>
          </div>
          {location.map && location.postcode.length === 5 ? (
            <div className="profile-store-map"><StoreMapSection {...location.map} /></div>
          ) : null}
          <p className="note">{location.placeLabel ? `${location.placeLabel} · ` : ""}{location.status}</p>
          <p className="note">{t("profile.location.local")}</p>
        </div>
      </section>
    );
  }
  if (tab === "legal") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead title={t("profile.legal")} onBack={back} />
        <RowGroup id="profile-legal" title={t("profile.legal")}>
          <ProfileRow href={`${BASE}impressum/`} icon={<FileText size={18} aria-hidden="true" />} tint="var(--tint-tile)" ink="var(--muted)" title={t("profile.imprint")} />
          <ProfileRow href={`${BASE}datenschutz/`} icon={<Scale size={18} aria-hidden="true" />} tint="var(--tint-lavender)" ink="var(--ink-lavender)" title={t("profile.privacy")} />
        </RowGroup>
        <p className="note center">{t("profile.legal.note")}</p>
      </section>
    );
  }
  if (markets && tab === "markets") {
    return (
      <section className="profile profile-sub" aria-labelledby="profile-title">
        <SubpageHead title={t("profile.markets")} subtitle={t("profile.markets.detail")} onBack={back} />
        <div className="surface-card profile-markets">
          <MyMarkets selection={markets.selection} onChange={markets.onChange} />
        </div>
      </section>
    );
  }

  const marketsDetail = markets
    ? isAllMarkets(markets.selection) ? t("profile.markets.all") : t("profile.markets.selected", { selected: markets.selection.size, total: chains.length })
    : "";
  const alertsDetail = !signedIn
    ? t("profile.alerts.signin")
    : `${unreadAlerts ? `${numberMessage(t, "profile.alerts.new.one", "profile.alerts.new.other", unreadAlerts)} · ` : ""}${alerts?.controller.alerts?.length
      ? numberMessage(t, "profile.alerts.label.one", "profile.alerts.label.other", alerts.controller.alerts.length)
      : "Preisalarme"}`;

  return (
    <section className="profile" aria-labelledby="profile-title">
      <div className="profile-head">
        <h1 id="profile-title" className="display-title">{t("nav.profile")}</h1>
      </div>

      <div className="profile-stack">
        {accountCard}

        {/* Gruppen wie im Profil der Android-App: Einkauf, App, Hilfe und (angemeldet) Konto. */}
        <RowGroup id="profile-shopping" title={t("profile.shopping")}>
          {lists ? (
            <ProfileRow icon={<ShoppingBasket size={18} aria-hidden="true" />} tint="var(--tint-peach)" ink="var(--accent-text)"
              title={t("basket.manage")} detail={listCount ? numberMessage(t, "basket.count.one", "basket.count.other", listCount) : t("basket.own.shared")} onClick={() => chooseTab("lists")} />
          ) : null}
          {signedIn && lists ? (
            <ProfileRow icon={<Users size={18} aria-hidden="true" />} tint="var(--tint-lavender)" ink="var(--ink-lavender)"
              title={t("groups.title")}
              detail={myInvites.invites.length ? numberMessage(t, "groups.invites.new.one", "groups.invites.new.other", myInvites.invites.length) : numberMessage(t, "groups.count.one", "groups.count.other", groupCount)}
              badge={myInvites.invites.length} onClick={() => chooseTab("groups")} />
          ) : null}
          <ProfileRow icon={<MapPin size={18} aria-hidden="true" />} tint="var(--tint-peach)" ink="var(--accent-text)"
            title={t("profile.location")} detail={location.placeLabel ? `${location.placeLabel} · ${location.radiusKm} km` : t("profile.location.anywhere")} onClick={() => chooseTab("location")} />
          {markets ? (
            <ProfileRow icon={<Store size={18} aria-hidden="true" />} tint="var(--tint-mint)" ink="var(--green)"
              title={t("profile.markets")} detail={marketsDetail} onClick={() => chooseTab("markets")} />
          ) : null}
          {alerts ? (
            <ProfileRow icon={<BellRing size={18} aria-hidden="true" />} tint="var(--tint-sky)" ink="var(--ink-sky)"
              title={t("profile.alerts")} detail={alertsDetail} badge={signedIn ? unreadAlerts : 0}
              onClick={signedIn ? () => chooseTab("alerts") : showAccount} />
          ) : null}
          <ProfileRow icon={<ReceiptText size={18} aria-hidden="true" />} tint="var(--tint-butter)" ink="var(--accent-text)"
            title={t("profile.report")} detail={t("profile.report.detail")} onClick={() => setScanning(true)} />
        </RowGroup>

        <PlusCard plus={plus} signedIn={Boolean(signedIn)} onOpen={onOpenPlus} />

        <RowGroup id="profile-app" title="App">
          <LanguageRow />
          <ThemeRow />
          <ProfileRow href={`${import.meta.env.BASE_URL}datenquellen/`} icon={<Database size={18} aria-hidden="true" />} tint="var(--tint-mint)" ink="var(--green)" title={t("profile.sources")} detail={t("profile.sources.detail")} />
          <ProfileRow icon={<FileText size={18} aria-hidden="true" />} tint="var(--tint-tile)" ink="var(--muted)" title={t("profile.legal")} detail={t("profile.legal.detail")} onClick={() => chooseTab("legal")} />
        </RowGroup>

        <RowGroup id="profile-help" title={t("profile.help")}>
          <ProfileRow href={BASE} icon={<BookOpenText size={18} aria-hidden="true" />} tint="var(--tint-peach)" ink="var(--accent-text)" title={t("profile.intro")} detail={t("profile.about")} />
          <ProfileRow href={`${BASE}support/`} icon={<CircleHelp size={18} aria-hidden="true" />} tint="var(--tint-sky)" ink="var(--ink-sky)" title={t("profile.feedback")} detail={t("profile.feedback.detail")} />
          <RecommendRow />
        </RowGroup>

        {signedIn ? (
          <>
            <RowGroup id="profile-account" title={t("auth.account")}>
              <ProfileRow icon={<LogOut size={18} aria-hidden="true" />} tint="var(--tint-tile)" ink="var(--muted)"
                title={state.pending === "sign-out" ? t("auth.signingout") : t("auth.signout")} chevron={false}
                onClick={state.pending === "sign-out" ? undefined : () => void auth.signOut()} />
            </RowGroup>
            <DeleteAccountCard auth={{ ...auth, deleteAccount }} />
          </>
        ) : null}
        <p className="note center">{t("profile.price.note")}</p>
      </div>
      {scanning ? <ReceiptScanDialog auth={auth} onClose={() => setScanning(false)} /> : null}
    </section>
  );
}

// Plus im Profil: Status (aktiv, bis wann) oder der Weg zum Upgrade mit Preis.
function PlusCard({ plus, signedIn, onOpen }: { plus: PlusStatus; signedIn: boolean; onOpen: () => void }) {
  const { t, language } = useLanguage();
  return (
    <button className={plus.active ? "surface-card plus-card active" : "surface-card plus-card"} type="button" onClick={onOpen}>
      <span className="settings-icon plus-icon"><Sparkles size={18} aria-hidden="true" /></span>
      <span className="settings-copy">
        <strong>Korblo Plus {plus.active ? <span className="plus-chip">{t("common.active")}</span> : null}</strong>
        <span>
          {plus.active
            ? plusStatusText(plus, language)
            : `${signedIn ? `${t("plus.profile.free")} ` : ""}${t("plus.profile.benefits")}`}
        </span>
      </span>
      <span className="plus-card-action">{plus.active ? t("common.details") : t("plus.open")}</span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  );
}

// Darstellung als Zeile mit Umschalter: Automatisch, Hell, Dunkel (nur in diesem Browser gespeichert).
function ThemeRow() {
  const { t } = useLanguage();
  const theme = useTheme();
  return (
    <li className="profile-theme">
      <div className="settings-row static">
        <span className="settings-icon" style={{ background: "var(--tint-lavender)", color: "var(--ink-lavender)" }}><Moon size={18} aria-hidden="true" /></span>
        <span className="settings-copy">
          <strong id="theme-title">{t("theme.title")}</strong>
          <span>{t("theme.description")}</span>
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
            {t(`theme.${option.value}`)}
          </button>
        ))}
      </div>
    </li>
  );
}

function LanguageRow() {
  const { choice, language, setChoice, t } = useLanguage();
  return (
    <li>
      <details className="profile-language">
        <summary className="settings-row profile-row">
          <span className="settings-icon" style={{ background: "var(--tint-lavender)", color: "var(--ink-lavender)" }}>
            <Globe2 size={18} aria-hidden="true" />
          </span>
          <span className="settings-copy">
            <strong>{t("language.title")}</strong>
            <span>{choice === "system" ? t("language.system.detail", { language: LANGUAGE_NAMES[language] }) : LANGUAGE_NAMES[choice]}</span>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </summary>
        <fieldset className="language-options">
          <legend className="sr-only">{t("profile.language.open")}</legend>
          <label>
            <input type="radio" name="korblo-language" checked={choice === "system"} onChange={() => setChoice("system")} />
            {t("language.system")}
          </label>
          {LANGUAGES.map((option) => (
            <label key={option}>
              <input type="radio" name="korblo-language" checked={choice === option} onChange={() => setChoice(option)} />
              <span lang={option}>{LANGUAGE_NAMES[option]}</span>
            </label>
          ))}
        </fieldset>
      </details>
    </li>
  );
}
