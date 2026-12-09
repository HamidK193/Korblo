import { useState, type ReactNode } from "react";
import { ArrowLeft, Ban, BellRing, ChartLine, CircleCheck, Sparkles, Users } from "lucide-react";
import {
  PLUS_BENEFITS,
  PLUS_COMPARISON,
  PLUS_PLANS,
  PLUS_PURCHASE_AVAILABLE,
  plusStatusText,
  type PlusPlan,
  type PlusStatus
} from "./plus";

const BENEFIT_ICONS: ReactNode[] = [
  <Ban size={20} aria-hidden="true" />,
  <BellRing size={20} aria-hidden="true" />,
  <Users size={20} aria-hidden="true" />,
  <ChartLine size={20} aria-hidden="true" />
];

// Korblo Plus wie die Plus-Seite der App: Vorteile, Vergleich, Tarife und der eigene Status.
// Abschließen geht erst in den Store-Apps; bis dahin steht dort ehrlich „Bald verfügbar“.
export function PlusPage({ status, signedIn, onBack, onSignIn }: {
  status: PlusStatus;
  signedIn: boolean;
  onBack: () => void;
  onSignIn: () => void;
}) {
  const [plan, setPlan] = useState<PlusPlan>("jahr");
  const chosen = PLUS_PLANS[plan];

  return (
    <section className="plus-page" aria-labelledby="plus-title">
      <button className="link-button plus-back" type="button" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> Zurück zum Profil
      </button>

      <div className="plus-hero surface-card">
        <span className="plus-mark" aria-hidden="true"><Sparkles size={30} /></span>
        <span className={status.active ? "plus-badge active" : "plus-badge"}>{status.active ? "Aktiv" : PLUS_PURCHASE_AVAILABLE ? "14 Tage kostenlos" : "Bald verfügbar"}</span>
        <h1 id="plus-title" className="display-title">Korblo Plus</h1>
        <p className="muted">Mehr sparen, ohne Werbung – ein Abo für deine ganze Familie oder WG.</p>
        <p className="plus-from">ab <strong>1,08 €</strong> im Monat (Jahrestarif)</p>
      </div>

      {status.active ? (
        <div className="plus-status-box" role="status">
          <CircleCheck size={20} aria-hidden="true" />
          <div>
            <strong>Plus ist für dein Konto freigeschaltet</strong>
            <p>{plusStatusText(status)} Es fallen keine Kosten an. Plus gilt in der App und hier auf der Website.</p>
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
        <p className="note plus-compare-note">Preisalarme gibt es in den Korblo-Apps und hier im Profil unter „Alarme“. Den Preisverlauf gibt es in den Apps, noch nicht hier auf der Website. Das Aufteilen auf drei Märkte kommt bald.</p>
      </div>

      {!status.active ? (
        <div className="surface-card plus-buy">
          <h2 className="display-title">Tarif wählen</h2>
          <div className="plus-plans" role="radiogroup" aria-label="Tarif">
            {(Object.keys(PLUS_PLANS) as PlusPlan[]).map((id) => {
              const item = PLUS_PLANS[id];
              const selected = plan === id;
              return (
                <button key={id} type="button" role="radio" aria-checked={selected} className={selected ? "plus-plan selected" : "plus-plan"} onClick={() => setPlan(id)}>
                  <span className="plus-plan-radio" aria-hidden="true" />
                  <span className="plus-plan-copy">
                    <strong>{item.title}</strong>
                    {item.note ? <span className="plus-plan-note">{item.note}</span> : null}
                    {item.offer ? <span className="plus-plan-offer">{item.offer}</span> : null}
                  </span>
                  <span className="plus-plan-price"><strong>{item.price}</strong><small>{item.period}</small></span>
                </button>
              );
            })}
          </div>
          <button className="button button-primary button-block" type="button" disabled={!PLUS_PURCHASE_AVAILABLE}>
            {PLUS_PURCHASE_AVAILABLE ? "14 Tage kostenlos testen" : "Bald verfügbar"}
          </button>
          <p className="note">
            {PLUS_PURCHASE_AVAILABLE
              ? `Danach ${chosen.price} ${chosen.period} inkl. MwSt., jederzeit kündbar. Wir erinnern dich 2 Tage vor Ende der Testphase.`
              : `Plus startet mit den Korblo-Apps im App Store und bei Google Play: 14 Tage kostenlos, danach ${chosen.price} ${chosen.period} inkl. MwSt., jederzeit kündbar. Abgeschlossen wird in der App; Plus gilt dann auch hier auf der Website. Bis dahin ist alles kostenlos.`}
          </p>
          {!signedIn ? (
            <p className="note">Plus hängt an deinem Korblo-Konto. <button className="link-button inline" type="button" onClick={onSignIn}>Jetzt anmelden oder registrieren</button></p>
          ) : null}
        </div>
      ) : null}

      <p className="note center">
        Preisvergleich, Warenkorb und Preise melden bleiben immer kostenlos. Die Preis-Rangliste ist nie käuflich.
      </p>
    </section>
  );
}
