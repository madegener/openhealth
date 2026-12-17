# Heilmittelprüfung für die Physiotherapie

Für die ärztliche Ausstellung von Muster 13 gibt es einen eigenen [Umsetzungsplan zur Heilmittelverordnung](heilmittelverordnung.md) mit [KBV-Prüfmatrix](heilmittelverordnung-pruefmatrix.md).

**Nur für synthetische Fälle.** Dieses optionale [Modul](../modules/remedies/manifest.json) prüft eine abgeschlossene Serie und spielt den Austausch mit einer lokalen Gegenstelle durch. Die Testdatei ist ein eigenes JSON-Format. Die technischen Vorgaben, Schlüssel, Annahmestellen und Partnerprüfungen für den [Datenaustausch nach § 302 SGB V](https://www.gkv-datenaustausch.de/leistungserbringer/sonstige_leistungserbringer/sonstige_leistungserbringer.jsp) stehen aus. Es gibt keinen Versand, keinen Zahlungseingang und keine automatische Übernahme in die Privatabrechnung.

## Schnellstart mit fertiger Serie

Unter **Generalprobe → Datenumzug → Eigene JSON-Datei prüfen** den
[Testfall Robin Übungsfall](examples/heilmittel.json) auswählen. Er benötigt
Physiotherapie 1.1.0, das Testkonto `admin@openhealth.local` und zwei freie
Termine im Raum West (02.02. und 09.02.2026, jeweils 10:00 bis 10:30 Uhr).
Die Vorschau erwartet eine Person, zwei Termine und fünf Moduleinträge.
Nur bei acht passenden Zeilen in einer Testinstallation bestätigen.
Beim erneuten Prüfen sind alle acht Zeilen bereits vorhanden.
Dann **Patienten → Robin Übungsfall → Heilmittel** öffnen und ab Schritt 3
fortfahren. Die Prüffreigabe entsteht ausschließlich durch die bedienende
Person.

## Eine Serie prüfen

1. **Module → Physiotherapie** in Version 1.1.0 aktivieren. Dann **Heilmittel → Installieren → Aktivieren** wählen. Änderungen am Katalog und zusätzliche Angebote außerhalb der eingeschränkten Pilotsimulation erproben.
2. In einer erwachsenen Testakte eine [Physiotherapieserie](physiotherapie.md) mit Verordnungsdatum 30.01.2026 anlegen. Zwei Einheiten Krankengymnastik am 02.02. und 09.02.2026 dokumentieren und bestätigen. Einen Bericht zuordnen und die Serie abschließen. Für einen Prüflauf müssen alle Einheiten belegt und alle Termine geklärt sein.
3. In der Akte **Heilmittel** öffnen. Serie, Nachträge, Verordnungsart, Position und Zuzahlungsstatus abgleichen. Für das Beispiel **Regulär**, **Pflichtig**, X0501 und den Hausbesuch X9950 ausschließlich für den ersten Tag wählen. Nur verordnete, erbrachte und bestätigte Besuche angeben.
4. **3 Positionen prüfen** öffnen. Zweimal 29,63 € und einmal 22,78 € ergeben 82,04 €. Die Zuzahlung beträgt 10,00 € plus zweimal 2,96 € plus 2,28 €, zusammen 18,20 €. Der rechnerische Rest beträgt 63,84 €. Mit den Testunterlagen vergleichen und **Prüffassung freigeben** wählen.
5. Über **Testdatei herunterladen** die Datei lokal speichern. Sie enthält eine zufällige Vorgangskennung, die Fassung, das Verordnungsdatum, Leistungstage, Positionen, Berechnungsstand und Beträge. Namen, Patientenkennung, Geburtsdatum, Befreiungsbeleg und Sitzungsinhalte werden nicht ausgegeben. Die Zeitangaben können trotzdem Rückschlüsse ermöglichen. Datei geschützt ablegen.

## Rückfrage und Korrektur testen

Im Quellverzeichnis mit installierten Entwicklungsabhängigkeiten die heruntergeladene Datei als `ausgabe.json` bereitstellen. Die Gegenstelle prüft Kennung, Aufbau, SHA-256, Reihenfolge, Positionspreise und Centbeträge. Sie schreibt genau eine neue Antwortdatei. Prüfsumme und Kennung dienen dem Abgleich und belegen keine Identität.

```sh
node --import tsx scripts/remedy-lab.mjs ausgabe.json rueckfrage.json abweisen
```

Unter **Lokale Testrückmeldung** die Datei auswählen, die Entscheidung gegenlesen und **Rückmeldung übernehmen**. Nach Abweisung oder begründeter Rücknahme ist eine neue Fassung mit Korrekturgrund möglich. Eine falsch erfasste Zahlungspflicht beispielsweise mit den Testunterlagen abgleichen, berichtigen und die neue Fassung nach Prüfung herunterladen.

```sh
node --import tsx scripts/remedy-lab.mjs korrigiert.json antwort.json pruefen
```

Die neue Antwort übernehmen. Eine Antwort mit fremder Kennung oder abweichender Prüfsumme wird abgewiesen. Die Annahme beendet den lokalen Lauf. Bei späteren Abweichungen manuell klären. Der Verlauf bleibt in verschlüsselten Moduleinträgen erhalten. Das [Ausstiegsarchiv](ausstieg.md) enthält auch die technischen Prüfdaten. Keine direkte Änderung oder Neuanlage über generische Formulare oder Import.

## Geprüfte Teilmenge

- Eine Position je Serie und höchstens ein Besuch je Leistungstag. Ein bis 30 unterschiedliche Tage. [Preis- und Zuzahlungsspalten der Anlage 2, Stand 01.01.2026](https://www.gkv-spitzenverband.de/media/dokumente/krankenversicherung/ambulante-leistungen/heilmittel/vertraege-125abs1/physiotherapie/20251201-physiotherapie-vertrag-125-anlage-2-barrierefrei.pdf) für X0501, X1201, X0106, X0205, X0201, X0202 sowie X9950 und X9951. Die Software begrenzt die Probe auf Leistungstage im Kalenderjahr 2026. Das Enddatum ist eine interne Prüfgrenze. Maßgeblich für die Probe ist der Leistungstag. [Katalog und Berechnung](../shared/remedies.ts).
- Regulärer Beginn binnen 28 Kalendertagen, bei Dringlichkeit binnen 14. Bei mehr als 14 vollständig behandlungsfreien Tagen verlangt die Probe eine dokumentierte Begründung. [Heilmittel-Richtlinie §§ 15 und 16](https://www.g-ba.de/downloads/62-492-3865/HeilM-RL_2025-05-15_iK-2025-08-05.pdf). Die Zeitgrenze ab Behandlungsbeginn beträgt im Test drei Monate bei bis zu sechs Einheiten, sonst sechs Monate. Grundlage ist die [Lesefassung des Physiotherapievertrags, § 7 Abs. 3a](https://www.gkv-spitzenverband.de/media/dokumente/krankenversicherung/ambulante-leistungen/heilmittel/vertraege-125abs1/physiotherapie/20220331-vertrag-lesefassung-stand-04-04-2022-telemedizinische-leistungen-physiotherapie.pdf#page=13). Zulässigkeit, Kürzel und Belege für Unterbrechungen bleiben eine fachliche Prüfung.
- Für Zuzahlungspflichtige verwendet das Modul die veröffentlichten Einzelbeträge und einmal 10 € pro Verordnung. Bei Minderjährigen und dokumentierter Befreiung rechnet die Probe mit null. Bei Volljährigkeit während der Serie wird die Ausgabe gesperrt. [§ 32 SGB V](https://www.gesetze-im-internet.de/sgb_5/__32.html) und [§ 61 SGB V](https://www.gesetze-im-internet.de/sgb_5/__61.html).
- Keine Blankoverordnung, kein Entlassmanagement, keine Doppel- oder Gruppenbehandlung und kein Tarifwechsel. Indikation, Vollständigkeit des Originals, Frequenz, Qualifikation, Berechtigung zum Hausbesuch und tatsächliche Befreiung prüft die Software nicht abschließend. Die Auswahl ist vor jedem weitergehenden Einsatz mit Fachpersonen und Vertragspartnern neu zu prüfen.

## Zugriff und Technik

Automatisch erhält die Praxisleitung Zugriff. Eigene Rollen benötigen `remedies.review.read`, Lesezugriff auf Stammdaten, Akte, Kalender und die fünf Physiotherapieformulare `series`, `session`, `proof`, `report`, `close`. Diese Rechte einzeln abwägen. Zusätzlich erfordern Befehle `core.records.write` und `remedies.review.write`, die Ausgabe auch `core.export.run`. Bei einem zwischenzeitlichen Nachtrag vor Ausgabe die alte Prüffassung zurückziehen und erneut abgleichen.

[API-Vertrag](../server/openapi-lab.json) · [API-Tests](../server/modules/remedies.test.ts) · [Browserablauf](../scripts/remedies-browser.mjs)
