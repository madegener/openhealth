# OH-07 · Befristete Vertretung

Für die Probe auf einer getrennten Installation mit erfundenen Daten ein
Leitungskonto, ein Vertretungskonto und zwei Testpersonen verwenden. Der
Zugriff besteht immer aus den Rechten der zugewiesenen Rollen und der
zusätzlichen Einschränkung auf einzeln freigegebene Patienten.

## Als Praxisleitung einrichten

1. **Einstellungen → Team → Neues Mitglied** öffnen. Beispielsweise die Rolle
   **Behandlung** und unter **Patientenzugriff** die Option **Als Vertretung anlegen** wählen. Dann hat die Person
   bereits vor der ersten Anmeldung keinen Patientenzugriff. Das personenbezogene
   Keycloak-Konto wie in der [Kontoverwaltung](keycloak.md) einrichten.
2. Für ein bestehendes Teammitglied stattdessen **Einstellungen → Vertretung**
   öffnen, Person und E-Mail prüfen und **Auf Vertretung beschränken** bestätigen.
   Alle bisherigen OpenHealth-Sitzungen dieses Kontos enden. Bei einem bislang
   praxisweiten Konto zuerst alle bisherigen Arbeitsplätze sperren. Bereits
   angezeigte Inhalte können bis zur nächsten Prüfung sichtbar bleiben.
3. **Freigabe erteilen** wählen. Namen und Geburtsdatum vergleichen, den
   richtigen Treffer auswählen und Beginn und Ende in Berliner Zeit prüfen.
   Ein Zeitraum enthält den Beginn und endet genau zum angegebenen Endzeitpunkt.
   Der Dialog weist mehrdeutige und fehlende Uhrzeiten bei der Zeitumstellung
   zurück. Für weitere Personen den Schritt wiederholen. Überschneidungen
   derselben Vertretung für dieselbe Akte sind gesperrt.
4. Über **Entziehen** lassen sich aktive und geplante Freigaben vorzeitig
   beenden. Ohne gültige Freigabe bleibt das Konto beschränkt. Es kann sich
   anmelden und seine Anmeldemittel verwalten. Die Patientenliste bleibt leer.
   Die Praxisleitung kann nach Ablauf oder Entzug aller Freigaben ausdrücklich
   **Praxisweit freigeben** wählen. Dies erlaubt wieder dauerhaften Zugriff
   gemäß den Rollen. Für eine beendete Aushilfe stattdessen das Konto sperren.

### Welche Rechte gelten

- Allein die integrierte Rolle **Praxisleitung** verwaltet die Freigaben.
  Selbstbeschränkung oder die Beschränkung anderer Leitungskonten ist gesperrt.
  Auch technische Administration oder eine selbst erstellte Rolle mit
  Benutzerverwaltung reichen für diese Freigaben nicht aus.
- Bestehende Konten behalten nach dem Upgrade ihren bisherigen Zugriff.
  Reguläre Praxiskonten haben weiterhin praxisweite Rollen. Im Vertretungsmodus
  sind Verwaltungsfunktionen, das Änderungsprotokoll, Patientenanlage und
  Änderungen an Stammdaten gesperrt. Die normalen Rollen legen weiterhin fest,
  wer eine freigegebene Akte dokumentieren, Termine pflegen, Dokumente lesen
  oder eine Datei ausgeben darf. Eine Freigabe allein verleiht keine Exportrechte.
- Die Beschränkung gilt für eine ganze Person einschließlich der bisherigen
  Akte im Rahmen der Rollen. Eine Einschränkung auf einzelne Sitzungen,
  Standorte oder bestimmte Zeitabschnitte der Aktenhistorie ist darin noch
  nicht enthalten. Die Freigabe ist mit einem namentlichen Teamkonto verknüpft.
  Die Zuordnung als Behandlungsperson im Kalender allein erteilt keine Freigabe.
- Jeder Wechsel des Modus, jede Erteilung und jeder Entzug beendet die
  lokalen Sitzungen der betroffenen Person und wird protokolliert. Die
  nächste Anmeldung endet spätestens beim frühesten Freigabeende. Bestehen
  weitere Freigaben, ist dann eine erneute Anmeldung erforderlich. Bei einem
  künftig beginnenden Zeitraum die Liste nach Beginn aktualisieren.

## Technische Durchsetzung und Grenzen

Die API bestimmt die erlaubten Kennungen bei jeder Anfrage aus PostgreSQL
anhand der Serverzeit. Abgelaufene oder entzogene Freigaben liefern keine
Treffer. Ein nicht freigegebener Patient wird beim Direktzugriff wie eine
fehlende Person behandelt. Die Einschränkung gilt auch für Zähler, Kalender,
Aufgaben und den Export. Eine widerrufene Sitzung führt zu HTTP 401.

Aktive Vertretungstabs prüfen die Sitzung zusätzlich alle fünf Sekunden.
Nach dem Wechsel in den Hintergrund bleibt die Ansicht bis zur Prüfung
beim Zurückkehren verborgen. Beim Entzug endet der Serverzugriff sofort
für neue Anfragen. Bereits übertragene Inhalte können bis zur nächsten
erfolgreichen Prüfung oder Sperre angezeigt werden. Die Prüfung der
Vertretung sperrt auch bei einem Verbindungsfehler. Für zuvor praxisweit
angemeldete Konten gilt bis zum Sitzungsende das normale Prüfintervall
von 60 Sekunden. Eine manuelle Arbeitsplatzsperre, ein kontrollierter
Benutzerwechsel und die Sicherung heruntergeladener Dateien bleiben nötig.
Bereits exportierte Dateien werden durch den Entzug nicht zurückgeholt.

| Methode und Pfad unter `/api/v1` | Funktion |
| --- | --- |
| `POST /users` mit `coverageOnly: true` | Konto von Beginn an beschränken. Die allgemeine PATCH-Route akzeptiert diesen Parameter nicht. |
| `GET /coverage/:userId` | Modus, aktuelle, geplante, abgelaufene und entzogene Freigaben der Person einsehen. |
| `PUT /coverage/:userId` | Mit `{"coverageOnly":true}` beschränken. Mit `false` separat zurück in den praxisweiten Modus wechseln. |
| `POST /coverage/:userId/grants` | Eine Freigabe mit `patientId`, `startsAt` und `endsAt` anlegen. Zeitstempel im ISO-Format einschließlich Zeitzone senden. |
| `DELETE /coverage/:userId/grants/:id` | Freigabe entziehen, den Historieneintrag erhalten. |

## Abnahme mit zwei Arbeitsplätzen

| Handlung | Erwartetes Ergebnis |
| --- | --- |
| Eine Testperson für jetzt, die zweite erst ab morgen freigeben. | Nur die erste ist über Suche, Befehlspalette, Kalender, Aufgaben und direkte API sichtbar. |
| Vorhandene Akten, Modulformulare und Dateien öffnen. Ein Profil ohne, ein weiteres mit Exportrecht prüfen. | Der Zugriff ist auf die tatsächlich freigegebene Person und die erlaubten Funktionen begrenzt. |
| Die Praxisleitung entzieht bei geöffnetem Entwurf die gültige Freigabe. | Neue Anfragen der alten Sitzung scheitern. Die Ansicht sperrt. Die nächste Anmeldung zeigt keine betroffene Person oder Aufgabe. |
| Entzug durch natürliches Ende ersetzen. Eine weitere Freigabe bleibt gültig. | Die Sitzung sperrt zum frühesten Ende. Nach erneuter Anmeldung ist nur die verbleibende Freigabe sichtbar. |
| Über das Profil den Benutzer wechseln und die alte Sitzung in einem zweiten Tab prüfen. | Die vorherige Ansicht schließt. Ein alter Tab kann nicht unter der neuen Anmeldung speichern. |

Die [PostgreSQL-Integrationstests](../server/coverage.test.ts) prüfen
die Berechtigungen und Zugriffsgrenzen. Die [Tests der Browserlogik](../web/session.test.ts)
prüfen Fristen, Benutzerwechsel, Entzug und Hintergrundtabs mit simulierter Zeit.
Die [Browserprobe](../scripts/coverage-browser.mjs) prüft den manuellen
Entzug und den zeitgesteuerten Ablauf bei geöffneter Akte.
Die praktische Abnahme an den tatsächlichen Geräten der Pilotpraxis bleibt separat.
