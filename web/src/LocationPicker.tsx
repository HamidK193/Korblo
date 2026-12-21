import { useLanguage } from "./locales/LanguageProvider";
import { localizeMessage } from "./locales/messages";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, LoaderCircle, LocateFixed, MapPin, MapPinX, X } from "lucide-react";
import { StoreMapSection, type StoreMapData } from "./StoreMapSection";
import { isPlausiblePostcode, locationErrorText, postcodeForCoordinates, postcodeHint } from "./stores";

export type LocationPickerProps = {
  postcode: string;
  onPostcode: (postcode: string) => void;
  radiusKm: number;
  onRadius: (radiusKm: number) => void;
  radiusOptions: number[];
  /** Ortsname zur geladenen PLZ, leer solange unbekannt. */
  placeLabel: string;
  loading: boolean;
  status: string;
  /** Fehler der Marktsuche zur gewählten PLZ (z. B. PLZ unbekannt), sonst leer. */
  error?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Karte mit Filialen unter der Umkreis-Auswahl. */
  map?: StoreMapData;
};

type LocateState = { phase: "idle" } | { phase: "locating" } | { phase: "error"; message: string };

// Standort oben in der Kopfzeile: ein Knopf mit PLZ, Ort und Umkreis; Änderungen in einem kleinen Panel.
export function LocationPicker(props: LocationPickerProps) {
  const { t } = useLanguage();
  const { postcode, onPostcode, radiusKm, onRadius, radiusOptions, placeLabel, loading, status, error = "", open, onOpenChange, map } = props;
  const [draft, setDraft] = useState(postcode);
  const [locate, setLocate] = useState<LocateState>({ phase: "idle" });
  const wrapper = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const canLocate = typeof navigator !== "undefined" && "geolocation" in navigator;

  useEffect(() => {
    if (open) {
      setDraft(postcode);
      setLocate({ phase: "idle" });
    }
    // Nur beim Öffnen übernehmen, sonst springt das Feld beim Tippen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      onOpenChange(false);
      toggle.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, onOpenChange]);

  function changeDraft(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 5);
    setDraft(digits);
    setLocate({ phase: "idle" });
    // Erst eine mögliche PLZ (oder ein leeres Feld) gilt; halbe oder unmögliche Eingaben lassen die Märkte stehen.
    if (isPlausiblePostcode(digits) || digits.length === 0) onPostcode(digits);
  }

  function useDeviceLocation() {
    setLocate({ phase: "locating" });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        postcodeForCoordinates(position.coords.latitude, position.coords.longitude)
          .then((found) => {
            setDraft(found);
            onPostcode(found);
            setLocate({ phase: "idle" });
          })
          .catch((failure: unknown) => setLocate({ phase: "error", message: locationErrorText(failure) }));
      },
      (error) => setLocate({
        phase: "error",
        message: error.code === error.PERMISSION_DENIED
          ? t("location.device.denied")
          : t("location.device.unavailable")
      }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 }
    );
  }

  const hasPostcode = postcode.length === 5;
  const draftApplied = draft.length === 5 && draft === postcode;
  const hint = postcodeHint(draft);
  const failed = hasPostcode && Boolean(error);
  const shownMap = hasPostcode && !failed && map?.center ? map : undefined;
  const close = () => {
    onOpenChange(false);
    toggle.current?.focus();
  };

  return (
    <div
      className="location-wrap"
      ref={wrapper}
      onBlur={(event) => {
        // Panel ohne Fokusfalle: Verlässt der Fokus Knopf und Panel (Tab), schließt es.
        const next = event.relatedTarget as Node | null;
        if (open && next && !wrapper.current?.contains(next)) onOpenChange(false);
      }}
    >
      <button
        ref={toggle}
        type="button"
        className={`location-pill${hasPostcode ? "" : " empty"}${failed ? " error" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="location-panel"
        aria-label={hasPostcode
          ? `${t("location.change", { place: [postcode, placeLabel].filter(Boolean).join(" "), radius: radiusKm })}${failed ? `. ${error}` : ""}`
          : t("location.choose")}
        onClick={() => onOpenChange(!open)}
      >
        {failed ? <MapPinX size={18} aria-hidden="true" /> : <MapPin size={18} aria-hidden="true" />}
        {hasPostcode ? (
          <>
            <span className="location-code">{postcode}</span>
            {placeLabel ? <span className="location-city">{placeLabel}</span> : null}
            <span className="location-radius">{radiusKm} km</span>
          </>
        ) : <span>{t("location.choose.postcode")}</span>}
        <ChevronDown size={16} aria-hidden="true" className="location-chevron" />
      </button>

      {open ? (
        <>
          <div className="location-backdrop" aria-hidden="true" onClick={close} />
          <div className="location-panel" id="location-panel" role="dialog" aria-labelledby="location-panel-title">
            <div className="location-panel-head">
              <h2 id="location-panel-title">{t("location.title")}</h2>
              <button type="button" className="icon-button" aria-label={t("common.close")} onClick={close}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <label className="location-field-label" htmlFor="location-postcode">{t("location.postcode")}</label>
            <div className="location-field">
              <input
                id="location-postcode"
                // „off“ statt „postal-code“: sonst legt der Browser seine Adressliste über das Panel.
                autoComplete="off"
                name="korblo-plz"
                inputMode="numeric"
                pattern="\d{5}"
                placeholder={t("location.placeholder")}
                value={draft}
                aria-invalid={hint ? true : undefined}
                aria-describedby={hint ? "location-postcode-hint" : undefined}
                autoFocus
                onChange={(event) => changeDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (isPlausiblePostcode(draft) || !draft)) close();
                }}
              />
              <span className="location-field-place" aria-live="polite">
                {draftApplied && loading ? <LoaderCircle size={16} className="spin" aria-label={t("location.loading")} /> : null}
                {draftApplied && !loading && placeLabel ? <><Check size={16} aria-hidden="true" /> {placeLabel}</> : null}
              </span>
            </div>

            {hint ? (
              <p id="location-postcode-hint" className={draft.length === 5 ? "location-error" : "location-hint"} role={draft.length === 5 ? "alert" : undefined}>{draft.length === 5 ? t("location.postcode.invalid", { postcode: draft }) : t("location.postcode.length")}</p>
            ) : null}

            {canLocate ? (
              <button type="button" className="location-locate" onClick={useDeviceLocation} disabled={locate.phase === "locating"}>
                {locate.phase === "locating"
                  ? <LoaderCircle size={18} className="spin" aria-hidden="true" />
                  : <LocateFixed size={18} aria-hidden="true" />}
                {locate.phase === "locating" ? t("location.device.loading") : t("location.device")}
              </button>
            ) : null}
            {locate.phase === "error" ? <p className="location-error" role="alert">{localizeMessage(t, locate.message)}</p> : null}

            <fieldset className="location-radius-group">
              <legend className="location-field-label">{t("location.radius")}</legend>
              <div className="segmented">
                {radiusOptions.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={value === radiusKm}
                    className={value === radiusKm ? "active" : undefined}
                    onClick={() => onRadius(value)}
                  >
                    {value} km
                  </button>
                ))}
              </div>
            </fieldset>

            {shownMap ? <StoreMapSection {...shownMap} loading={loading} /> : null}

            {!shownMap || loading ? (
              <p className={failed ? "location-panel-status location-error" : "location-panel-status"} role="status">
                {hasPostcode ? status : t("location.postcode.all")}
              </p>
            ) : null}

            <button type="button" className="location-done" onClick={close}>{t("location.done")}</button>
          </div>
        </>
      ) : null}
    </div>
  );
}
