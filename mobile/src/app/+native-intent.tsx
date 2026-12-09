import { sharedListPath } from '@/lib/share-list';

// Eingehende Links umschreiben: geteilte Listen im Web-Format (https://korblo.de/app/?cart=…)
// öffnen die Vorschau „Liste übernehmen“, sobald solche Links die App erreichen (App Links für
// korblo.de sind noch nicht eingerichtet). Alles andere (korblo://…) bleibt, wie es ist.
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return sharedListPath(path) ?? path;
  } catch {
    return path;
  }
}
