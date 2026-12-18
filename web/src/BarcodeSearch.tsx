import { useEffect, useRef, useState } from "react";
import { ScanLine, X } from "lucide-react";

type Detector = { detect: (video: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type BarcodeWindow = Window & { BarcodeDetector?: new (options: { formats: string[] }) => Detector };

export function BarcodeSearch({ onFind }: { onFind: (code: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState(false);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState("");
  const Detector = (window as BarcodeWindow).BarcodeDetector;

  useEffect(() => {
    if (!camera || !Detector) return;
    let active = true;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    async function read(detector: Detector) {
      if (!active || !video.current) return;
      try {
        const match = (await detector.detect(video.current)).find((item) => /^\d{8,14}$/.test(item.rawValue));
        if (!active) return;
        if (match) {
          dialog.current?.close();
          onFind(match.rawValue);
          return;
        }
      } catch {
        // Das Video liefert beim Start eventuell noch kein Bild.
      }
      timer = window.setTimeout(() => void read(detector), 250);
    }
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } }).then(async (result) => {
      stream = result;
      if (!active || !video.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      video.current.srcObject = result;
      await video.current.play();
      if (active) void read(new Detector({ formats: ["ean_8", "ean_13", "upc_a", "upc_e", "itf"] }));
    }).catch(() => {
      if (active) {
        setCamera(false);
        setFailed(true);
      }
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [camera, Detector, onFind]);

  return (
    <>
      <button className="round-button barcode-trigger" type="button" aria-label="Barcode suchen" aria-haspopup="dialog" onClick={() => {
        setCode("");
        setFailed(false);
        dialog.current?.showModal();
      }}><ScanLine size={20} aria-hidden="true" /></button>
      <dialog ref={dialog} className="sheet" aria-labelledby="barcode-title" onClose={() => setCamera(false)}>
        <form className="sheet-body barcode-sheet" onSubmit={(event) => {
          event.preventDefault();
          if (!/^\d{8,14}$/.test(code)) return;
          dialog.current?.close();
          onFind(code);
        }}>
          <div className="sheet-top"><button className="round-button" type="button" aria-label="Schließen" onClick={() => dialog.current?.close()}><X size={20} /></button></div>
          <h2 id="barcode-title" className="display-title">Barcode suchen</h2>
          {camera ? <video ref={video} muted playsInline aria-label="Kameravorschau" /> : Detector && navigator.mediaDevices ? (
            <button type="button" className="button button-outline" onClick={() => setCamera(true)}>Barcode scannen</button>
          ) : null}
          {failed ? <p role="status">Die Kamera ist gerade nicht verfügbar.</p> : null}
          <label>Barcode-Nummer <input type="text" inputMode="numeric" pattern="[0-9]{8,14}" maxLength={14} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} /></label>
          <button type="submit" className="button button-primary">Artikel suchen</button>
        </form>
      </dialog>
    </>
  );
}
