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

## OpenHealth Home

Mit [OpenHealth Home](docs/home.md) verwaltet Maja ihre Unterlagen offline.
Im [Übungspaket für 7.0 Alpha](website/public/openhealth-home-7.0.0-alpha.1.zip)
kannst du [ihr Tagebuch öffnen und eine Frage für die Praxis vorbereiten](docs/home.md#in-fünf-minuten-ausprobieren).

**Vorschau auf den Tagesplan in 8.0 Alpha**

Die Praxis schlägt vor, Majas Termin **von 10:30 Uhr auf 11:30 Uhr**
zu verschieben. Erst wenn die Praxis die Umbuchung bestätigt und Maja die
neue Termindatei übernimmt, wechselt die Abfahrt von 10 auf 11 Uhr. Ihr Bruder
muss die Fahrt erneut zusagen. Die Praxis erhält keine Fahrtdaten.

<p align="center">
  <img src="docs/images/vorschlag.png" width="395" align="top" alt="Offener Vorschlag für 11:30 Uhr. Die Abholung um 10 Uhr bleibt zugesagt.">
  <img src="docs/images/umbuchung.png" width="395" align="top" alt="Bestätigte Umbuchung auf 11:30 Uhr. Die Abholung um 11 Uhr muss neu angefragt werden.">
</p>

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

Die [Weboberfläche](web/src) nutzt React und TypeScript. Die
[REST-API v1](server/README.md) läuft mit Express. Eigene Formulare und
Fachmodule lassen sich mit dem [Modul-SDK](docs/sdk.md) als JSON oder YAML beschreiben.

- [Entwicklungsumgebung einrichten und Tests ausführen](docs/entwicklung.md)
- [Englische Entwicklerdokumentation](developer-docs/README.md) und [Beispiel für ein eigenes Modul](docs/examples/sprachwerkstatt/manifest.json)
- [Beiträge und Fehlerberichte](CONTRIBUTING.md) · [Sicherheitsprobleme vertraulich melden](SECURITY.md)

## Lizenz

[GNU Affero General Public License, Version 3](LICENSE) (AGPL-3.0-only).
