# Übungsplan und Sprachsteuerung in einer Behandlungsserie

Laborablauf mit synthetischen Daten für die [Standortprobe](standortprobe.md). Voraussetzung sind eine aktive Physiotherapie mit Serien, eine ausgewählte Akte und die vollständigen Leserechte für Kalender, Akte und alle Serienformulare. Die beiden Bereiche lassen sich über `OPENHEALTH_DISABLED_FEATURES` mit `exercises` und `voice` unabhängig abschalten. Der Terminzutritt über `portal` ist davon getrennt.

## Freigabe und Rückfragen

1. In Majas Akte **Physiotherapie** öffnen. **Verordnung Nord** wählen, eine Sitzung dokumentieren und unter **Übungsplan** den Testtext „Plan A · Testkarte“ speichern. Dieser Schritt legt nur den Akteneintrag an.
2. Unter **Planfreigabe und Rückfragen** die neueste Fassung prüfen. Person, Verordnung, Übungen und Häufigkeit abgleichen. Das Enddatum darf zwischen heute und 90 Tagen in der Zukunft liegen. Für Papier genügt die normale Freigabe. Für die Portalprobe zusätzlich **Zusätzlich im Übungsportal freigeben** wählen. Prüfhaken setzen und freigeben.
3. Der einmal eingeblendete persönliche Code verschwindet nach zwei Minuten. Er gehört weder in eine URL noch in einen Aktenvermerk. Bei Verlust die Freigabe zurückziehen und neu prüfen. Über **Aktuellen Plan drucken** wird vor der Ausgabe erneut der Server gefragt. Das Blatt enthält Fassung, Datum und Übungsangaben. Gedrucktes Papier lässt sich später nicht zurückholen.
4. In einem getrennten Browser `/uebungen/` auf demselben Laborserver öffnen und den Code eingeben. Kein Praxiskonto verwenden. Die Ansicht zeigt die zu diesem Code gehörende Fassung und Portalnachrichten. Sie schließt fünf Minuten nach dem letzten Abruf oder über **Zugang schließen**.
5. Plan B in der Praxis speichern. Bis zur bewussten Freigabe von B bleibt A aktuell. Anschließend scheitert der Druck von A auch aus einem alten Fenster. Eine verspätete Frage zu A bleibt bei A. Der frühere Code zeigt beim nächsten Abruf den Hinweis auf die Ersetzung und den Austausch zu A. B benötigt eine eigene Freigabe.
6. Das Team aktualisiert **Planfreigabe und Rückfragen** und antwortet direkt unter der betreffenden Nachricht. Eine neutrale Aufgabe der freigebenden Fachkraft verweist auf den Handlungsbedarf. Die Antwort schließt diese Aufgabe. Für telefonische Mitteilungen **Telefonische Rückmeldung** unter der richtigen Fassung wählen. Telefonische Mitteilungen und Antworten bleiben intern. Keine Nachricht verändert eine Übung oder erhöht die Sitzungszahl.

**Zugriffsgrenzen** Freigabe, Druck, Rücknahme und Antworten setzen Schreibrechte auf Akte und Plan voraus. Eine befristete Vertretung kann keinen neuen dauerhaften Zugang erzeugen. Das Portal prüft den Code, die konkrete Freigabe, ihre Frist, das aktive Modul und den aktuellen Zugriff der freigebenden Fachkraft bei jedem Abruf. Bei Rücknahme, nach einem Nachtrag zum Plan und während einer laufenden oder pausierten Pilotphase bleibt der öffentliche Zugang gesperrt. Neue Inhalte brauchen einen neuen Plan. Nach dem Ablauf einer Freigabe lebt kein älterer Plan wieder auf.

**Grenzen der Probe** Jeder Inhaber des Codes kann den betreffenden Austausch lesen und Mitteilungen abgeben. Der Code ist kein Identitätsnachweis. Ein Portalereignis wird im Protokoll der ausstellenden Fachkraft zugeordnet, die Aktion kennzeichnet den externen Zugang. Bis zu 100 Mitteilungen pro Freigabe sind vorgesehen. Bereits angezeigte Inhalte können bis zum Schließen oder erneuten Abruf sichtbar bleiben. Die Laborprobe umfasst weder Versand noch öffentlichen Internetbetrieb. Persönliche Übergabe, Erreichbarkeit, verlorene Codes und der Umgang mit späten Nachrichten müssen mit einer Praxis erprobt werden.

## Sprache und Tastatur

Unter **Sprachsteuerung und persönliche Aufgaben** eine konkrete Sitzung wählen. Die Befehle lassen sich tippen. Mit dem Recht für lokale KI und konfiguriertem [Sprachdienst](ai.md) kann eine WAV-Datei bis 10 MB in ein leeres Eingabefeld transkribiert werden. Das Transkript vor der Vorschau prüfen und gegebenenfalls korrigieren. Bei Ausfall des Dienstes weiter per Tastatur arbeiten.

Für ein direktes Diktat im unterstützten Browser ein leeres Eingabefeld verwenden. Der Browser muss die Adresse als sicheren Kontext erkennen, etwa über HTTPS oder auf dem lokalen Testrechner über localhost.

1. **Diktat aufnehmen** wählen und die Mikrofonfreigabe im Browser prüfen. Erst bei **Mikrofon aktiv** sprechen. Bei fehlender Freigabe bleiben WAV-Datei und Tastatur verfügbar.
2. **Stoppen** beendet die Aufnahme. Nach spätestens 60 Sekunden stoppt sie automatisch. **Aufnahme verwerfen** löscht die flüchtigen Audiodaten. Auch bei Aktenwechsel, Schließen des Sprachbereichs, Tabwechsel oder Arbeitsplatzsperre wird die Aufnahme verworfen. Ein verspätet freigegebenes Mikrofon wird sofort wieder geschlossen.
3. Erst **Lokal transkribieren** sendet die Aufnahme als WAV an den Praxisserver und dessen konfigurierten lokalen Whisper-Dienst. Die App verwendet keine Sprachdienste des Browsers und legt keine Audiodatei auf dem Gerät ab. **Transkription abbrechen** bricht die Browseranfrage ab und verwirft die Antwort. Bereits übermittelte Daten können noch lokal verarbeitet werden.

| Eingabe | Bestätigtes Ergebnis |
| --- | --- |
| `Plan anzeigen` | Die derzeit freigegebene Fassung der ausgewählten Serie wird erneut geprüft und angezeigt. |
| `Nachtrag Rückfrage besprochen` | Ein einzelner Nachtrag zur gewählten Sitzung erscheint im regulären Aktenverlauf. |
| `Aufgabe Rückruf vormerken` | Eine persönliche Aufgabe für heute erscheint in der Aufgabenliste. Der verschlüsselte Text steht für das zuständige Konto im Sprachbereich der Serie. |

**Befehl prüfen** zeigt Person, Ziel und Inhalt. Ein neuer Vorschlag ersetzt den vorigen in derselben Anmeldung. Verwerfen, Schließen des Bereichs, Aktenwechsel oder zwei Minuten Wartezeit verwerfen die offene Vorschau. Die Bestätigung prüft erneut die Sitzung, Serienzuordnung, Rechte und Änderungen am Ziel. Nachtrag und Aufgabe benötigen Schreibrechte auf Sitzung und Akte. Ein Entzug der Vertretung beendet die bisherige Anmeldung. Bei ungeklärtem Verbindungsabbruch zuerst Verlauf und Aufgaben prüfen.

## Reproduzieren

Eine separate PostgreSQL-Testinstanz über `TEST_DATABASE_URL` bereitstellen. Die Proben verwenden jeweils ein eigenes Schema. Der Browsertest setzt den gebauten Client und die im Projekt verwendete Playwright-Umgebung voraus.

```sh
node --import tsx --test server/exercises.test.ts
node --import tsx --test scripts/exercises-browser.mjs
```

Die Browserprobe erzeugt den Mikrofoneingang synthetisch und prüft die WAV-Daten am simulierten lokalen Sprachdienst. Sie prüft auch den Abbruch bei Aktenwechsel und Arbeitsplatzsperre sowie das Drucklayout. Physische Mikrofone, Erkennungsqualität, Drucker und Betrieb über externe Netze sind nicht erprobt.
