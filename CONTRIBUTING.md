# Zu OpenHealth beitragen

Eine neue fachliche Funktion beginnt mit einem kleinen, erfundenen Fall.
Was soll eine Person in welcher Rolle als Nächstes tun können? Welche
Informationen darf die Person dabei sehen? Wann muss der Vorgang anhalten?

- Für ein neues Formular zuerst die [Modulprobe](docs/sdk.md) ausprobieren.
  Die beiden Dateien eines eigenen Beispiels können außerhalb des
  Projektordners liegen.
- Für neue Formulare in der React-App sind [React Hook Form und Zod](docs/entwicklung.md#formulare-entwickeln)
  der Standard. Bestehende Formulare bei fachlichen Änderungen schrittweise umstellen.
- Bei einer Lücke im SDK den fehlenden Baustein mit zwei Anwendungsfällen
  beschreiben. Entscheidungen über eine neue Schnittstelle oder einen
  geänderten Datenbestand im [Entscheidungsprotokoll](docs/entscheidungen.md)
  festhalten.
- Für einen Fehler Version, Umgebung, kleinsten reproduzierbaren Ablauf,
  Erwartung und Beobachtung angeben. Sicherheitsprobleme über den
  [vertraulichen Meldeweg](SECURITY.md) behandeln.

## Lokal prüfen

Node.js 24 und npm in einer separaten Arbeitskopie verwenden. Alle
Beispiele, Testdaten, Protokolle und Bildschirmbilder müssen frei von
echten Praxisdaten sein. Dafür einen Fall von Grund auf erfinden.
Zugangsdaten, Sitzungen, Schlüssel, Sicherungen und Konfigurationsdateien
mit Geheimnissen bleiben außerhalb des Beitrags.

```sh
npm ci
npm run build
npm test
```

Ohne Datenbank überspringt `npm test` die Integrationstests. Für den
vollständigen Anwendungstest eine leere PostgreSQL-Testdatenbank mit
Berechtigung zum Anlegen eigener Schemas bereitstellen. Die folgende
Adresse ist ein lokales Beispiel.

```sh
TEST_DATABASE_URL=postgresql://localhost/openhealth_test npm run test:release
```

Für die [Demo](README.md#demo-ausprobieren) Docker Compose verwenden.
Die [Freigabeprüfung](docs/freigabe.md) und die
[Generalprobe](docs/generalprobe.md) beschreiben die umfangreicheren
Prüfungen samt Voraussetzungen. Ein lokaler Testlauf kann unabhängig
von einer Pilotpraxis stattfinden.

## Einen Änderungsvorschlag vorbereiten

1. Einen kleinen, zusammenhängenden Beitrag mit Beispiel und Test
   einreichen. Bei Fehlerkorrekturen zeigt ein Regressionstest, wie der
   Fehler ausgelöst wird. Bei neuen Rechten auch die Ablehnung mit einem
   unberechtigten Konto prüfen.
2. Betroffene Rollen, geänderte Felder, Kompatibilität, Datenübernahme
   und Rückweg beschreiben. Bei Änderungen am öffentlichen Vertrag
   Schema, Beispiel und Handbuch gemeinsam aktualisieren. Der
   [API-Überblick](server/README.md) nennt die Teilverträge.
3. Im Pull Request die geprüften Befehle und Ergebnisse nennen,
   ausgelassene Tests und Grenzen offen aufführen. Vor einer Freigabe
   prüft eine zweite Person Rechteänderungen, Migrationen und Rückweg.
   Die fachliche Abnahme und unabhängige Prüfung gesondert dokumentieren.
4. Bei Tool- oder KI-Unterstützung bleibt eine Person für die Durchsicht
   und die Testbelege verantwortlich. Nur erfundene Beispiele als Eingabe
   verwenden. Erläutern, welche Teile automatisiert entstanden sind und
   welche Schritte jemand selbst geprüft hat.

Für die Projektquellen einschließlich SDK und Muster gilt
[AGPL-3.0-only](LICENSE). Eigene Beiträge zur Aufnahme in diese Quellen
unter derselben Lizenz bereitstellen. Fremde Bestandteile mit Herkunft,
Version und Lizenz ausweisen. Für den Umgang miteinander gilt der
[Verhaltenskodex](CODE_OF_CONDUCT.md).
