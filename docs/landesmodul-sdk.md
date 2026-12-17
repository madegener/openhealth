# Landesmodule für eine gemeinsame Physiotherapieprobe

**OpenHealth 10.0 Alpha · Datenvertrag v1 · Ausschließlich erfundene Angaben**

Die beiden Profile tragen die Kennungen `DE` und `XZ`. Das zweite Profil,
**Insel Auen**, ist frei erfunden. Auch die Codes des deutschen Beispiels
sind reine Testwerte. Der Beleg beschreibt den Ablauf der Übung. Er lässt
sich weder zur Abrechnung noch zum Nachweis einer realen Behandlung verwenden.

## 9.1 · Welche Stelle entscheidet?

| Gegenstand | Zuständig | Anwendungsgrenze |
| --- | --- | --- |
| Termin | Kern | Zeitpunkt, Ersatz und Anzahl der bestätigten Sitzungen |
| Leistungsbeleg | Fachmodul | Bestätigte Einheiten, Dauer und Aufbau des Physiotherapiebelegs |
| Regionale Kennung | Landesmodul | Kennung, Ortszeit, Anzeigeformate und gültiger Testcode |

Der Befehl `node sdk.cjs diagnose` gibt diese Tabelle unter
`responsibilities` aus. Eine andere Sprache ersetzt die Beschriftung.
Ein neues Landesprofil kann die örtliche Darstellung und den Code ändern.
Beides lässt bestätigte Termine und Minuten unverändert.

## 9.2 · Dieselben Daten an zwei Orten

Für den Vergleich dient eine einzelne Eingabe mit dem Zeitpunkt
`2027-01-15T09:00:00.000Z`, der Nummer `0042`, dem Zahlenwert 30 und den
Adressbestandteilen Musterweg, 5, 01234 und Testort. In den Beispielen
ab 1.1.0 ergeben sich folgende Anzeigen.

| Angabe | Deutschland | Insel Auen |
| --- | --- | --- |
| Zeitzone | Europe/Berlin | Atlantic/Reykjavik |
| Örtliches Datum und Uhrzeit | 15.01.2027, 10:00 | 2027-01-15, 09:00 |
| Regionale Kennung | DE-0042 | XZ-0042 |
| Zahlenwert | 30,00 | 30.00 |
| Anschrift | Musterweg 5, 01234 Testort | 5 Musterweg, Testort 01234 |
| Beleg auf Deutsch | Leistungsbeleg | Sitzungsnachweis |
| Beleg auf Englisch | Service receipt | Session record |
| Testcode an diesem Tag | DE-B | XZ-2 |

Die Einstellung `labels.de` oder `labels.en` bestimmt die beiden
Beschriftungen `receipt` und `regionalId`. Der Ort bestimmt die Darstellung
von Datum, Dezimaltrennzeichen und Adresse. Die Zone des anzeigenden
Gerätes hat darauf keinen Einfluss. Entscheidend für die Regel ist der
**örtliche Leistungstag**. Um `2027-01-14T23:30:00Z` beginnt in diesem
Beispiel in Berlin bereits der neue Tag, während auf Insel Auen noch der
frühere Testcode gilt.

## 9.3 · Regel und Prüffälle

Eine Profildatei ist ein einzelnes UTF-8-JSON-Dokument von höchstens
64 KiB. Zusätzliche Felder, doppelte Schlüssel, nicht leere Rechte- oder
Abhängigkeitslisten und symbolische Verweise auf die Datei sind im SDK
unzulässig. Der Vertrag enthält keine ausführbaren Bestandteile. Im SDK
beschreibt `modules/country.schema.json` die Form. Die ausführbare Prüfung
vergleicht zusätzlich Zeiträume, erwartete Ergebnisse und die Vorfassung.

| Feld | Inhalt |
| --- | --- |
| `format`, `apiVersion`, `synthetic` | `openhealth-country-v1`, `1`, `true` |
| `id`, `country`, `name`, `version` | Stabile Modulkennung mit Präfix `country-`, Profil `DE` oder `XZ`, Anzeigename, drei Versionszahlen |
| `license`, `permissions`, `dependencies` | `AGPL-3.0-only`, `[]`, `[]` |
| `labels`, `prefix` | Deutsche und englische Bezeichnungen, zwei bis sechs Großbuchstaben für die örtliche Kennung |
| `timeZone`, `dateFormat`, `decimal`, `addressFormat` | Unterstützte benannte Zeitzone, `DD.MM.YYYY` oder `YYYY-MM-DD`, Komma oder Punkt, `street-first` oder `house-first` |
| `maintenance` | `team`, Meldeweg `contact` mit der Endung `.invalid`, angekündigtes Pflegedatum `until` |
| `rules` | 1 bis 20 zeitlich geordnete Fassungen einer Regel mit `id`, `version`, `source`, `from`, `until`, `code` |
| `tests` | 1 bis 80 unterschiedliche Kalendertage mit `day`, erwarteter Regelversion `version` und erwartetem `code` |

`from` gilt einschließlich und `until` ausschließlich. `null` für das Ende
bedeutet unbegrenzte Geltung und ist nur am Ende der Regelreihe möglich.
Jede Regel braucht einen positiven Prüffall für ihren ersten Tag. Bei
endlicher Geltung ist auch der letzte abgedeckte Tag zu prüfen. Die
Fassungen müssen aufsteigen und ohne Überlappung oder Lücke anschließen.
Außerhalb des beschriebenen Zeitraums ist kein Testcode verfügbar.

| Leistungsdatum | Profil 1.0.0 | Profil 1.1.0 oder 1.1.1 |
| --- | --- | --- |
| 14.01.2027 | Regel 1.0.0, DE-A bzw. XZ-1 | Regel 1.0.0, DE-A bzw. XZ-1 |
| 15.01.2027 | Keine gültige Regel | Regel 1.1.0, DE-B bzw. XZ-2 |

Ein Wechsel erhält sämtliche bisherigen Regelangaben einschließlich
Quelle, Grenzen und Code. Deshalb enthalten die Beispiele bereits in
Fassung 1.0.0 das festgelegte Ende des ersten Zeitraums. Eine unbefristete
Regel kann in dieser ersten Vertragsfassung nicht nachträglich gekürzt
werden. Vorhandene Prüffälle bleiben erhalten. Ein Wechsel darf weder die
Modulkennung noch das Land, die regionalen Formate oder den Namen ändern.
Die angekündigte Pflegefrist darf sich nicht verkürzen. Eine reine
Korrekturfassung wie 1.1.1 kann keine zusätzliche Regel einführen.

## 9.4 · Auftrag für ein unabhängiges Team

Den SDK-Ordner mit Node.js 24 offline öffnen. Das Fachteam braucht keine
Datenbank, Zugangsdaten, API-Verbindung oder Dateien einer Praxis.

1. `node sdk.cjs diagnose` ausführen und die sechs Einzelergebnisse unter
   `country` prüfen. Die Datei `beispiele/country/xz-1.0.0.json` in einen
   separaten Arbeitsordner als `ufer-1.json` kopieren. Das Original behalten.
2. Eine neue Kennung wie `country-ufer`, einen eigenen Profilnamen und
   ein neues Präfix wählen. Das fiktive Landesprofil `XZ` beibehalten.
   Die Testquelle und den örtlichen Code ändern. Die erwarteten Werte in
   `tests` passend zu den eigenen Vorgaben festlegen.
3. Eine Kopie `ufer-2.json` mit Modulversion 1.1.0 anlegen. Eine weitere
   Fassung derselben Regel ab dem 15. Januar 2027 mit eigenem Code, Quelle
   und Testfall hinzufügen. Die bisherigen drei Testfälle erhalten.
4. Vom eigenen Arbeitsordner aus mit dem tatsächlichen SDK-Pfad prüfen.

```sh
node ../sdk/sdk.cjs country ufer-1.json
node ../sdk/sdk.cjs country ufer-1.json ufer-2.json
```

Der zweite Lauf überprüft beide Dateien und den Übergang in der
angegebenen Richtung. Im Ergebnis stehen `sha256` für die eingelesenen
Bytes der Folgefassung, `previous.sha256` für die bisherige Datei und
`checks` mit Tag, tatsächlich ausgewählter Fassung, Quelle und Code.
Bei einer abweichenden Erwartung, rückwirkenden Änderung oder ungültigen
Datei endet der Lauf mit Code 1. Abschließend in einer Kopie die frühere
Quelle ändern. Der Wechsel muss jetzt auch bei gleich gebliebenem Code
abgelehnt werden.

## 9.5 und 9.6 · Vergleich und Pflege

Die gleiche veröffentlichte Quelle einschließlich der Prüffälle mit
identischer SDK-Version an zwei getrennten Orten verwenden. Für den
Inhaltsvergleich die angegebenen Dateiprüfsummen und die ermittelten
Regeln vergleichen. Schon ein Wechsel der Zeilenenden verändert die
Dateiprüfsumme. Abweichungen vor einer Übernahme dokumentieren und den
Vergleich nach Klärung wiederholen. Die mitgelieferten Prüfsummen allein
belegen keine unabhängige Herkunft.

Im Beispiel übergibt Team B die Pflege von `country-xz` an Team C.
Fassung 1.1.1 präzisiert „Kennung“ zu „Inselkennung“. Die früheren Regeln
und fünf Prüffälle bleiben erhalten. Für die eigene Probe das bisherige
Paket und die Belege aufbewahren. Team, Meldeweg und Pflegefrist mit den
vereinbarten Angaben vergleichen. Erst nach unabhängiger Bestätigung
die neue Fassung übernehmen und den vorigen Stand getrennt wiederherstellen.
Das SDK meldet einen Teamwechsel als `previous.teamChanged`. Es kann die
Identität eines Herausgebers weder prüfen noch ein Modul aktivieren.

Die Übung bildet einen fiktiven Übergang ab. Die Prüfung durch unabhängige
Betreuungsteams, reale regionale Anforderungen und eine finanzierte
Wartungszusage bleiben offen.
