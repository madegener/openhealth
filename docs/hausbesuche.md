# Hausbesuche · Labor mit synthetischen Daten

Mit **Hausbesuche** plant die Behandlung ihre eigene Tagesroute für das aktive Physiotherapie-Modul. Die Reihenfolge stammt aus dem Praxiskalender. Es gibt keine Kartenabfrage und keine automatische Routenoptimierung. Die [Standortprobe](standortprobe.md) beschreibt den gemeinsamen Testfall.

## Vor der Abfahrt

1. Einen heutigen Behandlungstermin mit Verordnung für das eigene Konto anlegen. Erforderlich sind Patientenleserecht, Lesen und Schreiben der Akte, Lesen und Verwalten des Kalenders, Lesen aller Physiotherapieformulare und Schreiben von Sitzungen. Für die Wegezeit ist zusätzlich das Planungsrecht der Serie nötig. Vertretungszeitraum und Behandlungsteam bleiben wirksam.
2. Unter **Hausbesuche** den Tag wählen. Im Beispiel dauert der Termin von 10 bis 10.30 Uhr. Mit 15 Minuten Anfahrt und 10 Minuten Rückweg blockiert **Wegezeit reservieren** die Behandlungsperson von 9.45 bis 10.40 Uhr. Das bindet keinen weiteren Raum. Beide Wege müssen am selben Tag liegen und dürfen je höchstens 240 Minuten dauern. Vor einer Verschiebung die Wegezeit freigeben. Eine Absage hebt die Kalendersperre auf.
3. **Diesen Besuch mitnehmen** auswählen. Neben Name, Geburtsdatum, Termin und Wegezeit sind Anschrift, Telefon, Verordnung mit Ziel, letzter Übungsplan und letzter Sitzungsverlauf einzeln wählbar. Nachträge der gewählten Einträge gehören dazu. Vollständige Akten und Dokumentdateien bleiben auf dem Server. Die Auswahl ist für jeden Termin neu zu bestätigen.
4. Über **Tagesausschnitt öffnen** die ausgewählten heutigen Besuche online laden. Das geht nur bei freien Einheiten und reservierter Wegezeit. Die angezeigte Frist vor der Abfahrt prüfen.

## Unterwegs

Die Unterlagen und die noch unbestätigten Eingaben liegen nur im Arbeitsspeicher des geöffneten Tabs. Die Anwendung legt dafür weder eine Browserdatenbank noch einen dauerhaften Offline-Speicher an. Nach einem Netzausfall bleiben ausgewählte Inhalte und die Eingabefelder im Tab verfügbar. Die Offline-Anzeige folgt dem Verbindungsstatus des Browsers. Auch bei einer fehlgeschlagenen Anfrage die Eingaben bis zum erfolgreichen Abgleich im Tab belassen.

**Bis zum ersten Abgleich gehen Eingaben bei Sperre, Hintergrundwechsel, Verlassen der Ansicht, Neuladen oder Schließen verloren.** Die Frist endet spätestens nach 30 Minuten, bei früherem Sitzungsende, Inaktivität oder Vertretungsende entsprechend früher. Eingeschränkte Konten sperren bei fehlgeschlagener regelmäßiger Verbindungsprüfung. Ein offline erfolgter Rechteentzug wird erst bei erneutem Serverkontakt erkennbar. **Tablet sperren** entfernt die Ansicht. Eine fehlende Serverbestätigung der Sperre nach Wiederverbindung nachholen.

## Nach der Rückkehr

- **Entwurf mit Praxisserver abgleichen** überträgt den Entwurf mit der zeitlich begrenzten, an Person, Termin, Konto und Anmeldung gebundenen Prüfkennung. Erst jetzt liegt er verschlüsselt auf dem Praxisserver. Im Kalender und in der Serie ist weiterhin keine Sitzung verbucht. Nach einem Neustart kann dasselbe berechtigte Konto am Besuchstag über **Gespeicherten Entwurf abgleichen** fortsetzen.
- Bei geänderter Serie, Nachträgen, Stammdaten, Wegezeit oder Termin erscheint ein Konflikt. Aktuellen Stand und ursprünglichen Termin prüfen. Falls zulässig, den geänderten Stand ausdrücklich für eine erneute Prüfung übernehmen. Jede weitere Änderung macht die Bestätigung ungültig. Abgesagte und bereits dokumentierte Termine, beendete Serien und fehlende Einheiten sperren die Übernahme. Einen unbrauchbaren Entwurf nach Prüfung verwerfen.
- Identität, aktuellen Stand, Entwurf und Nachweis getrennt bestätigen. **Sitzung verbindlich übernehmen** schreibt die Sitzung über die Regeln des Physiotherapie-Moduls und verknüpft sie mit dem Termin. Ein offener Nachweis bleibt offen. Bei verlorener Antwort dieselbe Bestätigung wiederholen. Die gespeicherte Quittung verhindert eine Doppelbuchung.
- Die Protokollierung enthält die Arbeitsschritte und Kennungen. Kontaktdaten und Entwurfstexte gehören nicht in das Protokoll.

## Betrieb und Probe

Die Laborerweiterung benötigt Schema 16. Vor dem Abschalten offene Entwürfe klären und künftige Wegezeiten im Kalender prüfen. Mit `visits` in `OPENHEALTH_DISABLED_FEATURES` und einem Neustart entfallen Zugang und zusätzliche Wegezeitprüfung. Gespeicherte Einträge bleiben erhalten. Vor erneuter Nutzung zwischenzeitliche Buchungen auf Konflikte prüfen.

Die automatischen Proben setzen eine getrennte PostgreSQL-Testinstanz über `TEST_DATABASE_URL` voraus. Für die Browserprobe den gebauten Client und Playwright bereitstellen. Optional zeigt `VISITS_CLIENT_DIR` auf ein eigenes Build-Verzeichnis.

```sh
node --import tsx --test server/visits.test.ts
node --import tsx --test scripts/visits-browser.mjs
```

Die Probe deckt keinen Neustart im Funkloch, keine Fernlöschung und keine Abnahme eines Praxisgeräts ab. Vor einem realen Einsatz bleiben unter anderem Geräteverwaltung, Schutz vor Bildschirmkopien, Zeitfenster und der Ausfallweg für längere Besuche zu klären.
