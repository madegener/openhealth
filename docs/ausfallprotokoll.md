# Ausfallprotokoll und Abgleich

Ein Blatt je Übung, Ausfall oder Rückkehr auf einen früheren Stand.
Zusammen mit der [Anleitung zum Wiederanlauf](wiederanlauf.md) unabhängig
vom Server erreichbar halten. Die Vorlage enthält keine Zugangsdaten.
Für fachliche Nachträge das getrennte, geschützte Praxisverfahren verwenden.
Keine Namen von Behandelten, Inhalte aus Akten oder Schlüssel hier eintragen.

| Feld | Eintrag |
| --- | --- |
| Vorgangsnummer, Ort und Anlass | |
| Datum, Zeitzone und Zeitquelle | |
| Technische Leitung und Vertretung | |
| Verantwortliche Praxisleitung und Vertretung | |
| Ziel für Verlustfenster und Dauer, vorab bestätigt durch | |
| A · Zeitpunkt des gewählten Sicherungsstands `snapshotAt` | |
| B · Beginn der Störung bzw. letzter möglicher Schreibzugriff | |
| Eingang der Meldung und Beginn des Papierbetriebs | |
| Ersatzgerät und Schlüssel verfügbar ab | |
| Geprüfte Generation, Paket- und Snapshot-Fingerabdruck | |
| Start des Imports und Ende der technischen Prüfung | |
| C · Tatsächlich arbeitsfähig nach Prüfung und Freigabe | |
| Verlustfenster B − A und Wiederanlaufdauer C − B | |
| Zielabweichungen, Folgen und Entscheidung | |

Bei unklarem Ausfallzeitpunkt die mögliche Zeitspanne angeben. Zwischen
Ausfallbeginn und letzter möglicher Eingabe unterscheiden, falls beides
auseinanderfällt. Für die Dauer den Ausfallbeginn und für das Verlustfenster
die letzte mögliche Eingabe verwenden. Ein Zeitfenster gibt keine Anzahl
verlorener Einträge an. Die Dauer im technischen Bericht umfasst nur einen
Teil der Unterbrechung.

## Sofortmaßnahmen

- [ ] Störung bestätigen. Praxisleitung und Technik über vereinbarten Ersatzweg informieren.
- [ ] Änderungen stoppen. Alten Host isolieren, Zustand sichern, Zeitpunkt notieren. Nur ein System darf Eingaben annehmen.
- [ ] Papierverfahren starten, Eingänge und Änderungen fortlaufend nummerieren. Sichere Aufbewahrung und Übergabe festlegen.
- [ ] Bei Manipulationsverdacht Vorfall nach [Meldeverfahren](../SECURITY.md) eskalieren. Vertrauenswürdigen Stand und sauberen Ersatzhost festlegen.
- [ ] Letzte unabhängige Kopie und vorherige Generation lokalisieren. Software, Entschlüsselung, Zertifikate, Freigaben und abweichende Sperren prüfen.
- [ ] Ersatzsystem isoliert aufbauen. Bei Updatefehler ursprüngliches Paket und zugehörigen Datenstand gemeinsam einspielen.

## Entscheidung zur Wiederaufnahme

- [ ] Protokollkette, DNS, Uhr, CA, HTTPS, verfügbare Kapazität und Endpunkte geprüft.
- [ ] Konten, Rollen, Sperrregister und verlorene Faktoren abgeglichen. Alte Sitzungen ungültig. Leitung, zweiter Faktor und zweite Administration geprüft.
- [ ] Stichprobe für Person, Korrektur, Originaldokument, Termin, Serie, Nachweis, Aufgabe und Arbeitsliste dokumentiert.
- [ ] Sicherung, Tresorabruf, Zustandsprüfung und Alarmempfang erneut geprüft. Bei ungeklärtem Fehler die Sperre aufrechterhalten.
- [ ] Erreichbare Arbeitsplätze, führendes System, Zeitpunkt und Freigabe durch Technik und Praxisleitung festgehalten. Team informiert.

## Änderungen nach dem Sicherungsstand

Auch Änderungen **vor** dem Ausfall berücksichtigen, wenn sie im gewählten
Stand fehlen. Termine, Absagen, Leistungen, Dokumente, Freigaben,
Sperren und externe Rückmeldungen getrennt abgleichen. Bereits übermittelte
Vorgänge vor einer erneuten Übermittlung kontrollieren. Widersprüche zur
Klärung zurückstellen. Einen inzwischen verwendeten neueren Stand getrennt
sichern und ausschließlich kontrolliert vergleichen.

| Bereich und interne Vorgangsnummern | Erfasst | Bereits vorhanden | Nachgetragen | Ungeklärt | Prüfung durch, Zeitpunkt |
| --- | --- | --- | --- | --- | --- |
| | | | | | |
| | | | | | |

- [ ] Anzahl erfasst stimmt mit Summe aus vorhanden, nachgetragen und ungeklärt überein.
- [ ] Nachträge mit tatsächlichem Ereigniszeitpunkt und Herkunft dokumentiert. Zweite Person hat die Zuordnung geprüft.
- [ ] Für offene Fälle Verantwortung und Frist dokumentiert. Entscheidung zu Altgerät und Papierunterlagen festgehalten.
- [ ] Ursache, Änderungen am Verfahren und Termin der nächsten Probe eingetragen.

Abschluss durch Technik __________________ und Praxisleitung __________________ am __________
