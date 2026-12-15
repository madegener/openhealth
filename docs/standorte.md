# Zwei Standorte mit einem Praxiskalender

**Laborstand 3.0 Alpha** · [Standortprobe](standortprobe.md) · [Kalender](kalender.md) · [Vertretung](vertretung.md)

Nord und Süd verwenden einen gemeinsamen Server und dieselben Konten. Die zuweisende Praxis im [Berichtsaustausch](berichtsuebergabe.md) hat einen eigenen Datenbestand.

## Einrichten

1. Als Praxisleitung unter **Einstellungen → Praxis → Standorte und Räume** Nord mit Raum N1 einrichten. Über **Standort** Süd mit Raum S1 ergänzen. Raumnamen müssen in der gesamten Praxis eindeutig sein.
2. **Standortplanung aktivieren** wählen. Die Wegezeit in Minuten für einen Wechsel zwischen zwei Standorten angeben. Zulässig sind 0 bis 240 Minuten. Die Einstellung gilt für beide Richtungen am selben Kalendertag.
3. Unter **Behandlungsteam** je Standort die zulässigen aktiven Behandlungspersonen markieren. Eine leere Auswahl umfasst alle aktiven Behandlungspersonen. Die Besetzung definiert nur die Terminplanung. Für die Akte bleiben die getrennten Team- und Vertretungsrechte maßgeblich.
4. Speichern. Geplante und heutige Termine dürfen durch die neue Einstellung weder einem anderen Standort zugewiesen werden noch gegen die Wegezeit oder Besetzung verstoßen. Vor Übernahme bisheriger Termine freie Raumnamen auf die eingerichteten Räume abstimmen. Eine zweite Bearbeitung eines veralteten Einstellungsstands wird abgewiesen.

## Im Kalender

Über den Standortfilter die Ansicht eingrenzen. Alle übrigen Termine bleiben für die Belegungsprüfung wirksam. Für einen neuen Einzeltermin **Standort und Raum** wählen. **Nächste freie Zeit einsetzen** prüft am gewählten Tag ab der eingegebenen Uhrzeit im Fünf-Minuten-Abstand bei gleicher Dauer. Eingestellte Öffnungszeiten bei aktiver Durchsetzung, Abwesenheit, bereits belegte Räume, Person, Behandlungsteam und reservierte Besuchswege werden berücksichtigt.

Beispiel mit 20 Minuten Wegezeit. Der Termin in Nord endet um 13.30 Uhr. Der früheste direkt folgende Termin derselben Fachkraft in Süd beginnt um 13.50 Uhr. Ein Termin einer anderen Person mit einer anderen Fachkraft kann früher stattfinden. Der Vorschlag ist unverbindlich. Beim Speichern prüft der Server die Belegung erneut, auch für Serienbuchungen, Ersatztermine, Portal und Warteliste. [Hausbesuchswege](hausbesuche.md) und Standortwechsel werden als eigene Sperren geprüft. Überlappende Wegeintervalle derselben Lücke werden nicht addiert.

## Ausfall und Abschalten

Bei unterbrochener Verbindung kann kein Arbeitsplatz eine Buchung lokal bestätigen. Im [Ausfallprotokoll](ausfallprotokoll.md) Vormerkungen festhalten und nach Wiederverbindung gegen den aktuellen Kalender prüfen. Es gibt keine lokale Kopie des vollständigen Kalenders auf dem Gerät.

Wer die Regeln zurücknehmen will, deaktiviert die Standortplanung in den Praxiseinstellungen und speichert. Bereits gebuchte Termine behalten ihre Räume. Das Abschalten der Erweiterung über die [Serverkonfiguration](standortprobe.md#erweiterungen-einzeln-abschalten) sperrt Einrichtung und Vorschläge. Bereits eingerichtete Belegungsregeln bleiben zum Schutz des bestätigten Kalenders in Kraft.

[API-Proben](../server/sites.test.ts) · [Browserprobe](../scripts/sites-browser.mjs)
