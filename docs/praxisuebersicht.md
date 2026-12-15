# Praxisübersicht

Die Praxisleitung öffnet **Praxisübersicht**. Die Ansicht beginnt mit der
laufenden Kalenderwoche und zeigt Gesamtwerte und Tageswerte. Die Auswahl
umfasst höchstens 92 Kalendertage einschließlich beider Grenzen. Über
**Aktualisieren** einen neuen Stand abrufen. Für Tests ausschließlich
synthetische Termine und Rechnungen verwenden.

## Zeitfenster und Termine

Für die Auswertung zählt der Tag des Termins in Berlin. Der Zeitpunkt der
Absage bestimmt, ob sie kurzfristig war. Die Ansicht rekonstruiert
Zeitfenster aus den noch vorhandenen Terminen und Absagen. Sie enthält
keine historische Momentaufnahme des früheren Kalenders. Gelöschte oder
direkt verschobene Termine lassen sich daraus nicht wiederherstellen.

| Kennzahl | Berechnung |
| --- | --- |
| Aktuelle Termine | Alle Termine ohne Absage am jeweiligen Termintag, einschließlich Ersatzterminen. |
| Absagen | Jede erhaltene Absage zählt einmal, auch wenn derselbe Platz mehrfach ausfiel. |
| Kurzfristig | Absage in den letzten 24 Stunden bis einschließlich Terminbeginn. Eine nachträgliche Absage zählt nur in der Gesamtzahl. |
| Zeitfenster | Überlappende Absagezeiten derselben Behandlungsperson am selben Tag werden vereinigt. Unmittelbar angrenzende Fenster bleiben getrennt. Hinzu kommen aktive Termine ohne Ersatzverweis, die keines dieser Fenster schneiden. |
| Belegt | Vollständig wiederbelegte Absagefenster plus die zusätzlichen aktiven Termine aus der vorherigen Zeile. |
| Wiederbelegt | Bei derselben Behandlungsperson decken aktuelle Buchungen das gesamte Absagefenster. Auch mehrere kürzere Buchungen können es füllen. Raum und behandelte Person dürfen sich unterscheiden. |
| Teilweise und ganz frei | Mindestens eine Minute bleibt offen. Bei einer vollständig freien Lücke ist keine einzige Minute wiederbelegt. Die offenen Minuten werden über alle Lücken addiert. |
| Anderer Tag | Zu einer Absage im Zeitraum besteht ein direkter, weiterhin aktiver Ersatztermin an einem anderen Tag. Das Ziel darf außerhalb des Zeitraums liegen. Der Ersatz schließt die ursprüngliche Lücke nicht. |

Eine erneute Belegung beschreibt nur die zeitliche Überschneidung. Der
Auswertung ist nicht zu entnehmen, ob ein Rückruf oder die Warteliste
dafür ausschlaggebend war.

## Rechnerisch freie Behandlungszeit

Die aktuellen Öffnungszeiten pro Wochentag gelten für alle aktiven, im
Kalender einplanbaren Konten einschließlich einplanbarer Leitungskonten.
Tage mit eingetragener Abwesenheit entfallen für das jeweilige Konto.
Von dieser Gesamtzeit werden die tatsächlich gebuchten Minuten innerhalb
der Öffnungszeiten abgezogen. Die Auswertung nutzt die aktuell gültige
Konfiguration auch für vergangene Tage. Bei ungespeicherten Praxisdaten
gelten die anfänglichen Beispielzeiten.

Individuelle Arbeitszeiten, Pausen und die Verfügbarkeit passender Räume
sind gesondert zu prüfen. Die Kennzahl erlaubt keine Buchungszusage. Eine
Absage außerhalb der Öffnungszeiten kann eine Lücke hinterlassen, ohne
die rechnerisch freie Behandlungszeit zu erhöhen.

## Offene Posten

Die Ansicht startet ohne Finanzdaten. Bei aktivierter
[Privatabrechnung](privatabrechnung.md) und vollständigen Leserechten im
gewählten Modul kann die Leitung die Beträge zusätzlich einblenden.
Die Beträge beziehen sich auf den gesamten Bestand bei der Abfrage,
unabhängig vom ausgewählten Kalenderzeitraum.

- **Forderungen** umfasst alle positiven Restbeträge ausgestellter
  Rechnungen nach Zahlungen und Korrekturen. Entwürfe entfallen.
- **Überfällig** ist der Anteil mit einem Zahlungsziel vor dem aktuellen
  Berliner Kalendertag.
- **Erstattungen** weist nach Stornierung verbliebene Rückzahlungen
  separat mit ihrem positiven Betrag aus.

Die Schnittstelle `GET /api/v1/practice/overview` erwartet `from` und
`to` als ISO-Datum. `billing` ist die optionale Modulkennung.
Der Server prüft Leitungsrolle, Kalender- und Stammdatenleserechte und
schließt Vertretungs- und Teamkonten aus. Bei angeforderten Finanzdaten
prüft er zusätzlich den vollständigen Abrechnungszugriff. Beide Abrufe
werden protokolliert. Die Antwort enthält Summen und Tageswerte ohne
Personennamen, Aktenkennungen, Absagegründe oder Rechnungsnummern.

## Laborprobe

Zehn halbstündige Termine eines Tages bei derselben Behandlungsperson
anlegen. Zwei davon absagen. Einen freigewordenen Zeitraum vollständig
neu belegen. Für den anderen einen Ersatz am Folgetag verknüpfen.
Für den ersten Tag müssen neun von zehn Fenstern belegt sein. Eine
halbe Stunde bleibt offen. Der Ersatz erscheint gesondert. Bei Erweiterung
um den Folgetag steigen die aktuellen Termine auf zehn, die ursprüngliche
Lücke bleibt erhalten.
