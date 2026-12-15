# OpenHealth 7.0.0-alpha.1

15. Dezember 2026 · Entwicklungsstand für synthetische Daten.

## Umfang

Mit [OpenHealth Home](docs/home.md) bereitet Maja Testfall ihren nächsten
Termin vor. Die Schritte 6.1 bis 6.6 reichen vom privaten Wochenziel bis
zu einer geprüften Gesprächsnotiz. Die Physiotherapie bleibt erster Pilotbereich.

## Änderungen

- [Offline-Tagebuch](docs/tagebuch.md) mit Planbezug, Erinnerung,
  Messwerten von Hand und kontrollierter Übernahme aus zwei Dateiformaten.
- Quellenbezogene lokale Suche, Themen und Wochenrückblick mit offenen Tagen.
- Priorisierte Fragen, getrennte Papier- und Dateivorschau und optionale Anlage.
- [Terminfragen](docs/praxisfragen.md) mit Einladungen, erneuter Zustellung,
  gesondertem Eingangsbeleg, Antwort und bewusstem Akteneintrag.
- Eigene Notiz, Vereinbarung und Gesprächsstatus in der privaten Mappe.

## Migration

Ausgangspunkt ist 6.0.0-alpha.1 mit Schema 17 und REST-API v1.
Es ist keine Schemaänderung erforderlich. Den [Wechsel auf 7.0](docs/wartung.md#wechsel-auf-70-alpha)
mit Testdaten durchführen. Die neue Leserfassung übernimmt private Dateien
aus 6.0. Frühere Dateien aufbewahren. Nach dem Speichern ist die neue
Leserfassung erforderlich. Die Praxis sichert ihre eigenen Daten getrennt.
Die Patienten-App erweitert ihren bestehenden Funktionsschalter um Terminfragen.
Die [Ausgabe signierter Kopien](docs/mappen-ausgabe.md) bleibt optional.

Für die Probe dieselben Datenbank-, Keycloak- und Proxy-Images
und dasselbe Profil verwenden. Die letzte vollständige Sicherung
mit den Werkzeugen des bisherigen Stands erstellen und prüfen.
Alle früheren Pakete und Schlüssel getrennt aufbewahren. Für das
Update die neuen Werkzeuge verwenden, einschließlich Tresor und
Wiederanlauf. Beide Pakete mit `ops.py inspect --previous` vergleichen.
Rechteänderungen einzeln prüfen, dann den Fingerabdruck bestätigen.
Den Kandidaten gemäß [Update-Anleitung](docs/wiederanlauf.md#6--update-und-rückweg)
auf frische Volumes einspielen. Vor dem Umschalten Zugang, Rechte,
Daten, Archiv, Exporte und eine neue Sicherung samt Wiederanlauf prüfen.

## Rückweg

Bei Fehlern den Kandidaten sperren. Den bisherigen Stand mit passendem
Originalpaket und dessen Sicherung in ein weiteres leeres Ziel einspielen.
Spätere Sperren, Nachträge und Änderungen separat sichern und abgleichen.
Das alte Programm darf die bereits mit dem Kandidaten bearbeiteten Daten
auch bei gleicher Schemanummer nicht direkt übernehmen. Die aktivierte
Installation und den Sicherungszeitplan erst nach Kontrolle umstellen.
Bei laufender Pilotsimulation den angehaltenen Zustand prüfen.

## Bekannte Grenzen

Die öffentlichen Einladungen im Übungspaket dienen nur dem Offlineversuch.
Für echte Testinstallationen eigene Einladungen ausstellen. Die beidseitig
bekannten Codes eignen sich nicht für unabhängige Identitätsnachweise.
Hinweise erscheinen nur bei offener, entsperrter Datei. Die lokale
Textsuche zeigt Fundstellen. Verständlichkeit und Nutzen sind offen.

Signaturen gelten für einzelne Kopien. Die 6.0-Übergabedateien, Ausdrucke,
Empfangsbelege und die lokale Empfangsdatenbank sind unverschlüsselt.
Der Empfänger wird manuell abgeglichen. Der Abgleich mit einem unabhängigen
Softwareanbieter, die Geräteprüfung und die Erprobung mit Personen stehen aus.

Ein unabhängiges Entwicklungsteam und zwei reale Testpraxen stehen aus.
Das Gruppenprofil belegt keine Räume oder Termine im Praxiskalender.
Die Partnerübungen laufen im Browser und verwenden unverschlüsselte,
unsignierte Testdateien. Es erfolgt kein Netzwerkversand.

Der ISO-Versuch prüft Bootinformationen und Paketinhalt für ARM64.
Hardwarestart, AMD64, Endgeräte, ein realer Adapter und der Wechsel zu einem
unabhängigen IT-Team stehen aus. Die Wartungsansicht zeigt importierte Berichte.
Das optionale Modell priorisiert Rückrufe anhand aggregierter Zahlen.

Portalzugänge nur im isolierten Testnetz verwenden. Für die Hausbesuche
bleiben Unterlagen und neue Entwürfe bis zum ersten Abgleich nur im offenen
Tab verfügbar. Die Übergabedatei belegt keine Identität der Gegenstelle.
Geräte, lokale Spracherkennung und Bedienzeiten sind vor Ort zu erproben.

Die Tablet-Aufnahme unterstützt einen festen Kontaktbogen. Praxisprofile
werden als unverschlüsselte Dateien ausgetauscht. Freitexte vor der
Weitergabe prüfen. Eine zweite Praxis hat die Übernahme noch nicht erprobt.

Keine Freigabe für echte Patientendaten oder die Ablösung eines
Praxisverwaltungssystems. Standort, vierwöchige Beobachtung, 30 tatsächlich
abgeschlossene Serien, unabhängiger Wiederanlauf und örtliche Entscheidungen
sind offen. Die fachliche und steuerliche Prüfung der Privatabrechnung
steht aus. Der Katalog ist eine Auswahl. Es gibt keine automatische
Bankanbindung oder strukturierte E-Rechnung. Die fachliche Abnahme der
weiteren Fachmodule und der vertraulichen Ablage steht aus. Die
Partnerproben verwenden lokale Testformate. Keine Abrechnung mit
Kostenträgern, TI-Übermittlung, vollständige Geräteanbindung oder
Modellfreigabe. Der lokale Schlüssel belegt keine öffentliche
Herausgeberschaft. Keine Verteilung an Dritte.

## Wartung

Der Kandidat wird im Entwicklungszweig geprüft. Eine verbindliche
Wartungszusage, finanzierte Zuständigkeiten und veröffentlichte Meldewege
bleiben offen. Vor einem Einsatz den [Wartungsplan](docs/wartung.md) und
das [Meldeverfahren](SECURITY.md) bestätigen.
