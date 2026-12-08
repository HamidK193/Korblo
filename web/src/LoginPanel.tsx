import { useEffect, useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { OTP_LENGTH, isValidEmail, normalizeOtp, secondsUntilResend } from "./auth";
import type { AuthController } from "./useAccount";

// Anmeldung wie in der App: E-Mail-Adresse, dann der 6-stellige Code aus der Mail.
export function LoginPanel({ auth }: { auth: AuthController }) {
  const { state } = auth;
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
    return <p className="form-error" role="alert">Anmelden ist in dieser Version der Website nicht verfügbar.</p>;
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
            Wir haben einen {OTP_LENGTH}-stelligen Code an <strong>{state.email}</strong> geschickt.
            Die Mail kommt von login@korblo.de – schau auch im Spam-Ordner nach.
          </span>
        </p>
        <label className="field-label" htmlFor="login-code">Code aus der E-Mail</label>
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
          {verifying ? "Wird geprüft …" : "Anmelden"}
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
            Andere Adresse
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
            {sending ? "Wird gesendet …" : waitSeconds > 0 ? `Code erneut senden (in ${waitSeconds} s)` : "Code erneut senden"}
          </button>
        </div>
        {state.error ? <p id="login-error" className="form-error" role="alert">{state.error}</p> : null}
      </form>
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
      <label className="field-label" htmlFor="login-email">E-Mail-Adresse</label>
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
        placeholder="name@beispiel.de"
        maxLength={254}
        disabled={state.phase === "loading"}
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? "login-error" : "login-hint"}
      />
      <button className="button button-primary button-block" type="submit" disabled={!emailValid || sending || blocked || state.phase === "loading"}>
        {sending ? "Wird gesendet …" : blocked ? `Code senden (in ${emailWait} s)` : "Code per E-Mail senden"}
      </button>
      <p id="login-hint" className="note">Kein Passwort nötig: Du bekommst einen Code per Mail. Ist die Adresse neu, legen wir dabei ein Konto an.</p>
      {state.error ? <p id="login-error" className="form-error" role="alert">{state.error}</p> : null}
    </form>
  );
}
