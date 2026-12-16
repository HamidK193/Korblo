// Rechtstexte in der App. Impressum und Datenschutz sind Kurzfassungen der Seiten auf korblo.de
// (Quelle: web/public/impressum und web/public/datenschutz); ändert sich dort etwas, hier mitziehen.
// Die Nutzungsbedingungen gibt es noch nicht als Webseite.

export const WEBSITE_LINKS = {
  impressum: 'https://korblo.de/impressum/',
  datenschutz: 'https://korblo.de/datenschutz/',
  support: 'https://korblo.de/support/',
} as const;

// Herkunft der Markt-Logos, gleich auf „Datenquellen“ und unter „Lizenzen & Marken“.
export const LOGO_SOURCE_TEXT =
  'Markt-Logos lädt Korblo aus der eigenen Datenbank (Wikimedia Commons, gemeinfrei; Marken der jeweiligen Händler). Ohne Verbindung zeigt Korblo ein Kürzel in der Farbe des Markts.';

// `link`: optionaler Verweis auf die vollständige Seite im Web (öffnet den Browser).
export type LegalDocument = { id: string; title: string; subtitle: string; body: string[]; link?: { label: string; url: string } };

export const legalDocuments: LegalDocument[] = [
  {
    id: 'impressum',
    title: 'Impressum',
    subtitle: 'Angaben gemäß § 5 DDG',
    body: [
      'Korblo – Inhaber Abdulhamid Karatas\nHirsauer Str. 6\n75382 Althengstett\nDeutschland',
      'Kontakt\nE-Mail: hallo@korblo.de\nTelefon: 0176 55668985',
      'Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV: Abdulhamid Karatas, Anschrift wie oben.',
      'Verbraucherstreitbeilegung: Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.',
      'Hinweis zu Preisen: Korblo zeigt beobachtete Preise aus offenen Datenquellen und Community-Meldungen mit dem Datum der Beobachtung. Die Preise sind keine verbindlichen Angebote der Händler, und wir übernehmen keine Gewähr für Aktualität und Vollständigkeit.',
    ],
    link: { label: 'Impressum auf korblo.de', url: WEBSITE_LINKS.impressum },
  },
  {
    id: 'datenschutz',
    title: 'Datenschutzerklärung',
    subtitle: 'Wie Korblo mit deinen Daten umgeht',
    body: [
      'Ohne Konto speichert Korblo Körbe, Favoriten, Preisalarme und Einstellungen nur auf deinem Gerät.',
      'Korblo nutzt derzeit keine Werbe- oder Analyse-Werkzeuge. Sollte sich das ändern, fragen wir vorher nach deiner Einwilligung.',
      'Standort: Korblo nutzt ihn nur nach deiner Freigabe oder wenn du eine Adresse eingibst. Adresse und Koordinaten rechnet der Ortungsdienst deines Geräts um (Apple bzw. Google). Für die Marktsuche gehen Koordinaten und Suchradius an den Korblo-Server (Supabase), ersatzweise an OpenStreetMap (Overpass API). Die Karte lädt ihre Kacheln von OpenFreeMap (tiles.openfreemap.org); der Dienst sieht dabei deine IP-Adresse und den gezeigten Ausschnitt, ohne Konto und ohne Cookies. Gespeichert wird der Standort auf deinem Gerät, nicht in deinem Konto.',
      'Kamera: Korblo nutzt sie nur nach deiner Freigabe, für den Barcode-Scanner und für Fotos von Preisschildern, Kassenbons oder zu einer Korrektur. Den Barcode erkennt dein Handy selbst; gesucht wird nur mit der Nummer. Statt eines Kamerafotos kannst du auch ein Bild aus deiner Mediathek wählen.',
      'Mitteilungen: Erlaubst du Mitteilungen, erzeugt dein Handy die Mitteilungen zu deinen Preisalarmen selbst (lokale Mitteilungen), wenn Korblo beim Öffnen oder Aktualisieren der Preise einen erreichten Wunschpreis findet. Wir betreiben dafür keinen Push-Dienst und erfahren nicht, welche Preisalarme du eingerichtet hast. Deine Auswahl unter Profil → Mitteilungen → Mitteilungen einstellen wird nur auf deinem Gerät gespeichert.',
      'Preismeldungen: Zum Melden meldest du dich mit einem E-Mail-Code an. Jede Meldung wird mit deinem Konto verknüpft. Sie erscheint als ungeprüfte Nutzermeldung und bleibt bis zur Moderation ungeprüft; erst nach einer Prüfung kann sie in den Preisvergleich aufgenommen werden. Optionale Fotos liegen privat in deinem eigenen Ordner im nicht öffentlichen Speicher und dienen nur der Moderation. Meldungen und Fotos werden nicht an Open Prices weitergegeben. Fotografiere bitte nur das Preisschild – keine Gesichter, keine Kartendaten oder andere persönliche Angaben.',
      'Korrekturen: Fehler und Vorschläge zu einem Produkt sendest du angemeldet, optional mit Foto als Beleg. Das Foto liegt privat im nicht öffentlichen Speicher, dient nur der Prüfung und wird 30 Tage nach der Prüfung gelöscht.',
      'Kassenbons: Den Text auf dem Foto erkennt dein Handy selbst. Erst wenn du „Bon prüfen“ antippst, geht der erkannte Text an den Korblo-Server; beim Senden auch das Foto. Es liegt im nicht öffentlichen Speicher, dient nur als Beleg und wird nach der Prüfung gelöscht. Die Preise erscheinen erst nach einer Prüfung.',
      'Familie & Gruppen (optional): Wenn du dich mit deiner E-Mail-Adresse anmeldest, speichert der Server (Supabase, Rechenzentrum London) deine E-Mail-Adresse, deinen Anzeigenamen in Gruppen sowie die Körbe, die du mit einer Gruppe teilst, inklusive wer welchen Artikel hinzugefügt oder abgehakt hat. Diese Daten sehen nur Mitglieder derselben Gruppe. Wenn du eine Gruppe verlässt, wirst du aus ihr entfernt; deine Körbe bleiben auf deinem Gerät. Wer auf der Website jemanden per E-Mail-Adresse einlädt, speichert diese Adresse mit der Einladung, bis sie angenommen, abgelehnt oder zurückgezogen wird (höchstens 7 Tage); Korblo verschickt an sie keine E-Mail.',
      'Konto löschen: Unter Profil → Konto → Konto löschen kannst du dein Konto jederzeit löschen. Du verlässt dabei alle Gruppen, und dein Konto wird mit seinen Körben endgültig gelöscht; eine Kopie deiner Körbe bleibt auf deinem Gerät. Alle Daten auf dem Gerät löschst du unter Profil → Rechtliches → Alle Daten löschen.',
    ],
    link: { label: 'Vollständige Datenschutzerklärung', url: WEBSITE_LINKS.datenschutz },
  },
  {
    id: 'nutzungsbedingungen',
    title: 'Nutzungsbedingungen',
    subtitle: 'Regeln für die Nutzung von Korblo',
    body: [
      'Preise in Korblo sind Beobachtungen aus Prospekten, offenen Datenbanken und Meldungen der Community. Sie sind keine garantierten Marktpreise; im Markt kann der Preis abweichen.',
      'Die Preis-Rangliste ist nicht käuflich. Anzeigen und gesponserte Inhalte sind immer gekennzeichnet.',
      'Die vollständigen Nutzungsbedingungen werden vor der Veröffentlichung ergänzt.',
    ],
  },
  {
    id: 'lizenzen',
    title: 'Lizenzen & Marken',
    subtitle: 'Open-Source, Datenquellen, Händlerlogos',
    body: [
      'Preisdaten: Open Prices, Open Database License (ODbL). Prospekt-Angebote erfasst über das Angebotsportal kaufDA, gezeigt als beobachtete Angebote mit Datum.',
      'Produktdaten: Open Food Facts, Open Beauty Facts, Open Pet Food Facts und Open Products Facts, Open Database License (ODbL).',
      'Produktfotos: Open Food Facts contributors, Open Beauty Facts contributors, Open Pet Food Facts contributors und Open Products Facts contributors, je CC BY-SA 3.0. KI-Produktbilder aus diesen Fotos stehen wie die Vorlage unter CC BY-SA 3.0.',
      'Standortdaten: © OpenStreetMap-Mitwirkende, Open Database License (ODbL).',
      `Händlerlogos: ${LOGO_SOURCE_TEXT} Die Logos dienen nur zur Kennzeichnung des Markts und bedeuten keine Partnerschaft oder Empfehlung.`,
      'Schrift Fredoka: © The Fredoka Project Authors, SIL Open Font License 1.1.',
      'Die App nutzt Open-Source-Software, u. a. React Native und Expo (MIT-Lizenz).',
    ],
  },
];

export function getLegalDocument(id: string): LegalDocument | undefined {
  return legalDocuments.find((document) => document.id === id);
}
