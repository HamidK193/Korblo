import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, LoaderCircle, LocateFixed, MapPin, X } from "lucide-react";
import { postcodeForCoordinates } from "./stores";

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
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type LocateState = { phase: "idle" } | { phase: "locating" } | { phase: "error"; message: string };

// Standort oben in der Kopfzeile: ein Knopf mit PLZ, Ort und Umkreis; Änderungen in einem kleinen Panel.
export function LocationPicker(props: LocationPickerProps) {
  const { postcode, onPostcode, radiusKm, onRadius, radiusOptions, placeLabel, loading, status, open, onOpenChange } = props;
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
    // Erst eine vollständige PLZ (oder ein leeres Feld) gilt; halbe Eingaben lassen die Märkte stehen.
    if (digits.length === 5 || digits.length === 0) onPostcode(digits);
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
          .catch((error: Error) => setLocate({ phase: "error", message: error.message }));
      },
      (error) => setLocate({
        phase: "error",
        message: error.code === error.PERMISSION_DENIED
          ? "Standortfreigabe abgelehnt – gib einfach deine PLZ ein."
          : "Standort nicht verfügbar – gib einfach deine PLZ ein."
      }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 }
    );
  }

  const hasPostcode = postcode.length === 5;
  const draftApplied = draft.length === 5 && draft === postcode;
  const close = () => {
    onOpenChange(false);
    toggle.current?.focus();
  };

  return (
    <div className="location-wrap" ref={wrapper}>
      <button
        ref={toggle}
        type="button"
        className={`location-pill${hasPostcode ? "" : " empty"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="location-panel"
        aria-label={hasPostcode
          ? `Standort: ${postcode}${placeLabel ? ` ${placeLabel}` : ""}, Umkreis ${radiusKm} km. Ändern`
          : "Standort wählen"}
        onClick={() => onOpenChange(!open)}
      >
        <MapPin size={18} aria-hidden="true" />
        {hasPostcode ? (
          <>
            <span className="location-code">{postcode}</span>
            {placeLabel ? <span className="location-city">{placeLabel}</span> : null}
            <span className="location-radius">{radiusKm} km</span>
          </>
        ) : <span>PLZ wählen</span>}
        <ChevronDown size={16} aria-hidden="true" className="location-chevron" />
      </button>

      {open ? (
        <>
          <div className="location-backdrop" aria-hidden="true" onClick={close} />
          <div className="location-panel" id="location-panel" role="dialog" aria-labelledby="location-panel-title">
            <div className="location-panel-head">
              <h2 id="location-panel-title">Wo kaufst du ein?</h2>
              <button type="button" className="icon-button" aria-label="Schließen" onClick={close}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <label className="location-field-label" htmlFor="location-postcode">Postleitzahl</label>
            <div className="location-field">
              <input
                id="location-postcode"
                // „off“ statt „postal-code“: sonst legt der Browser seine Adressliste über das Panel.
                autoComplete="off"
                name="korblo-plz"
                inputMode="numeric"
                pattern="\d{5}"
                placeholder="z. B. 10115"
                value={draft}
                autoFocus
                onChange={(event) => changeDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && draft.length === 5) close();
                }}
              />
              <span className="location-field-place" aria-live="polite">
                {draftApplied && loading ? <LoaderCircle size={16} className="spin" aria-label="Ort wird gesucht" /> : null}
                {draftApplied && !loading && placeLabel ? <><Check size={16} aria-hidden="true" /> {placeLabel}</> : null}
              </span>
            </div>

            {canLocate ? (
              <button type="button" className="location-locate" onClick={useDeviceLocation} disabled={locate.phase === "locating"}>
                {locate.phase === "locating"
                  ? <LoaderCircle size={18} className="spin" aria-hidden="true" />
                  : <LocateFixed size={18} aria-hidden="true" />}
                {locate.phase === "locating" ? "Standort wird ermittelt …" : "Meinen Standort verwenden"}
              </button>
            ) : null}
            {locate.phase === "error" ? <p className="location-error" role="alert">{locate.message}</p> : null}

            <fieldset className="location-radius-group">
              <legend className="location-field-label">Umkreis</legend>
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

            <p className="location-panel-status" role="status">{hasPostcode ? status : "Ohne PLZ zählen die Preise aller Märkte."}</p>

            <button type="button" className="location-done" onClick={close}>Fertig</button>
          </div>
        </>
      ) : null}
    </div>
  );
}
