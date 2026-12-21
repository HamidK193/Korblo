import { useEffect, useRef, useState } from "react";
import { BellRing, ChevronDown, LogOut, Sparkles, UserRound } from "lucide-react";
import { accountInitial } from "./auth";
import type { AuthController } from "./useAccount";
import type { PlusStatus } from "./plus";
import { useLanguage } from "./locales/LanguageProvider";
import { localizeMessage, numberMessage } from "./locales/messages";

// Immer sichtbarer Einstieg oben rechts: „Anmelden“ oder Avatar mit „Mein Profil“ und kleinem Menü.
// alertCount: neue Treffer von Preisalarmen (Zahl am Avatar und im Menü).
export function AccountButton({ auth, plus, alertCount = 0, onOpenProfile, onOpenPlus, onOpenAlerts }: {
  auth: AuthController;
  plus: PlusStatus;
  alertCount?: number;
  onOpenProfile: () => void;
  onOpenPlus: () => void;
  onOpenAlerts?: () => void;
}) {
  const { t } = useLanguage();
  const { state } = auth;
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (state.phase !== "signed-in") setOpen(false);
  }, [state.phase]);

  if (state.phase !== "signed-in" || !state.user) {
    return (
      <button className="account-button" type="button" onClick={onOpenProfile}>
        <UserRound size={19} aria-hidden="true" />
        <span>{t("auth.signin")}</span>
      </button>
    );
  }

  return (
    <div className="account-wrap" ref={wrapper}>
      <button
        ref={toggle}
        className="account-button signed-in"
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="account-avatar" aria-hidden="true">{accountInitial(state.user)}</span>
        <span>{t("auth.myProfile")}</span>
        {alertCount ? <span className="tab-badge" aria-label={numberMessage(t, "profile.alerts.new.one", "profile.alerts.new.other", alertCount)}>{alertCount}</span> : null}
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open ? (
        <div className="account-menu" id="account-menu" role="menu" aria-label={t("auth.account")}>
          <p className="account-menu-email" title={state.user.email ?? undefined}>{state.user.email}</p>
          <button
            type="button"
            role="menuitem"
            autoFocus
            onClick={() => {
              setOpen(false);
              onOpenProfile();
            }}
          >
            <UserRound size={17} aria-hidden="true" /> {t("auth.myProfile")}
          </button>
          {onOpenAlerts ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenAlerts();
              }}
            >
              <BellRing size={17} aria-hidden="true" /> Mitteilungen
              {alertCount ? <span className="tab-badge" aria-label={numberMessage(t, "profile.alerts.new.one", "profile.alerts.new.other", alertCount)}>{alertCount}</span> : null}
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenPlus();
            }}
          >
            <Sparkles size={17} aria-hidden="true" /> {plus.active ? t("plus.badge.active") : t("plus.open")}
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={state.pending === "sign-out"}
            onClick={() => {
              void auth.signOut().then((done) => {
                if (done) setOpen(false);
              });
            }}
          >
            <LogOut size={17} aria-hidden="true" /> {state.pending === "sign-out" ? t("auth.signingout") : t("auth.signout")}
          </button>
          {state.error && state.pending === null ? <p className="form-error" role="alert">{localizeMessage(t, state.error)}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
