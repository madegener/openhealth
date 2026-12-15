# Eine andere Praxis nimmt Majas Unterlagen an

**Übung 5.5 bis 6.0 · ausschließlich erfundene Daten**

Das [Empfangsprogramm](../scripts/portfolio_reader.py) arbeitet ohne Netz,
Portalzugang und installierte OpenHealth-Module. Es braucht nur Python ab
3.9 mit SQLite und das Kommando `openssl`. Es kann auf einem zweiten Rechner
als einzelne Datei ausgeführt werden. Die lokale Testdatenbank, Übergaben,
Belege und Ausdrucke sind **unverschlüsselt**. Die persönliche Mappe und
deren Kennwort bleiben bei Maja.

Der Ablauf ist mit einem separat programmierten Leser erprobt. Eine Abnahme
durch eine unabhängige Praxis oder einen Fremdhersteller steht aus.

## 1. Die Lieferung lesen

Im Beispiel wählt Maja als Empfänger **Praxis West**. Sie gibt zuerst den
Abschlussbericht und den aktuellen Übungsplan aus. Die Praxis benennt die
strukturierte Übergabe für diese Anleitung in `lieferung.json` um. Im
selben Ordner liegt `portfolio_reader.py`. Bei Ausführung im Projektordner
stattdessen `leser=scripts/portfolio_reader.py` setzen.

```sh
leser=portfolio_reader.py
praxis=$(mktemp -d)
printf '%s\n' "$praxis"
python3 -B "$leser" preview lieferung.json
```

Diese Vorschau verändert keinen Bestand. Für jede Unterlage erscheinen
Quelle, Verfasser, Erstellungszeit, Ereignisdatum, Fassung, vollständiger
Text und gegebenenfalls Änderungsgrund und Bezug. Bei fehlendem
Ereignisdatum steht dort „ungeklärt“. Unbekannte Felder und Arten werden
einzeln ausgewiesen. Eine unlesbare oder unvollständig unterstützte
Lieferung wird als Ganzes zurückgewiesen.

Zwei Kennwerte werden getrennt geprüft.

- **Fingerabdruck der Quelle** · Den SHA-256-Wert des öffentlichen
  Praxisschlüssels auf einem getrennten Weg mit der ausstellenden Praxis
  abgleichen. Eine gültige Signatur belegt zunächst nur, dass der Inhalt zum
  mitgelieferten Schlüssel passt. Bei mehreren Quellen für jede Quelle
  `--trust` mit ihrem eigenen bestätigten Wert angeben.
- **SHA-256 der geprüften Datei** · Die letzte Zeile der Vorschau gehört zu
  den genauen Bytes dieser Datei. Nach jeder Änderung erneut prüfen. Die
  digitale Signatur gilt für die einzelne Praxiskopie. Empfänger und Umfang
  der Lieferung mit Maja abgleichen. Die äußere Lieferung ist unsigniert.

## 2. Zuordnen und den Plan offenlassen

Die Testpraxis kennt zwei Personen mit gleichem Namen.

| Lokale Auswahl | Name | Geburtstag |
| --- | --- | --- |
| `maja` | Maja Testfall | 05.06.1996 |
| `namensgleich` | Maja Testfall | 25.11.1985 |

Die persönliche Zuordnung bleibt bis zum Abgleich offen. In diesem Versuch
bestätigt die Empfangskraft die erste Person. Die zweite Auswahl würde
scheitern. Eine unbekannte Person wird nicht angelegt.

Die Werte in Großbuchstaben ersetzen. `bericht` und `plan` enthalten die
Dokumentkennungen aus der Vorschau. Die Kennung der Reihe kann bei einer
neueren Fassung abweichen. Mit `--accept` wird jede geprüfte Unterlage
einzeln übernommen. Für die reine Eingangsbestätigung vor dem persönlichen
Abgleich beide Optionen `--person` und `--accept` weglassen.

```sh
nord=BESTAETIGTER_FINGERABDRUCK
pruefwert=SHA256_DER_LIEFERUNG
bericht=KENNUNG_DES_BERICHTS
plan=KENNUNG_DES_AKTUELLEN_PLANS

python3 -B "$leser" receive lieferung.json \
  --state "$praxis/praxis.db" --recipient 'Praxis West' \
  --review "$pruefwert" --trust "$nord" --person maja \
  --accept "$bericht" --receipt "$praxis/erster-beleg.json"
```

Zwei Unterlagen sind eingegangen. Der Bericht ist übernommen, der Plan
bleibt in Prüfung. Maja erhält `erster-beleg.json` und gleicht ihn in ihrer
Mappe ab. Der Beleg enthält Kennungen und Bearbeitungsstände. Namen der
Testpersonen und Dokumenttexte bleiben in der Praxis. Der Beleg ist
unsigniert. Die Herkunft der Rückmeldung muss gesondert bestätigt werden.

## 3. Ergänzung nachreichen und Plan bestätigen

Maja nimmt die Berichtigung des Termindatums in ihre Mappe auf und gibt sie
für denselben Empfänger aus. Die Praxis erhält `berichtigung.json`.

```sh
python3 -B "$leser" preview berichtigung.json
nachtrag=KENNUNG_DER_BERICHTIGUNG
nachtragswert=SHA256_DER_BERICHTIGUNGSDATEI

python3 -B "$leser" receive berichtigung.json \
  --state "$praxis/praxis.db" --recipient 'Praxis West' \
  --review "$nachtragswert" --trust "$nord" --person maja \
  --accept "$nachtrag" --receipt "$praxis/nachtrag.json"

python3 -B "$leser" receive lieferung.json \
  --state "$praxis/praxis.db" --recipient 'Praxis West' \
  --review "$pruefwert" --trust "$nord" --person maja \
  --accept "$plan" --receipt "$praxis/plan-bestaetigt.json"

python3 -B "$leser" show --state "$praxis/praxis.db" --person maja
```

Die Anzeige prüft die gespeicherten Signaturen erneut. Sie zeigt zwei
Unterlagen und eine Berichtigung. Das Original bleibt lesbar. Maja
übernimmt die beiden neuen Belege jeweils für die zugehörige Ausgabe.

Für die Gegenprobe eine leere Testdatenbank wählen und zuerst die
Berichtigung zustellen. Sie bleibt offen, bis das Original übernommen ist
und die Praxis die Ergänzung nochmals ausdrücklich auswählt. Kennung,
Praxis, Person, Reihe und Fassung müssen zum Original passen.

Geht ein Beleg verloren, den zugehörigen Befehl mit demselben Bestand und
einem **frischen Dateinamen** für `--receipt` wiederholen. Bei unverändertem
Stand bleibt der Beleg bis auf das letzte Byte gleich. Änderungen am Stand
einer Zustellung erhöhen die Belegversion. Bereits übernommene Unterlagen
bleiben auch nach erneuter Zustellung unter einer neuen Lieferkennung
genau einmal in der lokalen Akte. Eine bekannte Kennung mit abweichendem
Inhalt oder ein geänderter Praxisschlüssel stoppt die Übernahme.

## 4. Eigenen Beleg für den Papierweg ausstellen

Für den Ausdruck in der Mappe eine **eigene Papierausgabe** anlegen.
Empfänger, Kennung der Papierausgabe und alle Dokumentkennungen auf den
übergebenen Blättern abgleichen. Die Praxis erfasst die Kennungen von Hand.
Für jede weitere Unterlage, auch eine mitgedruckte Berichtigung, ein
weiteres `--document` angeben.

```sh
papier=KENNUNG_DER_PAPIERAUSGABE
python3 -B "$leser" paper --state "$praxis/praxis.db" \
  --recipient 'Praxis West' --delivery "$papier" \
  --document "$bericht" --document "$plan" --paper-confirmed \
  --receipt "$praxis/papier.json" --confirmation "$praxis/empfang.txt"
```

Die Praxis druckt `empfang.txt` aus, unterschreibt und händigt den Beleg
aus. Für den Papierweg ist weder ein Smartphone noch eine digitale
Eingangsdatei nötig. Optional lässt sich `papier.json` später in der Mappe
zuordnen. Die Quittung bestätigt ausschließlich den Eingang. Die
fachliche Prüfung der Blätter bleibt offen, es entsteht kein Akteneintrag.
Liegt eine Strukturdatei zu einem Ausdruck vor, kann die Praxis alternativ
`receive` mit `--paper-confirmed` benutzen. Eine Zustellungskennung ist
immer an genau einen Weg und Umfang gebunden.

## 5. Test wiederholen

Die [automatischen CLI-Prüfungen](../scripts/portfolio_reader_test.py)
erzeugen eigene kurzlebige Testschlüssel und frische lokale Bestände.
Aus dem Projektordner ausführen.

```sh
python3 -B -m unittest scripts.portfolio_reader_test
```

Im [Zielbild 6.0](../ROADMAP.md#zielbild-60) zusätzlich mit Testpersonen
prüfen, wie viele Schritte und Rückfragen bis zur aktuellen Fassung nötig
sind. Fehlende Angaben dokumentieren. Jede falsche Zuordnung oder
unbeabsichtigte Weitergabe beendet den Versuch.
