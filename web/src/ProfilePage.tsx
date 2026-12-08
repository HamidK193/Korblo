import type { ReactNode } from "react";
import { ChevronRight, CircleHelp, FileText, LogOut, MapPin, ShieldCheck, Scale, UserRound } from "lucide-react";
import { accountInitial } from "./auth";
import { LoginPanel } from "./LoginPanel";
import { authPreviewMode, type AuthController } from "./useAccount";

const BASE = import.meta.env.BASE_URL;

// „Mein Profil“ wie der Profil-Tab der App, soweit es im Web Sinn ergibt.
export function ProfilePage({ auth, location }: {
  auth: AuthController;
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

  return (
    <section className="profile" aria-labelledby="profile-title">
      <div className="profile-head">
        <h1 id="profile-title" className="display-title">Mein Profil</h1>
        <p className="muted">Konto, Standort und Hilfe an einem Ort.</p>
      </div>

      <div className="profile-grid">
        <div className="surface-card account-card">
          {signedIn ? (
            <>
              <div className="account-card-head">
                <span className="account-avatar large" aria-hidden="true">{accountInitial(state.user)}</span>
                <div>
                  <h2 className="display-title">Konto</h2>
                  <p className="muted">Angemeldet als <strong className="account-email">{state.user?.email}</strong></p>
                </div>
              </div>
              <p className="note">Mit diesem Konto meldest du dich auch in der Korblo-App an. Familie, Gruppen und geteilte Listen verwaltest du im Moment in der App.</p>
              <button className="button button-outline" type="button" disabled={state.pending === "sign-out"} onClick={() => void auth.signOut()}>
                <LogOut size={17} aria-hidden="true" /> {state.pending === "sign-out" ? "Wird abgemeldet …" : "Abmelden"}
              </button>
              <p className="note">Abmelden gilt nur für diesen Browser. In der App bleibst du angemeldet.</p>
              {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
            </>
          ) : (
            <>
              <div className="account-card-head">
                <span className="account-avatar large outline" aria-hidden="true"><UserRound size={26} /></span>
                <div>
                  <h2 className="display-title">{state.phase === "code-sent" ? "Code eingeben" : "Anmelden"}</h2>
                  <p className="muted">Du nutzt Korblo gerade ohne Konto.</p>
                </div>
              </div>
              {state.phase !== "code-sent" ? (
                <p className="account-benefit">
                  Ein Konto brauchst du nur, um Listen mit Familie oder Freunden zu teilen. Preise vergleichen und den Korb nutzen geht auch ohne.
                  Es ist dasselbe Konto wie in der Korblo-App.
                </p>
              ) : null}
              {authPreviewMode ? (
                <p className="preview-note">Vorschau: Es wird keine E-Mail verschickt. Der Code ist 123456.</p>
              ) : null}
              <LoginPanel auth={auth} />
              <p className="note">
                Gespeichert werden nur deine E-Mail-Adresse und ein internes Kennzeichen. Angemeldet bleibst du in diesem Browser,
                bis du dich abmeldest. Mehr dazu in der <a href={`${BASE}datenschutz/`}>Datenschutzerklärung</a>.
              </p>
            </>
          )}
        </div>

        <div className="profile-side">
          <div className="surface-card">
            <p className="kicker">Einkaufen</p>
            <div className="settings-row static">
              <span className="settings-icon" style={{ background: "#FDE3D3", color: "#A9461C" }}><MapPin size={18} aria-hidden="true" /></span>
              <span className="settings-copy">
                <strong>Standort &amp; Umkreis</strong>
                <span>{location.status}</span>
              </span>
            </div>
            <div className="location-fields">
              <label className="field">
                <span className="field-label">Postleitzahl</span>
                <input
                  className="text-input"
                  value={location.postcode}
                  onChange={(event) => location.onPostcode(event.target.value.replace(/\D/g, "").slice(0, 5))}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  placeholder="5 Ziffern"
                  maxLength={5}
                />
              </label>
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

          <nav className="surface-card" aria-labelledby="profile-about">
            <p id="profile-about" className="kicker">Über Korblo</p>
            <ul className="settings-list">
              <SettingsLink href={`${BASE}support/`} icon={<CircleHelp size={18} aria-hidden="true" />} tint="#D8F1F6" ink="#0B6E86" label="Hilfe & Kontakt" />
              <SettingsLink href="#datenquellen" icon={<ShieldCheck size={18} aria-hidden="true" />} tint="#E3F6EC" ink="#1F6B4A" label="Datenquellen & Lizenzen" />
              <SettingsLink href={`${BASE}impressum/`} icon={<FileText size={18} aria-hidden="true" />} tint="#EFE5D8" ink="#5E4A52" label="Impressum" />
              <SettingsLink href={`${BASE}datenschutz/`} icon={<Scale size={18} aria-hidden="true" />} tint="#ECE6F8" ink="#5A4BB0" label="Datenschutz" />
            </ul>
          </nav>
          <p className="note center">Die Preis-Rangliste ist nicht käuflich.</p>
        </div>
      </div>
    </section>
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
