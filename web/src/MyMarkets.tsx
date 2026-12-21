import { useLanguage } from "./locales/LanguageProvider";
import { Check, ChevronDown } from "lucide-react";
import { chains, type ChainId } from "./chains";
import { allMarkets, isAllMarkets, toggleMyMarket, type MarketSelection } from "./myMarkets";
import { ChainLogo } from "./ui";

// „Meine Märkte“ im Filter bei „Preise vergleichen“ und im Korb: je Standardkette ein Knopf zum
// An- und Ausschalten (myMarkets.ts). Mindestens ein Markt bleibt an. Kompakt (im Korb) zugeklappt
// mit der Zahl der gewählten Märkte.
export function MyMarkets({ selection, onChange, compact = false }: {
  selection: MarketSelection;
  onChange: (next: Set<ChainId>) => void;
  compact?: boolean;
}) {
  const { t } = useLanguage();
  const all = isAllMarkets(selection);
  const hint = all
    ? t("stores.selection.all")
    : [t("stores.selection.hint", { selected: selection.size, total: chains.length }), selection.size === 1 ? t("stores.selection.minimum") : ""].filter(Boolean).join(" ");
  const body = (
    <>
      <p className="my-markets-hint" id="meine-maerkte-hinweis">
        {hint}
        {!all ? (
          <>
            {" "}
            <button className="link-button inline" type="button" onClick={() => onChange(allMarkets())}>{t("stores.selection.reset")}</button>
          </>
        ) : null}
      </p>
      <ul className="my-markets-list">
        {chains.map((chain) => {
          const on = selection.has(chain.id);
          return (
            <li key={chain.id}>
              <button
                type="button"
                className={on ? "market-toggle on" : "market-toggle"}
                aria-pressed={on}
                aria-describedby="meine-maerkte-hinweis"
                onClick={() => onChange(toggleMyMarket(selection, chain.id))}
              >
                <ChainLogo chainId={chain.id} size="sm" />
                {chain.name}
                {on ? <Check className="market-toggle-check" size={15} aria-hidden="true" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );

  if (compact) {
    return (
      <details className="my-markets">
        <summary className="my-markets-title">
          {t("profile.markets")} <small>{all ? t("common.all") : t("stores.selection.count", { selected: selection.size, total: chains.length })}</small>
          <ChevronDown className="my-markets-chevron" size={16} aria-hidden="true" />
        </summary>
        <div role="group" aria-label={t("profile.markets")}>{body}</div>
      </details>
    );
  }
  return (
    <fieldset className="my-markets">
      <legend className="my-markets-title">{t("profile.markets")}</legend>
      {body}
    </fieldset>
  );
}
