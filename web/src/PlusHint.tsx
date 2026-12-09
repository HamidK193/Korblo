import { PLUS_REQUIRED_TEXT } from "./cloudLists";
import { ALERT_PLUS_TEXT } from "./priceAlerts";

// Hinweise auf Plus-Grenzen mit Link zur Plus-Seite (#plus, main.tsx wechselt dorthin).

const PLUS_TEXTS = new Set([PLUS_REQUIRED_TEXT, ALERT_PLUS_TEXT]);

export function PlusLink({ children = "Korblo Plus ansehen" }: { children?: string }) {
  return <a className="plus-link" href="#plus">{children}</a>;
}

// Fehlermeldung unter einer Aktion; bei Plus-Grenzen mit Link zur Plus-Seite.
export function ActionError({ text, plus = PLUS_TEXTS.has(text) }: { text: string; plus?: boolean }) {
  if (!text) return null;
  return (
    <p className="form-error" role="alert">
      {text}{plus ? <> <PlusLink /></> : null}
    </p>
  );
}
