import { useEffect, useRef, useState } from "react";
import { Camera, CircleCheck, ImageUp, LoaderCircle, Lock, Search, X } from "lucide-react";
import { MAX_CATALOG_SEARCH_LENGTH, loadCatalogPage, type CatalogArticle } from "./articleCatalog";
import { formatEuro } from "./format";
import { LoginPanel } from "./LoginPanel";
import { useLanguage } from "./locales/LanguageProvider";
import { numberMessage } from "./locales/messages";
import { recognizeReceipt, type OcrProgress } from "./receiptOcr";
import {
  MAX_RECEIPT_PHOTO_BYTES,
  NETTO_CHAIN,
  NETTO_MEMBERS,
  RECEIPT_CHAINS,
  candidateLabel,
  draftItems,
  initialReceiptChoice,
  previewReceipt,
  purchaseDateProblem,
  purchaseDateRange,
  receiptChain,
  receiptDraftProblem,
  receiptNettoMember,
  receiptRetailerId,
  submitReceipt,
  unknownChainHint,
  type NettoMemberId,
  type ReceiptDraftItem,
  type ReceiptPreview
} from "./receipts";
import { ChainLogo } from "./ui";
import { lazyAuthService, useAuth, type AuthController } from "./useAccount";
import { loadSupabaseClientNow } from "./supabaseClient";
import "./feedback.css";
import "./receipt.css";

const fallbackAuthService = lazyAuthService();

// Beleg-Foto immer als JPEG, höchstens 2000 px Kantenlänge und 3 MB (Bucket receipt-photos).
async function prepareReceiptPhoto(file: Blob): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    for (const [edge, quality] of [[2000, 0.85], [1600, 0.75], [1200, 0.7]] as const) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= MAX_RECEIPT_PHOTO_BYTES) {
        bitmap.close();
        return blob;
      }
    }
    bitmap.close();
  } catch {
    // Format, das der Browser nicht lesen kann (z. B. HEIC außerhalb von Safari)
  }
  return file.type === "image/jpeg" && file.size <= MAX_RECEIPT_PHOTO_BYTES ? file : null;
}

function formatQuantity(item: ReceiptDraftItem["item"]) {
  if (item.is_weighed) {
    return `${item.quantity.toLocaleString("de-DE", { maximumFractionDigits: 3 })} kg × ${formatEuro(item.unit_price)}/kg`;
  }
  return item.quantity > 1 ? `${item.quantity} × ${formatEuro(item.unit_price)}` : formatEuro(item.unit_price);
}

const SKIP_REASONS = ["total", "after_total", "deposit", "meta", "date", "address", "header", "text", "discount", "storno"] as const;

function isSkipReason(reason: string): reason is typeof SKIP_REASONS[number] {
  return SKIP_REASONS.some((known) => known === reason);
}

type Step =
  | { name: "photo" }
  | { name: "reading"; progress: OcrProgress }
  | { name: "lines"; lines: string[] }
  | { name: "review" }
  | { name: "done" };

// Ganzen Kassenbon scannen (docs/KASSENBON.md): Foto → Texterkennung im Browser → Vorschau vom Server →
// Positionen prüfen → Foto hochladen und Bon senden. Preise erscheinen erst nach der Prüfung.
export function ReceiptScanDialog({ auth, onClose }: { auth?: AuthController; onClose: () => void }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const alive = useRef(true);
  const ownAuth = useAuth(auth ? null : fallbackAuthService);
  const account = auth ?? ownAuth;
  const [step, setStep] = useState<Step>({ name: "photo" });
  const [original, setOriginal] = useState<Blob | null>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoPath, setPhotoPath] = useState<string | undefined>();
  const [lines, setLines] = useState<string[]>([]);
  const [preview, setPreview] = useState<ReceiptPreview | null>(null);
  // Eintrag der Marktwahl (retailers.id oder „netto“) und bei Netto die Firma (Antwort auf „Welcher Netto?“).
  const [choice, setChoice] = useState<string | null>(null);
  const [nettoMember, setNettoMember] = useState<NettoMemberId | null>(null);
  const [purchasedOn, setPurchasedOn] = useState("");
  const [items, setItems] = useState<ReceiptDraftItem[]>([]);
  const [touched, setTouched] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const range = purchaseDateRange();

  useEffect(() => {
    alive.current = true;
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      alive.current = false;
      opener?.focus();
    };
  }, []);

  useEffect(() => {
    if (!original) return setPhotoUrl(null);
    const url = URL.createObjectURL(original);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [original]);

  const close = () => ref.current?.close();

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) return setError(t("receipt.photo.requiredType"));
    const prepared = await prepareReceiptPhoto(file);
    if (!prepared) return setError(t("receipt.photo.formats"));
    setOriginal(file);
    setPhoto(prepared);
    setPhotoPath(undefined);
    setPreview(null);
    setStep({ name: "reading", progress: { phase: "loading", progress: 0 } });
    try {
      const recognized = await recognizeReceipt(file, (progress) => {
        if (alive.current) setStep({ name: "reading", progress });
      });
      if (!alive.current) return;
      setLines(recognized);
      setStep({ name: "lines", lines: recognized });
    } catch {
      if (!alive.current) return;
      setError(t("receipt.ocr.failed"));
      setStep({ name: "photo" });
    }
  };

  const loadPreview = async (retailer: string | null) => {
    setBusy(true);
    setError(null);
    const client = await loadSupabaseClientNow();
    if (!client) {
      setBusy(false);
      return setError(t("receipt.unavailable"));
    }
    const result = await previewReceipt(client, lines, retailer, t);
    if (!alive.current) return;
    setBusy(false);
    if (!result.ok) return setError(result.message);
    const next = result.preview;
    setPreview(next);
    // Erste Vorschau: Kette (und bei Netto die Firma) aus Bon und Server; danach gilt die Wahl des Nutzers.
    if (retailer === null) {
      const initial = initialReceiptChoice(next, lines);
      setChoice(initial.choice);
      setNettoMember(initial.member);
    }
    setPurchasedOn((current) => current || next.purchased_on || "");
    setItems(draftItems(next));
    setTouched(false);
    setEditing(null);
    setStep({ name: "review" });
  };

  // Andere Kette gewählt: neu prüfen, damit gemerkte Zuordnungen dieser Kette greifen (nur solange nichts geändert ist).
  const refreshFor = (retailer: string) => {
    if (!touched && preview?.retailer_id !== retailer) void loadPreview(retailer);
  };

  const chooseChain = (id: string) => {
    setChoice(id);
    setError(null);
    if (id !== NETTO_CHAIN) return refreshFor(id);
    // Netto: Firma vom Bon übernehmen, wenn sie eindeutig ist; sonst fragen.
    const member = nettoMember ?? (preview ? receiptNettoMember(preview, lines) : null);
    setNettoMember(member);
    if (member) refreshFor(member);
  };

  const chooseNettoMember = (member: NettoMemberId) => {
    setNettoMember(member);
    setError(null);
    refreshFor(member);
  };

  const updateItem = (index: number, patch: Partial<ReceiptDraftItem>) => {
    setItems((current) => current.map((entry, position) => (position === index ? { ...entry, ...patch } : entry)));
    setTouched(true);
    setError(null);
  };

  // Web hat keine Filialwahl; bei Netto gilt daher die Firma aus Bon oder Netto-Frage.
  const retailerId = receiptRetailerId(choice, nettoMember);
  const draft = { retailerId, storeId: null, purchasedOn, items };
  const problem = receiptDraftProblem(draft, undefined, t);

  const send = async () => {
    if (busy) return;
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const client = await loadSupabaseClientNow();
    if (!client) {
      setBusy(false);
      return setError(t("receipt.unavailable"));
    }
    const result = await submitReceipt(client, draft, { photo, photoPath, t });
    if (!alive.current) return;
    setBusy(false);
    if (result.ok) return setStep({ name: "done" });
    setPhotoPath(result.photoPath);
    setError(result.message);
  };

  const restart = () => {
    setStep({ name: "photo" });
    setOriginal(null);
    setPhoto(null);
    setPhotoPath(undefined);
    setLines([]);
    setPreview(null);
    setItems([]);
    setChoice(null);
    setNettoMember(null);
    setPurchasedOn("");
    setError(null);
  };

  let content;
  if (step.name === "done") {
    content = (
      <div className="feedback-done" role="status">
        <CircleCheck size={40} aria-hidden="true" />
        <strong className="display-title">{t("receipt.success")}</strong>
        <p className="note center">{t("receipt.photo.deleted")}</p>
        <button className="button button-primary button-block" type="button" onClick={close}>{t("common.done")}</button>
      </div>
    );
  } else if (account.state.phase === "loading") {
    content = <p className="note">{t("alert.account.loading")}</p>;
  } else if (account.state.phase !== "signed-in") {
    content = (
      <div className="feedback-login">
        <p className="feedback-hint">{t("receipt.account.required")}</p>
        <LoginPanel auth={account} />
      </div>
    );
  } else if (step.name === "photo") {
    content = (
      <div className="receipt-step">
        <p className="feedback-hint">
          {t("receipt.photo.instructions")}
        </p>
        <div className="receipt-pick">
          <label className="button button-primary">
            <Camera size={18} aria-hidden="true" /> {t("receipt.photo.take")}
            <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ""; }} />
          </label>
          <label className="button button-outline">
            <ImageUp size={18} aria-hidden="true" /> {t("receipt.photo.choose")}
            <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/*" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ""; }} />
          </label>
        </div>
        <p className="note">{t("receipt.ocr.privacy")}</p>
      </div>
    );
  } else if (step.name === "reading") {
    content = (
      <div className="receipt-step" role="status" aria-live="polite">
        {photoUrl ? <img className="receipt-thumb" src={photoUrl} alt={t("receipt.photo.alt")} /> : null}
        <p className="receipt-progress"><LoaderCircle className="spin" size={18} aria-hidden="true" /> {t(step.progress.phase === "loading" ? "receipt.ocr.loading" : "receipt.ocr.reading")}</p>
        <progress className="receipt-bar" max={1} value={step.progress.progress} aria-label={t(step.progress.phase === "loading" ? "receipt.ocr.loading" : "receipt.ocr.reading")} />
      </div>
    );
  } else if (step.name === "lines") {
    const count = step.lines.filter((line) => line.trim()).length;
    content = (
      <div className="receipt-step">
        {photoUrl ? <img className="receipt-thumb" src={photoUrl} alt={t("receipt.photo.alt")} /> : null}
        {count ? (
          <>
            <strong>{numberMessage(t, "receipt.ocr.lines.one", "receipt.ocr.lines.other", count)}</strong>
            <details className="receipt-details">
              <summary>{t("receipt.ocr.lines.view")}</summary>
              <pre>{step.lines.join("\n")}</pre>
            </details>
            <button className="button button-primary button-block" type="button" disabled={busy} onClick={() => void loadPreview(null)}>
              {t(busy ? "receipt.preview.loading" : "receipt.preview.open")}
            </button>
            <p className="note center">{t("receipt.preview.privacy")}</p>
          </>
        ) : (
          <p className="form-error">{t("receipt.preview.noText")}</p>
        )}
        <button className="link-button" type="button" onClick={restart}>{t("receipt.photo.other")}</button>
      </div>
    );
  } else {
    const hint = preview ? unknownChainHint(preview, t) : null;
    const dateProblem = purchaseDateProblem(purchasedOn, undefined, t);
    const skipped = preview?.skipped ?? [];
    content = (
      <div className="receipt-step">
        <fieldset className="receipt-chains">
          <legend className="field-label">{t("receipt.store")}</legend>
          {hint ? <p className="feedback-hint">{hint}</p> : null}
          <div className="receipt-chain-grid">
            {RECEIPT_CHAINS.filter((chain) => chain.chainId).map((chain) => (
              <button
                key={chain.retailerId}
                type="button"
                className={`receipt-chain${choice === chain.retailerId ? " active" : ""}`}
                aria-pressed={choice === chain.retailerId}
                disabled={busy}
                onClick={() => chooseChain(chain.retailerId)}
              >
                <ChainLogo chainId={chain.chainId} name={chain.name} size="md" />
                <span>{chain.name}</span>
              </button>
            ))}
          </div>
          <label className="field">
            <span className="note">{t("receipt.store.other")}</span>
            <select
              className="text-input"
              value={receiptChain(choice)?.chainId ? "" : choice ?? ""}
              disabled={busy}
              onChange={(event) => event.target.value && chooseChain(event.target.value)}
            >
              <option value="">{t("receipt.store.choose")}</option>
              {RECEIPT_CHAINS.filter((chain) => !chain.chainId).map((chain) => (
                <option key={chain.retailerId} value={chain.retailerId}>{chain.name}</option>
              ))}
            </select>
          </label>
        </fieldset>

        {choice === NETTO_CHAIN ? (
          <fieldset className="receipt-chains">
            <legend className="field-label">{t("receipt.store.netto")}</legend>
            <p className="note">{t("receipt.store.netto.hint")}</p>
            <div className="receipt-options">
              {NETTO_MEMBERS.map((member) => (
                <button
                  key={member.retailerId}
                  type="button"
                  className={`receipt-option${nettoMember === member.retailerId ? " active" : ""}`}
                  aria-pressed={nettoMember === member.retailerId}
                  disabled={busy}
                  onClick={() => chooseNettoMember(member.retailerId)}
                >
                  {member.name}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        <label className="field">
          <span className="field-label">{t("receipt.date")}</span>
          <input className="text-input" type="date" min={range.min} max={range.max} value={purchasedOn} onChange={(event) => { setPurchasedOn(event.target.value); setError(null); }} />
          {purchasedOn && dateProblem ? <span className="form-error">{dateProblem}</span> : null}
        </label>

        <div className="receipt-items">
          <span className="field-label">{t("receipt.items", { count: items.filter((entry) => !entry.dropped).length })}</span>
          {items.length ? null : <p className="note">{t("receipt.items.empty")}</p>}
          {items.map((entry, index) => (
            <ReceiptItemRow
              key={`${entry.item.position}-${entry.item.line_text}`}
              entry={entry}
              editing={editing === index}
              onEdit={() => setEditing(editing === index ? null : index)}
              onChange={(patch) => updateItem(index, patch)}
            />
          ))}
        </div>

        {skipped.length ? (
          <details className="receipt-details">
            <summary>{t("receipt.items.skipped", { count: skipped.length })}</summary>
            <ul>
              {skipped.map((line, index) => (
                <li key={index}>{line.line_text}{isSkipReason(line.reason) ? <span className="muted"> · {t(`receipt.skip.${line.reason}`)}</span> : null}</li>
              ))}
            </ul>
          </details>
        ) : null}

        <div className="receipt-info">
          <Lock size={16} aria-hidden="true" />
          <p>
            {t("receipt.review.privacy")}
          </p>
        </div>

        {error ? <p className="form-error" role="alert">{error}</p> : problem ? <p className="note">{problem}</p> : null}
        <button className="button button-primary button-block" type="button" disabled={busy || Boolean(problem)} onClick={() => void send()}>
          {t(busy ? "receipt.sending" : "receipt.send")}
        </button>
        <button className="link-button" type="button" disabled={busy} onClick={restart}>{t("receipt.photo.other")}</button>
      </div>
    );
  }

  return (
    <dialog
      ref={ref}
      className="sheet feedback-sheet receipt-sheet"
      aria-labelledby="receipt-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) close();
      }}
    >
      <div className="sheet-body">
        <div className="sheet-top">
          <button className="round-button" type="button" onClick={close} aria-label={t("common.close")}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <h2 id="receipt-title" className="display-title feedback-title">{t("detail.scan")}</h2>
        {error && step.name !== "review" ? <p className="form-error" role="alert">{error}</p> : null}
        {content}
      </div>
    </dialog>
  );
}

// Eine Position: erkannter Name, Menge und Preis, gewählter Artikel; ändern oder weglassen.
function ReceiptItemRow({ entry, editing, onEdit, onChange }: {
  entry: ReceiptDraftItem;
  editing: boolean;
  onEdit: () => void;
  onChange: (patch: Partial<ReceiptDraftItem>) => void;
}) {
  const { t } = useLanguage();
  const { item, article, dropped } = entry;
  return (
    <div className={`receipt-item${dropped ? " dropped" : ""}`}>
      <div className="receipt-item-head">
        <div className="receipt-item-copy">
          <strong>{item.name}</strong>
          <span className="muted">{formatQuantity(item)}</span>
          {item.discount ? <span className="muted">{t("receipt.item.discount", { price: formatEuro(item.discount) })}</span> : null}
        </div>
        <button className="link-button" type="button" onClick={() => onChange({ dropped: !dropped })}>
          {t(dropped ? "receipt.item.restore" : "receipt.item.skip")}
        </button>
      </div>
      {dropped ? null : (
        <div className="receipt-item-article">
          {article ? (
            <span className="receipt-article">{article.label}</span>
          ) : (
            <span className="tag tag-warn">{t("receipt.item.unmatched")}</span>
          )}
          <button className="link-button" type="button" aria-expanded={editing} onClick={onEdit}>
            {t(editing ? "common.done" : article ? "common.change" : "receipt.item.choose")}
          </button>
        </div>
      )}
      {editing && !dropped ? (
        <ArticleChooser
          entry={entry}
          onChoose={(choice) => {
            onChange({ article: choice });
            onEdit();
          }}
        />
      ) : null}
    </div>
  );
}

// Andere Vorschläge oder normale Katalogsuche (nur geprüfte Katalogartikel).
function ArticleChooser({ entry, onChoose }: { entry: ReceiptDraftItem; onChoose: (choice: ReceiptDraftItem["article"]) => void }) {
  const { t } = useLanguage();
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<CatalogArticle[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");

  useEffect(() => {
    const query = term.trim();
    if (query.length < 2) {
      setResults([]);
      setState("idle");
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setState("loading");
      loadCatalogPage(query.slice(0, MAX_CATALOG_SEARCH_LENGTH), "", "", null, controller.signal)
        .then((page) => {
          setResults(page.articles.slice(0, 8));
          setState("idle");
        })
        .catch(() => {
          if (!controller.signal.aborted) setState("error");
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term]);

  const option = (id: string, label: string) => (
    <li key={id}>
      <button type="button" className={`receipt-option${entry.article?.id === id ? " active" : ""}`} onClick={() => onChoose({ id, label })}>
        {label}
      </button>
    </li>
  );

  return (
    <div className="receipt-chooser">
      {entry.item.candidates.length ? (
        <ul className="receipt-options" aria-label={t("receipt.item.suggestions")}>
          {entry.item.candidates.map((candidate) => option(candidate.article_id, candidateLabel(candidate)))}
        </ul>
      ) : (
        <p className="note">{t("receipt.item.noSuggestions")}</p>
      )}
      <label className="receipt-search">
        <Search size={16} aria-hidden="true" />
        <input
          className="text-input"
          type="search"
          placeholder={t("receipt.item.search")}
          aria-label={t("search.catalog.search")}
          maxLength={MAX_CATALOG_SEARCH_LENGTH}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
      </label>
      {state === "loading" ? <p className="note">{t("receipt.item.searching")}</p> : null}
      {state === "error" ? <p className="note">{t("receipt.item.search.failed")}</p> : null}
      {results.length ? (
        <ul className="receipt-options" aria-label={t("receipt.item.results")}>
          {results.map((article) => option(article.article_id, candidateLabel(article)))}
        </ul>
      ) : null}
      {entry.article ? (
        <button className="link-button" type="button" onClick={() => onChoose(null)}>{t("receipt.item.none")}</button>
      ) : null}
    </div>
  );
}
