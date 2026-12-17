# Ärztliche Heilmittelverordnung in OpenHealth

**Umsetzungsplan vom 16. Dezember 2026 · Nur synthetische Fälle · Lokales Prüfmodul umgesetzt, fachliche Abnahme und Zulassung offen**

[Einzelprüfung vom 17.12.2026](heilmittelverordnung-abnahme.md) · [Jetzt ausprobieren und Ergebnisse ansehen](heilmittelverordnung-praxis.md) · [Prüfmatrix mit allen 39 Pflichtfunktionen und 23 Anweisungen](heilmittelverordnung-pruefmatrix.md) · [Prüfsummen der Quellen](heilmittelverordnung.sha256) · [Bestehende Heilmittelprüfung](heilmittel.md)

**Ziel des Versuchs.** Eine Ärztin öffnet eine Testakte, stellt eine Verordnung auf Muster 13 aus, übernimmt sie für eine weitere Behandlung und findet beide Vorgänge in der Statistik wieder. Wir prüfen getrennt, ob OpenHealth die vorgeschriebenen Entscheidungen richtig trifft und wie sicher und schnell Menschen damit arbeiten. Die [KBV bewertet bei der Zertifizierung](https://www.kbv.de/praxis/digitalisierung/praxisverwaltungssystem) die vorgeschriebenen Funktionen. Die Bedienbarkeit müssen wir selbst messen.

**Erster Meilenstein ist Prüffall 06.** Die Ärztin trifft die Blankoentscheidung, wechselt bei der Folgeausstellung zur regulären Verordnung und versucht anschließend zwei verschiedene Mengenüberschreitungen. Die erste muss den Abschluss verhindern, die zweite eine sichtbare Wertkorrektur auslösen. Das lässt sich mit einer einzigen Testakte vorführen und prüft bereits Auswahl, Historie, Regeln, Ausgabe und Bedienung.

## Was die Quellen bestätigen

| Frage | Befund und Konsequenz |
| --- | --- |
| Muss jede Praxissoftware alle aufgeführten Zertifikate haben? | Für die KV-Abrechnung ist nach der [KBV-Abrechnungsrichtlinie, S. 2](https://www.kbv.de/documents/infothek/rechtsquellen/weitere-vertraege/praxen/elektronische-abrechnung/Elektronische_Abrechnung.pdf#page=2) entsprechend zertifizierte Software einzusetzen. Die [KBV-Verzeichnisse](https://update.kbv.de/ita-update/Service-Informationen/Zulassungsverzeichnisse/) führen KVDT, Verordnungen, Formularverfahren, eArztbrief und Dokumentationen getrennt. Auch [eDMP](https://update.kbv.de/ita-update/Service-Informationen/Zulassungsverzeichnisse/KBV_ITA_SIEX_Verzeichnis_DMP.pdf#page=2) hat einzelne Komponenten. Welche Nachweise OpenHealth insgesamt braucht, hängt vom Einsatz und den einschlägigen Pflichten ab. Eine pauschale Pflicht zur gesamten Liste oder eine feste Reihenfolge lässt sich daraus nicht ableiten. |
| Was gilt für dieses Modul? | [§ 73 Abs. 10 SGB V](https://www.gesetze-im-internet.de/sgb_5/__73.html) verlangt für die vertragsärztliche Heilmittelverordnung mit Software eine KBV-Zulassung. Die [Komponente 495](https://update.kbv.de/ita-update/Service-Informationen/Zulassungsverzeichnisse/KBV_ITA_SIEX_Verzeichnis_Heilmittel.pdf#page=2) ist ein eigener Prüfgegenstand. Wir berücksichtigen die referenzierten KVDT-Regeln, insbesondere zu Kostenträgern. Die gesamte KV-Abrechnung bleibt ein eigenes Vorhaben. |
| Was gehört in die erste Lieferung? | Alle fünf Heilmittelbereiche, die Verordnungsentscheidung einschließlich Blankoverordnung, Bedruckung eines vorhandenen Musters 13, Historie, Preise, Statistik und Export. Bei einer **Blankoverordnung** legt die therapeutische Seite bestimmte Behandlungsangaben fest. **Blankoformularbedruckung** bezeichnet ein eigenes Druckverfahren nach [Anlage 2a BMV-Ä](https://www.kbv.de/infothek/rechtsquellen/bundesmantelvertrag). Dieses Verfahren ist separat zu planen. |
| Was bleibt separat? | Die [gematik-Konformitätsbewertung](https://www.ina.gematik.de/kompetenzzentrum/wirkungsfelder-im-ueberblick/konformitaetsbewertung/konformitaetsbewertung-im-rahmen-des-rollouts-der-epa-fuer-alle), [HZV-Vertragssoftware](https://docs.haevg-rz.de/haevg-pruefmodul-anleitung/), [digitale Muster mit eAU](https://update.kbv.de/ita-update/DigitaleMuster/), Arzneimittel, [eHKS und DMP](https://update.kbv.de/ita-update/Medizinische-Dokumentationen/) sowie eArztbrief haben eigene Vorgaben. Die Prüfung dieses Moduls erteilt weder eine allgemeine PVS-Freigabe noch eine vertragsärztliche Zulassung. |

### Zeitabhängige Vorgaben

- **Zum 1. Januar 2027** erweitert der [G-BA die Diagnoseliste zum langfristigen Heilmittelbedarf](https://www.g-ba.de/beschluesse/7977/). Mit demselben Beispiel am 31.12.2026 und 01.01.2027 die erwartete Änderung zeigen. Auch [Heilmittelpreise](https://www.gkv-heilmittel.de/fuer_heilmittelerbringer/heilmittelpreise/heilmittelpreise.jsp) und [KBV-Stammdaten](https://update.kbv.de/ita-update/Stammdateien/KBV_Stammdateien/) werden vor ihrem Geltungsbeginn publiziert. Das Ausstellungsdatum entscheidet über die Auswahl. Alte Belege behalten ihren Stand.
- **Elektronische Übermittlung vor einem Praxiseinsatz erneut klären.** Der abgerufene [§ 360 Abs. 7 und 15 SGB V](https://www.gesetze-im-internet.de/sgb_5/__360.html) nennt den 01.01.2027 und eine Möglichkeit zur Fristverlängerung. Der [GeDIG-Regierungsentwurf, S. 49–50](https://dserver.bundestag.de/btd/21/082/2108279.pdf#page=49) nennt den 01.06.2029. Das ist ein Entwurf. Die [gematik](https://www.gematik.de/anwendungen/e-rezept/faq-e-rezept) beschreibt Heilmittel derzeit als noch nicht per E-Rezept ausstellbar. Vor einer Freigabe den verkündeten Rechtsstand, Übergangsregeln und verfügbare TI-Spezifikationen prüfen. Die Fachdaten so modellieren, dass Druck und spätere elektronische Übermittlung getrennte Ausgaben sind.

## Umsetzung in sechs Schritten

### 1 · Testgrundlage und Verantwortlichkeiten festlegen

Die [Prüfmatrix](heilmittelverordnung-pruefmatrix.md) ist der Arbeitsvorrat. Vor der Programmierung jede betroffene Zeile in einzelne Akzeptanzkriterien zerlegen. Für jedes Kriterium Fundstelle, Datenstand, Eingabe, Sollverhalten, vorgeschriebenen Meldungstext, Test-ID und später den Beleg festhalten. Jemand mit Verordnungserfahrung prüft strittige Auslegungen unabhängig. Bei Änderungen neue Versionen gegen die bisherigen vergleichen.

Die zwei [KBV-PDFs](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/) und die fünf [Testarchive](https://update.kbv.de/ita-update/Abrechnung/Pruefverfahren/) getrennt vom Quellcode mit Originalnamen ablegen. Im Downloadverzeichnis mit `shasum -a 256 -c /pfad/zu/docs/heilmittelverordnung.sha256` vergleichen. Bei Abweichung die Quelle neu bewerten. Wegen der [KBV-Lizenzbedingungen](https://update.kbv.de/ita-update/Lizenzvereinbarung/KBV_ITA_VGEX_Lizenzvereinbarung_Stammdateien.pdf) nur Verweise, Prüfsummen, eigenen Code und erfundene Beispiele ins öffentliche Projekt aufnehmen. Nutzungs- und Weitergaberechte für die spätere Auslieferung separat prüfen.

**Abnahme.** Die Testpraxis lässt sich ohne Echtdaten neu aufsetzen. Prüfdaten, reguläre Datenstände und lokale Beispiele bleiben unterscheidbar. Fremde, beschädigte und unvollständige Pakete ergeben einen erklärten Fehler. Kein stiller Wechsel des Datenbestands.

### 2 · Prüffall 06 in der Akte bedienbar machen

Das [heutige Modul](../shared/remedies.ts) berechnet eine Physiotherapie-Abrechnungsprobe nach erbrachter Leistung. Die ärztliche Verordnung erfolgt davor. Sie erhält einen eigenen Eintrag **Heilmittel verordnen** in der Akte ohne Abhängigkeit von einer Therapieserie. Das bisherige Modul und seine Testpreise bleiben unverändert.

- **Daten und Rechte.** Das [Patientenmodell](../shared/types.ts) enthält unter anderem ein freies Versicherungsfeld. Für den Versuch strukturierte Testdaten zu Versicherten, Kasse, KV-Bereich, ausstellender Person und Betriebsstätte bereitstellen. Keine Kennungen aus Freitext erraten. In einer getrennten Testinstallation das neue Modul explizit aktivieren. Lesen, Vorbereiten, Ausstellen, Stornieren, Statistik und Export getrennt autorisieren. Akten- und Praxiszugriff auch bei direktem API-Aufruf prüfen.
- **Regeln.** In einem eigenen TypeScript-Bereich unter `shared/` die Verordnung mit Datum, Datenversionen, Genehmigungen und Vorgeschichte auswerten. Die UI erhält erlaubte Optionen, Hinweise, nötige Entscheidungen, Wertkorrekturen und Sperren samt Regel-ID. Vor Abschluss führt der Server dieselben Regeln mit dem aktuellen Stand erneut aus. Keine Verzweigung nach Prüffallnummer, Testname oder Patienten-ID.
- **Ablauf.** In [ModuleTab](../web/src/ModuleTab.tsx) die Suche per Tastatur, Vorverordnung und neue Verordnung anbieten. Dem Ablauf auf S. 17 des Katalogs folgen. Die Person kann zu jedem Feld zurückkehren. Bei Änderungen nur unvereinbare Angaben entfernen, den Grund anzeigen und übrige Eingaben erhalten. Verordnete Mengen, Grenzen und Preis direkt am Feld zeigen. In der Vorschau bleiben Testausgaben eindeutig gekennzeichnet.
- **Speichern.** Wie im [Router für Fachmodule](../server/modules/index.ts) einen geprüften Serverpfad vorsehen. Entwurf, ausgestellte Testverordnung und Storno trennen. Ausstellen und erneute Fallprüfung transaktional ausführen. Doppelklick und parallele Änderungen dürfen keine zwei Ausstellungen erzeugen. Verschlüsselte Speicherung, Historie und Audit ohne medizinische Freitexte im Protokoll vorsehen. Direkte Formulare und allgemeine Importe dürfen die Regeln nicht umgehen.

Vor der ersten Änderung an Schnittstellen und Datenbank nach [Projektvorgabe](../CONTRIBUTING.md) die Grenzen des Formular-SDK an Blankoentscheidung und fallübergreifender Mengenprüfung zeigen. Entscheidung, Migration und Rückweg [dokumentieren](entscheidungen.md), API-Vertrag und Rechteprüfungen ergänzen.

**Abnahme.** Alle vier Schritte von PF06 im Browser und über die API nachvollziehen. Nur zulässige Ausstellungen erscheinen im Verlauf. Den Widerspruch bei der Vorlage für Schritt 4 wie in der Matrix protokollieren. Er darf keine Umgehung der Sperre ermöglichen.

### 3 · Alle fünf Bereiche und die Fallhistorie ergänzen

Zuerst PF01 für Kombinationen, Fallmengen und die Zwölfwochengrenze umsetzen. Dann PF02 und PF07 für abweichende Auswahl- und Frequenzregeln. PF03 bis PF05 ergänzen patientenspezifische Genehmigungen, besonderen Verordnungsbedarf (BVB), langfristigen Heilmittelbedarf (LHM) und Akutereignisse. Eine Verordnung kann mehreren Fällen zugeordnet sein. Die Mengenprüfung und die wirtschaftliche Kennzeichnung getrennt berechnen.

**Abnahme.** PF01 bis PF07 laufen mit gemeinsamer Historie und festgelegtem Testdatum. Zu jeder Sperre gibt es einen zulässigen Nachbarfall. Zusätzlich bisher unbekannte, fachlich vorab bewertete Fälle ohne KBV-Testkennungen verwenden. Das verhindert, dass die Software nur die Beispiele nachbildet.

### 4 · Druck, Dokumentation und Statistik abgleichen

Das Personalienfeld nach [Anlage 4a](https://update.kbv.de/ita-update/Abrechnung/KBV_ITA_VGEX_Mapping.pdf), den Vordruck nach [Anlage 2 samt Erläuterungen](https://www.kbv.de/infothek/rechtsquellen/bundesmantelvertrag) und den [Anforderungskatalog Formularbedruckung](https://update.kbv.de/ita-update/Abrechnung/KBV_ITA_VGEX_Anforderungskatalog_Formularbedruckung.pdf) für Muster 13 auswerten. Den vorhandenen PDFKit-Einsatz in der [Privatabrechnung](../server/modules/billing-pdf.ts) als technische Grundlage prüfen. Felder, Umbrüche und Ankreuzpositionen per PDF-Vergleich und auf einem Testvordruck in Originalgröße kontrollieren. Besonders den langen Namen von XML_22 testen. Vor Einreichung die zulässige Form der Druckbelege klären.

**Abnahme.** PF08 aus den tatsächlich gespeicherten Testverordnungen ausführen. Tabellenwerte, Einzelansicht, Filter, Summen, Storno und Tabellenexport mit einer unabhängig berechneten Erwartung abgleichen. Auch ohne Netzwerk sind Richtlinie, Anlagen und Datenstände einsehbar.

### 5 · Bedienbarkeit mit Praxisteams messen

**Vorschlag für interne Ziele, keine KBV-Vorgaben.** Fünf verordnende Personen und zwei MFA führen mit erfundenen Daten Aufgaben im Rahmen ihrer Rollen durch. Vorab die Zeiten für vergleichbare Aufgaben im bisherigen System erfassen, sofern verfügbar. Reihenfolge variieren, keine Klickanleitung geben. Ab geöffneter Akte bis zur korrekten Vorschau messen. Fehlversuche, Rückfragen, Korrekturen und Fehlentscheidungen getrennt protokollieren.

| Aufgabe | Ziel für die erste Runde |
| --- | --- |
| Neue Standardverordnung erstellen | Mindestens 4 von 5 Verordnenden schaffen es ohne Hilfe. Median höchstens 90 Sekunden. |
| Vorverordnung mit einer Änderung übernehmen | Median höchstens 30 Sekunden. Keine veraltete Kennzeichnung oder fremde Patientendaten übernommen. |
| Blankoentscheidung ändern und Mengenfehler beheben | Alle 5 unterscheiden Hinweis und Sperre und schließen mit den beabsichtigten Angaben ab. |
| Als MFA vorbereiten und zur ärztlichen Prüfung übergeben | Beide können vorbereiten. Kein Abschluss ohne das vorgesehene Recht. |

Den ersten Ablauf schon nach Schritt 2 beobachten. Nach Schritt 4 mit Tastatur, 200 % Zoom und wechselnden Bildschirmgrößen wiederholen. Jede falsche Patientenzuordnung, unbemerkte Mengenänderung oder unzulässige Ausstellung vor einer erneuten Runde beheben. Ergebnisse mit Fallzahl, Einzelzeiten und offenen Problemen ausweisen. Browserlaufzeiten sind kein Ersatz für diese Messung.

### 6 · Unabhängige Abnahme und KBV-Verfahren vorbereiten

1. Regeltests, API- und Datenbanktests, Browserdurchlauf, Rechteentzug, Sicherung und Wiederherstellung sowie den bisherigen Heilmittelablauf prüfen. In die bestehenden Prüfungen `npm run build`, `npm test`, `npm run test:release` mit separater Testdatenbank und `npm run test:browser` einbinden. Ausgelassene Prüfungen offen ausweisen.
2. Zu jeder Pflichtfunktion alle Unterkriterien einschließlich der Querverweise einzeln nachweisen. Grenzfälle und Druckbilder durch eine zweite fachkundige Person prüfen lassen. Den in der Matrix beschriebenen Nachweisordner aus einem frischen Durchlauf erzeugen und kontrollieren.
3. Vor Antragstellung den aktuellen Stand von [Zertifizierungsrichtlinie](https://update.kbv.de/ita-update/Allgemein/KBV_ITA_RLEX_Zert.pdf), Antrag, Prüfprofil, System-ID und offenen Auslegungen mit der [KBV-Prüfstelle](https://www.kbv.de/infothek/ita/zertifizierung) klären. Das Prüfpaket sieht nach Antragsbestätigung bzw. Eingang eines Fehlerbriefs eine Vierwochenfrist vor. Den formalen Vorgang erst mit vollständigen Belegen starten.

**Ergebnis des Versuchs.** Getrennt berichten, welche Katalogkriterien belegt sind, welche KBV-Anweisungen reproduzierbar gelingen und welche Aufgaben das Praxisteam ohne Hilfe erledigt. Ein lokaler Durchlauf belegt keine Zulassung. Für den Praxiseinsatz bleiben die formelle automatisierte und manuelle KBV-Prüfung sowie die übrigen Freigaben von OpenHealth erforderlich.
