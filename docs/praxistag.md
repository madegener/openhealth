# Heute in der Praxis

**1.6 Alpha · Laborfassung · Nur erfundene Testfälle**

[Zurück zur Roadmap](../ROADMAP.md#vorschlag-ab-16) · [Arbeitsbereich](arbeitsbereich.md)

Am Empfang klingelt das Telefon. Der dritte Termin einer Physiotherapieserie fällt aus. Nach dem Gespräch ist der Platz frei, aber die Person hat noch keinen Ersatz. Eine Stunde später soll eine Kollegin genau diese Absage wiederfinden, auch wenn inzwischen weitere Termine der Serie verschoben wurden.

In der Hauptnavigation **Heute in der Praxis** öffnen. Nach Vorgangsart filtern und die Reihenfolge auswählen. Die Aktion in der Zeile öffnet die konkrete Akte mit dem passenden Vorgang. **Zurück zu Heute** kehrt zur Liste zurück. Zusätzlich zu den drei Fällen unten erscheint bei aktiver [Ergotherapie](fachmodule.md) die fällige Auswertung eines verknüpften Ziels.

Beim Öffnen und bei der Rückkehr ruft die Anwendung den aktuellen Stand ab. In der sichtbaren Liste erfolgt alle 60 Sekunden eine Aktualisierung. Bei Bedarf **Aktualisieren** wählen. Die [API-Tests](../server/today.test.ts) prüfen unter anderem die gleichzeitige Buchung an zwei Arbeitsplätzen, getrennte Berechtigungen und Teilausfälle. Die [Browserprobe](../scripts/today-browser.mjs) öffnet alle vier Vorgangsarten und kontrolliert den Rücksprung mit Filter, Reihenfolge und Tastaturfokus.

## Drei Fälle für die erste Probe

| Wann und für wen | Was unter „Heute“ erscheint | Wann die Zeile verschwindet |
| --- | --- | --- |
| 08:15 · Empfang | **Ersatz planen** führt zur letzten noch offenen Absage einer laufenden [Physiotherapieserie](physiotherapie.md). Die Auswahl zeigt den ursprünglichen Termin und die zugehörige Serie. | Der Ersatz wurde gebucht oder die Serie beendet. Wird auch der Ersatz abgesagt, erscheint die neue Absage genau einmal. |
| 11:30 · Antragsverwaltung | **Antragsstand prüfen** öffnet den fälligen Antrag aus der [Kontingentliste](kontingentliste.md). Bei zwei Anträgen derselben Person entscheidet die Vorgangskennung. | Der aktuelle Stand erledigt die Wiedervorlage oder verschiebt sie auf einen späteren Tag. Die Liste übernimmt die bestehenden Regeln des Moduls. |
| 16:45 · Behandlung mit passender Freigabe | **Weiter dokumentieren** öffnet den [eigenen gespeicherten Entwurf](modulentwuerfe.md) der ausgewählten Sitzung oder des Berichts. Die Liste zeigt weder Textauszug noch Inhalt anderer Entwürfe. | Die Person hat den Entwurf übernommen oder verworfen. Ein Speicherkonflikt lässt den bestätigten Stand erhalten. |

Die Zeiten illustrieren einen Tag. Sie lösen keine Aktionen aus. Das gemeinsame Labor nutzt getrennte Testkonten. Die [Physiotherapie-Pilotsimulation](pilotbetrieb.md) bleibt ein eigener Durchlauf mit ihrem bisherigen Umfang.

## Regeln für die Tagesliste

- **Eine Zeile, eine Aktion.** Ein kurzer Grund, Datum, eindeutige Zuordnung und eine benannte Aktion genügen. Beim Öffnen die Person und den Bezug zur Serie oder zum Antrag sichtbar prüfen. Ein Klick öffnet das passende Formular. Speichern bleibt ein eigener Schritt.
- **Zurück an dieselbe Stelle.** Filter, Reihenfolge und Tastaturfokus bleiben beim Rückweg erhalten. Ist der Vorgang geklärt, erhält die nächste Zeile den Fokus. Auch eine leere Liste muss verständlich sein.
- **Abwesenheit berücksichtigen.** Vorhandene Aufgaben lassen sich weiterhin übergeben. Persönliche Entwürfe bleiben beim verfassenden Konto. Eine Vertretung sieht nur die fachlichen Vorgänge, die ihre befristeten Rechte zulassen.
- **Fehler kenntlich machen.** Wenn ein Modul keine Antwort liefert, zeigt die Ansicht die betroffene Quelle mit „Erneut versuchen“. „Alles erledigt“ darf nur nach erfolgreicher Prüfung aller zugänglichen Quellen erscheinen.

## Wie weitere Module anschließen können

Der Kern stellt Liste, Tastaturbedienung und Rücksprung bereit. Jedes Modul entscheidet anhand seines aktuellen Datenbestands, ob es einen offenen Vorgang gibt. Die Quellen verwenden zunächst die vorhandenen Regeln für [Ersatztermine](kalender.md), Wiedervorlagen und Entwürfe. Eine zusätzliche Kopie als dauerhaft gespeicherte Aufgabe würde einen zweiten Erledigungsstand erzeugen.

Ein Eintrag benennt Modul, Vorgang, erlaubte Aktion und gegebenenfalls Fälligkeit. Der Server prüft die Berechtigung vor der Anzeige, vor der Berechnung von Anzahlen und erneut beim Öffnen. Das Ziel verweist auf eine bekannte Ansicht der Anwendung. Ein Modul kann keine beliebige Adresse öffnen. Bei deaktiviertem Modul oder abgelaufener Vertretung verschwinden auch Trefferzahlen und zwischengespeicherte Anzeigen.

Die vier [Quellen](../server/modules/today.ts) sind interne Anbieter. Die Aufnahme weiterer Quellen ins öffentliche [Plugin-SDK](sdk.md) steht aus.

## Vorschlag für vier Arbeitswochen

| Zeitraum | Arbeit | Prüfergebnis |
| --- | --- | --- |
| Woche 1 | Drei synthetische Fälle in 1.5 anlegen. Den bisherigen Weg auf Desktop und Tablet durchspielen. | Für jeden Fall Startpunkt, Klicks oder Tastenschritte, Suchvorgänge, Dauer und Verwechslungen festhalten. |
| Woche 2 | Einen vollständigen Ablauf vom Hinweis bis zur Ersatzbuchung entwickeln. Zwei Arbeitsplätze öffnen dieselbe Absage. | Genau ein Ersatztermin entsteht. Der zweite Arbeitsplatz erkennt die zwischenzeitliche Buchung. Eine andere Serie bleibt unverändert. |
| Woche 3 | Wiedervorlagen und eigene Entwürfe anbinden. Rechte, Vertretungsende, Modulpause und fehlgeschlagene Abfragen prüfen. | Bei gleicher Person wird der richtige Antrag geöffnet. Fremde Entwürfe erscheinen auch in keiner Anzahl. Ein Ausfall bleibt erkennbar. |
| Woche 4 | Alle drei Fälle erneut auf beiden Geräten und per Tastatur durchspielen. Den Vergleich und die offenen Fragen dokumentieren. | Für jeden Fall entscheiden, ob der direkte Einstieg bleibt, überarbeitet oder zurückgestellt wird. |

**Vorgeschlagenes Ziel für die Laborprobe.** Jeder der drei Vorgänge lässt sich aus der Liste ohne erneute Patientensuche mit einer Aktion öffnen. In mindestens zwei Fällen sinkt die Zahl der Bedienschritte gegenüber 1.5. Eine falsche Zuordnung, eine unberechtigte Anzeige oder eine doppelte Buchung verhindert die Übernahme des betroffenen Ablaufs. Die gemessene Zeit wird separat ausgewiesen. Erst eine beobachtete Praxisprobe kann zeigen, ob das Team dadurch tatsächlich Zeit spart.

**Getrennte Proben.** Vorschläge aus der [Warteliste](kalender.md), [Dokumenteneingang](dokumente.md), [Schreibassistenz](ai.md) und [Community-Verzeichnis](community.md) haben eigene Prüfungen. Die Tagesansicht funktioniert lokal und ohne Modell.
