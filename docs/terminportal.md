# Terminportal

Lokale Laborprobe mit erfundenen Angaben · [Kalender](kalender.md) · [Standortprobe](standortprobe.md) · [Physiotherapie](physiotherapie.md)

Die Praxis gibt einzelne Zeiten für Anfragen frei. Erst eine bestätigte
Zuordnung am Empfang erzeugt einen Kalendereintrag. Ein Anruf und eine
Online-Anfrage können denselben Platz betreffen. Beide bleiben bis zur
Entscheidung sichtbar. Der [Terminabgleich mit Home](terminabgleich.md)
erweitert den Ablauf um einen bestätigten Zeitwunsch und die gemeinsame
Abstimmung einer Umbuchung.

## Mit zwei getrennten Browserprofilen testen

1. Im Praxisprofil als Empfang **Terminportal → Zeitfenster freigeben**
   öffnen. Einen künftigen Termin im Zeitraum bis 180 Tage ab heute wählen.
   Behandlungsperson, Terminart und Raum angeben. Bei eingerichteter
   Standortplanung den Raum am passenden Standort wählen.
   Über **Jetzt freigeben** veröffentlichen. Für einen Gegenvorschlag
   gleich ein zweites Zeitfenster vorbereiten.
2. In einem getrennten Browserprofil ohne Praxisanmeldung am selben
   lokalen Server den Pfad `/terminportal/` öffnen. Diese Ansicht zeigt
   Datum und Uhrzeit der freien Angebote. Raum, Team und Akten bleiben
   intern. Eine Zeit wählen, Vor- und Nachname, Geburtsdatum und
   Rückrufnummer einer Testperson angeben. Keine Behandlungsdaten eintragen.
3. **Anfrage senden** wählen, den vollständigen geheimen Abrufbeleg
   sicher aufbewahren und die Ansicht schließen. Der 48-stellige Code
   ist der Zugang zum Anfragestand. Er wird in der Oberfläche nicht als
   Link, Browser-Speichereintrag oder Teil der Adresse abgelegt. Die
   Anwendung speichert nur einen Prüfwert. Wer den Code kennt, kann
   auch auf einen Gegenvorschlag antworten, einer Umbuchung zustimmen
   oder den Stand als Datei speichern.
4. Am Empfang unter **Telefonanfrage** denselben Termin für eine zweite
   Testperson erfassen. Den Beleg bei Bedarf nur der anrufenden Person
   mitteilen. Die Praxis kann die weitere Abstimmung auch vollständig
   telefonisch durchführen.
5. Über **Anfragen aktualisieren** beide Vorgänge laden. **Anfrage prüfen**
   für die erste Person öffnen. Vor- und Nachname sowie Geburtsdatum
   müssen zur ausgewählten Akte passen. Die Identität anhand des Rückrufs
   und der Akte persönlich klären. Bei Mehrdeutigkeit die Zuordnung offen
   lassen. Fehlende Stammdaten zuerst in der Patientenverwaltung anlegen.
6. Bei Bedarf unter **Serienbindung** ein passendes aktives Fachmodul und
   die offene Verordnung auswählen. Für die Standortprobe die sechs
   Einheiten der Serie A wählen. Die Identitätsprüfung bestätigen und
   **Verbindlich buchen** wählen. Die zweite Anfrage bleibt mit dem
   Hinweis **Platz nicht mehr frei** sichtbar.
7. Im öffentlichen Profil **Anfrage abrufen** und den Beleg der ersten
   Person eingeben. Die Bestätigung bleibt auch nach Schließen des
   Browsers abrufbar. Eine direkte Änderung im Kalender erfordert Rücksprache mit
   der Praxis. Nach Absage, Löschung oder Wechsel der zugeordneten Person
   verliert die bisherige Bestätigung ihre Gültigkeit. Ein fremder
   oder neuer Termin wird nicht angezeigt.

## Anderen Termin anbieten

Unter **Anfrage prüfen → Gegenvorschlag** ein weiteres freigegebenes
Zeitfenster auswählen und den Vorschlag hinterlegen. Die empfangende
Person kann mit ihrem Beleg zustimmen oder ablehnen. Bei einer
Telefonanfrage darf der Empfang die Antwort auch direkt erfassen.
Nach Zustimmung die Zuordnung erneut prüfen und die Buchung ausdrücklich
bestätigen. Eine Ablehnung durch die Praxis beendet nur diese Anfrage.
Ein Vorschlag versendet keine Nachrichten und hält keinen Platz frei.

Für die Buchung prüft die Anwendung erneut die Fassung der Anfrage,
die freigegebene Zeit, die Aktenzuordnung und gegebenenfalls die Serie.
Der Kalender prüft Belegung, Abwesenheiten, aktivierte Öffnungszeiten,
Standortwechsel und Wegezeiten für Hausbesuche. Buchung und Entscheidung
werden gemeinsam gespeichert. Bei einem Konflikt die Ansicht neu laden.
Unter **Freigaben → Freigabe beenden** lässt sich ein noch offenes
Angebot zurückziehen. Bestehende Anfragen bleiben zur Klärung sichtbar.

## Grenzen und Ausfallweg

Der Beleg gilt bis 14 Tage nach dem zuletzt angefragten oder angebotenen
Termin. Die öffentliche Ergebnisansicht schließt nach fünf Minuten.
Bei einem verlorenen Beleg oder unklarer Übertragung telefonisch
nachfragen und vor einer neuen Anfrage den vorhandenen Stand prüfen.
Die Frist für den Abruf ist keine automatische Löschung. Die verschlüsselten
Datensätze gehören zum lokalen Bestand. Ein entschlüsselter Gesamtausstieg
kann Kontaktangaben enthalten und erfordert entsprechenden Schutz.

Während einer aktiven oder pausierten [Pilotsimulation](pilotbetrieb.md)
sperrt der Server alle öffentlichen Portalwege mit HTTP 423.
Das gilt für freie Zeiten, neue und wiederholte Anfragen, Wunschzeiträume,
den Abruf mit Beleg, Antworten, Umbuchungen und Termindateien. Auch Abrufe,
die auf den Abschluss eines gleichzeitigen Pilotstarts warten, erhalten
keine Daten. Nach Abschluss der Simulation lässt sich der unveränderte
Stand mit einem noch gültigen Beleg erneut abrufen.

Für den Labortest `portal` in `OPENHEALTH_DISABLED_FEATURES` aufnehmen
und den Server mit geänderter Konfiguration starten. Die öffentliche API
und der Arbeitsbereich stehen dann nicht zur Verfügung. Am Telefon
weiter über den [Kalender](kalender.md) planen. Frühere Buchungen bleiben
bestehen. Nach dem Einschalten die offenen Anfragen erneut prüfen.

Diese Probe richtet keinen Internetzugang, Nachrichtenversand oder
externen Buchungsdienst ein. Sie ist keine Freigabe für echte
Patientendaten oder einen öffentlich erreichbaren Praxisserver.

## Schnittstellen

Alle Pfade beginnen mit `/api/v1`. Der öffentliche Bereich nimmt keine
Praxisanmeldung an. Der Empfang benötigt uneingeschränkten Patientenzugriff,
Kalenderlese- und Kalenderverwaltungsrecht. Bei einer Serienbuchung gilt
zusätzlich das Planungsrecht des Moduls.

| Anfrage | Wirkung |
| --- | --- |
| `GET /portal/slots` | Freie, einzeln veröffentlichte Zeitfenster lesen. |
| `POST /portal/requests` | `slotId`, `contact` und vor dem Senden erzeugten zufälligen `code` mit 24 Bytes in Hex übergeben. Derselbe Beleg mit identischen Eingaben erzeugt keine zweite Anfrage. |
| `POST /portal/status`, `POST /portal/respond` | Stand mit `code` lesen oder mit zusätzlicher `revision` und `accept` auf einen Gegenvorschlag antworten. |
| `POST /portal/wishes` | Bestätigten Zeitraum mit Kontakt und Abrufbeleg anfragen. |
| `POST /portal/move`, `POST /portal/appointment` | Zur Umbuchung antworten oder eine einzelne Termindatei für Home abrufen. |
| `GET /portal-staff` | Freigaben, offene Anfragen und Konflikte prüfen. |
| `POST /portal-staff/slots`, `POST /portal-staff/slots/:id/close` | Freigabe anlegen oder zurücknehmen. |
| `POST /portal-staff/phone` | Telefonische Anfrage mit denselben Eingaben wie im Portal aufnehmen. |
| `POST /portal-staff/requests/:id/{accept,counter,respond,decline}` | Mit aktueller Revision buchen, andere Zeit vorschlagen, telefonische Antwort erfassen oder ablehnen. |
| `GET /portal-staff/bookings`, `POST /portal-staff/requests/:id/move` | Umbuchbare Termine sehen, Änderungen vorschlagen, die telefonische Antwort erfassen, zurückziehen oder abschließen. |

[API-Probe](../server/portal.test.ts) · [Browserprobe](../scripts/portal-browser.mjs)
