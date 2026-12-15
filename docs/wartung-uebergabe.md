# Wartung und Gerätewechsel

**Laborstand 4.0 Alpha** · [Betriebsprüfung](betrieb.md) · [Wiederanlauf](wiederanlauf.md) · [IT-Wechsel](it-wechsel.md)

Die unbeschränkte Praxisleitung öffnet **Wartung**. Die Ansicht zeigt den zuletzt eingelesenen Stand. Bei einer Störung bleibt die lokale Statusseite des Servers unabhängig von der Anmeldung nutzbar. Es gibt keinen Fernzugriff und keine automatische Übertragung an einen Dienstleister.

## 1 · Prüfstand erstellen

Am Testserver den [Monitor](betrieb.md#was-der-monitor-prüft) mit dem richtigen Projekt, Profil und den tatsächlich verwendeten Sicherungszielen ausführen. Seine Dateien `index.html` und `status.json` enthalten lokale Details. Die automatische Sicherung schreibt `latest.json` in das konfigurierte Statusverzeichnis. Nach einer erfolgreichen [getrennten Wiederherstellung](wiederanlauf.md) liegt `restore-report.json` am Ersatzziel.

Auf einer geschützten Arbeitsstation die zugehörigen Berichte bereitlegen. Folgende Pfade sind Beispiele. `SNAPSHOT` bezeichnet den Ordner der damals tatsächlich eingespielten Sicherung, auch wenn seitdem neue Sicherungen entstanden sind.

```sh
umask 077
python3 -B scripts/maintenance.py \
  --host /var/lib/openhealth-monitor/status.json \
  --latest /var/lib/openhealth-status/latest.json \
  --restore /labor/ersatz/restore-report.json \
  --snapshot "$SNAPSHOT" \
  --verify-key /pruefstelle/backup.key.pub \
  --out /labor/ausgabe/wartung-01.json
```

Der letzte Pfad muss neu sein. Die drei Argumente `--restore`, `--snapshot` und `--verify-key` gemeinsam weglassen, wenn keine neue Wiederherstellung vorliegt. Zum Lesen der Berichte ist Python ab 3.10 erforderlich, zur Prüfung der Signatur zusätzlich Node. Private Schlüssel und entschlüsselte Archive werden nicht benötigt.

Der Prüflauf vergleicht Quellprojekt, Sicherungszeit und Prüfsumme des Manifests und prüft Signatur und Dateien der angegebenen Sicherung. Der Projektname des Ersatzziels darf abweichen. Den Statusbericht und den Wiederanlaufbericht muss die Leitung aus einer vertrauenswürdigen Ablage übernehmen. Die Signatur der Sicherung beglaubigt weder den Ablauf der Übung noch die Messwerte der beiden Berichte. Auch die reduzierte JSON-Datei ist lokal veränderbar. Den Abgleich mit den Originalunterlagen dokumentieren.

## 2 · Befunde unterscheiden

**Wartungsbericht** auswählen, Inhalt gegen die Quelle prüfen und **Wartungsstand speichern**. Der Server verwirft veraltete Bearbeitungen. Ein ausstehender Nachweis bleibt sichtbar. Ein neuer Bericht aus derselben Projektkennung und demselben Modus darf die letzte bekannte Rücksicherung mitführen. Die interne Kennung ist eine Prüfsumme aus Betriebsmodus und Projektname. Bei gleichnamigen Projekten die Herkunft zusätzlich von Hand prüfen. Beim Projektwechsel einen eigenen Wiederanlauf nachweisen.

| Anzeige | Was zu prüfen ist |
| --- | --- |
| Letzte erfolgreiche Sicherung | Zeitpunkt des gesicherten Bestands. Ein später fehlgeschlagener Versuch bleibt sichtbar. Das Kopierprotokoll allein belegt keinen Zugriff auf die zweite Kopie. |
| Geprüfte Wiederherstellung | Zeitpunkt des abgeschlossenen Wiederanlaufs und Stand der dafür verwendeten Sicherung. Eine nachfolgende jüngere Sicherung ist damit noch ungeprüft. |
| Wiederaufbau | Auf volle Sekunden aufgerundete Dauer des Wiederanlaufkommandos. Ausfall bis zum ersten erfolgreich bearbeiteten Termin zusätzlich messen. |
| Alter zu Beginn | Zeit zwischen Sicherungsstand und Beginn der Wiederherstellung. Den tatsächlichen Datenverlust am letzten bestätigten Vorgang und der Ausfallliste feststellen. |

Die Praxis legt beide Grenzwerte vor dem Versuch fest. Ohne Vereinbarung bleiben die Ziele offen. Die Checkliste ist eine eigene Erklärung der Leitung. Ein Häkchen ersetzt keine technische Prüfung. In die verschlüsselte Übergabeliste gehören ausschließlich Kürzel und Verweise auf getrennt verwahrte Unterlagen. Sie wird beim vollständigen [Ausstieg](ausstieg.md) im Klartext lesbar.

## 3 · Diagnose freigeben

Empfängergruppe auswählen und **Vorschau prüfen**. Die Datei enthält ausschließlich Format, Softwareversion, Empfängergruppe, Modus, Kategorien von Warnungen und Störungen sowie drei Angaben zum letzten Sicherungsversuch, zur zweiten Kopie und zu einem vorhandenen Wiederanlaufbericht. Der letzte Wert sagt nichts über das Alter der geprüften Kopie aus. Die Empfängergruppe bezeichnet den vorgesehenen Support, sie ist keine Zugriffskontrolle für eine heruntergeladene Datei.

Abgleich mit dem vorgesehenen Dienstleister selbst durchführen. Bei Bedarf innerhalb von fünf Minuten **Inhalt und Empfängergruppe geprüft** bestätigen und **Diagnosepaket herunterladen** wählen. Änderungen an Stand, Empfängergruppe oder Sitzung erfordern eine neue Vorschau. Die Ausgabe wird protokolliert. Die unverschlüsselte JSON-Datei bleibt lokal. Die Praxis entscheidet separat über Übertragungsweg und Löschung.

[Automatische Prüfung des Konverters](../scripts/maintenance_test.py) · [API-Test](../server/maintenance.test.ts) · [Browserprobe](../scripts/maintenance-browser.mjs)
