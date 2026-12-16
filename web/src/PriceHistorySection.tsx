import { useEffect, useState } from "react";
import { ChartLine, ChevronDown } from "lucide-react";
import { formatDate, formatEuro } from "./format";
import { ARTICLE_UUID, loadPriceHistory, type DailyMinimum } from "./priceHistory";

const DAY_MS = 24 * 60 * 60 * 1000;

function HistoryValues({ days }: { days: DailyMinimum[] }) {
  const [first] = days;
  const last = days.at(-1);
  if (!first || !last) return <p className="product-detail-note">Noch keine Preisbeobachtungen.</p>;
  if (days.length === 1) {
    return (
      <div className="price-history-message">
        <p className="product-detail-note">Noch zu wenige Preise für einen Verlauf.</p>
        <p className="product-detail-note">Letzter Preis {formatEuro(last.price)} am {formatDate(last.day)}.</p>
      </div>
    );
  }

  const low = Math.min(...days.map(({ price }) => price));
  const high = Math.max(...days.map(({ price }) => price));
  const start = Date.parse(first.day);
  const width = Date.parse(last.day) - start;
  const points = days.map(({ day, price }) => ({
    day,
    x: 5 + (Date.parse(day) - start) / width * 290,
    y: high === low ? 45 : 80 - (price - low) / (high - low) * 70,
  }));
  const line = points.map((point, index) => {
    const previous = points[index - 1];
    const connected = previous && Date.parse(point.day) - Date.parse(previous.day) === DAY_MS;
    return `${connected ? "L" : "M"}${point.x},${point.y}`;
  }).join(" ");

  return (
    <>
      <svg className="price-history-chart" viewBox="0 0 300 90" aria-hidden="true">
        <path d="M5,85H295" className="price-history-axis" />
        <path d={line} className="price-history-line" />
        {points.map((point) => <circle key={point.day} cx={point.x} cy={point.y} r={3} />)}
      </svg>
      <p className="product-detail-note price-history-dates" aria-hidden="true">
        <time dateTime={first.day}>{formatDate(first.day)}</time>
        <time dateTime={last.day}>{formatDate(last.day)}</time>
      </p>
      <dl className="price-history-values">
        <div><dt>Tiefster Preis</dt><dd>{formatEuro(low)}</dd></div>
        <div><dt>Letzter Preis</dt><dd>{formatEuro(last.price)}</dd></div>
      </dl>
      <table className="sr-only">
        <caption>Tagesbestpreise der letzten 8 Wochen</caption>
        <thead><tr><th scope="col">Datum</th><th scope="col">Preis</th></tr></thead>
        <tbody>
          {days.map(({ day, price }) => <tr key={day}><td>{formatDate(day)}</td><td>{formatEuro(price)}</td></tr>)}
        </tbody>
      </table>
    </>
  );
}

export function PriceHistorySection({ articleId }: { articleId: string }) {
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState<DailyMinimum[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open || days || failed || !ARTICLE_UUID.test(articleId)) return;
    const controller = new AbortController();
    loadPriceHistory(articleId, controller.signal).then(
      (loaded) => { if (!controller.signal.aborted) setDays(loaded); },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => controller.abort();
  }, [articleId, open, days, failed]);

  if (!ARTICLE_UUID.test(articleId)) return null;
  return (
    <details className="price-history" onToggle={(event) => {
      const isOpen = event.currentTarget.open;
      setOpen(isOpen);
      if (!isOpen) setFailed(false);
    }}>
      <summary className="detail-control">
        <ChartLine size={20} aria-hidden="true" />
        <span className="detail-control-copy">
          <strong>Preisverlauf</strong>
          <span className="product-detail-note">Tagesbestpreise der letzten 8 Wochen</span>
        </span>
        <ChevronDown size={18} className="price-history-chevron" aria-hidden="true" />
      </summary>
      {open ? (
        <div className="price-history-body" aria-busy={!days && !failed}>
          {failed
            ? <p className="product-detail-note" role="status">Preisverlauf konnte nicht geladen werden. <button className="link-button history-retry" type="button" onClick={() => setFailed(false)}>Erneut versuchen</button></p>
            : days ? <HistoryValues days={days} /> : <p className="product-detail-note" role="status">Preisverlauf wird geladen …</p>}
        </div>
      ) : null}
    </details>
  );
}
