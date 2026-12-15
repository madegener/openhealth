# Technische Entscheidungen

Stand 15. Dezember 2026. Die ersten Einträge beschreiben den im
Quellstand umgesetzten Weg. Eine Freigabe für Patientendaten oder die
Bestätigung durch eine unabhängige Person steht aus.

## 001 · Erweiterung über deklarative Formulare

**Status** · Umgesetzt für Manifest-API 1.

Ein Behandlungsteam soll eigene Felder und Verweise hinzufügen können.
Der Server liest ein lokales JSON- oder YAML-Manifest. Die
[SDK-Prüfung](sdk.md) und die Installationsvorschau verwenden denselben
[Vertrag](../shared/modules.ts). Die Anwendung prüft Rollen und
Aktenzugriff bei jedem Zugriff. Der Server verwaltet die Daten und
führt keinen mitgelieferten Erweiterungscode aus.

Die Installation speichert eine eigene Manifestkopie. Der Austausch
einer Datei aktualisiert die installierte Version daher nicht.
Eine Erweiterung der verfügbaren Feldtypen oder ein neuer
Geschäftsvorgang benötigt eine Vertragsentscheidung mit
Kompatibilitätsprüfung. Beispiele für die bestehende Grenze sind
[Serien](../docs/examples/ergotherapie.json) und
[Formulare mit Querverweisen](examples/sprachwerkstatt/manifest.json).

## 002 · Lokale Anmeldung und fachliche Rechte

**Status** · Umgesetzt im Entwicklungsstand.

Die [Anmeldung](keycloak.md) erfolgt über den lokalen Keycloak.
Die Anwendung ordnet die bestätigte Identität einem lokalen Konto zu.
Der Server prüft [Rollen](../server/access.ts) und
[Behandlungszugriff](behandlungsteam.md). Die Tests für
[Anmeldung](../server/auth.test.ts) und [Rechte](../server/access.test.ts)
decken verschiedene Fehlerwege ab. Die gesonderte Konfiguration von
Keycloak gehört zum Installations- und Wiederanlaufverfahren.

## 003 · Gemeinsamer Wiederanlauf

**Status** · Im Labor umgesetzt. Bestätigung am Einsatzort offen.

Ein Wiederanlauf betrifft fachliche Daten, Identitäten und die
passende Anwendungsversion gemeinsam. Das [Betriebsverfahren](wiederanlauf.md)
bindet die Sicherung an das Offline-Paket. Nachträgliche Kontosperren
und alte Sitzungen werden separat geprüft. Der [Freigabetest](freigabe.md)
enthält den Rückweg nach einer scheiternden Migration.
Für jeden neuen Datenbestand deshalb auch Ausstieg, Schlüsselwechsel,
Sicherung und Wiederherstellung prüfen.

## 004 · Grenze der technischen Abnahme

**Status** · Festgelegt für den Kandidaten 1.0.0-rc.1.

Automatisierte Testläufe arbeiten mit erfundenen Daten. Ihre Ergebnisse
belegen das Verhalten der getesteten Fassung. Beobachtungen aus
einer Praxis, unabhängige Modulentwicklung, zweite Installation und
fachliche Bestätigungen werden als eigene Nachweise geführt.
Die [Roadmap](../ROADMAP.md) nennt die offenen Entscheidungen.

## 005 · Zugriff und Auswertung ab 1.3

**Status** · Für das Labor umgesetzt am 15. Dezember 2026. Plattformteam und Praxisleitung prüfen die Vergabe vor einer Erprobung.

Neue Fachformulare können die automatische Freigabe für Behandlung ausschließen.
Der [Vertrag](../modules/README.md) dokumentiert die Option. Allgemeine Dateien behalten ihren
Bereich. [Vertrauliche Dateien](vertrauliche-dokumente.md) erhalten eine getrennte Kennzeichnung
und kryptografische Bindung an den Bereich. Für den Rückweg die Sicherung aus dem
vorherigen Stand wiederherstellen.

Die [Aktensuche](suche.md) entschlüsselt je Anfrage begrenzte Abschnitte. So entfällt
ein zweiter persistenter Suchbestand. Der Preis dafür sind zusätzliche Abrufe
bei seltenen Treffern. Der [Lasttest](suchmessung.md) erfasst diese Kosten. Der
Lesevorgang und das gemeinsame Protokoll verwenden getrennte Transaktionen.
Alle Treffer werden vor Ausgabe protokolliert. Dokumentzuordnung und Freigabe
werden erneut geprüft. Bei einem Konflikt oder Ausfall bleiben die Ergebnisse gesperrt.

## Nächsten Eintrag anlegen

Eine neue Nummer und einen kurzen Titel vergeben. Datum, verantwortliche
Rolle, Status, Anlass, betrachtete Möglichkeiten, Beschluss und
Auswirkungen auf bestehende Daten, Berechtigungen und Rückweg nennen.
Prüfungen und offene Punkte verlinken. Bei einer Änderung die bisherige
Entscheidung erhalten und in beiden Einträgen die jeweils andere Nummer
vermerken. Ein Vorschlag bleibt offen, bis die zuständige Rolle ihn
bestätigt hat.
