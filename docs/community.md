# Community-Verzeichnis und WebAssembly-Probe

**Lokales SDK-Labor · API v1 · Nur synthetische Beispiele**

Der bisherige [Modulkatalog](modulkatalog.md) funktioniert weiterhin allein.
Die folgenden Werkzeuge sind freiwillig und laufen außerhalb der App in einer
Arbeitskopie mit Node.js 24 und installierten Entwicklungsabhängigkeiten.
Sie verwenden lokale Dateien. Die Praxis entscheidet, ob sie ein Verzeichnis
übernimmt und welche Modulversion sie einzeln prüft.

## 1. Verzeichnis erstellen

Für die Probe ein neues, privates Arbeitsverzeichnis außerhalb des Projekts
anlegen. Alle Befehle in derselben Shell vom Projektordner aus ausführen.

```sh
umask 077
LAB="$(mktemp -d)"
node scripts/signature.mjs keygen "$LAB/beispiel.key"
node --import tsx scripts/community.mjs publish \
  --catalog beispiele --revision 1 --days 30 \
  --key "$LAB/beispiel.key" --out "$LAB/stand-1.json" \
  --module docs/examples/sprachwerkstatt
```

Der Herausgeber signiert ein vollständiges Verzeichnis samt Modulen, Kennung,
Revision, Gültigkeit und Rückrufen. Der Aufruf meldet unter `anchor` den
SHA-256-Fingerabdruck des öffentlichen Schlüssels in DER/SPKI und unter
`modules` den jeweiligen Manifestprüfwert. Der private Ed25519-Schlüssel
bleibt beim Herausgeber. Für diese Probe getrennte Testschlüssel benutzen.
Keine Betriebs-, Update- oder Sicherungsschlüssel wiederverwenden.

Die Datei `stand-1.json` enthält den signierten Stand. Der öffentliche
Schlüssel muss über einen separat geprüften Weg vorliegen. Vor der ersten
Übernahme den Fingerabdruck unabhängig vergleichen. Einen Schlüsselwechsel
und einen neuen Verzeichnisnamen jeweils separat prüfen.

## 2. In der Praxis prüfen und spiegeln

```sh
node --import tsx scripts/community.mjs verify --catalog beispiele \
  --key "$LAB/beispiel.key.pub" --file "$LAB/stand-1.json"
node --import tsx scripts/community.mjs init --catalog beispiele \
  --key "$LAB/beispiel.key.pub" --file "$LAB/stand-1.json" --store "$LAB/spiegel"
node --import tsx scripts/community.mjs list --catalog beispiele \
  --key "$LAB/beispiel.key.pub" --store "$LAB/spiegel"
```

- `verify` kontrolliert eine einzelne Datei, Signatur, Verzeichniskennung
  und Gültigkeit. Es kennt keine bisherige Revisionsnummer oder lokale Sperre.
- `init` legt genau einmal einen privaten Spiegel an. Nur einen unabhängig
  bestätigten aktuellen Stand zur Initialisierung verwenden.
- `mirror` übernimmt spätere Stände. Es prüft den hinterlegten Schlüsselfingerabdruck,
  die Signatur und die höchste bekannte Revision. Die unveränderte Wiederholung
  ist möglich. Ältere Revisionen, andere Inhalte unter derselben Revision,
  ein rückläufiger Ausstellungszeitpunkt, ältere Modulversionen und eine
  Änderung innerhalb einer bekannten Modulversion werden abgewiesen.
- `list` zeigt den lokalen Stand samt Sperrgründen. Für die Auswahl immer
  diesen Stand heranziehen. Ein abgelaufener Stand erlaubt weiterhin die
  Einsicht und den Abgleich von Rückrufen. Eine neue Übergabe ist gesperrt.

## Geprüften Spiegel in der Anwendung anbieten

Für **Module → Community-Module** den bereits geprüften Spiegel als
separate Lesekopie bereitstellen. Auf dem Anwendungsserver nur öffentliches
Material ablegen. Der private Signaturschlüssel bleibt beim Herausgeber.
Das folgende Beispiel nutzt die Testdateien aus Schritt 2. Der Ordner für
die App enthält ausschließlich `mirror.json` und `publisher.pub`.

```sh
PUBLIC="$(mktemp -d)"
cp "$LAB/spiegel/mirror.json" "$PUBLIC/mirror.json"
cp "$LAB/beispiel.key.pub" "$PUBLIC/publisher.pub"
chmod 0444 "$PUBLIC/mirror.json" "$PUBLIC/publisher.pub"
chmod 0755 "$PUBLIC"
shasum -a 256 "$LAB/spiegel/mirror.json" "$PUBLIC/mirror.json"
```

Beide Prüfwerte mit dem freigegebenen Stand vergleichen. Für die
dauerhafte Einrichtung einen beständigen Pfad statt des temporären
Laborverzeichnisses verwenden. In der Testkonfiguration
`OPENHEALTH_COMMUNITY_DIR` auf den absoluten Pfad der Lesekopie setzen.
`OPENHEALTH_COMMUNITY_SHA256` erhält die geprüften 64 kleinen Hexzeichen
der **gesamten Datei** `mirror.json`. Die innere Prüfsumme und der Hash
eines einzelnen Manifests haben andere Aufgaben.

Beim Start der getrennten Testinstallation
`-f compose.community.yaml` zusätzlich zu `-f compose.yaml` und den
bisherigen Compose-Dateien angeben. Die [Ergänzung](../compose.community.yaml)
bindet den Ordner schreibgeschützt ein. Die App ruft keine Verzeichnisse
im Internet ab. Die Praxisleitung prüft die Veröffentlichung, den
Schlüsselfingerabdruck, die vorgeschlagenen Rechte und die Feldvorschau.
Die bestätigte Installation legt ein **inaktives** Modul an.
Die gesonderte Aktivierung prüft den Spiegel erneut. Bei einer belegten
Kennung gibt es keine automatische Aktualisierung.

Nach einem Rückruf oder einer lokalen Sperre den Stand mit dem Werkzeug
aktualisieren, die neue Lesekopie und ihren Prüfwert getrennt freigeben
und die App mit der aktualisierten Konfiguration starten. Bis zur Klärung
das betroffene Modul deaktivieren. Die App schaltet laufende Module nicht
selbst ab. Der lesende Archivzugriff bleibt auch nach der Deaktivierung
möglich. Die [Browserprobe](../scripts/community-browser.mjs) nutzt ein
frisch erzeugtes Formular aus der Offline-Werkstatt und einen temporären
Signaturschlüssel.

## 3. Ein Modul einzeln freigeben

Dieser manuelle Dateiimport bleibt ein eigener Weg. Er erfasst keinen
Prüfnachweis des Community-Verzeichnisses in der Anwendung. Die erneute
Spiegelprüfung bei Aktivierung gilt nur für den Import über
**Community-Module**.

```sh
node --import tsx scripts/community.mjs review --catalog beispiele \
  --key "$LAB/beispiel.key.pub" --store "$LAB/spiegel" \
  --target sprachwerkstatt@1.0.0
```

Das vollständige Manifest einschließlich Veröffentlichungsangaben, Lizenz,
Feldnamen, Verweisen und Rechten prüfen. Bei diesem [SDK-Beispiel](sdk.md)
lautet der bestätigte Prüfwert wie im folgenden Aufruf. Bei einer Abweichung
anhalten und die Quelle neu prüfen. Für eigene Module den individuell
geprüften Wert einsetzen. Keine automatische Übernahme aus der Ausgabe.

```sh
node --import tsx scripts/community.mjs stage --catalog beispiele \
  --key "$LAB/beispiel.key.pub" --store "$LAB/spiegel" \
  --target sprachwerkstatt@1.0.0 \
  --confirm 184e8ff22de33c2f0889e37f2deb2da0971369de364a25353f8151888d1da256 \
  --out "$LAB/manifest.json"
```

1. In einer Testumgebung unter **Module → Manifest importieren** genau
   diese Datei wählen. Die Vorschau ruft die bestehende Prüf-API auf.
2. Den SHA-256-Wert aus der Vorschau mit `review` abgleichen. Dieser Wert
   betrifft das normalisierte Manifest. Die Übergabedatei enthält zusätzlich
   einen abschließenden Zeilenumbruch. Herkunft und Lizenz fachlich prüfen.
3. Bei unterschiedlichen Werten, Sperren oder unklaren Berechtigungen
   abbrechen. Die Installation muss separat bestätigt werden. Im Katalog
   anschließend **Inaktiv** und die neuen Rollenrechte prüfen. Die Aktivierung
   ist eine eigene Entscheidung. Mit den [Testfällen](sdk.md) fortfahren.
4. Signierten Stand, Revision, Fingerabdruck, Modulkennung, Version, Prüfwert,
   Prüfer und Entscheidung im lokalen Prüfprotokoll festhalten. Die App
   protokolliert den Import als Offline-Import mit Kennung und Manifestprüfwert.
   Sie führt keine eigene Verifikation der Verzeichnissignatur durch.

## 4. Rückruf und lokale Versionssperre

```sh
node --import tsx scripts/community.mjs publish --catalog beispiele \
  --revision 2 --key "$LAB/beispiel.key" --out "$LAB/stand-2.json" \
  --recall sprachwerkstatt@1.0.0
node --import tsx scripts/community.mjs mirror --catalog beispiele \
  --key "$LAB/beispiel.key.pub" --file "$LAB/stand-2.json" --store "$LAB/spiegel"
node --import tsx scripts/community.mjs block --catalog beispiele \
  --key "$LAB/beispiel.key.pub" --store "$LAB/spiegel" \
  --target sprachwerkstatt@1.1.0
```

Die erste Zeile der Probe gehört zum Herausgeber. Jede Veröffentlichung ist
ein vollständiger Stand. Weiter angebotene Module erneut mit `--module`
angeben und die Rückrufe für neue Praxen jeweils mitführen. Ein Rückruf
benennt genau eine Fassung. Im örtlichen Spiegel bleiben frühere Rückrufe
und eigene Sperren erhalten, selbst wenn ein späteres Verzeichnis sie auslässt.
`block` wirkt auch auf eine erst künftig angebotene Fassung. Für eine
Korrektur eine neue Version prüfen. Eine vorhandene Installation wird
durch die Übergabe einer neuen Datei unter derselben Kennung nicht ersetzt.

**Bei Rückruf in der Praxis** den Stand regelmäßig abgleichen, die betroffenen
Installationen einschließlich Abhängigkeiten ermitteln und die Nutzung vor
Ort stoppen. Bereits ausgegebene Manifestkopien aus dem Importweg nehmen.
Die Praxisleitung kann das Modul unter **Module** deaktivieren und über
das [Archiv](modulkatalog.md#alte-einträge-ohne-aktivierung-lesen) prüfen.
Sperren wirken im Werkzeug vor der Übergabe. Sie sperren weder bereits
gespeicherte Dateien im manuellen Import noch aktivierte Module aus der Ferne.

## Grenzen und Wiederanlauf

- Der [Prüfer](../scripts/community.mjs) akzeptiert eigenständige deklarative
  Formulare mit Veröffentlichung, API 1 und Leseberechtigung. Verzeichnisse
  enthalten höchstens 32 Module und eine Version pro Kennung. JSON oder YAML
  wird beim Herausgeber über den [Manifestvertrag](../shared/modules.ts)
  eingelesen. Für integrierte Modulkennungen, Spezialprofile, Dateiausgaben,
  Abhängigkeiten, Abrechnung, TI und ausführbaren Code bleibt dieser Weg
  geschlossen. Irreführende Bezeichnungen müssen Menschen erkennen.
- Revisionen laufen pro Verzeichnis aufwärts. Die Gültigkeitsdauer beträgt
  1 bis 90 Tage, standardmäßig 30. Die lokale Uhr prüfen. Bei fehlender
  Verbindung kann eine Praxis neue Rückrufe erst mit dem nächsten Import sehen.
- Das private Spiegelverzeichnis samt `mirror.json` gesondert sichern. Der
  aktuelle signierte Stand, Versionshöchststände, Rückrufe und lokale Sperren
  sind gemeinsam nötig. Die lokale Prüfsumme erkennt Dateifehler. Wer das
  geschützte Verzeichnis überschreiben oder auf eine ältere Sicherung zurücksetzen
  kann, kann auch seine lokale Historie ändern. Vor dem Wiederanlauf mit einer
  getrennt aufbewahrten jüngsten Prüfliste und dem aktuellen Herausgeberstand
  abgleichen. Bei einer verbliebenen `.lock`-Sperre laufende Prozesse und
  letzten bestätigten Stand prüfen, bevor die Administration sie entfernt.
- Die Prüfung verwendet [Ed25519 in Node.js](https://nodejs.org/api/crypto.html#cryptoverifyalgorithm-data-key-signature-callback).
  Die [Versions- und Ablaufprüfungen von TUF](https://theupdateframework.github.io/specification/latest/)
  dienen als Orientierung. OpenHealth verwendet ein eigenes Einzelschlüsselformat.
  Mehrfachsignaturen, delegierte Rollen und automatischer Schlüsselwechsel fehlen.

## 5. WebAssembly separat im Labor prüfen

```sh
node scripts/wasm.mjs example --out "$LAB/beispiel.wasm"
node scripts/wasm.mjs run --file "$LAB/beispiel.wasm" --input 41 --expect 42
```

Das Beispiel erhöht die Eingabe um eins. Erwartet werden zwei unabhängige
Durchläufe mit Ergebnis 42. Das [Testprogramm](../scripts/wasm.mjs) erlaubt
ein einzelnes `run(i32) → i32` mit höchstens 4096 Dateibytes und einer genau
festgelegten [Abschnittsfolge](https://webassembly.github.io/spec/core/binary/modules.html).
Zusätzliche lokale Variablen, Importe, Tabellen, Startfunktionen, globale
Variablen, linearer Speicher und Zusatzabschnitte sind ausgeschlossen.
Der Laborprozess erhält nur eine synthetische Ganzzahl und die Modulbytes.

Jeder Versuch verwendet einen neuen Node-Prozess mit leerer Umgebung,
32 MiB V8-Old-Space, 256 KiB Stackvorgabe und [Zeitlimit von 1500 ms](https://nodejs.org/api/child_process.html#child_processspawnsynccommand-args-options).
Diese Grenzen umfassen den Speicherbedarf des Betriebssystems und des
Compilers nicht vollständig. Das [Node-Berechtigungsmodell](https://nodejs.org/api/permissions.html)
ist eine zusätzliche Vorsichtsmaßnahme. Nur selbst erstellte Testmodule
auf einem isolierten Laborrechner ohne Praxiszugang verwenden. Die App
installiert oder aktiviert kein WASM. Für einen fremden laufenden Dienst
wären eine eigene Freigabe und unabhängige Systemisolation erforderlich.

Die [automatisierten Prüfungen](../server/modules/community.test.ts) testen
die Signatur, Sperren, Übergabe, Importe, Speicher und den Abbruch einer
Endlosschleife. Für die komplette Probe eine separate PostgreSQL-Testdatenbank
über `TEST_DATABASE_URL` bereitstellen.

```sh
node --import tsx --test server/modules/community.test.ts
```
