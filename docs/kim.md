# eArztbriefe im KIM-Testpostfach

Die [Etappen 12.1 bis 12.6](roadmap-10-20.md#130--kim-und-earztbrief) lassen sich mit erfundenen Daten nachspielen. Die Postfächer verwenden ausschließlich Testadressen unter `kim.test.invalid`. Das Labor bietet weder einen Anschluss an die Telematikinfrastruktur noch eine qualifizierte elektronische Signatur. Es erzeugt keine standardkonformen eArztbriefe für den Versorgungsbetrieb.

## Auf einem Testserver

Das **KIM-Postfach** steht im Testbetrieb mit `SEED_DEMO=true` der unbeschränkten Praxisleitung zur Verfügung. Benötigt werden Leserechte für Stammdaten und Akte sowie Schreibrechte für die Akte und die Exportberechtigung. Während der Pilotsimulation sperrt der Server den Zugriff. Über `OPENHEALTH_DISABLED_FEATURES=kim` lässt sich das Postfach separat abschalten.

1. Im Postfach **Nord** auf **Neuer eArztbrief** klicken. Eine eindeutige Testakte und **Praxis Süd** wählen. Den Musterbericht verwenden oder einen gespeicherten Bericht aus dem aktiven Psychotherapiemodul auswählen. Optional eine Musteranlage oder einen zweiten freigegebenen Bericht ergänzen.
2. **Vorschau prüfen**. Angezeigt werden die Adressen, der Name, das Geburtsdatum, der Brief und die ausgewählte Textanlage. Sitzungsnotizen, private Dokumente und weitere Aktendaten sind keine abrufbaren Quellen. Die Prüfung bestätigen und **Brief freigeben**. Eine geänderte Auswahl braucht eine neue Vorschau. Ändert sich nach der Freigabe der zugrunde liegende Bericht, sperrt der Server die Zustellung der alten Fassung.
3. Im Ausgang **Im Labor zustellen** wählen. Die Empfangskopie bleibt auch bei einem wiederholten Versuch eindeutig. Zum Test einer verspäteten Rückmeldung **Quittung abgleichen** zunächst auslassen.
4. Zum Postfach **Süd** wechseln. Den Brief, seine Herkunft und die Zuordnung prüfen. Bei unsicherer Identität bleibt die Ablage gesperrt. **In Akte übernehmen** dokumentiert Herkunft und Nachrichtenkennung in der Akte. Dort zeigt **Briefe aus dem KIM-Postfach** den berechtigten Personen die bestätigten Briefe mit Anlagen. Nord und Süd nutzen bei dieser Variante dieselben lokalen Testakten.
5. Mit **Antworten** einen fiktiven Text verfassen, prüfen, freigeben und zustellen. In Nord lassen sich die fachliche Antwort und die technische Quittung getrennt prüfen. Der Bezug ergibt sich aus der ursprünglichen Nachrichtenkennung und ihrem Inhaltsabgleich. Auch bei gleichem Betreff sind die Antworten unterscheidbar.

## Auf zwei getrennten Testservern

Die Server können verschlüsselte Dateien im OpenHealth-Testformat `.ohkim` austauschen. Jeder Server verwendet eine eigene Datenbank, seinen eigenen Datenschlüssel und eine eigene lokale Testakte mit denselben erfundenen Personalien.

- Auf dem ersten Testserver `OPENHEALTH_KIM_LAB_MAILBOX=nord` setzen, auf dem zweiten `OPENHEALTH_KIM_LAB_MAILBOX=sued`. Eine dritte Laboradresse heißt `west`.
- Auf beiden Servern ausschließlich für diesen Versuch denselben zufälligen Testschlüssel in `OPENHEALTH_KIM_LAB_KEY` hinterlegen. Er besteht aus 32 zufälligen Bytes in Hexadezimalschreibweise. Die Testdatei und der Schlüssel bleiben getrennt. Keine Zugangsdaten, Anwendungs- oder Datenbankschlüssel wiederverwenden.
- Beide Server mit den Einstellungen starten. Einseitig gesetzte Variablen sperren den Austausch. Ohne beide Variablen erscheinen wieder die rein lokalen Postfächer. Die beiden Betriebsarten halten Nachrichten und Freigaben getrennt.
- In Nord **Briefdatei speichern** und in Süd **Testdatei einlesen** wählen. Die Gegenstelle kann die **Technische Quittung speichern** und nach dem Aktenabgleich unabhängig davon eine Antwort erstellen. Beide Dateien wieder in Nord einlesen. Nur die importierte Quittung bestätigt den technischen Eingang.

Das Prüfsiegel der Testdatei sichert den Inhalt mit dem gemeinsamen Laborschlüssel. Wer den Schlüssel besitzt, kann Testdateien für beide Seiten erstellen. Es fehlt ein unabhängiger Nachweis der Absenderidentität. Eine beschädigte Datei oder ein falsches Ziel führen zur Ablehnung. Ein abweichender Inhalt mit bereits bekannter Nachrichtenkennung markiert einen Konflikt. Die ursprüngliche Fassung bleibt erhalten und die weitere Ablage gesperrt.

## Nachweise und Grenzen

`node --import tsx --test server/kim.test.ts` prüft mit gesetztem `TEST_DATABASE_URL` die Endpunkte in getrennten PostgreSQL-Testschemata. Der Test umfasst unter anderem die Wiederaufnahme nach Serverneustart, konkurrierende Zustellung, zwei Personen namens Sam Winter, eine veränderte gleichnamige Anlage und zwei Antworten in umgekehrter Reihenfolge. Die [Implementierung](../server/kim.ts) speichert die Korrespondenz verschlüsselt in `extension_records`. Bei einem vollständigen Praxisausstieg enthält das Archiv die lesbare Korrespondenz. Die Testschlüssel und die sitzungsgebundene Freigabekennung gehören nicht zum Nachrichtenbestand.

Für die externe Erprobung bleiben der Anschluss an einen KIM-Dienst in der TI-Testumgebung, ein echtes Verzeichnis, interoperable Nachrichtenformate, die Signaturprüfung und der Nachweis mit einem unabhängigen Partner offen.
