import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, CircleCheck, ReceiptText, X } from "lucide-react";
import {
  FEEDBACK_KINDS,
  MAX_PHOTO_BYTES,
  PHOTO_TYPES,
  dateRange,
  emptyDraft,
  feedbackKind,
  sendFeedback,
  validateFeedback,
  type FeedbackContext,
  type FeedbackDraft,
  type FeedbackKind
} from "./feedback";
import { lazyAuthService, useAuth, type AuthController } from "./useAccount";
import { loadSupabaseClientNow } from "./supabaseClient";
import { LoginPanel } from "./LoginPanel";
import { ReceiptScanDialog } from "./ReceiptScanDialog";
import "./feedback.css";

// Eigene Anmeldung nur, wenn die Seite keine mitgibt (gleiche Supabase-Sitzung im Browser).
const fallbackAuthService = lazyAuthService();

// Große Handyfotos (über 3 MB) oder andere Bildformate als JPEG mit höchstens 2000 px Kantenlänge.
async function preparePhoto(file: File): Promise<Blob> {
  if ((file.type in PHOTO_TYPES && file.size <= MAX_PHOTO_BYTES) || !file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return (await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))) ?? file;
  } catch {
    return file;
  }
}

// Fehler melden oder Vorschlag senden, optional mit Foto als Beleg (docs/KORREKTUREN.md).
// title/intro: andere Überschrift und ein Hinweis über dem Formular (z. B. „Preis melden“ bei Artikeln ohne Preis).
export function FeedbackDialog({ context, initialKind, auth, title = "Fehler melden oder Vorschlag senden", intro, onClose }: {
  context: FeedbackContext;
  initialKind?: FeedbackKind;
  auth?: AuthController;
  title?: string;
  intro?: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const ownAuth = useAuth(auth ? null : fallbackAuthService);
  const account = auth ?? ownAuth;
  const [kind, setKind] = useState<FeedbackKind | null>(initialKind ?? null);
  const [draft, setDraft] = useState<FeedbackDraft>(() => emptyDraft(initialKind ?? "other"));
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  // Schon hochgeladenes Foto (nach einem Fehler beim Senden wiederverwenden)
  const [photoPath, setPhotoPath] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  // „Ganzen Kassenbon scannen“ (viele Preise auf einmal) über dieser Meldung
  const [scanning, setScanning] = useState(false);
  const kinds = FEEDBACK_KINDS.filter((entry) => !entry.offerOnly || context.offer);
  const selected = kind ? feedbackKind(kind) : null;
  const range = dateRange(new Date());

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => opener?.focus();
  }, []);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const update = (patch: Partial<FeedbackDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setError(null);
  };

  const pickPhoto = async (file: File | undefined) => {
    setPhotoPath(undefined);
    setError(null);
    setPhoto(file ? await preparePhoto(file) : null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    if (!kind) return setError("Bitte wähle aus, was nicht stimmt.");
    const current = { ...draft, kind };
    const problem = validateFeedback(current, context, photo);
    if (problem) return setError(problem.message);
    setSending(true);
    const client = await loadSupabaseClientNow();
    if (!client) {
      setSending(false);
      return setError("Melden ist in dieser Version der Website nicht verfügbar.");
    }
    const result = await sendFeedback(client, context, current, { photo, photoPath });
    setSending(false);
    if (result.ok) return setSent(true);
    setPhotoPath(result.photoPath);
    setError(result.message);
  };

  let content;
  if (sent) {
    content = (
      <div className="feedback-done" role="status">
        <CircleCheck size={40} aria-hidden="true" />
        <strong className="display-title">Danke! Wir prüfen deine Meldung.</strong>
        <p className="note center">Erst nach der Prüfung ändert sich etwas an Produkt oder Preis.</p>
        <button className="button button-primary button-block" type="button" onClick={() => ref.current?.close()}>Fertig</button>
      </div>
    );
  } else if (account.state.phase === "loading") {
    content = <p className="note">Anmeldung wird geprüft …</p>;
  } else if (account.state.phase !== "signed-in") {
    content = (
      <div className="feedback-login">
        <p className="feedback-hint">Zum Melden brauchst du ein kostenloses Konto. Melde dich kurz an, danach geht es hier weiter.</p>
        <LoginPanel auth={account} />
      </div>
    );
  } else {
    content = (
      <form className="feedback-form" onSubmit={submit} noValidate>
        {intro ? <p className="feedback-hint">{intro}</p> : null}
        {kind === "price" ? (
          <button className="link-button receipt-entry" type="button" aria-haspopup="dialog" onClick={() => setScanning(true)}>
            <ReceiptText size={16} aria-hidden="true" /> Viele Preise auf einmal? Ganzen Kassenbon scannen
          </button>
        ) : null}
        <fieldset className="feedback-kinds">
          <legend className="field-label">Was stimmt nicht?</legend>
          {kinds.map((entry) => (
            <label key={entry.kind} className={`feedback-kind${kind === entry.kind ? " active" : ""}`}>
              <input
                type="radio"
                name="feedback-kind"
                value={entry.kind}
                checked={kind === entry.kind}
                onChange={() => {
                  setKind(entry.kind);
                  setError(null);
                }}
              />
              <span>{entry.label}</span>
            </label>
          ))}
        </fieldset>

        {selected?.field === "price" ? (
          <label className="field">
            <span className="field-label">{selected.fieldLabel}</span>
            <input className="text-input" inputMode="decimal" autoComplete="off" placeholder={selected.placeholder} value={draft.suggestedPrice} onChange={(event) => update({ suggestedPrice: event.target.value })} />
          </label>
        ) : null}
        {selected?.field === "date" ? (
          <label className="field">
            <span className="field-label">{selected.fieldLabel}</span>
            <input className="text-input" type="date" min={range.min} max={range.max} value={draft.suggestedDate} onChange={(event) => update({ suggestedDate: event.target.value })} />
          </label>
        ) : null}
        {selected?.field === "text" ? (
          <label className="field">
            <span className="field-label">{selected.fieldLabel}</span>
            <input className="text-input" maxLength={200} placeholder={selected.placeholder} value={draft.suggestedText} onChange={(event) => update({ suggestedText: event.target.value })} />
          </label>
        ) : null}

        <label className="field">
          <span className="field-label">Nachricht</span>
          <textarea
            className="text-input feedback-message"
            rows={3}
            maxLength={1000}
            placeholder={selected?.offerOnly ? "Optional, z. B. „Im Markt gilt wieder der Normalpreis.“" : "Was ist dir aufgefallen?"}
            value={draft.message}
            onChange={(event) => update({ message: event.target.value })}
          />
        </label>

        <div className="feedback-photo">
          <span className="field-label">Foto (optional)</span>
          <p className="note">Tipp: Ein Foto vom Produkt oder vom Preisschild hilft uns, deine Meldung schnell zu prüfen.</p>
          {preview ? (
            <div className="feedback-photo-preview">
              <img src={preview} alt="Ausgewähltes Foto" />
              <button className="link-button" type="button" onClick={() => void pickPhoto(undefined)}>Foto entfernen</button>
            </div>
          ) : (
            <label className="button button-soft feedback-photo-pick">
              <Camera size={18} aria-hidden="true" /> Foto hinzufügen
              <input
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  void pickPhoto(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
          )}
        </div>

        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="button button-primary button-block" type="submit" disabled={sending}>
          {sending ? "Wird gesendet …" : "Meldung senden"}
        </button>
        <p className="note center">Wir prüfen jede Meldung, bevor sich etwas ändert.</p>
      </form>
    );
  }

  return (
    <>
    <dialog
      ref={ref}
      className="sheet feedback-sheet"
      aria-labelledby="feedback-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
    >
      <div className="sheet-body">
        <div className="sheet-top">
          <button className="round-button" type="button" onClick={() => ref.current?.close()} aria-label="Schließen">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p className="kicker-plain">{[context.productName, context.retailerName].filter(Boolean).join(" · ")}</p>
        <h2 id="feedback-title" className="display-title feedback-title">{title}</h2>
        {content}
      </div>
    </dialog>
    {/* Außerhalb des Melde-Dialogs, damit dessen onClose nicht beim Schließen des Bons auslöst. */}
    {scanning ? <ReceiptScanDialog auth={account} onClose={() => setScanning(false)} /> : null}
    </>
  );
}
