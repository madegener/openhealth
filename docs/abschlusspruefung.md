# Abschlussprüfung für den lokalen Physiotherapie-Ablauf

OpenHealth 1.0.0-rc.1 · Nur Übungsfälle. Die Anzeige dient einer Entscheidungsvorbereitung. Sie schaltet keinen Echtbetrieb frei.

## Wo die Auswertung steht

Die Praxisleitung wählt unter **Pilotbetrieb** den Durchlauf und **Abschlussprüfung 1.0**. Fehlt ein Plan, zuerst eine [Simulation planen](pilotbetrieb.md). Für einen reinen Oberflächentest lässt sich auch ein Entwurf mit einer Übergabe beenden. Dann fehlen der Start und alle Beobachtungsdaten. Einen beendeten Durchlauf kann man nicht wieder aufnehmen.

Für eine aussagekräftige Probe zuerst die [Generalprobe](generalprobe.md) und das [Prüfregister](pruefregister.md) in einer getrennten Testinstallation abschließen. Die ausgelieferte Physiotherapie 1.1.0 aktivieren, mindestens Termine und Behandlungsserien übernehmen und alle zusätzlich benötigten Prozesse einbeziehen. Die im Plan dokumentierte Stelle bleibt je Prozess verbindlich. **In der Demo ist der Start gesperrt.**

## Was der Server ermittelt

| Kriterium | Regel des Prüfkandidaten |
| --- | --- |
| Vier Wochen | Mindestens 28 aufeinanderfolgende Kalendertage in Europe/Berlin. Jeder gewählte Prozess braucht täglich einen positiven Abgleich, auch an Tagen ohne Vorgang. Der erste unvollständige Tag beendet die Zählung. |
| Unterbrechung | Ein Stopp setzt den Zeitraum zurück. Nach erfolgreicher Wiederaufnahme beginnt ein neuer Zeitraum. Ein Stopp ohne Wiederaufnahme bleibt offen. Frühere Abgleiche und Vorfälle bleiben prüfbar. |
| 30 Serien | Mindestens 30 verschiedene abgeschlossene Physiotherapie-Serien seit Start bzw. letzter Wiederaufnahme. Der Zeitpunkt des gespeicherten Abschlusses und die Zugehörigkeit des abschließenden Kontos zum Team zählen. Eine Serie kann schon vorher begonnen haben. |
| Fachlicher Abgleich | Pro Serie genau ein regulärer Abschluss mit passendem Bericht, alle verordneten Einheiten durch Termine und Nachweise bestätigt, dieselbe Anzahl am Abschluss bestätigt, keine fehlende Einheit und kein offener Termin. Abbrüche und reine Kalenderstatus zählen nicht. |
| Vergleichbarkeit | Version, Schema, aktive Module, Konfiguration, Register, Team und Generalprobe bleiben Gegenstand der Prüfung. Ändert sich der Stand, offene Punkte neu bewerten und eine neue Probe im passenden Umfang starten. |
| Zeitziele der Roadmap | Verlustfenster höchstens 60 Minuten oder der strengere Planwert. Wiederanlauf höchstens 240 Minuten. Das sind Vorschläge, die vor Ort bestätigt werden müssen. Die tatsächlichen Zeiten werden im zweiten Versuch erneut gemessen. |

Die Werte sind bis zur Übergabe ein Zwischenstand. Der Abschluss hält Beginn, Ende, Zahl der Tage und Serien sowie einen ungeklärten Stopp im verschlüsselten Protokoll fest. Berichte enthalten keine Patientenliste aus der Zählung. Für vor 1.0 beendete Proben fehlen diese Messwerte. Es gibt keine nachträgliche Hochrechnung. Angezeigte aktuelle Bedingungen, z. B. ein abgelaufener Nachweis, können sich beim späteren Abruf ändern.

## Prüfvermerke nach der Übergabe

Je Thema das Ergebnis, Prüfdatum, Verantwortung, Gegenprüfung, Belegnummer und offene Punkte erfassen. Nur fiktive Namen und Verweise benutzen. Keine Originalbelege, Geheimnisse oder Fallbeschreibungen einfügen. Eine neue Fassung ersetzt für die Bewertung die vorherige. Der Verlauf zeigt beide Fassungen samt Konto und Zeitpunkt. Die Prüfung unterschiedlicher Namensangaben ist keine Identitätsprüfung oder rechtsverbindliche Unterschrift.

1. Gemeinsames Ergebnisprotokoll mit allen beteiligten Rollen und Konten.
2. Schriftlicher Abgleich der Daten einschließlich aller Vorfälle und Nachträge.
3. [Erneuter Wiederanlauf](ausfallprotokoll.md) mit aufgerundeten Messwerten. Auch ein als bestätigt gekennzeichneter Versuch mit zu hohen Zeiten bleibt offen.
4. [Zweite Installation](zweiter-standort.md) und Wiederherstellung allein nach Handbuch durch eine weitere Person.
5. [Extern erstelltes Fachmodul](sdk.md) einschließlich Rechteprüfung und Stilllegung ohne Kernänderung.
6. [Wartungszusage](wartung.md) mit Laufzeit, Vertretung, Budget, Reaktionszeiten und vertraulicher Meldestelle. Nach Ablauf wird sie erneut als offen angezeigt.
7. Eingrenzung auf den lokalen Ablauf, geprüfte Paketidentität, Export, [Rückweg](wiederanlauf.md#6--update-und-rückweg) und benannte Ausschlüsse.
8. Unabhängige technische und fachliche Prüfungen, Datenschutz, Nachtests und Bewertung offener Risiken.

Die Einträge dienen dem Üben einer dokumentierten Gegenprüfung. Selbst bei null offenen Punkten bleiben unabhängige Bestätigung und Entscheidung außerhalb dieses Tests erforderlich. Abrechnung, TI, KI, ungeprüfte Erweiterungen und kompletter PVS-Ersatz bleiben ausgeschlossen.

## Bericht und Schnittstelle

**Verlauf und Bericht** speichert eine Druckfassung oder JSON lokal und unverschlüsselt. Geschützt ablegen. Die [API](../server/README.md) erlaubt weitere Prüfvermerke ausschließlich mit der aktuellen Revision nach der Übergabe. Beispiel eines synthetischen Auftrags an `PATCH /api/v1/pilots/{id}` mit passendem Datum und aktueller Revision.

```json
{
  "revision": 36,
  "kind": "attest",
  "value": {
    "id": "recovery",
    "passed": false,
    "owner": "Testperson A",
    "reviewer": "Testperson B",
    "date": "2026-12-15",
    "reference": "LAB-02",
    "note": "Wiederanlauf zu lang. Nachtest offen.",
    "lossMinutes": 21,
    "restartMinutes": 251
  }
}
```

[Regeln](../shared/acceptance.ts) · [Serienprüfung](../server/modules/observation.ts) · [Automatisierte Testfälle](../server/acceptance.test.ts)
