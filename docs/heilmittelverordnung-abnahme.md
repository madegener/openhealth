# Muster 13 · Einzelprüfung der 39 Pflichtfunktionen

**Technische Eigenprüfung vom 17.12.2026** für die simulierte Vertragsarztpraxis. Bezug sind der [KBV-Anforderungskatalog 2.7](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/EXT_ITA_VGEX_Anforderungskatalog_Heilmittel.pdf#page=5) und das [Prüfpaket 2.5](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/KBV_ITA_AHEX_Pruefpaket_Heilmittel.pdf). Die Prüfungen laufen mit synthetischen Akten. Es liegt keine KBV-Zulassung vor.

[Bedienung](heilmittelverordnung-praxis.md) · [Sollwerte und Einzelschritte](heilmittelverordnung-pruefmatrix.md) · [39 Einzeltests](../server/modules/hmv-catalog.test.ts) · [API](../server/modules/hmv.test.ts) · [Januarprofil](../scripts/hmv-regular.mjs) · [Browserablauf](../scripts/hmv-browser.mjs)

## Vorgehen und Ergebnis

Die Überschriften ab PDF-Seite 5 ergeben drei allgemeine Funktionen, sechs zur Datenversorgung und 30 zum Verordnungsablauf. Für jede ID ist in der Reihenfolge des Originals ein eigener automatischer Test vorhanden. Die Spalte AK bezeichnet die nummerierten Akzeptanzkriterien der jeweiligen Funktion. Ein Test prüft mehrere Eigenschaften. Die Tabelle grenzt die überprüften Eigenschaften ein. Ein grüner Test ersetzt weder eine unabhängige Prüfung aller Unterpunkte noch die physische Druckabnahme.

**Lauf mit beiden Datenständen** · 39 von 39 Einzeltests bestanden. Der zusätzliche Serverlauf für den Januar 2027 bestand ebenfalls. Im Browser wurden die 23 Anweisungen aller acht Prüffälle mit dem Prüfdatum 16.12.2026 ausgeführt. Die Prüfdaten ergeben 19 aktive Ausstellungen, 262 Einheiten und 11.647,32 € nach Prüfpreisen. Die Läufe überschneiden sich und werden nicht addiert.

## Einzelbefunde

| ID | S. | AK | Umsetzung und überprüfter Fall |
| --- | --- | --- | --- |
| P1-03 | 5 | 1–5 | [Vorgaben](../shared/hmv/preferences.ts) beginnen offen. Nur Bereich, Hausbesuch und Bericht gelangen als medizinische Vorgaben in jede neue Verordnung. Ein fremdes Dringlichkeitsfeld im Speicher wird verworfen. |
| P1-04 | 5 | 1 | Pro Benutzer-ID und Browser bleiben die Angaben bei erneutem Laden und Tarifwechsel erhalten. Im Browser wurden beide Preisentscheidungen bei erhaltenen persönlichen Angaben geprüft. Kein Geräteabgleich. |
| P1-05 | 5–6 | 1–2 | Keine Werbung. Die Tests prüfen eingebettete Inhalte und blockieren externe Abrufe im Verordnungsablauf. Arzneimittelwerbung ist nicht eingebunden. |
| P2-01 | 7–8 | 1–3 | [Import](../scripts/hmv-data.py) und [Server](../server/modules/hmv.ts) prüfen Eingangsdateien und erzeugte Kataloge. SDHM 2.03 mit 40 Gruppen und 2.10 mit 44 Gruppen, sichtbare Stände, falsche Prüfsumme, unbekanntes Profil und Datum außerhalb des Januarprofils geprüft. |
| P2-03 | 8 | 1–2 | Die beiden vollständigen G-BA-Richtlinien einschließlich Anlagen ab 05.08.2025 und 01.01.2027 sind vor Ort verfügbar. PDF-Kennung und Hash geprüft. Anzeige und Download unter **Vorgaben**. |
| P2-04 | 9 | 1–3 | SDICD 2.3 im Prüfprofil und 2.4 für 2027. Alle 15.931 Prüfwerte passen ins Feld. Unbekannte Codes sperren. Der Januarbestand enthält 16.905 Einträge. |
| P2-06 | 10–11 | 1–3 | SDHMA 1.30, getrennte Versionen mit 1.633 bzw. 1.699 Bedarfsregeln. Regionale und bundesweite Einträge sowie Stichtagsgrenzen geprüft. Die reguläre Vorversion für Dezember fehlt. |
| P2-08 | 11 | 1 | Original der [Rahmenvorgaben mit Anhang 1](https://www.kbv.de/documents/infothek/rechtsquellen/weitere-vertraege/praxen/verordnungen/rahmenvorgaben-wirtschaftlichkeitspruefungen.pdf#page=16) ab Seite 16 direkt in der Anwendung aufrufbar. Zusätzlich separate Diagnoseliste. Verwechslung der PDFs wird erkannt. |
| P2-02 | 12 | 1–3 | SDHMBV 1.0, sieben Prüfeinträge und 117 GKV-Indikationen. Die Gruppe SB1 unterscheidet die Profile. Keine Ersetzung der Prüfdatei durch den regulären Stand. |
| P3-01 | 13–14 | 1–6 | Genehmigungen mit Kasse, Codes, Gruppe, optionalen Mitteln, Vermerk und Frist. Die [Kassenprüfung](../shared/hmv/coverage.ts) erkennt Fusion, Auflösung, anderen Träger, ungültige Kennung, unzulässigen Abrechnungsbereich und Ablauf. Bearbeitung und Erhalt des alten Ausstellungsstands im Browser geprüft. |
| P3-02 | 14–15 | 1–4 | Getrennte Akten und Datenprofile. Die gespeicherte Fassung enthält Personalien, die vollständige Eingabe, interne Notiz, Zeilen, Bedarf, Genehmigung, Datum und Datenstand. Neuladen und Detailaufruf aus der Statistik in PF08. |
| P3-03 | 15 | 1–2 | Das Storno erhält die gesamte ursprüngliche Verordnung mit Stornodatum. API verweigert erneuten Druck. Statistik und Fallmengen schließen Stornos aus. |
| P3-10 | 18 | 1 | Exklusives Bereichsfeld, Ableitung aus allen Gruppen der fünf Bereiche. Eine abweichende Paarung aus Gruppe und Bereich wird zurückgewiesen. |
| P3-04 | 18–19 | 1–5 | Übernahme setzt Datum und Preise neu und prüft Bedarf und Genehmigung erneut. Storno gehört nicht zu den Eingabefeldern. Vor Oktober 2020 dokumentierte Altbelege sind mit Quelle und Text lesbar. Keine automatische Altsystemmigration. |
| P3-06 | 19–20 | 1–5 | Eingabe, Begriffs- und Codesuche, Übernahme in die Akte und zurück, bevorzugte Zweitcodes in beiden Richtungen, Präfixe und Hinweis bei Zweitcode. Kombinationsprüfung in PF05. |
| P3-12 | 20 | 1–5 | Die beiden ICD-Texte werden durch Semikolon getrennt. Eingabe ersetzen, ergänzen und mit Aktenbefunden verbinden. Der Drucktest prüft den vollständigen Text. |
| P3-07 | 21 | 1–5 | Alle Gruppen ohne Bereich oder gefilterte Auswahl. Die Gruppen UI1 und UI2 verlangen L60.0. Der Zehennagelhinweis ist rein informativ. Prüfung mit dem regulären Stand. |
| P3-08 | 21–22 | 1–4 | Katalogtexte aus Buchstaben, gemeinsame Auswahl und editierbare Ergänzungen. Ein individueller Befund ohne Text sperrt. Bei fehlender Auswahl bleibt ein Hinweis wie in PF03. |
| P3-09 | 22–24 | 1–5 | [Fallbildung](../shared/hmv/rules.ts) anhand Akte, LANR, Gruppe, Dreisteller der Erstverordnung, sechs Kalendermonaten ab letzter und Blankowechsel. Zwei Vorgänger und geteilte Folgeketten getestet. |
| P3-16 | 24–25 | 1–5 | Entscheidung nach Gruppe, Code, Codepaar und Alter, bei ungewisser Altersgrenze kein Angebot. Wechsel räumt die Therapiefelder. Blankoübernahme ohne neue Abfrage, erneute Entscheidung nach regulärer Vorlage. PF06 einschließlich Druck geprüft. |
| P3-19 | 25–26 | 1 | Nur passende Katalogmittel, Kombinationen und Bereiche. Manipulierte oder unvereinbare Mischungen sperren auch auf dem Server. |
| P3-21 | 26–27 | 1–8 | Eine oder drei Zeilen je Bereich. Tests für KG-ZNS, Geburtstag und unvollständiges Datum, DF-Symptom, erforderliche MLD-Diagnosen und zu langen Zusatz. Unzulässige ICD-abhängige Mittel sind mit Voraussetzungen einsehbar und nicht auswählbar. |
| P3-22 | 27–28 | 1–3 | Eine Ergänzung in Physio- oder Ergotherapie. Der Test prüft die eigene Zeile, unpassende Mittel und eine manipulierte Mehrfachangabe. |
| P3-23 | 28 | 1–3 | Nur als isoliert erlaubte Ergänzungen aus der Gruppe. Elektrotherapie, Elektrostimulation und Ultraschall mit eigener Menge, negative Gegenprobe mit Kälte und heißer Rolle. |
| P3-24 | 28–29 | 1–4 | Kombination allein oder mit mindestens drei einzeln gewählten Bestandteilen. Test mit null bis drei sowie allen verfügbaren EX-Bestandteilen. Druck mit Klammern, Trennzeichen, drei Zeilen und einmaliger Menge. Sehr lange Kombinationen müssen im Papiermaßstab beurteilt werden. |
| P3-25 | 29–30 | 1–2 | Numerische Reihenfolge für jedes Kapitel beider Stände geprüft. In der Auswahl der Kombination stehen die vorrangigen Mittel vor den ergänzenden. |
| P3-37 | 30 | 1–4 | Genehmigungsdialog vor der Mengeneingabe. Gruppe und Codes vorbelegt, einzelne Codes entfernbar. Treffer für zwei Gruppen und weitere Mittel gegen die individuelle Genehmigung geprüft. |
| P3-11 | 30–38 | 1–8, 10–11 | Einzelwerte und Ergänzung gemeinsam korrigierbar, überhöhte Summe gesperrt. Alters- und ICD-abhängige Orientierung, Massage und Standardkombination je Fall, 36 gegenüber 37 bei bis zu drei pro Woche sowie 18 gegenüber 19 bei 1,5 pro Woche. Nr. 9 ist unbesetzt. PF01 und PF06 prüfen die sichtbaren Reaktionen. |
| P3-13 | 38–39 | 1–3 | Richtwert, Alternativen und freie Werte. Drei Frequenztypen als Einzelwert oder Spanne, eine Nachkommastelle, fehlende Frequenz für SAS, CF, UI1 und UI2. |
| P3-14 | 39–40 | 1–4 | Exklusive Auswahl und übersteuerbare Vorgabe. Getrennte Kreuzpositionen für Ja und Nein geprüft. Bei offenem Feld gilt der Vollständigkeitshinweis. |
| P3-15 | 40 | 1–3 | Persönliche Vorgabe und individuelle Auswahl. Druck mit und ohne Kreuz in der Berichtszeile geprüft. |
| P3-17 | 40 | einzeln | Separater Schalter für Bedarf innerhalb von 14 Tagen. Ein- und Ausschalten und tatsächliche Kreuzposition geprüft. |
| P3-18 | 41–44 | 1–10 | Kennzeichen bei Gruppenauswahl und am Beleg. Zwei Akutdaten, mehrere Hinweise, umgekehrtes Paar, Altersunsicherheit, regionale Begrenzung, Gruppe allein, gleichzeitige Treffer und zeitlich abgelaufene Anerkennung geprüft. |
| P3-20 | 44 | 1–2 | Ziel, Befund aus der Akte und manuelle Ergänzung. Leeres Feld ohne Warnung und gesetzter Text im Druck geprüft. |
| P3-05 | 45 | 1–4 | Feldbezogene Hinweise und getrennte Bestätigung. Sonderregeln verhindern den Abschluss. Die Serverprüfung verwirft ungeprüfte Warnungen, das Speichern einer unvollständigen Arbeitsfassung bleibt möglich. |
| P3-38 | 45–46 | einzeln | [Testdruck](../server/modules/hmv-print.ts) gegen die Druckvorgaben digital geprüft. Personalien, Schrift, Stempel, ICD-Zusatzangaben, Nachweis, SKT, ASV und Testaufdruck siehe unten. Physischer Abgleich offen. |
| P3-35 | 47 | 1–8 | 19 Prüfpreise und 228 GKV-Positionen im Januarprofil. Einzelpreis, Positionssumme, eigene Änderungen, Anzeige, Herkunft und beide Updateentscheidungen geprüft. Zwei allgemeine MLD-Optionen ohne Positionsnummer haben einen offenen Preis. |
| P3-34 | 47–49 | 1–2 | Eigene aktive Belege, Aktenansicht, neun Mindestangaben, Summen, Detail und Kostenhinweis. 15 Kriterien und Datumsintervall sind kombinierbar. Bestandteile einer Kombination zählen nicht als einzeln verordnete Mittel. Zurücksetzen in PF08. |
| P3-36 | 49–50 | 1 | [CSV](../shared/hmv/statistics.ts) für die aktuelle Auswahl oder den gesamten berechtigten Eigenbestand einschließlich Stornodatum. Tests für Auswahlrechte, Zusatzdaten, UTF-8, Anführungszeichen und Formelpräfixe. Kennungen als Text importieren. |

## Querverweise und Grenzen

* Der [KVDT-Katalog 6.11](https://update.kbv.de/ita-update/Abrechnung/KBV_ITA_VGEX_Anforderungskatalog_KVDT.pdf#page=45) regelt in P2-220, P2-230 und P2-260 die hier relevanten Trägerwechsel. Bei Fusion bleibt die ursprüngliche IK auf dem Beleg. Für die Bedruckung zählt der Name der aufnehmenden Kasse. Eine Auflösung sperrt, eine abgelaufene IK erzeugt eine Warnung und begründet keine Genehmigung. Der Test arbeitet mit einer Praxis in KV 39 und einer Test-LANR. Eine ADT-Abrechnung ist nicht Teil dieses Moduls.
* [Formularbedruckung 1.37](https://update.kbv.de/ita-update/Abrechnung/KBV_ITA_VGEX_Anforderungskatalog_Formularbedruckung.pdf#page=5), P7-10 und P7-20, samt [Anlage 4a, Tabelle 13](https://update.kbv.de/ita-update/Abrechnung/KBV_ITA_VGEX_Mapping.pdf#page=26) bilden die Grundlage für 30 Stellen pro Zeile, 21 Stellen für die zweite Namenszeile, Courier mit zehn Zeichen pro Zoll und Vorrang der Straße vor dem Postfach. Der Test prüft die tatsächlichen PDFKit-Ausgaben und Positionen. P7-45 ist mit einer auf zwölf Stellen gekürzten FK 4124 abgebildet. Regionale SKT-Sondervereinbarungen wurden nicht geprüft.
* KP7-81 schützt die eGK-Adresse vor Änderungen. Bei Test-KVK bleiben abweichende Personalien und Anschriften beim Folgeeinlesen erhalten. P7-90 betrifft die Reihenfolge von Code, Sicherheit und Seite. KP7-90 und P7-100 betreffen Nachweis, Warnung und Kostenträgerabgleich je Quartal. P7-130 wird für ambulante ASV mit Teamnummer und optionalem Ersatzkennzeichen geprüft. Der Server sperrt Krankenhauskennzeichen in dieser Vertragsarztpraxis. KP7-30, KP7-31 und eine Krankenhaus-Pseudo-LANR setzen andere Versorgungsformen voraus. KP7-82, KP7-95 und die Vorgaben für andere Muster betreffen andere Formulare.
* Bei fehlenden Pflichtangaben gilt P3-05 mit ausdrücklicher Bestätigung. Bei konkreten Verboten aus P3-07 und P3-21 greift die speziellere Sperre. Diese Auslegung sowie die Fortsetzung von PF06.4 im offenen Vorgang sollten vor einer Einreichung mit der Prüfstelle geklärt werden. Die [weiteren Auslegungen](heilmittelverordnung-pruefmatrix.md#vor-einer-offiziellen-einreichung-klären) bleiben dokumentiert.
* Prüfdateien haben bewusst historische Gültigkeiten. Der am 16./17.12.2026 erreichbare [KBV-Download](https://update.kbv.de/ita-update/Stammdateien/KBV_Stammdateien/) enthielt nur das Paket 2027.1.4. Das feste Vergleichsprofil bleibt auf Januar 2027 begrenzt. Das [Automatikprofil](heilmittelverordnung-updates.md) verarbeitet alle sechs Datenbereiche für P2-01, P2-02, P2-04, P2-06, P3-35 und P3-38 und hat den gemeinsamen Zeitraum 01.01. bis 31.03.2027 ermittelt. Die zeitlichen Übergänge wurden mit synthetischen Lieferungen geprüft. Ein echter Jahreswechselvergleich mit einem freigegebenen Dezemberbestand bleibt offen. Die PDF-Referenzen für P2-03 und P2-08 werden weiterhin getrennt gepflegt.
* Die Druckansicht trägt eine Testkennzeichnung. PF01.5 und PF06.2 wurden zusätzlich gerendert und auf Umbruch, Personalien, Mengen und Kreuzpositionen angesehen. P3-38 erfordert noch den Maßvergleich auf einem physischen Muster 13 mit dem verwendeten Drucker. Auch das tatsächliche Einlesen von Karten, Echtdatenbetrieb und eine fachliche Zweitprüfung sind außerhalb des nachgewiesenen Umfangs.

## Wiederholung

Mit Node 24, einer eigenen PostgreSQL-Testdatenbank in `TEST_DATABASE_URL`, Python mit `pypdf` und dem Browser gemäß [Anleitung](heilmittelverordnung-praxis.md#prüfungen-wiederholen). Beim ersten Import ist Internet erforderlich. Die Tests selbst nutzen nur lokale Daten.

```sh
npm run hmv:data
npm run hmv:data -- --compare 2027-01-01
npm run build
npm run test:hmv:catalog > tmp/hmv/abnahme.log
python3 scripts/hmv-audit.py --results tmp/hmv/abnahme.log
npm run test:hmv
npm run test:release
npm run test:browser
```

Der [PDF-Abgleich](../scripts/hmv-audit.py) prüft den SHA-256-Wert des Katalogs, alle Überschriften ab Seite 5 gegen beide Tabellen und die Reihenfolge der Einzeltests. Mit Ergebnisdatei werden außerdem genau 39 erfolgreiche Kennungen und der erfolgreiche Januar-Servertest verlangt. Ohne Ergebnisdatei wird ausschließlich die Zuordnung geprüft. Der allgemeine Projekttest kann bei fehlenden lokalen Daten nur die Sperre prüfen. Für die Eigenprüfung mit Originaldaten ist der gezielte Kataloglauf maßgeblich.

### Prüfsummen weiterer Bezugsdokumente

| Quelle | SHA-256 |
| --- | --- |
| Formularbedruckung 1.37 | `734db509cda014926cba43dd4d8538ae1396660b9d89ad29ef538408f69e1ce2` |
| Anlage 4a, Mapping 1.19 | `3e7fba8cc2786d1c2571b64012218025487f131f4a51f3166ba16f7fe93c7c38` |
| KVDT 6.11 | `94aa793765f0406884a0154d7296de26e7f03c09a925b6257a9ea5ee83641f1c` |
| Rahmenvorgaben mit Anhang 1 | `c0e74b6b4f52cb78a7d0a476a013bb594545c8fe8ea47912f4411b8ca831d314` |
| SDKT-Prüfdatei | `64d631dac8d8caec725ede2a6b3526f7f3cbf157aa0416e3331b62cade62ad1b` |

Die weiteren Prüfsummen stehen im [Verzeichnis](heilmittelverordnung.sha256) und im [Importer](../scripts/hmv-data.py).
