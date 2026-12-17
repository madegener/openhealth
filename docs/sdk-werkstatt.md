# OpenHealth SDK · Offline-Werkstatt

Mit einem entpackten SDK und **Node.js 24** lässt sich ein eigenes Formularmodul entwerfen und mit erfundenen Daten testen. Das SDK braucht weder Projektordner noch Paketinstallation, Server oder Datenbank. Alle Befehle in diesem Abschnitt im entpackten Ordner ausführen. Die Herkunft der Lieferung vor dem Start über einen unabhängig erhaltenen Prüfwert kontrollieren.

```sh
node sdk.cjs diagnose
node sdk.cjs new materialrunde "Materialrunde"
node sdk.cjs check materialrunde
node sdk.cjs probe materialrunde > ergebnis.json
```

- **diagnose** vergleicht die Dateien mit `checksums.json`, prüft die sechs Schemata und führt die Beispiele **Sprachwerkstatt**, **Gruppenangebot**, **Abfahrtsregel** und **Landesmodule** aus. Die lokalen Prüfsummen erkennen Übertragungsfehler. Sie bestätigen keinen Herausgeber.
- **new** legt einen neuen Ordner mit `manifest.json` und `probe.json` an. Das Muster erfasst ein Spielset und seine Rückgabe. Erwartet werden zwei angenommene und zwei abgelehnte Einträge. Einen vorhandenen Ordner lässt das Werkzeug unverändert.
- **check** prüft das Manifest und zeigt die vorgesehenen Rollenrechte. **probe** prüft zusätzlich die Testfälle. Beide geben JSON aus. Bei Fehlern stehen Diagnose und Position auf dem Fehlerkanal, der Prozess endet mit Code 1. Die Nummer in `entries[0]` beginnt bei null. Zum Ausprobieren die Teilezahl im ersten positiven Fall auf 0 setzen und den Fehler anschließend beheben.
- Das Programm lässt sich auch von einem anderen Arbeitsordner als `node /pfad/zum/sdk.cjs probe materialrunde` aufrufen. Ergebnisse immer außerhalb des Modulordners speichern. Für einen zweiten Lauf einen neuen Dateinamen wählen.

## 9.1 bis 9.6 · Ein Landesmodul prüfen

Im [Vertrag für Landesmodule](landesmodul-sdk.md) stehen die Zuständigkeiten,
die örtlichen Formate und die Gültigkeitsregeln für einen erfundenen
Physiotherapiefall. Im SDK sind die Beispiele für Deutschland (`de`) und
die erfundene Insel Auen (`xz`) jeweils in drei Fassungen enthalten.

```sh
node sdk.cjs country beispiele/country/xz-1.0.0.json
node sdk.cjs country beispiele/country/xz-1.0.0.json beispiele/country/xz-1.1.0.json
node sdk.cjs country beispiele/country/xz-1.1.0.json beispiele/country/xz-1.1.1.json
```

In der zweiten Probe wechselt der Code am örtlichen 15. Januar 2027 von
`XZ-1` auf `XZ-2`. Die dritte Probe erhält alle fünf Prüffälle und meldet
die neue Zuständigkeit über `previous.teamChanged`. Für eine Gegenprobe in
einer eigenen Kopie den erwarteten Code am Stichtag ändern. Die Prüfung
muss abbrechen. Die Werkstatt nimmt weder eine Aktivierung noch eine
Bestätigung des Betreuungsteams vor.

## 7.6 · Persönliche Abfahrtsregel prüfen

Die in OpenHealth Home unter „Haushalt → Regeln“ erzeugte Vorlage lässt sich eigenständig prüfen. Für eine erste Probe liegt ein Beispiel im SDK.

```sh
node sdk.cjs rule beispiele/abfahrtsregel.json
node sdk.cjs rule Abfahrtsregel.json
```

Drei erfundene Termine ergeben vier Zeilen. Die ursprüngliche Uhrzeit wird ersetzt, ein Termin fällt aus und der frühe Termin liegt mit den Beispielwerten in der Ruhezeit. Von 11:30 Uhr abzüglich 30 Minuten bleibt der Hinweis um 11 Uhr. Ändern Sie die Wegezeit und vergleichen Sie das Ergebnis. Der Dateiprüfwert bezieht sich auf die tatsächlich geprüften Bytes. `deviceCalls` bleibt null. Alle gewünschten Ausgaben sind als noch zuzuordnen ausgewiesen.

Die Vorlage darf nur die Felder aus `modules/household.schema.json` enthalten. Gleicher Beginn und gleiches Ende einer Ruhezeit sind unzulässig. Ohne Ruhezeit gilt `quiet: null`. Das Programm verwirft doppelte Schlüssel und zusätzliche Felder. Es nimmt keine Verbindung zu Geräten auf. Eine erfolgreiche Probe aktiviert keine Regel. Ein Zielgerät erhält erst nach erneuter Auswahl in Home und Zuordnung am getrennten Adapter einen Plan.

## 4.2 · Zwei Anmeldungen für den letzten Platz

Für Platzvergaben liegt ein vollständiges Beispiel unter `beispiele/gruppenangebot`. Zum Bearbeiten den Ordner unter Beibehaltung der Kennung an einen neuen Ort kopieren. Aus einem Studio-Projekt die Dateien `manifest.json`, `probe.json` und optional `lesson.json` in einen eigenen Ordner mit der Modulkennung legen.

```sh
node sdk.cjs check beispiele/gruppenangebot
node sdk.cjs probe beispiele/gruppenangebot > gruppe-ergebnis.json
```

Zu Beginn sind fünf von sechs Plätzen belegt. Zwei Empfangskonten melden gleichzeitig je eine Testperson mit Wartelistenwunsch an. Die erste Zusage belegt den letzten Platz. Die andere Person wartet. Ein Konto aus der Behandlung darf die Buchung nicht ändern. Nach einer Absage am Empfang rückt die wartende Person erst bei ausdrücklicher Bestätigung nach.

Der Prüflauf spielt **beide möglichen Reihenfolgen** des gleichzeitigen Schritts bis zum Ende durch. In `baseline` steht die feste Gegenprobe für die konfigurierte Platzgrenze, in `steps` der eingereichte Ablauf. Unter `checks` steht je Reihenfolge und Schritt, welches Testkonto für welche Testperson welches Ergebnis erhielt. Eine doppelte Zusage, abweichende Belegung oder falsche Erwartung beendet den Lauf mit Fehler. Für einen Gegenversuch im ersten Schritt unter `expect` zweimal `Gebucht` eintragen.

Menschen und KI-Agenten können eigene Abläufe als JSON einreichen. Die Werkstatt akzeptiert ausschließlich Daten. Für den Editor gilt `modules/reservations.schema.json`. Eine Änderung zusammen mit dem zugehörigen Manifest übergeben und auf der Empfängerseite neu prüfen.

| Angabe in `probe.json` | Bedeutung |
| --- | --- |
| `format`, `synthetic` | `openhealth-sdk-reservations-v1` und `true`. Ausschließlich erfundene Fälle. |
| `capacity`, `waitlist`, `initial` | 1 bis 100 Plätze und Wartelistenregel wie in `manifest.reservations`. Von 0 bis zur Platzgrenze belegte Plätze, Testpersonen ab 1 durchnummeriert. |
| `steps`, `minute` | 1 bis 100 Schritte mit aufsteigenden Minuten ab Versuchsbeginn. Für höchstens einen Schritt zwei gleichzeitige `changes` von verschiedenen Konten angeben. |
| `account`, `person` | `reception-1` und `reception-2` dürfen buchen, `treatment` darf die Belegung nur lesen. Testperson 1 bis 300 oder `lastBooked` bzw. `firstWaiting` im jeweiligen Verlauf. |
| `action` | `book` bucht nur einen freien Platz. `wait` erlaubt bei fehlendem Platz auch die Warteliste. `cancel` sagt ab, `promote` bestätigt das Nachrücken der ersten wartenden Person. |
| `expect`, `booked`, `waiting` | Erwartete Ergebnisse des Schritts in beliebiger Reihenfolge und anschließende Anzahl an Buchungen und Wartenden. Mögliche Ergebnisse sind `Gebucht`, `Warteliste`, `Abgesagt`, `Nachgerückt`, `Abgewiesen` und `Kein Recht`. |

Die Werkstatt verwendet dieselbe Platzvergabe wie der Server. Konten und Zeitverlauf sind simuliert. Für die gesonderte Serverprüfung zwei echte Testkonten mit eigenen Rechten und gleichzeitigen Anfragen an dieselbe Testdatenbank verwenden. Rückmeldungen über das persönliche Formular an eine gültige Buchung derselben Testakte binden. Der SDK-Bericht belegt weder Datenbanksperren noch vergebene Rechte.

## 4.3 · Academy

Ein Gruppenprojekt kann mit `lesson.json` zwei Übungsfälle mitliefern. Im Schema `modules/academy.schema.json` sind `format` mit `openhealth-academy-v1`, `synthetic` mit `true`, das Lernziel `goal` und die Fälle `guided` und `challenge` festgelegt. In jedem Fall wählt `cancel` mit `first` oder `last` die absagende Testperson. `feedback` enthält eine erfundene Rückmeldung. In der Probe müssen sich beide Fälle vollständig durchspielen lassen. Das Ergebnis enthält den Prüfwert von `lesson.json` und die Anzahl der durchgespielten Fälle.

Für die interaktive Übung **Module → OpenHealth Studio → Academy** öffnen. Bei einem eigenen Projekt dessen `studio.json` mit der eingebetteten Übung verwenden. Am Empfang die Absage und die telefonische Bestätigung bearbeiten. Ohne Warteliste wird der Platz neu gebucht. Zur Behandlung wechseln und die Rückmeldung der nachgerückten Person prüfen. **Ohne Hinweise üben** startet den zweiten Fall mit neuen Testpersonen. **Übung zurücksetzen** beginnt beim ersten Fall mit der ursprünglichen Belegung. Die Übung verbleibt im Fenster und schreibt nichts in den Praxisbestand.

## Auftrag an eine unabhängige Person

Ein eigenes, kleines Fachmodul für eine erfundene Praxis entwerfen, zum Beispiel die Planung eines Gruppenangebots mit getrennt erfassten Rückmeldungen. Einen eigenen Ablauf wählen und dessen Grenzen beschreiben. Bezeichnungen im Spielset auszutauschen genügt nicht. Nur das entpackte Paket, einen Texteditor und Node verwenden. Bei einer Lücke die Stelle im Handbuch, die nötige Hilfe und den letzten gelungenen Schritt festhalten.

1. Eine neue Kennung und einen sprechenden Titel wählen. Die von `new` erzeugten Formulare ersetzen. Zwei eigene Formulare verbinden, eine Auswahl, eine fachlich sinnvolle Grenze und mindestens ein optionales Feld vorsehen. Keine Diagnosen, Verordnungen oder echten Daten aufnehmen.
2. Für jedes Formular einen fehlerfreien Fall und insgesamt mindestens zwei fehlerhafte Fälle angeben. Einen Grenzwert und ein ungültiges Datum oder eine ungültige Auswahl prüfen. Schritte, erwartete Ergebnisse und tatsächliche Diagnosen festhalten.
3. Anhand der Rechteausgabe eine Rolle zum Lesen des ersten Formulars und eine für die Bearbeitung des zweiten entwerfen. Benötigte Leserechte begründen. Lizenz, Autor, Quelle, Beschreibung und Versionsverlauf im Manifest prüfen.
4. Zum Gegenlesen nur die beiden Datendateien, das ausgefüllte Protokoll und die Ergebnisdatei übergeben. Die prüfende Stelle wiederholt die Probe mit ihrer eigenen SDK-Kopie. Keine fremden Programme oder Installationsskripte ausführen.

## Nachschlagen

**Dateien.** Das Verzeichnis heißt wie die Modulkennung. Es enthält genau ein reguläres Manifest bis 128 KiB (`manifest.json`, `manifest.yaml` oder `manifest.yml`) und für die Probe eine reguläre `probe.json` bis 256 KiB. YAML erlaubt ein Dokument ohne eigene Tags oder Aliase. Die Editor-Schemata liegen im SDK unter `modules/manifest.schema.json` und `modules/modulprobe.schema.json`. Unter `beispiele/sprachwerkstatt` steht ein zweites vollständiges Muster mit Zähler und Verweisen. Es verwendet hier ausdrücklich zugewiesene Rechte.

**Manifest.** Für die Werkstatt gelten `apiVersion: 1`, `kind: declarative`, `explicitAccess: true`, `permissions: ["entries:read", "entries:write"]`, leere `dependencies` und eigenständige Formulare ohne Ausgabeaktionen. Die Kerndefinition ist umfangreicher. Serien, Abrechnung und externe Dienste gehören in eigene Prüfverfahren. Unter `publication` Quelle, Lizenzkennung und Änderungen mit der aktuellen Version zuerst eintragen. Das Versionsformat ist `0.1.0`.

Modul- und Formularkennungen beginnen mit einem Kleinbuchstaben, danach sind Kleinbuchstaben, Ziffern und Bindestriche erlaubt, insgesamt bis zu 63 Zeichen. Feldkennungen dürfen nach dem ersten Zeichen auch Großbuchstaben enthalten. `core` und die von `diagnose` ausgegebenen Kennungen sind reserviert. Bis zu 20 Formulare mit je 1 bis 50 Feldern anlegen. Ein Feld hat `id`, `label`, `type` und `required`. Einträge brauchen mindestens einen Wert.

| Feldtyp | Beispiel und Einschränkung |
| --- | --- |
| `text`, `textarea` | Bis 500 bzw. 10.000 Zeichen |
| `date` | Kalendertag wie `2026-03-16` |
| `number` | Ganze Zahl innerhalb der optionalen Grenzen `min` und `max` |
| `select` | Ein Wert aus `options` |
| `reference` | `formId` benennt ein früher definiertes Formular. Der Testwert `{"entry": 1}` verweist auf den **ersten** bereits angenommenen Fall in `entries`. |

**Testdaten für einfache Formulare.** `format` bleibt `openhealth-sdk-probe-v1`. Mit `synthetic: true` bestätigt die Person, ausschließlich erfundene Werte zu verwenden. Das Werkzeug kann deren Herkunft nicht prüfen. Unter `entries` und `invalid` jeweils 1 bis 50 Fälle mit `formId` und `values` eintragen. Ein unbekanntes Formular oder ein unauflösbarer Testverweis ist ein Fehler der Testdatei und zählt nicht als abgelehnter Feldwert.

**Rechte.** Die Praxisleitung hat die Formularrechte. Empfang und Behandlung erhalten sie bei diesem Profil nicht automatisch. Bei normalen Formularen setzt Lesen Aktenleserechte voraus. Schreiben erfordert Aktenschreibrechte, Leserecht am eigenen Formular und Leserechte für die Ziele verpflichtender Verweise. Die Platzvergabe verwendet eigene Buchungsrechte und das Leserecht auf Patientendaten. Persönliche Rückmeldungen brauchen weiterhin Akten- und Formularrechte. `rights` listet die Formularrechte und solche Verweise. Das SDK vergibt keine Rollen und installiert nichts.

## Ergebnisprotokoll zum Kopieren

Die Datei `ergebnis.json` enthält SDK- und Modulversion, die SHA-256-Werte des normalisierten Manifests und der unveränderten Testdatei sowie das Ergebnis pro Fall. Sie belegt ausschließlich die Offline-Prüfung. Bei Abbruch stattdessen den Fehler und den letzten gelungenen Schritt protokollieren.

| Gegenstand | Eintrag der prüfenden Person |
| --- | --- |
| Datum, Rolle und organisatorische Unabhängigkeit | offen |
| SDK-Version, Bezug und unabhängige Prüfsumme der Lieferung | offen |
| Eigener Anwendungsfall, Grenzen und Rechte je Rolle | offen |
| Modulversion, Herkunft, Lizenz und Ergebnisdatei | offen |
| Erwartete Ergebnisse, Abweichungen und letzte erfolgreiche Prüfung | offen |
| Zeitaufwand, benötigte Hilfe und Lücken in Werkzeug oder Handbuch | offen |
| Änderungen am Kern erforderlich und Begründung | offen |
| Wiederholung durch zweite Person am unveränderten Stand | offen |
| Getrennte Prüfung von Import, Rollen, Aktenbezug und Stilllegung | offen |

Die unabhängige Gegenprüfung und jede Betriebsfreigabe bleiben offen. Für die spätere Gegenprobe in einer isolierten Testinstallation nur das Manifest importieren. Vorschau, inaktive Installation und separate Aktivierung prüfen. Empfang und Behandlung ohne Zusatzrolle müssen abgewiesen werden. Anschließend die beiden entworfenen Rollen vergeben, Zugriff und Schreibgrenzen prüfen, einen Verweis auf eine fremde Testakte ablehnen lassen und das Modul deaktivieren.

## Paket erzeugen und Lizenz

Für die Erstellung im OpenHealth-Quellbaum nach `npm ci` den Befehl `node scripts/sdk-kit.mjs neuer-sdk-ordner` verwenden. Das SDK enthält die zugehörigen Projektquellen und Build-Eingaben unter `source/`. Die Erstellung ist vom Offline-Einsatz getrennt. Für das SDK und die Muster gilt AGPL-3.0-only gemäß `LICENSE`. Die Lizenztexte für Zod, YAML und das Bauwerkzeug esbuild stehen unter `licenses/`.
