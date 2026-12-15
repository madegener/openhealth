# Zweite Installation und Wiederherstellung nach Handbuch

**Auftrag für eine unabhängige Person** · Laborstand OpenHealth 1.4.0-alpha.1. Die unabhängige Installation und Wiederherstellung am zweiten Standort stehen aus. Ausschließlich neu erzeugte Testdaten verwenden. Niemand aus dem Entwicklungsteam soll Bedienungsschritte vorgeben. Wenn Hilfe nötig ist, fehlende Anweisung protokollieren, den Versuch als offen markieren, die Anleitung korrigieren und mit frischer Umgebung wiederholen.

## Übergabe

Die prüfende Person erhält die zum Stand gehörigen Unterlagen, das [signierte Paket](releasepaket.md), unabhängig bestätigte öffentliche Prüfschlüssel, isolierte Testgeräte und die vorab festgelegten Zuständigkeiten. Der Standort bestimmt Netz, DNS, gesicherten Speicher, Ersatzgerät und Verwahrstellen. Die Prüfung beginnt mit leeren Volumes, ohne Konto oder Geheimnisse aus der Entwicklung. Projekt, Version, Schema, Paketfingerabdruck und benutzten Handbuchstand im Bogen unten festhalten.

| Schritt | Anleitung | Erwarteter Beleg |
| --- | --- | --- |
| 1. Paket | [Ausgabe und Prüfung](releasepaket.md) | Signaturen und Fingerabdruck stimmen. Versionshinweise, Quellarchiv, Komponentenliste und Grenzen sind lesbar. Ein manipuliertes Duplikat wird abgewiesen. |
| 2. Aufbau | [Host](betrieb.md), [HTTPS](https.md), [Keycloak](keycloak-betrieb.md) | Eigene Testinstallation im Modus practice. App und Anmeldung unter zwei lokalen Namen erreichbar. Vertrauenskette auf zweitem Gerät geprüft. Persönliche Anmeldemittel, Vertretung und Entzug getestet. |
| 3. Betrieb | [Generalprobe](generalprobe.md), [Physiotherapie](physiotherapie.md), [Modulkatalog](modulkatalog.md) | Erfundenen Fall mit Termin, Bericht und Nachtrag dokumentieren. Eine zweite Akte abgrenzen. Zugriff mit unpassender Rolle verweigert. Archiv nach Deaktivierung lesen, Modul wieder aktivieren. |
| 4. Sicherung | [Schlüssel und Sicherung](wiederanlauf.md), [Tresor](tresor.md) | Getrennte Schlüssel, alarmierter Testausfall und erfolgreicher Folgelauf. Zwei Datenbanken, CA, Konfiguration, Paket und unabhängige Kopie geprüft. Sperrliste nach der Sicherung aktualisiert. |
| 5. Ausfall | [Ausfallbogen](ausfallprotokoll.md), [Ersatzbetrieb](wiederanlauf.md#5--ausfall-und-ersatzbetrieb) | Quelle vom Testnetz trennen. Zeitpunkt festhalten. Ersatzverfahren beginnen. Ursprüngliche Bind-Adresse und DNS nur im isolierten Ersatznetz einrichten. Zugriff auf die Quelle ausschließen. |
| 6. Wiederanlauf | [Abgleich und Freigabe](wiederanlauf.md) | Leerer Ersatzhost, kein Internet. Vollständiges Paket, gesonderte Schlüssel und gesondert bestätigte Sperren verwenden. Neue Anmeldung möglich, alte Sitzung und später gesperrtes Konto abgewiesen. Dauer bis zur ersten nutzbaren Anmeldung und Verlustfenster aufzeichnen. |
| 7. Gegenprobe | [Vollausstieg](ausstieg.md), [Rückweg](wiederanlauf.md#6--update-und-rückweg) | Zuordnungen, Anhänge, Nachweise, Aufgaben und Protokoll vergleichen. Papiernachträge einmal übernehmen. Export mit unabhängigem Leser prüfen. Rückkehr zum bisherigen Verfahren dokumentieren. Nur ein System je Ablauf bleibt führend. |

Bei ungeklärtem Verlust, fehlerhafter Zuordnung, fehlender Sperre, unbekannter Paketidentität oder unklarem führendem System den Versuch anhalten. Quelle und Ersatzsystem getrennt lassen. Ursache beheben und betroffene Schritte einschließlich Rückweg erneut prüfen. Zugangsdaten, IP-Adressen und Schlüssel nicht in öffentliche Berichte übernehmen.

## Ergänzende Versuche für 1.4 Alpha

Die folgenden Ergebnisse separat dokumentieren. Auch bei erfolgreichen Laborversuchen bleibt der Wiederanlauf auf einem unabhängigen Ersatzgerät erforderlich.

| Versuch | Durchführung und Beleg |
| --- | --- |
| [Praxisablauf](praxisablauf.md) | Optional mit Physiotherapie 1.1.0 unter **Generalprobe → Praxisablauf** beginnen. Für Desktop und Tablet je eine synthetische Akte mit getrenntem Prüfkürzel vorbereiten. Verordnung A bearbeiten, Kontrollserie B unberührt lassen. Dauer und Aktionen erfassen, den serverseitig geprüften Stand beider Fälle bestätigen und die drei häufigsten Abweichungen für Nachtests festhalten. |
| [Tastatur und Vergrößerung](tastatur.md) | Am vorgesehenen Arbeitsplatz die Navigation, Suche, Dialoge und Rückkehr zum Auslöser prüfen. Zoom, Tablet-Ausrichtung und eingesetzte Hilfsmittel mit den Nutzenden erproben. Unerreichbare Bedienelemente mit dem letzten gelungenen Schritt festhalten. |
| [Lastvergleich](vergleichsmessung.md) | Beide Messungen mit gleicher Softwareversion auf den Vergleichsgeräten durchführen. Dafür das Quellpaket und eine eigene Testdatenbank verwenden. Einzelberichte und Vergleich geschützt ablegen. Geräte und Bedingungen getrennt zuordnen. Die Berichte selbst enthalten keine Gerätekennungen. |
| [SDK-Werkstatt](sdk-werkstatt.md) | Einen eigenen Anwendungsfall von einer unabhängigen Person bearbeiten lassen. Entwurf, Prüfausgabe und Hilfe dokumentieren. Die [Probe im laufenden System](sdk.md) in einer eigenen Testumgebung durchführen, damit die aktiven Module der Generalprobe unverändert bleiben. |

## Kopiervorlage für den Prüfbericht

| Angabe | Eintrag der prüfenden Person |
| --- | --- |
| Ort, Datum, Prüferkennung, Gegenprüfung, Unabhängigkeit | offen |
| Paketfingerabdruck, Software, Handbuchstand und Geräte | offen |
| Arbeitsschritte 1 bis 7 mit Belegnummern | offen |
| Unklare Anweisungen, fremde Hilfe und Korrekturen | offen |
| Letzter gesicherter Stand, Ausfall und erste nutzbare Anmeldung | offen |
| Verlustfenster und Dauer in Minuten, Zielvergleich | offen |
| Sperrprüfung, fachlicher Abgleich, Rückweg und Wiederholung | offen |
| Ergänzende Versuche, getrennte Belege und offene Nachtests | offen |
| Ergebnis und noch ausstehende Entscheidungen | offen |

Die lokale Automatikprobe `npm run rehearsal:check` baut Wegwerfprojekte auf demselben Docker-Host auf. Für diesen Bogen zählt der eigenständige Versuch am zweiten Standort. Die [Abschlussprüfung](abschlusspruefung.md) nimmt im Labor nur einen fiktiven Verweis auf.
