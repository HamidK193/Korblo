import { useEffect, useState } from "react";
import { loadProductInfo, nutritionRows, type ProductInfo } from "./productInfo";

// „Produktinfos“ im Produktblatt für Barcode-Artikel (Open Food Facts, ODbL). Ohne Daten bleibt der Abschnitt weg.
export function ProductInfoSection({ gtin, liquid }: { gtin: string; liquid: boolean }) {
  const [info, setInfo] = useState<ProductInfo>();

  useEffect(() => {
    const controller = new AbortController();
    setInfo(undefined);
    // Fehler still: der Abschnitt ist eine Ergänzung.
    loadProductInfo(gtin, controller.signal)
      .then((loaded) => { if (!controller.signal.aborted) setInfo(loaded); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [gtin]);

  if (!info) return null;
  const rows = nutritionRows(info.nutrition);
  return (
    <section className="product-info" aria-labelledby="product-info-title">
      <h3 id="product-info-title" className="kicker">Produktinfos</h3>
      {info.genericName ? <p className="product-info-generic">{info.genericName}</p> : null}
      {info.nutriScore || info.labels.length ? (
        <div className="product-info-tags">
          {info.nutriScore ? <span className="tag tag-info">Nutri-Score {info.nutriScore}</span> : null}
          {info.labels.map((label) => <span key={label} className="tag tag-green">{label}</span>)}
        </div>
      ) : null}
      {rows.length ? (
        <table className="nutrition-table">
          <caption>Nährwerte je 100{" "}{liquid ? "ml" : "g"}</caption>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className={row.indent ? "indent" : undefined}>
                <th scope="row">{row.label}</th>
                <td>{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {info.ingredients ? (
        <div className="product-info-block">
          <h4>Zutaten</h4>
          <p>{info.ingredients}</p>
        </div>
      ) : null}
      {info.allergens.length ? (
        <div className="product-info-block">
          <h4>Allergene</h4>
          <p>Enthält {info.allergens.join(", ")}</p>
        </div>
      ) : null}
      {info.traces.length ? (
        <div className="product-info-block">
          <h4>Kann Spuren enthalten von</h4>
          <p>{info.traces.join(", ")}</p>
        </div>
      ) : null}
      <p className="note">
        Produktdaten: Open Food Facts (ODbL), EAN {info.gtin}. Angaben ohne Gewähr – maßgeblich ist die Packung.
      </p>
    </section>
  );
}
