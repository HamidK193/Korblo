import type { ReactNode } from "react";
import { Ban, BellRing, ChartLine, CircleCheck, Sparkles, Users } from "lucide-react";
import {
  PLUS_BENEFITS,
  PLUS_COMPARISON,
  PLUS_PLANS,
  plusStatusText,
  type PlusStatus
} from "./plus";
import { SubpageHead } from "./ProfilePage";

const BENEFIT_ICONS: ReactNode[] = [
  <Ban size={20} aria-hidden="true" />,
  <BellRing size={20} aria-hidden="true" />,
  <Users size={20} aria-hidden="true" />,
  <ChartLine size={20} aria-hidden="true" />
];

// Vorteile, Kontostatus und die geplanten Tarife für den Abschluss in der App.
export function PlusPage({ status, signedIn, onBack, onSignIn }: {
  status: PlusStatus;
  signedIn: boolean;
  onBack: () => void;
  onSignIn: () => void;
}) {
  return (
    <section className="plus-page" aria-labelledby="plus-title">
      <SubpageHead title="Korblo Plus" titleId="plus-title" onBack={onBack} />

      <div className="plus-hero surface-card">
        <span className="plus-mark" aria-hidden="true"><Sparkles size={30} /></span>
        <span className={status.active ? "plus-badge active" : "plus-badge"}>{status.active ? "Aktiv" : "Store-Abos geplant"}</span>
        <h2 className="display-title">Mehr sparen, ohne Werbung</h2>
        <p className="muted">Ein Zugang für deine ganze Familie oder WG.</p>
      </div>

      {status.active ? (
        <div className="plus-status-box" role="status">
          <CircleCheck size={20} aria-hidden="true" />
          <div>
            <strong>Plus ist für dein Konto freigeschaltet</strong>
            <p>{plusStatusText(status)}{status.source !== "abo" ? " Diese Freigabe ist kostenlos." : ""} Plus gilt in der App und hier auf der Website.</p>
          </div>
        </div>
      ) : null}

      <ul className="plus-benefits">
        {PLUS_BENEFITS.map((benefit, index) => (
          <li key={benefit.label} className={`plus-benefit tone-${index}`}>
            {BENEFIT_ICONS[index]}
            <strong>{benefit.label}</strong>
            <span>{benefit.text}</span>
          </li>
        ))}
      </ul>

      <div className="surface-card plus-compare-card">
        <table className="plus-compare">
          <caption className="sr-only">Kostenlos und Plus im Vergleich</caption>
          <thead>
            <tr><th scope="col">Funktion</th><th scope="col">Kostenlos</th><th scope="col" className="plus-col">Plus</th></tr>
          </thead>
          <tbody>
            {PLUS_COMPARISON.map(([feature, free, plus]) => (
              <tr key={feature}><th scope="row">{feature}</th><td>{free}</td><td className="plus-col">{plus}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="note plus-compare-note">Unter „Mitteilungen“ findest du deine Preisalarme. Im Artikel findest du den Preisverlauf für 8 Wochen.</p>
      </div>

      {!status.active ? (
        <section className="surface-card" aria-labelledby="plus-pricing-title">
          <h2 className="display-title" id="plus-pricing-title">Geplante Tarife in Deutschland</h2>
          <dl className="plus-plans">
            {PLUS_PLANS.map(({ title, price, period }) => (
              <div key={title} className="plus-plan">
                <dt>{title}</dt>
                <dd className="plus-plan-price"><strong>{price}</strong><small>{period}</small></dd>
              </div>
            ))}
          </dl>
          <p className="note">Preise inkl. MwSt. Für berechtigte Store-Konten sind die ersten 14 Tage kostenlos. Danach ist das Abo kostenpflichtig und verlängert sich automatisch, sofern es nicht fristgerecht gekündigt wird.</p>
          <p className="note">Der Abschluss ist in der Korblo-App über den jeweiligen Store vorgesehen. Plus gilt dann auch auf der Website.</p>
          {!signedIn ? (
            <p className="note">Plus hängt an deinem Korblo-Konto. <button className="link-button inline" type="button" onClick={onSignIn}>Jetzt anmelden oder registrieren</button></p>
          ) : null}
        </section>
      ) : null}

      <p className="note center">
        Preisvergleich, Korb und Preise melden bleiben immer kostenlos. Die Preis-Rangliste ist nie käuflich.
      </p>
    </section>
  );
}
