# OpenHealth 10.0.0-alpha.1

16. Dezember 2026 · Entwicklungsstand für synthetische Daten.

## Umfang

Die [Landesprobe](docs/landesmodule.md) verbindet die Schritte 9.1 bis 9.6.
Zwei lokale Testpraxen planen und bestätigen sechs Physiotherapietermine
einschließlich eines Ersatzes. Sie vergleichen die gemeinsamen Fakten und
die erwarteten Unterschiede ihrer regionalen Belege.

## Änderungen

### Noch nicht veröffentlicht · Schema 18

- [Heilmittel verordnen](docs/heilmittelverordnung-praxis.md) für Muster 13 in der lokalen Testpraxis mit [Prüfung der 39 Pflichtfunktionen](docs/heilmittelverordnung-abnahme.md) und [automatischen KBV- und GKV-Aktualisierungen](docs/heilmittelverordnung-updates.md). Der [Docker-Test](docs/heilmittelverordnung-docker.md) umfasst Ausfälle, Preiswechsel und Quartalsgrenzen. Die fachliche Abnahme und Zulassung stehen aus.
- [KIM-Labor](docs/kim.md) mit Testpostfächern, Briefprüfung, verschlüsseltem Dateiaustausch, Quittungen, Antworten und Aktenbezug.
- [Videosprechstunde](docs/video.md) mit lokalem WebRTC, Wartezimmer, widerrufbaren Einladungen und einmaliger Dokumentation eines Einzeltermins.
- [Sitzungsprotokoll](docs/session-protocol.md) mit manueller Vorlage, optionaler lokaler Zuordnung, Fundstellen, Korrekturen und zwanzig synthetischen Testfällen.
- Die Migration von Schema 17 erhält bestehende Akten. Bei der Wiederherstellung verfallen Videoeinladungen und der Videodienst wird abgeschaltet. Der unabhängige Archivleser unterstützt zusätzlich Schema 18.

### 10.0.0-alpha.1 · Schema 17

- [Landesvertrag und SDK](docs/landesmodul-sdk.md) mit zeitabhängigen
  Regeln, lokalisierten Bezeichnungen und eigenem Profil für die erfundene
  Insel Auen. Eine Sprache lässt sich unabhängig vom Profil wählen.
- Signierte Testfassungen mit Regelquellen und Prüffällen. Schlüsselwechsel,
  Übergabe der Betreuung und Rückkehr zur vorherigen Fassung.
- [Wiederholbarer Paketbau](docs/landesmodule-paketbau.md) und eigener
  Vergleich der Archive. Musterbelege und getrennte, kleine Prüfergebnisse.

## Migration

Der unveröffentlichte Entwicklungsstand migriert beim Start von Schema 17
auf Schema 18. Die folgenden Hinweise gelten für die Basisversion 10.0.0-alpha.1.

Ausgangspunkt ist 9.0.0-alpha.1 mit Schema 17 und REST-API v1.
Es ist keine Schemaänderung erforderlich. Den [Wechsel auf 10.0](docs/wartung.md#wechsel-auf-100-alpha)
mit Testdaten durchführen. Bisherige Leser und Dateien getrennt behalten.
Landesmodule verwenden ein eigenes Format. Nur die Übungsseite öffnet
diese Pakete. Gespeicherte Übungsstände bleiben außerhalb des Praxisservers.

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

Beide Profile und alle Regeln sind Übungsbeispiele. Schlüssel und
Pflegezusagen gehören zu simulierten Teams. Belege, Übungsstände und
Vergleichsdateien sind lesbar und unsigniert. Die Prüfung mit unabhängigen
Betreuungsteams und lokalen Fachleuten steht aus. Keine Abrechnung,
Zulassung oder Ländereinführung.

Der Übungsfall ist vorgegeben. Rollenwechsel und unsignierte Übergaben
prüfen keine Identität. Die Nachrichten und Belege sind im Klartext.
Die persönliche Übersicht und gespeicherte Stände sind Momentaufnahmen.
Ausdrucke und bestehende Kopien lassen sich nicht zurückrufen. Fachliche
Prüfung, Übersetzungsabnahme und externe Partner stehen aus.

Der Abgleich erfolgt durch persönliche Dateiübergabe. Termin-, Wunsch-,
Signal- und Tasterdateien sind unverschlüsselt und unsigniert. Die Steuerung
erfährt Änderungen erst beim Einlesen der aktuellen Fassung. Bis zum Abgleich
ausschalten. Die Probe mit virtuellen Geräten ersetzt keine Prüfung in einem
Haushalt. Eine Sprachwiedergabe hängt von den installierten lokalen Stimmen ab.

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
