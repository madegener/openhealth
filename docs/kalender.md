# Kalender und Serienplanung

Serienplanung ab Schema 10 · Wartelistenabgleich ab Schema 15 · [Praxishandbuch](workspace.md)

Die folgenden Schritte sind für eine Erprobung mit synthetischen
Patienten vorgesehen. Der Kalender verwendet ortsübliche Uhrzeiten
der Praxis in Berlin. Nur organisatorische Hinweise in die Felder
**Terminhinweis** und **Grund der Absage** schreiben. Auch Konten am
Empfang können diese Angaben lesen.

## Termine planen

1. Für einen allgemeinen Termin im Kalender **Neuer Termin** wählen.
   In der Personensuche Name und Geburtsdatum vergleichen, den Treffer
   mit den Pfeiltasten auswählen und mit der Eingabetaste übernehmen.
   Für eine verordnete Serie direkt unter **[Physiotherapie](physiotherapie.md)
   → Termine planen** beginnen. So bleiben Person, Serie und Terminart
   fest verbunden.
2. Unter **Planung** einen Einzeltermin oder **Wöchentlich wiederholen**
   auswählen. Bei einer Wiederholung den ersten Termin, die Gesamtanzahl
   einschließlich des ersten Termins und den Abstand in Wochen eintragen.
   Die Vorschau zeigt die einzelnen Kalendertage vor dem Speichern.
3. Behandelnde, Uhrzeit und Raum prüfen. Räume der Praxis stehen als
   Vorschläge bereit. Freie Eingaben werden als eigener Raum berücksichtigt.
   Den Namen daher einheitlich schreiben. Ein leeres Raumfeld reserviert
   keinen Raum.
4. Über **Termin anlegen** oder **Termine anlegen** bestätigen. Für
   Wiederholungen sind 2 bis 52 Termine in Abständen von 1 bis 12 Wochen
   pro Vorgang möglich. Wochentag und Uhrzeit bleiben bei der Zeitumstellung
   erhalten. Bei einem Konflikt ist die gesamte Folge ungebucht. Die
   angezeigte Kollision klären und die Eingaben erneut prüfen.

Der Server prüft pro Termin Person, Behandlungsperson, angegebenen Raum,
Abwesenheiten und gegebenenfalls die in den Praxiseinstellungen aktivierte
Öffnungszeitprüfung. Direkt aufeinanderfolgende Termine sind zulässig.
Ein Termin beginnt und endet am selben Tag. Einträge der Terminfolge
lassen sich nach der Anlage einzeln bearbeiten. Eine Buchung erteilt
keine zusätzlichen Aktenrechte.

## Verschieben, absagen und ersetzen

- Mit der Tabulatortaste zum Termin wechseln und mit der Eingabetaste
  öffnen. Im Dialog verschiebt **Alt + ← / →** den Termin um einen Tag,
  **Alt + ↑ / ↓** um 15 Minuten. Beide Uhrzeiten verschieben sich zusammen.
  Auf dem Mac dient die Wahltaste als Alt-Taste. Datum, Uhrzeit und Raum
  lassen sich auch direkt ändern. **Speichern** übernimmt nach erneuter
  Konfliktprüfung die Änderungen.
- **Termin absagen** öffnet eine Bestätigung mit dem gespeicherten
  Zeitpunkt. Den organisatorischen Grund eingeben und **Absage bestätigen**
  wählen. Die Absage gibt den Platz frei. Unter **Patienten → Termine**
  und bei verknüpften Terminen in der Serie bleiben Zeitpunkt, Person und
  Begründung der Absage nachvollziehbar.
- In der Serie **Ersatztermin** oder im abgesagten Termin
  **Ersatztermin planen** wählen. Datum, Zeit, Behandlungsperson und
  Raum prüfen und **Ersatztermin anlegen** wählen. Jede Absage kann
  genau einen direkten Ersatz haben. Entfällt dieser ebenfalls, mit
  der zuletzt abgesagten Buchung fortfahren.
- Das Papierkorbsymbol nur für eine einzelne Fehleingabe ohne Serien-
  oder Ersatzbezug verwenden. Gelöschte Termine fehlen in der Aktenkopie.
  Absagen, Ersatzbezüge und dokumentierte Termine bleiben erhalten.
- Eine gespeicherte Sitzungsdokumentation schließt den verknüpften
  Termin ab und sperrt ihn gegen weitere Änderungen. Der Kalenderstatus
  „Abgeschlossen“ allein bestätigt keine erbrachte Einheit. Die
  [Voraussetzungen für den Nachweis](physiotherapie.md) legt das Modul fest.

## Warteliste

Über **Warteliste → Wunsch aufnehmen** einen allgemeinen Terminwunsch
eintragen. Für einen Serienwunsch direkt in der Serie **Termine planen
→ Planung → Warteliste** wählen. Ersten und letzten möglichen Tag sowie
das tägliche Zeitfenster festlegen. **Auf Warteliste setzen** reserviert
noch keinen Platz. Dauer in ganzen Minuten, Raum und Behandlungsperson
sind optional. Jede dieser Angaben ist bei der Buchung verbindlich.
Die Dauer muss in das tägliche Zeitfenster passen. Ohne Dauer nutzt
ein Vorschlag den gesamten abgesagten Zeitraum. Bei einer manuellen
Buchung bleibt die Dauer in diesem Fall frei wählbar.

Die **Warteliste** oben im Kalender ist nach dem letzten möglichen Tag
sortiert. Über **Termin buchen** einen freien Termin im gewünschten
Zeitraum anlegen. Beim Konflikt bleibt der Wunsch erhalten. Bei Erfolg
entfernt die Anwendung den Wunsch zusammen mit der Buchung in einer
Datenbanktransaktion. Das verhindert eine doppelte Einlösung an zwei
Arbeitsplätzen. Abgelaufene Wünsche bleiben zur Klärung sichtbar.
**Entfernen → Jetzt entfernen** beendet einen offenen Wunsch. Vor
Serienabschluss oder Abbruch alle zugehörigen Wünsche bearbeiten.

### Eine Absage nachbesetzen

1. **Warteliste → Lücken aus Absagen** öffnen und das Anfangsdatum
   auswählen. Die folgenden 31 Kalendertage einschließlich des ersten Tages
   zeigen zukünftige, vollständig freie Absagen im eigenen Zugriff.
   Abwesenheiten und erneute Belegungen sperren die Lücke.
2. Unter **Freier Platz** den Termin auswählen. Jeder Vorschlag zeigt
   Beginn, Ende, Wunschfenster, Dauer, Raum und Behandlungsperson.
   Maßgeblich ist der früheste gemeinsame Beginn. Beispielsweise passt
   in eine Absage von 09:00 bis 09:30 ein Wunsch ab 09:10 mit 20 Minuten,
   einer mit 25 Minuten scheidet aus. Bei einem Konflikt zu diesem Beginn
   den Wunsch bei Bedarf über **Termin buchen** manuell prüfen.
3. Name und Geburtsdatum vergleichen, bei Bedarf **Telefonnummer anzeigen**
   und persönlich anrufen. Unter **Rückruf festhalten** das Ergebnis für
   diesen Wunsch und Platz speichern. Es gibt keinen automatischen Kontakt.
   Auch bei einer Ablehnung bleibt der Wunsch für andere Plätze erhalten.
4. Erst nach **Platz zugesagt** über **Verbindlich buchen** bestätigen.
   Der Server prüft den letzten Rückruf, die Freigabe und Belegung erneut.
   Bei zwei gleichzeitigen Buchungen für diese Lücke gelingt nur eine,
   auch wenn zwei kürzere Wünsche nebeneinander passen würden.
   Bei einer Änderung **Neu laden** und die aktuelle Lage prüfen.
   Die übrigen Wünsche bleiben erhalten. Frühere Rückrufergebnisse
   bleiben mit Zeitpunkt und Teammitglied im Protokoll nachvollziehbar.

## Urlaub und andere Abwesenheiten

Unter **Abwesenheiten** die Behandlungsperson sowie den ersten und
letzten Tag einschließlich wählen. **Zeitraum sperren** blockiert
ganze Tage. Bei bereits gebuchten Terminen wird die Sperre abgelehnt.
Die betreffende Person im Kalender filtern, bestehende Termine
verschieben oder absagen und die Sperre erneut setzen. Die Kalenderansicht
zeigt die Abwesenheiten für ihren aktuellen Zeitraum. Eine Sperre über
**Entfernen → Jetzt entfernen** aufheben.

Kalenderlesende können die zeitliche Verfügbarkeit sehen. Sperren darf
nur ein Konto mit praxisweitem Recht zur Terminverwaltung eintragen
oder aufheben. Abwesenheitsgründe werden nicht gespeichert. Für
[Vertretungen](vertretung.md) und [Behandlungsteams](behandlungsteam.md)
gelten die jeweiligen Personenfreigaben auch auf der Warteliste und
bei der Umbuchung.

## API und Prüfungen

Der [Pilotvertrag](../server/openapi-pilot.json) enthält die Einzelbuchung
und die Listen. Die [Ergänzung für Kalender und Serien](../server/openapi-calendar.json)
beschreibt zusätzliche Pfade unter `/api/v1`.

| Methode und Pfad | Verhalten |
| --- | --- |
| `POST /appointments` | Optional `seriesId` für eine verknüpfte Serie, `replacesId` für den abgesagten Vorgänger, `waitlistId` für den offenen Wunsch. Diese Buchungen beginnen mit `planned`. |
| `POST /appointments/repeat` | Terminangaben einschließlich optionaler `seriesId`, Gesamtzahl `count` und Abstand `intervalWeeks`. Liefert bei Erfolg alle angelegten Termine. |
| `POST /appointments/:id/cancel` | Aktuelle `revision` und `reason` senden. Das Ergebnis enthält `cancelledAt`, `cancelledBy` und `cancellationReason`. |
| `GET /appointments` | Mit `from` und `to` für das Kalenderraster, ohne abgesagte Termine. |
| `GET /patients/:id/appointments` | Gesamter Terminverlauf einschließlich Absagen. `locked: true` kennzeichnet einen dokumentierten Termin. |
| `GET`, `POST /appointments/waitlist`, `DELETE …/waitlist/:id` | Offene Wünsche lesen, aufnehmen und entfernen. Optional `duration`, `preferredStaff`, `preferredRoom`. |
| `GET /appointments/waitlist/openings?from=…&to=…`, `GET …/openings/:id` | Freie Absagen und passende Wünsche einschließlich letztem Rückruf. |
| `POST …/openings/:id/callback` | `waitlistId`, `previous` als letzte Rückruf-ID oder anfangs `null`, `outcome` als `missed`, `later`, `declined` oder `accepted`. |
| `POST …/openings/:id/book` | `waitlistId`, `previous` als ID der aktuellen Zusage und `confirmed` mit Wert `true`. |
| `GET`, `POST /appointments/absences`, `DELETE …/absences/:id` | Ganztägige Sperren lesen, setzen und aufheben. |

Die Anwendung verschlüsselt Terminhinweis und Absagegrund. Planungsdaten
wie Zeitraum, Typ, Raum, beteiligte Kennungen und Verknüpfungen bleiben
Datenbankmetadaten. Die [Wiederholungsregeln](../server/README.md)
gelten auch für die neuen Kalenderaktionen.

[Integrationstests](../server/calendar.test.ts) und [Browserprobe](../scripts/calendar-browser.mjs)
benötigen eine getrennte PostgreSQL-Testdatenbank. Die Browserprobe nutzt
den lokalen Build und ein separat installiertes Playwright-Paket mit Chrome.

```sh
export TEST_DATABASE_URL=postgresql://localhost/openhealth_test
node --import tsx --test server/calendar.test.ts
npm run build
BROWSER_CHANNEL=chrome node --import tsx --test scripts/calendar-browser.mjs
```

Bei separat installiertem Playwright gegebenenfalls `PLAYWRIGHT_MODULE`
auf den absoluten Pfad zu dessen `index.mjs` setzen.
