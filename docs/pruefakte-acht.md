# Acht offene Entscheidungen für Deutschland

OpenHealth 10.0.0-alpha.1 · Stand 17.12.2026 · Interne Vorbereitung mit synthetischen Testfällen

**Was fehlt für eine Einreichung?** Die folgenden acht Punkte sind im Register weiterhin offen. Es fehlen insbesondere Entscheidungen zum tatsächlichen Produktumfang, Nachweise der Partner und eigenständig erstellte Fachunterlagen. Die Zuordnung zu einem Verfahren hängt vom Angebot ab. Einen Ausschluss schriftlich begründen. Es gibt keine automatische Freigabe und keinen Versand.

**Einstieg** · In OpenHealth unter **Module → OpenHealth Studio → Deutschland** die Übersicht **Acht offene Entscheidungen** aufklappen. **Beispiel für alle acht starten** setzt alle Angaben durch ein zusammenhängendes Beispiel für den 17.12.2026 neu. Eine vorhandene Mappe zuerst sichern. Für eigene Testfälle eine neue Mappe mit Prüftag und Build anlegen. Den Abschnitt **Vorprüfung und Entwürfe** am jeweiligen Punkt öffnen. Jede Anfrage lässt sich auch bei fehlenden Angaben als Textdatei laden.

**Belege** · Die acht Prüfpunkte haben zusammen 36 Plätze für Einzelbelege. Die Aufteilung ist eine interne Arbeitshilfe. Pro Rolle im selben Punkt eine eigene synthetische Testdatei bis 32 MiB verwenden. Dieselbe Datei erneut auswählen, um den SHA-256-Wert zu vergleichen. Erst nach Lösen der betreffenden Belege lassen sich gebundene Angaben ändern. Der allgemeine Beleg älterer Mappen zählt für keine dieser Rollen. Der Entwurf enthält die eingegebenen Angaben und Prüfsummen im Klartext. Dateiname und Dateiinhalt bleiben außerhalb der Mappe. Die Prüfung deckt versehentliche Änderungen ab. Sie kann eine gemeinsam manipulierte Datei und Prüfsumme, Aussteller, Unterschrift oder die inhaltliche Eignung eines Belegs nicht verifizieren. Ausschließlich erfundene Angaben verwenden.

## R2

**Hersteller und HZV-Vertragspartner** · Vor dem Partnertest eine Variante je Kasse, Region, Vertrag und Quartal festlegen. R1 erfasst die Teilnahme im Beispiel. R2 gleicht die Angaben mit R1 ab und prüft Zielbuild, Vertragsmodul, Freigabetext, Quartale des Anforderungskatalogs und des Prüfmoduls sowie Datum und Ergebnis des Tests. Zum Gegenversuch nur die Kasse in R1 ändern. Die Zuordnung muss scheitern.

**Offen** · Die reale Vertragsanlage, den verwendeten Stand von AKA und HPM, das Testprotokoll und die schriftliche Freigabe einschließlich etwaiger Listung beschaffen. Das HPM ist hier nicht angebunden. Ein gemeinsames Quartal ist eine Annahme der Übung. Für Vorabprüfungen und Ausnahmen die Partnerregeln anfordern. Die [HÄVG-Anleitung zum Prüfmodul](https://docs.haevg-rz.de/haevg-pruefmodul-anleitung/) beschreibt das Herstellerportal und den quartalsweise veröffentlichten Katalog.

## I2

**Hersteller und KIG** · Zuerst über S3 die betroffene Systemkategorie und Stufe klären. Das Labor betrachtet Stufe 3 mit ePA 3.1.3. Beide Läufe müssen unterschiedliche Systeme, denselben Zielbuild und erfolgreiche Ergebnisse aufweisen. Testtage und Titus-Eingang werden getrennt geprüft. Bei Release 2.0.4 den Eingang vom 30.11.2026 auf den 01.12. verschieben. Auch bei zwei rechtzeitigen Läufen muss die Vorprüfung dann scheitern.

| Suite | Start | Letzter dokumentierter Gültigkeitstag |
| --- | --- | --- |
| 2.0.3 | 02.11.2026 | 20.11.2026 |
| 2.0.4 | 10.11.2026 | 30.11.2026 |
| 2.0.5 | 23.11.2026 | Im Quellenstand offen |
| 2.0.6 | 07.12.2026 | Im Quellenstand offen |

**Offen** · [Aktuelles KIG-Verfahren und Releasefenster](https://www.ina.gematik.de/kompetenzzentrum/wirkungsfelder-im-ueberblick/konformitaetsbewertung/konformitaetsbewertung-im-rahmen-des-rollouts-der-epa-fuer-alle) vor Test und Upload prüfen. Aus einem fehlenden Enddatum folgt keine unbefristete Gültigkeit. Einzutragen sind der belegte Releasestand, beide Ergebnisdateien, die Einreichungsquittung und der Bescheid. Die Mappe erinnert an den Zeitpunkt 18 Monate nach Ausstellung. Maßgeblich sind Bescheid, Änderungen und aktuelle Vorgaben. Kein Zugang zu Titus und kein amtlicher Testlauf.

## S3

**Produktleitung und Integration** · Zwei Textentwürfe getrennt bearbeiten. Der Therapiefall übernimmt eine vorhandene Verordnung im Modul Physiotherapie 1.1.0. Das ärztliche Beispiel kombiniert Hausarztpraxis 1.0.0 mit Heilmittel verordnen 1.0.0. Die Anfragen nennen Referenzmodule, Formulare und Berechtigungen aus den Manifesten. Gleiche Lieferkennungen, gleiche Vorgangsnummern oder die Ausstellung in beiden Beispielen lösen einen Hinweis aus.

**Offen** · Pro Variante die tatsächliche Modulliste mit Versionsstand, Rollen, aktivierten und gesperrten Funktionen sowie einem Beispielablauf beilegen. HVS oder PVS, ePA, Pflichtschnittstellen, Stufen und Fristen schriftlich klären. Mischvarianten gesondert beurteilen. Zwei Liefernachweise und zwei schriftliche Auskünfte werden getrennt geführt. Siehe [GIGV § 13](https://www.gesetze-im-internet.de/gigv_2024/__13.html) und [§ 14](https://www.gesetze-im-internet.de/gigv_2024/__14.html).

## B2

**Abrechnung und Datenannahmestelle** · Genau einen Weg vereinbaren. Im Direktfall ist die Praxis selbst Absenderin, im zweiten Testfall übernimmt dies ein Rechenzentrum. Die Test-IK werden auf Form und Zuordnung geprüft. Eine technische Quittung reicht in der Simulation nicht aus. Nach einer Ablehnung müssen Berichtigung und fachliche Annahme zum überarbeiteten Dokument gehören.

**Formatwechsel** · Die [GKV-Veröffentlichung für sonstige Leistungserbringer](https://www.gkv-datenaustausch.de/leistungserbringer/sonstige_leistungserbringer/sonstige_leistungserbringer.jsp) nennt den Wechsel der technischen Anlagen 1 und 3. Im Testzeitraum ab Januar 2026 gilt bis 31.01.2027 Version 21. Vom 01.02. bis einschließlich 30.04.2027 sind 21 und 22 vorgesehen. Ab 01.05.2027 akzeptiert das Modell nur 22. Das Labor verwendet ein einheitliches Versionspaar und den Tag der Datenannahme. Aktuelle Kostenträgerdatei, mögliche Änderungen und Sonderfälle vor jeder tatsächlichen Abgabe prüfen.

**Offen** · Auftrag, Empfängerzuordnung, Transportzugang, Beleglauf und echte Rückmeldung nachweisen. Die Mappe prüft weder IK-Vergabe noch vollständige Nutzdaten und versendet keine Abrechnung. Siehe [§ 302 SGB V](https://www.gesetze-im-internet.de/sgb_5/__302.html).

## M2

**Regulatorische Prüfung** · Pro Funktion eine eigene Akte anlegen. Zuerst Zweckbestimmung, Anwender, Einfluss auf Entscheidungen und Bezug zu Proben bewerten. Erst nach einer gesonderten MDR-Qualifikation beide Zweige der Regel 11 durchspielen. Die Übung vergleicht Entscheidungsfolgen und Überwachung und übernimmt die strengere der beiden Modellklassen. Gegenprobe mit möglicher irreversibler Verschlechterung und Vorschlag IIa. Bei einem IVD beide MDR-Zweige ausnehmen und die IVDR-Klasse getrennt begründen.

**Offen** · Die Herstellerentscheidung über die Zweckbestimmung, die vollständige Regelbegründung und die fachliche Gegenprüfung fehlen. Zubehör, Kombinationen, Wechselwirkungen und weitere Regeln separat prüfen. Quellen sind [MDR, Anhang VIII, insbesondere Regel 11](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX%3A02017R0745-20260719) und [IVDR, Anhang VIII](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX%3A32017R0746). OpenHealth erhält dadurch keine Einstufung.

## M3

**Qualitätsleitung** · Für die in M2 bezeichnete Funktion je Risiko Gefährdung, Maßnahme, eigenen Wirksamkeitstest, Ergebnis, Restrisiko und Verantwortung erfassen. Ein fehlgeschlagener Test und eine doppelte Test-ID blockieren die interne Vorprüfung. Ein Wechsel zu IVDR verlangt im Modell eine Leistungsbewertung und eine erneute Festlegung des Verfahrens.

**Offen** · Die freigegebene Risikoakte einschließlich Wirksamkeitsnachweisen, die fachliche Bewertung, die Qualitätsakte, die begründete Verfahrenswahl und die technische Dokumentation beibringen. Den tatsächlichen Bedarf an einer Benannten Stelle einschließlich Sonderfällen klären. Die Laborprüfung beurteilt weder Studienqualität noch Restrisiko. Siehe [MDR, Art. 52 und 61](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX%3A02017R0745-20260719) sowie [IVDR, Art. 48 und 56](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX%3A32017R0746).

## M4

**Hersteller und Betreiber** · M2 und M3 vorprüfen. Die MDR-Übung plant für Klasse IIa einen Sicherheitsbericht spätestens nach 24 Monaten, für IIb und III nach 12 Monaten. Bei Klasse I den Überwachungsbericht bei Bedarf aktualisieren. Die Vigilanzübung trennt eine schwerwiegende Gefahr für die öffentliche Gesundheit, Tod oder unvorhergesehene schwerwiegende Verschlechterung und sonstige meldepflichtige schwerwiegende Vorkommnisse. Bei Kenntnis am 31.12. ergeben die modellierten Obergrenzen von 2, 10 und 15 Tagen den 02., 10. und 15. Januar.

**Offen** · Unverzüglich eskalieren. Die Obergrenzen sind keine Wartezeiten. Meldepflicht, Kenntniszeitpunkt, Kausalität, Sonderfälle und Meldeweg fachkundig bewerten. Erklärung und Kennzeichnung, Registrierung oder Begründung, Übergabe, Überwachungsplan mit Berichten und Meldeübung fehlen als echte Belege. Kein Meldedienst und kein IVDR-Fristenmodell. Siehe [MDR, Art. 83 bis 87](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX%3A02017R0745-20260719).

## M7

**Studienleitung** · Nur für eine eigene DiGA mit entsprechendem Antragsziel bearbeiten. Vergleichsversorgung und Intervention trennen, positiven Versorgungseffekt, Zielpopulation, primären Endpunkt und Messplan begründen. Register, Studienverlauf, Ergebnisveröffentlichung und Gültigkeit der beiden Nachweise bis zur Wiedervorlage prüfen. Ein Studienabschluss am 29.02.2024 führt im Test zur Zwölfmonatsmarke am 28.02.2025. Schutzgründe erfordern eine gesonderte Prüfung.

**Offen** · Studienprotokoll mit Registrierung, Auswertung und Veröffentlichung, Datenschutz und Sicherheit sowie Antrag mit laufenden Pflichten nachweisen. Das Labor bewertet weder den Versorgungseffekt noch die Zertifikate. Die Verordnung einer fremden DiGA unter V3 ist davon unabhängig. Siehe [DiGAV § 10, insbesondere Abs. 6](https://www.gesetze-im-internet.de/digav/__10.html) und [§ 139e SGB V](https://www.gesetze-im-internet.de/sgb_5/__139e.html).

## Reproduktion

**Technischer Anhang zu S3 und M3** · `node scripts/germany-evidence.mjs` prüft die drei Referenzmanifeste und führt die Tests zu Heilmittelkatalog, Stammdatenwechsel, Austauschlabor und Behandlungsserien erneut aus. Eine isolierte Testdatenbank über `TEST_DATABASE_URL` und der lokale HMV-Prüfbestand unter `tmp/hmv` oder `HMV_DATA_DIR` sind Voraussetzung. Der Anhang entsteht nur bei einem vollständigen Lauf mit den neun erwarteten Einzeltests. Der Stand vom 17.12.2026 enthält 55 bestandene Tests aus vier Dateien. Der Anhang ordnet neun davon konkreten technischen Risiken zu. Er nennt Dateipfade und SHA-256-Werte. Die fachliche Bewertung von Eintrittswahrscheinlichkeit, Schwere und Restrisiko ist offen.

| Funktion | Technische Gegenprobe | Nachweis im Anhang |
| --- | --- | --- |
| Muster 13 | Ungeeigneter Katalog, Vermischung von Verläufen, Mengenfehler und Berichtigung | T01 bis T05 |
| Laborimport | Mehrdeutige Zuordnung und fehlerhafte LDT-Lieferung im Austauschlabor | T06 und T07 |
| Physiotherapie | Ersatztermin bei zwei Serien, fremder Nachweis und veralteter Bericht | T08 und T09 |

Nach Installation der Projektabhängigkeiten erzeugt `node scripts/germany-kit.mjs` die lokale HTML-Mappe, die Datei `Beispiel-acht.json` und neun Textvorlagen im Unterordner `Entwuerfe`. Unter S3 entstehen zwei Dokumente. Die Vorlagen enthalten keine Empfängeradressen oder unterschriebenen Freigaben.

Die Regeln stehen in `shared/germany-review.ts` und `shared/germany-lab.ts`. Die Vorlagen stammen aus `web/src/germany-requests.ts`. Mit `node --import tsx --test web/germany-lab.test.ts web/germany-review.test.ts` lassen sich 44 automatische Prüfungen wiederholen. Nach dem App-Build und mit eigener Testdatenbank und Playwright prüft `node --import tsx --test scripts/germany-browser.mjs` vier Browserabläufe einschließlich Import, Dateivergleich, Schließschutz und mobiler Bedienung.
