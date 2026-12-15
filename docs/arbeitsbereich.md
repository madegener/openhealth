# Persönliche Arbeitsbereiche und Übergabe

OpenHealth ab 0.6 · ab Schema 11 · Übung mit synthetischen Daten

**Aufgaben** öffnet die eigene Aufgabenliste. Alternativ mit **Strg + K**
oder **Cmd + K** die Befehlspalette öffnen, „Aufgaben“ eingeben und die
Auswahl mit **Enter** bestätigen. **Tab** und **Umschalt + Tab** bewegen
den Fokus. Mit der **Leertaste** lässt sich eine Aufgabe für die Übergabe
markieren. **Escape** schließt den Übergabedialog.

## Den Arbeitstag vorbereiten

- **Empfang** zeigt die noch offenen Termine der Praxis für den heutigen
  Tag. Eingetroffene Personen sind erkennbar. Je nach Berechtigung lassen
  sich der Tageskalender und die Aufnahme direkt öffnen.
- **Behandlung** zeigt die eigenen noch offenen Termine. Der
  Tageskalender übernimmt den Filter für die behandelnde Person.
  Dieser Arbeitsbereich steht Personen mit Leserecht für die Akte zur
  Verfügung. Beide Ansichten beachten vorhandene Beschränkungen auf
  das Behandlungsteam oder eine Vertretung.
- Die persönlichen Aufgaben stammen aus den eingerichteten **Workflows**.
  Die Zahlen oberhalb der Liste gelten für alle zugänglichen offenen
  Aufgaben des gewählten Kontos. **Heute** und **Überfällig** beziehen
  sich auf den Fälligkeitstag in Europe/Berlin. **Nächste 7 Tage** umfasst
  den heutigen und die folgenden sechs Kalendertage.
- Fälligkeit, Auslöser und **Nur übernommene** lassen sich kombinieren.
  **Filter speichern** merkt sich die Kombination je Arbeitsbereich
  und die zuletzt gespeicherte Ansicht für das eigene Konto auf dem
  Praxisserver. **Filter zurücksetzen** zeigt alle Aufgaben. Erst durch
  erneutes Speichern ersetzt diese Auswahl die gespeicherte Kombination.
- Patientenlinks enthalten Name und Geburtsdatum. Vor einer Aktion die
  Zuordnung prüfen. **Erledigen** und **Wieder öffnen** ändern den
  Status in der eigenen Liste. Bei paralleler Änderung aktualisieren und
  die Aufgabe erneut prüfen.

Die geöffnete Liste wird etwa einmal je Minute aktualisiert, solange der
Tab sichtbar und kein Dialog geöffnet ist. **Aktualisieren** ruft den
Stand sofort ab. Ein gesperrter Arbeitsplatz blendet den Arbeitsbereich
aus. Die Anwendung versendet für diese Liste keine Bildschirmmeldungen
an das Betriebssystem. Die gespeicherten Filter enthalten ausschließlich
feste Auswahlwerte. Die Liste legt keine Patientendaten im lokalen
Browserspeicher ab.

## Vor einer Abwesenheit

1. **Aufgaben → Offen** aufrufen. Bei einer ungeplanten Abwesenheit
   kann die Praxisleitung stattdessen unter **Zuständigkeit** das
   betroffene Konto auswählen. Die Leitung kann dessen offene Aufgaben
   übergeben, auch wenn dieses Konto inzwischen inaktiv ist.
2. Betroffene Aufgaben markieren. **Alle auswählen** berücksichtigt nur
   die gefilterte Liste. Bis zu 100 Aufgaben lassen sich zusammen
   übertragen. Ein Filterwechsel verwirft die Auswahl.
3. **Übergeben** öffnen, Aufgaben, Namen, Geburtsdaten und Fristen
   kontrollieren und das Zielkonto anhand von Name und E-Mail-Adresse
   prüfen. **Übergabe bestätigen** wechselt die Zuständigkeit sofort.
   Für einen Übergabetest werden mindestens zwei aktive, mit Keycloak
   verknüpfte Konten benötigt. Die automatisch angelegten Demo-Fachkräfte
   ohne Anmeldung dienen der Terminplanung.
4. Die empfangende Person prüft unter **Nur übernommene** den Zugang
   und die Fälligkeit. Die vorherige Zuständigkeit und der
   Übergabezeitpunkt stehen bei der Aufgabe. Bei Rückkehr verbleibende
   Aufgaben nach Absprache auf demselben Weg zurückgeben.

Der Server prüft für die gesamte Auswahl die Zuständigkeit, den offenen
Status, die aktuelle Fassung, das Zielkonto und dessen bestehende
Zugriffsrechte pro Ereignis und Person. Fehlt eine Freigabe oder hat sich
eine Aufgabe zwischenzeitlich geändert, bleibt die gesamte Auswahl
unverändert. Einzelne Aufgaben bei Bedarf separat prüfen. Jede erfolgreiche
Übergabe hinterlegt bisherige und neue Zuständigkeit, ausführendes Konto,
Zeitpunkt und einen Eintrag im Änderungsprotokoll.

Eine Übergabe gewährt keinen zusätzlichen Zugriff. Bei befristeter
[Vertretung](vertretung.md) die Aufgaben rechtzeitig vor Ende der
Freigabe abschließen oder zurückgeben. Eine abgelaufene Berechtigung
blendet die betreffenden Einträge für das eingeschränkte Konto aus. Die
Leitung kann offene Aufgaben neu zuordnen. Termine, Abwesenheitszeiten,
[Behandlungsteam](behandlungsteam.md) und die Regeln für künftig
entstehende Aufgaben müssen separat abgeglichen werden.

## Prüfung und Schnittstellen

| Aufruf unter `/api/v1` | Wirkung |
| --- | --- |
| `GET /desk` | Eigene Aufgaben, heutige Termine ohne Terminnotizen, persönliche Filter und aktueller Praxistag. |
| `GET /desk?ownerId=UUID` | Bei fremder Kennung ausschließlich für die Praxisleitung. Nur die offenen Aufgaben des anderen Kontos. |
| `PUT /desk/settings` | Arbeitsbereich, Filter und bisherige Revision übergeben. Persönliche Ansicht speichern. |
| `POST /desk/handover` | `ownerId`, `targetId` und `tasks` mit jeweils `id` und `revision` übergeben. |
| `PATCH /tasks/:id` | Eigene Aufgabe mit `done` und der angezeigten `revision` ändern. |

Die [Datenbanktests](../server/desk.test.ts) prüfen u. a. gleichnamige
Personen, Rollen, Sperren, befristete Zugriffe, Wiederholungen und
konkurrierende Übergaben. Die [Browserprobe](../scripts/desk-browser.mjs)
nutzt den gebauten Client, eine separate Testdatenbank und lokal
installiertes Playwright. Die Einrichtung entspricht den
[Browserproben](90-tage.md#erneut-prüfen).

```sh
node --import tsx --test scripts/desk-browser.mjs
```

Die Probe durchläuft persönliche Filter, Übergabe per Tastatur, Statuswechsel
und Sperrung in zwei Tabs. Die unbeeinflusste Durchführung durch das
spätere Team auf den vorgesehenen Geräten bleibt Teil der Generalprobe.
