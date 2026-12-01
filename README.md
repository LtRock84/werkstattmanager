# Werkstattmanager für Nextcloud

Herausgeber: **Thomas Keilhaupt** · GitHub: [LtRock84](https://github.com/LtRock84).
Die signierte stabile Version ist im
[Nextcloud App Store](https://apps.nextcloud.com/apps/werkstattmanager) verfügbar.
Zertifikat ausgestellt: [Nextcloud-PR #1345](https://github.com/nextcloud/app-certificate-requests/pull/1345).

**[♥ Projekt über PayPal unterstützen](https://www.paypal.me/Werkstattmanager)**
– freiwilliger Beitrag zu Projektkosten und Weiterentwicklung, ohne Zusatzleistungen
oder Spendenbescheinigung. Die App bleibt kostenlos nutzbar.

Version 0.5.2 für eine Werkstattorganisation. Fahrzeugakten für Kunden
und Firmenfahrzeuge, schnelle Aufträge, Tablet-Zeiterfassung, Teileanforderungen und
externe Mängelmeldungen, Terminbuch, Leistungskatalog, Preiskalkulation,
Umsatz-/Arbeitszeitauswertung und anpassbare Kundennachrichten mit Fristenerinnerungen. Vor dem Produktivbetrieb müssen Rollen, Sicherungen, Hintergrundjobs und optionale Integrationen eingerichtet und die eigenen Geräte und Abläufe in einem Pilotbetrieb geprüft werden.
Verbindliche Prüfergebnisse und offene Punkte: [Prüfbericht](docs/test-report.md).
Änderungen einschließlich Mitarbeiter-Vorplanung in 0.5.0: [Changelog](CHANGELOG.md).

Neu in 0.5.0: **Mitarbeiter vorplanen**, sichtbar am Tablet als unverbindlicher Hinweis. Kollegen dürfen übernehmen; die Zuordnung startet keine Arbeitszeit.

Weitere Funktionen sind der Menüpunkt **Auswertung**, übertragbare und widerrufbare **QR-Abholscheine**, automatische **Abholbereit-Mails**,
sieben bearbeitbare Nachrichtenvorlagen und automatische **Fahrzeugfristen-Erinnerungen**.
Das Repository ist öffentlich. Version 0.5.2 ergänzt einen automatisch sichtbaren, schreibgeschützten Werkstattkalender für Meister und Administratoren. Ein eigenes Kalenderkonto und App-Passwort entfallen. Den Stand der Veröffentlichung zeigen die GitHub-Releases. Vergleichspreise bleiben enthalten, Unternehmensnamen und Anbieterlinks werden nicht veröffentlicht.

## Einblicke in die App

Die Aufnahmen zeigen die App mit ausschließlich fiktiven
Beispieldaten. Sie enthalten keine echten Kunden-, Fahrzeug- oder Mitarbeiterdaten.

### Meisterübersicht

Fahrzeuge, Termine, offene Arbeiten und wichtige Meldungen auf einen Blick.

![Meisterübersicht des Werkstattmanagers](docs/screenshots/0.5.1-beta.1/meister.png)

### Schnelle Auftragserstellung

Fahrzeug und Leistungen auswählen, Sollzeit prüfen und den Auftrag für die Werkstatt freigeben.

![Auftragserstellung mit Leistungen und Sollzeit](docs/screenshots/0.5.1-beta.1/auftrag.png)

### Werkstatt-Tablet

Große Bedienelemente für offene Aufträge, Mitarbeiter-Vorplanung und Zeiterfassung.

![Tabletansicht für Werkstattmitarbeiter](docs/screenshots/0.5.1-beta.1/tablet.png)

## Bedienung

- **Meister:** „Werkstatttermin anlegen“ → Fahrzeug und Arbeiten wählen → Termin bestätigen. Im Termin kann der Meister den Arbeitsauftrag erstellen.
  Fünf editierbare Startvorlagen werden installiert. Ihre Zeiten sind Vorschläge,
  keine Herstellervorgaben. Textbausteine ergänzen Arbeitsschritte; Dauer, geplanter
  Beginn und Fertigstellung bleiben unabhängig und optional.
- **Fahrzeughalter:** Unter **Stammdaten & Vorlagen → Kunden / Firmen** die Privatperson, Firma oder eigene Firma anlegen. Über **Fahrzeug hinzufügen** ist der Halter vorausgewählt. **Fahrzeuge anzeigen** öffnet alle zugeordneten Fahrzeuge. Eigene Firmen zählen mit neuen Arbeiten als Eigenarbeit.
- **Fahrer-QR:** In der Fahrzeugakte unter **Fahrer-QR** einen Code ausgeben oder widerrufen. Für Firmenfahrzeuge ist diese Funktion freigegeben. Bei privaten Fahrzeugen den Fahrerzugang zuerst in den Fahrzeugstammdaten aktivieren.
- **Terminannahme:** Vom Administrator freigegebene Assistenzkräfte können Termine
  vereinbaren, ändern und absagen sowie vorhandene Kunden/Fahrzeuge auswählen.
  Werkstattverwaltung und Kalkulation bleiben den Meistern vorbehalten.
- **Vorplanung:** Bei einem neuen Auftrag oder im Auftragsdetail einen Mitarbeiter vorsehen. Der Meister kann die Zuordnung bei Entwürfen, offenen und pausierten Aufträgen ändern oder aufheben. Der Name erscheint mit rotem Rahmen und Text am Tablet; Vorplanung und tatsächlicher Bearbeiter bleiben getrennt.
- **Tablet:** Eigenen Namen wählen und starten. Nur ein aktiver Auftrag je Mitarbeiter und
  nur ein Mitarbeiter je Auftrag. Pausieren gibt die Belegung frei. Kollegen können
  übernehmen. Fertigmelden führt zur Meisterabnahme; Pausen zählen nicht als Arbeitszeit.
- **Teile:** Aus dem Auftrag anfordern, wahlweise mit Pause. Der Meister bearbeitet
  die Anforderung und bestellt außerhalb der App. Offene Anforderungen verhindern
  den endgültigen Auftragsabschluss.
- **Fahrer:** Fahrzeuglink/QR-Code öffnen, Mangel melden und freigegebene offene
  Kurzmeldungen ansehen. Keine Anmeldung erforderlich. Neue Meldungen und Fotos bleiben
  intern, bis der Meister eine kurze Fahrerinformation veröffentlicht.

## Terminbuch, Leistungen und Preise

Weitere Hilfen vereinfachen das Tagesgeschäft: Fahrzeugannahme-/Abholcheckliste, Rückrufnotizen, Terminsuche und Filter, passende freie Tage, vorbereitete Folgetermine und Hinweise auf bereits unerledigte Aufträge. Die [Recherche und Funktionsgrenzen](docs/workshop-functions.md) dokumentieren die Auswahl.

Die Meister-Navigation enthält **Terminbuch**, **Leistungskatalog** und **Preisrechner**.
295 unterschiedliche Leistungen sind ohne Import vorhanden. Suche, Kategorien und
Favoriten helfen bei der Auswahl; die acht häufigsten Leistungen stehen zuerst.
Mengen und Zeiten werden addiert. Dieselbe Auswahl
steht bei der Auftragserstellung aus einer Mängelmeldung zur Verfügung. Fehlende Zeitvorgaben selbst ergänzen.

Unter „Werkstatttermin anlegen“ nach Kunde oder Fahrzeug suchen oder zuerst einen Tag
wählen. Der Dialog führt durch Fahrzeug, Arbeiten, Termin und abschließende Prüfung.
Im Kalender stehen Tag, Woche und Monat zur Auswahl. Die Stunden unter dem Datum
zeigen die freie Arbeitszeit. „Termin speichern & bestätigen“ schließt die Buchung ab.
Entwürfe belegen keine Kapazität. Tagesbudget und einzelne
Schließtage werden im Terminbuch eingestellt. Überbuchungen verlangen eine Begründung.
„Arbeitsauftrag erstellen“ erzeugt einen verknüpften Entwurf, den der Meister ausdrücklich
freigibt. Terminänderungen überschreiben den Auftrag nicht automatisch.

Der Preisrechner verwendet eigene jährliche Betriebskosten und abrechenbare Stunden.
Material und Fremdleistungen werden gesondert berechnet. Eigene Nettopreise erst mit
„Preis in Katalog übernehmen“ speichern. Regionale Vergleichsgruppen können nach Prüfung
von Umfang, Einheit und Material ausdrücklich als Zielpreis übernommen werden. Die Ansicht
zeigt die Umrechnung veröffentlichter Bruttopreise nach netto; eigene Kosten bleiben daneben.
Katalogupdates erhalten bearbeitete Felder, eigene Preise, Favoriten und eigene Zeiten.

334 Preisangaben von 32 Preisgebern liegen bei, davon 248 mit vergleichbarem Umfang
und bestätigter Steuerangabe. 57 Leistungen haben mindestens eine veröffentlichte Angabe;
238 haben noch keine geeignete Quelle. Eine Angabe bedeutet noch keinen Durchschnitt.
[Datengrundlage und Datenlücken](docs/service-prices.md) erklären die Aussagekraft.

Bestätigte Termine erscheinen für Meister und Administratoren automatisch im
schreibgeschützten Nextcloud-Kalender **Werkstatt**. Dafür sind kein zusätzliches Konto,
keine Freigabe und kein App-Passwort nötig. Termine werden weiterhin im Werkstattmanager
bearbeitet. Nur Kundennachrichten benötigen eine eingerichtete Nextcloud-Mailzustellung;
für deren Hintergrundjob muss System-Cron korrekt laufen.
[Einrichtung und Fehlerbehandlung](docs/operations.md#werkstattkalender-und-kundennachrichten).
Optional lässt sich ein ausdrücklich ausgewähltes eigenes Konto aus Nextcloud Mail
als gemeinsame Werkstattadresse verwenden; die Zugangsdaten verbleiben dort.
Firmenname und Logo werden unter **Einstellungen → Firma und Logo** gepflegt und erscheinen auch im
öffentlichen Fahrerformular.

## Umsatz und Werkstattauswertung

Meister öffnen **Auswertung** in der Seitenleiste. Zeitraum auswählen und im Reiter **Auftragsbeträge** über
**Beträge erfassen** den geplanten Netto-Gesamtwert beziehungsweise nach Abnahme den
abgerechneten Istbetrag mit Umsatzdatum eintragen. Fehlende Werte werden angezeigt.
Monatsumsätze, Tagesauslastung, Mitarbeiterzeiten und Soll-/Ist-Abweichungen helfen bei
der Planung; Eigenarbeit ist getrennt. Die Auswertung ersetzt keine Buchhaltung
und verwendet keine fremden Vergleichspreise als eigene Umsätze.

## Kundennachrichten und Fahrzeugfristen

Unter **Stammdaten & Vorlagen → Kundennachrichten** bearbeiten Meister
zehn fertige Textvorlagen: Bestätigung, Änderung, Absage, aufgehobene Abholzeit,
Terminerinnerung, Abholbereit, zwei Abholcode-Nachrichten und Fristenerinnerung. Platzhalter setzen Kundenname,
Fahrzeugkennung, Termin, Abholung, Leistung, Frist und Werkstatt ein. Nachrichten
sind reine Texte. Vorlagen gelten für noch nicht versendete Nachrichten;
Versionsschutz verhindert das Überschreiben fremder Änderungen.

Im Werkstatttermin eine Kundenadresse hinterlegen. Wenn der Meister den Termin auf
**Abholbereit** setzt und speichert, wird die Nachricht automatisch vorgemerkt.
Pro Termin und Adresse wird sie einmal versendet. Auftrag fertigmelden oder
abnehmen sendet allein keine Abholnachricht. Die Abholnachricht setzt einen aktiven zugeordneten Empfängerkontakt, eine E-Mail-Adresse und die Freigabe am Termin voraus.

Bestätigte Termine erhalten bereits vor der Auftragsanlage einen Abholcode. Terminbestätigung, aktivierte Terminerinnerung und Abholbereit-Nachricht enthalten denselben QR-Code; bei Auftragsübernahme bleibt er erhalten. Meister können ihn in der Auftragsansicht drucken oder erneut versenden. Wer den Code besitzt, kann die reduzierte Abholseite öffnen; bei Verlust lässt er sich ersetzen oder widerrufen. Die Mechaniker-Fertigmeldung allein gibt das Fahrzeug nicht zur Abholung frei.

In **Stammdaten → Kunden / Firmen → Bearbeiten** lässt sich die automatische
Fristenerinnerung aktivieren. Neue Kunden sind vorausgewählt; bestehende Kunden
bleiben beim Upgrade deaktiviert. Erforderlich sind eine gültige Kundenadresse,
ein zugeordnetes Kundenfahrzeug und eine offene Frist. In der Fahrzeugakte eine
Frist mit **Zuletzt erledigt am** und Wiederholung anlegen; die nächste Fälligkeit
wird berechnet, wenn „Fällig am“ leer bleibt. HU/24 Monate und Inspektion/12 Monate
sind bearbeitbare Schnellvorgaben, keine verbindlichen Intervalle für jedes Fahrzeug.

Standardmäßig wird 30 Tage vor der nächsten Fälligkeit erinnert: ungefähr elf
Monate nach einer jährlichen Inspektion beziehungsweise 23 Monate nach einer
zweijährlichen HU. Der Vorlauf ist unter **Stammdaten & Vorlagen → Kundennachrichten** von 1 bis 365 Tagen
anpassbar. Kilometerfristen werden bei erreichtem bestätigtem Stand erinnert;
Fahrleistung wird nicht geschätzt. Nach Aktivierung werden auch überfällige offene
Fristen einmal gemeldet. Nach bestätigter Erledigung entsteht die nächste Frist
mit neuem Erinnerungszyklus. Es wird kein Kundentermin automatisch gebucht.

Der bestehende Nextcloud-Mailversand beziehungsweise das konfigurierte Werkstatt-
Mailkonto und Hintergrundjobs sind erforderlich. Wunsch, Empfänger, Fahrzeugbindung
und aktuelle Fälligkeit werden vor Versand erneut geprüft. Fertig- und Fristenmails
enthalten keine zusätzliche Kalenderdatei. Versandfehler sind im Terminbuch sichtbar;
unklare SMTP-Ausgänge werden nicht automatisch erneut gesendet. Ein Versandnachweis
ist keine Bestätigung, dass die E-Mail beim Empfänger gelesen wurde.

## Projekt unterstützen

In der Meisteransicht steht unten links **Projekt unterstützen**. Ein Hinweis erklärt
vor dem Wechsel zu PayPal: freiwilliger Beitrag zu Projektkosten und Weiterentwicklung,
keine Zusatzfunktionen oder individuellen Leistungen und keine Spendenbescheinigung.
Der Button öffnet [paypal.me/Werkstattmanager](https://www.paypal.me/Werkstattmanager).
Der Betrag wird auf PayPal frei gewählt; die App richtet keine wiederkehrenden Zahlungen ein.

Auch diese Projektseite enthält einen direkten Unterstützungslink.
`.github/FUNDING.yml` hinterlegt denselben PayPal.Me-Link für GitHubs
Sponsor-Funktion. Es wird kein GitHub-Sponsors-Konto vorausgesetzt und kein
Zugriff auf Quellcode oder Zusatzfunktionen durch eine Zahlung freigeschaltet.

Der Empfänger ist fest im ausgelieferten Code hinterlegt und kann nicht über
App-Einstellungen, Firmenprofil, API oder eingehende URL-Parameter ersetzt werden.
Serverbetreiber können den quelloffenen Code verändern; absolute Unveränderbarkeit
wird deshalb nicht behauptet. Der öffentliche PayPal.Me-Profilname ist im Zahlungslink
und Quellcode lesbar; eine Empfangs-E-Mail-Adresse wird nicht im Link mitgeliefert.
Es sind keine PayPal-Zugangsdaten enthalten.

PayPal wird erst nach dem ausdrücklichen Weiterklick in einem neuen Tab geöffnet.
Keine eingebetteten PayPal-Skripte, Cookies, Vorabverbindungen oder Übermittlung von
Werkstattdaten; die App verarbeitet oder speichert keine Zahlungen. Tablet, Fahrer
und Terminannahme zeigen keinen Unterstützungsaufruf. Die freiwillige Zahlung ändert
weder die Lizenz noch die steuerlichen Pflichten des Empfängers.

## Voraussetzungen und Installation auf einer Testinstanz

Ziel: Nextcloud 34 und 35, PHP 8.3–8.5 mit GD und Fileinfo. Grundfunktionen wurden auf Nextcloud 34.0.5 mit fiktiven Daten geprüft. Reale Integration geprüft mit
Version 0.4.0 auf Nextcloud 35.0.0/35.0.1 mit PHP 8.5.11, PostgreSQL 17 und
MariaDB 11.8 in allen vier Kombinationen. PHP-Fachtests bestehen unter 8.3/8.4/8.5.
Vor einem Pilotbetrieb müssen die tatsächliche Serverumgebung und ihre Integrationen
separat geprüft werden.
MySQL wurde noch nicht separat getestet; MariaDB-Ergebnisse sind kein MySQL-Nachweis.
Upgrade von 0.3.0 und Datenerhalt wurden zusätzlich auf 35.0.0/MariaDB und
35.0.1/PostgreSQL geprüft. Maßgeblich ist der aktuelle Prüfbericht mit dem
zugehörigen Paketstand; ältere Nachweise werden dort getrennt aufgeführt.
Eine Versionsangabe in `info.xml` ist kein Nachweis getesteter Kompatibilität.

1. Vollständiges Backup von Nextcloud-Datenbank, Konfiguration und AppData sicherstellen.
2. Quellstand mit Node 24.18.x und npm 11.16.x bauen: `npm ci`, `npm run build`.
   PHP benötigt im Betrieb keine mitgelieferten Composer-Bibliotheken; öffentliche
   OCP-Schnittstellen werden von Nextcloud bereitgestellt.
3. Metadaten gegen das offizielle Schema validieren und das Kandidatenpaket prüfen.
   Der eingetragene GitHub-Issue-Tracker ist öffentlich erreichbar.
4. Paket in das konfigurierte Nextcloud-Verzeichnis für eigene Apps entpacken, sodass
   `werkstattmanager/appinfo/info.xml` vorhanden ist. Eigentümer und Leserechte an die
   Testinstallation anpassen. Keine produktive App überschreiben.
5. Auf der Testinstanz als Webserver-Benutzer `php occ app:enable werkstattmanager`
   ausführen. Installation einschließlich Migrationen prüfen.
6. Gruppen `werkstatt-meister` und `werkstatt-tablet` in Nextcloud anlegen. Meisterkonten
   und ein dediziertes Tabletkonto zuordnen. Administratoren haben Einrichtungsrechte;
   zusätzliche Meister können auch einzeln durch einen Administrator freigegeben werden.
   Benachrichtigungen berücksichtigen diese direkten Meisterfreigaben.
7. Als Administrator App öffnen und bei Bedarf unter Einstellungen andere existierende
   Gruppen wählen oder einzelne Nutzer für Meisterzugang beziehungsweise Terminannahme
   freigeben. Mitarbeiterdatensätze, Kunden und Fahrzeuge anlegen.
8. Nextcloud-System-Cron einrichten. Mit Testdaten alle Schritte aus
   [Pilotprüfung](docs/pilot-checklist.md) durchführen.

Namensauswahl am Tablet dient der Zuordnung und ist kein persönlicher Identitätsnachweis.
Die App-Rolle begrenzt keine anderen Nextcloud-Apps oder Freigaben des Tablet-Kontos.

## Entwicklung und Prüfungen

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
composer install
composer test:unit
composer cs:check
composer psalm
```

PHP-Fachtests verwenden eine In-Memory-Datenbank und schmale OCP-Doubles. Sie ersetzen
keine Nextcloud-/SQL-Integration. `npm run build` startet zusätzlich das fertige
Browser-Bundle ohne Node-Globals in vier Rollen; separat mit `npm run test:bundle`.
Dieser Starttest ersetzt keine visuelle Browserprüfung. Falls natives PHP fehlt, unterstützt `npm run test:php`
eine isolierte PHP-WASM-CLI über `WM_PHP_WASM_CLI`; Ergebnisse müssen erfolgreich
abgeschlossen sein, ein Prozess-Exitcode allein reicht bei dieser Laufzeit nicht.
Psalm 6.5 wird unter PHP 8.3 ausgeführt; unter PHP 8.5 trat ein Fehler im Analysewerkzeug auf.

Das offizielle Schema von `https://apps.nextcloud.com/schema/apps/info.xsd` lokal
speichern und mit `python3 scripts/validate-metadata.py /pfad/info.xsd` prüfen.
`python3 scripts/package.py --candidate --schema /pfad/info.xsd` erzeugt einen
unsignierten internen Prüfkandidaten. Paket und SHA-256-Datei liegen in `dist/`.
Die GitHub-Pipeline erzeugt und installiert exakt ihr geprüftes Paket mit PostgreSQL
und MariaDB. Sie veröffentlicht nichts im App Store. Ablauf und Grenzen:
[Release-Vorbereitung](docs/release.md).

## Dokumentation

- [Anforderungen](docs/product-spec.md)
- [Architektur, Rechte und API](docs/architecture.md)
- [Betrieb und Datenschutz](docs/operations.md)
- [Pilotprüfung](docs/pilot-checklist.md)
- [Pilot und Rückkehrverfahren](docs/pilot-rollout.md)
- [Release und Store](docs/release.md)
- [Prüfergebnisse](docs/test-report.md)

Lizenz: AGPL-3.0-or-later; vollständiger Text in `LICENSE`. Bibliotheksnachweise werden
beim Build in `js/third-party-notices.txt` erzeugt. Für serverseitige QR-PNGs werden
`chillerlan/php-qrcode 6.0.1` und `chillerlan/php-settings-container 3.3.0` mit ihren
Lizenztexten in das Releasepaket aufgenommen; es gibt keinen externen QR-Dienst. Vor
Weitergabe auch den zugehörigen Quellstand samt Lockfiles und Buildskripten bereitstellen.
