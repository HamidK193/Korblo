// Rechtstexte in der App. Impressum und Datenschutz sind Kurzfassungen der Seiten auf korblo.de
// (Quelle: web/public/impressum und web/public/datenschutz); ändert sich dort etwas, hier mitziehen.
// Die Nutzungsbedingungen gibt es noch nicht als Webseite.

export const WEBSITE_LINKS = {
  impressum: 'https://korblo.de/impressum/',
  datenschutz: 'https://korblo.de/datenschutz/',
  support: 'https://korblo.de/support/',
} as const;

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
      'Ohne Konto speichert Korblo Warenkorb, Favoriten, Preisalarme und Einstellungen nur auf deinem Gerät.',
      'Standort: Korblo nutzt ihn nur nach deiner Freigabe oder wenn du eine Adresse eingibst. Adresse und Koordinaten rechnet der Ortungsdienst deines Geräts um (Apple bzw. Google). Für die Marktsuche gehen Koordinaten und Suchradius an den Korblo-Server (Supabase), ersatzweise an OpenStreetMap (Overpass API). Gespeichert wird der Standort auf deinem Gerät, nicht in deinem Konto.',
      'Anzeigen und Nutzungsstatistik werden nur mit deiner Einwilligung eingesetzt. Du kannst sie unter Profil → Datenschutz & Werbung jederzeit ändern.',
      'Preismeldungen: Zum Melden meldest du dich mit einem E-Mail-Code an. Jede Meldung wird mit deinem Konto verknüpft. Sie erscheint als ungeprüfte Nutzermeldung und bleibt bis zur Moderation ungeprüft; erst nach einer Prüfung kann sie in den Preisvergleich aufgenommen werden. Optionale Fotos liegen privat in deinem eigenen Ordner im nicht öffentlichen Speicher und dienen nur der Moderation. Meldungen und Fotos werden nicht an Open Prices weitergegeben. Fotografiere bitte nur das Preisschild – keine Gesichter, keine Kartendaten oder andere persönliche Angaben.',
      'Familie & Gruppen (optional): Wenn du dich mit deiner E-Mail-Adresse anmeldest, speichert der Server (Supabase, Rechenzentrum London) deine E-Mail-Adresse, deinen Anzeigenamen in Gruppen sowie die Listen, die du mit einer Gruppe teilst, inklusive wer welchen Artikel hinzugefügt oder abgehakt hat. Diese Daten sehen nur Mitglieder derselben Gruppe. Wenn du eine Gruppe verlässt, wirst du aus ihr entfernt; deine Listen bleiben auf deinem Gerät. Wer auf der Website jemanden per E-Mail-Adresse einlädt, speichert diese Adresse mit der Einladung, bis sie angenommen, abgelehnt oder zurückgezogen wird (höchstens 7 Tage); Korblo verschickt an sie keine E-Mail.',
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
      'Preisdaten: Open Prices, Open Database License (ODbL).',
      'Produktdaten: Open Food Facts, Open Database License (ODbL).',
      'Standortdaten: © OpenStreetMap-Mitwirkende, Open Database License (ODbL).',
      'Händlerlogos: Wikimedia Commons, gemeinfrei. Die Logos sind Marken der jeweiligen Händler und dienen nur zur Kennzeichnung des Markts. Sie bedeuten keine Partnerschaft oder Empfehlung.',
      'Produktbilder in der Testversion: Unsplash (Demo).',
      'Die App nutzt Open-Source-Software, u. a. React Native und Expo (MIT-Lizenz).',
    ],
  },
];

export function getLegalDocument(id: string): LegalDocument | undefined {
  return legalDocuments.find((document) => document.id === id);
}
