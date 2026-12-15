# Sechs Einheiten an zwei Standorten

**OpenHealth 3.0.0-alpha.1 · Schema 16 · Automatisierter Labordurchlauf mit erfundenen Daten**

Die [API-Probe](../server/standortprobe.test.ts) verwendet zwei getrennte Testbestände je Durchlauf. Sie wiederholt den Fall einmal mit Portal und Sprachvorschau sowie einmal mit Telefon, Druckfreigabe und getipptem Nachtrag. Im zweiten Durchlauf bleiben die öffentliche Terminanfrage und der Sprachbefehl serverseitig gesperrt. Die Praxis gibt die Frage zum ausgedruckten Plan selbst ein. Eine Simulation der Eingaben liefert keine Aussage über die Bearbeitungszeit in einer Praxis.

[Etappen 2.1 bis 2.6](../ROADMAP.md#vorschlag-ab-21) · [Zielbild 3.0](../ROADMAP.md#zielbild-30) · [Bestehende Übung mit einem Standort](praxisablauf.md)

Maja Testfall beginnt eine Physiotherapieserie am Standort Nord. Der zweite Termin fällt aus. Süd kann eine Vertretung anbieten. Später kommt eine Rückfrage zu einem inzwischen geänderten Übungsplan. Am letzten Tag möchte die zuweisende Praxis den Abschlussbericht erhalten.

## Versuchsaufbau

- **Eine Praxis mit Nord und Süd.** Für den ersten Versuch arbeiten beide Standorte mit einem gemeinsamen Praxisserver und getrennten Raumkalendern. Eine eigene Datenbank je Filiale mit nachträglicher Zusammenführung ist eine spätere Architekturentscheidung. Die [bestehenden Standorte und Raumvorschläge](workspace.md) bilden den Ausgangspunkt.
- **Ein Fall und zwei Kontrollen.** In Majas Testakte erhält Serie A sechs Einheiten. Serie B hat drei verordnete Einheiten und bleibt unberührt. Für eine zweite Person mit gleichem Namen und anderem Geburtsdatum besteht keine Vertretungsfreigabe.
- **Getrennte Rollen.** Zwei Empfangskonten, die reguläre Behandlung, die Praxisleitung und eine [befristete Vertretung](vertretung.md) verwenden eigene Anmeldungen. Die Vertretung startet ohne Aktenzugriff.
- **Eigenständige Gegenstelle.** Eine zweite, unabhängige Testpraxis wird lokal simuliert. Sie erhält kein Konto am ersten Praxisserver. Alle Anfragen, Bestätigungen, Rückmeldungen und Berichte bleiben im abgeschotteten Testaufbau.

## Der Fall

| Stand von A | Was das Team ausprobiert | Erwartetes Ergebnis |
| --- | --- | --- |
| **0 von 6** | Eine Anfrage aus dem Portal und ein Anruf betreffen denselben ersten Termin. Der Empfang bestätigt Majas Anfrage. Die Bestätigung geht im Test verloren und wird erneut abgerufen. Anschließend die fünf Folgetermine planen. | Sechs ursprüngliche Termine, davon genau einer im umkämpften Zeitfenster. Die konkurrierende Anfrage bleibt zur Klärung sichtbar. |
| **1 von 6** | Nord dokumentiert die erste Sitzung und gibt Übungsplan A frei. Termin zwei wird abgesagt. Beide Empfangskonten versuchen gleichzeitig, dieselbe Absage durch einen Termin in Süd zu ersetzen. | Genau ein verknüpfter Ersatztermin entsteht. Die Absage bleibt nachvollziehbar. Der Einheitenzähler bleibt bei eins. Die Buchung allein öffnet der Vertretung keine Akte. |
| **2 von 6** | Die Leitung gibt Majas Akte befristet frei. Die Vertretung in Süd dokumentiert die Ersatzsitzung. Sie diktiert einen Nachtrag und verlässt vor der Bestätigung die Akte. Danach öffnet sie die Sitzung erneut und erfasst den Nachtrag bewusst ein zweites Mal. Anschließend endet die Freigabe. | Beim Verlassen der Akte verfällt die offene Sprachaktion. Genau ein bestätigter Nachtrag gehört zur Ersatzsitzung. Die namensgleiche Kontrollperson bleibt gesperrt. Nach Entzug verweigert der Server auch Anfragen aus dem bereits geöffneten Tab. |
| **3 von 6** | Beim Hausbesuch unterbricht das Team die Verbindung zum Praxisserver. Die Behandlung hält die Sitzung als Entwurf fest. Nach der Rückkehr wird die Verbindung während der Übernahme erneut getrennt. | Das Gerät kennzeichnet den unbestätigten Stand. Nach erneutem Abgleich zählt die Sitzung genau einmal. Eine zwischenzeitliche Änderung erscheint zur Klärung. |
| **4 von 6** | Die reguläre Fachkraft dokumentiert die vierte Sitzung in Süd und ersetzt Übungsplan A durch B. Nord versucht aus einem früher geöffneten Fenster, A als aktuellen Plan zu drucken. Maja sendet noch eine Frage zu A. | Nord erkennt den Wechsel vor dem Ausdruck. Die Frage erreicht das zuständige Team mit Bezug zu A. Der aktuelle Plan ist B. Die Rückfrage zählt nicht als weitere Sitzung. |
| **5 von 6** | Nord beantwortet die Frage, dokumentiert die fünfte Sitzung und einen Zwischenbefund. Die Leitung versucht, dieselbe Fachkraft zeitgleich in Süd zu buchen. | Das Team sieht die beantwortete Rückfrage samt Planfassung. Die Doppelbuchung wird abgewiesen. Die vereinbarte Wegezeit fließt in den nächsten Terminvorschlag ein. |
| **6 von 6** | Nord dokumentiert die letzte Sitzung, prüft die Nachweise und schließt die Serie ab. Das Team wählt den Abschlussbericht für die simulierte Gegenstelle aus. Eine Lieferung wird zweimal eingelesen, danach folgt eine Berichtigung. | Genau sechs bestätigte Sitzungen. Die Gegenstelle erkennt die Wiederholung und ordnet die Berichtigung dem ursprünglichen Bericht zu. Fremde Dokumente, interne Notizen und Übungsentwürfe fehlen in der Ausgabe. |

## So lässt sich der Versuch wiederholen

Die [Testumgebung](vergleichsmessung.md) erfordert eine getrennte PostgreSQL-Testinstanz und für die Oberflächenproben einen aktuellen Build mit Playwright. Die API-Probe benötigt `TEST_DATABASE_URL` und legt eigene, vorübergehende Datenbankschemata an. Sie verwendet synthetische Anmeldungen, keinen Zugang zur laufenden Demo.

```sh
npm run build
node --import tsx --test server/standortprobe.test.ts
node --import tsx --test --test-concurrency=2 scripts/portal-browser.mjs scripts/exercises-browser.mjs scripts/visits-browser.mjs scripts/sites-browser.mjs scripts/handover-browser.mjs
```

| Schritt | Anleitung | Was die zusätzlichen Proben abdecken |
| --- | --- | --- |
| 2.1 | [Terminportal](terminportal.md) | Zwei Browserprofile, Gegenangebot, Identitätsprüfung und verlorene Bestätigung |
| 2.2 und 2.3 | [Übungsplan und Sprache](uebungen.md) | Mobilansicht, Rücknahme, Drucklayout, lokaler Testdienst und Verwerfen einer offenen Aktion |
| 2.4 | [Hausbesuch](hausbesuche.md) | Netzunterbrechung im Browser, Antwortverlust nach Übernahme, Konflikt, Sperre und abgelaufene Berechtigung |
| 2.5 | [Standorte](standorte.md) | Süd versucht offline zu buchen. Nord belegt den Platz. Nach Wiederverbindung wird die alte Eingabe abgewiesen. Der neue Vorschlag berücksichtigt die Wegezeit. |
| 2.6 | [Berichtsübergabe](berichtsuebergabe.md) | Datei herunterladen und mit dem separat ausgegebenen Code öffnen. Eingang, Rückfrage, Antwort und Berichtigung zwischen zwei Testbeständen prüfen |

Beide Wege prüfen sechs bestätigte Sitzungen, eine erhaltene Absage, genau einen Ersatztermin und eine unberührte Kontrollserie. Die Gegenstelle benötigt kein Konto beim Absender. Die Aktenkopie wird getrennt von der gezielten Berichtsausgabe erstellt. Die Browserproben prüfen einzelne Bedienwege. Ein realer Ausfall beider Standorte oder eine externe Übermittlung wird damit nicht nachgewiesen.

## Beide Wege nach einer Sicherung vergleichen

Mit den [lokalen PostgreSQL-Werkzeugen](praxisprofile.md#profilübernahme-und-wiederherstellung-im-labor)
führt `npm run test:site-recovery` die beiden Varianten nochmals aus.
Jede Variante startet zwei eigene PostgreSQL-Instanzen über private lokale
Sockets. Der Test sichert nur das Schema der Praxis mit Nord und Süd, stellt
es in der zweiten Instanz wieder her und führt den Abgleich nach einer
Wiederherstellung aus. Frühere Sitzungen müssen ungültig sein. Er vergleicht
Praxiseinstellungen, Termine, Erweiterungsdaten, Nachträge, Moduleinträge,
Aufgaben, Stammdaten und Vertretungen vor und nach dem Wiederanlauf
über den entschlüsselten Datenstrom des Gesamtausstiegs. Die Gegenstelle
bleibt außerhalb dieser Sicherung. Die vollständige [Compose-Probe mit
Keycloak](freigabe.md) hat einen eigenen Testbestand.

## Messblatt für den späteren Gerätevergleich

Zwei getrennte Durchläufe mit frischen Testbeständen verwenden. Die aktive
Bearbeitungszeit beginnt mit der Anfrage und endet mit der zugeordneten
Berichtigung. Wartezeiten auf Netz, Code oder Antwort getrennt erfassen.
Für die zweite Person die Reihenfolge der Varianten umkehren. Die reine
Laufzeit der Testautomatisierung ist kein Vergleichswert für die Bedienung.

| Beobachtung | Portal und Sprache | Telefon und Papier |
| --- | --- | --- |
| Gerätegruppe, Build und Reihenfolge | | |
| Aktive Bearbeitungszeit in Minuten | | |
| Wartezeiten in Minuten und Ursache | | |
| Erneute Eingaben nach Abbruch | | |
| Rückfragen zur Bedienung | | |
| Falsch zugeordnete oder doppelte Einheiten | | |
| Ergebnisse von Kontrollserie und Namensgleichheit | | |
| Übernahme nach Netzausfall und Sperre | | |
| Festgestellter Fehler, Änderung und Wiederholungsprobe | | |

Im Messblatt weder Personenangaben noch Codes, Dateiinhalte oder Schlüssel festhalten.

## Erweiterungen einzeln abschalten

`OPENHEALTH_DISABLED_FEATURES` ist eine durch Kommas getrennte Liste. Ein leerer Wert erlaubt alle sechs Laborfunktionen. Jede Erweiterung prüft zusätzlich die jeweiligen Rechte. Unbekannte Einträge verhindern den Start. Beispiel für die Laborumgebung in der lokalen Compose-Konfiguration

```dotenv
OPENHEALTH_DISABLED_FEATURES=portal,voice
```

Mögliche Werte sind `portal`, `exercises`, `voice`, `visits`, `sites` und `handover`. Nach einer Änderung den Anwendungsdienst mit der neuen Konfiguration neu erstellen. Die Dienste für Termin- und Übungsportal sind getrennt. Für einen reinen Telefon- und Papierweg zusätzlich die Portalansicht bei der Planfreigabe abwählen. Die Verfügbarkeit von Whisper ist gesondert konfiguriert.

Vor dem Abschalten offene Anfragen und Entwürfe klären und ausgehändigte Zugänge prüfen. Das Ausblenden löscht weder die Daten noch die Kalenderreservierungen. Eine abgeschaltete Funktion kann die [Aktenkopie](aktenkopie.md) bei vorhandenen Erweiterungsdaten bis zur erneuten Aktivierung blockieren. Der [Gesamtausstieg](ausstieg.md) umfasst die Daten weiterhin.

## Was vor einer Entscheidung noch zu prüfen ist

1. **Bestand vergleichen.** Serie A enthält sechs ursprüngliche Termine, eine Absage unter diesen sechs und einen zusätzlichen Ersatztermin. Sechs Termine wurden wahrgenommen. In B gibt es weiterhin keine Termine, Warteplätze oder Einträge. Die [Aktenkopie](aktenkopie.md) und die gezielte Berichtsausgabe getrennt kontrollieren.
2. **Ausfall durchspielen.** Ist Süd vom gemeinsamen Server getrennt, bestätigt Süd keine standortübergreifende Buchung auf veraltetem Stand. Den Ersatzweg im [Ausfallprotokoll](ausfallprotokoll.md) erfassen. Nach Rückkehr zuerst den aktuellen Kalenderstand prüfen. Den Fall zusätzlich mit einem gesperrten Tablet und einer während der Unterbrechung abgelaufenen Freigabe wiederholen. Die Übernahme bleibt bis zur berechtigten Klärung gesperrt.
3. **Mit einfachen Mitteln wiederholen.** In einem frischen Testbestand die Anfrage telefonisch annehmen, den Plan ausdrucken, Rückfragen manuell erfassen und den Nachtrag tippen. Dieselben fachlichen Ergebnisse abgleichen. Je Durchlauf aktive Bearbeitungszeit, erneute Eingaben und erforderliche Rückfragen zählen.
4. **Offene Entscheidungen festhalten.** Vor einem Versuch mit echten Standorten die Erreichbarkeit des Praxisservers, den Umgang mit einem verlorenen Gerät, die Dauer lokaler Verfügbarkeit und das Verfahren für verspätete Rückmeldungen vereinbaren. Für Portal und externe Übergabe sind gesonderte Partnerproben offen.

Eine doppelt gezählte Sitzung, ein unberechtigter Zugriff oder ein falsch zugeordneter Bericht stoppt den jeweiligen Versuch. Nach der Korrektur den betroffenen Weg samt Kontrollfall wiederholen. Der Test erweitert die [Pilotfreigabe](abschlusspruefung.md) nicht.
