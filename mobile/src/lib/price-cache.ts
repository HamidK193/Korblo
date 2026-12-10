import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

// Zwischenspeicher der zuletzt geladenen echten Preise (für die Nutzung ohne Verbindung), als Text.
// Er wächst mit dem Angebot auf mehrere MB und liegt deshalb als JSON-Datei im Dokumentenordner der
// App statt in AsyncStorage: dort liest Android einen Eintrag nur bis etwa 2 MB (alles zusammen etwa
// 6 MB), und ein zu großer Eintrag ließe die App ohne Offline-Preise starten.
// Dokumentenordner statt Cache-Ordner: den Cache-Ordner leert Android bei knappem Speicher, dann gäbe
// es ohne Verbindung nur Demo-Preise. Die Datei wird bei jedem Laden ersetzt (bleibt eine Datei) und
// verschwindet wie bisher mit „Daten löschen“ in den Android-Einstellungen.
// Kleine Daten (Listen, Einstellungen) bleiben in AsyncStorage. Im Web gibt es kein Dateisystem:
// dort bleibt auch der Zwischenspeicher in AsyncStorage.

// Früherer AsyncStorage-Eintrag; wird beim ersten Lesen einmalig in die Datei umgezogen.
export const LEGACY_PRICE_CACHE_KEY = 'preisfuchs-prices-v1';
export const PRICE_CACHE_FILE = 'preisfuchs-prices-v1.json';

const useFiles = Platform.OS !== 'web';

function cacheFile(): File {
  return new File(Paths.document, PRICE_CACHE_FILE);
}

function warn(message: string, error: unknown) {
  // nosemgrep: javascript.lang.security.audit.unsafe-formatstring.unsafe-formatstring -- eigener Text, nur Entwickler-Log
  console.warn(`Preis-Zwischenspeicher: ${message}`, error);
}

// Lesen, Schreiben und Umziehen nacheinander: kein halber Stand durch zwei gleichzeitige Ladevorgänge,
// und gelesen wird immer der zuletzt geschriebene Stand.
let queue: Promise<unknown> = Promise.resolve();

function serial<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task);
  queue = next.catch(() => undefined);
  return next;
}

// Gespeicherter Zwischenspeicher oder undefined (keiner da oder nicht lesbar: dann Netz bzw. Demo).
export function readStoredPriceCache(): Promise<string | undefined> {
  return serial(async () => {
    if (!useFiles) return (await AsyncStorage.getItem(LEGACY_PRICE_CACHE_KEY).catch(() => null)) ?? undefined;
    try {
      const file = cacheFile();
      if (file.exists) return await file.text();
    } catch (error) {
      warn('Datei nicht lesbar', error);
      return undefined;
    }
    return migrateLegacy();
  });
}

// Schreibt atomar (temporäre Datei, dann umbenennen): ein Abbruch mittendrin lässt den alten Stand
// stehen. Fehler werden nur gemeldet; die App arbeitet mit den gerade geladenen Preisen weiter.
export function writeStoredPriceCache(text: string): Promise<boolean> {
  return serial(() => writeNow(text));
}

async function writeNow(text: string): Promise<boolean> {
  if (!useFiles) {
    return AsyncStorage.setItem(LEGACY_PRICE_CACHE_KEY, text).then(() => true, (error: unknown) => {
      warn('nicht gespeichert', error);
      return false;
    });
  }
  const temp = new File(Paths.document, `${PRICE_CACHE_FILE}.tmp`);
  try {
    await temp.write(text);
    await temp.move(cacheFile(), { overwrite: true });
    return true;
  } catch (error) {
    warn('nicht gespeichert', error);
    try {
      if (temp.exists) temp.delete();
    } catch {
      // Die temporäre Datei wird beim nächsten Schreiben ohnehin überschrieben.
    }
    return false;
  }
}

// Einmaliger Umzug aus AsyncStorage: lesen, als Datei schreiben, Eintrag entfernen. Scheitert das
// Schreiben, bleibt der Eintrag für den nächsten Start. Ein Eintrag, der sich nicht lesen lässt
// (unter Android z. B. zu groß), wird entfernt: er belegt sonst den Platz für Listen und Einstellungen.
async function migrateLegacy(): Promise<string | undefined> {
  let legacy: string | null;
  try {
    legacy = await AsyncStorage.getItem(LEGACY_PRICE_CACHE_KEY);
  } catch (error) {
    warn('alter Eintrag nicht lesbar, wird entfernt', error);
    await AsyncStorage.removeItem(LEGACY_PRICE_CACHE_KEY).catch(() => undefined);
    return undefined;
  }
  if (!legacy) return undefined;
  if (await writeNow(legacy)) {
    await AsyncStorage.removeItem(LEGACY_PRICE_CACHE_KEY).catch((error: unknown) => warn('alter Eintrag nicht entfernt', error));
  }
  return legacy;
}
