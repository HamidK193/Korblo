import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, LoaderCircle, Mail } from "lucide-react";
import { OTP_LENGTH, PROVIDER_NAMES, isValidEmail, normalizeOtp, secondsUntilResend, type OAuthProvider } from "./auth";
import { AppleLogo, GoogleLogo } from "./brandLogos";
import type { AuthController } from "./useAccount";

import { useLanguage } from "./locales/LanguageProvider";
import { localizeMessage } from "./locales/messages";

const PROVIDER_LOGOS: Record<OAuthProvider, ReactNode> = {
  apple: <AppleLogo size={20} />,
  google: <GoogleLogo size={20} />
};

// Anmeldung wie in der App: erst „Anmelden oder registrieren“ mit Apple, Google oder E-Mail,
// bei E-Mail danach die Adresse und der 6-stellige Code aus der Mail.
export function LoginPanel({ auth }: { auth: AuthController }) {
  const { t } = useLanguage();
  const { state } = auth;
  const [method, setMethod] = useState<"choose" | "email">(state.email ? "email" : "choose");
  const [email, setEmail] = useState(state.email);
  const [code, setCode] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const waitSeconds = secondsUntilResend(state, now, state.email);
  const sending = state.pending === "send";
  const verifying = state.pending === "verify";

  // Sekunden bis „Code erneut senden“ herunterzählen.
  const { resendAvailableAt } = state;
  useEffect(() => {
    if (resendAvailableAt <= Date.now()) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [resendAvailableAt]);

  if (state.phase === "unavailable") {
    return <p className="form-error" role="alert">{t("auth.unavailable")}</p>;
  }

  if (state.phase === "code-sent") {
    const submitCode = (event: FormEvent) => {
      event.preventDefault();
      if (code.length === OTP_LENGTH && !verifying) void auth.verifyCode(code);
    };
    return (
      <form className="login-form" onSubmit={submitCode} noValidate>
        <p className="login-sent">
          <Mail size={18} aria-hidden="true" />
          <span>
            {t("auth.code.sent", { count: OTP_LENGTH, email: state.email })}
          </span>
        </p>
        <label className="field-label" htmlFor="login-code">{t("auth.code.email")}</label>
        <input
          id="login-code"
          className="text-input otp-input"
          value={code}
          onChange={(event) => setCode(normalizeOtp(event.target.value))}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          placeholder="123456"
          maxLength={OTP_LENGTH}
          autoFocus
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "login-error" : undefined}
        />
        <button className="button button-primary button-block" type="submit" disabled={code.length !== OTP_LENGTH || verifying}>
          {verifying ? t("auth.code.checking") : t("auth.signin")}
        </button>
        <div className="login-links">
          <button
            className="link-button"
            type="button"
            onClick={() => {
              setCode("");
              setEmail(state.email);
              auth.changeEmail();
            }}
          >
            {t("auth.email.other")}
          </button>
          <button
            className="link-button"
            type="button"
            disabled={waitSeconds > 0 || sending}
            onClick={() => {
              setCode("");
              void auth.resendCode();
            }}
          >
            {sending ? t("auth.code.sending") : waitSeconds > 0 ? t("auth.code.resend.wait", { seconds: waitSeconds }) : t("auth.code.resend")}
          </button>
        </div>
        {state.error ? <p id="login-error" className="form-error" role="alert">{localizeMessage(t, state.error)}</p> : null}
      </form>
    );
  }

  if (method === "choose") {
    const redirecting = state.pending === "oauth";
    return (
      <div className="login-choice">
        {auth.providers.map((provider) => (
          <button key={provider} type="button" className={`provider-button provider-${provider}`} disabled={redirecting || state.phase === "loading"}
            onClick={() => void auth.signInWith(provider)}>
            {PROVIDER_LOGOS[provider]}
            <span>{t("auth.provider", { provider: PROVIDER_NAMES[provider] })}</span>
          </button>
        ))}
        <button type="button" className="provider-button" disabled={redirecting} onClick={() => setMethod("email")}>
          <Mail size={20} aria-hidden="true" />
          <span>{t("auth.email.continue")}</span>
        </button>
        {redirecting ? (
          <p className="login-redirect" role="status"><LoaderCircle size={16} className="spin" aria-hidden="true" /> {t("auth.provider.redirect")}</p>
        ) : null}
        {state.error ? <p id="login-error" className="form-error" role="alert">{localizeMessage(t, state.error)}</p> : null}
      </div>
    );
  }

  const emailValid = isValidEmail(email);
  // Die Wartezeit gilt nur für die zuletzt genutzte Adresse, beim allgemeinen Mail-Limit für alle.
  const emailWait = secondsUntilResend(state, now, email);
  const blocked = emailWait > 0;
  const submitEmail = (event: FormEvent) => {
    event.preventDefault();
    if (emailValid && !sending && !blocked) void auth.sendCode(email);
  };
  return (
    <form className="login-form" onSubmit={submitEmail} noValidate>
      <label className="field-label" htmlFor="login-email">{t("auth.email")}</label>
      <input
        id="login-email"
        className="text-input"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        placeholder="name@beispiel.de"
        maxLength={254}
        disabled={state.phase === "loading"}
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? "login-error" : "login-hint"}
      />
      <button className="button button-primary button-block" type="submit" disabled={!emailValid || sending || blocked || state.phase === "loading"}>
        {sending ? t("auth.code.sending") : blocked ? t("auth.code.send.wait", { seconds: emailWait }) : t("auth.code.send")}
      </button>
      <p id="login-hint" className="note">{t("auth.email.hint")}</p>
      {state.error ? <p id="login-error" className="form-error" role="alert">{localizeMessage(t, state.error)}</p> : null}
      <button className="link-button login-back" type="button" onClick={() => { auth.changeEmail(); setMethod("choose"); }}>
        <ArrowLeft size={16} aria-hidden="true" /> {t("auth.method.other")}
      </button>
    </form>
  );
}
