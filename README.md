# ![OpenHealth](docs/images/openhealth.webp)

[Demo ausprobieren](#demo-ausprobieren) · [Praxishandbuch](docs/workspace.md) · [Entwicklung](#entwicklung) · [Roadmap](ROADMAP.md) · [Versionshinweise](CHANGELOG.md)

**OpenHealth ist eine quelloffene Praxissoftware zum Selbsthosten.** Im Browser
plant das Team Termine, führt Patientenakten und dokumentiert Behandlungen.
Die Anwendung läuft lokal mit PostgreSQL und Keycloak und kommt nach der
Installation ohne Cloud-Dienste aus.

> [!WARNING]
> **Alpha-Version. Nur mit erfundenen Daten testen.** OpenHealth ist für den
> Praxisbetrieb noch nicht freigegeben. Der [Entwicklungsstand](docs/roadmap-stand.md)
> zeigt, was bereits funktioniert und welche Prüfungen noch ausstehen.

![Wochenkalender der Demopraxis mit farblich markierten Terminarten und Warteliste](docs/images/kalender.png)

## Demo ausprobieren

Die Demo enthält **40 fiktive Patienten, ein vierköpfiges Team und sechs Wochen
mit Terminen**. Du brauchst Node.js 24 mit npm, Docker Compose v2, OpenSSL
und eine POSIX-Shell.

```sh
git clone https://github.com/whatifthisworks/openhealth.git
cd openhealth
npm run demo
```

1. Öffne [OpenHealth auf Port 5174](http://127.0.0.1:5174/) und wähle **Mit Keycloak anmelden**.
2. Melde dich als `admin@openhealth.local` an. Das zufällige Startkennwort steht unter `ADMIN_PASSWORD` in der automatisch erstellten Datei `.env.demo`.
3. Öffne auf der [Startseite](docs/workspace.md#nach-der-anmeldung) eine Terminzeile oder wähle im Kalender einen Termin und **Zur Akte**. Unter **Physiotherapie → Verordnung anlegen** kannst du [eine Serie mit sechs Einheiten planen](docs/physiotherapie.md).

Die [Patienten-App](http://127.0.0.1:5174/patienten-app/) hat einen eigenen Einstieg.
Mit `npm run demo:stop` beendest du die Demo. Konten und Daten bleiben erhalten.
Die Demo verlangt keinen zweiten Faktor. Verwende sie nur lokal.

## Ärztliche Heilmittelverordnung in der Testpraxis

Für Muster 13 mit synthetischen Akten zuerst `npm run hmv:data` und dann
`npm run demo:hmv` ausführen. Unter **Module → Heilmittel verordnen** das
Modul installieren und aktivieren. **Vorgaben** zeigt den letzten Abruf und
die verfügbaren Zeiträume. Ohne gültigen Stand bleibt die Ausstellung gesperrt.
Die [Kurzanleitung](docs/heilmittelverordnung-praxis.md) erklärt auch den
Start mit festen KBV-Prüfdaten. Die [Docker-Prüfung](docs/heilmittelverordnung-docker.md)
dokumentiert den Betrieb mit automatischen Aktualisierungen und die Testgrenzen.

## DMP und Hautkrebsscreening im Prüflabor

Mit Python und lxml die [Laborprofile vorbereiten](docs/dmp.md) und
`npm run dmp:data` ausführen. Die Datei `output/dmp/Prueflabor.html`
öffnet alle 30 Varianten offline. Im Studio unter **DMP & eHKS** lässt sich
die Datei `laborprofile.json` aus demselben Ordner öffnen. Nur synthetische
Testdaten verwenden. Die XML-Ausgabe enthält den Beispielkopf der KBV.

## Neue Abläufe für Psychotherapiepraxen

Der aktuelle Quellstand ergänzt die Basis 10.0 Alpha um drei getrennte Laborfunktionen. Beim Start migriert die Anwendung die Testdatenbank auf **Schema 18**. Die Versionsnummern in der Tabelle beziehen sich auf die [Roadmap](ROADMAP.md).

| Ziel | In der lokalen Demo ausprobieren | Noch offen |
| --- | --- | --- |
| [13.0 · KIM](docs/kim.md) | Als Praxisleitung unter **KIM-Postfach** einen Musterbrief freigeben, von Nord nach Süd zustellen und dort beantworten. In der Testakte öffnet **Briefe aus dem KIM-Postfach** die bestätigte Korrespondenz. | TI-Anschluss, qualifizierte Signatur und unabhängige Gegenstelle |
| [14.0 · Video](docs/video.md) | Unter **Kalender → Videosprechstunde** den Testdienst aktivieren. Für einen eigenen Einzeltermin eine Einladung erstellen und in einem zweiten Browser öffnen. | Zertifizierter Anbieter und Erprobung auf getrennten Geräten |
| [15.0 · Sitzungsprotokoll](docs/session-protocol.md) | In der Patientenakte unter **Neuer Eintrag → Sitzungsprotokoll** mit der manuellen Vorlage beginnen. Mit [lokalen Diensten](docs/ai.md) lassen sich Diktate transkribieren und belegte Passagen einzeln prüfen. | Modellbewertung und Zeitvergleich durch zwei Fachkräfte |

KIM und Video erfordern eine eigene Testinstallation mit `SEED_DEMO=true`. Der Videodienst ist anfangs ausgeschaltet. Es gibt keine automatische Aufzeichnung oder Abrechnung. Die öffentliche Lesedemo bietet keinen Zugriff auf die Schreibfunktionen.

## Eine Serie in zwei Landesprofilen · 10.0 Alpha

Deutschland und die erfundene Insel Auen planen dieselben sechs
Physiotherapiesitzungen. Ein Termin fällt aus und wird nachgeholt.
Die ersten drei Leistungen behalten beim Regelwechsel ihren bisherigen
Code. Am Ende stimmen in beiden Praxen die 180 Minuten überein.

1. Das [Übungspaket für 10.0 Alpha](website/public/openhealth-landesmodule-10.0.0-alpha.1.zip)
   entpacken und **landesmodule.html** lokal öffnen. **Deutschland** oder
   **Insel Auen** wählen und **Serie planen** anklicken.
2. Nach dem Beleg unter **Vergleich** das Ergebnis der anderen Praxis laden.
   Auf der Insel unter **Pflegewechsel** die neue Betreuung und den
   Rückweg prüfen. [Schritt für Schritt durch die Landesprobe](docs/landesmodule.md).
3. Für eigene Profile die [SDK-Anleitung](docs/landesmodul-sdk.md)
   verwenden. Im Projekt baut `npm run landesmodule:paket` die Übung.
   `npm run test:country-build` vergleicht zwei eigenständige Offline-Bauten.

Die [Probe über die Praxis-API](docs/landesmodule-serverprobe.md)
verwendet zwei getrennte Testbestände. Die Profile behandeln ausschließlich
erfundene Fälle und Testcodes. Echte Abrechnung ist ausgeschlossen.

## Nach der Entlassung · 9.0 Alpha

Wer organisiert Leas ersten Pflegebesuch, wer klärt den Plan und wer
informiert sie über den korrigierten Befund? Die [Entlassungsprobe](docs/entlassung.md)
verbindet sechs getrennte lokale Übungsbestände. Die Klinik sieht jederzeit,
wie viele der drei Aufgaben noch offen sind.

1. [Übungspaket für 9.0 Alpha](website/public/openhealth-entlassung-9.0.0-alpha.1.zip)
   entpacken und **entlassung.html** öffnen. **Probe beginnen** wählen.
2. Für Leas Sicht **uebersicht.html** öffnen und **Lea.ohsicht** mit dem
   öffentlichen Beispielkennwort `Lea-Testuebersicht-9` laden. Die
   [persönliche Übersicht](docs/notfalluebersicht.md) funktioniert offline
   auf Deutsch und Englisch.
3. Zum Nachbauen im Projekt nach `npm ci` den Befehl `npm run entlassung:paket`
   ausführen. Für dieses Paket sind Node.js 24 und Python 3 erforderlich.

[Plan und Befund](docs/plan-und-befund.md) enthalten erfundene Testzeichen.
Der Rollenwechsel im selben Fenster und die unsignierten Dateien dienen
ausschließlich der Übung. Für die Teilnahme ist kein Praxiszugang nötig.

## OpenHealth Home

Mit [OpenHealth Home](docs/home.md) verwaltet Maja ihre Unterlagen offline.
Im [Übungspaket für 7.0 Alpha](website/public/openhealth-home-7.0.0-alpha.1.zip)
kannst du [ihr Tagebuch öffnen und eine Frage für die Praxis vorbereiten](docs/home.md#in-fünf-minuten-ausprobieren).

**Tagesplan ab 8.0 Alpha**

Die Praxis schlägt vor, Majas Termin **von 10:30 Uhr auf 11:30 Uhr**
zu verschieben. Erst wenn die Praxis die Umbuchung bestätigt und Maja die
neue Termindatei übernimmt, wechselt die Abfahrt von 10 auf 11 Uhr. Ihr Bruder
muss die Fahrt erneut zusagen. Die Praxis erhält keine Fahrtdaten.

<p align="center">
  <img src="docs/images/vorschlag.png" width="395" align="top" alt="Offener Vorschlag für 11:30 Uhr. Die Abholung um 10 Uhr bleibt zugesagt.">
  <img src="docs/images/umbuchung.png" width="395" align="top" alt="Bestätigte Umbuchung auf 11:30 Uhr. Die Abholung um 11 Uhr muss neu angefragt werden.">
</p>

<details>
<summary><strong>Den Tagesplan ohne Praxisserver ausprobieren</strong></summary>

Baue das [Übungspaket](docs/haushalt.md) im Projektordner mit Node.js 24 und Python 3.

```sh
npm ci
node --import tsx scripts/household-kit.mjs output
```

Entpacke die Datei `OpenHealth-Haushalt-*.zip` aus `output/` und öffne
`unterlagen.html` im Browser. Lade `Maja.ohmappe` mit dem öffentlichen
Übungskennwort `Maja-Testmappe-8`. Übernimm unter **Haushalt → Tagesplan**
zuerst `01-Vorschlag.json`, dann `02-Umbuchung.json`.

Weitere Übungen zum [Terminabgleich](docs/terminabgleich.md), zur
[Begleitung](docs/begleitung.md) und zu [Hinweisen im Haushalt](docs/haussteuerung.md).

</details>

## Anleitungen

| Was möchtest du tun? | Einstieg |
| --- | --- |
| Den Praxisalltag organisieren | [Kalender und Warteliste](docs/kalender.md) · [Aufgaben und Übergaben](docs/arbeitsbereich.md) · [Dokumente](docs/dokumente.md) |
| Module ausprobieren | [Physiotherapie](docs/physiotherapie.md) · [Psychotherapie](docs/psychotherapie.md) · [Weitere Fachmodule](docs/fachmodule.md) · [Privatabrechnung](docs/privatabrechnung.md) |
| Die Patientenseite kennenlernen | [Patienten-App](docs/patienten-app.md) · [Offline-Mappe](docs/unterlagenmappe.md) · [Tagebuch und Messwerte](docs/tagebuch.md) |
| Eine Testpraxis einrichten | [Installation mit zweitem Faktor](docs/deployment.md) · [HTTPS](docs/https.md) · [Team und Rechte](docs/workspace.md#konten-und-rechte) |
| Praxisabläufe testen | [Generalprobe](docs/generalprobe.md) · [Pilotsimulation](docs/pilotbetrieb.md) · [Abschlussprüfung](docs/abschlusspruefung.md) |
| Einen Wechsel vorbereiten | [Sicherung und Wiederanlauf](docs/wiederanlauf.md) · [Datenmigration](docs/data-protection.md) · [Wartung](docs/wartung.md) |

**Vor einem Update** beide Datenbanken, Konfiguration und Schlüssel sichern.
Prüfe die [Migration und den Rückweg](docs/wiederanlauf.md#6--update-und-rückweg)
zuerst an einer getrennten Kopie.

## Entwicklung

Die [Bibliothek für medizinische Schnittstellen](packages/README.md) stellt
BMP, GDT, LDT, KVDT, Heilmittel, FHIR und DICOM als einzeln installierbare
Pakete bereit. `npm run test:interfaces` erstellt die npm-Archive und einen
Prüfbericht in `output/interfaces/`. Die [Paketprüfungen](https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml)
decken synthetische Teilprofile ab. Produktspezifische Zertifizierungen bleiben offen.

Die [Weboberfläche](web/src) nutzt React und TypeScript. Die
[REST-API v1](server/README.md) läuft mit Express. Eigene Formulare und
Fachmodule lassen sich mit dem [Modul-SDK](docs/sdk.md) als JSON oder YAML beschreiben.

- [Entwicklungsumgebung einrichten und Tests ausführen](docs/entwicklung.md)
- [Entwicklerdokumentation](developer-docs/README.md), [Zertifizierung in Deutschland](developer-docs/content/docs/germany/index.mdx) und [Beispiel für ein eigenes Modul](docs/examples/sprachwerkstatt/manifest.json)
- [Beiträge und Fehlerberichte](CONTRIBUTING.md) · [Sicherheitsprobleme vertraulich melden](SECURITY.md)

## Lizenz

[GNU Affero General Public License, Version 3](LICENSE) (AGPL-3.0-only).
