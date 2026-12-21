import { useLanguage } from "./locales/LanguageProvider";
import { translator } from "./locales/messages";
import type { Language } from "./locales/preferences";
import { UserPlus, Users } from "lucide-react";
import { initialsOf, togetherText } from "./together";

// Gemeinsam einkaufen sichtbar machen (docs/UX_V3_EINFACH.md): Knopf „Teilen“ im Korb-Kopf,
// einmalige Hinweis-Karte und „Gemeinsam mit Anna“ mit Initialen. Das Blatt steht in ShareBasketDialog.tsx.

// Sichtbar neben „…“; öffnet das Blatt „Korb teilen“.
export function ShareButton({ onClick, language = "de" }: { onClick: () => void; language?: Language }) {
  const t = translator(language);
  return (
    <button className="button button-outline korb-share-button" type="button" aria-haspopup="dialog" onClick={onClick}>
      <UserPlus size={18} aria-hidden="true" /> {t("share.action")}
    </button>
  );
}

// „Gemeinsam mit Anna“ bzw. „Gemeinsam mit Anna und 2 weiteren“, davor bis zu drei Initialen-Kreise.
export function TogetherLine({ names, className = "" }: { names: string[]; className?: string }) {
  const { t, language } = useLanguage();
  const first = names[0]?.trim() || t("groups.title");
  const text = language === "de" ? togetherText(names) : names.length > 1
    ? t("share.with.others", { name: first, count: names.length - 1 })
    : names.length ? t("share.with.one", { name: first }) : "";
  if (!text) return null;
  return (
    <p className={`together-line ${className}`.trim()}>
      <span className="together-faces" aria-hidden="true">
        {names.slice(0, 3).map((name, index) => <span key={`${index}-${name}`} className="together-face">{initialsOf(name)}</span>)}
      </span>
      <span className="together-text">{text}</span>
    </p>
  );
}

// Einmalige Hinweis-Karte im Korb (unter der Ergebnis-Karte, ab 3 Artikeln, nur ungeteilt).
export function ShareHint({ onInvite, onClose, language = "de" }: { onInvite: () => void; onClose: () => void; language?: Language }) {
  const t = translator(language);
  return (
    <section className="share-hint" aria-labelledby="share-hint-title">
      <div className="share-hint-head">
        <span className="share-hint-icon" aria-hidden="true"><Users size={18} /></span>
        <h2 id="share-hint-title" className="share-hint-title">{t("share.hint.title")}</h2>
      </div>
      <p>{t("share.hint.detail")}</p>
      <div className="share-hint-actions">
        <button className="button button-outline button-small" type="button" aria-haspopup="dialog" onClick={onInvite}>
          <UserPlus size={16} aria-hidden="true" /> {t("share.hint.invite")}
        </button>
        <button className="button button-text button-small" type="button" onClick={onClose}>{t("common.close")}</button>
      </div>
    </section>
  );
}
