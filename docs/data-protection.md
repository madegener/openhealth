# Datenschlüssel und Migration

Vor dem ersten Start die durch `scripts/setup.sh` erzeugte Konfiguration
einschließlich `OPENHEALTH_DATA_KEY` getrennt und verschlüsselt sichern.
Der 32-Byte-Schlüssel muss dem zugehörigen Datenbankstand eindeutig
zugeordnet werden können. Für eine vorhandene Keycloak-Installation zuerst
die [Anleitung zur Aktualisierung](keycloak.md#update-eines-bestehenden-openhealth-realm)
lesen. Kein Geheimnis in Git, Supportprotokollen oder Screenshots veröffentlichen.

**Ohne den richtigen Schlüssel ist eine Wiederherstellung der geschützten
Inhalte aus den Datenbankarchiven allein nicht möglich.** Beim Start prüft
der Server einen verschlüsselten Kontrollwert. Ein versehentlich ersetzter
Schlüssel führt zum Abbruch. Bei Schlüsselverlust die passende gesicherte
Konfiguration wiederherstellen.

## Umstieg auf Schema 17

Die neue Datenbankregel erweitert die möglichen Werte von
`extension_records.feature` um `planning`, `proxy`, `marketplace`,
`devices` und `maintenance`. Die vorhandenen Nutzdaten bleiben unverändert.
Zum [Schlüsselwechsel](schluesselwechsel.md) und zum [vollständigen
Ausstieg](ausstieg.md) gehören auch diese Datensätze. Personenbezug,
Kennung, Zeitpunkt, Revision und Kategorie bleiben in der Datenbank lesbar.
Eine Messung erhält ihren Aktenbezug erst bei der Bestätigung. Ihre
Zuordnungsangaben sind bereits vorher schutzbedürftig. Die individuelle
Kopie enthält bestätigte Akteneinträge und Korrekturen. Die Betriebsdaten,
ungeprüften Messungen und technischen Zugriffsbelege gehören nicht dazu.

Externe Spiegel, Prüfschlüssel und Sperrlisten getrennt schützen. Nur das
reduzierte [Diagnosepaket](wartung-uebergabe.md) zur Weitergabe prüfen.
Der vollständige Ausstieg und die lokalen Betriebsberichte sind dafür ungeeignet.

## Umstieg auf Schema 16

Die Migration legt `extension_records` zunächst leer an. Die Zuordnung
über Kennung, Funktionsbereich, optionalen Aktenbezug, Anlagezeit und
Revision ist in der Datenbank lesbar. Die Anwendung verschlüsselt die
Nutzdaten der einzelnen Zeilen gebunden an ihre Kennung. Das betrifft
Terminanfragen mit Kontaktdaten, Übungsfreigaben mit Rückmeldungen,
gespeicherte persönliche Aufgaben, synchronisierte Besuchsentwürfe
und Nachrichten der Berichtsübergabe. Standortnamen, Raumnamen, Wegezeit
zwischen Standorten und Personalzuordnung gehören zu den Praxiseinstellungen.
Die zusätzliche Raum- und Personalprüfung beginnt mit der Einrichtung.

Die [Wartungsanleitung](wartung.md#wechsel-auf-30-alpha) gilt auch für
den Rückweg. Der [Schlüsselwechsel](schluesselwechsel.md) und die
[Aktenkopie](aktenkopie.md) berücksichtigen Erweiterungsdaten.
Der [Offline-Ausstieg](ausstieg.md) enthält sie im Klartext.
Die beiden öffentlichen Portalpfade nur im abgeschotteten Labor bereitstellen.
Anonyme Anfragen benötigen keinen Keycloak-Zugang. Zugangscodes und
Abrufbelege getrennt aufbewahren. Berechtigungen, Aufbewahrung, Widerruf
und die Prüfung der Gegenstelle sind vor einem Praxiseinsatz zu klären.

## Umstieg auf Schema 15

Vor dem Wechsel von 1.5 Alpha auf 1.6 Alpha beide Datenbanken, Quellstand,
Konfiguration und Schlüssel [sichern und wiederherstellen](wiederanlauf.md).
Schema 15 ergänzt die Warteliste um die optionale Dauer, eine Raumangabe
und den Verweis auf eine Behandlungsperson. Diese Planungsdaten sind wie
das Terminfenster in der Datenbank lesbar und Teil des Gesamtausstiegs.
Die Migration lässt sie für bisherige Wünsche leer. Indizes unterstützen
die Suche nach offenen Entwürfen, Absagen und Rückrufen.
Der [Schlüsselwechsel](schluesselwechsel.md) bleibt ein eigener Vorgang.

Die [Tablet-Aufnahme](tabletaufnahme.md) hält ausstehende Antworten nur
vorübergehend im Arbeitsspeicher. Eine bestätigte Übernahme ändert die
Stammdaten der Akte. Die [Praxisprofile](praxisprofile.md) verlassen
die Anwendung als unverschlüsselte Dateien. Vor dem Export alle Texte prüfen.

## Umstieg auf Schema 13

Vor dem Wechsel von 0.9 auf 1.0.0-rc.1 die [vollständige Sicherung](wiederanlauf.md)
mit den passenden Werkzeugen der 0.9 erstellen. Das bisherige Paket und
alle zugehörigen Schlüssel getrennt verwahren. Den [Kandidaten](releasepaket.md)
verifizieren und zuerst an einem leeren Ersatzprojekt testen. Beide
Datenbanken aus dem gemeinsamen Stand übernehmen. Die App migriert
beim Start transaktional. Das bisherige Projekt dabei abgeschottet halten.

Die Migration ergänzt den [Regelverlauf](workflows.md). Regeltexte und
Aufgabentitel wie bisher ohne Patientenangaben anlegen. Vorhandene Aufgaben,
Zuständigkeiten und frühere Pilotprotokolle prüfen. Die Abschlussauswertung
liegt als Teil des verschlüsselten Pilotprotokolls vor. Frühere Durchläufe
erhalten keine nachträglichen Serienzahlen. Nach dem Wechsel Werkzeuge,
Leser und Tresor aktualisieren, neu sichern und am separaten Ziel prüfen.
Bei Fehlern [frühere Version mit eigener Sicherung wiederherstellen](wiederanlauf.md#6--update-und-rückweg).
Kein Downgrade auf den migrierten Volumes versuchen.

## Umstieg auf Schema 12

Vor dem Wechsel von 0.6 auf 0.9 die Betriebsdateien und das signierte
Paket von 0.6 mit der dazugehörigen [Sicherung](wiederanlauf.md) aufbewahren.
Den Rückweg in einer getrennten Installation prüfen. Nach dem Wechsel
das neue Paket und eine eigene Sicherung erstellen. Bei Rückkehr auf 0.6
den vorherigen Datenbankstand isoliert wiederherstellen und spätere
Vorgänge im [Ausfallprotokoll](ausfallprotokoll.md) abgleichen.

Schema 12 ergänzt `pilot_runs`. Der Pilotplan mit Team, Belegen, Vorfällen,
Zeitgrenzen und Verlauf ist je Durchlauf mit eigenem Kontext verschlüsselt.
Kennungen, Leitung, Generalprobenbezug, Phase, Revision und Zeitstempel
bleiben abfragbar. [Schlüsselwechsel](schluesselwechsel.md) und
[Wiederanlauf](wiederanlauf.md) berücksichtigen das Pilotprotokoll.
Die Ausgaben von Bericht und Ausstieg enthalten Klartext und benötigen
eine eigene geschützte Ablage. Das Demoprofil bleibt vom Start ausgeschlossen.

## Umstieg auf Schema 11

Das Upgrade von 0.5 auf 0.6 führt eine gemeinsame Migration aus.
Zuerst das [signierte 0.5-Paket und die zugehörige Sicherung](wiederanlauf.md)
mit den passenden Werkzeugen auf einem Ersatzstand prüfen. Bei einem
Rückweg wieder den vollständigen Stand von 0.5 einspielen. Niemals mit
dem alten Server direkt auf die neue Datenbank zugreifen.

Schema 11 verschlüsselt die Inhalte der Generalproben und die Entscheidungen
zur Datenübernahme. Tabellenkennungen, Verknüpfungen, Zeiten, Bearbeiter,
Aufgabenrevisionen, Übergaben und feste Filterwerte bleiben lesbar.
Importberichte, externe Quellen, das vollständige [Ausstiegsarchiv](ausstieg.md)
und heruntergeladene Prüfprotokolle benötigen eigenen Zugriffsschutz.
Die Schlüsselrotation berücksichtigt die neu verschlüsselten Felder.

## Schlüsselwechsel ab 0.5

Das
[Wartungswerkzeug für den Schlüsselwechsel](schluesselwechsel.md)
bereitet verschlüsselte Kopien in Etappen vor und prüft vor der Übernahme
die Übereinstimmung mit den Originalen. Nach einem unterbrochenen Lauf
bleibt der Anwendungsstart gesperrt. Mit bisherigem und neuem Schlüssel
lässt sich der Vorgang fortsetzen. Bis zur endgültigen Transaktion
ist mit dem bisherigen Schlüssel ein Abbruch möglich.

Vor und nach dem Wechsel jeweils einen [abgestimmten Sicherungsstand](wiederanlauf.md)
mit beiden Datenbanken, zugehöriger Konfiguration und passender Software
aufbewahren. Alte Archive behalten ihre ursprüngliche Verschlüsselung.
Die privaten Schlüssel zur Wiederherstellung der Konfiguration und der
Datenbanken getrennt von den Archiven verwahren. Die neue Konfiguration
erst nach der Bestätigung des Datenbankwechsels übernehmen und die
Anwendung neu erstellen lassen. Beim Wiederanlauf die zur Sicherung
gehörende Schlüsselgeneration verwenden.

## Umfang

Der Server verschlüsselt folgende Nutzdaten vor dem Schreiben in PostgreSQL
mit AES-256-GCM. Jeder Schreibvorgang nutzt einen zufälligen 96-Bit-IV und
ein 128-Bit-Authentifizierungstag. Zweck und Datensatzkennungen werden als
authentifizierte Zusatzdaten gebunden.

- Persönliche Patientenstammdaten einschließlich Geburtsdatum und Kontaktdaten
- Titel und Text von Akteneinträgen, individuelle Entwürfe und Modulwerte
- Dateinamen und Inhalte hochgeladener Dokumente
- Terminhinweise und Gründe für Absagen
- Inhalt und Grund von Berichtigungen und Nachträgen
- Ergebnis lokaler Speichervorgänge für die Wiederholung nach Verbindungsabbruch

Zeitpunkte, Raum, Terminart und Status, Verknüpfungen, Größen und Dateitypen,
GDT-Nummern, Modulkennungen, Benutzerverzeichnis, Rollen, Praxiseinstellungen,
Vorlagen, Regeln, Aufgabentitel und Audit-Metadaten bleiben für den Betrieb
der Datenbank lesbar. Keycloak verwendet eine eigene Datenbank. Die Datenbank
und der Server sind auf einem entsprechend gesicherten Host zu betreiben.
Die Anwendungsverschlüsselung schützt nicht vor einem kompromittierten
Anwendungsprozess. Auch der Browser verarbeitet Klartext.

## Umstieg auf Schema 10

Vor dem Wechsel auf 0.4 beide Datenbanken bei gestoppter Anwendung und
gestopptem Keycloak als zusammengehöriges Paar sichern. Software,
Konfiguration und passende Schlüssel erhalten und die Wiederherstellung
getrennt prüfen. Das Vorgehen beschreibt die [Sicherungsanleitung](backup-encrypted.md).
Server und Weboberfläche zusammen aktualisieren. Schema 10 ergänzt
Serienbezug, Terminabsagen, Ersatzverweise, Warteliste und Abwesenheiten.
Absagegründe werden mit dem Datenschlüssel geschützt. Zeitfenster und
Zuordnungen zu Personen, Team, Termin und Serie bleiben in der Datenbank
lesbar. Alle Browser neu laden und die [Rechte prüfen](pruefplan.md).

Das [Modulupdate](physiotherapie.md) wird gesondert durch die Praxisleitung
bestätigt. Ohne Bestätigung bleibt die frühere Version installiert. Sie
verwendet weiterhin die alte Zählung nach Sitzungsverweisen. Nach dem
Wechsel neu gezählte Leistungen und offene Nachweise gegen den Bestand
prüfen. Bei einem Rückwechsel die passenden Archive, Schlüssel, Konfiguration
und Software gemeinsam wiederherstellen. Spätere Änderungen müssen dann
gesondert nachgeführt werden.

## Umstieg auf Schema 9

Vor dem Upgrade die bisherige Software, beide Datenbanken, die Konfiguration
und die zugehörigen Schlüssel sichern. Die Anwendung für das Wartungsfenster
stoppen. Zuerst eine getrennte Wiederherstellung mit dem bisherigen Stand
prüfen. Migration nur mit einer neuen Instanz durchführen und danach alle
Browser neu laden. Bei Fehlern den alten Stand aus dem passenden
Sicherungspaar wiederherstellen. Der Rückweg über eine ältere Anwendung
allein ist nicht vorgesehen.

Die Migration prüft alle vorhandenen Dokumente und übernimmt sie zunächst
in Quarantäne oder als gesperrt. Unlesbare verschlüsselte Dateien können
die Migration abbrechen. Die Prüfungen und der Aufbau der Protokollkette
benötigen bei großen Beständen ein gemessenes Wartungsfenster. Bestehende
Konten behalten ihre bisherigen Berechtigungen. Nach erfolgreicher Migration
die Dateianzahl und Eingänge, Anmeldung, Rollen, Akten, Suchfunktion und
Integritätsprüfung kontrollieren. Die technischen Schritte zur
[Dokumentfreigabe](dokumente.md) und [Teameinschränkung](behandlungsteam.md)
werden separat ausgeführt.

Zusätzlich verschlüsselt sind die Behandlungszeit im Eintrag bzw. Entwurf,
Gründe für Aktenverknüpfungen und deren Aufhebung, Quellen und Begründungen
von Dokumententscheidungen sowie Gründe und Prüfvermerke zu Ausnahmen.
Zuordnungen, Versionen, Zeitstempel, Prüfstatus und SHA-256-Dateiprüfsummen
sind Metadaten. Gleiche Dateiinhalte können damit erkennbar sein.
Für Aktenprüfung und Ereigniskette werden gesonderte Schlüssel aus dem
Datenschlüssel abgeleitet. Der Schlüsselwechsel prüft die alte
Ereigniskette und versiegelt Protokoll und Lesepositionen mit dem
neuen Schlüssel. Extern verwahrte Vergleichswerte jeweils mit
Datum und zugehörigem Stand aufbewahren.

## Schema 8 und Nachschlagen von Personen

Beim Upgrade von Version 7 liest der [Indexaufbau](../server/directory.ts)
jeweils 200 vorhandene Personen in der Starttransaktion ein. Er bildet
Wortanfänge aus Vor- und Nachnamen, Geburtsdatum, Telefonnummer und E-Mail.
Für die Suche speichert PostgreSQL auf 22 Base64url-Zeichen gekürzte
HMAC-SHA-256-Werte und einen GIN-Index. Die Adresse, Versicherung und
Akteninhalte fließen nicht in diesen Index ein. Beim Ändern der Stammdaten
werden Index und verschlüsselte Felder in derselben Transaktion aktualisiert.

Gleiche Präfixe ergeben gleiche Indexwerte. Häufigkeiten, Ähnlichkeiten und
die Anzahl der Terme pro Person lassen Rückschlüsse zu. Die Daten bleiben
schutzbedürftig. Die Anwendung leitet aus dem Datenschlüssel für Suche und
Vorgangsvergleich unterschiedliche Schlüssel ab. Der Schlüsselwechsel
berechnet den Index neu und beendet die lokalen Sitzungen. Offene
Anmeldevorgänge verfallen. Bisherige Vorgangskennungen bleiben bis zur
regulären Bereinigung reserviert. Bei unklarer Speicherbestätigung vor
erneuter Eingabe den gespeicherten Stand prüfen.

Die [Wiederholungsprüfung](../server/operations.ts) speichert die verschlüsselte
Antwort, einen HMAC über die Anfrage und die Zuordnung zu Konto, Sitzung,
Zeitpunkt und Vorgang. Ein neuer erfolgreicher Schreibvorgang mit Kennung
löscht ältere Quittungen nach 24 Stunden. Ohne neue Vorgänge können die
Quittungen länger bestehen bleiben. Auch Freigabezeiträume der Vertretung
und die Zuordnung von Berichtigungen zum Original sind lesbare Metadaten.

Für das Upgrade beide Datenbanken, Quellstand und Konfiguration getrennt
sichern, die alte Anwendung beenden, ausreichend freien Speicher für Index
und Transaktionsprotokolle bereitstellen und nur eine Instanz starten.
Nach erfolgreichem Start Schema 8, Anzahl der Personen, Treffer über alte
Namen, Terminkalender und Anmeldungen kontrollieren. Alle Browser neu laden.
Für eine Rückkehr den alten Stand gemeinsam mit seinen Sicherungen verwenden.

## Bestehende Daten

Die Schemaumstellung auf Version 7 verschlüsselt bestehende Datensätze
in Gruppen von 200 innerhalb der Starttransaktion. Vorher mit der bisherigen
Version die Konfiguration, Quellversion und beide Datenbanken sichern und
ausreichend Platz für Transaktionsprotokolle vorsehen. Für den Umstieg die
alte Anwendung stoppen, nur eine neue Instanz starten und den erfolgreichen
Abschluss prüfen. Bei einem Fehler wird die Transaktion zurückgerollt.
Eine Rückkehr zu einer älteren Anwendungsfassung erfordert den passenden
alten Datenbankstand.

Alte physische Datenblöcke, PostgreSQL-Protokolle, Snapshots, Exporte und
bestehende Klartextbackups werden durch diese Migration nicht bereinigt.
Zusätzlich sind verschlüsselte Datenträger, geschützte Endgeräte, die
[HTTPS-Konfiguration](https.md), ein geschützter Schlüsselbestand und
[getrennte verschlüsselte Sicherungen](wiederanlauf.md) einzuplanen.
Die lokale Testinstallation aktiviert keine systemweite Datenträger-
oder Netzwerkverschlüsselung.
