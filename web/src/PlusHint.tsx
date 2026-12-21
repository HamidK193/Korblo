import { useLanguage } from "./locales/LanguageProvider";
import { localizeMessage } from "./locales/messages";
import { PLUS_REQUIRED_TEXT } from "./cloudLists";
import { ALERT_PLUS_TEXT } from "./priceAlerts";

// Hinweise auf Plus-Grenzen mit Link zur Plus-Seite (#plus, main.tsx wechselt dorthin).

const PLUS_TEXTS = new Set([PLUS_REQUIRED_TEXT, ALERT_PLUS_TEXT]);

export function PlusLink({ children }: { children?: string }) {
  const { t } = useLanguage();
  return <a className="plus-link" href="#plus">{children ?? t("plus.open")}</a>;
}

// Fehlermeldung unter einer Aktion; bei Plus-Grenzen mit Link zur Plus-Seite.
export function ActionError({ text, plus = PLUS_TEXTS.has(text) }: { text: string; plus?: boolean }) {
  const { t } = useLanguage();
  if (!text) return null;
  return (
    <p className="form-error" role="alert">
      {localizeMessage(t, text)}{plus ? <> <PlusLink /></> : null}
    </p>
  );
}
