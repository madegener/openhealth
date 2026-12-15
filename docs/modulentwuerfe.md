# Persönliche Entwürfe in der Psychotherapie

Ab OpenHealth 1.5 Alpha können Kontingentmodule mit dem Profil `quotaSeries` persönliche Entwürfe für Sitzungen und Berichte speichern. Im mitgelieferten Modul funktioniert das mit Psychotherapie 1.1.0 und 1.2.0. Alle Beispiele sind für synthetische Daten gedacht.

## Schreiben und wieder aufnehmen

1. Über **Kontingente** eine laufende Serie auswählen. Namen, Geburtsdatum und die Kurzkennung des Antrags kontrollieren.
2. **Sitzung dokumentieren** oder **Bericht erstellen** öffnen. Nach dem Laden setzt die Anwendung den eigenen Entwurf wieder ein. Unvollständige Angaben sind bis zur Übernahme möglich.
3. Nach einer Eingabepause von rund einer halben Sekunde sendet der Browser die Felder an den lokalen Server. Auf **Privater Entwurf gespeichert** achten. Ein Entwurf löst keine Folgeaufgabe aus, zählt keine Einheit und ist kein Abschlussbericht.
4. Über **Abbrechen** und **Behalten und schließen** den aktuellen Stand sichern. Mit **Entwurf verwerfen** den eigenen Zwischenstand ausdrücklich entfernen. Für die spätere Bearbeitung im selben Konto dasselbe Formular derselben Serie wieder öffnen.
5. Die Eingaben vor der Übernahme prüfen. **Sitzung speichern** beziehungsweise **Bericht speichern** erzeugt einen Eintrag und entfernt den eigenen Entwurf zusammen mit dieser Änderung. Die Einheiten werden bei der endgültigen Übernahme serverseitig kontrolliert. Spätere Änderungen als Berichtigung oder Nachtrag dokumentieren.

Eine abrupte Sperre, ein Tabwechsel mit Schließen des Fensters oder ein Verbindungsabbruch kann noch unbestätigte Eingaben verlieren. Die Anwendung legt keine dauerhafte Ersatzkopie im Browserspeicher an. Bei einer Fehlermeldung im Dialog bleiben die aktuellen Eingaben im Fenster sichtbar. Wenn das Laden fehlschlägt, das Formular schließen und nach Prüfung der Verbindung erneut öffnen.

## Konflikte und Vertretung

Für jede Kombination aus Konto, Person, Modul, Kontingent und Formular gibt es einen eigenen Stand. Zwei Personen können parallel getrennte Entwürfe führen. Bei zwei Fenstern desselben Kontos wird eine veraltete Speicherung abgewiesen. Die konkurrierende Eingabe im zweiten Fenster mit dem aktuellen Stand abgleichen. **Ohne Speichern schließen** verwirft bei einem Konflikt nur die noch ungesicherten Änderungen im aktuellen Fenster. Eine bereits gespeicherte Fassung bleibt bestehen.

Ist die Serie inzwischen beendet, kann der ursprüngliche Verfasser den verbliebenen Entwurf im Behandlungsverlauf noch aufklappen und verwerfen. Das gilt bei ausgeschöpftem Kontingent auch für Sitzungsentwürfe. Der Zugriff setzt weiterhin den Zugang zur Person, alle für den Schreibvorgang benötigten Formularrechte und das aktive Modul voraus. Die zeitliche Vertretung überträgt keine fremden Entwürfe. Eine Deaktivierung unterbricht den Zugriff. Die Daten bleiben gespeichert.

## Speicherung und Kopien

Die [API](../server/openapi-quota.json) bestimmt das Konto aus der angemeldeten Sitzung. Die Tabelle `module_drafts` speichert Eingaben verschlüsselt, zugehörige Kennungen, Zeitpunkt und Revision. Nach Übernahme oder Verwerfen bleibt der Versionszähler ohne Text erhalten. Das hindert ältere Fenster daran, einen bereits abgeschlossenen Entwurf wieder anzulegen. Das Änderungsprotokoll führt Ereignisse ohne die Eingabetexte. [Schlüsselwechsel](schluesselwechsel.md) und Datenbanksicherungen schließen diese Tabelle ein.

Die [Aktenkopie](aktenkopie.md), die Suche und die [Arbeitsliste](kontingentliste.md) enthalten keine Entwurfstexte. Der administrative [Gesamtausstieg](ausstieg.md) ist eine vollständige Übergabe des Bestands und umfasst auch die privaten Zwischenstände. Die Ausgabedatei entsprechend schützen. Sicherungen können frühere Zwischenstände enthalten. Aufbewahrung, Übergabe bei Ausscheiden und Löschverfahren sind vor einem Praxiseinsatz gesondert zu klären.

[Tests von Entwürfen und Migration](../server/modules/quota-drafts.test.ts) · [Browserprobe mit zwei Fenstern](../scripts/quota-board-browser.mjs) · [Fachablauf und Rollen](psychotherapie.md)
