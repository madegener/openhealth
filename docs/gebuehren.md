# Privatabrechnung in OpenHealth 1.2

## Welche Preisgrundlage passt?

| Auswahl | Eingabe | Prüfung vor der Freigabe |
|---|---|---|
| Privat | Eigene Leistungskennung, Bezeichnung, vereinbarter Einzelpreis und Stand der Vereinbarung | Preis mit der konkreten Vereinbarung abgleichen, etwa für private Physiotherapie. OpenHealth gibt dafür keine Preise vor. |
| GOÄ | Ärztliche Leistung aus der Auswahl oder manuell belegte Ziffer, Faktor und gegebenenfalls Dauer | Leistung, Abrechnungsberechtigung, Kombinationen und Gebührenrahmen prüfen. |
| GOP | Psychotherapeutische Leistung aus den GOÄ-Abschnitten B oder G | Berufsrechtliche Zuständigkeit und Anwendbarkeit für den Einzelfall anhand von [§ 1 GOP](https://www.gesetze-im-internet.de/gop/__1.html) prüfen. |

Für jede Position Leistungsdatum und Anzahl eintragen. Bei unterschiedlichen Tagen getrennte Positionen verwenden. Die Auswahl der Preisgrundlage bleibt eine fachliche Entscheidung der Praxis. Das System leitet sie weder aus der Fachrichtung noch aus einer Diagnose ab. EBM und § 302 SGB V sind hier ausgeschlossen.

## Lokale Auswahl und manuelle Ziffern

Die [gemeinsame Berechnung](../shared/fees.ts) enthält eine offline verfügbare Auswahl auf Grundlage der [Anlage zur GOÄ](https://www.gesetze-im-internet.de/go__1982/anlage.html). Der Stand `OpenHealth · GOÄ/GOP 2026.12 · Auswahl 1` bezeichnet die Datenversion des Projekts. Das Datum bezeichnet keinen gesetzlichen Stichtag.

* Für GOÄ sind die Nummern 1, 3, 4, 5, 8, 75, 506, 845, 846, 847, 849, 855 bis 857, 860 bis 864, 870, 871 und 3501 hinterlegt. Die GOP-Auswahl lässt 5, 8, 506 und 3501 aus.
* Bei hinterlegten Ziffern sind Abschnitt, Bezeichnung, Punktzahl und Versionsstand je Gebührenordnung fest zugeordnet. Die angezeigte Mindestdauer mit der tatsächlich erbrachten Dauer abgleichen. Eine Unterschreitung verhindert die Übernahme.
* Für weitere Ziffern die maßgebliche Quelle mit Stand, den Abschnitt, die Ziffer, die Bezeichnung einschließlich einer vorgeschriebenen Mindestdauer und die Punkte selbst eintragen. Dafür eine eigene Quellenangabe verwenden. Die Software prüft hier Zahlenbereiche und Abschnittsgrenzen. Ob die Ziffer existiert, die Punkte stimmen und eine Mindestdauer erfüllt ist, muss die Praxis am Verzeichnis prüfen.
* Bei privaten Preisen `Privatvereinbarung 1` nach Bedarf durch die tatsächliche Bezeichnung und Fassung der Vereinbarung ersetzen. Es gilt der erfasste Einzelbetrag ohne Punkte und Faktor.

## Faktoren und Centbeträge

Die Prüfung verwendet den regulären Gebührenrahmen aus [§ 5 GOÄ](https://www.gesetze-im-internet.de/go__1982/__5.html). Der kleinste einstellbare Faktor ist 1,00. Der vorbelegte Schwellenwert ist ein Eingabewert. Die Praxis wählt den angemessenen Faktor für die konkrete Leistung.

| Leistungen | Schwellenwert | Höchstwert |
|---|---:|---:|
| Abschnitt M und Nr. 437 | 1,15 | 1,30 |
| Abschnitte A, E und O | 1,80 | 2,50 |
| Übrige Leistungen im regulären Rahmen | 2,30 | 3,50 |

Die Sonderliste in Abschnitt A gilt auch bei Erfassung unter dem ursprünglichen Abschnitt, etwa für Nr. 855 bis 857 in G. Oberhalb der Schwelle fordert OpenHealth für die Position eine Begründung. Die Praxis prüft deren Aussagekraft und den Bezug zur konkreten Leistung. Sondertarife, Festbeträge, Zuschläge mit eigenen Regeln und abweichende Honorarvereinbarungen werden durch diese allgemeine Faktorprüfung nicht abgebildet.

Pro Einheit rechnet OpenHealth mit ganzen Zahlen. Die Punktzahl wird mit 5,82873 Cent und dem Faktor multipliziert. Erst dann wird auf volle Cent gerundet, ab einem halben Cent aufwärts. Die Anzahl vervielfacht den gerundeten Einzelbetrag. Zur Rundungsfrage siehe den [Hinweis der Bundesärztekammer](https://www.bundesaerztekammer.de/themen/aerzte/honorar/goae/goae-ratgeber/5-bemessung-der-gebuehren/euro-umstellung).

Für Nr. 1 ergeben 80 Punkte bei Faktor 2,30 genau 1.072,48632 Cent, also **10,72 Euro**. Für Nr. 870 ergeben 750 Punkte bei Faktor 2,30 **100,55 Euro**. Die Beträge gelten vor einer gegebenenfalls anfallenden Umsatzsteuer. An der API sind Beträge in Cent und Faktoren in Hundertsteln anzugeben. `230` entspricht dem Faktor 2,30. Bei GOÄ und GOP berechnet der Server den Einzelbetrag selbst.

## Vor der Freigabe

1. Leistungsdatum, Leistungsinhalt, Dauer, Menge, Preis und eine gegebenenfalls erforderliche Begründung mit der Dokumentation abgleichen. Auf Verlangen erbrachte Leistungen kennzeichnen. Bei einem Analogansatz die tatsächlich erbrachte Leistung im Feld für die Analogleistung beschreiben und die gleichwertige Bezugsziffer auswählen. Gleichwertigkeit und Zulässigkeit fachlich prüfen. Die Darstellung der Positionen orientiert sich an [§ 12 GOÄ](https://www.gesetze-im-internet.de/go__1982/__12.html).
2. Hinweise zu Wiederholungen und Kombinationen anhand von [Abschnitt B der Anlage](https://www.gesetze-im-internet.de/go__1982/anlage.html) klären. Der Vergleich erfasst direkte GOÄ- bzw. GOP-Positionen derselben Rechnung, Gebührenordnung und desselben Tages. Er berücksichtigt die Anzahl innerhalb einer Zeile. Er erkennt keine Behandlungsfälle über mehrere Rechnungen, keine getrennten Sitzungen und keine Analogansätze.
3. Bei mehrfacher Berechnung der Nr. 1, 3, 5, 6, 7 oder 8 am selben Tag die Voraussetzungen prüfen und die einzelnen Uhrzeiten auf der Rechnung angeben, etwa durch getrennte Positionen mit Uhrzeit im Begründungsfeld. Die Wiederholung von Nr. 3 begründen. Besondere Kombinationen, etwa Nr. 1 zusammen mit Nr. 870, und die engen Kombinationsregeln für Nr. 3 werden zur Prüfung angezeigt.
4. Vor der Freigabe auch weitere Ausschlüsse, Häufigkeitsgrenzen, fallbezogene Vorgaben und den für das Leistungsdatum geltenden Stand prüfen. Die Hinweise sind auf ausgewählte Regeln begrenzt und sperren die Freigabe nicht. Eine fachliche Abnahme der verwendeten Ziffern und Musterrechnungen in der Praxis steht noch aus.

Die [automatisierten Tests](../server/modules/fees.test.ts) verwenden synthetische Eingaben. Lokal lassen sie sich mit `node --import tsx --test server/modules/fees.test.ts` ausführen.
