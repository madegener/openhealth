# Version 1.0 · Prüfkandidat für den lokalen Physiotherapie-Ablauf

15. Dezember 2026 · OpenHealth 1.0.0-rc.1 · Schema 13 · API v1 · Physiotherapie 1.1.0

**Nur für synthetische Fälle.** Dieser Stand enthält keine Praxisfreigabe. Die [Roadmap](../ROADMAP.md) verlangt einen konkret beobachteten Einsatz, eine externe Prüfung und eine verbindliche Wartungsentscheidung. Ohne Pilotpraxis bleiben diese Nachweise offen.

## Technisch umgesetzt

| Bereich | Prüfmöglichkeit |
| --- | --- |
| [Abschlussprüfung](abschlusspruefung.md) | Tagesabgleich aller Prozesse über 28 Kalendertage, Prüfung von 30 Serienabschlüssen, acht versionierte Prüfvermerke, Sperrgründe und Bericht. |
| [Modulkatalog und Archiv](modulkatalog.md) | Herkunft, Lizenz, Kompatibilität, Stand, lokale Prüfung, Paketverlauf und Offline-Import. Zugriff auf Altbestände im Aktenkontext mit protokolliertem Anlass. |
| [Entwicklung](sdk.md) | Deklaratives Logopädie-Muster außerhalb der Standardinstallation, Manifest- und Prüfschema sowie wiederholbare API-Probe. [Beiträge](../CONTRIBUTING.md), [Verhaltenskodex](../CODE_OF_CONDUCT.md) und [Entscheidungen](entscheidungen.md). |
| [Aufgabenregeln](workflows.md) | Auslöser, Bedingung, Empfänger und Fälligkeit prüfen, Änderungen nachvollziehen und Probleme bei der Zuweisung erkennen. |
| [Verteilung](releasepaket.md) | Signiertes Quellpaket und Offline-Paket, Komponentenliste, Abgleich mit den Eingaben des App-Images, [Änderungen, Migration und Rückweg](../CHANGELOG.md). |
| [Zweiter Standort](zweiter-standort.md) | Durchgehender Ablauf vom Paket bis zum Rückweg mit Prüfbericht, Wiederanlaufzeiten und Abbruchbedingungen. |

Das [gesonderte KI-Labor](ai.md#vergleich-im-isolierten-test) stellt Originale und Vorschläge zur Gegenprüfung gegenüber. KI-Dienste bleiben in der Standardinstallation aus und sperren den Start der Pilotsimulation.

## Prüfumfang und Grenzen

Die [technische Probe](freigabe.md) läuft in isolierten Projekten. Die [Anwendungstests](../server/acceptance.test.ts) trennen einen Kalenderfall über die Zeitumstellung vom Datenbankversuch mit 30 per API abgeschlossenen Serien. Die [Browserprobe](../scripts/pilot-control-browser.mjs) erfasst eine Überschreitung der Wiederanlaufzeit und kontrolliert beide Berichtsformate. Die [Physiotherapie-Probe](../scripts/physio-browser.mjs) öffnet nach der Stilllegung die archivierte Akte. Die [Ausfallprobe](../scripts/resilience_trial.py) prüft den Abschluss nach Wiederherstellung einschließlich eines offenen Vermerks im unabhängigen Export.

Die Ergebnisse gelten für die jeweils protokollierte lokale Testumgebung. Es gibt keine Bestätigung einer realen Beobachtungsdauer, eines unabhängigen Entwicklers oder des Wiederanlaufs auf zweiter Hardware. Weitere Fachrichtungen, KI, Abrechnung und TI sind vom Erprobungsumfang ausgeschlossen. Die [Wartungsbedingungen](wartung.md) und [Meldestelle](../SECURITY.md) müssen noch verbindlich festgelegt werden.

## Vor einer stabilen Freigabe offen

- [ ] Getrennter Pilotstandort, definierte Zuständigkeiten und geprüfter Einsatzumfang einschließlich Datenschutz, fachlicher Bewertung und unabhängigen technischen Prüfungen.
- [ ] Vor Ort geprüfte Geräte, Anmeldung, Netzausfall, Schlüsselverwahrung, Tagesabgleich, Alarmierung, Ersatzbetrieb und Rückweg.
- [ ] Tatsächliche vier Wochen, 30 Serien, Teamprotokoll und geklärte Abweichungen. Bei geänderten Kriterien vorab einen neuen Prüfplan vereinbaren.
- [ ] Nachgewiesene Zeitziele, unabhängiger Wiederaufbau allein nach Handbuch und unabhängige Entwicklung eines weiteren Moduls.
- [ ] Verbindliche Wartungszusage mit Budget, Vertretung und Meldeweg sowie unabhängige Bestätigung der Paketidentität. Abschließende Entscheidung mit Geltungsbereich, Ausschlüssen und Rückweg festhalten.
