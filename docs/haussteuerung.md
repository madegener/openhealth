# Lokale Haussteuerung mit OpenHealth Home

**8.0 Alpha · Ausschließlich synthetische Übung mit virtuellen Testgeräten.**

Die persönliche Mappe funktioniert allein. Die optionale Erweiterung läuft
als eigenes Programm auf dem Rechner einer getrennten Home-Assistant-Testinstanz.
Die Praxis hat keinen Zugang zum Haushalt. Der Leser öffnet keine
Netzverbindung. Medizinische Geräte und Notfallalarme sind ausgeschlossen.

## Zuerst ohne Haussteuerung üben

1. Im Offline-Leser einen Termin und die Wegezeit festlegen. Unter „Regeln“
   die Vorschau ansehen. Nur Licht und Taste für diesen Versuch auswählen.
   Unter „Geräte“ die Zuordnung ausdrücklich bestätigen. Nur den gewünschten
   Hinweis für den Signalplan auswählen und `Signalplan.json` ausgeben.
2. In `anzeige.html` die Übungsuhr für den 18.12.2026 starten und den
   Signalplan für Kanal A prüfen. Den zweiten Kanal nur für eine zweite
   Person mit eigener Mappe und eigenem Kanal verwenden.
3. Vor der Umbuchung die Steuerung ausschalten. In der persönlichen Mappe
   den neuen Termin bestätigen und eine neue Ausgabe erstellen. Um 10:15 Uhr
   den aktuellen Plan vergleichen, zuordnen und übernehmen. Eine Wiederholung
   derselben Fassung darf keinen zusätzlichen Hinweis erzeugen.
4. Um 11 Uhr leuchtet die Anzeige. Eine persönliche Taste darf nur den
   betreffenden Hinweis quittieren oder verschieben. Die Rückmeldung auf dem
   persönlichen Gerät einlesen. Weder Fahrt noch Behandlungstermin ändern
   sich dadurch. Die neue Zeit nach einer Verschiebung um fünf Minuten als
   aktualisierten Plan ausgeben.
5. Die Gastansicht separat prüfen. Sie zeigt nur einen neutralen Zustand.
   Das Neuladen der Übungsanzeige entfernt alle Zuordnungen. Vor dem
   nächsten Versuch muss der aktuelle Plan erneut bestätigt werden.

## Übertragene Daten

| Weg | Inhalt |
| --- | --- |
| Home → persönliche Erweiterung | Testformat, zufällige Kanal-ID und aufsteigende Fassung. Je Hinweis eine zufällige Kennung, Auslösezeit in UTC und die beiden Freigaben für Licht und Taste. |
| Erweiterung → Home Assistant | Lokale Bereitschaftsabfrage, Aufruf der ausdrücklich zugeordneten Testlampe mit deren Entitätskennung und Abfrage der freigegebenen virtuellen Tasten. Keine Termin-, Personen-, Kanal- oder Hinweiskennung. |
| Erweiterung → Home | Testformat, Kanal-ID und Fassung. Je Tastendruck die betroffene Hinweiskennung, Aktion und UTC-Zeit. |
| Haushalt → Praxis | Keine Geräte-, Tasten- oder Regeldaten. Die Terminabstimmung erfolgt getrennt. |

Die lokalen JSON-Dateien sind lesbar. Uhrzeiten und zufällige Kennungen
können durch Vergleich zusammengehöriger Dateien Rückschlüsse erlauben.
Dateien und Zuordnung im privaten Testverzeichnis aufbewahren. Die
Bestätigung prüft die ausgewählten Dateien auf zwischenzeitliche Änderungen.
Sie weist die Herkunft einer erhaltenen Datei nicht nach. Die Übung aus
unbekannten Quellen verwerfen. Ein sichtbares Lichtsignal kann schon durch
seinen Zeitpunkt etwas verraten. Die Nutzung im gemeinsamen Raum freiwillig
und gesondert entscheiden.

## Reproduzierbare Probe mit Home Assistant

Im Quellverzeichnis mit Node.js 24 und installierten Projektabhängigkeiten
zuerst die Dateischemas, die Vorschau und einen lokalen REST-Testserver prüfen.

```sh
node --import tsx --test web/household-bridge.test.ts scripts/household-bridge-test.mjs
```

Der zweite, optionale Test verwendet ein per Digest festgelegtes
[offizielles Home-Assistant-Containerimage](https://www.home-assistant.io/installation/linux/).
Für den einmaligen Download werden je nach vorhandenen Schichten mehrere
Gigabyte freier Speicher benötigt.

```sh
docker pull ghcr.io/home-assistant/home-assistant@sha256:03c0f60f78b6957be16883a996aca11ba3b8bb9cdde4110e6f926a85cdcb2c6d
node --import tsx --test scripts/household-bridge-ha.mjs
```

Der [Versuch](../scripts/household-bridge-ha.mjs) startet Home Assistant
2026.12.2 mit schreibgeschütztem Container-Dateisystem, flüchtiger
Konfiguration und ohne externes Netz, Hostfreigaben, echte Geräte oder
veröffentlichte Ports. Die Ersteinrichtung erzeugt ein zufälliges Testkonto
im Container. Die Prüfschritte laufen über die Standardein- und -ausgabe des
Containers. Nur dort werden die authentisierten REST-Aufrufe ausgeführt.
Die Lampe ist eine [virtuelle Vorlage](https://www.home-assistant.io/integrations/template/)
mit internem Schaltzustand. Die Vorschau lässt sie aus. Bei Fälligkeit
wird die Lampe einmal eingeschaltet und der Testtaster liefert genau
eine Rückmeldung an den passenden Kanal. Weitere neue Geräte werden
weder gesucht noch freigegeben. Die Instanz endet nach der Probe.

## Eigener lokaler Versuch mit virtuellen Entitäten

Die folgenden Schritte sind ausschließlich für eine getrennte Testinstanz
auf demselben Rechner vorgesehen. Die Erweiterung greift nur auf
`127.0.0.1` zu. Sie folgt keinen Weiterleitungen. Die [REST-API von Home Assistant](https://contributors.home-assistant.io/core/internals/rest-api/)
verwendet ein Zugangstoken. Dieses lokal für ein gesondertes Testkonto
bereitstellen und nach dem Versuch widerrufen. Den Testzugang in einer
eigenen, nur für das aktuelle Konto lesbaren Datei `ha.token` ablegen.
Das Token gehört weder in die Zuordnung noch in die Mappe oder Befehlszeile.

1. Im getrennten Labor eine virtuelle Lampe und die benötigten
   [Tastenhelfer](https://www.home-assistant.io/integrations/input_button/)
   anlegen. Nur die beiden Präfixe `light.openhealth_test_` und
   `input_button.openhealth_test_` sind zulässig. Keine echten Geräte oder
   nachgelagerten Automationen anschließen. Für einen weiteren Versuch die
   [Lampe](https://www.home-assistant.io/integrations/light/) selbst ausschalten.
2. Im Leser einen Testhinweis für einen Zeitpunkt in der nahen Zukunft
   erstellen. Die Erweiterung arbeitet mit Gerätezeit. Sie übernimmt
   die simulierte Übungsuhr aus der HTML-Anzeige nicht.
3. In `geraete.json` die Kanal-ID durch die tatsächlich bestätigte ID
   aus dem Signalplan ersetzen. Nur ausdrücklich gewünschte Geräte
   eintragen. Optionale Felder weglassen, wenn sie nicht genutzt werden.

```json
{
  "format": "openhealth-mapping-v1",
  "synthetic": true,
  "mappings": [
    {
      "channel": "c1be08fb-ea62-42f3-9166-200f94292762",
      "light": "light.openhealth_test_lamp",
      "ack": "input_button.openhealth_test_button",
      "snooze": "input_button.openhealth_test_later"
    }
  ]
}
```

4. Die Vorschau zeigt je Kanal die Fassung, die freigegebenen Entitäten,
   Zeiten in UTC und den Ausgabestatus. Die Gerätedaten stehen nur in
   `geraete.json`. Die Vorschau benötigt keinen Zugang zu Home Assistant.
   Den Zustandsordner für alle Folgeläufe beibehalten.

```sh
node --import tsx scripts/household-bridge.mjs preview --state ./status ./geraete.json ./Signalplan.json
```

5. Zeiten, Kanal, Fassung und Zuordnung mit Home vergleichen. Nur wenn
   alles stimmt, `PRUEFWERT` durch den Wert von `review` ersetzen.
   Die einmalige Bestätigung gilt fünf Minuten und erlischt bei Änderungen.
   Bei einem abweichenden lokalen Port bei beiden Befehlen `--port 8124`
   oder den tatsächlich eingerichteten Testport angeben.

```sh
node --import tsx scripts/household-bridge.mjs run --state ./status --review PRUEFWERT --token-file ./ha.token ./geraete.json ./Signalplan.json
```

6. Nach dem Tastendruck die Datei `status/Rueckmeldung-1.json` in Home
   prüfen. Sie enthält nur Aktionen der aktuellen Ausgabe. Nach der
   Übernahme den Plan neu abgleichen und die Mappe sichern. Für mehrere
   Kanäle die Plandateien bei beiden Befehlen in derselben Reihenfolge
   angeben. Die Rückmeldungen sind entsprechend nummeriert. Es sind
   höchstens 16 Kanäle je Lauf und 500 Hinweise je Plan möglich.

## Unterbrechung und Entzug

- **Immer nur ein Lauf pro Haushalt.** Vor dem Ändern der Termine oder
  Geräte den laufenden Abgleich mit Strg+C beenden. Das Programm erkennt
  eine Änderung der eingelesenen Dateien. Eine neue Datei in einem
  anderen Ordner oder eine Änderung in der Offline-Mappe kann es nicht
  erkennen. Deshalb den veralteten Lauf zuerst stoppen.
- **Neue Ausgabe.** Jede höhere Fassung ersetzt den vorherigen Plan dieses
  Kanals vollständig. Für einen Entzug einen leeren Plan prüfen und
  übernehmen. Erst danach die Zuordnung lösen. Ältere Fassungen sowie
  abweichende Inhalte derselben Fassung werden abgewiesen.
- **Neustart.** Erneut die jüngste Ausgabe mit Home vergleichen und bestätigen.
  Ein vor dem Start fälliger Hinweis entfällt. Nur der erste Versuch in
  den 60 Sekunden ab Fälligkeit wird zugelassen. Bei Kontaktverlust,
  längerer Zeitunterbrechung oder unklarem Lampenergebnis stoppt die
  Steuerung. Eine unklare Ausgabe wird nicht wiederholt. Ein fehlender
  Hinweis ist möglich. Der persönliche Tagesplan bleibt maßgeblich.
- **Taste.** Nur freigegebene Tasten sind bis 15 Minuten ab Fälligkeit
  zugeordnet. Die Erweiterung liest den Zeitpunkt der letzten Betätigung.
  Uhren abgleichen. Eine alte, mehrdeutige oder zeitlich unpassende
  Betätigung wird nicht zugeordnet. Die Tasten sind keine Identitätsprüfung.
  Wer den Taster bedienen kann, kann die Rückmeldung auslösen.
- **Zustand.** Im privaten Ordner bleiben Fassung, Prüfwerte, Rückmeldung und
  die Prüfwerte bereits versuchter Signal-IDs. Bei einem harten Abbruch
  kann die Sperrdatei `aktiv` liegen bleiben. Vor dem Entfernen prüfen,
  dass kein Abgleich mehr läuft. Wenn der Zustand fehlt oder unklar ist,
  die alte Kopplung verwerfen und auf beiden Seiten neu einrichten.
  Das Starten aus einer alten Kopie kann den Schutz vor Wiederholungen
  aufheben. Für diese Probe gibt es keine automatische Wiederaufnahme.
