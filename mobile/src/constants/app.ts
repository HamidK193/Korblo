// Hilfe, Support und Feedback (Betreiberentscheidung). Das Impressum nennt weiter hallo@korblo.de
// (data/legal.ts); beide Adressen landen im Postfach bei IONOS.
export const CONTACT_EMAIL = 'support@korblo.de';

export const APP_VERSION = '1.0.0 (Testversion)';

// Anzeigen (AdSlot, immer als „Anzeige“ und außerhalb der Preisliste). Derzeit aus: Korblo nutzt
// keine Werbe- oder Analyse-Werkzeuge; vor dem Einschalten Einwilligung und Datenschutz anpassen.
export const ADS_ENABLED = false;

// Google-Anmeldung (Google-Cloud-Projekt "Preisfuchs"). Client-IDs sind oeffentlich;
// das Client-Secret liegt nur in Supabase. iOS-Client gehoert zur Bundle-ID de.korblo.app
// (in Google Cloud → Clients → „Preisfuchs iOS“ die Bundle-ID auf de.korblo.app umstellen).
export const GOOGLE_WEB_CLIENT_ID = '403196816446-i0i4hmrcclrfvudvj9rjnmlsogubpt14.apps.googleusercontent.com';
export const GOOGLE_IOS_CLIENT_ID: string | undefined = '403196816446-ao4oapmnruuvop7la5lf8p01tf3b306a.apps.googleusercontent.com';

// Apple im Browser (Android, Web) braucht in Supabase die Apple-Services-ID mit Schlüssel aus dem
// Apple-Developer-Konto. Erst danach auf true setzen; das native Apple-Feld auf dem iPhone geht ohne.
export const APPLE_BROWSER_LOGIN_READY = false;
