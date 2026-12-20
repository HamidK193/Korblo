# Erster Nutzen und Vertrauen

Koordination · 20.12.2026 · iPhone, Android, Web, Store und Betrieb

## Erster sinnvoller Schritt

Korblo lässt Menschen ohne Konto Angebote ansehen, suchen und einen Korb planen. Die Einführung
zeigt diesen Ablauf und führt direkt zur Suche oder zu Angeboten. Ein Konto wird erst bei einer
Funktion erklärt, die es braucht, etwa beim gemeinsamen Bearbeiten. Ein geladener Korbvergleich
zeigt die Anzahl der Artikel mit Preis und das Beobachtungsdatum. Bei fehlenden Preisen bleibt
sichtbar, wie die Teilsumme zustande kommt.

| Situation | Verhalten in iPhone, Android und Web |
| --- | --- |
| Korb leer | In einem Satz erklären, wie der Nutzer Artikel hinzufügt. Eine Aktion führt direkt zur Suche. |
| Suche ohne Treffer | Einen sinnvollen Warenbegriff vorschlagen oder aktive Filter leicht zurücksetzen lassen. |
| Angebotsliste lädt | Fortschritt oder Ladeplatzhalter im betroffenen Bereich anzeigen. Bereits geladene Inhalte bleiben bei einer Aktualisierung sichtbar. |
| Netzfehler | Verständlich sagen, was gerade fehlt. Eine verfügbare Wiederholung anbieten und Korb sowie Suchbegriff behalten. |
| Beispiele | Nur bei Bedarf zeigen und als Demo kennzeichnen. Beobachtete Preise behalten ihr Datum. |
| Preisalarm | Push-Freigabe erst im Zusammenhang mit einem selbst gewählten Alarm anfragen. |
| Bewertung und Feedback | Vorhandene verzögerte Bewertungsabfrage nach einer abgeschlossenen Einkaufssituation beibehalten. Hilfe oder Feedback auch ohne Bewertung erreichbar machen. |

Einen lokalen Fortschritt vorzugsweise am Korb oder am Einkaufsmodus zeigen. Für den nächsten Tag
kommt nur eine bewusst gewählte Erinnerung mit konkretem Nutzen infrage. Vor Einführung von
Abbruchmessung oder Absturzberichten Zweck, Datenfelder, Aufbewahrung und Datenschutzhinweise klären.
Korb-Inhalte, Einladungslinks, E-Mail-Adressen und genaue Standorte gehören nicht in Diagnosedaten.

Quelle: [App-Nutzen, Fehlerzustände und Feedback, 0:03–0:22](https://www.tiktok.com/@timbuildingapps/video/7720355323772439847).

## Korblo in den Stores

Die ersten drei Motive sollen auch einzeln lesbar sein. Ein Satz je Motiv, echte Screens aus der
jeweiligen App und eine durchgehende Markenfläche aus [BRANDING.md](BRANDING.md). Ein gemeinsames
grafisches Element kann die Reihe verbinden, wenn es weder Text noch Bedienelemente verdeckt.

| Motiv | Überschrift | Ansicht |
| --- | --- | --- |
| 1 | Lebensmittelpreise vergleichen | Angebote mit lesbarem Produkt, Preis, Kette und Beobachtungsdatum |
| 2 | Deinen Einkauf als Korb vergleichen | Korb mit dem Ergebnis „Ein Laden“ oder „Günstigster Preis je Artikel“ und ehrlicher Preisabdeckung |
| 3 | Gemeinsam einkaufen | „Korb teilen“ mit „Gemeinsam bearbeiten“ und „Als Kopie senden“, ohne personenbezogene Daten |

Weitere Motive können Einkaufsmodus und Preisalarm zeigen. Belegte Bewertungen können im dafür
vorgesehenen Store-Bereich genutzt werden. Die Vorschaubilder bleiben bei Produktfunktionen und
prüfbaren Aussagen. Der Store-Entwurf wird für iPhone und Android bei kleiner Vorschau geprüft.

Quellen: [Weniger Text und stärkste Screens zuerst](https://www.tiktok.com/@timbuildingapps/video/7720039071489199399),
[Einheitliche Markenfläche und Reihenfolge](https://www.tiktok.com/@timbuildingapps/video/7721133956686433569).

## Website

Die Startseite führt direkt zum Vergleich. Unter „So geht’s“ soll erkennbar sein, dass der
Korb gemeinsam bearbeitet oder als Kopie gesendet werden kann. Der Footer bündelt vorhandene
Ziele in „Korblo“ (Vergleich und Funktionsübersicht), „Hilfe“ (Kontakt und Datenquellen) und
„Rechtliches“ (Impressum und Datenschutz). Auf kleinen Bildschirmen können die Gruppen
untereinander stehen. In der Web-App passt ein kompakter Footer mit den wichtigsten Links.

Quelle: [Footer-Varianten, insbesondere Folien 2 und 4](https://www.tiktok.com/@kaveen.xz/photo/7720678017348947207).

## Sicherheit und Abnahme

Korblo hat einen bestehenden [Security-Workflow](../.github/workflows/security.yml) für
Git-Historie, Abhängigkeiten, Code, GitHub-Abläufe, Website, Datenbank und iPhone.
Sicherheitsfunde einzeln verifizieren. Bei bestätigten offengelegten Geheimnissen den geregelten
Widerruf und Ersatz vormerken. Service- und Administrationsschlüssel gehören auf den Server oder
in CI-Secrets. Für privilegierte Konten und Verwaltungsaktionen die vorhandene MFA prüfen.

Für private Körbe, Preisalarme und Belege serverseitig getrennte Benutzerrechte prüfen. Bei
Gruppenkörben auch den Unterschied zwischen Eigentümer, Mitglied und ausgeschiedenem Mitglied
abdecken. Eingaben serverseitig validieren, sensible Endpunkte und Uploads begrenzen und
Fehler ohne technische Interna ausgeben. Sicherheitsrelevante Ereignisse ohne Tokens und
private Inhalte protokollieren.

Abnahme mit anonymem Erststart, langsamem Netz, Fehler und Wiederholung sowie mit zwei getrennten
Testkonten für Gruppenkörbe. Dazu mobile und breite Website, Hell-/Dunkelmodus und eine kleine
Store-Vorschau prüfen. Neue Store-Motive gehen erst nach Freigabe zur Einreichung.

Quellen: [Sicherheitscheck, 0:03–0:37](https://www.tiktok.com/@yatesvids/video/7719326775939009800),
[OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html),
[OWASP File Upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

Die vier Videos wurden anhand der veröffentlichten Untertitel und Szenen aus der Browser-Wiedergabe ausgewertet.
Die sechs Folien des Fotobeitrags wurden vollständig geprüft.
