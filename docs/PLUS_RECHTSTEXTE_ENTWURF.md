# Korblo Plus: Entwürfe für Rechtstexte (Schritt D1)

Entwurf vom 13.12.2026, Tarifstand 29.12.2026. **Entwurf, nicht veröffentlicht.** Diese Datei pflegt der Chat „Monetarisierung“.
Veröffentlichen erst, wenn der Betreiber die Texte geprüft hat und der Kauf in den Apps eingebaut ist.
Einbau auf der Website macht der Chat „Website“ (`web/public/…`).

> **Keine Rechtsberatung.** Abo-Bedingungen und Widerrufsrecht vor dem Start einmal von einer Fachperson
> prüfen lassen (z. B. über die IHK-Erstberatung oder eine geförderte Beratung, `docs/START_LISTE.md`, Abschnitt 5).
> Stellen mit **[prüfen]** sind unsicher.

Hier stehen drei Teile:

1. Ergänzungen der Datenschutzerklärung (`web/public/datenschutz/index.html`)
2. Neue Seite „Bedingungen für Korblo Plus“ (Vorschlag: `korblo.de/plus-bedingungen/`)
3. Abschnitt „Wie Korblo Geld verdient“ (in der Datenschutzerklärung oder als eigene Seite)

Die Texte sprechen die Leser mit „du“ an, wie die bestehende Datenschutzerklärung.

---

## 1. Datenschutzerklärung: Ergänzungen

### 1a. „Kurz gesagt“ (Abschnitt 1): neuer Punkt

> - Korblo Plus kaufst du im App Store oder bei Google Play. Deine Zahlungsdaten sehen wir nie. Wir erfahren
>   nur, ob und bis wann dein Abo läuft.

### 1b. Neuer Abschnitt „Korblo Plus und Käufe“ (nach Abschnitt 9 einfügen, folgende Nummern verschieben)

> **Korblo Plus und Käufe**
>
> Korblo Plus ist ein Abo, das du in der iPhone-App über den App Store von Apple oder in der Android-App über
> Google Play abschließt. Die Zahlung wickeln Apple (Apple Distribution International Ltd., Irland) bzw. Google
> (Google Ireland Limited, Irland) ab. Zahlungsart, Konto- oder Kartendaten bekommen wir nicht. Es gelten
> zusätzlich die Datenschutzhinweise von Apple bzw. Google.
>
> Damit Plus auf allen deinen Geräten, auf der Website und für deine Gruppe gilt, kaufst du Plus mit deinem
> Korblo-Konto. Für die Abo-Verwaltung nutzen wir RevenueCat (RevenueCat, Inc., USA) als Auftragsverarbeiter.
> RevenueCat erhält vom Store eine Kaufbestätigung und von der App unser internes Kennzeichen deines Kontos.
> Es verarbeitet dabei:
>
> - die Kennung des Kaufs beim Store,
> - Produkt (Monat oder Jahr), Kaufdatum, Ablaufdatum und Status (Test, aktiv, gekündigt, abgelaufen),
> - Land und Währung des Store-Kontos,
> - Plattform und App-Version,
> - technisch deine IP-Adresse.
>
> Deinen Namen, deine E-Mail-Adresse und deinen Standort bekommt RevenueCat von uns nicht. RevenueCat
> meldet unserer Datenbank (Supabase, Abschnitt 4) den Abo-Status. Dort speichern wir zu deinem Konto Produkt,
> Store, Status und Ablaufdatum.
>
> Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Erfüllung des Abo-Vertrags). Mit RevenueCat besteht ein
> Vertrag zur Auftragsverarbeitung. Für die Übermittlung in die USA stützt sich RevenueCat auf
> **[prüfen: EU-US Data Privacy Framework und/oder Standardvertragsklauseln, beim Abschluss des Vertrags
> nachsehen]**.
>
> Kurz vor dem Ende deiner kostenlosen Testphase erinnern wir dich in der App daran. Werbung oder Tracking ist
> damit nicht verbunden.

### 1c. Speicherdauer (Abschnitt 11): Satz ergänzen

> Abo-Daten (Produkt, Store, Status, Ablaufdatum) löschen wir mit deinem Konto. RevenueCat löscht die Daten zu
> deinem Konto, wenn wir sie dort löschen lassen. Das tun wir, wenn du dein Konto löschst. **[prüfen: Frist
> laut Vertrag mit RevenueCat]**

### 1d. Konto löschen (Abschnitt 13): Satz ergänzen

> **Wichtig:** Das Löschen deines Kontos kündigt ein laufendes Plus-Abo nicht. Kündige es vorher in den
> Einstellungen deines Geräts (iPhone: Einstellungen → dein Name → Abonnements; Android: Google Play →
> Profil → Zahlungen und Abos → Abos).

### 1e. Später, nicht jetzt

Sobald Push-Mitteilungen, Anzeigen (AdMob mit Einwilligungsdialog) oder Prospekt-Partner kommen, braucht es
eigene Abschnitte. Die Erklärung sagt heute zu Recht, dass es keine Werbung und kein Tracking gibt.

---

## 2. Neue Seite „Bedingungen für Korblo Plus“

Vorschlag für die Adresse: `https://korblo.de/plus-bedingungen/`. Auf diese Seite verweisen die Plus-Seiten in
den Apps (Link „Nutzungsbedingungen“), die App-Beschreibung im App Store und die Website.

**iPhone:** Apple verlangt auf der Kaufseite einen Link zu Nutzungsbedingungen (EULA) und Datenschutz
(Richtlinie 3.1.2). Empfehlung: Apples **Standard-EULA** behalten und in der App-Beschreibung zusätzlich auf
diese Seite verweisen. Dann gilt Apples EULA für die App, und diese Seite regelt nur Plus.

> **Bedingungen für Korblo Plus**
>
> Stand: [Datum]. Anbieter: Korblo – Inhaber Abdulhamid Karatas, Anschrift siehe Impressum.
>
> **1. Was Korblo Plus ist**
>
> Korblo Plus ist ein freiwilliges Abo mit Zusatzfunktionen. Alles, was beim Sparen hilft, bleibt ohne Plus
> kostenlos: Suche, Preisvergleich, Marktvergleich, Korb, „Korb senden“ und Preise melden. Was Plus genau
> enthält, steht aktuell auf der Plus-Seite in der App und auf korblo.de. **[Liste aus der App übernehmen,
> nur was wirklich gebaut ist]**
>
> **2. Kauf und Zahlung**
>
> Du schließt Plus in der iPhone-App über den App Store oder in der Android-App über Google Play ab. Den Kauf
> und die Zahlung wickelt der jeweilige Store ab. Es gelten zusätzlich dessen Bedingungen. Für den Kauf brauchst
> du ein Korblo-Konto. Plus gilt dann für dieses Konto auf allen Geräten und auf korblo.de.
>
> **3. Preise und Laufzeit**
>
> - Korblo Plus Monat: 0,99 € pro Monat
> - Korblo Plus Jahr: 9,99 € pro Jahr
>
> Das sind die regulären Bruttopreise für Deutschland. Maßgeblich ist der Preis, den dir der Store vor dem
> Kauf anzeigt. Das Abo verlängert sich automatisch, sofern du es nicht fristgerecht kündigst.
>
> **4. Kostenloser Test**
>
> Berechtigte Neukunden können Plus 14 Tage kostenlos testen. Bei ausbleibender fristgerechter Kündigung
> beginnt danach das bezahlte Abo zum gewählten Tarif. Die drei Gratismonate für vor dem öffentlichen Start
> angelegte, bestätigte Konten laufen als persönliche Freigabe und enden ohne Abo oder Abbuchung.
>
> **5. Kündigen**
>
> Du verwaltest und kündigst dein Abo beim jeweiligen Store.
>
> - iPhone: Einstellungen → dein Name → Abonnements. Für ein Ende der Probe ohne Verlängerung nennt Apple
>   mindestens 24 Stunden Vorlauf. Für eine sofortige Kündigung und anteilige Erstattung in Deutschland
>   verweist Apple auf seinen Support. [Apple zur Kündigung der Probe](https://support.apple.com/de-de/118428) · [Apple zu Deutschland](https://support.apple.com/de-de/108098)
> - Android: Google Play → Profil → Zahlungen und Abos → Abos. Kündige vor Ablauf der Probe, wenn du keine
>   bezahlte Fortsetzung möchtest. Bei regulärer Kündigung eines bezahlten Abos bleibt der Zugang bis zum
>   Ende des bezahlten Zeitraums verfügbar. [Google Play zur Kündigung](https://support.google.com/googleplay/answer/7018481?hl=de)
>
> Das Löschen der App oder des Korblo-Kontos lässt das Abo im Store weiterlaufen.
>
> **6. Erstattungen und Widerrufsrecht**
>
> Erstattungen beantragst du beim Store, über den du gekauft hast (Apple: reportaproblem.apple.com; Google:
> Google Play → Bestellverlauf). Wir selbst können Käufe nicht erstatten, weil wir die Zahlung nicht erhalten.
> **[prüfen: Formulierung zum gesetzlichen Widerrufsrecht bei Abos über App-Stores, insbesondere ob Apple bzw.
> Google als Verkäufer auftreten und das Widerrufsrecht dort geregelt ist]**
>
> **7. Plus in Gruppen**
>
> Ein Abo macht bis zu 3 deiner Gruppen zu Plus-Gruppen mit je bis zu 6 Personen. Endet dein Abo, wird
> niemand entfernt und nichts gelöscht. Es gibt aber keine neuen Einladungen und keine neuen gemeinsamen
> Körbe über die kostenlose Grenze hinaus. Nur der älteste gemeinsame Korb bleibt live, die anderen kannst
> du lesen und als eigene Kopie übernehmen. Kommt Plus zurück, ist alles wie vorher.
>
> **8. Änderungen**
>
> Wir entwickeln Plus weiter. Fällt eine wesentliche Funktion weg, sagen wir es dir vorher in der App. Du
> kannst dann kündigen. Preise für laufende Abos ändern wir nur über den Weg, den Apple bzw. Google dafür
> vorsehen. Bei einer Erhöhung musst du je nach Store und Höhe zustimmen, sonst endet das Abo.
>
> **9. Preise sind Beobachtungen**
>
> Auch mit Plus zeigt Korblo beobachtete Preise mit Datum, keine garantierten Ladenpreise. Die
> Preis-Rangliste ist nie käuflich und mit oder ohne Plus gleich.
>
> **10. Kontakt**
>
> Fragen zu Plus: support@korblo.de.

---

## 3. „Wie Korblo Geld verdient“

Vorschlag: als letzter Abschnitt der Datenschutzerklärung und zusätzlich verlinkt auf der Plus-Seite der
Website. Nur aufnehmen, was gilt. Nicht Gebautes steht unter „Später vielleicht“.

> **Wie Korblo Geld verdient**
>
> Korblo ist ein kleines, unabhängiges Projekt. So halten wir es am Laufen:
>
> - **Korblo Plus.** Ein freiwilliges Abo mit Komfort- und Familienfunktionen. Alles, was beim Sparen hilft,
>   bleibt kostenlos.
> - **Keine Werbung.** Zurzeit zeigt Korblo keine Anzeigen und nutzt keine Werbe- oder Tracking-Werkzeuge.
>
> Was wir nie tun:
>
> - Wir verkaufen keine persönlichen Daten und geben sie nicht zu Werbezwecken weiter.
> - Niemand kann sich einen besseren Platz in der Preis-Rangliste kaufen. Die Reihenfolge richtet sich
>   nur nach dem Preis.
> - Anzeigen sehen nie aus wie ein Preis oder ein Suchtreffer.
>
> Später vielleicht, und dann vorher hier beschrieben:
>
> - **Anzeigen**, immer als „Anzeige“ markiert, nur mit deiner Einwilligung personalisiert. Nie im Korb, im
>   Einkaufsmodus oder im Marktvergleich. Mit Plus werbefrei.
> - **Prospekte von Händlern**, markiert als „Partnerlink“. Ein Klick öffnet den Prospekt des Ladens. Gekauft
>   wird weiter im Markt.
> - **Auswertungen ohne Personenbezug**, z. B. „Was kostet der Standard-Einkauf in Region X?“ Nur
>   zusammengefasst, erst ab einer Mindestzahl von Personen, nie über einzelne Personen.

---

## Wer macht was beim Einbau

| Teil | Wer | Wann |
|---|---|---|
| Texte prüfen und freigeben | Betreiber (ggf. Fachperson) | vor dem Einbau |
| Datenschutzerklärung ändern, Seite `plus-bedingungen` anlegen | Website | wenn der Kauf in den Apps testbereit ist (Fahrplan C1/C2) |
| Links „Nutzungsbedingungen“ und „Datenschutz“ auf der Plus-Seite | Apps & Domain | mit dem Kauf-Einbau |
| Link in der App-Store-Beschreibung, Store-Datenschutzangaben (Käufe) | Apps & Domain | mit dem Einreichen (Fahrplan D2, E2) |
