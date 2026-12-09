// Zeitlimit für Netz- und Standortabfragen: React Native kennt bei fetch und GPS kein Standard-Timeout,
// im Funkloch oder hinter einer WLAN-Anmeldeseite würde die App sonst endlos warten.
export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`Keine Antwort nach ${Math.round(ms / 1000)} s`);
    this.name = 'TimeoutError';
  }
}

// Wie `promise`, aber spätestens nach `ms` mit TimeoutError abgelehnt. `onTimeout` bricht z. B. die
// laufende Abfrage ab (AbortController); ein späteres Ergebnis wird ignoriert.
export function withTimeout<T>(promise: Promise<T>, ms: number, onTimeout?: () => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      onTimeout?.();
      reject(new TimeoutError(ms));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
