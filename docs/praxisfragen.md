# Eine Frage an die Praxis übergeben

**7.0 Alpha · Ausschließlich für erfundene Daten.** Diese Probe verbindet OpenHealth Home mit zwei getrennten Testpraxen. Eine Einladung gilt für eine Frage zu genau einem Termin. Für weitere Fragen entscheidet die Person jeweils neu, was sie weitergeben möchte.

## Versuch mit Maja Testfall

1. **Einladen.** In der neuen Praxis die Akte von Maja Testfall, geboren am 05.06.1996, öffnen. Einen offenen Behandlungstermin für morgen anlegen. Unter **Terminfragen → Einladung ausstellen** den Termin auswählen, Person und Übergabeweg prüfen und bestätigen. **Einladung laden** speichert `Einladung.json`. Den einmal sichtbaren Termincode getrennt übergeben. Er gehört ausschließlich in Home. Der Code lässt sich in der Akte später nicht erneut anzeigen. Bei Verlust oder unklarer Ausgabe den Stand aktualisieren, die Einladung widerrufen und neu ausstellen.
2. **Privat vorbereiten.** In Home für Montag, Dienstag, Donnerstag und Samstag „Geübt“ eintragen. Mittwoch ist eine Pause, Freitag und Sonntag bleiben leer. Unter **Gespräch** die Frage „Wie kann ich meine Übungen besser in den Arbeitstag integrieren?“ und zwei weitere Fragen anlegen. Nur die erste Frage auswählen. Die Einladung und den Code in Home prüfen, Praxis und Uhrzeit vergleichen. Bei einem Wechsel der Zielpraxis die Frage neu auswählen. Für diese Probe die Vorschau **Ohne Anlage** bestätigen.
3. **Datei sichern.** `Terminfrage.json` und die aktualisierte verschlüsselte Mappe getrennt sichern. Die Person behält die Mappe. Sie benötigt diesen Stand mit der ursprünglichen Nachricht, um Belege zuzuordnen. Das Speichern der Frage allein bestätigt keinen Eingang.
4. **Übergeben.** In einem getrennten Browserprofil ohne Praxisanmeldung die Patienten-App der neuen Praxis unter `/patienten-app/` öffnen. **Terminfrage übermitteln** wählen, nur `Terminfrage.json` auswählen, Praxis und Einladungskennung mit Home abgleichen und **Frage übermitteln** wählen. Alternativ die Datei persönlich übergeben. Dann liest die Behandlung sie unter **Terminfragen → Frage aus Datei** bei der betreffenden Einladung ein und gibt über **Eingangsbeleg laden** die Datei `Beleg.json` zurück.
5. **Eingang abgleichen.** In Home unter **Gespräch → Meine Terminfragen** den verschlüsselten Beleg öffnen. Erst der geprüfte Beleg bestätigt den Eingang. In der Praxis **Aktualisieren** wählen. In der neuen Praxis ist jetzt genau eine Frage sichtbar. In der früheren Praxis bleibt der Eingang leer. Weder der Tagebucheintrag noch die übrigen Fragen, ein Messwert oder ein lokaler Entwurf dürfen im Eingang erscheinen.
6. **Antwort freigeben.** Die Behandlung wählt **Antwort verfassen**, gibt eine Antwort und gegebenenfalls den besprochenen nächsten Schritt ein, prüft den Empfänger und bestätigt die Freigabe. Die Person legt dieselbe `Terminfrage.json` erneut im Portal vor oder erhält von der Praxis über **Antwort laden** den aktualisierten Beleg. Home zeigt Eingang und Antwort getrennt.
7. **Eigenständig dokumentieren.** Die Behandlung kann jetzt über **Gespräch dokumentieren** eine eigene Notiz schreiben und nach fachlicher Prüfung als Akteneintrag speichern. Die Eingabe beginnt leer. Der Eingang, eine Anlage, die Antwort und der nächste Schritt gelangen nicht automatisch in die Akte. In Home speichert Maja ihren privaten Merksatz, einen selbst festgehaltenen nächsten Schritt und die Markierung „Besprochen“. Die anderen beiden Fragen bleiben offen. Die Akte und der Übungsplan der Praxis bleiben dabei unverändert.

## Abbruch, Fristen und Widerruf

| Situation | Verhalten in der Probe |
| --- | --- |
| Verbindung bricht nach dem Eingang ab | In Home unter **Meine Terminfragen** dieselbe Datei erneut speichern. Beim erneuten Vorlegen erhält die Person den aktuellen Beleg. Es entsteht kein zweiter Eingang. Auch zwei gleichzeitig eintreffende Kopien ergeben eine Frage. |
| Geänderter Text oder neu verschlüsselte Datei nach Eingang | Der Server lehnt die Datei ab. Eine neue Mitteilung benötigt eine eigene Einladung. |
| Termin verschoben, einer anderen Person oder Behandlung zugeordnet, abgesagt oder gelöscht | Der Zugang wird im selben Vorgang widerrufen. Auch das Zurückverschieben stellt ihn nicht wieder her. Eine bloße Statusänderung wie „Abgeschlossen“ erhält den Zugang zur Antwort. |
| Einladung widerrufen | Weitere Übermittlung und Abruf sind gesperrt. Bereits übergebene Dateien bleiben beim Empfänger. Eingegangener Schriftwechsel und bestehende Akteneinträge bleiben in der Praxis erhalten. |
| Praxisname, Stammdaten oder Berechtigungen stimmen nicht mehr | Die Praxis prüft die Zuordnung erneut. Zugang und Antwort sind bei abweichenden Angaben gesperrt. |
| Wiederanlauf aus einer Sicherung | Die bestätigte Wiederherstellung sperrt alle davor ausgestellten Einladungen anhand der Protokollreihenfolge. Für neue Nachrichten wieder einladen. |

Offene Termine sind ab dem heutigen Tag bis einschließlich 21 Tage im Voraus auswählbar. Pro Termin darf höchstens eine aktive Einladung ohne Eingang ausstehen. Der Zugang endet zum Beginn des achten Tages nach dem Termin in der Zeitzone Europe/Berlin. Die Oberfläche zeigt den konkreten Ablaufzeitpunkt. Für die Probe gelten diese Fristen als technische Voreinstellung.

## Welche Daten die Praxis erhält

Die Einladungsdatei enthält den Praxisnamen, Tag, Uhrzeit, Ablauf, eine zufällige Kennung, das Testformat und einen Prüfwert. Termin- und Patientenkennungen der Praxis bleiben auf dem Praxisserver. Der persönliche Code besteht aus 32 zufälligen Bytes in Hexadezimalschreibweise. Er ist in der Einladungsdatei nicht enthalten. Die einladende Praxis verwahrt ihn innerhalb des verschlüsselten Datensatzes. Die Einladungsdatei selbst ist lesbar.

Die Patienten-App übermittelt ausschließlich die verschlüsselte Nachricht mit Format, synthetischer Kennzeichnung, Einladungskennung, Initialisierungsvektor und Chiffretext. Die Praxis entschlüsselt eine Nachrichtenkennung, die Frage mit bis zu 500 Zeichen und höchstens eine ausdrücklich ausgewählte [signierte Kopie](mappen-ausgabe.md). Eine solche Anlage enthält auch Name und Geburtsdatum. Die Praxis prüft Signatur und Personenangaben. Der mitgelieferte Schlüssel allein belegt die Identität des Ausstellers nicht. Den Fingerabdruck über einen getrennten Weg abgleichen und die Aktualität prüfen. Berichtigungen lassen sich nicht einzeln anhängen.

Der verschlüsselte Beleg enthält Nachrichtenkennung und Eingangszeit. Nach Freigabe kommen Antwort, Zeitpunkt und optional der nächste Schritt hinzu. Beide Seiten besitzen den Termincode. Ein Beleg dient der Zuordnung in diesem Test und ist kein unabhängiger Nachweis der Urheberschaft.

## Betrieb und Prüfung

- Die Funktion gehört zur Patienten-App. `OPENHEALTH_DISABLED_FEATURES=patientApp` schaltet die öffentliche und die interne Bedienung ab. Während einer aktiven oder pausierten Pilotsimulation sind beide Zugänge gesperrt.
- Die Praxisansicht erfordert praxisweiten Zugriff mit `core.patients.read`, `core.calendar.read`, `core.records.read` und `core.records.write`. Eingeschränkte Team- und Vertretungszugänge, Empfang und reine Technik haben keinen Zugriff. Vor einem öffentlichen Eingang oder Abruf prüft der Server auch die aktuellen Rechte des ausstellenden Kontos.
- [OpenAPI](../server/openapi-network.json) beschreibt die beiden API-Pfade. `POST /api/v1/patient-app/network` erhält und liefert jeweils ein JSON-Objekt mit genau einem Feld `file`. Das Portal fragt keinen Termincode ab. Ein Abruf benötigt die konkrete verschlüsselte Frage. `GET` und `POST /api/v1/patients/{patientId}/network` setzen eine Praxissitzung voraus. Für die Aktionen `answer`, `note` und `withdraw` verwendet die Oberfläche eine Wiederholungskennung.
- [Das Dateiformat](../shared/home-network.ts) verwendet HKDF mit SHA-256, einen HMAC für die Einladung und AES-GCM mit getrennten Schlüsseln für Frage und Beleg. Die Einladungsdaten sind an die Verschlüsselung gebunden. Beim ersten Eingang speichert die Praxis den SHA-256-Wert des geprüften Umschlags und den verschlüsselten Beleg in derselben Transaktion. Eine gesperrte Datenbankzeile verhindert konkurrierende Doppeleingänge.
- Die Praxis nutzt `extension_records` im bestehenden Bereich `proxy` mit eigener Kennzeichnung `kind=network`. Freigaben für Bezugspersonen bleiben davon getrennt. Das Änderungsprotokoll enthält Ereignisse und Kennungen ohne Nachrichtentexte oder Termincodes. Öffentliche Eingänge sind dem ausstellenden Konto zugeordnet, manuelle Eingänge dem angemeldeten Teammitglied.
- In der geprüften Aktenkopie sind Frage und Antwort getrennt unter Schriftwechsel auswählbar. Die Kopie benennt das Vorliegen einer externen Anlage. Der signierte Originalanhang, technische Umschläge und der Termincode sind dort nicht enthalten. Der vollständige Praxisausstieg enthält auch die Anlage, lässt den Termincode weg. Ein ausdrücklich gespeicherter Akteneintrag wird wie andere Gesprächsnotizen behandelt.

### Automatische Probe

Vorausgesetzt sind die Projektabhängigkeiten, ein eigener PostgreSQL-Testzugang über `TEST_DATABASE_URL` und ein verfügbarer Chromium-Browser für Playwright. Die Tests erzeugen temporäre Schemas und Testserver.

```sh
npm run build
node --import tsx --test server/home-network.test.ts web/retry.test.ts
node --import tsx --test scripts/home-network-browser.mjs
```

Der Browserlauf verwendet eine neue Offline-Mappe und zwei getrennte Testpraxen. Er unterbricht die HTTP-Antwort nach der Speicherung, vergleicht die übertragenen Felder und den entschlüsselten Datenbankinhalt und prüft beide Übergabewege. Das Ergebnis belegt den technischen Testablauf. Ob Testpersonen den Unterschied zwischen privater Mappe, Ausgabe, Eingang und Dokumentation verstehen, ist in einer begleiteten Probe noch zu prüfen.
