# Version 0.5 · Sicherung und Wiederanlauf

15. Dezember 2026 · OpenHealth 0.5.0-alpha.1 · Schema 10 · Physiotherapie 1.1.0

**Die technische Laborprobe ist bestanden.** Nach einer fehlgeschlagenen
Migration ließ sich der bisherige Stand auf leeren Datenvolumes wieder
benutzen. Er umfasste auch die Keycloak-Anmeldung und die vollständige
Physiotherapieserie. Eine nach der Sicherung erfasste Sperre blieb wirksam.
Eine Abnahme auf getrennten Rechnern bei einer Praxis steht aus.
Ausschließlich synthetische Daten verwenden.

## Ergebnis der letzten vollständigen Probe

| Messung | Ergebnis | Grenzen der Messung |
| --- | ---: | --- |
| Alter des Sicherungsstands beim simulierten Ausfall | 41,0 Sekunden | Im Versuch bewusst kurz nach der Sicherung ausgelöst. Kein Nachweis eines maximalen Verlustfensters im Dauerbetrieb. |
| Wiederherstellung des bisherigen Pakets | 69,6 Sekunden | Ab Start des Wiederherstellungsbefehls bis zur technischen Betriebsbereitschaft. |
| Updateversuch, Rückweg und erneute Anmeldung | 107,3 Sekunden | Enthält die 69,6 Sekunden, den gescheiterten Kandidaten, die Rückkehr zum alten Stand und die Fallprüfung. |
| Separater Wiederanlauf mit HTTPS | 60,6 Sekunden | Zwei Testnamen auf Loopback und ursprüngliche lokale CA. Anschließende Folgesicherung und Neustart separat erfolgreich. |

Die Messungen stammen von einem Mac mit lokalem Docker und kleinen
Testbeständen. Ausgangsprojekt und Ersatzprojekte hatten getrennte
Volumes auf demselben Gerät. Gerätebeschaffung, Übertragung aus einem
externen Tresor, menschliche Freigabe und Arbeitsplatzprüfung sind
außerhalb der angegebenen Wiederherstellungsdauer. Ein vorangegangener
vollständiger Lauf benötigte 95,5 Sekunden einschließlich Rückweg und
Anmeldung. Die in der [Roadmap](../ROADMAP.md#07-version-05--sicherung-und-wiederanlauf)
vorgeschlagenen 60 Minuten Verlustfenster und vier Stunden bis zum
nutzbaren Ersatzbetrieb müssen am Standort bestätigt und gemessen werden.

## Was die Version enthält

| Aufgabe | Umsetzung und Anleitung |
| --- | --- |
| Einrichtung | [Assistent und Monitor](betrieb.md) für DNS, Speicher, Datenträgerverschlüsselung, Uhr, HTTPS, Dienstzustand, Datenbanken, Arbeitsvorrat und Sicherungsalter. Die Betriebsart ist vor und nach der Anmeldung sichtbar. Der Monitor läuft unabhängig von der App. |
| Zugang | [Keycloak-Übergabe](keycloak-betrieb.md) mit zweiter Administration, Entfernung des temporären Kontos, Geräteverlust und Wiederzugang. Die Demo behält ihre vereinfachte Anmeldung. |
| Sicherung | [Betriebswerkzeuge](wiederanlauf.md) für abgestimmte Datenbankabzüge, gesondert verschlüsselte Konfiguration und Caddy-Daten, signiertes Offline-Paket, zweite Kopie und Zeitplan. Kurze Betriebspause für die schreibenden Dienste. |
| Getrennte Kopie | [Abruf vom Tresorhost](tresor.md) mit eigener Signaturprüfung, Überwachung und Schutz vorhandener Generationen vor Überschreiben durch den Import. Der Praxisserver erhält keinen Zugang zum Tresorspeicher. |
| Schlüsselwechsel | [Rotation](schluesselwechsel.md) in fortsetzbaren Schritten, Prüfung des Abschlusses und atomare Übernahme des neuen Datenschlüssels. Altstände brauchen weiterhin die damaligen Schlüssel. |
| Ersatzbetrieb | [Wiederherstellung](wiederanlauf.md#5--ausfall-und-ersatzbetrieb) in neue Verzeichnisse und Volumes. Separate signierte Freigabe je Stand, Abgleich gesperrter und veränderter Zugänge, Prüfung der Ereigniskette und Entzug alter Sitzungen. |
| Update | [Offline-Prüfung](wiederanlauf.md#6--update-und-rückweg) von Paket, Images, Versionsvertrag, Schema, Abhängigkeiten und deklarativen Modulen. Geänderte Rechte benötigen gesonderte Zustimmung. Der ältere Stand bleibt für den Rückweg erhalten. |

Der gesonderte Zugangsnachweis ist nach Änderungen aktuell zu halten.
Bei einem Totalausfall kann eine frühere Datenkopie allein keine späteren
Sperren, geänderten Anmeldemittel oder nachgetragenen Leistungen enthalten.
Sicherungen benötigen zwei getrennte Empfängerkreise. Die Zeitplanung
und die unabhängige Alarmierung werden am jeweiligen Host eingerichtet.

## Durchgeführte Prüfungen

- [Freigabeprüfung](freigabe.md) aus einem frischen lokalen Git-Klon
  der Prüfquellen mit gesperrten npm-Abhängigkeiten, Build und Typprüfung.
  Auf PostgreSQL 17 bestanden alle 119 Anwendungstests ohne Auslassungen.
  Dieselben 119 Tests bestanden auch auf PostgreSQL 16.
- Alle 34 Tests der Betriebswerkzeuge bestanden. Sie umfassen unter
  anderem falsche Schlüssel, beschädigte und vermischte Generationen,
  fehlende Dateien, Rechteänderungen, CA-Abgleich, unpassende Volumes,
  Alarmierung und die unabhängige Übernahme in den Tresor.
- Die [Ausfallprobe](../scripts/resilience_trial.py) verwendete den
  regulären Keycloak-Realm mit TOTP. Nach der Sicherung wurden ein Konto
  gesperrt und der Datenschlüssel mit geplanter Unterbrechung gewechselt.
  Nach der Übernahme in den Tresor wurde die Eingangskopie beschädigt
  und das Quellprojekt mit den Datenvolumes entfernt.
- Die absichtlich fehlerhafte Migration im signierten Testpaket rollte
  zurück. Der Kandidat blieb gestoppt. Das ursprüngliche Paket und die
  Tresorkopie führten wieder zu einer funktionierenden Anmeldung.
  Stimmig waren unter anderem Rollen, Sperre in beiden Systemen, Person,
  Akte, Nachtrag, Originaldokument, Aufgabe, Serie mit sechs Einheiten,
  Absage, Ersatz, Leistungsnachweise und Arbeitsliste. Die alte Sitzung
  war ungültig. Die Ereigniskette bestand die Integritätsprüfung.
- Separat bestanden sechs Browserabläufe auf Desktop und Tablet. Zwei
  Keycloak-Proben mit virtuellen Authentifikatoren prüften USB-Schlüssel,
  Passkey, Geräteverlust, Wiederzugang und die erneute Anmeldung beider
  persönlichen Master-Administratoren nach Entfernung des temporären Kontos.
- Beim HTTPS-Test blieben die ursprüngliche CA und der OIDC-Aussteller
  gültig. Beide Namen wurden mit der lokalen CA geprüft. Der Ersatzstand
  konnte selbst wieder sichern und neu starten. Ein weiterer Test mit
  ausgefallenem Projekt erreichte den lokalen Alarmempfänger ohne
  laufende Anwendung. Es wurden keine externen Nachrichten versandt.

## Vor der Generalprobe

1. Zwei Verantwortliche mit Vertretung benennen. Sperrregister,
   Ersatzverfahren, Schlüsselverwahrung und [Ausfallprotokoll](ausfallprotokoll.md)
   außerhalb des Servers zugänglich halten.
2. Physische Geräte, zweiter Server, unabhängiger Tresor, Strom- und
   Netzunterbrechung, tatsächliches DNS und verteiltes CA-Vertrauen prüfen.
   Zeitabgleich und Verschlüsselung aller Datenträger nachweisen.
3. Zeitplan, Aufbewahrung, verfügbare Kapazität und Erreichbarkeit bei
   ausgefallenem Host im Dauerbetrieb erproben. Mit realistischer Datenmenge
   messen und Papiernachträge gemeinsam abgleichen.
4. [Wartungsentwurf](wartung.md) samt Kostenannahmen, Zuständigkeiten und
   [vertraulichem Meldeweg](../SECURITY.md) bestätigen. Die weiteren
   [Prüfungen vor echten Daten](pruefplan.md) bleiben offen.

Der nächste Abschnitt ist die [Generalprobe 0.6](../ROADMAP.md#08-version-06--generalprobe-vor-ort).
Zur [vorigen Version mit Physiotherapie](meilenstein-04.md).
