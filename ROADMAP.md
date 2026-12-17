# OpenHealth · Roadmap für den Praxiseinsatz

**Planungsstand 16. Dezember 2026** · Deutschland · Ausgangsversion 0.1.0 · Diskussionsentwurf

**Aktueller Entwicklungsstand** · [10.0.0-alpha.1 und Status aller 15 Kapitel](docs/roadmap-stand.md) mit Schema 17 für synthetische Fälle. Die [Abnahmekriterien von 1.0](docs/meilenstein-10.md) gelten weiterhin. Eine Pilotpraxis, unabhängige Prüfungen und verbindliche Wartung stehen aus. Es gibt keine Freigabe für echte Daten.

### Was nach 10.0 Vorrang hat

Im **Quellstand mit Schema 18** lassen sich drei Abläufe vorab erproben. Das [KIM-Labor](docs/kim.md), die [Videosprechstunde](docs/video.md) und das [Sitzungsprotokoll](docs/session-protocol.md) arbeiten mit synthetischen Fällen. Die Nummern 13.0 bis 15.0 bezeichnen die Ziele der Roadmap. Die [Basisversion 10.0](docs/landesmodule.md) bleibt separat nachvollziehbar.

Der [Funktionsvergleich](website/content/comparison.ts) vom 16. Dezember 2026 zeigt, wo zwischen dem Laborstand und dem Angebot von Elefant, EPIKUR e-therapie, psyprax und RED medical noch Arbeit liegt. Die nächsten fünf Ziele konzentrieren sich auf die Psychotherapie. Die **erste Praxisfreigabe für Physiotherapie** behält ihren eigenen Prüfweg.

| Priorität | Beispiele aus dem Vergleich | Was OpenHealth noch fehlt | Nächster Nachweis |
| --- | --- | --- | --- |
| Zuerst · 11.0 | [RED medical](https://software-psychotherapie.de/) übernimmt Bewilligungen aus PTV 2. [Elefant](https://hasomed.de/produkte/elefant/) erfasst Zahlungen und Mahnungen. | Ein geprüfter Ablauf vom Termin über Antrag und Sitzungsdokumentation bis zum Zahlungseingang. | [10.1 bis 10.6](docs/roadmap-10-20.md#110--vom-termin-zur-privatrechnung) prüfen getrennt ein Therapiekontingent und eine Privatrechnung mit Teilzahlung. |
| Zuerst · 12.0 | [EPIKUR](https://www.epikur.de/fachrichtungen/psychotherapeutische-praxis/) bietet ab BASIS die KV-Abrechnung mit Prüfmodul an. | Das Labor verwendet fiktive Gebührenpositionen. Die unabhängige Prüfung eines Quartals fehlt. | [11.1 bis 11.6](docs/roadmap-10-20.md#120--kv-abrechnung-für-psychotherapie) führen vom EBM-Regelstand zur geprüften KVDT-Testdatei mit Korrekturlauf. |
| Zuerst · 13.0 | [psyprax](https://www.psyprax.de/praxisverwaltung/funktionen/) hat ein KIM-Postfach. [Elefant](https://www.elefant-praxissoftware.de/praxissoftware/kim) versendet Arztbriefe über KIM. | Das Labor tauscht verschlüsselte Testdateien aus. Der Anschluss an die TI und die Signaturprüfung mit einer unabhängigen Gegenstelle stehen aus. | [12.1 bis 12.6](docs/roadmap-10-20.md#130--kim-und-earztbrief) prüfen den Briefwechsel mit zwei KIM-Testpostfächern. |
| Danach · 14.0 | [RED medical](https://software-psychotherapie.de/) integriert RED connect. [psyprax](https://www.psyprax.de/pvs/webprax/) bindet webPRAX an. | Die lokale Videoverbindung ist erprobt. Es fehlen ein zertifizierter Anbieter und die Abrechnungsprüfung. | [13.1 bis 13.6](docs/roadmap-10-20.md#140--videosprechstunde-aus-dem-kalender) prüfen Einladung, Umbuchung, Abbruch und einmalige Dokumentation mit dem Anbieter. |
| Danach · 15.0 | [Elefant](https://www.elefant-praxissoftware.de/praxissoftware/ki-doku-assistent) bietet einen KI-Dokumentationsassistenten als Zusatzmodul an. | Für die lokale Schreibassistenz fehlen ein geprüftes Sitzungsprotokoll und ein Zeitvergleich auf Zielhardware. | [14.1 bis 14.6](docs/roadmap-10-20.md#150--lokale-ki-für-sitzungsprotokolle) vergleichen zwanzig Fallpaare mit der manuellen Vorlage einschließlich Korrekturzeit. |

**Wann gilt eine Lücke als geschlossen?** Das Fachteam dokumentiert je Funktion die geprüfte Version, das Ergebnis und die offenen Voraussetzungen im [Prüfprotokoll](docs/roadmap-stand.md). Nach einem erfolgreichen Labortest erhält die Funktion im Vergleich den Laborstatus. Erst wenn die erforderlichen Partnerprüfungen und Freigaben vorliegen und die Praxis den vollständigen Ablauf abgenommen hat, gilt sie für den geprüften Einsatz als verfügbar.

**Erster Arbeitsauftrag ab 10.1.** Empfang und Behandlung spielen eine Absage mit zwei gleichnamigen Testpersonen durch. Die Entwicklung verbindet die bestätigte Sitzung mit einem eindeutigen Leistungsvorschlag. Die Abrechnungsfachkraft prüft, dass Wiederholung und Absage keinen zweiten Vorschlag erzeugen. Parallel klärt die Projektleitung die Testzugänge für KV, KIM und Video. Ohne externen Nachweis bleibt der jeweilige Austausch offen.

**Was bleibt.** Eigenbetrieb, offene Lizenz und lokale Arbeitsfähigkeit bleiben erhalten. Die [weiteren Prüffälle](docs/roadmap-weitere-prueffaelle.md) sichern die bisherigen Pläne für Praxisumzug, Heilmittel, lokale KIM-Proben, Rehabilitation und regionale Terminvermittlung. Umzug und Heilmittel können mit einem Partner parallel weiterlaufen.

### Übersicht aller Etappen

**Im Labor** · Der [Profilwechsel für 2.0](server/profile-handover.test.ts) und die [Standortprobe für 3.0](docs/standortprobe.md) laufen mit getrennten Testbeständen. Die [Probe für 4.0](docs/it-wechsel.md) setzt die Serie auf einem Ersatzsystem fort. Das [Installationsabbild](docs/openhealth-os.md) ist eine optionale Laborvariante. In der [Gruppenprobe für 5.0](docs/studio.md) übernimmt eine zweite Testpraxis das Modul mit eigener Platzgrenze. Wer die [Demo](README.md#demo-ausprobieren) aus dem aktuellen Quellstand neu aufbaut, kann alle drei Rollen durchspielen. Beim [Praxiswechsel für 6.0](docs/unterlagenmappe.md) erhält Maja eine persönliche Offline-Mappe und übergibt zwei ausgewählte Unterlagen an ein [separates Empfangsprogramm](docs/empfangsprogramm.md). In [7.0](docs/home.md) bereitet sie den nächsten Termin offline vor und teilt eine ausgewählte Frage mit der Praxis. In [8.0](docs/haushalt.md) plant sie nach einer Umbuchung ihre Fahrt und wählt Hinweise für den Haushalt. In [9.0](docs/entlassung.md) verfolgt Lea drei Aufgaben nach ihrer Entlassung. Für [10.0](docs/landesmodule.md) prüfen zwei Testpraxen eine Physiotherapieserie mit getrennten Landesprofilen.

| Etappen | Ziel für die Erprobung |
| --- | --- |
| [1.6 bis 1.11](#vorschlag-ab-16) | Vom [Praxistag](docs/praxistag.md) bis zum ersten unabhängig entwickelten Modul |
| [1.12 bis 1.17](#vorschlag-ab-112) | [2.0 · Eine zweite Praxis übernimmt ein Praxisprofil](#zielbild-20) |
| [2.1 bis 2.6](#vorschlag-ab-21) | [3.0 · Ein Behandlungsfall an zwei Standorten](#zielbild-30) |
| [3.1 bis 3.7](#vorschlag-ab-31) | [4.0 · Die Praxis kann ihren IT-Dienstleister wechseln](#zielbild-40) |
| [4.1 bis 4.6](#vorschlag-ab-41) | [5.0 · Ein externes Team entwickelt und übergibt ein Fachmodul](#zielbild-50) |
| [5.1 bis 5.6](#vorschlag-ab-51) | [6.0 · Eine Patientin wechselt die Praxis und nimmt ausgewählte Unterlagen mit](#zielbild-60) |
| [6.1 bis 6.6](#vorschlag-ab-61) | [7.0 · Eine Patientin bereitet ihren nächsten Termin mit einem privaten Tagebuch vor](#zielbild-70) |
| [7.1 bis 7.6](#vorschlag-ab-71) | [8.0 · Ein Haushalt organisiert einen verschobenen Termin gemeinsam](#zielbild-80) |
| [8.1 bis 8.6](#vorschlag-ab-81) | [9.0 · Nach dem Klinikaufenthalt ist jede offene Aufgabe jemandem zugeordnet](#zielbild-90) |
| [9.1 bis 9.6](docs/roadmap-10-20.md#100--unabhängige-landesmodule) | **10.0** · Zwei Teams pflegen Landesmodule mit demselben Kern. |
| [10.1 bis 10.6](docs/roadmap-10-20.md#110--vom-termin-zur-privatrechnung) | **11.0** · Zwei Fälle verbinden Kalender, Antrag, Sitzungsbericht und Privatrechnung. |
| [11.1 bis 11.6](docs/roadmap-10-20.md#120--kv-abrechnung-für-psychotherapie) | **12.0** · Die Teststelle bestätigt zehn Quartalsfälle nach zwei Korrekturen. |
| [12.1 bis 12.6](docs/roadmap-10-20.md#130--kim-und-earztbrief) | **13.0** · Ein Arztbrief und die Antwort erreichen die richtigen Testakten. |
| [13.1 bis 13.6](docs/roadmap-10-20.md#140--videosprechstunde-aus-dem-kalender) | **14.0** · Nach Umbuchung und Abbruch wird eine Videositzung einmal dokumentiert. |
| [14.1 bis 14.6](docs/roadmap-10-20.md#150--lokale-ki-für-sitzungsprotokolle) | **15.0** · Das Team misst Zeit und Fehler beim Protokollieren mit und ohne Assistenz. |
| [15.1 bis 15.6](docs/roadmap-10-20.md#160--zugängliche-und-mehrsprachige-bedienung) | **16.0** · Menschen mit unterschiedlichen Hilfsmitteln prüfen und bestätigen ihre Eingaben. |
| [16.1 bis 16.6](docs/roadmap-10-20.md#170--standorte-ohne-verbindung) | **17.0** · Eine Zweigstelle arbeitet bei Netzausfall begrenzt weiter und klärt Konflikte. |
| [17.1 bis 17.6](docs/roadmap-10-20.md#180--kontrollierter-modellwechsel) | **18.0** · Eine Praxis erkennt einen Modellfehler und wechselt zur geprüften Fassung zurück. |
| [18.1 bis 18.6](docs/roadmap-10-20.md#190--gemeinsame-qualitätsverbesserung) | **19.0** · Zwei Praxen messen die Wirkung einer gemeinsamen Änderung am Empfang. |
| [19.1 bis 19.6](docs/roadmap-10-20.md#200--praxisnachfolge-und-langzeitarchiv) | **20.0** · Nach einer Praxisübergabe bleiben die übernommenen und archivierten Akten nachvollziehbar. |

## 01 Vom Prototyp zur ersten Praxis

OpenHealth soll eine Praxis auch dann durch den Arbeitstag bringen, wenn die Internetverbindung ausfällt. Die Praxis betreibt das System selbst, bestimmt über ihre Daten und kann sie vollständig mitnehmen. Fachrichtungen ergänzen den gemeinsamen Kern über Module.

**Erstes Ziel ist ein verlässlich dokumentierter Behandlungsfall.** Wir beginnen mit einem synthetischen Physiotherapie-Fall an einem Standort. Eine Pilotpraxis ist noch offen. Die zweite Fachrichtung Psychotherapie wird im Labor erprobt. Eine Absage, eine Vertretung und eine nachträgliche Korrektur machen sichtbar, ob Kalender, Rechte und Dokumentation zusammenpassen.

| Version | Zeitraum | Ergebnis, das die nächste Stufe ermöglicht |
| --- | --- | --- |
| 0.1.0 | Ausgangsstand | Lokale Demo mit Testdaten. Kein Einsatz mit echten Patientendaten. |
| 0.2 | Monat 1 bis 2 | Zwei Arbeitsplätze bearbeiten denselben Fall im Test. Der Pilotumfang ist festgelegt. |
| 0.3 | Monat 2 bis 4 | Nachvollziehbare Akte, abgestufte Zugriffe und vollständige Fallkopie. |
| 0.4 | Monat 4 bis 6 | [Komplette Physiotherapieserie](docs/meilenstein-04.md) im Labor geprüft. Praxisabnahme offen. |
| 0.5 | Monat 6 bis 8 | [Wiederanlauf](docs/wiederanlauf.md) auf leeren Volumes erprobt. Getrennte Hardware und Abnahme am Standort offen. |
| 0.6 | Monat 9 bis 10 | [Prüfplan und Laborprobe](docs/generalprobe.md) mit synthetischen Fällen. Standortabnahme und Pilotentscheidung offen. |
| 0.9 | Monat 11 bis 13 | [Simulation](docs/pilotbetrieb.md) mit Tagesabgleich, Stopp und Rückweg. Ein begrenzter Pilot mit echten Daten erfordert eine gesonderte dokumentierte Freigabe. |
| 1.0 | Monat 14 bis 18 | Wartbare Version für den nachgewiesenen Einsatzbereich. Weitere Fachrichtungen folgen einzeln. |
| 1.1 Alpha | Parallel im Labor | [Psychotherapie](docs/psychotherapie.md) mit getrennten Formularrechten für Anträge und Verlauf. Fachabnahme der Trennung offen. |
| 1.2 Alpha | Parallel im Labor | [Privatabrechnung](docs/privatabrechnung.md) vom Entwurf bis zur Erstattung. Abnahme der Gebühren- und Steuerfälle offen. |
| 1.3 Alpha | Parallel im Labor | [Heilmittelprüfung](docs/heilmittel.md), [Fachmodule](docs/fachmodule.md), [Aktensuche](docs/suche.md), [Entwurfsassistent](docs/entwurfsassistent.md) und getrennte Werkzeuge für Partnerproben. |
| 1.4 Alpha | Parallel im Labor | [Praxisablauf](docs/praxisablauf.md) für Desktop und Tablet, [Tastaturprobe](docs/tastatur.md), [Vergleichsmessung](docs/vergleichsmessung.md) und [SDK-Werkstatt](docs/sdk-werkstatt.md). Externe Nachweise bleiben offen. |
| 1.5 Alpha | Parallel im Labor | [Psychotherapie 1.2.0](docs/psychotherapie.md) mit Wiedervorlagen, [Kontingentliste](docs/kontingentliste.md), erweiterter Sitzungsdokumentation und [persönlichen Modulentwürfen](docs/modulentwuerfe.md). Fachabnahme offen. |

### Vorschlag ab 1.6

**Zuerst die offenen Vorgänge des Tages zusammenführen.** Wer heute eine Absage bearbeitet, eine Sitzung zu Ende schreibt oder einen Antrag nachverfolgt, findet die nötigen Angaben an verschiedenen Stellen. Eine gemeinsame Ansicht kann diese Wege für die beiden ersten Fachrichtungen verkürzen. Mit der Ergotherapie lässt sich prüfen, ob sich eine weitere Fachrichtung ohne eigene Startseite einfügt.

Die Schritte 1.6 bis 1.17 lassen sich im Quellstand 1.6 Alpha mit erfundenen Daten erproben. Eigene Veröffentlichungen, unabhängige Abnahmen und Liefertermine sind offen.

| Vorschlag | Was sich im Alltag ändert | Woran wir den Nutzen prüfen |
| --- | --- | --- |
| **1.6 · Heute** | Im [Arbeitsbereich](docs/arbeitsbereich.md) direkt zum fehlenden Ersatztermin, zur fälligen Wiedervorlage oder zum eigenen Entwurf springen. | [Drei Fälle mit zwei Arbeitsplätzen](docs/praxistag.md) lösen. Ein Vorgang verschwindet nach Klärung, der gewählte Filter bleibt erhalten. |
| **1.7 · Ergotherapie** | Aus den [bestehenden Formularen](docs/fachmodule.md) einen zusammenhängenden Zielverlauf bilden. Altes Ziel, neues Kriterium und nächsten Auswertungstermin gemeinsam sehen. Fällige Auswertungen erscheinen unter „Heute“. | Bei Filiz die Zieländerung mit dem richtigen Vorgänger verbinden. Zwei zeitgleiche Änderungen erzeugen keinen widersprüchlichen Verlauf. Alte Ziele ohne eindeutigen Bezug bleiben als ungeklärt erkennbar. |
| **1.8 · Terminlücken füllen** | Bei einer Absage passende Wünsche aus der [Warteliste](docs/kalender.md#warteliste) nach Zeitfenster, Dauer, Raum und Behandlungsperson anbieten. Der Empfang hält Rückruf und Ergebnis fest. | Ein Test mit zwei Arbeitsplätzen, einer Lücke und drei Wünschen erklärt jeden Vorschlag. Nur eine Buchung gelingt. Die übrigen Wünsche bleiben erhalten. Keine automatische Kontaktaufnahme. |
| **1.9 · Dokumenteneingang** | Mehrere lokale Dateien vor der Aktenzuordnung sichten. Dubletten und unklare Zuordnungen getrennt klären. Die [Dokumentprüfung](docs/dokumente.md) bleibt vor der Freigabe erforderlich. | Zwei namensgleiche Personen, ein doppelter Scan und eine unleserliche Seite führen zu keiner falschen Ablage. Vertrauliche Inhalte bleiben für unberechtigte Rollen verborgen. |
| **1.10 · Lokale Schreibassistenz** | Aus ausgewählten, freigegebenen Befunden und der eigenen Notiz einen Bericht entwerfen. Neben jeder Passage die zugehörige [Fundstelle](docs/suche.md) öffnen und einzeln übernehmen. | Eine fehlende Quelle bleibt als Lücke sichtbar. Bei entzogenem Zugriff scheitert die Übernahme. Beim Ausfall des [lokalen Modells](docs/ai.md) bleibt der manuelle Bericht bearbeitbar. |
| **1.11 · Module aus der Community** | Ein in der [Offline-Werkstatt](docs/sdk-werkstatt.md) entwickeltes Formularmodul im [Katalog](docs/modulkatalog.md) mit Herkunft, Signaturprüfung, geänderten Rechten und Beispielvorschau prüfen. | Eine externe Person erstellt das Modul allein mit dem SDK. Eine zweite prüft es offline, weist eine manipulierte Fassung zurück und kann nach der Stilllegung die bisherigen Einträge lesen. |

**Was die Reihenfolge ändern würde.** Meldet sich zuerst eine Logopädiepraxis, können wir mit den [drei vorhandenen Fällen](docs/fachmodule.md) Übungsplan, Auskunft und Freigabe eines Berichts vorziehen. Zeigen die ersten Tagesproben, dass Absagen den größten Aufwand verursachen, rückt die Terminplanung vor die nächste Fachrichtung. Der erste Pilotumfang bleibt auf Physiotherapie begrenzt.

**Parallel zu den Laborversionen**

- **Ohne Praxispartner** einen zurücksetzbaren Übungsbestand für Erstinteressierte vorbereiten. In einer getrennten Installation die Rollen Empfang und Behandlung durch denselben erfundenen Arbeitstag führen. Eine Rücksetzung darf ausschließlich den Übungsbestand betreffen.
- **Mit einer Pilotpraxis** den [Sechs-Einheiten-Fall](docs/praxisablauf.md) beobachten, die drei häufigsten Abweichungen nachstellen und die [Wiederherstellung](docs/wiederanlauf.md) auf einem zweiten Gerät prüfen. Diese Arbeit hat Vorrang vor zusätzlichen Funktionen.
- **Mit Fachpartnern** die [Heilmittelprobe und die Schnittstellen](#13-datenaustausch-abrechnung-und-ti) einzeln weiterführen. Den Wechsel vom Labor zur tatsächlichen Übertragung je Verfahren separat entscheiden.

### Vorschlag ab 1.12

**Wie kann eine zweite Praxis einen erprobten Ablauf übernehmen und anpassen?** Eine Physiotherapiepraxis hat eine gute Lösung für Erstaufnahme, Terminabsagen und Abschlussberichte entwickelt. Sie möchte ihre Formulare und Regeln weitergeben. Die andere Praxis arbeitet mit anderen Räumen und einem kleineren Team. Sie soll vor der Übernahme erkennen können, was zu ihr passt und was sich an ihrer eigenen Einrichtung ändern würde.

| Vorschlag | Was sich im Alltag ändert | Probe mit erfundenen Daten |
| --- | --- | --- |
| **1.12 · Geführte Einrichtung** | Nach der lokalen Installation unterstützt ein Assistent die Praxisleitung bei Räumen, Terminarten, Konten, Rollen und Modulauswahl. Er zeigt für Empfang und Behandlung jeweils einen Testfall. | Eine Person richtet zwei Räume und zwei getrennte Konten nach Anleitung ein. Sie unterbricht die Einrichtung und setzt sie fort. Es entstehen keine doppelten Konten oder Räume. |
| **1.13 · Visueller Formularbaukasten** | Den [Formularentwurf](docs/entwurfsassistent.md) per Maus oder Tastatur weiterbearbeiten. Felder gruppieren, Auswahlwerte und Verweise ergänzen, Druckansicht prüfen und Änderungen vor der Veröffentlichung vergleichen. | Ein Aufnahmebogen erhält eine zweite Fassung. Bereits ausgefüllte Bögen behalten ihre ursprünglichen Feldbezeichnungen und Antworten. Eine unverträgliche Änderung wird vorab markiert. |
| **1.14 · Aufnahme am Praxistablet** | Der Empfang übergibt einen einzelnen Aufnahmebogen. Die Person ergänzt Angaben selbst. Das Team prüft Abweichungen vor der Übernahme in die Akte. Die Aufnahme am Empfang bleibt möglich. | Zwei Personen verwenden dasselbe Tablet nacheinander. Nach Abbruch, Ablauf oder Abgabe bleibt die vorherige Eingabe auch über „Zurück“ unzugänglich. Eine doppelte Abgabe erzeugt keinen zweiten Eintrag. |
| **1.15 · Logopädie** | Die [bestehenden Fälle](docs/fachmodule.md) um einen veränderbaren Übungsplan, druckbare Übungen für zu Hause und einen Vergleich der Rückmeldungen ergänzen. Für Auskünfte an Bezugspersonen den konkreten Umfang prüfen. | Paula erhält eine neue Planfassung. Eine für den Übungsplan berechtigte Bezugsperson erhält in der Ausgabe ausschließlich die freigegebenen Übungen. Ein abgelehnter Auskunftswunsch bleibt gesperrt. |
| **1.16 · Praxisübersicht** | Die Leitung erkennt freie Behandlungszeit, kurzfristige Absagen und wiederbesetzte Zeitfenster. Berechtigte sehen zusätzlich die [offenen Posten](docs/privatabrechnung.md). Jede Zahl erklärt Zeitraum und Berechnung. | Von zehn gleich langen, ursprünglich belegten Zeitfenstern werden zwei abgesagt und eines neu besetzt. Die Ansicht zeigt neun belegte Fenster und eine freie Lücke. Ein Ersatz an einem anderen Tag zählt separat. |
| **1.17 · Praxisprofile austauschen** | Eine Praxis stellt aus ausgewählten Modulversionen, leeren Formularen, Vorlagen und inaktiven [Regeln](docs/workflows.md) ein wiederverwendbares Profil zusammen. Die empfangende Praxis sieht Konflikte und ordnet Rollen und Räume selbst zu. | Zwei Praxen verwenden verschiedene Raumbezeichnungen und eine gleichnamige Vorlage. Die Vorschau erklärt den Konflikt. Abbrechen lässt den Zielbestand unverändert. Wiederholtes Einlesen erzeugt keine Duplikate. |

**Abhängigkeiten.** Für die Tablet-Aufnahme zuerst die Versionierung der Formulare klären. Der Logopädieversuch kann bei vorhandenem Fachteam früher beginnen. Die Praxisübersicht braucht eindeutige Definitionen für freie Zeit, Absage und Ersatz. Diese Begriffe lassen sich schon bei der Terminplanung in 1.8 mit dem Empfang prüfen.

### Zielbild 2.0

**Eine zweite Praxis richtet OpenHealth selbstständig aus einem geprüften Praxisprofil ein und führt den gleichen Testfall mit ihrem eigenen Team durch.** Der gesamte Versuch soll mit einem vorbereiteten Offline-Paket möglich sein. Die Versionsnummer bleibt ein Vorschlag. Die bisherigen Kriterien für [Pilotbetrieb und Praxisfreigabe](docs/abschlusspruefung.md) gelten unabhängig davon.

1. **Profil erstellen.** Die erste Praxis wählt die Bestandteile einzeln aus. Akten, ausgefüllte Formulare, eigene Konten, Schlüssel, Protokolle und Standortadressen bleiben ausgeschlossen. Freitexte in leeren Vorlagen werden vor einer Weitergabe einzeln geprüft. Die Ausgabe zeigt eine vollständige Inhaltsliste.
2. **Offline einrichten.** Eine unabhängige Person installiert das Paket auf einem [zweiten Gerät](docs/zweiter-standort.md). Sie prüft Herkunft, benötigte Modulversionen und angeforderte Rechte. Sie weist die lokalen Konten zu und aktiviert nur die gewünschten Regeln. Bei fehlenden Voraussetzungen zeigt die Vorschau, was offen bleibt.
3. **Den Arbeitstag erproben.** Empfang und Behandlung spielen den [Physiotherapiefall](docs/praxisablauf.md) einschließlich Absage, Ersatz, Vertretung und Nachtrag durch. Die zweite Praxis nutzt eigene Testkonten und neu erzeugte Beispieldaten. Beide Teams vergleichen die Ergebnisse und dokumentieren Unterschiede.
4. **Eine Änderung überstehen.** Ein extern entwickeltes Formularmodul erhält ein Update. Die Praxis erkennt geänderte Rechte vor der Bestätigung. Sie prüft alte und neue Einträge, deaktiviert das Modul und liest die bisherigen Einträge im Archiv.
5. **Den Rückweg belegen.** Auf einer isolierten Kopie den [Wiederanlauf](docs/wiederanlauf.md) mit der eigenen Sicherung proben und den [Gesamtausstieg](docs/ausstieg.md) unabhängig lesen. Ein Praxisprofil enthält weder die Daten noch die Schlüssel für diese Wiederherstellung.

### Vorschlag ab 2.1

**Ein Behandlungsfall über mehrere Orte hinweg.** Eine Person fragt einen Termin an, bekommt nach der ersten Sitzung einen Übungsplan und nimmt einen Ersatztermin in einer zweiten Praxisstelle wahr. Am Ende erhält die zuweisende Praxis einen ausgewählten Bericht. Die folgenden sechs Schritte sind im [Laborstand 3.0 Alpha](docs/roadmap-stand.md#laborstand-30-alpha) mit eigenen Anleitungen und Abschaltmöglichkeiten hinterlegt.

| Vorschlag | Neue Möglichkeit | Entscheidend für die Probe |
| --- | --- | --- |
| **2.1 · Terminportal** | Die Praxis gibt einzelne Zeitfenster für Anfragen frei. Der Empfang bestätigt, schlägt einen anderen Termin vor oder lehnt ab. Anfragen per Telefon bleiben gleichwertig. | Bei zwei Anfragen um denselben Platz entsteht genau eine Buchung. Eine verlorene Bestätigung lässt sich erneut abrufen. Bei einem Portalausfall arbeitet der [lokale Kalender](docs/kalender.md) weiter. |
| **2.2 · Übungen zu Hause** | Die Behandlung gibt eine bestimmte Fassung des [Übungsplans](docs/physiotherapie.md) als Ausdruck oder zur Ansicht im Portal frei. Fragen und Rückmeldungen landen beim zuständigen Team. | Eine verspätete Rückmeldung zu Plan A bleibt beim ursprünglichen Plan, auch wenn Plan B schon gilt. Die Behandlung entscheidet über jede Änderung. |
| **2.3 · Lokale Sprachsteuerung** | In der geöffneten Akte per Sprache die letzte freigegebene Planfassung anzeigen, einen Nachtrag diktieren oder eine Aufgabe vorbereiten. | Bei einem Aktenwechsel verfällt eine offene Aktion. Die Vorschau zeigt Person, Ziel und Inhalt. Erst eine Bestätigung speichert die Änderung. Ohne [Sprachdienst](docs/ai.md) bleiben Tastatur und Formulare verfügbar. |
| **2.4 · Hausbesuche** | Wegezeiten im Kalender reservieren und die Tagesroute auf dem Praxistablet vorbereiten. Nur die für den Besuch ausgewählten Unterlagen mitnehmen. | Bei Verbindungsverlust bleibt der freigegebene Tagesausschnitt zeitlich begrenzt lesbar. Ein unterwegs erfasster Entwurf wird nach der Rückkehr mit dem aktuellen Stand verglichen. Konflikte bleiben bis zur Klärung offen. |
| **2.5 · Zwei Standorte einer Praxis** | Räume, Personal, Wegezeiten und Vertretungen standortbezogen planen. Ein Ersatztermin kann am anderen Standort derselben Organisation stattfinden. | Ein Raumwechsel erweitert keine Aktenrechte. Dieselbe Fachkraft lässt sich auch bei zwei getrennten Raumkalendern nicht gleichzeitig einplanen. [Vertretungen](docs/vertretung.md) enden an beiden Standorten zum vereinbarten Zeitpunkt. |
| **2.6 · Übergabe zwischen Praxen** | Einen ausgewählten Abschlussbericht samt Empfänger, Fassung und Anlass zur Prüfung vorlegen. Eingang, Rückfrage und Berichtigung verknüpfen. | Im lokalen [Austauschlabor](docs/austauschlabor.md) bleibt eine doppelte Lieferung ein Vorgang. Ein unklarer Personenbezug stoppt die Zuordnung. Ein korrigierter Bericht behält den Bezug zur ursprünglichen Fassung. |

### Zielbild 3.0

**Sechs Einheiten, zwei Standorte, eine nachvollziehbare Behandlungsserie.** Die [Probe für 3.0](docs/standortprobe.md) verbindet die sechs Laborfunktionen. Sie umfasst einen Terminwechsel, eine verspätete Rückmeldung, eine unterbrochene Verbindung und eine befristete Vertretung. Eine zweite, rechtlich eigenständige Testpraxis erhält im Versuch ausschließlich den ausgewählten Bericht.

Der [automatisierte Vergleich](server/standortprobe.test.ts) spielt denselben Fall mit und ohne Portal und Sprachvorschau durch. In beiden Läufen werden sechs bestätigte Sitzungen, eine Absage und ein Ersatztermin geprüft. Eine davon getrennte Browserprobe unterbricht das Netz beim Hausbesuch. Zeiten und Fehler bei der Bedienung müssen noch unabhängig erhoben werden.

**Die Nummern beschreiben eine mögliche Reihenfolge für die Entwicklung.** Die Partnerarbeit zu Heilmitteln, Labor und TI kann bereits parallel zu 1.6 beginnen. Eine Teststelle für die Heilmittelabrechnung hätte für den geplanten Physiotherapie-Pilot Vorrang vor einem zusätzlichen Komfortmerkmal.

### Vorschlag ab 3.1

**Was passiert, wenn der bisherige IT-Dienstleister aufhört, ein Modul keine Pflege mehr erhält oder der Praxisserver ersetzt werden muss?** Für die nächste Etappe sollen Praxen selbst entscheiden können, wer ihre Installation betreut, welche Erweiterungen sie nutzen und welche Daten ein angeschlossener Dienst erhält.

| Vorschlag | Was neu hinzukommt | Erster überprüfbarer Versuch |
| --- | --- | --- |
| **3.1 · OpenHealth OS** | Ein optionales Installationsabbild für ausgewählte Mini-PCs bündelt ein gepflegtes Linux-System, die bestehende [Docker-Installation](docs/deployment.md) und die lokale Ersteinrichtung. Der Betrieb auf einem selbst verwalteten Server bleibt möglich. | Zwei Personen richten denselben Übungsbestand einmal vom Installationsmedium und einmal mit Compose ein. Aufwand, notwendige Hilfe und spätere Wartung vergleichen. |
| **3.2 · Wartung und Gerätewechsel** | Eine lokale Ansicht führt durch die [Betriebsprüfung](docs/betrieb.md), zeigt die letzte erfolgreiche Rücksicherung und erstellt nach Vorschau ein Diagnosepaket für den gewählten Support. | Auf einem Ersatzrechner eine Sicherung einspielen. Der Testbericht unterscheidet den letzten Sicherungslauf von der letzten geprüften Wiederherstellung. Markierte Testnamen, Akteninhalte und Schlüssel fehlen im Diagnosepaket. |
| **3.3 · Offener Marktplatz** | Mehrere [Modulverzeichnisse](docs/community.md) direkt in der Anwendung verwalten. Für Module, Formulare und Praxisprofile sind Herkunft, Pflegeende, kompatible Versionen und Rückrufe sichtbar. Eine Praxis kann ihr eigenes Verzeichnis betreiben. | Eine Quelle fällt aus, eine zweite bietet dieselbe Kennung unter anderem Herausgeber an. Die Anwendung zeigt den Konflikt. Die Praxis kann die bisherige Fassung archivieren und ihre Einträge weiterhin lesen. |
| **3.4 · Geräteanschlüsse** | Ein Gerätepartner liefert einen eigenen Adapter mit Versionsangabe und wiederholbaren Testfällen für das [Austauschlabor](docs/austauschlabor.md). Eingehende Messungen landen zunächst zur Prüfung in einer Liste. | Mit einem benannten Gerätemodell eine Testmessung zweimal einlesen, anschließend eine korrigierte Fassung senden. Unklare Zuordnungen bleiben offen. Nach Abschalten des Adapters bleiben bestätigte Ergebnisse lesbar. |
| **3.5 · Patienten-App** | Das Portal aus 2.1 um eine installierbare Web-App erweitern. Eine Person kann bei zwei Praxen eigene Termine und freigegebene Unterlagen getrennt verwalten. Für eine Bezugsperson lässt sich ein bestimmter Inhalt befristet freigeben. | Eine Bezugsperson darf nur einen Übungsplan von Praxis A abrufen. Mit Ablauf der Freigabe endet der weitere Abruf. Praxis B bleibt getrennt. Ausdruck und telefonische Terminabstimmung bleiben möglich. |
| **3.6 · Planung im Vergleich** | Die Leitung probiert Änderungen am Wochenplan in einer getrennten Vorschau aus. Wie viele Termine lassen sich halten, wenn ein Raum ausfällt oder eine Fachkraft nur vormittags arbeitet? | Zwei Varianten auf derselben Testwoche vergleichen. Die Vorschau erklärt verdrängte Termine, freie Minuten und zusätzliche Wegezeit. Der echte Kalender bleibt unverändert. |
| **3.7 · Lokale KI-Assistenten für die Verwaltung** | Aus einer bestätigten Planvariante einen Arbeitsvorschlag mit betroffenen Terminen, Ersatzmöglichkeiten und Rückrufaufgaben erstellen. Für jeden Schritt zeigt die Vorschau Quelle, Zuständigkeit und Wirkung. | Während der Prüfung wird ein vorgeschlagener Platz anderweitig gebucht. Der veraltete Schritt wird gesperrt. Bestätigte Aufgaben entstehen bei Wiederholung nur einmal. Buchungen und Nachrichten benötigen eine eigene Freigabe. |

**Was zuerst erproben?** Den Gerätewechsel aus 3.2 bereits mit der vorhandenen Compose-Installation testen. Die Ergebnisse zeigen, an welchen Stellen ein Installationsabbild wirklich hilft. Vor dauerhafter Pflege von OpenHealth OS müssen Zuständigkeit, Kosten, unterstützte Geräte und der Umgang mit Systemupdates geklärt sein. Der Marktplatz und die KI-Dienste bleiben optional. Ein Geräteadapter kann unabhängig davon starten, sobald ein Testpartner verfügbar ist.

### Zielbild 4.0

**Eine Praxis übergibt die Betreuung an einen anderen IT-Dienstleister und arbeitet mit ihren bisherigen Akten, Konten und Modulen weiter.** Die Probe verbindet den [Wiederanlauf](docs/wiederanlauf.md) mit einem Wechsel der technischen Verantwortung. Eine unabhängige Person folgt ausschließlich den übergebenen Unterlagen. Der Versuch findet mit synthetischen Daten und einer getrennten Ersatzinstallation statt.

1. **Freitag · Übergabe vorbereiten.** Die Praxisleitung prüft die Liste der Geräte, Paketstände, Modulquellen, Verträge und offenen Wartungsaufgaben. Sie benennt die zuständigen Personen für die [getrennte Schlüsselverwahrung](docs/wiederanlauf.md#1--einrichten-und-schlüssel-trennen) und prüft den Zugang zur [zweiten Sicherungskopie](docs/tresor.md). Zugangsdaten gehören nicht in die Übergabeliste.
2. **Samstag · Rechner wechseln.** Das neue Team baut die Installation aus lokal vorhandenen Paketen und der Sicherung auf. Der bisherige Dienstleister ist nicht erreichbar. Eine Modulquelle fällt aus. Das Team gleicht die wiederhergestellte Sperrliste mit der getrennt verwahrten jüngsten Fassung ab. Ein nach der Sicherung zurückgerufenes Modul bleibt gesperrt. Die Praxis prüft, ob sie die bisherigen Einträge weiterhin im Archiv lesen kann.
3. **Sonntag · Zuständigkeiten prüfen.** Die Praxis entzieht die bisherigen Wartungszugänge, prüft bestehende Sitzungen und richtet persönliche Zugänge für das neue Team ein. Ein technisches Konto versucht erfolglos, über die Anwendung eine Akte zu öffnen. Die Praxis prüft den getrennten administrativen Zugriff auf den Server ebenfalls.
4. **Montag · Arbeitsbeginn proben.** Empfang und Behandlung setzen den [Fall aus 3.0](docs/standortprobe.md) bei drei von sechs Einheiten fort. Ein bereits bestätigter Ersatztermin bleibt erhalten. Der Abschluss enthält genau sechs Nachweise. Eine neue Sicherung wird auf einer separaten Testumgebung wiederhergestellt.

**Ergebnis festhalten.** Vorher vereinbarte Ausfallzeit und zulässigen Datenverlust mit dem Versuch vergleichen. Fehlende Unterlagen, erforderliche Hilfe und verbliebene Zugänge dokumentieren. Die Praxis muss außerdem ihren [vollständigen Datenbestand](docs/ausstieg.md) ohne die laufende Anwendung lesen können. Der Versuch begründet keine Betriebsfreigabe. [Wartungszusagen](docs/wartung.md) und die fachlichen Prüfungen bleiben eigene Entscheidungen.

### Vorschlag ab 4.1

**Kann eine Praxis eine fehlende Funktion selbst entwickeln, anderen Praxen beibringen und später die Pflege abgeben?** Als Beispiel dient eine Übungsgruppe mit sechs Plätzen. Der Empfang plant die Belegung, die Behandlung erfasst Rückmeldungen zu jeder Person getrennt. Eine zweite Praxis möchte denselben Ablauf mit vier Plätzen und einer eigenen Warteliste nutzen.

| Vorschlag | Was neu hinzukommt | Erster überprüfbarer Versuch |
| --- | --- | --- |
| **4.1 · OpenHealth Studio** | Aus Formularen, Ansichten, Rollen und Regeln ein vollständiges Modul zusammenstellen. Eine Vorschau zeigt denselben Fall aus Sicht von Empfang und Behandlung. Das Projekt lässt sich als lesbare Dateien exportieren. | Eine Logopädiepraxis beschreibt Gruppenangebot, Anmeldung, Absage und Rückmeldung. In der Empfangsansicht ist die Belegung sichtbar, der Inhalt persönlicher Rückmeldungen bleibt verborgen. |
| **4.2 · Automatische Modulprüfung** | Die [SDK-Werkstatt](docs/sdk-werkstatt.md) um mehrstufige Tests mit mehreren Konten, Zeitverlauf und parallelen Änderungen erweitern. Menschen und KI-Agenten können passende Testfälle zu einer Änderung einreichen. | Zwei Arbeitsplätze versuchen gleichzeitig, den letzten Platz zu buchen. Genau eine Buchung gelingt. Eine bewusst fehlerhafte Fassung mit doppelter Zusage fällt vor der Veröffentlichung durch. |
| **4.3 · OpenHealth Academy** | Ein Modul kann geführte Übungen mit erfundenen Daten, Rollenwechsel und nachvollziehbaren Lernzielen mitbringen. Nach dem Zurücksetzen beginnt die nächste Person mit demselben Ausgangsfall. | Eine neue Empfangskraft bearbeitet eine Absage und vergibt den Platz an eine wartende Person. Im zweiten Durchlauf löst sie einen veränderten Fall ohne Hinweise. Der normale Praxisbestand bleibt unberührt. |
| **4.4 · OpenHealth Connect** | Zwei Praxen können für einen konkreten Vorgang eine Anfrage, Antwort, Rückfrage oder Rücknahme austauschen. Jede Seite entscheidet selbst über die Zuordnung im eigenen System. | Eine simulierte Partnerpraxis fragt nach einem freien Platz. Sie erhält die Antwort ohne Teilnehmerliste. Eine verspätete Zusage zu einer zurückgezogenen Anfrage löst keine Buchung aus. |
| **4.5 · OpenHealth Research** | Einen Auswertungsplan mit Fragestellung, Einschlussregeln, Rechenweg und Beispieldaten teilen. Jede Praxis führt ihn lokal aus und prüft das Ergebnis vor einer möglichen Weitergabe. | Die Testfrage lautet „Wie viele kurzfristig frei gewordene Plätze wurden neu besetzt?“ Beide Teams erhalten mit denselben synthetischen Fällen dasselbe Ergebnis. Bei fehlenden Angaben wird die Unsicherheit sichtbar. Es erfolgt kein automatischer Versand. |
| **4.6 · Pflege über mehrere Versionen** | Eine zweite Person kann die Modulpflege anhand von Quellstand, Tests, Anleitung und dokumentierten Zuständigkeiten übernehmen. Vor dem Wechsel zeigt eine Vorschau Auswirkungen auf bestehende Daten, Rechte und lokale Anpassungen. | Das neue Team ergänzt ein optionales Feld. Alte Rückmeldungen bleiben lesbar, die zweite Praxis behält ihre vier Plätze. Eine Fassung mit zusätzlichen Leserechten wartet auf eine eigene Entscheidung. |

**Technischer Stand** · Die [Platzvergabe](server/openapi-reservations.json) reserviert begrenzte Plätze je Modul und Startminute. Die [SDK-Werkstatt](docs/sdk-werkstatt.md) prüft beide Reihenfolgen gleichzeitiger Anmeldungen. Die [Gruppenprobe](server/modules/reservations.test.ts) verwendet zusätzlich getrennte Konten und echte Datenbanktransaktionen. Der Versuch mit einem externen Team beginnt mit diesem festgehaltenen Schnittstellenstand. Benötigt das Team Änderungen am Kern, bleibt die unabhängige Übergabe offen.

### Zielbild 5.0

**Ein extern entwickeltes Fachmodul übersteht den Wechsel der Praxis und des Entwicklungsteams.** Die Probe baut auf der [unabhängigen Modulaufgabe](docs/sdk-werkstatt.md) auf. Alle Fälle sind erfunden. Die Übung umfasst Organisation und Dokumentation. Die [Abrechnung einer Gruppenbehandlung](docs/heilmittel.md) bleibt außerhalb des Versuchs.

1. **Praxis A entwickelt.** Ein externes Team erstellt das Gruppenmodul mit sechs Plätzen. Es liefert die Quellen, den benötigten API-Stand, ein Rechteprofil, Beispieldaten, einen Schulungsfall und automatisierte Prüfungen. Die Kernentwicklung dokumentiert jede notwendige Hilfestellung.
2. **Praxis B übernimmt.** Eine zweite Person installiert das Paket offline, begrenzt die Gruppe auf vier Plätze und schult den Empfang. Bei drei belegten Plätzen treffen zwei Anmeldungen gleichzeitig ein. Beide Personen wünschen bei voller Belegung einen Platz auf der Warteliste. Danach müssen vier Buchungen und ein Wartelistenwunsch vorliegen. Nach einer Absage und bestätigtem Nachrücken sind wieder vier Plätze belegt und die Warteliste ist leer.
3. **Beide prüfen die Trennung.** Die Behandlung dokumentiert für zwei Gruppenmitglieder unterschiedliche Rückmeldungen. Eine [Aktenkopie](docs/aktenkopie.md) für die erste Person enthält ausschließlich deren Angaben. Die Partnerpraxis erhält weder die interne Warteliste noch die Rückmeldungen.
4. **Team C übernimmt die Pflege.** Ohne Zugriff auf den Praxisbestand erstellt es mit den Beispieldaten die nächste Modulversion. Beide Praxen prüfen das Update auf getrennten Kopien. Sie erproben außerdem den Rückweg und lesen frühere Einträge nach der Stilllegung im [Modularchiv](docs/modulkatalog.md).

**Wie wir den Versuch bewerten.** Pro Team benötigte Hilfe, Zeit bis zur ersten erfolgreichen Buchung, Fehler bei der Übernahme und nötige Änderungen am Kern festhalten. Eine Doppelbuchung, ein unberechtigter Einblick oder ein verlorener Eintrag stoppt den betroffenen Versuch. Die Korrektur erhält einen wiederholbaren Test.

**Trägerschaft parallel klären.** Unter dem Arbeitstitel *OpenHealth Foundation* sollen Praxen, Beitragende und betreuende IT-Teams ein Modell für gemeinsame Entscheidungen und Finanzierung entwerfen. Bereits vor einer ersten Praxisfreigabe gehören Zuständigkeiten für Kern und Module, Vertretung, [Meldestelle](SECURITY.md), [Wartungsbudget](docs/wartung.md) und Umgang mit Interessenkonflikten auf den Tisch. Eine eigene Organisation und ihre Rechtsform sind offen.

### Vorschlag ab 5.1

**„Ich ziehe um. Welche Unterlagen nehme ich mit, was ist bei der neuen Praxis angekommen und was muss ich noch klären?“** Die Patienten-App aus 3.5 zeigt freigegebene Inhalte einzelner Praxen. Als nächsten Schritt soll eine Person ausgewählte Unterlagen auch nach Ende des Portalzugangs selbst verwahren, verstehen und gezielt weitergeben können. Die neue Praxis kann eine andere Software verwenden.

| Vorschlag | Was die Person tun kann | Erster überprüfbarer Versuch |
| --- | --- | --- |
| **5.1 · Persönliche Unterlagenmappe** | Freigegebene Kopien aus zwei Praxen auf dem eigenen Gerät verschlüsselt verwahren und mit einem eigenständigen Leser offline öffnen. Jede Unterlage behält Quelle, Verfasser, Erstellungsdatum und Fassung. | Zwei Dateien mit gleichem Namen aus verschiedenen Praxen bleiben unterscheidbar. Nach Abschaltung beider Testportale lassen sich die übernommenen Kopien weiterhin öffnen. |
| **5.2 · Verständliche Zeitleiste** | Termin, Bericht, Übungsplan und spätere Änderung im Zusammenhang lesen. Die Ansicht zeigt die aktuelle Fassung und führt direkt zum Original. Große Schrift, Tastaturbedienung, Vorlesesoftware und eine Druckansicht berücksichtigen. | Eine Testperson findet ohne Anleitung die gültige Planfassung und den Grund der Änderung. Sie kann denselben Schritt auf Papier nachvollziehen. Unklare Datumsangaben bleiben sichtbar. |
| **5.3 · Eigene Angaben und Rückfragen** | Eine Frage an einer konkreten Textstelle hinterlegen, einen eigenen Hinweis ergänzen oder die ausstellende Praxis um Prüfung bitten. Private Notizen bleiben zunächst auf dem eigenen Gerät. | Eine Testperson meldet ein falsches Termindatum. Die Meldung bleibt als persönliche Angabe erkennbar. Erst eine bestätigte [Berichtigung](docs/aktenkopie.md) der Praxis ergänzt das Original. |
| **5.4 · Gezielte Weitergabe** | Für einen bestimmten Empfänger einzelne freigegebene Unterlagen samt zugehörigen Berichtigungen auswählen. Die Vorschau zeigt den genauen Inhalt vor der Ausgabe. | Bei Auswahl eines Berichts und eines Übungsplans fehlen eine private Notiz, ein weiterer Bericht und die Namen anderer Gruppenmitglieder auch in Dateinamen und Verweisen. Eine nachträgliche Änderung verlangt eine neue Prüfung. |
| **5.5 · Übernahme in eine andere Software** | Eine lesbare und eine strukturierte Fassung mit dokumentiertem Format mitgeben. Die empfangende Praxis prüft Zuordnung, Herkunft und unterstützte Inhalte vor der Übernahme. | Ein unabhängig entwickeltes Testprogramm zeigt den Bericht ohne Installation des ursprünglichen Fachmoduls. Es weist unbekannte Felder und ungeklärte Zuordnungen einzeln aus. Wiederholtes Einlesen legt weder eine zweite Person noch einen weiteren Bericht an. |
| **5.6 · Empfang und spätere Korrekturen** | Anhand eines Belegs pro Dokument sehen, was eingegangen, übernommen oder noch offen ist. Eine spätere Berichtigung lässt sich nach erneuter Auswahl mit Bezug zur früheren Fassung nachreichen. | Eine Rückmeldung geht verloren und wird erneut eingelesen. Der Stand bleibt eindeutig. Eine Korrektur vor dem ursprünglichen Bericht wartet auf Zuordnung. Ohne Rückmeldung bleibt der Empfang unbestätigt. |

**Ausgangspunkt und Grenzen.** Die heutige [Aktenkopie](docs/aktenkopie.md) enthält lesbare und strukturierte Daten einer Person. Die ZIP-Datei ist unverschlüsselt. Der [Stammdatenaustausch](docs/exchange.md) und die [Umzugsprobe](docs/umzug.md) lösen jeweils andere Aufgaben. Für die persönliche Mappe sind Schutz bei Geräteverlust, Wiederzugang, Herkunftsprüfung und die Übergabe an ein Fremdsystem eigenständig zu entwickeln und zu prüfen. Beim Beenden eines Online-Zugriffs muss die Oberfläche erklären, dass bereits ausgehändigte Kopien beim Empfänger verbleiben. Der Datenaustausch mit der ePA bleibt ein [separates Vorhaben](#13-datenaustausch-abrechnung-und-ti).

**Laborstand** · Die [Praxis gibt signierte Textkopien aus](docs/mappen-ausgabe.md). Die Patientin prüft die Herkunft und speichert ihre [Unterlagenmappe](docs/unterlagenmappe.md) verschlüsselt auf dem Gerät. Das [Austauschformat](docs/mappenformat.md) lässt sich ohne OpenHealth lesen. Die neue Praxis und der Papierweg sind im Test nachgestellt.

### Zielbild 6.0

**Eine Patientin wechselt die Praxis, ohne dass beide Praxen dieselbe Software oder ein gemeinsames Konto benötigen.** Der Versuch verwendet die erfundene Maja Testfall aus der [Standortprobe](docs/standortprobe.md). Nach Abschluss ihrer Serie zieht sie um. Die neue Physiotherapiepraxis arbeitet mit einem unabhängigen Testprogramm.

1. **Auswählen.** Maja nimmt den Abschlussbericht und den aktuellen Übungsplan mit. Die Vorschau nennt genau zwei Unterlagen. Ihre private Frage und ein nicht ausgewählter Bericht aus einer zweiten Praxis bleiben in der Mappe. Das Team prüft die tatsächliche Ausgabe auf unerwünschte Inhalte.
2. **Ohne Verbindung öffnen.** Die bisherige Praxis schaltet ihr Testportal ab. Maja öffnet die beiden Unterlagen offline. Eine zweite Testperson führt den Übergabeweg mit einem Ausdruck und ohne Smartphone durch.
3. **Verwechslung verhindern.** In der neuen Praxis existiert eine namensgleiche Testperson. Die Zuordnung bleibt bis zum persönlichen Abgleich offen. Nach Klärung übernimmt die Praxis den Bericht und stellt den Plan zur Prüfung zurück. Der Beleg zeigt zwei eingegangene Unterlagen, eine übernommen und eine offen.
4. **Eine Berichtigung nachreichen.** Die erste Praxis berichtigt ein Datum. Maja gibt die Ergänzung gezielt weiter. Die neue Praxis kann Original und Berichtigung gemeinsam lesen. Eine zweite Zustellung verändert die Anzahl der Berichte nicht.
5. **Abgleichen.** Die neue Praxis bestätigt den Plan. Beide Seiten erkennen zwei übernommene Unterlagen und eine zugeordnete Berichtigung. Die empfangende Praxis hat keinen dauerhaften Zugriff auf Majas Mappe. Der Papierweg erhält eine eigene Empfangsbestätigung.

**Entscheidung vor größerem Ausbau.** Zuerst eine kleine Testdatei, die Beschreibung des Formats und einen unabhängigen Leser erproben. Mit Testpersonen die Schritte bis zum Auffinden der aktuellen Fassung, notwendige Rückfragen und verlorene Angaben erfassen. Jede falsche Zuordnung oder unbeabsichtigte Weitergabe stoppt den Versuch. Eine echte Übernahme mit einem Praxissoftwareanbieter bleibt ein eigener Partnernachweis.

### Vorschlag ab 6.1

**„Was möchte ich beim nächsten Termin besprechen, und was davon behalte ich für mich?“** Nach dem Praxiswechsel hat Maja Testfall ihre Unterlagen auf dem eigenen Gerät. Sie will herausfinden, wie sich die vereinbarten Übungen in ihren Arbeitstag einfügen. Dafür möchte sie eine Woche lang eigene Beobachtungen festhalten. Der Praxis will sie am Ende nur eine Frage stellen.

| Vorschlag | Was neu hinzukommt | Erster überprüfbarer Versuch |
| --- | --- | --- |
| **6.1 · OpenHealth Home** | Auf dem eigenen Gerät ein privates Tagebuch mit selbst gewählten Alltagszielen, kurzen Einträgen und optionalen Erinnerungen führen. Ein Bezug zu einer bestimmten Planfassung ist möglich. | Sieben Tage ohne Praxisverbindung erproben. Nach einem Planwechsel bleibt jeder frühere Eintrag mit der damaligen Fassung verbunden. Erinnerungen lassen sich pausieren. |
| **6.2 · Eigene Messwerte** | Ausgewählte Daten aus einer Uhr oder einer lokalen Datei einlesen. Quelle, Einheit und Erfassungszeit bleiben sichtbar. Einträge von Hand und importierte Werte lassen sich getrennt betrachten. | Dieselbe Testdatei zweimal einlesen. Eine doppelte Messung zählt einmal. Ein Tag ohne Messung bleibt offen. Eine erfasste Bewegung gilt für sich allein noch nicht als bestätigte Übung. |
| **6.3 · OpenHealth Intelligence** | Ein optionales lokales Modell ordnet ausgewählte Notizen und beantwortet Fragen zu den eigenen Unterlagen. Jede Aussage führt zurück zum Eintrag oder zur Dokumentfassung. Die manuelle Ansicht bleibt verfügbar. | Bei vier bestätigten Tagen, einer ausdrücklichen Pause und zwei Tagen ohne Eintrag muss die Zusammenfassung alle drei Gruppen unterscheiden. Für die Pause darf sie keinen Grund erfinden. |
| **6.4 · Gespräch vorbereiten** | Eigene Fragen sammeln, priorisieren und eine kurze Gesprächsliste drucken. Zu jeder Frage kann die Person gezielt einen Beleg auswählen. Eine Vorschau zeigt genau die für das Gegenüber bestimmte Fassung. | Von drei Fragen wird eine ausgewählt. Die Druckfassung enthält nur diese Frage. Auch Überschriften, Dateinamen und Verweise verraten keine privaten Notizen. |
| **6.5 · OpenHealth Network** | Die Person kann die ausgewählte Frage einem konkreten Termin bei einer Praxis zuordnen. Der Eingang dort und eine Antwort sind getrennt erkennbar. Jede weitere Übermittlung erfordert eine neue Auswahl. | Die Nachricht trifft nach einem Verbindungsabbruch zweimal ein. Die Praxis sieht sie einmal. Beim Wechsel der Zielpraxis verfällt die bisherige Bestätigung. Spätere Änderungen am Tagebuch bleiben lokal. |
| **6.6 · Nach dem Gespräch** | Eigene Notizen, die Antwort der Praxis und einen gemeinsam vereinbarten nächsten Schritt getrennt aufbewahren. Beide Seiten entscheiden, was sie in ihre eigenen Unterlagen übernehmen. | Die Praxis beantwortet eine Frage, zwei weitere bleiben privat und offen. Ein persönlicher Merksatz verändert weder den freigegebenen Übungsplan noch die Dokumentation der Praxis. |

**Aufgabenteilung.** Das Tagebuch funktioniert eigenständig. Geräteimporte und die [lokale KI](docs/modellprobe.md) sind einzeln zuschaltbar. Die Zusammenfassung bleibt zunächst privat. Sie gibt keine Diagnose oder Behandlungsempfehlung. Das Netzwerk übermittelt nur die konkret bestätigte Nachricht samt ausgewählten Anlagen. Der Praxisserver erhält keinen fortlaufenden Zugriff auf das persönliche Gerät. Für die Praxis ist der Eingang der Nachricht von der bewussten Übernahme in die Akte getrennt.

**Laborstand** · [OpenHealth Home](docs/home.md) verbindet das [Tagebuch](docs/tagebuch.md) mit der verschlüsselten persönlichen Mappe. [Terminfragen](docs/praxisfragen.md) lassen sich über die Patienten-App oder als Datei übergeben. Die Praxis prüft die Nachricht und entscheidet gesondert über die Dokumentation. Bedienversuche mit Testpersonen, reale Geräte und eine unabhängige Prüfung stehen aus.

### Zielbild 7.0

**Aus einer privaten Woche wird eine einzige Frage an die Praxis.** Der Versuch soll zeigen, ob Maja auch mit Lücken im Tagebuch ein Gespräch vorbereiten kann und zuverlässig erkennt, welche Angaben die Praxis sieht. Verwendet werden ausschließlich erfundene Daten und zwei simulierte Praxen.

1. **Die Woche rekonstruieren.** Montag, Dienstag, Donnerstag und Samstag sind als „geübt“ markiert. Mittwoch ist als Pause erfasst. Freitag und Sonntag bleiben leer. Maja muss die vier Bestätigungen, die Pause und die zwei unbekannten Tage im Wochenüberblick und in einer optionalen Zusammenfassung wiederfinden.
2. **Eine Frage auswählen.** Maja schreibt „Wie kann ich meine Übungen besser in den Arbeitstag integrieren?“ Zwei weitere Fragen bleiben privat. Sie wählt die neue Physiotherapiepraxis, prüft die Vorschau und bestätigt die einzelne Frage ohne Anlage.
3. **Den tatsächlichen Eingang vergleichen.** Die neue Praxis erhält genau eine Frage mit dem notwendigen Terminbezug. Die frühere Praxis erhält nichts. Beide sehen weder das Tagebuch noch die Messwerte oder den privaten KI-Entwurf. Das Team prüft die übermittelten Daten zusätzlich zur sichtbaren Ansicht.
4. **Das Gespräch abschließen.** Die Behandlung antwortet. Erst nach fachlicher Prüfung kann sie eine eigene Gesprächsnotiz in der Akte speichern. Maja markiert die Frage als besprochen. Eine spätere Änderung ihrer privaten Notiz verändert keine bereits übermittelte Nachricht.

**Erster Versuch mit kleinem Aufwand.** Den Fall zuerst mit einer Papierwoche, drei Fragekarten und einem Umschlag durchspielen. Vor der Übergabe sagt die Testperson voraus, was die Praxis darin finden wird. Dieselbe Aufgabe später am Gerät ohne KI und anschließend mit lokaler Zusammenfassung wiederholen. Vorhersage und tatsächlichen Inhalt vergleichen, Zeit und notwendige Korrekturen festhalten. Bei unbeabsichtigter Weitergabe den Versuch stoppen. Eine zusätzliche Funktion bleibt nur dann im Vorschlag, wenn die Testpersonen damit Fragen leichter vorbereiten oder den Umfang der Weitergabe besser verstehen.

### Vorschlag ab 7.1

**„Mein Termin wurde verschoben. Wer kann mich jetzt fahren, und wie verhindere ich, dass der alte Hinweis in der Küche erscheint?“** Maja Testfall wohnt mit einer weiteren Person zusammen und bittet gelegentlich ihren Bruder um eine Fahrt. Sie möchte ihm den Treffpunkt und die Abfahrtszeit nennen. Ihren Kalender, ihre Praxisunterlagen und ihr privates Tagebuch behält sie für sich.

| Vorschlag | Was neu hinzukommt | Erster überprüfbarer Versuch |
| --- | --- | --- |
| **7.1 · Lokale Geräteanbindung** | Eine optionale Erweiterung von OpenHealth Home verbindet ausgewählte Geräte im Haushalt. Als erste Anbindung ist Home Assistant vorgesehen. Die Person wählt pro Gerät aus, welche Signale es erhalten darf. | Eine Testlampe erhält nur das Signal für einen neutralen Hinweis. In den übertragenen Daten fehlen Name, Praxis, Terminart und Tagebuchinhalt. Der Praxisserver braucht keinen Zugang zum Hausnetz. |
| **7.2 · Eigene Alltagsregeln** | Nach dem Vorbild der [Workflow-Vorschau](docs/workflows.md) Regeln auf dem persönlichen Gerät ausprobieren. Abfahrtszeit aus bestätigtem Termin und selbst gewählter Wegezeit berechnen, Ruhezeiten berücksichtigen und vorab alle geplanten Hinweise zeigen. | Drei erfundene Termine mit einer Verschiebung und einer Absage simulieren. Die Vorschau zeigt die verbleibenden Hinweise und erklärt, warum die anderen entfallen. Kein Gerät wird während der Vorschau angesteuert. |
| **7.3 · Gemeinsame Zeitfenster** | Zwei Personen vergleichen für eine konkrete Fahrt freiwillig ausgewählte Zeitfenster. Sie können einen passenden Terminwunsch an den Empfang weitergeben. | Bei Verfügbarkeit von 9 bis 12 Uhr und von 11 bis 14 Uhr ist die gemeinsame Stunde von 11 bis 12 Uhr sichtbar. Die Praxis erhält erst nach Bestätigung einen Terminwunsch. Private Kalendereinträge und Gründe für belegte Zeiten bleiben verborgen. |
| **7.4 · Begleitung organisieren** | Eine Person für eine einzelne Fahrt anfragen. Abholung, Zusage, Absage und Ersatz getrennt vom [Praxistermin](docs/kalender.md) verwalten. Die Vorschau zeigt, was die angefragte Person erfährt. | Nach einer Terminverschiebung benötigt die geänderte Fahrt eine neue Zusage. Eine verspätete Antwort auf die erste Anfrage bestätigt die zweite Fahrt nicht. Eine abgesagte Fahrt lässt den Behandlungstermin bestehen. |
| **7.5 · Bedienung im Alltag** | Hinweise wahlweise als Lichtsignal, große Schaltfläche oder lokale Sprachausgabe erhalten. Eine Taste kann den eigenen Hinweis quittieren oder verschieben. Einzelheiten sind auf dem persönlichen Gerät abrufbar. | Zwei Personen haben zur gleichen Uhrzeit einen Hinweis. Die persönliche Taste quittiert nur den zugeordneten Hinweis. Ein gemeinsam genutztes Display zeigt im Gastmodus keine persönlichen Termine. Quittieren bestätigt weder eine Fahrt noch die Teilnahme an einer Sitzung. |
| **7.6 · Geräte wechseln und Regeln mitnehmen** | Selbst erstellte Regeln als geprüfte Vorlagen exportieren. Beim Wechsel der Haussteuerung zeigt eine Vorschau, welche Geräte neu zugeordnet werden müssen. Vorlagen lassen sich mit synthetischen Beispielen in der [Modulwerkstatt](docs/sdk-werkstatt.md) testen. | Die Vorlage enthält weder Zugänge noch echte Termine oder Gerätekennungen. Ein neu erkanntes Gerät bleibt bis zur ausdrücklichen Zuordnung inaktiv. Die persönliche Terminliste funktioniert während des Wechsels weiter. |

**Umfang der ersten Probe.** Mit einem simulierten Taster und einer Anzeige beginnen. Eine echte Home-Assistant-Anbindung erst an einer getrennten Testinstallation prüfen. Die Praxis kann Terminänderungen über den vereinbarten Weg mitteilen. Welche Regeln, Geräte oder Hilfspersonen jemand zu Hause nutzt, entscheidet die Person selbst. Die Erweiterung dient der Alltagsorganisation. Medizinische Geräte, Notfallalarme und eine automatische Überwachung von Personen liegen außerhalb dieses Versuchs.

**Laborstand** · Die [Haushaltsprobe](docs/haushalt.md) verbindet den [Terminabgleich](docs/terminabgleich.md) mit der [Fahrtanfrage](docs/begleitung.md). Für die [Haussteuerung](docs/haussteuerung.md) gibt es eine getrennte Testanzeige und einen lokalen Adapter. Ein unabhängiger Test mit Personen und den jeweiligen Haushaltsgeräten steht aus.

### Zielbild 8.0

**Ein verschobener Termin, eine passende Fahrt und genau ein aktueller Hinweis.** Zwei Personen im Haushalt und eine externe Begleitperson spielen den folgenden Fall mit erfundenen Daten durch.

1. **Ursprünglicher Termin.** Maja hat um 10:30 Uhr einen Termin. Sie plant 30 Minuten für die Fahrt ein. Ihr Bruder sagt die Abholung um 10 Uhr zu. Die persönliche Vorschau zeigt den Hinweis für 10 Uhr.
2. **Umbuchung.** Die Praxis bietet 11:30 Uhr an. Bis zur Bestätigung bleibt die bisherige Buchung sichtbar. Nach bestätigter Umbuchung entfällt der alte Hinweis. Für die Abholung um 11 Uhr fragt Maja ihren Bruder erneut an. Er erhält nur die von ihr ausgewählten Angaben zur Fahrt.
3. **Unterbrechung.** Die Haussteuerung ist während der Änderung ausgeschaltet. Auf Majas Gerät bleibt die neue Zeit sichtbar. Beim Neustart um 10:15 Uhr gleicht die Erweiterung den aktuellen Stand ab. Sie holt den alten Hinweis nicht nach. Eine doppelt eingegangene Änderung erzeugt keinen weiteren Hinweis.
4. **Abfahrt.** Der Bruder bestätigt die neue Fahrt. Um 11 Uhr erscheint genau ein neutrales Signal für Maja. Die zweite Person im Haushalt kann daraus keine Termindetails abrufen. Der Empfang sieht die bestätigte Umbuchung. Er erhält keine Daten über die Fahrt oder die Bedienung der Geräte.

**Was die Erweiterung leisten muss.** Den Fall einmal mit einer persönlichen Terminliste und einmal mit der Haussteuerung durchspielen. Vergleichen, wie oft eine Zeit von Hand nachgetragen werden muss, ob veraltete Hinweise erscheinen und ob jede Person vor der Bestätigung erkennt, wer welche Angaben erhält. Bei Ausfall der Anbindung müssen Termin und Fahrt weiterhin manuell organisierbar sein. Die erste Physiotherapie-Pilotpraxis kann alle bisherigen Kernabläufe unabhängig von der Haussteuerung erproben.

### Vorschlag ab 8.1

**„Morgen komme ich nach Hause. Wer meldet sich bei mir, wer klärt den abweichenden Plan und wer wartet noch auf einen Befund?“** Die Patientin soll für jeden offenen Punkt eine Ansprechstelle kennen. Die beteiligten Einrichtungen können eine Aufgabe annehmen, zurückgeben oder mit einer Rückfrage versehen. Für die erste Probe genügt je Einrichtung ein eng begrenztes Modul mit einer simulierten Gegenstelle.

| Vorschlag | Was neu hinzukommt | Erster überprüfbarer Versuch |
| --- | --- | --- |
| **8.1 · OpenHealth Hospital** | Eine Klinik stellt für die Entlassung einen vorläufigen Bericht, die noch ausstehenden Unterlagen und die vorgesehenen Ansprechstellen zusammen. Änderungen an einer späteren Fassung werden hervorgehoben. | Der endgültige Bericht trifft vor einer verspäteten Kopie des vorläufigen Berichts ein. Die endgültige Fassung bleibt aktuell. Eine noch unbeantwortete Rückfrage bleibt mit ihrer Quelle verknüpft. |
| **8.2 · OpenHealth Care** | Ein ambulanter Pflegedienst nimmt eine Besuchsanfrage an oder gibt sie mit Begründung zurück. Das zuständige Team kann offene Punkte beim Schichtwechsel übergeben. | Der erste Dienst hat keine Kapazität. Die Klinik sieht die offene Anfrage wieder und fragt einen zweiten Dienst an. Die Patientin sieht erst nach dessen Zusage einen bestätigten Besuch. |
| **8.3 · OpenHealth Pharmacy** | Für eine Rückfrage zu zwei Fassungen eines Medikationsplans die abweichenden Angaben mit Quelle, Verfasser und Datum gegenüberstellen. Die Apotheke erhält den ausgewählten Ausschnitt und kann eine Antwort zu genau dieser Fassung senden. | Zwei erfundene Planstände widersprechen sich. Beide bleiben sichtbar, bis die zuständige Fachperson die Klärung dokumentiert. Eine verspätete Antwort auf eine frühere Fassung überschreibt keine bestätigte Angabe. |
| **8.4 · OpenHealth Lab** | Ausstehende Befunde über eine Auftragskennung verfolgen. Eingang, Zuordnung, fachliche Kenntnisnahme und Rückmeldung an die Patientin getrennt darstellen. | Eine doppelte Lieferung erzeugt einen Befund. Eine spätere Berichtigung löst eine erneute Prüfung aus. Die Kenntnisnahme der ersten Fassung gilt nur für diese Fassung. |
| **8.5 · OpenHealth Emergency** | Eine freiwillige, offline lesbare Notfallübersicht mit ausgewählten Kontakten und einzeln geprüften Angaben vorbereiten. Quelle, Prüfdatum und offene Widersprüche sind sichtbar. Die Person prüft die Ausgabe vor der Weitergabe. | Ein gesperrtes Testgerät zeigt keine persönlichen Inhalte. Bei einer veralteten Druckfassung ist der Ausgabestand erkennbar. Ungeklärte Planangaben erscheinen nicht als bestätigte Angaben. |
| **8.6 · OpenHealth International** | Die persönliche Übersicht und organisatorische Hinweise in einer zweiten Sprache anbieten. Übersetzte Texte, Originaldokumente und länderspezifische Module sind getrennt versioniert. | Beim Sprachwechsel bleiben Fristen, Uhrzeiten, Einheiten und Dokumentbezüge gleich. Eine fehlende Übersetzung ist gekennzeichnet. Die Auswahl der Sprache ändert weder Abrechnungsregeln noch Zuständigkeiten. |

**Gemeinsame Regel für Übergaben.** Für jeden offenen Punkt zeigt die absendende Stelle, wer gerade zuständig ist, bis wann eine Antwort erwartet wird und wer bei einer Rückgabe nachfasst. Bis zur ausdrücklichen Annahme bleibt der Auftrag bei der bisherigen Stelle sichtbar. Ein technischer Empfangsbeleg bestätigt nur die Zustellung. Die Patientin sieht in ihrer Übersicht die vereinbarten nächsten Schritte und den Weg für Rückfragen. Keine beteiligte Stelle benötigt im Versuch einen Zugang zur vollständigen Akte einer anderen Einrichtung.

**Vorarbeiten nutzen.** Die [Hausarztbeispiele](docs/examples/family-care.json) enthalten bereits Olgas zwei Medikationsstände und Nellis Laborauftrag `TEST-L3`. Beide Beispiele getrennt als Vorproben verwenden. Für die gemeinsame Übung eine neue erfundene Person mit eigenen Kennungen anlegen. Das [Austauschlabor](docs/austauschlabor.md) dient als Ausgangspunkt für Wiederholungen und unklare Zuordnungen. Die [Aufgabenübergabe](docs/arbeitsbereich.md) innerhalb einer Praxis bleibt ein eigener Vorgang.

**Laborstand** · Die [Entlassungsprobe](docs/entlassung.md) verbindet sechs lokale Übungsbestände, den [Plan- und Befundabgleich](docs/plan-und-befund.md) und die [persönliche Übersicht](docs/notfalluebersicht.md). Unabhängige Einrichtungen, fremde Systeme und Testpersonen sind noch einzubeziehen.

### Zielbild 9.0

**Drei offene Punkte bleiben nach der Entlassung auch bei einer Ablehnung oder Korrektur nachvollziehbar.** Der Test verwendet getrennte Übungsbestände für Klinik, Hausarztpraxis, Pflegedienste, Apotheke und Labor. Er erprobt die Organisation einer Entlassung mit synthetischen Angaben. Medizinische Entscheidungen, tatsächliche Versorgung und Übertragungen an reale Empfänger sind ausgeschlossen.

1. **Vor der Entlassung.** Drei Punkte anlegen. Die Klinik koordiniert den ersten Pflegebesuch. Die Hausarztpraxis wird um Klärung der abweichenden Planstände und um Nachverfolgung eines ausstehenden Laborbefunds gebeten. Zunächst liegen der Klinik nur Empfangsbestätigungen vor. Die Übersicht zeigt weiterhin drei offene Punkte.
2. **Annahme und Rückgabe.** Die Hausarztpraxis nimmt die beiden Anfragen an. Der erste Pflegedienst lehnt ab. Nach Zusage des zweiten Dienstes bestätigt die Klinik die Besuchsorganisation. Der Besuch steht als vereinbart in der Patientenansicht. Die tatsächliche Durchführung ist weiterhin offen. Für die Entlassungskoordination bleiben zwei Punkte.
3. **Rückfragen klären.** Die Apotheke beantwortet die gezielte Frage der Praxis. Eine Fachperson dokumentiert den geprüften Planstand. Danach ist nur noch der Laborvorgang offen. Der identische Befund trifft zweimal ein. Die Praxis prüft ihn und hält die Rückmeldung an die Testpatientin fest. Jetzt sind alle drei Koordinationspunkte erledigt.
4. **Korrektur nach Abschluss.** Eine berichtigte Laborfassung trifft nach dem Schichtwechsel ein. Genau der Laborvorgang öffnet sich erneut. Die neue Zuständigkeit ist sichtbar. Der frühere Befund und die damalige Rückmeldung bleiben erhalten. Nach Prüfung und erneuter dokumentierter Rückmeldung sind wieder alle drei Punkte erledigt.

**Woran die Probe scheitern kann.** Eine unbestätigte Übergabe verschwindet, ein Auftrag landet bei einer namensgleichen Person, eine Korrektur bleibt ungelesen als erledigt markiert oder eine Stelle erhält zusätzliche Unterlagen. Diese Fälle einzeln nachstellen. Bei einer unterbrochenen Verbindung den vereinbarten Ersatzweg nutzen und nach Wiederanlauf doppelte Einträge ausschließen.

**Reihenfolge der Partnerproben.** Zuerst mit einer Klinik und einer Hausarztpraxis einen ausstehenden Testbefund bis zur Rückmeldung verfolgen. Dann Pflege und Apotheke einzeln einbeziehen. Die Notfallübersicht braucht eine eigene fachliche Prüfung. Für eine weitere Sprache die Verständlichkeit mit Testpersonen prüfen. Für einen Einsatz in einem weiteren Land bleiben Abläufe und Freigaben vor Ort zu klären. Diese Partnerproben können unabhängig von den Smart-Home-Vorschlägen beginnen.

### Von 9.1 bis 20.0

Im [Langfristplan mit allen 66 Zwischenstufen](docs/roadmap-10-20.md) hat jede Hauptversion sechs konkrete Prüffälle und eine gemeinsame Zielprobe. Die Nummern ordnen die Vorhaben. Die Auswahl der nächsten Arbeit richtet sich nach verfügbaren Testdaten, Partnern und den Ergebnissen des ersten Praxisversuchs.

- **10.0 bis 13.0** führen von den Landesmodulen über Therapieanträge und Privatrechnungen zur KV-Abrechnung und zum Austausch per KIM.
- **14.0 bis 16.0** ergänzen die Videosprechstunde, lokale KI für Sitzungsprotokolle und die Bedienung mit unterschiedlichen Hilfsmitteln.
- **17.0 bis 20.0** erproben den Weiterbetrieb einer Zweigstelle ohne Verbindung, den kontrollierten Wechsel lokaler KI-Modelle, die gemeinsame Auswertung von Abläufen und die Übergabe einer Praxis mit langfristig lesbarem Archiv.

### Weitere Entscheidungen mit Partnern

| Vorhaben | Erster begrenzter Versuch | Wer für den nächsten Schritt fehlt |
| --- | --- | --- |
| **Patientenportal und Online-Termine** | Als getrennte, optionale Anwendung eine Terminanfrage und deren Bestätigung erproben. Zwei Anfragen konkurrieren um denselben Platz. Der lokale Kalender bleibt auch bei Ausfall des Portals bedienbar. | Ein Praxisteam und Testpersonen für Identitätsprüfung, Stornierung und Rückfragen sowie eine unabhängige Prüfung des externen Zugangs. |
| **Hausarzt und Labor** | Einen synthetischen Laborauftrag mit Eingang, Zuordnung, Rückfrage und dokumentierter Kenntnisnahme durchspielen. Eine wiederholte Lieferung und ein uneindeutiger Personenbezug bleiben nachvollziehbar. | Hausarztpraxis und Laborpartner mit Testexporten und vereinbarten Zuständigkeiten. |
| **Abrechnung und TI** | Jeweils einen [abgegrenzten Vorgang](#13-datenaustausch-abrechnung-und-ti) einschließlich Ablehnung und Korrektur testen. Bei der KV-Abrechnung Testfälle und Prüflauf vereinbaren. Für KIM eine unabhängige Gegenstelle anbinden. | Fachpartner, passende Testzugänge und ein geklärter Prüfweg je Verfahren. |

### So ist der Zeitplan zu lesen

Monat 1 beginnt, wenn zwei Vollzeitkräfte für Entwicklung, regelmäßige Unterstützung für Betrieb und Tests sowie ein Praxisteam verfügbar sind. Überschneidungen sind beabsichtigt. Externe Prüfungen, Partnertermine und Beschaffung können den Plan verlängern. Nach vier und zwölf Wochen wird mit dem tatsächlichen Aufwand neu geschätzt.

> **Entscheidend ist der Nachweis.** Ein verstrichener Monat ersetzt keine Abnahme. Ohne Freigabe bleibt der nächste Schritt eine Probe mit erfundenen Daten. Version 1.0 gilt nur für den veröffentlichten Funktionsumfang.

**Lesepfade** · [Ausgangslage](#02-was-heute-funktioniert) · [Erste 90 Tage](#03-die-ersten-90-tage) · [Pilotentscheidung](#10-pilot-und-version-10) · [Weitere Ausbaustufen](#11-module-und-community) · [Entscheidungen](#15-verantwortung-und-planpflege)

## 02 Was heute funktioniert

Die folgende Tabelle beschreibt die Ausgangslage vor OH-01 bis OH-08 mit damals 53 bestandenen Tests. Der [90-Tage-Bericht](docs/90-tage.md) dokumentiert Schema 8 mit 67 Tests. Der [Stand für Schema 9](docs/meilenstein-03.md) umfasst 88 Tests und zusätzliche Browserproben. Die Berichte zu [0.4](docs/meilenstein-04.md) und [0.5](docs/meilenstein-05.md) dokumentieren den Ausbau mit Schema 10. [Version 0.6](docs/meilenstein-06.md) verwendet Schema 11. Das [Praxishandbuch](docs/workspace.md) beschreibt die Bedienung.

| Bereich | Bereits im Prototyp | Nächste Lücke |
| --- | --- | --- |
| Plattform | React, TypeScript, REST-API v1, modularer Monolith, PostgreSQL, Docker Compose | Reproduzierbare Releases, Überwachung und geprüfter Betrieb ohne Internet |
| Identität | Keycloak, mehrere Rollen, Formularrechte, Sitzungen, Sperre und Wechsel | Behandlungsteam, zeitlich begrenzte Vertretung, reale Geräte und Wiederzugang |
| Kalender | Tages-, Wochen- und Monatsansicht, Räume und Konfliktprüfung | Serientermine, Ausfall, Nachholung, konkurrierende Bearbeitung |
| Akte | Chronik, Vorlagen, verschlüsselte Entwürfe, PDF und Bilder | Verknüpfte Korrekturen, Dokumentprüfung, vollständige Aktenkopie |
| Arbeitstag | Aufgabenregeln für sechs Ereignisse, Befehlspalette und Suche in der offenen Akte | Übergaben, Benachrichtigungen und berechtigungsabhängige Suche |
| Module | Sechs lokale JSON-Module, Import, Abhängigkeiten, Aktivierung und Formularrechte | Versionierte Fachaktionen, Migrationen, signierte Pakete und sichere Laufzeiten |
| Austausch | Einzelne Stammdatensätze in FHIR R4 und GDT 2.1, CSV-Leistungsliste, lokale EML-Entwürfe | Datenübernahme, echte Übertragung, Abrechnung und TI-Verfahren |
| Betrieb | Feldverschlüsselung, optionale HTTPS-Konfiguration und verschlüsselte Sicherungsskripte | Überwachter Zeitplan, Schlüsselwechsel und kompletter Wiederanlauf am Zielstandort |
| Lokale KI | Adapter für Ollama und Whisper mit manueller Übernahme | Modelle auf Zielhardware prüfen, Fehler messen und Freigabe je Anwendung |

### Drei Grenzen der aktuellen Demo

- Die Demo erlaubt die Anmeldung allein mit Kennwort. Im regulären Keycloak-Realm ist ein zweiter Faktor vorgesehen. Physische Schlüssel sind noch praktisch zu testen.
- Reguläre Rollen wirken praxisweit. Die Praxisleitung kann den Zugriff auf das [Behandlungsteam](docs/behandlungsteam.md) oder auf eine [befristete Vertretung](docs/vertretung.md) beschränken. Die technische Administration hat allein keinen Aktenzugang. Vorhandene Administratorkonten behalten als Praxisleitung Vollzugriff.
- Die Anwendung verschlüsselt ausgewählte Inhalte. Metadaten, ältere Sicherungen und heruntergeladene Dokumente erfordern eigene Schutzmaßnahmen. Ein installierbares Modul hat noch keine fachliche Freigabe.

## 03 Die ersten 90 Tage

**Stand der Umsetzung** · [Ergebnisse und offene Abnahmen für OH-01 bis OH-08](docs/90-tage.md) · [Praxisszenario](docs/praxisprofil.md) · [Prüfregister](docs/pruefplan.md)

Die ersten zwölf Wochen sollen die größten Risiken sichtbar machen. Jedes Arbeitspaket erhält eine verantwortliche Person, einen Testfall und einen Ort für den Nachweis. Die Kennungen können direkt als Vorgänge im Projekt übernommen werden.

| Arbeitspaket | Federführung | Konkreter Abschluss |
| --- | --- | --- |
| OH-01 · Woche 1 | Produkt und Praxis | Empfang, Behandlung und Leitung beschreiben einen Praxistag. Pilotgrenzen und bisher führendes System sind schriftlich festgehalten. |
| OH-02 · Woche 1 bis 2 | Technik und Datenschutz | Datenfluss von Browser bis Sicherung, Rollenmatrix, unterstützte Geräte und Prüffragen aus Kapitel 09 liegen vor. |
| OH-03 · Woche 1 bis 2 | Entwicklung | Automatischer Build aus sauberem Checkout, Typprüfung, vollständiger PostgreSQL-Testlauf und Anmeldung mit echtem Keycloak. Fehlende Datenbanktests stoppen die Freigabe. |
| OH-04 · Woche 3 bis 4 | Backend | Messung der heutigen Patientenliste, Entwurf der serverseitigen Suche und Testbestand mit 10.000 synthetischen Personen. |
| OH-05 · Woche 3 bis 6 | Backend und Oberfläche | Zwei Plätze bearbeiten denselben Termin oder Stammdatensatz. Der zweite sieht einen Konflikt und behält seine Eingabe. |
| OH-06 · Woche 5 bis 8 | Plattform und Betrieb | Wiederholtes Speichern nach Netzunterbrechung erzeugt genau einen Datensatz und eine Folgeaufgabe. Erster Wiederaufbau auf leerem Testhost. |
| OH-07 · Woche 7 bis 10 | Praxis und Entwicklung | Befristete Vertretung, Entzug und Benutzerwechsel für Suche, direkte API, Akte, Dokumente, Aufgaben und Export geprüft. |
| OH-08 · Woche 9 bis 12 | Fachteam und Entwicklung | Korrektur am Original verlinkt, erste Aktenkopie mit Anlagen und Prüfbericht erzeugt. Sechs-Einheiten-Fall als wiederverwendbarer Test angelegt. |

### Entscheidungen nach 30, 60 und 90 Tagen

- **Tag 30.** Pilotprofil, Referenzhardware, erwartete Datenmenge und Risikoliste bestätigen. Offene externe Prüfungen terminieren.
- **Tag 60.** Version 0.2 anhand der Mehrplatztests beurteilen. Bei unerklärtem Datenverlust oder unberechtigtem Zugriff den Funktionsausbau zurückstellen.
- **Tag 90.** Aktenkopie und Vertretung in der Praxis demonstrieren. Restaufwand bis 0.3 schätzen und die nächsten zwei Meilensteine mit dem Team neu planen.

## 04 Version 0.2 · Mehrere Arbeitsplätze

**Monat 1 bis 2 · Verantwortlich sind Plattformteam und Testleitung.** Die Arbeitsabläufe und Geräte aus OH-01 und OH-02 bestimmen die Tests. Die Praxis benennt eine Ansprechperson für offene Fachfragen.

### Was im Kern bleibt

Der modulare Monolith bleibt die erste Betriebsform. Er verwaltet Identitäten, Patientenzuordnung, Kalender, Dokumente, Aufgaben, Einwilligungsnachweise, Rechte, Protokoll und Ereignisse. Eine Praxis betreibt eine Installation. Mehrere rechtlich getrennte Praxen in derselben Datenbank liegen außerhalb des ersten Piloten.

Der Kern liefert generische Verweise, Statuswechsel, Prüfregeln und Transaktionen. Ob eine abgesagte Behandlung eine Einheit verbraucht, bestimmt das Fachmodul. Das Plattformteam dokumentiert jede neue allgemeine Schnittstelle in der [API-Übersicht](server/README.md) und als maschinenlesbaren OpenAPI-Vertrag mit Versions- und Ablöseregeln.

### Drei technische Änderungen mit direktem Praxisnutzen

1. **Weniger Daten pro Abruf.** Die [Patientenroute](server/patients.ts) liefert seit OH-04 begrenzte Trefferseiten und gezielte Detailabrufe. Den [Suchindex](server/directory.ts) mit Blick auf Rückschlüsse aus Namen und Suchbegriffen prüfen. Keine ungeschützte Zweitkopie aller Freitexte anlegen.
2. **Konflikte sichtbar machen.** Stammdaten und Termine erhalten Revisionsnummern. Bei veraltetem Stand zeigt die Oberfläche beide Fassungen. Die Person entscheidet über die Übernahme. Gleichzeitige Raum- und Behandlerbuchungen werden serverseitig geprüft.
3. **Wiederholungen beherrschen.** Jede speichernde Aktion bekommt eine eindeutige Vorgangskennung. Änderung und auszulieferndes Ereignis gemeinsam speichern. Empfänger erkennen Wiederholungen und können nach Neustart aufholen. Bestehende Benachrichtigungen bleiben ein Wecksignal.

### Abnahme von 0.2

Für den Gerätevergleich führt die [Lastprobe aus 1.4 Alpha](docs/vergleichsmessung.md) Patientensuche im Browser und API-Messungen für Verzeichnis und Akten zusammen. Die Zeitgrenze unten gilt für die sichtbare Patientensuche. Die getrennten Browserkontexte im Labor müssen durch einen Versuch an den tatsächlichen Arbeitsplätzen ergänzt werden.

- Zwei Browser erzeugen absichtlich denselben Konflikt. Es gibt keine stille Überschreibung, doppelte Buchung oder doppelte Aufgabe.
- Bei 10.000 Testpersonen und zehn gleichzeitigen Arbeitsplätzen liefern 95 von 100 Suchanfragen innerhalb von 500 Millisekunden die erste Trefferseite. Hardware, Testdaten und Messpunkt im Browser stehen im Prüfbericht.
- Bei getrenntem Internet funktionieren Anmeldung, Kalender und Dokumentation im Praxisnetz. Ein Ausfall des lokalen Servers führt zum dokumentierten Ersatzverfahren.

## 05 Version 0.3 · Verlässliche Patientenakte

**Umsetzung im Labor** · [Ergebnisse und ausstehende Praxisabnahme](docs/meilenstein-03.md) · [Dokumente](docs/dokumente.md) · [Aktenkopie](docs/aktenkopie.md) · [Protokoll](docs/protokoll.md)

**Monat 2 bis 4 · Verantwortlich sind Praxisteam und Anwendungsentwicklung.** Die Freigabe setzt die Konflikt- und Wiederholungstests aus 0.2 voraus. Das Team prüft denselben Fall aus Sicht von Empfang, Behandlung, Vertretung und Technik.

### Rechte am konkreten Fall

Die [Rollenmatrix](server/access.ts) wird um den Bezug zur Behandlung und bei Bedarf zum Standort ergänzt. Eine Vertretung gilt für einen festgelegten Zeitraum und einen vereinbarten Personenkreis. Die API prüft die Freigabe zentral. Trefferzahlen, Verweise, Vorschauen, Aufgaben und Benachrichtigungen müssen dieselben Grenzen einhalten.

Die Praxis entscheidet, wer Termine und Kontaktdaten sieht und welche Hinweise im Kalender zulässig sind. Für begründete Ausnahmezugriffe werden Anlass, Dauer, Berechtigte und nachträgliche Kontrolle festgelegt. Eine fachfremde technische Rolle darf sich keine klinischen Rechte erteilen.

### Von der Eingabe bis zur Auskunft

- **Aufnahme.** Ähnliche Namen und Geburtsdaten markieren. Verwechslungen vor dem Speichern sichtbar machen. Eine Zusammenführung erfordert Prüfung, Herkunftsnachweis und einen Weg zur Korrektur.
- **Dokumentation.** Behandlungszeit, Erfassungszeit und Autor trennen. Entwurf, freigegebenen Eintrag, Nachtrag und Berichtigung eindeutig kennzeichnen. Ursprungsfassung, Zeitpunkt und Bezug bleiben nachvollziehbar.
- **Dokumente.** Eingang, Quarantäne, lokale Dateiprüfung, Zuordnung und Vorschau einführen. Versionen, Quelle und Prüfsumme aufbewahren. Einen falschen Bezug kontrolliert berichtigen.
- **Auskunft.** Vollständige Fallkopie mit Chronik, Modultexten, Anlagen und Inhaltsverzeichnis erzeugen. Vor der Herausgabe Identität, Umfang und Rechte Dritter prüfen. Eine gekürzte Ausgabefassung verändert das Original nicht.
- **Protokoll.** Über die letzten 200 Ereignisse hinaus filtern und prüfen können. Änderungen am Protokoll erkennbar machen, Zugriffe auf das Protokoll selbst erfassen und klinische Freitexte aus Betriebslogs fernhalten.

> **Abnahme.** Nach Ablauf einer Vertretung liefern auch schon offene Ansichten und direkte Aufrufe keine weiteren geschützten Inhalte. Ein Testfall mit zwei Korrekturen und drei Anlagen bleibt im Export vollständig nachvollziehbar. Eine Akte mit ähnlichem Namen bleibt getrennt.

## 06 Version 0.4 · Sechs Einheiten Physiotherapie

**Monat 4 bis 6 · Fachliche Verantwortung bei der Pilotpraxis.** Nach 0.3 verbindet das [Physiotherapie-Modul](modules/physiotherapy/manifest.json) Verordnung, Termine, Behandlungsverlauf und Abschluss. Die [Anleitung](docs/physiotherapie.md) und der [Prüfbericht](docs/meilenstein-04.md) beschreiben den umgesetzten Ablauf und die noch offene fachliche Abnahme.

### Ein Fall als gemeinsamer Abnahmetest

In 1.4 Alpha lässt sich unter **Generalprobe → Praxisablauf** der [Versuch vorbereiten und auswerten](docs/praxisablauf.md). Für Desktop und Tablet stehen optional zwei synthetische Akten zur Verfügung. Beide Personen arbeiten unter getrennten Kürzeln in ihrer jeweiligen Serie A. Die Kontrollserie B bleibt unangetastet. Der Server ermittelt den Stand. Das Team erfasst Dauer, Aktionen und Abweichungen für die Nachtests.

| Ereignis | Erwartetes Verhalten | Gezählt |
| --- | --- | --- |
| Aufnahme | Der Empfang legt eine Verordnung mit sechs Einheiten an, prüft die Zuordnung und plant Räume und Behandelnde. | 0 von 6 |
| Erste Behandlung | Die Therapeutin dokumentiert Ziel, Verlauf und Übung. Erneutes Speichern nach einem Verbindungsabbruch bleibt ohne Doppelung. | 1 von 6 |
| Absage | Der zweite Termin entfällt. Der Platz wird frei. Ein Ersatztermin bleibt mit der Serie verbunden. | 1 von 6 |
| Vertretung | Eine berechtigte Vertretung dokumentiert die nachgeholte Behandlung. Ihr Zugriff endet anschließend zur vereinbarten Zeit. | 2 von 6 |
| Berichtigung | Ein Nachtrag korrigiert die Übungsangabe. Der ursprüngliche Text bleibt lesbar. | 2 von 6 |
| Abschluss | Vier weitere Einheiten abschließen, Verlauf prüfen und einen Bericht mit der Leistungsliste abgleichen. | 6 von 6 |

### Was das Team dafür braucht

- **Empfang.** Wiederkehrende Termine, Warteliste, Verschieben per Tastatur, Raumwechsel, Urlaub und kollisionsfreie Ersatztermine. Ein Kalenderstatus allein erzeugt keine erbrachte Leistung.
- **Behandlung.** Vorlagen, individuelle Übungspläne, Zwischenbefund, Bericht und Abschluss. Eine siebte Sitzung löst einen Prüfschritt aus. Die Dokumentation eines tatsächlichen Kontakts bleibt möglich.
- **Leitung.** Offene Verordnungen, fehlende Nachweise und abweichende Zählungen als Arbeitsliste. Ein Abbruch der Serie braucht einen nachvollziehbaren Abschlussgrund.

> **Abnahme.** Zwei Personen führen den Fall unabhängig auf Desktop und Tablet durch. Beide erhalten sechs bestätigte Einheiten, eine dokumentierte Absage und einen nachvollziehbaren Nachtrag. Eine zweite Serie derselben Person bleibt unverändert. Es erfolgt keine externe Übermittlung.

## 07 Version 0.5 · Sicherung und Wiederanlauf

**Monat 6 bis 8 · Verantwortlich sind Betrieb und Sicherheitsverantwortliche.** Die Vorarbeiten beginnen in Monat 1. Für die Abnahme werden vollständige synthetische Fälle aus 0.4 einschließlich Dokumenten und Modulwerten eingesetzt.

### Installation und täglicher Betrieb

- Den Einrichtungsassistenten für Hostprüfung, DNS, [HTTPS](docs/https.md), lokale Zertifikate, Datenträgerverschlüsselung, Zeitabgleich und die erste Praxisleitung bereitstellen. Test- und Praxisbetrieb unübersehbar trennen.
- [Keycloak](docs/keycloak.md) mit zweitem Faktor, Sicherheitsschlüssel, Passkey, Geräteverlust und einem zweiten autorisierten Administrationsweg testen. Temporäre Einrichtungskonten entfernen. Ein gesperrtes Konto bleibt nach der Wiederherstellung gesperrt oder wird vor Freigabe erneut gesperrt.
- Speicherplatz, Datenbanken, Zertifikatsablauf, Dienste, Warteschlangen und letzte erfolgreiche Sicherung lokal anzeigen. Ein Ausfall muss auch dann gemeldet werden können, wenn der Anwendungsserver nicht antwortet.
- [Datenschlüssel](docs/data-protection.md) getrennt verwahren. Rotation mit Unterbrechung und Fortsetzung testen. Gesicherte Altstände müssen mit den zugehörigen Schlüsseln wiederherstellbar bleiben.

### Wiederanlauf als praktische Prüfung

| Probe | Nachweis auf einem leeren Ersatzsystem |
| --- | --- |
| Sicherung | Zeitplan und Alarmierung aktiv. Eine getrennte, gegen Überschreiben geschützte Kopie ist vorhanden. Beide Datenbanken, Konfiguration, Schlüssel und Softwarestand passen zusammen. |
| Totalausfall | Praxis und Keycloak aus einem abgestimmten Stand wiederherstellen. Rollen, seitdem erfolgte Sperren, Akten, Anhänge, Serien und Aufgaben prüfen. Verlustfenster und Dauer messen. |
| Fehlerhafte Sicherung | Unvollständige oder vertauschte Archive und ein falscher Schlüssel führen zum Abbruch. Die letzte verifizierte Kopie bleibt verfügbar. |
| Update | Signiertes Offline-Paket vorab prüfen. Fehlgeschlagene Migration proben und alten Stand mitsamt passender Datenbank wiederherstellen. Spätere Änderungen gesondert abgleichen. |

**Vorgeschlagene Zielwerte.** Maximal 60 Minuten an noch nicht gesicherten Änderungen und vier Stunden bis zum nutzbaren Ersatzbetrieb. Die Praxis muss beide Werte vorab bestätigen. Das [Verfahren ab 0.5](docs/wiederanlauf.md) stoppt die schreibenden Dienste für beide Abzüge und prüft das zugehörige Softwarepaket. Die [alten Archivpaare](docs/backup-encrypted.md) behalten ihr eigenes Verfahren.

**Prüfstand 0.5.0-alpha.1** · [Laborergebnisse](docs/meilenstein-05.md) und [Abgleichbogen](docs/ausfallprotokoll.md). Vor Ort bleiben [Einrichtung und Alarmprobe](docs/betrieb.md), physische Anmeldemittel, ein eigener [Tresorhost](docs/tresor.md) und die Zeitmessung auf Ersatzhardware offen.

## 08 Version 0.6 · Generalprobe vor Ort

**Monat 9 bis 10 · Die Praxisleitung koordiniert Empfang, Behandlung, IT und unabhängige Prüfung.** Voraussetzung sind die Abnahmen bis 0.5. Die Probe dauert als Planwert zehn Arbeitstage und verwendet ausschließlich synthetische Daten auf der vorgesehenen Geräteausstattung.

**Stand 0.6.0-alpha.1** · Unter **Generalprobe** führt die Leitung einen [Prüfplan mit 51 Punkten](docs/generalprobe.md). Dazu gehören [Umzug](docs/umzug.md), [unabhängiger Ausstieg](docs/ausstieg.md), [Arbeitsbereiche und Übergaben](docs/arbeitsbereich.md), [Papierverfahren](web/public/ersatzformular.html), Nachtests und Protokoll. Die [Laborergebnisse](docs/meilenstein-06.md) sind separat ausgewiesen.

### Tag 1 bis 3 · Umzug und Rückweg

Mit einem synthetischen Export im Format des bisherigen Systems üben. Zuerst eine Feldzuordnung mit Quelle, Ziel und bekannten Verlusten erstellen. Die Vorschau trennt eindeutige Treffer, Dubletten und Fehler. Jeder Fehler nennt den betroffenen Quelldatensatz und eine mögliche Bearbeitung.

Personen, Termine, Einträge, Anhänge und Modulbezüge vor und nach dem Import zählen. Prüfsummen der Originaldateien vergleichen. Einen zweiten Import desselben Datenstands ausführen. Anschließend den vollständigen Ausstieg aus OpenHealth mit einem unabhängigen Lesewerkzeug prüfen.

### Tag 4 bis 10 · Belastung und Ausfall

| Prüfung | Bestehensbedingung |
| --- | --- |
| Stoßzeit am Empfang | Zwei ähnliche Namen, gleichzeitige Terminänderungen und ein spontaner Raumwechsel führen zu keiner falschen Zuordnung. |
| Arbeitsplatzwechsel | Nach Sperre, Abmeldung oder Benutzerwechsel sind vorherige Akten und Entwürfe auch über Browser-Zurück und andere Tabs unzugänglich. |
| Bedienbarkeit | Jede Pilotrolle schließt ihre fünf häufigsten Aufgaben ohne Anleitung ab. Die Abläufe funktionieren per Tastatur, mit sichtbarem Fokus und bei vergrößerter Darstellung. |
| Netz und Server | Ohne Internet bleibt der lokale Kern nutzbar. Bei Serverausfall wechselt das Team zum vereinbarten Ersatzformular und gleicht die Nachträge nach Wiederanlauf ab. |
| Datenübernahme | Jeder Quelldatensatz ist entweder übernommen oder begründet zurückgestellt. Es gibt keine ungeklärten Differenzen, verlorenen Dateien oder doppelt erzeugten Fälle. |
| Unabhängige Prüfung | Externe technische und fachliche Prüfungen sind ausgewertet. Für jeden relevanten Befund gibt es eine Einstufung, eine verantwortliche Person und einen Nachtest. |

> **Ergebnis.** Ein Freigabeprotokoll nennt Versionen, Geräte, aktivierte Module, Ergebnisse, Restrisiken und offene Punkte aus Kapitel 09. Solange ein schwerwiegender Befund oder eine erforderliche Klärung offen ist, bleibt der Testbetrieb bestehen.

## 09 Prüfplan für Deutschland

Die folgenden Punkte sind Arbeitsaufträge für das Projekt und die jeweilige Praxis. Welcher Nachweis erforderlich ist, hängt von Fachgruppe, Zweck, Betreiberrolle und konkreter Funktion ab. Der Plan ersetzt keine rechtliche Beurteilung. Die verlinkten Primärquellen sind vor jeder einschlägigen Freigabe erneut zu prüfen.

### Vor dem Umgang mit echten Daten

- **Praxis und Datenschutz.** Datenflüsse, Zwecke, Rechtsgrundlagen einschließlich Gesundheitsdaten, Zugriffsmodell, Betroffenenrechte und Löschregeln dokumentieren. Rollen externer Dienstleister und Verträge prüfen. Erforderlichkeit einer Datenschutz-Folgenabschätzung begründen und sie gegebenenfalls vorab durchführen. Vorfälle samt Meldewegen üben. Maßstab sind insbesondere [DSGVO Art. 5, 6, 9, 15, 25, 28 und 30 bis 35](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX%3A32016R0679) sowie die einschlägigen Geheimhaltungspflichten nach [§ 203 StGB](https://www.gesetze-im-internet.de/stgb/__203.html).
- **Fachliche Leitung.** Korrekturen müssen Ursprungsinhalt und Änderungszeit erkennen lassen. Für Aufbewahrung, abweichende Fristen, Sperren, Akteneinsicht und Kopien wird ein geprüftes Verfahren hinterlegt. Grundlage sind [§ 630f BGB](https://www.gesetze-im-internet.de/bgb/__630f.html) und [§ 630g BGB](https://www.gesetze-im-internet.de/bgb/__630g.html).
- **Betrieb.** Technische und organisatorische Maßnahmen, Geräteverwaltung, Wiederanlauf und Supportzugriffe belegen. Das [BSI-Konzept zur Datensicherung](https://www.bsi.bund.de/SharedDocs/Downloads/DE/BSI/Grundschutz/IT-GS-Kompendium_Einzel_PDFs_2023/03_CON_Konzepte_und_Vorgehensweisen/CON_3_Datensicherungskonzept_Edition_2023.pdf?__blob=publicationFile&v=3) dient als Arbeitshilfe. Für ärztliche und psychotherapeutische Einsatzbereiche die [KBV-Hinweise zur IT-Sicherheitsrichtlinie](https://hub.kbv.de/spaces/itsrl/overview) gesondert bewerten.

### Bei Produktgestaltung und jeder Funktionsänderung

- Die Zweckbestimmung von Kern, Modulen und Kombinationen dokumentieren. Insbesondere vor patientenbezogenen Empfehlungen die Einstufung anhand der [EU-Leitlinie zu Medizinproduktsoftware](https://health.ec.europa.eu/system/files/2025-06/mdcg_2019_11_en.pdf) prüfen. Für KI die Rolle des Anbieters und Betreibers, Risikoklasse, Schulung und Pflichten nach der [KI-Verordnung](https://eur-lex.europa.eu/eli/reg/2024/1689/oj/deu) klären.
- Für Bereitstellung, Wartung und Vertrieb Anwendbarkeit, Übergangsfristen und technische Folgen des [Europäischen Gesundheitsdatenraums](https://eur-lex.europa.eu/eli/reg/2025/327/oj/deu) und der [Cyberresilienz-Verordnung](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX%3A32024R2847) prüfen. Abrechnung und TI haben eigene Nachweise in Kapitel 13.

**Pflichtangaben im Prüfregister** sind Funktion, Zweck, Quelle mit Fassung, Geltungsgrund, verantwortliche Person, Nachweis, Prüfdatum und nächster Prüfanlass. Auch eine begründete Ausnahme wird dokumentiert.

## 10 Pilot und Version 1.0

**Version 0.9 · Monat 11 bis 13.** Der Pilot beginnt in einer Praxis mit einem benannten Team, begrenztem Fallumfang und fest vereinbarten Supportzeiten. Die Praxisleitung entscheidet nach der Generalprobe und der Prüfung aus Kapitel 09, ob dieser Schritt zulässig und vertretbar ist.

**Stand 0.9.0-alpha.1** · Die Anwendung unterstützt die Planung und Erprobung mit erfundenen Daten. Das [Prüfregister](docs/pruefregister.md) führt sieben Prüfthemen und vier zusätzliche Nachweise zum festgelegten Umfang. [Laborbericht](docs/meilenstein-09.md) und [Handbuch](docs/pilotbetrieb.md) beschreiben die technischen Kontrollen. Die anschließenden Kästchen bleiben der konkreten Praxis vorbehalten.

### Bedingungen für den Start

- [ ] Die Praxis hat Zweck, Rollen, erlaubte Daten, Teilnehmerkreis, führendes System je Prozess und Ende des Piloten schriftlich festgelegt.
- [ ] Datenschutz und fachliche Prüfung sind abgeschlossen. Erforderliche Nachweise für den konkreten Einsatz liegen vor. Offene kritische oder hohe Risiken sind behoben und nachgetestet.
- [ ] Team, Vertretung und IT haben Sperrung, Ausfall, Nachtrag, Sicherung und Wiederanlauf auf den tatsächlichen Geräten geübt.
- [ ] Ein vollständiger Export, eine geprüfte Übernahme und der Rückweg in das bisherige Verfahren sind möglich. Die für den Pilot gewählten Konten haben nur die benötigten Rechte.
- [ ] Es läuft eine getrennte Praxisinstallation. Demo-Zugänge und Testfälle sind ausgeschlossen. KI, ungeprüfte Erweiterungen, TI-Versand und direkte Kassenabrechnung bleiben deaktiviert.

### Kontrollierter Betrieb und Abbruch

Das bisherige Verfahren bleibt für alle nicht ausdrücklich übertragenen Prozesse führend. Für jede übertragene Aufgabe gibt es eine verbindliche Dokumentationsstelle und einen täglichen Abgleich. Ungeklärte doppelte Dokumentation ist ein Grund, den Umfang zu verkleinern.

**Sofort anhalten** bei falscher Patientenzuordnung, Fremdzugriff, ungeklärtem Verlust, unzuverlässiger Dokumentation oder Überschreitung der vereinbarten Sicherungsgrenze. Die Praxis aktiviert das Ersatzverfahren. Die IT sichert Nachweise, grenzt betroffene Fälle ein und koordiniert die Bewertung. Vor der Wiederaufnahme werden Lücken abgeglichen, Ursachen behoben und die relevanten Tests wiederholt.

### Version 1.0 · Monat 14 bis 18

**Stand 1.0.0-rc.1** · Die [Abschlussprüfung](docs/abschlusspruefung.md) wertet Zeit, Serien und Prüfvermerke aus. [Prüfablauf am zweiten Standort](docs/zweiter-standort.md) und [signierte Pakete](docs/releasepaket.md) liegen vor. Der unabhängige Durchlauf und die Erprobung im Alltag bleiben offen.

Als Mindestbeobachtung sind vier aufeinanderfolgende Wochen und 30 abgeschlossene Serien vorgeschlagen. Das Team bestätigt die Ergebnisse, alle Datenabweichungen sind geklärt und die Ausfallziele aus Kapitel 07 wurden erneut nachgewiesen. Eine zweite Person kann eine Installation ausschließlich mit dem Handbuch aufsetzen und wiederherstellen.

> **Freigabeumfang.** 1.0 steht für den dokumentierten lokalen Physiotherapie-Ablauf mit benannten Ausschlüssen, Wartungszusage und Rückweg. Der vollständige Ersatz des bisherigen Praxisverwaltungssystems erfordert eine eigene Entscheidung für alle benötigten Verfahren.

## 11 Module und Community

**Parallel ab 0.2 · Verantwortlich ist das Plattformteam.** Das erste Fachmodul ist der Test für das Erweiterungsmodell. Bis 1.0 soll eine unabhängige Person ein zusätzliches Fachmodul entwickeln, ohne den Kern zu ändern, sofern sie mit den freigegebenen Bausteinen auskommt.

| Stufe | Lieferumfang | Nachweis |
| --- | --- | --- |
| Bis 0.4 | [SDK](modules/README.md) für JSON und optional YAML mit gleichem Schema, generischen Formularen, Vorlagen, Ansichten, Verweisen, Ereignissen und Auswertungen | Die Physiotherapie-Regeln bleiben im Modul. Das [zweite Beispiel](docs/examples/ergotherapie.json) nutzt dieselbe Schnittstelle ohne Sonderfall im Kern. |
| Bis 0.5 | Versionierte Verträge für Kern und API, signierte Pakete, festgehaltene Abhängigkeiten, Berechtigungsänderungen und Datenmigrationen | Im [signierten Gesamtpaket](docs/wiederanlauf.md#6--update-und-rückweg) erfordern geänderte Rechte gesonderte Zustimmung. Abgewiesene Kandidaten verändern die bisherigen Volumes nicht. Seit 1.3 sind Verzeichnisse mit eingebetteten Paketen separat signierbar. |
| Bis 1.0 | Lokaler Katalog mit Herkunft, Prüfergebnis, Lizenz, Kompatibilität, Änderungsverlauf und Offline-Import | Alte Einträge bleiben über ein kontrolliertes Archivverfahren lesbar, auch nach Stilllegung des Moduls. |
| Nach 1.0 | Freiwillige, signierte Community-Verzeichnisse mit lokaler Spiegelung, Prüfverfahren, Rückruf und Versionssperre | Eine Praxis kann ausschließlich ihren eigenen Katalog verwenden. Ein abgelehntes Paket bleibt deaktiviert. |

**Prüfstand 1.0.0-rc.1** · [Katalog und Archiv](docs/modulkatalog.md) sowie die [SDK-Probe](docs/sdk.md) mit einem weiteren deklarativen Fachmodul sind lokal verfügbar. Eine außenstehende Person muss die Entwicklung noch eigenständig wiederholen.

**Stand 1.3** · Das [Community-Labor](docs/community.md) umfasst signierte Verzeichnisse, lokale Spiegelung, Rückrufe, Sperren und eine isolierte Wasm-Probe. Für die [OCR](docs/suche.md) ist ein einzelner Containerdienst mit eigener Identität erprobt. Die App akzeptiert weiterhin ausschließlich deklarative Module.

**Stand 1.4 Alpha** · Die [SDK-Werkstatt](docs/sdk-werkstatt.md) unterstützt Entwurf, Rechteprüfung und synthetische Fälle für eigenständige Formularmodule ohne laufende Praxisinstallation. Offen ist ein eigener Anwendungsfall einer externen Person, einschließlich Gegenprüfung und anschließendem Test der Rollen und Stilllegung in einer isolierten Installation.

### Drei Erweiterungstypen mit getrennter Freigabe

1. **Deklarativ.** Keine freie Codeausführung. Vorlagen und Workflows dürfen nur freigegebene Felder und Aktionen nutzen. Vorschau, Berechtigungsprüfung und Rücknahme gehören zum Editor.
2. **WebAssembly.** Zuerst ein isolierter Testbetrieb mit begrenzter Rechenzeit und Speicher. Nur explizite Funktionen der Plattform stehen bereit. Für die Aktivierung müssen Abbruch, Datenzugriff und Wiederholung getestet sein.
3. **Container-Apps.** Eigene Dienstidentität, eingeschränkte Netzverbindungen, versionierte API und widerrufbare Berechtigungen. Keine Datenbankzugänge, Host-Steuerung oder gemeinsam genutzten Patientendateien als Standard.

**Freigaberegel.** Datenzugriffe benötigen eine passende Freigabe für Modul, Aktion und Person oder eng begrenzten Dienstauftrag. Geprüfte Abrechnungs- und TI-Funktionen haben einen getrennten Veröffentlichungsweg. Community-Module dürfen deren Regeln und Freigaben nicht überschreiben.

## 12 Fachrichtungen und Arbeitsabläufe

**Stand 1.1.0-alpha.1** · Der zweite Ablauf ist mit synthetischen Daten erprobbar. Die [Browserprobe](scripts/quota-browser.mjs) und die [Rollentests](server/quota-access.test.ts) prüfen die Trennung von Verwaltung und Sitzungsinhalten. Die offenen Kriterien der Version 1.0 bleiben bestehen.

**Stand 1.3** · [Vertrauliche Dokumente](docs/vertrauliche-dokumente.md) besitzen getrennte Rechte. [Fünf deklarative Fachmodule](docs/fachmodule.md) bringen jeweils drei synthetische Fälle mit. Die Verfügbarkeit dieser Beispiele ändert die Reihenfolge der fachlichen Abnahmen nicht.

**Stand 1.5 Alpha** · Die [Laborprobe für Psychotherapie](server/psychotherapy.test.ts) verbindet Antrag, Behandlung, Vertretung, Dokumenteinsicht und gekürzte Aktenkopie. Die [Arbeitsliste](docs/kontingentliste.md) trennt Verwaltungs- und klinische Angaben. Bei Sitzungen lassen sich Dauer, Gesprächsform, Ziel und Interventionen ergänzen. Das Fachteam muss die eigenen Rollen, die Prüftermine und den Umgang mit vertraulichen Inhalten unabhängig abnehmen.

Mit Schema 14 kommen die [privaten Entwürfe für Sitzungen und Berichte](docs/modulentwuerfe.md) in `module_drafts` hinzu. Bei der Betriebsprobe den [Schlüsselwechsel](docs/schluesselwechsel.md) und den [vollständigen Ausstieg](docs/ausstieg.md) mit noch offenen Entwürfen prüfen. Die Aktenkopie lässt Entwürfe aus. Der unabhängige Archivleser unterstützt Schema 11 bis 14.

**Auf Physiotherapie folgt Psychotherapie.** Nach der Erprobung des ersten Fachablaufs prüfen wir mit einem eigenen Fachteam die vertrauliche Dokumentation, getrennte Zugriffsbereiche und Kontingente. Weitere Fachrichtungen folgen abhängig von den verfügbaren Praxispartnern. Vorbereitungen für aufwendige Schnittstellen beginnen schon in 0.2.

| Fachrichtung | Nächster sinnvoller Umfang | Voraussetzung für die Freigabe |
| --- | --- | --- |
| Physiotherapie | Verordnungsarten, Fristen, Unterbrechungen, Zuzahlungsstatus, Hausbesuch und Abschlussbericht | Gängige Fälle und Ausnahmen von der Pilotpraxis bestätigt. Jede Regel hat einen dokumentierten Gültigkeitsstand. |
| Psychotherapie | [Modul 1.2.0](modules/psychotherapy/manifest.json) mit Antragsständen, Wiedervorlagen, Kontingentänderungen, Sitzungen und Berichten im Labor. [Beispielfall und Rollen](docs/psychotherapie.md) | Getrennte Zugriffsbereiche, Vertretung, Entwürfe, Dokumenteinsicht und vertrauliche Inhalte mit dem Fachteam prüfen und abnehmen. |
| Ergotherapie | Befund, alltagsbezogene Ziele, Maßnahmen, Verlauf und Bericht | Eine Ergotherapiepraxis bestätigt die eigene Begrifflichkeit und einen vollständigen Fall mit Zieländerung. |
| Logopädie | Behandlungsziele, Übungspläne, Verlauf, Bezugspersonen und Bericht | Vertretungsberechtigung, Auskünfte und Freigabe eines Berichts anhand eines Beispielfalls geprüft. |
| Hausarztpraxis | [Vorhandene Formulare](modules/general-practice/manifest.json) um Medikationshistorie, Laborzuordnung, Impfverlauf, strukturierte Programme und Wiedervorlagen ergänzen | Eingangsfall mit auffälligem Befund, eindeutiger Zuständigkeit und dokumentierter Kenntnisnahme geprüft. |
| Facharztpraxen | Je Disziplin Befunde, Messreihen, Gerätezuständigkeiten und Briefe ergänzen | Gemeinsames Testset pro Gerät, Fachgebiet und Schnittstellenversion. |
| Heilpraktiker und weitere Einrichtungen | Eigene Formulare, Privatleistungen, Briefe und konfigurierbare Abläufe | Eigene Rechts- und Prozessprüfung. Nur für die jeweilige Tätigkeit freigegebene Funktionen aktivieren. |

### Was jede weitere Fachrichtung mitbringt

Eine benannte Fachperson, drei vollständige Fälle einschließlich mindestens eines Ausnahmefalls, ein minimales Rechteprofil sowie Tests für Dokumentation, Korrektur, Export, Modulwechsel und Wiederherstellung. Ein Fachmodul kann unabhängig vom Kern pausiert werden.

**Reihenfolge der Investition.** Eine zweite Fachrichtung soll zuerst beweisen, dass sich gemeinsame Bausteine wiederverwenden lassen. Erst danach wird die gleichzeitige Pflege mehrerer abrechnungs- oder geräteabhängiger Fachmodule eingeplant.

## 13 Datenaustausch, Abrechnung und TI

**Stand 1.2.0-alpha.1** · Die [Privatabrechnung](docs/privatabrechnung.md) ist als eigenständiges Modul im Labor verfügbar. Die [Browserprobe](scripts/billing-browser.mjs) umfasst einen Modulwechsel mit Altdaten, Rechnung, Teilzahlung, Gegenbuchung, vollständiges Storno und Erstattung. Die [API-Tests](server/modules/billing.test.ts) prüfen unter anderem doppelte Anfragen, Zugriff und gleichzeitige Bearbeitung.

Ab 10.1 die fachliche Prüfung der Privatabrechnung vorbereiten und Teststellen für EBM und KIM suchen. Für die Physiotherapie parallel die [Heilmittelprobe](docs/roadmap-weitere-prueffaelle.md#heilmittelabrechnung-bis-zum-zahlungsabgleich) mit einem Fachpartner vereinbaren. Ein Datensatz wird erst nach fachlicher Prüfung und ausdrücklicher Freigabe an einen externen Dienst übergeben. Ausfälle externer Verbindungen dürfen die lokale Arbeit nicht blockieren.

**Stand 1.3** · Die [Heilmittelprüfung](docs/heilmittel.md) umfasst Preisstand, Fristen, Zuzahlung, Testausgabe und Korrekturlauf. Für [GDT, LDT, DICOM und FHIR](docs/austauschlabor.md) gibt es getrennte Konvertierungsbeispiele. Das [Partnerlabor](docs/partnerlabor.md) simuliert Quartalsabrechnung und TI-Vorgänge mit erfundenen Daten. Alle drei Abläufe bleiben lokal.

### Daten mitnehmen und Geräte anbinden

- Ab 0.6 ergänzt der [vollständige fachliche Ausstieg](docs/ausstieg.md) den [Stammdatenaustausch](docs/exchange.md). Originaldateien, Herkunft, Referenzen, Schemafassungen und Prüfsummen gehören dazu.
- Danach FHIR-Profile je Anwendungsfall festlegen und mit einem zweiten System testen. GDT für ausgewählte Geräte erweitern, LDT für Laborbefunde und DICOM für Bilddaten getrennt erproben. Uneindeutige Zuordnungen gehen in eine Prüfliste. Wiederholte Datenlieferung erzeugt keine doppelten Befunde.

### Vier getrennte Freigaben

| Paket | Entwicklungsschritte und Abnahme |
| --- | --- |
| Privatabrechnung | [Modul 1.2.0](modules/billing/manifest.json) mit Preisvereinbarungen, [GOÄ- und GOP-Auswahl](docs/gebuehren.md), Begründungen, PDF und Zahlungsverwaltung. Prüffälle mit einer Abrechnungsfachkraft vollständig nachrechnen und steuerliche Anforderungen je Einsatzbereich klären. |
| Heilmittel | Geltende Verordnungs- und Vertragsregeln, Preise, Zuzahlungen und Positionsnummern versionieren. Für § 302 SGB V Export, Prüfung, Übermittlung, Rückmeldung und Korrektur mit einem Testpartner belegen. |
| Vertragsärztliche Abrechnung | EBM, Fälle, Quartale, Plausibilitätsprüfung und Abrechnungsdateien gesondert entwickeln. Erforderliche Prüfmodule, Zulassungen und Konformitätsbewertungen vor dem jeweiligen Einsatz klären. |
| Telematikinfrastruktur | Voraussetzungen des Primärsystems, Identitäten und Testumgebung klären. KIM-Empfang und Versand, ePA, E-Rezept und gegebenenfalls weitere Anwendungen einzeln testen. Empfängerprüfung, Berechtigung, Signatur, Fehlerstatus und Wiederholung pro Verfahren nachweisen. |

**Prüfgrundlagen.** Für Heilmittel die [Heilmittel-Richtlinie des G-BA](https://www.g-ba.de/richtlinien/12/), [Physiotherapie-Verträge des GKV-Spitzenverbands](https://www.gkv-spitzenverband.de/krankenversicherung/125-physiotherapie-36869.html) und [technischen Vorgaben zum Datenaustausch nach § 302](https://www.gkv-datenaustausch.de/leistungserbringer/sonstige_leistungserbringer/sonstige_leistungserbringer.jsp) heranziehen. Für die jeweiligen PVS- und TI-Verfahren sind die [KBV-Zertifizierungswege](https://www.kbv.de/infothek/ita/zertifizierung) und die [gematik-Informationen für Primärsystemhersteller](https://fachportal.gematik.de/zielgruppen/primaersystemhersteller) maßgebliche Anlaufstellen.

## 14 Oberfläche, Automatisierung und lokale KI

**Durchgehend ab 0.2 · Verantwortlich sind Produkt, Fachteam und Entwicklung.** Jede häufige Aufgabe wird mit den Menschen getestet, die sie ausführen. Für lokale KI beginnen Versuche mit erfundenen Daten. Jede Funktion bekommt eine eigene Freigabe und lässt sich einzeln abschalten.

**Stand 1.3** · [Aktensuche mit Quellen](docs/suche.md), [Lastprobe](docs/suchmessung.md), seitenweise OCR, [Formulare und Regeln](docs/entwurfsassistent.md) sowie die [Modellprobe](docs/modellprobe.md) sind getrennt erprobbar. Reale Modellversionen auf Zielhardware müssen noch bewertet werden.

### Weniger Arbeitsschritte im Alltag

**Stand 1.4 Alpha** · Die [Tastaturprobe](docs/tastatur.md) umfasst Fokuswechsel, Navigation, Dialoge und eine schmale Ansicht. Die [Praxisprobe](docs/praxisablauf.md) erfasst Bedienaufwand und Abweichungen. Tests mit Nutzenden, echtem Browserzoom, Screenreadern und den vorgesehenen Geräten stehen aus.

- **Bis 0.4.** Gemeinsame Bedienelemente für alle Module, klare Fehler- und Speicherzustände, vollständig per Tastatur bedienbare Hauptwege und eine Befehlspalette über Strg+K oder Cmd+K. Gegenüber dem ersten Praxistest die Zahl der Schritte und die Dauer für Aufnahme, Umbuchung und Dokumentation messen.
- **Ab 0.6.** [Persönliche Arbeitsbereiche](docs/arbeitsbereich.md) für Empfang und Behandlung, gespeicherte Filter, Übergabe bei Abwesenheit und eine lokale Übersicht offener Aufgaben. Benachrichtigungen auf gesperrten Geräten enthalten keine Patientendetails.
- **Nach 1.0.** Rechteabhängige Volltextsuche über freigegebene Einträge und Dokumente. Treffer führen zur Originalstelle. Index, Sicherung, Löschregeln und Rechteentzug werden zusammen getestet.

### Von einer Regel zum geprüften Vorschlag

Stufe 1 beginnt mit den Pilotabläufen. Für Stufe 2 ist parallel ab 0.4 ein isolierter Testplatz vorgesehen. Stufen 3 und 4 folgen nach 1.0, sobald Suche, Modulprüfung und Rechteentzug nachweislich funktionieren.

| Ausbaustufe | Was entsteht | Wie das Team prüft |
| --- | --- | --- |
| 1 · Workflows | [Visueller Editor](docs/workflows.md) für Auslöser, Bedingungen, Fristen, Aufgaben und Benachrichtigungen. Vorschau und Versionsverlauf. | Eine Simulation zeigt alle Folgen. Wiederholungen und Schleifen werden begrenzt. Ein Fehler erzeugt einen sichtbaren Klärungsfall. |
| 2 · Diktat und Entwurf | [Lokale Dienste](docs/ai.md) auf Zielhardware, austauschbare Modelle, WAV-Diktat und strukturierte Entwürfe. | Testfälle enthalten Verneinungen, Zahlen, Abkürzungen und Nebengeräusche. Original und Vorschlag stehen vor der Übernahme nebeneinander. |
| 3 · Dokumente und Suche | Lokale Texterkennung, Feldvorschläge und Suche mit Quellenangabe pro Aussage. | Jeder Vorschlag zeigt Seite oder Eintrag. Bei fehlender Quelle bleibt die Antwort offen. Keine Treffer aus unberechtigten Akten. |
| 4 · Formulare und Regeln | Natürlichsprachliche Wünsche als prüfbares JSON-Manifest oder als Regelentwurf ausgeben. | Schema, Rechte und Beispielausführung vor Aktivierung anzeigen. Nur eine befugte Person kann veröffentlichen. |

**Abnahme je Modellversion.** Fehler, Auslassungen, erfundene Inhalte, Laufzeit und Speicherverbrauch anhand eines festgehaltenen Testbestands messen. Grenzwerte vorab mit dem Fachteam vereinbaren. Keine automatische Ablage, Diagnose, Verordnung, Abrechnung oder Übermittlung. Bei Ausfall bleiben alle manuellen Wege verfügbar.

## 15 Verantwortung und Planpflege

Die Roadmap wird nach jeder Abnahme aktualisiert. Der nächste Monat hat konkrete Aufgaben, die folgenden zwei Quartale haben messbare Ergebnisse. Spätere Ausbaustufen bleiben von Partnern, Nachfrage, Finanzierung und den erforderlichen Prüfungen abhängig.

### Wer entscheidet

| Rolle | Verantwortung |
| --- | --- |
| Praxisleitung und fachliche Leitung | Umfang, Arbeitsabläufe, fachliche Abnahmen, Unterbrechung und Wiederaufnahme vor Ort |
| Produktverantwortung | Prioritäten, Budget, Erfolgskriterien, Termine mit Pilotpartnern und veröffentlichter Funktionsumfang |
| Technische Leitung | Architektur, API-Stabilität, Migrationen, Wartung, Quellcode und Freigabe der Pakete |
| IT-Betrieb und Sicherheit | Geräte, Schlüssel, Sicherungen, Wiederanlauf, Vorfallbearbeitung und Supportbereitschaft |
| Datenschutz und externe Fachprüfung | Unabhängige Bewertung, dokumentierte Empfehlungen und Prüfung der für den Einsatz nötigen Nachweise |

### Offene Entscheidungen mit spätestem Zeitpunkt

- [ ] **Woche 1.** Pilotpartner, Verantwortliche und tatsächlich verfügbare Entwicklungszeit benennen. Budget für Betrieb, Testgeräte, externe Prüfungen, Schulung und Wartung reservieren.
- [ ] **Woche 2.** Unterstützte Geräte und Browser, Importquelle, Zugriffsbereiche sowie erlaubte und ausgeschlossene Abläufe festlegen.
- [ ] **Bis 0.3.** Verlustfenster und Wiederanlaufzeit bestätigen. Festlegen, wer Schlüssel verwahrt, Rückfragen bearbeitet und bei Ausfall erreichbar ist.
- [ ] **Bis 0.5.** [Wartungszeitraum, unterstützte Versionen, dringende Korrekturen und Kostenrahmen](docs/wartung.md) sind entworfen. Zuständigkeit und Budget bestätigen sowie die [Meldestelle](SECURITY.md) benennen, testen und veröffentlichen.
- [ ] **Vor 0.9.** Pilotumfang anhand der Nachweise annehmen, verkleinern oder verschieben. Vor 1.0 einen unabhängigen zweiten Installationsort für einen Test mit synthetischen Daten gewinnen.

### Open Source und dauerhafte Pflege

Der Kern bleibt unter [AGPLv3](LICENSE) lokal und kostenlos nutzbar. [Beitragsregeln](CONTRIBUTING.md), [Verhaltenskodex](CODE_OF_CONDUCT.md), [Entscheidungsprotokolle](docs/entscheidungen.md), [SDK-Lizenz](docs/sdk.md), Musterprojekte und maschinenlesbare Verträge erleichtern Beiträge von Menschen und KI-Agenten. Beispiele, öffentliche Fehlerberichte und automatische Tests verwenden ausschließlich synthetische Daten.

Jedes für Praxen freigegebene Paket enthält Quellstand, Änderungen, Komponentenliste, geprüfte Signatur, Migrationsweg, Rückweg und bekannte Grenzen. Ein [signiertes Wartungsfenster](docs/wartungsfenster.md) erlaubt den einmaligen Start eines isolierten Kandidaten. Der Produktivwechsel bleibt manuell. Offline-Pakete bleiben verfügbar. Bei einer Erweiterung der Rechte ist eine neue Zustimmung nötig.

> **Nächster gemeinsamer Termin.** Mit Empfang und Behandlung den Testfall aus Kapitel 06 auf Desktop und Tablet durchgehen. Für die drei häufigsten Abweichungen vom tatsächlichen Alltag jeweils einen Nachtest mit erwartetem Ergebnis vereinbaren. Im selben Monat die [Messung auf einem weiteren Gerät](docs/vergleichsmessung.md) und den [unabhängigen Modulversuch](docs/sdk-werkstatt.md) mit den jeweiligen Prüfpersonen wiederholen, sobald diese zur Verfügung stehen.
