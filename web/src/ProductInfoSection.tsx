import { useEffect, useState } from "react";
import { useLanguage } from "./locales/LanguageProvider";
import { localizeMessage } from "./locales/messages";
import { loadProductInfo, nutritionRows, type ProductInfo } from "./productInfo";

// „Produktinfos“ im Produktblatt für Barcode-Artikel (Open Food Facts, ODbL). Ohne Daten bleibt der Abschnitt weg.
export function ProductInfoSection({ gtin, liquid }: { gtin: string; liquid: boolean }) {
  const { t } = useLanguage();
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
      <h3 id="product-info-title" className="detail-heading">{t("detail.information")}</h3>
      {info.genericName ? <p className="product-info-generic">{info.genericName}</p> : null}
      {info.nutriScore || info.labels.length ? (
        <div className="product-info-tags">
          {info.nutriScore ? <span className="tag tag-info">Nutri-Score {info.nutriScore}</span> : null}
          {info.labels.map((label) => <span key={label} className="tag tag-green">{label}</span>)}
        </div>
      ) : null}
      {rows.length ? (
        <table className="nutrition-table">
          <caption>{t("detail.nutrition", { reference: liquid ? "100 ml" : "100 g" })}</caption>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className={row.indent ? "indent" : undefined}>
                <th scope="row">{localizeMessage(t, row.label)}</th>
                <td>{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {info.ingredients ? (
        <div className="product-info-block">
          <h4>{t("detail.ingredients")}</h4>
          <p>{info.ingredients}</p>
        </div>
      ) : null}
      {info.allergens.length ? (
        <div className="product-info-block">
          <h4>{t("detail.allergens")}</h4>
          <p>{t("detail.contains", { items: info.allergens.join(", ") })}</p>
        </div>
      ) : null}
      {info.traces.length ? (
        <div className="product-info-block">
          <h4>{t("detail.traces")}</h4>
          <p>{info.traces.join(", ")}</p>
        </div>
      ) : null}
      <p className="product-detail-note">{t("detail.package.notice", { code: info.gtin })}</p>
    </section>
  );
}
