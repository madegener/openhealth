# Wartung und dringende Korrekturen

Planungsstand 16. Dezember 2026. Dieser Entwurf gilt für den lokalen
Entwicklungszweig. Eine verantwortliche Organisation, ein verbindliches
Budget, öffentliche Kontakte und Verträge stehen noch aus.

| Stand | Geplanter Pflegeumfang |
| --- | --- |
| 10.0.0-alpha.1 | Aktuelle Laborfassung mit Schema 17 für die [Landesprobe](landesmodule.md). Echte Trägerschaft, Fremdprüfung und Freigabe offen. |
| 9.0.0-alpha.1 | Laborfassung mit Schema 17 für die [Entlassungsprobe](entlassung.md). Unabhängige Einrichtungen, reale Systeme und Sprachprüfung offen. |
| 8.0.0-alpha.1 | Laborfassung mit Schema 17 für [Haushalt und Terminabgleich](haushalt.md). Erprobung im Haushalt und mit einer Praxis offen. |
| 7.0.0-alpha.1 | Laborfassung mit Schema 17 für [Home und Terminfragen](home.md). Bedienung, unabhängige Prüfung und Erprobung mit Geräten offen. |
| 6.0.0-alpha.1 | Laborfassung mit Schema 17 für den [Praxiswechsel](unterlagenmappe.md). Abnahme mit Testpersonen und externer Praxissoftware offen. |
| 5.0.0-alpha.1 | Laborfassung mit Schema 17 für die [Modulübergabe](studio.md). Unabhängige Entwicklung und Abnahme offen. |
| 4.0.0-alpha.1 | Laborfassung mit Schema 17 für den [IT-Wechsel](it-wechsel.md). Erprobung auf konkreten Geräten, unabhängige Übergabe und Betriebsverantwortung offen. |
| 3.0.0-alpha.1 | Laborfassung mit Schema 16 für die [Standortprobe](standortprobe.md). Offene örtliche und unabhängige Abnahmen siehe [Roadmap](roadmap-stand.md). |
| 1.6.0-alpha.1 | Laborfassung mit Schema 15. [Freigabeumfang und offene Aufgaben](roadmap-stand.md). [Wartungsfenster](wartungsfenster.md) nur am isolierten Ersatzziel. |
| 1.5.0-alpha.1 | Laborstand mit Schema 14 für [Psychotherapie](psychotherapie.md) und persönliche Entwürfe. Ausgangspunkt für die Migrationsprobe. |
| 1.4.0-alpha.1 | Laborstand mit Schema 13 für [Praxisablauf](praxisablauf.md), [Tastaturprobe](tastatur.md), [Gerätevergleich](vergleichsmessung.md) und [SDK-Werkstatt](sdk-werkstatt.md). Nachweise mit der geprüften Version aufbewahren. |
| 1.1 bis 1.3 Alpha | Bestehende Laborstände für Migration und Rückweg. Keine eigene Wartungszusage. |
| 1.0.0-rc.1 | Referenz für den engen Physiotherapieablauf ab 15. Dezember 2026 bis zum nächsten ausgewiesenen Nachfolger. Fehlerkorrekturen im jeweils jüngsten Prüfkandidaten. Monatliche Prüfung der Abhängigkeiten und erneute Ausfallprobe nach Änderungen am Betrieb. |
| 0.9 und älter | Vergleich, Übernahme und Rückweg mit passenden Archiven im isolierten Labor. Keine geplanten parallelen Korrekturzweige. |
| Pilot und stabile Versionen | Vor Beginn gesondert Laufzeit, Vorankündigung des Pflegeendes, unterstützte Plattformen und Erreichbarkeit vereinbaren. |

## Wechsel auf 10.0 Alpha

1. Für frühere Installationen die Schritte bis [9.0](#wechsel-auf-90-alpha)
   beachten. Bisherige Pakete, Schlüssel und Daten sichern und den
   Wiederanlauf in einem leeren Testziel prüfen.
2. Mit demselben Profil und Schema 17 den Kandidaten in einem getrennten
   Ziel aufbauen. Anmeldung, Kalender, Physiotherapieserie und die
   bisherigen Downloads prüfen.
3. Über **OpenHealth Studio → Connect & Research** die [Landesprobe](landesmodule.md)
   speichern. Die Übung mit den Daten des Pakets ausführen. Für einen
   Rückwechsel der Modulpflege den bisherigen Stand mit der geänderten
   Fassung vergleichen und die Vorversion wiederherstellen.
4. Zum Rückweg des Servers das bisherige Paket mit seiner Sicherung in ein
   leeres Ziel einspielen. Spätere Änderungen und Sperren prüfen. Für
   Übungsstände das zugehörige Offline-Paket behalten. Eine Änderung der
   Modulpflege in der Übung ändert keine Berechtigung im Praxisserver.

## Wechsel auf 9.0 Alpha

1. Für frühere Installationen die Schritte bis [8.0](#wechsel-auf-80-alpha)
   beachten. Bisherigen Stand samt Schlüsseln und Daten sichern und den
   Wiederanlauf in einem leeren Testziel prüfen. Mappen separat behalten.
2. Neues Paket im selben Profil mit Schema 17 einspielen. Anmelden,
   Patientenzugang und bisherigen Mappenleser prüfen. Die neuen Seiten
   für die [Entlassungsprobe](entlassung.md) und die [persönliche Übersicht](notfalluebersicht.md)
   herunterladen. Sie brauchen keine Daten aus der Praxis.
3. Pro Stelle einen eigenen Testbestand speichern und mit Kennwort wieder
   öffnen. Vor und nach einer Berichtigung aktuelle Fassung und ausstehende
   Belege abgleichen. Bereits ausgegebene Kopien separat ersetzen.
4. Zum Rückweg früheres Paket mit seiner Sicherung in ein frisches Ziel
   einspielen. Spätere Änderungen prüfen. Die neuen HTML-Dateien für die
   zugehörigen Übungsbestände aufbewahren. 8.0 liest diese Formate nicht.

## Wechsel auf 8.0 Alpha

1. Für frühere Installationen die Schritte bis [7.0](#wechsel-auf-70-alpha)
   beachten. Datenbank, Schlüssel und bisherigen Serverstand sichern. Die
   persönliche Datei mit ihrem Leser getrennt aufbewahren.
2. In einem leeren Testziel das bisherige Profil und Schema 17 verwenden.
   Den [Terminabgleich](terminabgleich.md) über das vorhandene Portal üben.
   Bei offenen Vorschlägen müssen Empfang und Testperson die bestätigte
   Zeit gemeinsam abgleichen. Nach einer Wiederherstellung neue Belege
   nach Rücksprache ausstellen, alte Zugänge bleiben gesperrt.
3. Über die Patienten-App die drei Offline-Dateien neu laden. Eine frühere
   Mappe öffnen und ohne Gerätezuordnung prüfen. Eine neu gesicherte
   Mappe im Format v3 mit dem aktuellen Leser wieder öffnen.
4. Steuerung vor der Änderung anhalten, aktuellen Plan manuell abgleichen
   und erst dann neu starten. Vor Gerätewechsel einen leeren Plan auf dem
   bisherigen Gerät einlesen. Dessen Verlauf und Zuordnung prüfen.
5. Für den Rückweg das frühere Paket mit seiner eigenen Sicherung in ein
   leeres Ziel einspielen. Spätere Änderungen, Belege und Vorschläge
   gesondert abgleichen. Für v3 den 8.0-Leser behalten. Gerätepläne aus einer
   älteren Datei nicht erneut ausführen.

## Wechsel auf 7.0 Alpha

1. Für frühere Installationen die Schritte bis [6.0](#wechsel-auf-60-alpha)
   beachten. Den alten Leser mit einer geprüften Kopie der persönlichen Datei
   behalten. Jede Mappe und ihren Zugang getrennt vom Praxisserver sichern.
2. In einem getrennten Wiederanlaufziel die neue App mit Schema 17 und
   gleichem Profil testen. Der bestehende Schalter „patientApp“ umfasst auch
   [Terminfragen](praxisfragen.md). Ohne diesen Bereich bleibt der Offline-Leser nutzbar.
3. Den Leser neu herunterladen und eine bestehende 6.0-Mappe öffnen.
   Tagebuch und Gespräch beginnen leer. Nach der ersten Sicherung die neue
   Datei erneut öffnen. Die innere Fassung v2 erfordert diesen Leser.
4. Eine Einladung ausstellen und mit einem Testtermin die Übergabe, die
   Wiederholung nach Abbruch, einen Widerruf und die Dokumentation prüfen.
   Nach bestätigter Wiederherstellung sind frühere Termincodes gesperrt.
   Die Zuordnung vor einer neuen Einladung erneut prüfen.
5. Für den Rückweg das passende 6.0-Paket und die ursprüngliche Sicherung
   in einem leeren Ziel verwenden. Vorher spätere Eingänge, Sperren, Freigaben
   und Aktenänderungen gesondert sichern. Ausgegebene Dateien bleiben lesbar.
   Eine mit 7.0 gespeicherte Mappe weiterhin mit dem neuen Leser öffnen.

## Wechsel auf 6.0 Alpha

1. Für frühere Installationen den Weg bis [5.0](#wechsel-auf-50-alpha)
   berücksichtigen. Sicherung und Wiederanlauf in einem getrennten Ziel prüfen.
2. Schema 17 bleibt erhalten. In der Testkopie den Download des Offline-Lesers
   prüfen. Die [optionale Ausgabe](mappen-ausgabe.md) nur mit eigenem
   Laborschlüssel einrichten und diesen getrennt sichern. Eine Änderung des
   Praxisschlüssels erfordert einen erneuten Vertrauensabgleich.
3. [Praxiswechsel](unterlagenmappe.md) mit erfundenen Daten testen.
   Die persönliche Datei, der getrennte Wiederherstellungsschlüssel und der
   Testbestand des Empfängers liegen außerhalb des Praxisservers.
4. Bei einem Fehler den früheren Stand mit passender Sicherung in ein neues
   Ziel einspielen. Spätere Änderungen, Sperren und Ausgaben abgleichen.
   Ausgehändigte Kopien bleiben auch nach dem Rückweg lesbar.

## Wechsel auf 5.0 Alpha

1. Für frühere Installationen die bisherigen Schritte bis [4.0](#wechsel-auf-40-alpha)
   berücksichtigen. Beide Datenbanken, Schlüssel und Konfiguration vor dem Wechsel
   [sichern und getrennt wiederherstellen](wiederanlauf.md).
2. Schema 17 bleibt erhalten. Server und Oberfläche auf dem Testziel gemeinsam
   wechseln. Den Stand der signierten Modulquellen und die Kompatibilität mit
   5.0 prüfen. Keine Version wegen der unveränderten Schemanummer überspringen,
   ohne die betroffenen Rechte und gespeicherten Manifeste zu prüfen.
3. [Studio](studio.md) zunächst mit dem Beispiel erproben. Installieren, aktivieren
   und zusätzliche Rollen einzeln erteilen. Platzgrenzen, frühere Rückmeldungen,
   Nachrücken, Modularchiv und Aktenkopie prüfen. Vor einem Modulupdate auch die
   Quellen des Moduls und die lokalen Abweichungen getrennt sichern.
4. Für den Rückweg den bisherigen Quellstand mit seiner Sicherung in ein leeres
   Ziel einspielen. Der ältere Server versteht das neue Manifestprofil nicht.
   Änderungen, Kontosperren und Rückrufe abgleichen, bevor ein Ziel wieder benutzt wird.

## Wechsel auf 4.0 Alpha

1. Von 1.5 oder 1.6 zuerst die früheren Checklisten berücksichtigen.
   Offene Eingaben und öffentliche Freigaben klären. Bisheriges Paket,
   beide Datenbanken, Konfiguration und Schlüssel [sichern und prüfen](wiederanlauf.md).
2. Den neuen Stand ausschließlich auf einem getrennten Ziel prüfen. Die
   [Schemaänderung](data-protection.md#umstieg-auf-schema-17) und die
   gewünschten [Funktionsschalter](it-wechsel.md#umfang-begrenzen) prüfen.
   Vor dem ersten Zugriff Signaturen, Spiegel und jüngste Sperrlisten getrennt abgleichen.
3. Alte und neue Konten, Sitzungssperren, Serien, archivierte Module,
   Wiederanlauf und Ausstieg nach dem [Übergabeplan](it-wechsel.md) testen.
   Für den Rückweg das bisherige Paket mit seiner Sicherung in ein neues
   Ziel einspielen. Spätere Änderungen, Rückrufe und Kontosperren nachführen.
   Den Altserver bis zur Entscheidung isoliert halten.

## Wechsel auf 3.0 Alpha

1. Im bisherigen Stand offene Tablet- und Erfassungsvorgänge klären.
   Beide Datenbanken, Quellstand, Konfiguration und Schlüssel gemeinsam
   [sichern und wiederherstellen](wiederanlauf.md). Für den Wechsel von 1.5
   die Schritte für 1.6 berücksichtigen.
2. Die [Migration auf Schema 16](data-protection.md#umstieg-auf-schema-16)
   nur auf einem getrennten Ziel durchführen. Vor dem Start die [sechs
   Erweiterungen](standortprobe.md#erweiterungen-einzeln-abschalten)
   und die Erreichbarkeit der beiden Portalpfade im Testnetz festlegen.
3. Raumkalender, Personal, bestehende Termine, Rollen und Archiv prüfen.
   Die Standortplanung erst danach einschalten. Eine neue Sicherung
   einschließlich der Erweiterungsdaten und den Offline-Ausstieg prüfen.
   Für den Rückweg den bisherigen Stand mit passender Sicherung auf einem
   leeren Ziel verwenden und spätere Änderungen getrennt abgleichen.

## Wechsel auf 1.6 Alpha

1. Die bisherige Installation vollständig [sichern und wiederherstellen](wiederanlauf.md).
   Die [Migration auf Schema 15](data-protection.md#umstieg-auf-schema-15)
   am Ersatzziel mit einem bestehenden Wartelistenwunsch prüfen.
2. Bei Einsatz der [Ergotherapie](fachmodule.md) das Modulupdate separat
   bestätigen und bisherige Ziele mit der zuständigen Person prüfen.
3. Offene Tablet-Bögen vor dem Wechsel abschließen oder abbrechen.
   Den optionalen [Community-Spiegel](community.md) separat sichern und
   vor erneuter Aktivierung den aktuellen Stand prüfen. Für den Rückweg
   das vorherige Paket mit seiner Sicherung auf einem frischen Ziel verwenden.

## Wechsel auf 1.5 Alpha

1. Den bisherigen Stand einschließlich beider Datenbanken, Schlüssel und
   Konfiguration [sichern und den Rückweg prüfen](wiederanlauf.md). Die
   Migration auf Schema 14 legt `module_drafts` an. Ein Rückwechsel auf
   Schema 13 erfordert den passenden früheren Sicherungsstand und den
   Abgleich aller späteren Eingaben.
2. Für [Psychotherapie 1.2.0](psychotherapie.md#modulupdate-auf-120) den
   separaten Modulwechsel, die bisherigen Rollenzuweisungen und die
   Sichtbarkeit von Wiedervorlagen in der [Kontingentliste](kontingentliste.md)
   mit erfundenen Daten prüfen. Die [Laborprobe](../server/psychotherapy.test.ts)
   ergänzt die technischen Tests. Die unabhängige Fachabnahme bleibt offen.
3. [Modulentwürfe](modulentwuerfe.md) vor und nach [Schlüsselwechsel](schluesselwechsel.md)
   und Wiederanlauf mit dem jeweiligen Testkonto vergleichen. Im
   [Offline-Gesamtausstieg](ausstieg.md) sind diese Entwürfe lesbar enthalten.
   Die passende Fassung des unabhängigen Lesers für Schema 11 bis 14
   getrennt vom Archiv aufbewahren.

## Dringender Fehler

1. [Vertrauliche Meldung](../SECURITY.md) entgegennehmen. Eingang,
   Auswirkung, betroffene Versionen und verantwortliche Personen festhalten.
   Bei möglichem Datenverlust, unberechtigtem Zugang oder falscher
   Zuordnung sofort betroffene Abläufe aussetzen und Ersatzverfahren klären.
2. Fehler isoliert mit synthetischen Daten nachstellen. Korrektur und
   Regressionstest erstellen. Zweite Person prüft Datenmigrationen,
   Berechtigungsänderungen und das Verfahren für den Rückweg.
3. [Freigabetest](freigabe.md) auf sauberem Stand ausführen. Änderungen,
   Einschränkungen, geprüfte Versionen und Fingerabdruck dokumentieren.
   Paket an der Freigabestelle signieren. Betroffene Standorte über
   vereinbarte Kanäle informieren und Empfang nachverfolgen.
4. Vor Ort Paket, Vertrauenskette und neuen Sicherungsstand prüfen.
   [Offline-Update](wiederanlauf.md#6--update-und-rückweg) und Abnahme
   im Wartungsfenster durchführen. Bei Fehler Rückweg, getrennten
   Abgleich und erneute Prüfung veranlassen.
5. Wirksamkeit, offene Standorte, Folgeprüfungen und Abschluss dokumentieren.
   Ausführliche Veröffentlichung mit den Verantwortlichen koordinieren.

## Kostenplanung

Als unverbindliches Rechenbeispiel für die zentrale technische Pflege
sind vier Personentage je Monat zu einem angenommenen Satz von 800 Euro
angesetzt. Zwei Tage entfallen auf Abhängigkeiten und Korrekturen,
ein Tag auf Regression und Wiederherstellung und ein Tag auf Dokumentation
und Freigabe. Das ergibt 3.200 Euro monatlich oder 38.400 Euro pro Jahr.
Die Annahmen sind keine Preisangabe und keine Finanzierungszusage.
Zusätzlich zu planen sind lokale Administration, Ersatzhardware,
Sicherungsmedien, Bereitschaft, größere Migrationen, unabhängige
Prüfungen sowie fachliche und regulatorische Pflege. Aufwand und
Finanzierung vor Ort sowie für das Gesamtprojekt getrennt bestätigen.
