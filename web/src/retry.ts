// Größere Abfragen (Katalog, Produkte) brauchen oft 1–3 s; während die App startet, reißen sie die Zeitgrenze
// der Datenbank (Fehler 57014). Dann nach kurzer Pause noch zweimal versuchen, statt aufzugeben.
const STATEMENT_TIMEOUT = "57014";

export async function retryOnTimeout<T extends { error: { code?: string } | null }>(
  run: () => PromiseLike<T>,
  signal: AbortSignal | undefined,
  { tries = 3, waitMs = 800 }: { tries?: number; waitMs?: number } = {}
): Promise<T> {
  let result = await run();
  for (let attempt = 1; attempt < tries && result.error?.code === STATEMENT_TIMEOUT && !signal?.aborted; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, waitMs * attempt));
    if (signal?.aborted) break;
    result = await run();
  }
  return result;
}
