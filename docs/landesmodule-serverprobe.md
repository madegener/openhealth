# Zwei Landesprofile mit getrennten Praxisbeständen

**Zielprobe 10.0 · Lokaler Integrationstest mit erfundenen Daten**

Zwei Testpraxen bearbeiten denselben vorgegebenen Fall von Nora Testfall Ufer.
Jede Praxis hat einen eigenen HTTP-Server, ein eigenes PostgreSQL-Schema,
eine eigene Testidentität und eigene Konten für Leitung, Empfang und Behandlung.
Die [Probe](../server/country-profiles.test.ts) verwendet den Kalender und
das vorhandene [Physiotherapiemodul](physiotherapie.md) über REST-API v1.
Sie benötigt weder einen laufenden Praxisserver noch echte Anmeldedaten.

## Die sechs Einheiten

Geplant sind der 11., 12., 13., 15., 18. und 19. Januar 2027, jeweils
30 Minuten ab 09:00 UTC. Der Kalender speichert die örtliche Uhrzeit.
Die Probe berechnet sie mit dem [Landesmodul](landesmodul-sdk.md).
Für diese Zeitpunkte sind das 10:00 Uhr in Deutschland und 09:00 Uhr im
fiktiven Profil Insel Auen. Der Testprozess verwendet den 25. Januar 2027
als heutigen Tag. Die Datenbank behält ihre eigene Uhr.

1. Der Empfang erfasst die Verordnung und sechs Termine. Nach der Absage
   des 13. Januar bleiben fünf geplante Termine. Der Ersatz am 14. Januar
   verweist auf die Absage. Ein weiterer Ersatz für dieselbe Absage scheitert.
2. Der Empfang darf keinen Behandlungsnachweis eintragen. Auch die
   Behandlung darf den abgesagten Termin nicht bestätigen. Sie dokumentiert
   die sechs durchgeführten Sitzungen und schließt die Serie mit Bericht ab.
   Der Abschlussversuch mit sieben Einheiten wird abgewiesen.
3. Die Arbeitsliste meldet sechs bestätigte Einheiten. Die Probe gleicht
   jeden Nachweis mit dem gespeicherten Termin und der Serie ab. Nur für
   die sieben vorher festgelegten Zeitpunkte wird die Zuordnung zur UTC-Zeit
   aufgelöst. Die Absage bleibt im Verlauf.

| Tage im Januar 2027 | Anzahl | Testcode DE | Testcode XZ |
| --- | ---: | --- | --- |
| 11., 12. und 14. | 3 | DE-A | XZ-1 |
| 15., 18. und 19. | 3 | DE-B | XZ-2 |

Die Fassung 1.0.0 deckt nur Tage vor dem 15. Januar ab. Mit ihr lässt sich
kein vollständiger Beleg ausgeben. Die Fassung 1.1.0 enthält beide Regeln.
Jede Praxis stellt ihren lokalen Testbeleg über 180 Minuten aus. Das
deutsche Beispiel zeigt `DE-0042` und `3,00` Stunden, das Inselprofil
`XZ-0042` und `3.00` Stunden. Die
Korrektur 1.1.1 des XZ-Profils erhält die bisherigen Sitzungsdaten. Bei
erneuter Verwendung von 1.1.0 entsteht wieder der ursprüngliche Beleg.

## Austausch und Rechteentzug

Zwischen den Testpraxen wechselt jeweils das strukturierte Prüfergebnis
als JSON. Das zweite Team prüft es mit dem zum Absender gehörenden Profil.
Die Zuordnung zum eigenen, abweichenden Profil muss scheitern.
Die Probe vergleicht die [festgelegten Belegunterschiede](../shared/country-lab.ts)
und prüft, dass Name, Geburtsdatum, Testadresse, regionale Kennung, lokale
IDs und Verlaufsnotizen im Austausch fehlen. Eine Sitzung der anderen Praxis und der
direkte Abruf ihrer Serie mit einem lokalen Konto bleiben erfolglos.

Beim Wechsel von Behandlung zu Empfang wird die alte Sitzung ungültig.
Nach erneuter Anmeldung fehlen die klinischen Leserechte. Die Praxisleitung
kann bei deaktiviertem Physiotherapiemodul das Archiv lesen. Nach
Reaktivierung sind Termine und Einträge unverändert.

## Wiederholen

Im Projekt nach `npm ci` eine separate leere Testdatenbank mit der Berechtigung
zum Anlegen von Schemas verwenden. Ohne `TEST_DATABASE_URL` überspringt
der normale Aufruf den Datenbanktest.

```sh
TEST_DATABASE_URL=postgresql://localhost/openhealth_test \
  node --import tsx --test server/country-profiles.test.ts
```

Für den zusätzlichen Wiederanlauf müssen `initdb`, `pg_ctl`, `pg_dump`
und `pg_restore` im Suchpfad liegen. Als lokaler Benutzer ohne
Administratorrechte ausführen.

```sh
npm run test:country-recovery
```

Diese Variante erzeugt temporär eine Quelle und je Praxis ein leeres
Wiederherstellungsziel. Alle drei PostgreSQL-Instanzen verwenden private
Unix-Sockets. Jede Sicherung enthält nur das zugehörige Testschema.
Nach der Wiederherstellung prüft die Probe den Entzug der Sitzung,
die geänderte Rolle, den Inhalt der abgeschlossenen Serie, den
rekonstruierten Beleg und die Ereigniskette.

## Grenzen

Die Profile bleiben außerhalb der Praxisdatenbank. Für die Wiederholung
sind die passenden Profilfassungen separat vorzuhalten. Die Probe verwendet
simulierte Anmeldungen, feste Januartermine und dieselbe Testsoftware in
beiden Praxen. Die Kennungen und Codes sind frei erfunden. Es findet keine
Abrechnung statt. Eine eigenständige Prüfung durch ein zweites Team und
die Abnahme der örtlichen Verfahren stehen aus.
