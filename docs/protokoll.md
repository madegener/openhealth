# Protokoll und lokale Ereignisse

Diese Anleitung gilt für die lokale Testinstallation ab Schema 9.
Nur erfundene Angaben für die Erprobung verwenden.

## Vorgänge prüfen

1. Im Profilmenü **Änderungsprotokoll** öffnen. Die Praxisleitung und
   Rollen mit `core.audit.read` sehen die Übersicht. Die technische
   Administration, Vertretungen und auf Behandlungsteams beschränkte
   Konten haben über ihre Standardrechte keinen Zugang.
2. Ereignis, Teammitglied und Zeitraum auswählen. Beide Kalendertage
   zählen in Berliner Zeit vollständig. Mit zusätzlichem Stammdatenrecht
   eine Person anhand von Name und Geburtsdatum auswählen.
3. Einen Eintrag aufklappen, um Position, Ereignisnummer, Aktionscode
   und gegebenenfalls Objektkennung zu sehen. Dieselbe Auswahl lässt sich
   mit **Weiter** und **Zurück** in Schritten zu 50 Ereignissen prüfen.
   **Aktualisieren** zeigt auch inzwischen erfasste Vorgänge.
4. Über **Integrität prüfen** die gesamte Kette kontrollieren.
   Das Ergebnis enthält den zuletzt geprüften Stand. Den Prüfwert über
   die Ergebniszeile einblenden und für eine spätere Kontrolle mit
   Position und Datum getrennt geschützt verwahren. Die Prüfung selbst
   wird erst nach dem geprüften Stand protokolliert.
5. Bei einer Abweichung die Praxisleitung informieren, den betroffenen
   Stand sichern, Zugriffe eingrenzen und die Ursache in einer isolierten
   Kopie mit einer bekannten Sicherung vergleichen. Bis zur Klärung keine
   fachliche Freigabe auf diese Daten stützen. Die Kette nicht neu aufbauen,
   um eine Fehlermeldung zu beseitigen.

Jede erfolgreich gelieferte Seite einschließlich leerer Treffer wird als
`audit.viewed` mit der gelesenen Positionsspanne oder `audit.empty` vermerkt.
Die Integritätsprüfung erzeugt `audit.verified` oder `audit.mismatch`.
Erst die nächste Abfrage sieht das neue Ereignis. Filter und klinische
Freitexte werden bei der Protokolleinsicht nicht gespeichert.
Bei fehlendem Stammdatenrecht bleiben Personen- und Objektkennungen
patientenbezogener Ereignisse verborgen. Auch die verbleibenden Angaben
haben Schutzbedarf. Die Zuordnung zu Konten bleibt über die Kennung stabil,
angezeigte Namen stammen aus dem aktuellen Benutzerverzeichnis.

Für [Kontingentserien](psychotherapie.md#zugriffsbereiche) gelten ab
1.1 Alpha zusätzliche Einschränkungen. Fehlt mindestens ein Leserecht des
installierten Moduls, bleiben bei Einträgen, Nachträgen, Korrekturen und
Archivzugriffen Personen- und Objektkennungen verborgen. Die Suche nach
einer Person lässt diese Vorgänge aus. Die allgemeine Ansicht zeigt weiter
Aktion, Zeitpunkt und Konto. Die Prüfung umfasst die unveränderte Kette.

Bei der [Privatabrechnung](privatabrechnung.md) gelten ab 1.2 Alpha dieselben
Einschränkungen für die Zuordnung zur Akte. Die Aktionen `billing.*`
unterscheiden Entwurf, Verwerfen, Ausstellung, Storno, Zahlung, Erstattung,
Gegenbuchung, Einsicht, PDF-Abruf und CSV-Export. Beträge und Begründungen
stehen im geschützten Modul. Ein Abruf belegt keine Zustellung.

## Prüfumfang und Grenzen

Die [Protokollkette](../server/audit-chain.ts) bindet Position, vorigen
Prüfwert, Ereignisnummer, Erfassungszeit einschließlich Mikrosekunden,
Kontokennung, Aktionscode, Objektkennung und Patientenbezug mit HMAC-SHA-256.
Der Prüfschlüssel wird für diesen Zweck aus dem Datenschlüssel abgeleitet.
Die Prüfung liest jeweils 500 Ereignisse aus einem konsistenten Datenstand
und gleicht das Ergebnis mit dem Kettenkopf ab. Sie kann Änderungen an
Einträgen, Lücken oder ein fehlendes Ende bei erhaltenem Kettenkopf erkennen.

Beim Upgrade wird der vorhandene Bestand in Reihenfolge seiner Kennungen
einmalig in die Kette aufgenommen. Änderungen vor diesem Zeitpunkt lassen
sich dadurch nicht nachträglich feststellen. Ab dem Upgrade gilt die
Reihenfolge der abgeschlossenen Transaktionen. Erfassungszeitpunkt und
Ereignisnummer können bei paralleler Arbeit von dieser Reihenfolge abweichen.

Die Prüfung bezieht sich auf das Protokoll. Sie belegt weder die Richtigkeit
einer Behandlung noch die Vollständigkeit außerhalb des Systems. Das
Zurückspielen eines vollständigen früheren Standes samt Kettenkopf erfordert
zum Erkennen einen separat geschützten Vergleichsstand. Ein Angreifer mit
dem Datenschlüssel und Schreibzugriff könnte Prüfwerte neu erzeugen.
Die lokale Prüfung ist keine externe Beglaubigung. Für einen späteren
Schlüsselwechsel die Prüfung der bisherigen Kette und die sichere
Aufbewahrung der zugehörigen Schlüssel vorab planen.

## Schnittstellen

Unter `/api/v1` liefert `GET /audit` weiter ein Array, maximal 200 Einträge.
Für die nächste Seite den optionalen Header `X-Next-Cursor` als `before`
senden. Die Oberfläche verwendet `POST /audit/search`, damit Filterwerte
außerhalb der URL bleiben. Die Antwort enthält `items` und `next` mit
der nächsten Grenze oder `null`. Unterstützte Parameter sind `from`, `to`,
`userId`, `action`, `patientId`, `before` und `limit`.
`POST /audit/check` mit `{}` prüft unabhängig vom Filter die gesamte Kette.
Siehe [OpenAPI-Teilvertrag](../server/openapi-audit.json).

## Lokale Ereignisse nach einem Neustart

Die [Transaktionsfunktion](../server/helpers.ts) fügt Ereignis, Folgeaufgaben
und Prüfwerte gemeinsam mit der Änderung ein. Die Benachrichtigung
`openhealth_events` nach dem Commit dient als Wecksignal. Sie enthält nur
Ereignisnummer und Aktionscode. Ein Empfänger kann auch ohne dieses Signal
nachholen.

[deliverLocalBatch](../server/events.ts) ist für vertrauenswürdige lokale
Kernfunktionen vorgesehen. Der Aufrufer verwendet einen festen Empfängernamen,
ruft die Funktion beim Start sowie auf Benachrichtigung oder periodisch auf
und wiederholt sie, bis sie 0 zurückgibt. Ein neuer Empfänger beginnt beim
ältesten Ereignis. Der Empfänger filtert selbst anhand des Aktionscodes.
Ein möglicher Aufruf für eine eigene lokale Projektion sieht so aus.

```ts
const count = await deliverLocalBatch(pool, 'aufnahme-statistik', async (db, event) => {
  if (event.action !== 'patient.created') return
  await db.query('INSERT INTO meine_aufnahmen (ereignis) VALUES ($1) ON CONFLICT DO NOTHING', [event.id])
})
```

Die Beispielprojektion setzt eine eigene Tabelle mit eindeutiger Spalte
`ereignis` voraus. Der Prüfwert und die Position werden je Empfänger
gemeinsam mit allen lokalen Effekten gespeichert. Zwei Instanzen desselben
Empfängers sperren dieselbe Fortschrittszeile. Bei Fehler wird die ganze
Gruppe zurückgenommen. Die Funktion verarbeitet standardmäßig bis zu 100,
maximal 500 Ereignisse pro Aufruf. Sie stellt einen internen Baustein bereit.
Im Teststand ist kein zusätzlicher Hintergrunddienst aktiv.

Alle Änderungen des Empfängers müssen über den übergebenen Datenbankclient
erfolgen. Keine externen Aufrufe, eigenen Transaktionen oder unbedingten
Rückkopplungen auf neue Ereignisse auslösen. Für externe Übermittlungen
bleibt eine gesonderte, empfängerbezogene Wiederholungskontrolle erforderlich.
Community-Module erhalten keinen Zugriff auf diese interne Funktion.

## Test

Die [Integrationstests](../server/audit.test.ts) decken die Blättergrenze,
Berechtigungen, Prüfung der Altbestände, geänderte Zeitstempel, fehlende
Zeilen, eine fehlgeschlagene Verarbeitung, Wiederaufnahme und parallele
Transaktionen ab. Ausschließlich in einer eigenen Testdatenbank ausführen.

```sh
TEST_DATABASE_URL=postgresql://localhost/openhealth_test node --import tsx --test server/audit.test.ts
```
