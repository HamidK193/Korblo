import { useEffect, useRef } from "react";
import { ChevronDown, CircleCheck, X } from "lucide-react";
import plusBasket from "./assets/plus-basket.png";
import type { AuthPhase } from "./auth";
import { PLUS_PLANS, plusUntilText, type PlusStatus, type PlusStatusPhase } from "./plus";
import { getPlusPageCopy } from "./plusPageCopy";
import "./plus-page.css";

export function PlusPage({ status, phase, authPhase, language, onClose, onSignIn, onRetry }: {
  status: PlusStatus;
  phase: PlusStatusPhase;
  authPhase: AuthPhase;
  language: string;
  onClose: () => void;
  onSignIn: () => void;
  onRetry?: () => void;
}) {
  const copy = getPlusPageCopy(language);
  const title = useRef<HTMLHeadingElement>(null);
  const statusBox = useRef<HTMLDivElement>(null);
  const checking = authPhase === "loading" || phase === "loading";
  const guest = authPhase === "signed-out" || authPhase === "code-sent";
  const showPricing = !checking && phase === "ready" && !status.active;
  const until = status.active ? plusUntilText(status.until) : null;

  useEffect(() => {
    window.scrollTo({ top: 0 });
    title.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className="plus-page" aria-labelledby="plus-title">
      <div className="plus-hero">
        <img src={plusBasket} width={960} height={800} alt="" />
        <button className="round-button plus-close" type="button" onClick={onClose} aria-label={copy.close}>
          <X size={21} aria-hidden="true" />
        </button>
      </div>

      <div className="plus-content">
        <div className="plus-intro">
          <h1 className="display-title" id="plus-title" ref={title} tabIndex={-1}>{copy.title}</h1>
          <p>{copy.intro}</p>
        </div>

        {authPhase === "signed-in" || checking ? (
          <div className={status.active ? "plus-status-box plus-status-active" : "plus-status-box"} ref={statusBox} tabIndex={-1}>
            <div className="plus-status-message" role="status">
              {checking || phase === "error" ? <p>{checking ? copy.loading : copy.error}</p> : status.active ? (
                <>
                  <CircleCheck size={20} aria-hidden="true" />
                  <div>
                    <strong>{copy.active}</strong>
                    <p>{status.source ? `${copy.status[status.source]}. ` : ""}{until ? `${copy.until(until)} ` : ""}{copy.access}</p>
                  </div>
                </>
              ) : <p>{copy.inactive}</p>}
            </div>
            {!checking && phase === "error" && onRetry ? (
              <button className="button button-outline" type="button" onClick={() => {
                statusBox.current?.focus({ preventScroll: true });
                onRetry();
              }}>{copy.retry}</button>
            ) : null}
          </div>
        ) : null}

        <div className="plus-offer">
          {showPricing ? (
            <section className="plus-pricing" aria-labelledby="plus-pricing-title">
              <h2 id="plus-pricing-title">{copy.pricing}</h2>
              <dl className="plus-plans">
                {PLUS_PLANS.map(({ id, price }) => (
                  <div className="plus-plan" key={id}>
                    <dt>{copy[id][0]}</dt>
                    <dd><strong>{price}</strong> <span>{copy[id][1]}</span></dd>
                  </div>
                ))}
              </dl>
              <p className="plus-terms">{copy.terms} {copy.store}</p>
            </section>
          ) : null}

          <div className="plus-actions">
            {guest ? <button className="button button-primary button-block" type="button" onClick={onSignIn}>{copy.signIn}</button> : null}
            <button className="button button-text button-block" type="button" onClick={onClose}>{guest ? copy.later : copy.back}</button>
          </div>
        </div>

        <details className="plus-compare">
          <summary>{copy.compare}<ChevronDown size={18} aria-hidden="true" /></summary>
          <table>
            <caption className="sr-only">{copy.compare}</caption>
            <thead>
              <tr>{copy.columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr>
            </thead>
            <tbody>
              {copy.rows.map(([feature, free, plus]) => (
                <tr key={feature}><th scope="row">{feature}</th><td>{free}</td><td>{plus}</td></tr>
              ))}
            </tbody>
          </table>
          <p>{copy.free}</p>
        </details>
      </div>
    </section>
  );
}
