import Constants from 'expo-constants';

// Hilfe, Support und Feedback (Betreiberentscheidung). Das Impressum nennt weiter hallo@korblo.de
// (data/legal.ts); beide Adressen landen im Postfach bei IONOS.
export const CONTACT_EMAIL = 'support@korblo.de';

// Versionsname und -code setzt android-build.yml beim Bau in app.json (0.0.N, Build = Laufnummer).
const buildNumber = Constants.expoConfig?.android?.versionCode;
export const APP_VERSION = `${Constants.expoConfig?.version ?? '0.0.1'} (Testversion${buildNumber ? `, Build ${buildNumber}` : ''})`;

// Anzeigen (AdSlot, immer als „Anzeige“ und außerhalb der Preisliste). Derzeit aus: Korblo nutzt
// keine Werbe- oder Analyse-Werkzeuge; vor dem Einschalten Einwilligung und Datenschutz anpassen.
export const ADS_ENABLED = false;

// Testphase: Plus ist mit Konto für alle frei. Abgemeldet zeigt die App das nach diesem Schalter an,
// angemeldet entscheidet der Server (my_plus, source 'testphase').
// Wie iPhone; ersetzen, sobald plus_open_phase für anon lesbar ist.
export const PLUS_OPEN_PHASE = true;

// Google-Anmeldung (Google-Cloud-Projekt "Preisfuchs"). Client-IDs sind oeffentlich;
// das Client-Secret liegt nur in Supabase. iOS-Client gehoert zur Bundle-ID de.korblo.app
// (in Google Cloud → Clients → „Preisfuchs iOS“ die Bundle-ID auf de.korblo.app umstellen).
export const GOOGLE_WEB_CLIENT_ID = '403196816446-i0i4hmrcclrfvudvj9rjnmlsogubpt14.apps.googleusercontent.com';
export const GOOGLE_IOS_CLIENT_ID: string | undefined = '403196816446-ao4oapmnruuvop7la5lf8p01tf3b306a.apps.googleusercontent.com';

// Apple im Browser (Android, Web) braucht in Supabase die Apple-Services-ID mit Schlüssel aus dem
// Apple-Developer-Konto. Erst danach auf true setzen; das native Apple-Feld auf dem iPhone geht ohne.
export const APPLE_BROWSER_LOGIN_READY = false;
