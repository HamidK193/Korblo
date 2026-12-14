// Beim App-Start wartet die große Preisabfrage (alle Preise für Suche, Angebote, Korb) auf die Startreihen, damit die
// Bilder der ersten Reihen nicht mit 2 MB Preisdaten um die Leitung konkurrieren (docs/APP_ABGLEICH.md „Start“, wie
// die Website): 3 s nach der Antwort von start_page, sofort nach einem Fehler oder beim Öffnen eines Produkts,
// spätestens nach 10 s. Gespeicherte Preise zeigt die App währenddessen wie bisher.
export const START_GATE_AFTER_ANSWER_MS = 3_000;
export const START_GATE_MAX_MS = 10_000;

let opened = false;
let open: () => void = () => undefined;
let gate = new Promise<void>((resolve) => { open = resolve; });

export function openStartGate(afterMs = 0) {
  if (opened) return;
  if (afterMs > 0) {
    setTimeout(() => openStartGate(), afterMs);
    return;
  }
  opened = true;
  open();
}

export function waitForStartGate(maxMs = START_GATE_MAX_MS): Promise<void> {
  if (opened) return Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const latest = new Promise<void>((resolve) => { timer = setTimeout(resolve, maxMs); });
  return Promise.race([gate, latest]).then(() => clearTimeout(timer));
}

// Nur für Tests.
export function resetStartGate() {
  opened = false;
  gate = new Promise<void>((resolve) => { open = resolve; });
}
