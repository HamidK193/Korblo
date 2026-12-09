import { Check, ChevronDown } from "lucide-react";
import { chains, type ChainId } from "./chains";
import { allMarkets, isAllMarkets, toggleMyMarket, type MarketSelection } from "./myMarkets";
import { ChainLogo } from "./ui";

// „Meine Märkte“ im Filter bei „Preise vergleichen“ und bei der Liste: je Standardkette ein Knopf zum
// An- und Ausschalten (myMarkets.ts). Mindestens ein Markt bleibt an. Kompakt (bei der Liste) zugeklappt
// mit der Zahl der gewählten Märkte.
export function MyMarkets({ selection, onChange, compact = false }: {
  selection: MarketSelection;
  onChange: (next: Set<ChainId>) => void;
  compact?: boolean;
}) {
  const all = isAllMarkets(selection);
  const hint = all
    ? "Alle Märkte zählen bei Preisen und auf deiner Liste."
    : `${selection.size} von ${chains.length} Märkten zählen bei Preisen und auf deiner Liste.${selection.size === 1 ? " Mindestens ein Markt bleibt an." : ""}`;
  const body = (
    <>
      <p className="my-markets-hint" id="meine-maerkte-hinweis">
        {hint}
        {!all ? (
          <>
            {" "}
            <button className="link-button inline" type="button" onClick={() => onChange(allMarkets())}>Alle wieder an</button>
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
          Meine Märkte <small>{all ? "alle" : `${selection.size} von ${chains.length}`}</small>
          <ChevronDown className="my-markets-chevron" size={16} aria-hidden="true" />
        </summary>
        <div role="group" aria-label="Meine Märkte">{body}</div>
      </details>
    );
  }
  return (
    <fieldset className="my-markets">
      <legend className="my-markets-title">Meine Märkte</legend>
      {body}
    </fieldset>
  );
}
