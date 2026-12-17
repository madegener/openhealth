# Ein eigenes Fachmodul ohne Änderung am Kern erproben

**Entwicklungsstand 10.0.0-alpha.1 · Manifest-API 1 · Nur erfundene Daten.**

Der [Vertrag für Landesmodule](landesmodul-sdk.md) definiert eigene regionale Angaben,
Regeln und Prüfbeispiele für die [Landesprobe](landesmodule.md).
`node sdk.cjs country` prüft eine Landesdatei im entpackten SDK.
Der Austausch funktioniert ohne Verbindung zu einer Praxis.

Für begrenzte Plätze bietet [OpenHealth Studio](studio.md) ein
[Gruppenbeispiel](examples/gruppenangebot/manifest.json) mit Warteliste und
einem getrennten Rückmeldebogen. Der [Vertrag zur Platzvergabe](../server/openapi-reservations.json)
beschreibt die Serveraktionen und die Prüfung von Folgeversionen.

Für einen eigenen Entwurf mit dem entpackten SDK zuerst die
[Offline-Werkstatt](sdk-werkstatt.md) verwenden. Dort lassen sich Formulare,
Verweise, geplante Rechte und synthetische Fälle mit Node.js prüfen. Das
Werkzeug installiert kein Modul und weist keine Rollen zu. Dieses Handbuch
beschreibt die anschließende Probe im Projekt mit Testdatenbank und Browser.

Das Muster [Sprachwerkstatt](examples/sprachwerkstatt/manifest.json)
zeigt einen kleinen Ablauf für die Logopädie. Ein Kartensatz erhält
einen Titel, eine Materialart und eine geplante Anzahl an Spielrunden.
Jede Runde verweist auf einen Kartensatz derselben Akte. Die Oberfläche
zählt diese Verweise. Es gibt keine fachliche Bewertung. Das Beispiel
ist separat importierbar und gehört weder zur Vorinstallation noch zum
vorgesehenen Physiotherapie-Umfang der Version 1.0.

Für Anträge mit bewilligten Einheiten gibt es den gesonderten
[Vertrag für Kontingentserien](../modules/README.md#serien-mit-kontingent)
und die [zugehörige Importprobe](examples/psychotherapie.json).

## Verträge und Lizenz

| Datei | Zweck |
| --- | --- |
| [Manifest-Schema](../modules/manifest.schema.json) | Feldtypen und Struktur für den Editor |
| [Manifest-Validator](../shared/modules.ts) | Zusätzliche Regeln zu Abhängigkeiten, Bezeichnern, Feldgrenzen und Verweisen |
| [Modulhandbuch](../modules/README.md) | API-Pfade, Rechte und Formulare für deklarative Module |
| [Testschema](examples/modulprobe.schema.json) und [Prüfvertrag](examples/modulprobe.ts) | Format der synthetischen Testbeispiele |
| [Testdatei](examples/sprachwerkstatt/probe.json) und [Testprogramm](../server/sdk.test.ts) | Daten und wiederholbarer Versuch über die lokale HTTP-API |
| [Serienvertrag](../server/openapi-series.json) und [Ergotherapie](examples/ergotherapie.json) | Gesondertes Beispiel für Module mit Terminen und Serien |

Für das im Projekt enthaltene SDK einschließlich Validatoren, Schemata,
Beispieldaten und Muster gilt [AGPL-3.0-only](../LICENSE). Das Manifest
nennt die Lizenz unter `publication.license`. Herkunft, Lizenz und
Änderungsverlauf eines importierten Moduls sind Angaben des Autors.
Der [Modulkatalog](modulkatalog.md) unterscheidet diese Angaben von
der lokalen technischen Prüfung.

## Die Probe durchführen

In einer eigenen Arbeitskopie mit Node.js 24 beginnen. Nach `npm ci`
läuft die Formularprüfung auch offline. Die folgenden Befehle jeweils
vom Projektordner aus aufrufen.

```sh
node --import tsx server/modules/check.ts docs/examples/sprachwerkstatt
node --import tsx --test server/sdk.test.ts
```

Der zweite Befehl vergleicht beide JSON-Schemata mit ihren Validatoren
und prüft gültige und ungültige Einträge. Ohne `TEST_DATABASE_URL`
überspringt er den HTTP-Test. Für den vollständigen Durchlauf eine
eigene leere PostgreSQL-Testdatenbank mit der Berechtigung zum Anlegen
von Schemas verwenden. Das Beispiel setzt eine passende lokale
Anmeldung voraus.

```sh
TEST_DATABASE_URL=postgresql://localhost/openhealth_test \
  node --import tsx --test server/sdk.test.ts
```

Erwartet werden **drei bestandene Prüfungen ohne Auslassung**. Das
Testprogramm startet einen temporären Server mit Testsitzungen und
eigenem Datenbankschema. Es prüft die Vorschau, die zunächst inaktive
Installation, die Zurückweisung einer zweiten Installation, die
Aktivierung und die getrennten Rechte von Empfang und Behandlung.
Beim Speichern muss eine Wiederholung mit gleicher Vorgangskennung
denselben Eintrag ergeben. Ein Verweis in einer fremden Akte muss
scheitern. Die Deaktivierung sperrt die gewöhnlichen Zugriffswege,
nach erneuter Aktivierung müssen alle gültigen Einträge unverändert
sichtbar sein. Bei Testende entfernt das Programm sein Schema.
Die Anmeldung über Keycloak prüft die [Freigabeprüfung](freigabe.md)
separat.

### Im Browser nachspielen

1. Eine isolierte [Demo](../README.md#demo-ausprobieren) ohne aktive
   Pilotsimulation öffnen. Als Leitung unter **Module → Manifest
   importieren** ausschließlich die Datei `manifest.json` aus dem
   Beispielordner auswählen. Herkunft, Lizenz, Rechte, Version und
   technische Prüfung kontrollieren. Die Vorschau einmal abbrechen.
   Das Modul bleibt unregistriert.
2. Erneut importieren, installieren und danach separat aktivieren.
   In einer erfundenen Akte unter **Logopädie · Sprachwerkstatt**
   einen Kartensatz „Wolkendorf“ mit Bildkarten und zwei Runden anlegen.
3. Zwei Runden mit diesem Kartensatz speichern. Nach der ersten Runde
   muss beim Kartensatz „1 von 2 dokumentiert“ stehen, nach der zweiten
   „2 von 2 dokumentiert“. In einer anderen Akte darf der Satz nicht zur
   Auswahl stehen.
4. Das Modul deaktivieren und als Leitung im Modularchiv der ersten Akte
   die drei Einträge kontrollieren. Für die Wiederholung der Installation
   eine neue Testumgebung nutzen. Das Abschalten gibt die Kennung nicht
   wieder frei.

## Ein eigenes Muster prüfen

Außerhalb des Kernprojekts einen Ordner mit neuer Modulkennung anlegen.
Er enthält genau ein Manifest (`manifest.json`, `manifest.yaml` oder
`manifest.yml`) und die Datei `probe.json`. Nur das Manifest wird
installiert. Die Testdatei bleibt bei der Entwicklung. Beide Dateien
lassen sich ohne Änderung am Prüfprogramm ersetzen.

- Das Manifest verwendet die gleiche Kennung wie der Ordner, eigene
  Formularnamen, `kind: declarative`, `apiVersion: 1` sowie Lese- und
  Schreibrecht für eigene Einträge. Das Prüfprogramm ist auf
  eigenständige Formulare ohne Abhängigkeiten und Serien beschränkt.
- Die Testdatei enthält `format` mit dem Wert `openhealth-sdk-probe-v1`
  und `synthetic: true`. Unter `entries` einen gültigen Eintrag für
  jedes Formular angeben. Ein Verweis wie `{"entry": 1}` bezeichnet den
  **ersten** bereits angelegten Testeintrag. Das Programm setzt dessen
  tatsächliche Kennung ein. Unter `invalid` mindestens ein Beispiel
  mit ungültigem Feldwert in einem bekannten Formular angeben.
- Höchstens 50 Fälle je Liste, 256 KiB für die Testdatei und 128 KiB für
  das Manifest verwenden. Das Kennzeichen `synthetic` ist eine Erklärung
  der Person, die die Testdaten erstellt. Alle Inhalte selbst prüfen.

```sh
OPENHEALTH_SDK_PROBE=../mein-modul \
TEST_DATABASE_URL=postgresql://localhost/openhealth_test \
  node --import tsx --test server/sdk.test.ts
```

Bei vollständigem Erfolg laufen **fünf Prüfungen ohne Auslassung**.
Das eingebaute Muster wird immer mitgeprüft. Für neue Bausteine und
Fragen zum Prüfprogramm gelten die [Beitragsregeln](../CONTRIBUTING.md).

## Unabhängige Entwicklung nachweisen

**Offen.** Die mitgelieferten Muster stammen aus dem Projekt. Für die
[Roadmap](../ROADMAP.md#11-module-und-community) soll eine unabhängige
Person einen eigenen fachlichen Ablauf entwerfen und nur mit den
veröffentlichten Unterlagen umsetzen. Eine Kopie des Projektmusters mit
umbenannten Feldern reicht als Beleg dafür nicht aus.

Den [Prüfauftrag der Werkstatt](sdk-werkstatt.md#auftrag-an-eine-unabhängige-person)
und das dortige Ergebnisprotokoll mitgeben. Die prüfende Stelle wiederholt
die Offline-Probe mit ihrer eigenen SDK-Kopie. Danach in einer getrennten
Testinstallation die tatsächlich vergebenen Rechte, die Trennung der
Testakten und die Stilllegung des Moduls kontrollieren.

| Prüfprotokoll für die unabhängige Person | Eintrag vor Ort |
| --- | --- |
| Datum, Rolle und organisatorische Unabhängigkeit | offen |
| Geprüfter Quellstand und Versionsnummern von Modul und API | offen |
| Eigener Anwendungsfall, Rollen, Nutzungsgrenzen und synthetische Beispiele | offen |
| Manifest, Lizenz, Versionsverlauf, Testdatei und Prüfsumme | offen |
| Durchlauf mit Testdatenbank, Browserprobe und beobachtete Fehler | offen |
| Benötigte Hilfe, Lücken im Handbuch, erforderliche Kernänderungen | offen |
| Gegenprüfung am gleichen unveränderten Kern, Ergebnis und offene Punkte | offen |

Einen unvollständigen Durchlauf mit dem letzten erfolgreichen Schritt
festhalten. Das Prüfprotokoll und die Freigabe für einen Praxiseinsatz
werden getrennt geführt.
