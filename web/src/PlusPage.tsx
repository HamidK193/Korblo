import { Ban, BellRing, ChartLine, CircleCheck, Sparkles, Users } from "lucide-react";
import { SubpageHead } from "./ProfilePage";
import { plusStatusText, type PlusStatus } from "./plus";
import { useLanguage } from "./locales/LanguageProvider";
import type { MessageKey } from "./locales/messages";

const BENEFITS = [
  { id: "ads", Icon: Ban },
  { id: "alerts", Icon: BellRing },
  { id: "family", Icon: Users },
  { id: "history", Icon: ChartLine }
] as const;

const COMPARISON: ReadonlyArray<readonly [MessageKey, MessageKey | number | "✓" | "–", MessageKey | number | "✓" | "–"]> = [
  ["plus.compare.basket", "✓", "✓"],
  ["profile.report", "✓", "✓"],
  ["share.copy", "✓", "✓"],
  ["plus.compare.people", 2, "plus.compare.to6"],
  ["plus.compare.groups", 1, "plus.compare.to3"],
  ["plus.compare.shared", 1, "plus.compare.unlimited"],
  ["plus.compare.activity", "–", "✓"],
  ["plus.compare.alerts", 3, "plus.compare.unlimited"],
  ["plus.compare.history", "plus.compare.weeks", "plus.compare.months"],
  ["plus.compare.split", 2, 3],
  ["plus.compare.savings", "plus.compare.month", "plus.compare.detailed"],
  ["plus.benefit.ads", "–", "✓"]
];

export function PlusPage({ status, signedIn, onBack, onSignIn }: {
  status: PlusStatus;
  signedIn: boolean;
  onBack: () => void;
  onSignIn: () => void;
}) {
  const { t, language } = useLanguage();
  const cell = (value: typeof COMPARISON[number][1]) => typeof value === "number" || value === "✓" || value === "–" ? value : t(value);

  return (
    <section className="plus-page" aria-labelledby="plus-title">
      <SubpageHead title="Korblo Plus" titleId="plus-title" onBack={onBack} />
      <div className="plus-hero surface-card">
        <span className="plus-mark" aria-hidden="true"><Sparkles size={30} /></span>
        {status.active ? <span className="plus-badge active">{t("common.active")}</span> : null}
        <h2 className="display-title">{t("plus.hero.title")}</h2>
        <p className="muted">{t("plus.hero.detail")}</p>
      </div>
      {status.active ? (
        <div className="plus-status-box" role="status">
          <CircleCheck size={20} aria-hidden="true" />
          <div>
            <strong>{t("plus.status.title")}</strong>
            <p>{plusStatusText(status, language)} {t("plus.status.access")}</p>
          </div>
        </div>
      ) : null}
      <ul className="plus-benefits">
        {BENEFITS.map(({ id, Icon }, index) => (
          <li key={id} className={`plus-benefit tone-${index}`}>
            <Icon size={20} aria-hidden="true" />
            <strong>{t(`plus.benefit.${id}`)}</strong>
            <span>{t(`plus.benefit.${id}.detail`)}</span>
          </li>
        ))}
      </ul>
      <div className="surface-card plus-compare-card">
        <table className="plus-compare">
          <caption className="sr-only">{t("plus.compare.caption")}</caption>
          <thead>
            <tr><th scope="col">{t("plus.compare.feature")}</th><th scope="col">{t("common.free")}</th><th scope="col" className="plus-col">Plus</th></tr>
          </thead>
          <tbody>
            {COMPARISON.map(([feature, free, plus]) => (
              <tr key={feature}><th scope="row">{t(feature)}</th><td>{cell(free)}</td><td className="plus-col">{cell(plus)}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="note plus-compare-note">{t("plus.alerts.help")}</p>
      </div>
      {!status.active ? (
        <div className="surface-card plus-store-info">
          <h2 className="display-title">{t("plus.store.title")}</h2>
          <p className="note">{t("plus.store.info")}</p>
          <p className="note">{t("plus.store.prices")}</p>
          {!signedIn ? (
            <p className="note">{t("plus.store.account")} <button className="link-button inline" type="button" onClick={onSignIn}>{t("auth.choose")}</button></p>
          ) : null}
        </div>
      ) : null}
      <p className="note center">{t("plus.free.core")}</p>
    </section>
  );
}
