# Prüfmatrix für Muster 13

[Zum Umsetzungsplan](heilmittelverordnung.md) · Stand 17. Dezember 2026 · [Anleitung, Ergebnisse und Lücken](heilmittelverordnung-praxis.md)

**Alle 23 Anweisungen wurden im lokalen Browserlauf ausgeführt.** Die [Einzelprüfung mit 39 Tests](heilmittelverordnung-abnahme.md) ergänzt diese Tabelle um konkrete Ergebnisse. Die unabhängige Abnahme der 39 Funktionen einschließlich der Querverweise bleibt offen.

Der [Anforderungskatalog 2.7](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/EXT_ITA_VGEX_Anforderungskatalog_Heilmittel.pdf) enthält ab Seite 5 insgesamt **39 Pflichtfunktionen**. Das [Prüfpaket 2.5 vom 14.10.2026](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/KBV_ITA_AHEX_Pruefpaket_Heilmittel.pdf) enthält **8 Fälle mit 23 Anweisungen**. Die Listen unter den Anweisungen benennen 23 unterschiedliche Funktionen ausdrücklich. Die anderen 16 benötigen ebenfalls Nachweise. Eine Nennung belegt noch keine vollständige Abdeckung. Die Beispielnummern auf Katalogseite 4 zählen nicht mit.

## Daten für den ersten Testlauf

Die [Prüfsummen](heilmittelverordnung.sha256) beziehen sich auf die beiden PDFs und die folgenden fünf [KBV-Testarchive](https://update.kbv.de/ita-update/Abrechnung/Pruefverfahren/). Am Stichtag waren alle fünf abrufbar. Die ZIP-Inhalte ließen sich fehlerfrei lesen und als XML einlesen. Geprüft wurden außerdem die zehn unterschiedlichen ICD-Angaben aus den Fällen gegen die Prüfdatei sowie ausgewählte Versichertenfelder beider Testpersonen gegen S. 7–8. Die Druckfelder wurden digital geprüft. Als sechstes Testarchiv wird ergänzend der Kostenträgerstamm verwendet. Dessen Prüfsumme ist im Importer und im Bericht dokumentiert.

| Prüfmaterial | Beobachtung und Konsequenz |
| --- | --- |
| `74E20401.sdhm.prf.zip` | SDHM 2.03, fünf Bereiche und 40 Diagnosegruppen. Die [aktuelle Schnittstellenbeschreibung](https://update.kbv.de/ita-update/Stammdateien/SDHM/) ist 2.10. Beide Stände gezielt unterstützen. |
| `74E20401.sdhma.prf.zip` | SDHMA 1.30 für BVB und LHM. Sekundärcode, Region, Alter und Zeitraum getrennt auswerten. [Schnittstelle](https://update.kbv.de/ita-update/Stammdateien/SDHMA/) |
| `99E20401.sdhmbv.prf.zip` | SDHMBV 1.0 für die Blankoentscheidung. Im regulären Datenbestand die [GKV-SV-Datei](https://www.gkv-datenaustausch.de/leistungserbringer/aerzte/aerzte.jsp) verwenden. |
| `74E15101.sdicd.prf.zip` | Die ICD-Prüfdatei 2.3 weist als Zeitraum das erste Quartal 2017 aus. Nur als explizite Prüffassung laden. Für reguläre Stände [SDICD](https://update.kbv.de/ita-update/Stammdateien/SDICD/) und die datumsbezogene Gültigkeit prüfen. |
| `74E16101.sdkt.prf.zip` | SDKT 1.02 mit 57 Kostenträgern und 89 IK im Prüfbestand. Die GKV-Simulation nutzt den separat geprüften Stand 1.05. |
| `VSD_5.2.0_Testfaelle_V2.3.zip` | XML_22 für PF01, PF06 und PF07. XML_05 für PF02 bis PF05. Jeweils PD, VD und GVD berücksichtigen. XML-Import nur in der Testumgebung, alternativ Ersatzverfahren. |

Für den lokalen Lauf den 16.12.2026 als reproduzierbaren Ausgangstag verwenden. Die Praxisangaben und Prüfpreise aus dem Paket (S. 8–9) laden, Preisanzeige aktivieren und Historie vor PF01 leeren. PF01 bis PF08 der Reihe nach im selben isolierten Bestand ausführen. Für einzelne Entwicklungstests kann der jeweilige Vorzustand nachgestellt werden. Das spätere Prüfdatum und die zulässigen Dateistände vor Einreichung bestätigen, insbesondere wegen der Altersgrenzen von XML_22.

## Pflichtfunktionen und zusätzliche Tests

Die Seitenzahlen beziehen sich auf den [Katalog](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/EXT_ITA_VGEX_Anforderungskatalog_Heilmittel.pdf). Die Spalte „Genannt in“ enthält die Nummern der Prüffälle, in deren Funktionslisten die ID ausdrücklich steht. **Eigentest** markiert die 16 übrigen IDs. Jede Zeile benennt mindestens einen Testschwerpunkt. Vor der Abnahme auch die Unterpunkte, Ausnahmen und wörtlich vorgegebenen Meldungen mit der Originalfassung vergleichen.

| ID | S. | Genannt in | Prüfschwerpunkt |
| --- | --- | --- | --- |
| P1-03 | 5 | Eigentest | Auslieferung ohne Nutzervorgaben. Ausschließlich Bereich, Hausbesuch und Bericht aktiv für alle Patienten vorbelegen und je Verordnung ändern lassen. |
| P1-04 | 5 | Eigentest | Nach Aktualisierung bleiben die persönlichen Einstellungen erhalten, bei einem anderen Konto gelten dessen eigene Werte. |
| P1-05 | 5–6 | Eigentest | Ablauf ohne Werbeunterbrechung demonstrieren. OpenHealth plant hier keine Werbung. |
| P2-01 | 7–8 | Eigentest | Gültige SDHM laden, Version sichtbar machen, inhaltliche Änderungen ausschließen. |
| P2-03 | 8 | Eigentest | [Heilmittel-Richtlinie](https://www.g-ba.de/richtlinien/12/) samt Anlagen als aktuelle lokale PDF öffnen, auch ohne Internetverbindung. |
| P2-04 | 9 | Eigentest | Den gültigen ICD-10-GM-Bestand der KBV unverändert einbinden, Stand anzeigen und Jahreswechsel testen. |
| P2-06 | 10–11 | Eigentest | SDHMA mit Stand sichtbar und unverändert verfügbar halten. Dieselbe Eingabe mit unterschiedlichem Geltungsdatum prüfen. |
| P2-08 | 11 | Eigentest | Aktuellen Anhang zu besonderen Verordnungsbedarfen aus der Anwendung öffnen und Stand mit der [KBV-Diagnoseliste](https://www.kbv.de/praxis/verordnungen/heilmittel) abgleichen. |
| P2-02 | 12 | Eigentest | Gültige SDHMBV unverändert einbinden und Stand anzeigen. Prüffassung gegen Austausch durch reguläre Daten absichern. |
| P3-01 | 13–14 | 03 | Genehmigungen mit Kasse, ICD, Gruppe, optionalen Mitteln und Ablauf oder unbefristeter Geltung anlegen und bearbeiten. Bei Fusion erhalten, bei echtem Kassenwechsel, Auflösung und ungültiger Kennung neu bewerten. [KVDT P2-220, P2-230, P2-260](https://update.kbv.de/ita-update/Abrechnung/KBV_ITA_VGEX_Anforderungskatalog_KVDT.pdf#page=45) berücksichtigen. |
| P3-02 | 14–15 | 08 | Alle Daten nach Absatz 2, einschließlich Mittelarten, Kennzeichen, Freitext, Akutereignis, Genehmigung und Storno, nach dem Neuladen in der richtigen Akte wiederfinden. |
| P3-03 | 15 | Eigentest | Gesamte Verordnung stornieren, Datum und Historie erhalten, aus der Statistik entfernen. |
| P3-10 | 18 | Eigentest | Prüfen, dass genau ein Bereich aus fünf ausgewählt oder über die Diagnosegruppe ermittelt wird. |
| P3-04 | 18–19 | 01 | Angaben einer Vorverordnung ohne Ausstellungs- und Stornodatum übernehmen und ändern. Stammdaten und BVB/LHM neu prüfen. Historie vor Oktober 2020 lesbar halten. |
| P3-06 | 19–20 | 01 | Manuelle ICD-Eingabe, Suche, Übernahme aus der Akte und Rückübernahme testen. Zweitcode priorisieren und Paare auch in umgekehrter Reihenfolge einschließlich Präfixregeln erkennen. |
| P3-12 | 20 | 01, 03 | Diagnoseklartexte einfügen, ersetzen, mit Aktenbefunden und Freitext kombinieren. Die vorgeschriebenen Trennzeichen im Druck prüfen. |
| P3-07 | 21 | 01 | Gruppen mit und ohne Bereich filtern. Erforderlichen, fehlenden ICD-Code mit Sperre testen. Hinweise für UI1 und UI2 gesondert prüfen. |
| P3-08 | 21–22 | 01, 02, 04 | Zugeordnete Buchstaben mit editierbarem Klartext oder zugelassene individuelle Angabe anbieten. Fehlende Auswahl und fehlenden individuellen Text unterschiedlich behandeln. |
| P3-09 | 22–24 | Eigentest | Nach Abbildung 2 Person, LANR, Abstand zur letzten Verordnung, Gruppe, ICD-Dreisteller der Erstverordnung und Blankowechsel prüfen. Grenztage um sechs Kalendermonate und zwei gleichzeitige Fälle testen. |
| P3-16 | 24–25 | 06 | Indikation, Alter, fehlende Kriterien, Dialogtext, Wechsel und erneute Abfrage prüfen. Blanko mit Mengen oder Frequenz darf nicht abgeschlossen werden. |
| P3-19 | 25–26 | 01 | Nur gruppenbezogen verfügbare Mittel und zulässige Kombinationen anbieten. Auch eine manipulierte API-Anfrage abweisen. |
| P3-21 | 26–27 | 01, 02, 03 | Bis zu drei vorrangige Mittel je nach Bereich. Alter, unvollständiges Geburtsdatum, erforderliche Diagnosen, podologische Symptomzuordnung und Freitextüberlauf prüfen. |
| P3-22 | 27–28 | 01 | Bei Physio- und Ergotherapie höchstens eine zulässige Ergänzung in der richtigen Zeile anzeigen. |
| P3-23 | 28 | 01 | Isolierte Elektrotherapie, Elektrostimulation oder Ultraschallwärme nur bei passender Physiotherapiegruppe erlauben und weitere Mittel ausschließen. |
| P3-24 | 28–29 | 01 | Standardisierte Kombination ohne Angabe oder mit mindestens drei Bestandteilen. Ein und zwei sperren, mehr als drei zulassen. Umbruch und Mengenzeile prüfen. |
| P3-25 | 29–30 | 01 | Auswahl nach numerischer SDHM-Reihenfolge sortieren. Bei Kombinationen vorrangige Mittel zuerst anzeigen. |
| P3-37 | 30 | 03 | Genehmigung spätestens bei der Mengeneingabe erfassen, ICD und Gruppe mitnehmen. Bei zwei Codes auch nur einen übernehmen können. Kennzeichnung sofort aktualisieren. |
| P3-11 | 30–38 | 01, 02, 03, 06, 07 | Einzelüberschreitung korrigieren, unzulässige Summe sperren, Orientierung nur melden. Ergänzungen, Massage, Kombination, Alter, zwei Fälle und wochenbezogene Ausnahmen gesondert testen. |
| P3-13 | 38–39 | 01, 02, 03, 07 | Richtlinienwert, Alternativen, Einzelwert und Spanne je Frequenztyp prüfen. Bei SAS, CF, UI1 und UI2 auch leere Frequenz zulassen. |
| P3-14 | 39–40 | 01 | Hausbesuch mit exklusiver Ja/Nein-Auswahl und übersteuerbarer Vorgabe prüfen. |
| P3-15 | 40 | Eigentest | Therapiebericht anfordern, Vorgabe übersteuern und Ausdruck prüfen. |
| P3-17 | 40 | Eigentest | Dringlichkeit innerhalb von 14 Tagen separat schaltbar machen und Kennzeichnung auf dem Vordruck prüfen. |
| P3-18 | 41–44 | 01, 03, 04, 05, 07, 08 | BVB, LHM und individuelle Genehmigung getrennt anzeigen. Alter, Region, kombinierte Codes, mehrere Treffer, fehlendes oder abgelaufenes Akutereignis testen. |
| P3-20 | 44 | 04 | Freitext und Aktenübernahme für Therapieziele, Befunde und Hinweise ermöglichen. Leeres Feld zulassen. |
| P3-05 | 45 | 03 | Für Speichern und Drucken dieselben feldgenauen Hinweise prüfen. Ohne spezielle Sperre Fortsetzen erlauben. Vorrang der ausdrücklichen Einzelregeln etwa bei erforderlichem ICD aus P3-07 und P3-21 prüfen. |
| P3-38 | 45–46 | Eigentest | Alle einschlägigen Pflichten der [Formularbedruckung](https://update.kbv.de/ita-update/Abrechnung/KBV_ITA_VGEX_Anforderungskatalog_Formularbedruckung.pdf) als eigene Teiltests erfassen. Personalienfeld, zweite Namenszeile, Stempel und Positionen am Testdruck nachmessen. |
| P3-35 | 47 | 01 | Preise nach Position zuordnen und mehrere Positionen addieren. Anzeige abschalten, Quelle und Stand zeigen, lokale Änderungen und Rückfrage vor Überschreiben beim Update testen. |
| P3-34 | 47–49 | 08 | Eigene Gesamt- und Patientenübersicht mit neun Mindestangaben, Detailansicht, Summen, Kostenhinweis und 16 kombinierbaren Filter- bzw. Sortierkriterien testen. Aktive Filter anzeigen und mit einer Aktion zurücksetzen. |
| P3-36 | 49–50 | Eigentest | Alle oder ausgewählte dokumentierte Daten nach P3-02 in einer Tabellenkalkulation öffnen. Berechtigungen, Umlaute, führende Nullen und als Text erhaltene Formeleingaben prüfen. |

## Anweisungen und erwartete Ergebnisse

Die folgenden Erwartungen sind aus Katalog und Prüfdaten abgeleitete Testhypothesen. Maßgeblich bleiben alle Feldwerte und Texte der verlinkten Originale. Bei den vier unnummerierten Einzelanweisungen verwenden wir intern die Endung `.1`. **Druck** bedeutet hier einen Beleg der exakt geforderten Verordnung, sofern zulässig. Keine korrigierte oder gesperrte Fassung als erfolgreiche Vorgabe ausweisen. Bei Screenshots das ganze Anwendungsfenster und jede verlangte Maske und Meldung separat aufnehmen.

| Schritt | Seite | Was die Testperson vorführt und was zu prüfen ist | Nachweis |
| --- | --- | --- | --- |
| PF01.1 | 11–12 | Physiotherapie aus EX ableiten. KMT mit Zusatz zur Doppelbehandlung und Wärme je sechsmal, Symptome a und b, Hausbesuch und Preise prüfen. Die Verordnungsmenge ist 6. | Video und Druck |
| PF01.2 | 12 | Aus 1 nur Ultraschallwärme übernehmen bzw. auswählen. Alleinige ergänzende Verordnung über 6 Einheiten ohne vorrangiges Mittel zulassen. | Screenshots und Druck |
| PF01.3 | 12 | Aus 2 zur standardisierten Kombination wechseln. Ohne Einzelangaben sind 6 Einheiten möglich. | Screenshots und Druck |
| PF01.4 | 13 | Aus 3 nur zwei Bestandteile spezifizieren. Hinweis und Sperre, keine neue Verordnung. | Video |
| PF01.5 | 13 | Erneut aus 3 vier Bestandteile auswählen. Kombination und Namen über die vorgesehenen Zeilen ausgeben, Menge nur einmal. | Druck |
| PF01.6 | 13 | 5 wiederholen. Die zwei gültigen Kombinationen ergeben schon 12 Einheiten im Fall. Weitere 6 sperren. | Screenshots |
| PF01.7 | 14 | Fünfmal von 5 ausgehen. Je 3 + 3 vorrangige Einheiten und 6 ergänzende. Der Fall erreicht 54 gegenüber dem altersbezogenen Richtwert 50. Beim fünften Vorgang hinweisen und Abschluss erlauben. | Video des fünften Vorgangs und fünf Drucke |
| PF01.8 | 14–15 | Aus dem fünften Vorgang von 7 zu ZN wechseln. Bei einem Akutereignis vor einem Jahr entfällt die BVB-Kennzeichnung. Die Mengenregel für die Diagnosekombination separat anwenden. 37 bei maximal 3 pro Woche überschreiten 12 Wochen. Abschluss sperren. | Video |
| PF01.9 | 15 | Erneut vom fünften Vorgang aus 7 starten. 36 Einheiten bei derselben Frequenz ergeben genau 12 Wochen. Abschluss ermöglichen. | Screenshots und Druck |
| PF02.1 | 15–16 | Podologie, DF. Die Prüfdatei erlaubt Blanko allein über die Gruppe. Für die verlangte reguläre Verordnung darauf verzichten. Symptom b führt zur Nagelbearbeitung, 6 Einheiten im Abstand von 4–6 Wochen. | Screenshots und Druck |
| PF03.1 | 17 | Stimmtherapie ST3. Diagnose um Freitext ergänzen, zwei Positionen zu je 5, Tagesfrequenz. Fehlende Symptomauswahl melden und Fortsetzen erlauben. Bei gewählter individueller Symptomatik ohne Text wäre der Abschluss gesperrt. | Screenshots und Druck |
| PF03.2 | 18 | Aus 1 eine kassenspezifische Genehmigung während der Verordnung erfassen. Ende ein Kalenderjahr nach dem Verordnungsdatum setzen. Das feste Datum auf S. 18 ist im PDF gestrichen. | Video und Druck |
| PF03.3 | 18 | Aus 2 im Gültigkeitszeitraum neu verordnen. Die individuelle Genehmigung muss bereits beim Erfassen sichtbar sein. | Screenshots und Druck |
| PF04.1 | 18–19 | Bei Ergotherapie zuerst Bereich und ICD wählen. SB1 als LHM kenntlich machen. Individuellen Text, Einzel- und Gruppenbehandlung, Ergänzung, Therapieziel und Dringlichkeit prüfen. | Screenshots und Druck |
| PF05.1 | 19–20 | Die Tabelle nennt Physiotherapie und EX, obwohl der Fall im Abschnitt Ergotherapie steht. Zwei Codes in umgekehrter Reihenfolge zur SDHMA erkennen, Akutereignis innerhalb von drei Wochen und BVB zeigen. 20 vorrangige Einheiten bei 2 pro Woche ergeben 10 Wochen. | Video und Druck |
| PF06.1 | 21 | Bei der vorgegebenen ICD-Kombination und WS ausdrücklich entscheiden lassen. Blanko wählen. Aufdruck BLANKOVERORDNUNG, keine Einheiten oder Frequenz, keine alten Heilmittel. | Video und Druck |
| PF06.2 | 22 | Bei weiterhin passender Blankovorlage ohne erneute Eingangsfrage übernehmen. Manuell auf regulär wechseln. 3 + 3 sowie 6 ergänzend erlauben, Fallzuordnung neu ermitteln. | Video und Druck |
| PF06.3 | 22 | Bei Übernahme der regulären Vorlage erneut fragen. Regulär bleiben. 4 + 4 liegen über der WS-Grenze von 6. Summe melden und Abschluss sperren. | Screenshots |
| PF06.4 | 22–23 | Die Eingabe auf ein vorrangiges Mittel mit 7 und eine Ergänzung mit 7 ändern. Auf 6 und 6 begrenzen und die Korrektur zeigen. Die geforderte 7/7-Fassung nicht ausstellen. Siehe offene Auslegung unten. | Screenshots |
| PF07.1 | 23–24 | Ernährungstherapie SAS. LHM gruppenbezogen erkennen. 100 Einheiten mit leerer Frequenz zulassen. Ohne Wochenfrequenz keine Zwölfwochenrechnung. | Druck |
| PF08.1 | 24 | Alle tatsächlich ausgestellten Verordnungen aus den sieben Fällen mit Mengen und Preisen anzeigen. Bei Blanko bleiben beide Werte leer. | Screenshots |
| PF08.2 | 24 | PF04 direkt aus der Tabelle öffnen und die vollständige Dokumentation mit der ausgestellten Fassung vergleichen. | Screenshots |
| PF08.3 | 24 | Filter für BVB und LHM anwenden, Treffermenge und Summen prüfen. Auch einzelne Filter und Zurücksetzen testen. | Screenshots |

### Kontrollrechnung für PF08

Unter der Annahme, dass nur die oben mit Druck markierten Verordnungen abgeschlossen werden, ergeben sich folgende **eigene Vergleichswerte**. Beträge in Cent aus den Prüfpreisen berechnen. Zusätzliche ergänzende Mittel zählen beim Preis mit, bei der Verordnungsmenge zählt von den ergänzenden Mitteln nur eine isolierte Verordnung. Die Bestandteile einer standardisierten Kombination nicht einzeln bepreisen.

| Fall | Verordnungen | Menge | Prüfpreis in Euro |
| --- | ---: | ---: | ---: |
| PF01 | 10 | 90 | 3.317,85 |
| PF02 | 1 | 6 | 121,20 |
| PF03 | 3 | 30 | 1.393,80 |
| PF04 | 1 | 10 | 398,95 |
| PF05 | 1 | 20 | 666,60 |
| PF06 | 2, davon 1 blanko | 6 | 193,92 |
| PF07 | 1 | 100 | 5.555,00 |
| **Gesamt** | **19** | **262** | **11.647,32** |

Beispiel PF06.2 ergibt 3 × 21,21 € + 3 × 25,25 € + 6 × 9,09 € = 193,92 €. Der Browserlauf und der CSV-Export bestätigen die Vergleichswerte. Die fachliche Gegenprüfung steht aus. Keine der Summen als von der KBV veröffentlichte Lösung behandeln.

### Vor einer offiziellen Einreichung klären

1. **PF06.3 → PF06.4.** Die Referenz auf eine vorherige Verordnung widerspricht dem gesperrten Abschluss aus P3-11 (2). Im Labor den Eingabestand aus 3 im offenen Dialog für 4 weiterverwenden und den Unterschied dokumentieren. Mit der Prüfstelle klären, wie die Referenz nachzuweisen ist. Keine ungültige Verordnung als Vorlage in die ausgestellte Historie schreiben.
2. **PF01.7–9.** Beim Wechsel von EX zu ZN die unpassende Ergänzung entfernen. Im Teststamm heißt X1501 im Plural „Warmpackungen“, im Prüfpaket steht der Singular. Den Stammdatentext erhalten und die akzeptierte Darstellung abstimmen. Die Trennung zwischen P3-11 (1b, 10) und P3-18 (8) bei abgelaufenem Akutzeitraum fachlich gegenlesen lassen.
3. **PF08.3.** Die Kombination der beiden Filter für die Einreichung klären. Intern getrennte Trefferlisten sowie die Schnittmenge prüfen. Eine patientenspezifische Genehmigung als eigenständiges Merkmal führen.

### Belege für die Ergebnisprüfung

Gemäß [Prüfpaket, S. 4–10](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/KBV_ITA_AHEX_Pruefpaket_Heilmittel.pdf#page=4) für die lokale Generalprobe je Fall eine PDF von `PF01.pdf` bis `PF08.pdf` erzeugen. Innerhalb der PDF die Schritte beschriften und Screenshots jeweils vor den zugehörigen Ausdrucken anordnen. Die acht Videos gemäß Abbildung auf S. 6 separat vorsehen.

```text
PF01_1.mp4   PF01_4.mp4   PF01_7.mp4   PF01_8.mp4
PF03_2.mp4   PF05.mp4     PF06_1.mp4   PF06_2.mp4
```

Alle Prüfbelege direkt im Hauptverzeichnis von `Zert_495_<SystemID>.zip` ablegen. Die System-ID entspricht den letzten drei Stellen der Prüfnummer. Vollständigkeit, Öffnen aller Dateien, Abspielbarkeit, Lesbarkeit und die Obergrenze von 500 MB für sämtliche Prüfunterlagen kontrollieren. Interne Protokolle separat halten. Es erfolgt kein automatischer Upload.
