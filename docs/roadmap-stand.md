# Umsetzungsstand der Roadmap

**16. Dezember 2026 · OpenHealth 10.0.0-alpha.1 · Schema 17 · Basisversion für synthetische Daten**

## Zusätzliche Laborfunktionen im Quellstand mit Schema 18

Die drei folgenden Versuche sind im Entwicklungszweig unabhängig von den Abrechnungsschritten 11.0 und 12.0 nutzbar. Die Nummern bezeichnen die jeweiligen Ziele. Für den Testbetrieb der ersten beiden Funktionen braucht die Installation `SEED_DEMO=true`. Die bisherigen 61 Laborschritte der Basisversion sind unten getrennt dokumentiert.

| Ziel | Im Quellstand erprobt | Nächster Nachweis |
| --- | --- | --- |
| [13.0 · KIM und eArztbrief](kim.md) | Zwei Testbestände tauschen verschlüsselte Briefdateien aus. Freigabe, Quittung, Antwort und bestätigte Aktenzuordnung bleiben getrennt. Unklare Identitäten und abweichende Anlagen sperren die Übernahme. | TI-Testzugang, unabhängige Gegenstelle, Signatur und Prüfung des Primärsystems |
| [14.0 · Videosprechstunde](video.md) | Zwei Browser verbinden sich per WebRTC. Nach Abbruch, neuer Zutrittsprüfung und Fortsetzung erhält der Termin genau einen Akteneintrag. Die Buchung einer Leistung bleibt offen. | Anbieteranbindung, zwei physische Geräte und fachliche Abrechnungsprüfung |
| [15.0 · Sitzungsprotokoll](session-protocol.md) | Die Fachkraft prüft jeden vorgeschlagenen Abschnitt am Original. Bei Ausfall des lokalen Modells bleibt der Entwurf manuell bearbeitbar. Die automatisierten Tests verwenden simulierte Modellausgaben. | Auf Zielhardware zwanzig Fallpaare bearbeiten, Zeiten und Korrekturen erfassen und durch zwei Fachkräfte prüfen lassen |

Die Anwendung migriert beim Start auf Schema 18. Eine Wiederherstellung entfernt alte Videoeinladungen und deaktiviert den Testdienst. Der Archivleser prüft die Bezüge zwischen Videoterminen und Einträgen. Der Aktenverlauf enthält für KIM nur den Herkunftsnachweis. Die Briefinhalte bleiben im getrennt geschützten Postfach.

Die [Roadmap](../ROADMAP.md) hat 15 Kapitel. Die Versionsnummer kennzeichnet den Entwicklungszweig. Für eine Praxisfreigabe von 1.0 fehlen weiterhin ein Pilotstandort, die Beobachtungszeit, unabhängige Prüfungen und verbindliche Verantwortung. Die neuen Laborfunktionen erweitern diesen Freigabeumfang nicht.

## Laborstand 10.0 Alpha

Zwei getrennte Praxen erfassen [dieselbe Physiotherapieserie](landesmodule.md). Der Termin vom 13. Januar wird am 14. nachgeholt. Beide Testbelege enthalten sechs bestätigte Sitzungen und 180 Minuten.

| Schritt | Anleitung | Im Labor |
| --- | --- | --- |
| 9.1 | [Zuständigkeiten](landesmodule.md) | Der Kern verwaltet Termine und zählt bestätigte Sitzungen. Das Fachmodul erstellt den Leistungsbeleg. Das Landesmodul liefert die regionale Kennung. |
| 9.2 | [Regionale Angaben](landesmodule.md) | Deutschland und die erfundene Insel Auen verwenden eigene Adressformen, Ortszeiten und Zahlenformate. Ein Sprachwechsel lässt das Profil und die gespeicherten Werte unverändert. |
| 9.3 | [Regeln mit Gültigkeit](landesmodul-sdk.md) | Für drei Sitzungen vor und drei ab dem 15. Januar 2027 gilt jeweils die Regel des Leistungstags. Jede Zeile behält Fassung und Herkunft. |
| 9.4 | [Unabhängige Entwicklung](landesmodul-sdk.md) | Das zweite Profil lässt sich mit dem entpackten SDK ohne die deutsche Installation prüfen. |
| 9.5 | [Unabhängiger Paketbau](landesmodule.md) | Zwei getrennte Bauverzeichnisse verwenden dieselben Quellen und festgelegten Abhängigkeiten. Die Prüfung vergleicht Inhalte und fertige Archive. |
| 9.6 | [Pflegewechsel](landesmodule.md) | Team C übernimmt das Inselprofil mit Prüffällen, Meldeweg und Pflegefrist. Die Praxis prüft die Korrektur und kann zur vorherigen Fassung zurückkehren. |

## Laborstand 9.0 Alpha

In der [Entlassungsprobe](entlassung.md) sieht Lea Testfall Hafen, wer nach ihrer Rückkehr die offenen Aufgaben übernimmt. Eine Berichtigung öffnet nur den betroffenen Punkt erneut.

| Schritt | Anleitung | Im Labor |
| --- | --- | --- |
| 8.1 | [OpenHealth Hospital](entlassung.md) | Die Klinik stellt die Unterlagen und Fristen zusammen. Die endgültige Fassung bleibt bei verspäteter Zustellung aktuell. Rückfragen behalten ihren Bezug. |
| 8.2 | [OpenHealth Care](entlassung.md) | Pflege Nord gibt die Anfrage zurück. Erst die Zusage von Pflege Süd und die Bestätigung der Klinik ergeben einen vereinbarten Besuch. Die Durchführung bleibt offen. |
| 8.3 | [OpenHealth Pharmacy](plan-und-befund.md) | Die Apotheke erhält den ausgewählten Ausschnitt. Die Praxis prüft die Antwort für die richtige Fassung und dokumentiert die Klärung. |
| 8.4 | [OpenHealth Lab](plan-und-befund.md) | Eingang, Zuordnung, Kenntnisnahme und Rückmeldung bleiben getrennt. Eine Berichtigung erfordert eine neue Prüfung durch das zuständige Team. |
| 8.5 | [OpenHealth Emergency](notfalluebersicht.md) | Lea wählt Kontakte und geprüfte Angaben für eine eigene Offline-Ausgabe aus. Offene Widersprüche und Ausgabestand bleiben erkennbar. |
| 8.6 | [OpenHealth International](notfalluebersicht.md) | Die persönliche Übersicht wechselt zwischen Deutsch und Englisch. Zeitpunkte, Einheiten, Dokumentbezüge und Zuständigkeiten bleiben erhalten. |

## Laborstand 8.0 Alpha

Im [Haushaltsversuch](haushalt.md) stimmt Maja eine Abholung neu ab. Die Praxis verarbeitet die Buchung und den gewählten Terminwunsch. Die persönliche Mappe verwaltet die Fahrt und die optionalen Hinweise unabhängig von der Haussteuerung.

| Schritt | Anleitung | Im Labor |
| --- | --- | --- |
| 7.1 | [Lokale Geräteanbindung](haussteuerung.md) | Ein getrenntes Programm steuert ausdrücklich zugeordnete virtuelle Testgeräte in Home Assistant. Die Praxis benötigt keinen Zugang zum Hausnetz. |
| 7.2 | [Eigene Alltagsregeln](haushalt.md) | Die Vorschau berechnet aus Wegezeit und Ruhezeiten alle Hinweise. Drei Testtermine zeigen eine Umbuchung, eine Absage und eine Ruhezeit. |
| 7.3 | [Gemeinsame Zeitfenster](begleitung.md) | Zwei Personen vergleichen ausgewählte Zeiten. Die gemeinsame Stunde von 11 bis 12 Uhr lässt sich als einzelner Wunsch in der Patienten-App prüfen. |
| 7.4 | [Begleitung organisieren](begleitung.md) | Nach der bestätigten Umbuchung auf 11:30 Uhr ist eine neue Zusage für die Abholung um 11 Uhr erforderlich. Eine Absage der Fahrt lässt den Termin bestehen. |
| 7.5 | [Bedienung im Alltag](haushalt.md) | Große Schaltflächen, optionale lokale Sprachausgabe und neutrale Lichtsignale ergänzen die persönliche Liste. Eine zugeordnete Taste ändert nur den eigenen Hinweis. |
| 7.6 | [Regeln mitnehmen](sdk-werkstatt.md) | Die Werkstatt prüft die Vorlage mit synthetischen Terminen. Persönliche Zeiten, Zugangsdaten und Gerätekennungen fehlen. Geräte müssen neu zugeordnet werden. |

## Laborstand 7.0 Alpha

Im [Gesprächsversuch](home.md) bleiben Majas Woche und ihre Messwerte auf dem eigenen Gerät. Nur eine von drei Fragen erreicht die gewählte Praxis. Vor Ort bleiben die Verständlichkeit der Freigabe und der Nutzen der lokalen Unterstützung zu prüfen.

| Schritt | Anleitung | Im Labor |
| --- | --- | --- |
| 6.1 | [OpenHealth Home](tagebuch.md) | Maja hält ein Alltagsziel und ihre Übungstage offline fest. Ältere Einträge behalten die damalige Planfassung. Erinnerungen lassen sich pausieren. |
| 6.2 | [Eigene Messwerte](tagebuch.md) | Schritte aus einer lokalen Datei und von Hand erfasste Werte getrennt ansehen. Ein erneuter Import zählt keine Messung doppelt. |
| 6.3 | [OpenHealth Intelligence](tagebuch.md) | Die lokale Übersicht unterscheidet vier Übungstage, eine Pause und zwei unbekannte Tage. Die Suche verweist auf die ausgewählten Quellen. |
| 6.4 | [Gespräch vorbereiten](home.md) | Drei Fragen sammeln und priorisieren. Die Druckansicht enthält nur die ausgewählte Frage und einen ausdrücklich gewählten Beleg. |
| 6.5 | [OpenHealth Network](praxisfragen.md) | Die Einladung bindet die verschlüsselte Nachricht an eine Praxis und einen Termin. Bei erneuter Zustellung bleibt es bei einem Eingang. |
| 6.6 | [Nach dem Gespräch](home.md) | Praxisantwort, vereinbarter Schritt und privater Merksatz bleiben getrennt. Erst die Behandlung entscheidet über einen eigenen Akteneintrag. |

## Laborstand 6.0 Alpha

Im [Praxiswechsel](unterlagenmappe.md) nimmt Maja Testfall zwei Unterlagen mit. Ein eigenständiges Python-Programm vertritt die zweite Praxis. Die Erprobung mit Testpersonen, ein unabhängiger Softwareanbieter und die Abnahme des Papierwegs vor Ort stehen aus.

| Schritt | Anleitung | Im Labor |
| --- | --- | --- |
| 5.1 | [Persönliche Unterlagenmappe](unterlagenmappe.md) | Die eigene Datei bleibt verschlüsselt auf dem Gerät. Der Leser öffnet signierte Kopien aus zwei Praxen ohne Portalzugang. |
| 5.2 | [Zeitleiste](unterlagenmappe.md) | Termin, Bericht und Planfassungen mit Änderungsgrund vergleichen. Undatierte Ereignisse bleiben sichtbar. Die Ansicht lässt sich vergrößern und drucken. |
| 5.3 | [Hinweise und Rückfragen](unterlagenmappe.md) | Eine Frage an einer Textstelle festhalten. Persönliche Angaben und die spätere Berichtigung der Praxis sind voneinander getrennt. |
| 5.4 | [Gezielte Weitergabe](mappenformat.md) | Die Vorschau zeigt genau die ausgewählten Unterlagen mit zugehörigen Berichtigungen. Private Notizen verlassen die Mappe nicht. |
| 5.5 | [Empfangsprogramm](empfangsprogramm.md) | Ein separates Programm prüft Quelle, Inhalt und Zuordnung. Trotz Namensgleichheit muss die neue Praxis die Person ausdrücklich bestätigen. |
| 5.6 | [Empfang und Berichtigungen](unterlagenmappe.md) | Der Beleg zeigt je Unterlage den Eingang und die Übernahme. Eine Berichtigung lässt sich nachreichen. Papier erhält einen eigenen Beleg. |

## Laborstand 5.0 Alpha

Im [Gruppenversuch](studio.md) arbeiten zwei isolierte Testbestände mit sechs und vier Plätzen. Die Rollen für Entwicklung, Empfang, Behandlung und Pflege wurden simuliert. Die unabhängige Übergabe und die organisatorische Trägerschaft sind offen.

| Schritt | Anleitung | Im Labor |
| --- | --- | --- |
| 4.1 | [OpenHealth Studio](studio.md) | Die Praxis erstellt eine Sprachgruppe mit Belegungsregeln, Rückmeldebogen und zwei Rollenansichten. Das Projekt lässt sich als lesbare Dateien übergeben. |
| 4.2 | [Automatische Prüfung](sdk-werkstatt.md) | Zwei Anmeldungen treffen auf einen freien Platz. Das SDK prüft beide Reihenfolgen und erkennt eine doppelte Zusage. Getrennte Konten wiederholen die Probe am Server. |
| 4.3 | [OpenHealth Academy](studio.md#probe-am-empfang) | Eine Absage bearbeiten, Nachrücken bestätigen und zur Behandlung wechseln. Die zweite Aufgabe kommt ohne Hinweise aus. Beide lassen sich zurücksetzen. |
| 4.4 | [OpenHealth Connect](partner-exchange.md) | Zwei simulierte Praxen ordnen eine Platzanfrage lokal zu. Die Nachricht enthält keine Namen. Nach einer Rücknahme bleibt eine verspätete Antwort ohne Wirkung. |
| 4.5 | [OpenHealth Research](partner-exchange.md) | Beide Seiten prüfen denselben Auswertungsplan mit sechs Testfällen. Fehlende Angaben ergeben eine Spanne. Vor der Ausgabe muss das Team das Ergebnis bestätigen. |
| 4.6 | [Modulpflege](studio.md#team-c--eine-neue-version-pflegen) | Ein neues Team ergänzt ein optionales Textfeld. Die lokalen vier Plätze und alte Rückmeldungen bleiben erhalten. Geänderte Rechte blockieren das Update. |

## Laborstand 4.0 Alpha

Der [IT-Wechsel](it-wechsel.md) verbindet eine laufende Serie mit einer neuen Installation, dem Entzug alter Zugänge und dem Abgleich zurückgerufener Module. Eine unabhängige Übergabe und die Prüfung auf Praxisgeräten stehen aus.

| Schritt | Anleitung | Im Labor |
| --- | --- | --- |
| 3.1 | [OpenHealth OS](openhealth-os.md) | Ein Abbild lässt sich aus einem Debian-Installer und einem signierten lokalen Paket bauen und prüfen. Die Hardwareabnahme bleibt offen. |
| 3.2 | [Wartung und Gerätewechsel](wartung-uebergabe.md) | Sicherung und Wiederherstellung sind getrennt sichtbar. Die Leitung prüft vor der Ausgabe, welche Angaben der Support erhält. |
| 3.3 | [Offener Marktplatz](marktplatz.md) | Lokale Verzeichnisse zeigen Herkunft, Konflikte und Rückrufe. Nach einem Umzug ist die jüngste Sperrliste getrennt abgleichbar. |
| 3.4 | [Geräteanschlüsse](geraeteadapter.md) | Ein simulierter Zähler liefert Messungen und Korrekturen zur Prüfung. Uneindeutige Zuordnungen bleiben offen. |
| 3.5 | [Patienten-App](patienten-app.md) | Jede Testpraxis hat eine eigene installierbare Web-App. Eine Bezugsperson erhält befristet Zugriff auf eine Planfassung. |
| 3.6 | [Wochenvergleich](wochenvergleich.md) | Zwei Varianten zeigen die Folgen von Raum- und Personalausfällen. Der Kalender bleibt unverändert. |
| 3.7 | [Lokale Assistenz](wochenvergleich.md) | Aus der Vorschau entstehen nach erneuter Prüfung und Bestätigung einzelne Rückrufaufgaben. Niemand wird automatisch kontaktiert. |

## Laborstand 3.0 Alpha

Die [Standortprobe](standortprobe.md) verbindet beide Wege mit synthetischen Daten. Das Ziel 3.0 bleibt bis zur Erprobung unter Praxisbedingungen offen.

| Schritt | Anleitung | Im Labor |
| --- | --- | --- |
| 2.1 | [Terminportal](terminportal.md) | Web und Telefon teilen sich Zeitfenster. Erst der Empfang bestätigt die Buchung. Eine verlorene Antwort lässt sich erneut abrufen. |
| 2.2 | [Übungen zu Hause](uebungen.md) | Druck und befristete Ansicht beziehen sich auf eine freigegebene Planfassung. Auch verspätete Fragen bleiben dieser Fassung zugeordnet. |
| 2.3 | [Lokale Sprachsteuerung](uebungen.md) | Plan anzeigen, Nachtrag oder Aufgabe vorbereiten. Person und Ziel stehen vor der Bestätigung fest. Die Eingabe per Tastatur bleibt möglich. |
| 2.4 | [Hausbesuche](hausbesuche.md) | Das Tablet hält ausgewählte Daten vorübergehend im offenen Tab. Nach der Rückkehr prüft der Server Zugriffe und Änderungen vor der Übernahme. |
| 2.5 | [Zwei Standorte](standorte.md) | Ein gemeinsamer Kalender prüft Raum, Personal und Wegezeit. Die Zuordnung zu einem Standort gewährt keine Aktenrechte. |
| 2.6 | [Berichtsübergabe](berichtsuebergabe.md) | Zwei Testpraxen tauschen einen ausgewählten Bericht per verschlüsselter Datei aus. Empfang, Rückfrage und Berichtigung verweisen auf die genaue Fassung. |

## Laborstand 1.6 Alpha

Die Nummern [1.6 bis 1.11](../ROADMAP.md#vorschlag-ab-16) und
[1.12 bis 1.17](../ROADMAP.md#vorschlag-ab-112) bezeichnen Arbeitsschritte.
Die folgende Tabelle beschreibt, wie weit sie im gemeinsamen Quellstand
umgesetzt sind. Für die Erprobung ausschließlich erfundene Daten verwenden.

| Schritt | Anleitung | Im Labor |
| --- | --- | --- |
| 1.6 | [Heute](praxistag.md) | Die Tagesliste öffnet die konkrete Absage, Wiedervorlage, Zielauswertung oder den eigenen Entwurf. Der Zeitvergleich mit 1.5 in einer Praxis steht aus. |
| 1.7 | [Ergotherapie](fachmodule.md) | Nach dem Modulupdate lassen sich Ziele verknüpfen und fällige Auswertungen aufrufen. Bei Altdaten bleibt eine unklare Zuordnung sichtbar. |
| 1.8 | [Warteliste](kalender.md) | Der Empfang sieht passende Wünsche für einen freien Termin und hält Rückrufe fest. Jede Buchung erfordert eine Bestätigung. |
| 1.9 | [Dokumenteneingang](dokumente.md) | Die Sichtung erkennt bytegleiche Dateien und verlangt eine eindeutige Aktenauswahl. Zurückgestellte Dateien bleiben nur in der geöffneten Ansicht. |
| 1.10 | [Schreibassistenz](ai.md) | Die Testläufe prüfen einzelne Passagen, fehlende Quellen und Rechteentzug mit einem simulierten Modell. Die Qualität eines konkreten lokalen Modells ist offen. |
| 1.11 | [Community-Module](community.md) | Ein frisch erzeugtes Formular aus der Offline-Werkstatt durchläuft Signaturprüfung und Vorschau. Die unabhängige Übergabe durch externe Entwickler steht aus. |
| 1.12 | [Einrichtung](einrichtung.md) | Der Assistent setzt bei den gespeicherten Räumen, Konten und Modulen fort. Das Team muss die Anmeldung und die tatsächlichen Zuordnungen einzeln prüfen. |
| 1.13 | [Formularbaukasten](entwurfsassistent.md) | Neue Fassungen erhalten eigene Modulkennungen. Vor dem Veröffentlichen lassen sich Felder, Änderungen und die Druckansicht prüfen. |
| 1.14 | [Tablet-Aufnahme](tabletaufnahme.md) | Ein Einmalcode öffnet einen leeren Kontaktbogen zu einer vorhandenen Akte. Der Empfang übernimmt ausgewählte Änderungen. Frei gestaltete Aufnahmebögen sind noch offen. |
| 1.15 | [Logopädie](fachmodule.md) | Das Team vergleicht Rückmeldungen zu Planfassungen und gibt ausgewählte Übungen aus. Die Druckprobe im Browser ersetzt keinen Test am Praxisdrucker. |
| 1.16 | [Praxisübersicht](praxisuebersicht.md) | In der Probe bleiben neun von zehn Zeitfenstern belegt. Freie Zeit wird geschätzt. Für offene Posten braucht es zusätzliche Rechte. |
| 1.17 | [Praxisprofile](praxisprofile.md) | Zwei getrennte Bestände tauschen ausgewählte Bausteine aus. Räume und Rollen werden vor Ort zugeordnet. Vor der Weitergabe der unverschlüsselten Datei alle Freitexte prüfen. |

Für [2.0](../ROADMAP.md#zielbild-20) führt der
[automatisierte Übergabetest](../server/profile-handover.test.ts)
je eine Physiotherapieserie in zwei getrennten Praxisbeständen mit
eigenen Konten und Akten durch. Die [Wiederherstellungsprobe](praxisprofile.md#profilübernahme-und-wiederherstellung-im-labor)
spielt den Bestand der empfangenden Praxis in eine leere PostgreSQL-Instanz
ein und prüft den Gesamtausstieg erneut. Eine zweite Praxis muss die
Offline-Einrichtung, ein extern entwickeltes Modulupdate und den vollständigen
Wiederanlauf mit Keycloak und eigener Sicherung noch unabhängig erproben.

## Weitere Planung

[Von 2.1 bis 2.6](../ROADMAP.md#vorschlag-ab-21) reichen die Laborfunktionen
vom Terminportal bis zur gezielten Übergabe eines Berichts. Die
[Standortprobe für 3.0](standortprobe.md) beschreibt sechs Einheiten
an zwei Standorten derselben Praxis und einen Bericht an eine
eigenständige Gegenstelle.

[Ab 3.1](../ROADMAP.md#vorschlag-ab-31) sind ein optionales
Installationsabbild, der Wechsel des Praxisservers, ein offener Marktplatz,
Geräteanschlüsse, eine Patienten-App, der Vergleich von Wochenplänen und
lokale Assistenz als Laborproben verfügbar. Im [Zielbild 4.0](../ROADMAP.md#zielbild-40)
übernimmt ein neues IT-Team eine bestehende Installation und die Praxis
setzt eine begonnene Behandlung auf dem Ersatzgerät fort.

[Von 4.1 bis 4.6](../ROADMAP.md#vorschlag-ab-41) kann ein Testteam
ein Gruppenangebot entwerfen, mit mehreren Konten prüfen, Schulungen
mitliefern und Auswertungen lokal wiederholen. Im [Zielbild 5.0](../ROADMAP.md#zielbild-50)
übernimmt eine zweite Praxis ein Gruppenmodul mit eigener Platzgrenze.
Ein drittes Team veröffentlicht die nächste Fassung auf Basis der
Quellen und synthetischen Testfälle. Die [Trägerschaft des Projekts](traegerschaft.md)
bleibt eine eigene Entscheidung.

[Von 5.1 bis 5.6](../ROADMAP.md#vorschlag-ab-51) steht die persönliche
Unterlagenmappe im Mittelpunkt. Im [Zielbild 6.0](../ROADMAP.md#zielbild-60)
nimmt eine Testpatientin ausgewählte Dokumente zu einer neuen Praxis
mit anderer Software mit. Ein Beleg zeigt, welche Unterlagen eingegangen
sind, welche bereits übernommen wurden und was noch zu klären ist.
Die Probe sieht einen Offline- und einen Papierweg vor.

[Von 6.1 bis 6.6](../ROADMAP.md#vorschlag-ab-61) geht es um ein privates
Alltagstagebuch, optionale Geräteimporte, lokale Zusammenfassungen und
die Vorbereitung eines Gesprächs. Im [Zielbild 7.0](../ROADMAP.md#zielbild-70)
gibt die Testpatientin aus drei Fragen genau eine für die neue Praxis frei.
Die Probe vergleicht den erwarteten mit dem tatsächlichen Inhalt der
Übergabe auf Papier und am Gerät.

[Von 7.1 bis 7.6](../ROADMAP.md#vorschlag-ab-71) geht es um eine
optionale Anbindung an Home Assistant, gemeinsame Zeitfenster und
die Organisation einzelner Fahrten. Im [Zielbild 8.0](../ROADMAP.md#zielbild-80)
verschiebt sich ein Termin während eines Ausfalls der Haussteuerung.
Der Test prüft die erneute Zusage der Begleitperson, den Abgleich
nach dem Neustart und die Trennung von privaten und gemeinsam
sichtbaren Angaben.

[Von 8.1 bis 8.6](../ROADMAP.md#vorschlag-ab-81) erproben Klinik,
Hausarztpraxis, Pflege, Apotheke und Labor eine gemeinsame Übergabe im
[Übungsfall](entlassung.md). Lea kann eine freiwillige Notfallübersicht
in deutscher oder englischer Sprache zusammenstellen.
Im [Zielbild 9.0](../ROADMAP.md#zielbild-90) bleiben bei der Entlassung
drei Aufgaben nachvollziehbar. Die Probe unterscheidet Zustellung,
Annahme und Abschluss. Eine spätere Laborkorrektur öffnet nur den
betroffenen Vorgang erneut.

Der [Langfristplan von 9.1 bis 20.0](roadmap-10-20.md) ergänzt elf
Hauptversionen mit jeweils sechs Zwischenstufen. Er reicht von der
Pflege länderspezifischer Module bis zur Praxisnachfolge. Eine
[Übersicht der Ziele](../ROADMAP.md#von-91-bis-200) ordnet die
deutschen Partnerproben, die Zusammenarbeit mehrerer Praxen und
den langfristigen Betrieb ein.

Die Tabellen oben dokumentieren 61 Laborschritte bis einschließlich 9.6.
In der [Landesprobe für 10.0 Alpha](landesmodule.md) vergleichen zwei
Testpraxen Noras Belege für Deutschland und die erfundene Insel Auen.
Die unabhängige Prüfung durch ein zweites Fachteam steht aus.

Ab 10.1 liegt der Schwerpunkt auf den [Lücken im Vergleich mit Praxissoftware für Psychotherapie](../ROADMAP.md#was-nach-100-vorrang-hat). Die fünf nächsten Vorschläge betreffen Anträge und Privatrechnungen, KV-Abrechnung, KIM, Videosprechstunden und lokale KI für Sitzungsprotokolle. Diese Planung ergänzt keine Laborergebnisse und hat keinen Liefertermin. [Praxisumzug und Heilmittelabrechnung](roadmap-weitere-prueffaelle.md) bleiben als eigene Partnerproben erhalten.

## Neu in 1.5 Alpha

[Psychotherapie 1.2.0](psychotherapie.md) ergänzt Wiedervorlagen und Prüftermine,
eine [Kontingentliste](kontingentliste.md) für die jeweils zugänglichen Akten
und zusätzliche Angaben zu Dauer, Gesprächsform, Ziel und Interventionen.
Für Sitzungen und Berichte gibt es [persönliche Modulentwürfe](modulentwuerfe.md).
Die [Laborprobe](../server/psychotherapy.test.ts) verfolgt ein erfundenes
Beispiel von der Antragsbearbeitung über die Vertretung bis zur Auswahl
vertraulicher Inhalte für die Aktenkopie. Die unabhängige Fachabnahme
der Arbeitsabläufe und Rollen steht aus.

Schema 14 speichert die Entwürfe in `module_drafts`. Der
[Schlüsselwechsel](schluesselwechsel.md) umfasst auch diese Daten.
Die Aktenkopie lässt persönliche Entwürfe aus. Im [vollständigen
Offline-Ausstieg](ausstieg.md) sind sie lesbar enthalten. Der unabhängige
Leser der aktuellen Laborfassung unterstützt Archive der Schemata 11 bis 18.

## In der Demo ausprobieren

Eine aus dem Quellstand neu erstellte [Demo](../README.md#demo-ausprobieren)
verwendet 10.0 Alpha und Schema 17. Nach der Anmeldung lassen sich **Wochenvergleich**, **Wartung**,
**Geräteeingang** und **Marktplatz** direkt öffnen. Die Patienten-App startet
unter `/patienten-app/`. Vor dem Wechsel einer älteren Installation die
[Sicherung und Migrationsprobe](wartung.md#wechsel-auf-100-alpha) auf einem
getrennten Ziel durchführen. Bereits installierte Fachmodule behalten ihre
Version, bis die Praxis ein Update bestätigt.

1. **Module** öffnen. Physiotherapie 1.1.0 und anschließend **Heilmittel** aktivieren. Mit dem [fertigen Testfall](examples/heilmittel.json) und der [Anleitung](heilmittel.md) die Ausgabe einer Serie und die Antwort der lokalen Teststelle prüfen.
2. Unter **Patienten** eine Testakte wählen. Die zusätzlichen Reiter sind nach Aktivierung für die Praxisleitung sichtbar. Für Ergotherapie, Logopädie, Hausarzt, Augenheilkunde und Heilpraktiker gibt es [15 Fälle mit Importvorschau](fachmodule.md). Die Beispieldateien werden nicht automatisch in vorhandene Bestände eingespielt.
3. **Aktensuche** öffnen und eine Wortfolge aus einer gespeicherten Testnotiz eingeben. Am Original prüfen. Ein vertrauliches Dokument mit einem zweiten Konto gegenprüfen. Unter **Module → Formular entwerfen** oder **Aufgaben → Workflows → Regel entwerfen** ein Beispiel ohne Modell ausprobieren.
4. Für den optionalen [Praxisablauf](praxisablauf.md) mit aktiver Physiotherapie 1.1.0 eine neue Generalprobe anlegen. Unter **Generalprobe → Praxisablauf** je eine Testakte für Desktop und Tablet vorbereiten. Getrennte Prüfkürzel verwenden. Jede Person bearbeitet Verordnung A und lässt die Kontrollserie B unverändert. Der Server wertet die Schritte aus. Dauer und Aktionen für beide Geräte erfassen. Nach dem Start müssen beide Fälle in ihrem aktuellen Stand bestätigt werden.
5. Für die zweite Fachrichtung außerhalb einer laufenden Pilotsimulation **Psychotherapie 1.2.0** aktivieren. Bei einer installierten Vorversion den [Wechsel von 1.0.0 oder 1.1.0](psychotherapie.md#modulupdate-auf-120) separat prüfen. Die [Testquelle](examples/psychotherapie.json) über **Generalprobe → Datenumzug** einlesen. Unter **Kontingente** die Ansichten für Verwaltung und Behandlung mit getrennten Testkonten vergleichen. Einen Sitzungsentwurf behalten und mit demselben Konto über das Formular erneut öffnen.
6. Für die [Standortprobe](standortprobe.md) auf einer getrennten Laborinstallation zwei Standorte mit eindeutigen Räumen anlegen, das [Terminportal](terminportal.md) in einem eigenen Browserprofil öffnen und den Vergleich zweimal mit frischen Akten durchspielen. Für den Berichtsaustausch eine eigenständige Gegenstelle verwenden.

7. Für den [IT-Wechsel](it-wechsel.md) eine separate Umgebung verwenden. Die Praxisleitung öffnet **Wartung** und gleicht Sicherung, Wiederherstellung und Sperrlisten ab. Im **Geräteeingang** eine Testmessung zweimal importieren und eine Berichtigung ergänzen. Unter **Wochenvergleich** die betroffenen Termine prüfen.

8. Unter **Module → OpenHealth Studio** die [Sprachgruppe](studio.md) öffnen. Die Ansicht am Empfang mit der Behandlung vergleichen. Zuerst eine Absage in der Academy üben. Das Beispiel lässt sich anschließend als eigenes Modul prüfen, installieren und separat aktivieren.

9. Für den [Praxiswechsel](unterlagenmappe.md) den Leser aus der **Patienten-App** herunterladen und auf dem eigenen Gerät öffnen. Das Übungspaket enthält eine vorbereitete Mappe. Eigene signierte Kopien erfordern die [gesonderte Einrichtung](mappen-ausgabe.md).

10. [OpenHealth Home](home.md) im heruntergeladenen Leser öffnen. Eine Woche anlegen und eine Gesprächsliste drucken. Für die Netzwerkprobe eine Einladung zur Testakte erstellen. Mit einer getrennten Patienten-App die Frage übergeben und den Beleg in der Mappe öffnen.

11. Unter **Haushalt** die [Abfahrt planen](haushalt.md). Die neue Uhrzeit erst nach [bestätigter Umbuchung](terminabgleich.md) einlesen. Über **Begleitung** eine neue Abholung vereinbaren. Für die virtuelle Anzeige nur den geprüften neutralen Signalplan ausgeben.

12. Unter **Module → OpenHealth Studio → Connect & Research** die [Entlassungsprobe](entlassung.md) und die **Persönliche Übersicht** laden. In der Klinik drei Aufträge vorbereiten. Nach der Zusage von Pflege Süd den Besuch bestätigen und **Für Lea ausgeben** wählen. Die Datei in der zweiten HTML-Seite öffnen. Ohne Praxisserver ist die gesamte Übung auch im entpackten Übungspaket möglich.

13. Über **Module → OpenHealth Studio → Connect & Research → Landesmodule laden** die [Landesprobe](landesmodule.md) öffnen. Beide Profile getrennt durchspielen. Zwischendurch die Sprache wechseln und die Prüfdateien vergleichen. Auf der Insel die Betreuung an Team C übergeben und den Rückwechsel prüfen.

## Abgleich aller Kapitel

| Kapitel | Lokaler Nachweis | Noch zu erbringen |
| --- | --- | --- |
| 01 · Ziel | [Praxisprofil](praxisprofil.md) mit Physiotherapie als erstem Ablauf und Psychotherapie als zweitem | Praxisleitung, Standort, Geräte, Team und führende Verfahren festlegen |
| 02 · Ausgangspunkt | [Handbuch](workspace.md), [API](../server/README.md), verschlüsselte Felder, Keycloak, lokale Erweiterungen | Zielhardware, reale Schlüssel, Netzwerk und dauerhafte Betriebsverantwortung prüfen |
| 03 · Acht Arbeitspakete | [OH-01 bis OH-08](90-tage.md), Messverfahren und technische Tests | Ergebnisse aus der Pilotpraxis eintragen und die vorgeschlagenen Grenzen bestätigen |
| 04 · Mehrplatzbetrieb | [Vergleichsmessung für Verzeichnis und Akten](vergleichsmessung.md), [Browserkonflikte](../scripts/pilot-browser.mjs), [Vertretung](vertretung.md) | Vollständigen Lauf auf weiterer Hardware wiederholen, Wartezeiten und Verhalten nach Netzunterbrechung an den tatsächlichen Arbeitsplätzen prüfen |
| 05 · Akte | [Versionen und Berichtigungen](meilenstein-03.md), [Kopie](aktenkopie.md), [getrennte Dokumentbereiche](vertrauliche-dokumente.md) | Einsicht, Drittangaben, Aufbewahrung, Löschung und organisatorische Fehlerfälle fachlich abnehmen |
| 06 · Physiotherapie | [Sechs Einheiten](physiotherapie.md) mit Ausfall, Nachholung, Bericht und Abschluss sowie [Kontrollserie und Nachtests](praxisablauf.md) | Zwei Personen der Praxis durchlaufen den Fall unabhängig auf Desktop und Tablet und vergleichen ihn mit dem Arbeitsalltag |
| 07 · Betrieb | [IT-Wechsel](it-wechsel.md), [Wiederanlauf](wiederanlauf.md), [Tresor](tresor.md), [Schlüsselwechsel](schluesselwechsel.md), [signiertes Startfenster](wartungsfenster.md) | Zweites Gerät und getrennte Sicherung mit örtlichen Zeitgrenzen, Schlüsselrollen und Bereitschaft testen |
| 08 · Generalprobe | [Umzug und Rückweg](generalprobe.md), [unabhängiger Archivleser](ausstieg.md), [Ausfallprotokoll](ausfallprotokoll.md) | Zehn Tage mit örtlichem Team und freigegebenen Testexporten des Altsystems durchführen |
| 09 · Prüfplan | [Prüfplan](pruefplan.md) und [Register](pruefregister.md) mit Entscheidungen und Folgeprüfung | Verantwortliche für fachliche, rechtliche, technische und datenschutzbezogene Prüfungen bestätigen Umfang und Belege |
| 10 · Pilot und 1.0 | [Stopp, Abgleich und Wiederaufnahme](pilotbetrieb.md), [Abschlussprüfung](abschlusspruefung.md) | Schriftliche Entscheidung, vier aufeinanderfolgende Wochen, 30 tatsächlich abgeschlossene Serien und [zweiter Standort](zweiter-standort.md) |
| 11 · Erweiterungen | [Offline-SDK mit Prüfauftrag](sdk-werkstatt.md), [Integrationstest](sdk.md), [Marktplatz](marktplatz.md), [Katalog und Archiv](modulkatalog.md), [Signatur, Spiegel, Sperren und Wasm-Probe](community.md), [OCR-Dienst](suche.md) | Eigenständige Entwicklung durch eine externe Person, unabhängige Gegenprüfung, Vertrauensanker, Rückrufbetrieb und Überprüfung der Isolation |
| 12 · Fachrichtungen | [Psychotherapie 1.2.0](psychotherapie.md) mit [rollengetrennter Arbeitsliste](kontingentliste.md) und [Entwürfen](modulentwuerfe.md) sowie [fünf deklarative Module](fachmodule.md) | Fachperson pro Disziplin, Rollen, Ausnahmen und Fallabnahmen. Die Augenheilkunde ist ein Beispiel für eine Facharztpraxis |
| 13 · Austausch und Abrechnung | [Entlassung mit Plan- und Befundabgleich](entlassung.md), [Privatabrechnung](privatabrechnung.md), [Heilmittelprüfung](heilmittel.md), [Geräteeingang](geraeteadapter.md), [GDT, LDT, DICOM und FHIR](austauschlabor.md), [Quartals- und TI-Probe](partnerlabor.md) | Tarife und Steuerfälle abnehmen, Herstellerprofile, Geräte, Annahmestellen, tatsächliche Übertragung und Rückmeldungen je Verfahren mit Partnern testen |
| 14 · Oberfläche und KI | [Zweisprachige persönliche Übersicht](notfalluebersicht.md), [Haushalt und Abfahrt](haushalt.md), [Übungswoche und Terminfrage](home.md), [Wochenvergleich](wochenvergleich.md), [Patienten-App](patienten-app.md), [Tastatur und schmale Ansicht](tastatur.md), [Arbeitsbereiche](arbeitsbereich.md), [Workflow-Editor](workflows.md), [Aktenfundstellen und OCR](suche.md), [Suchmessung](suchmessung.md), [Entwürfe](entwurfsassistent.md) und [Modelltests](modellprobe.md) | Bedienung mit Nutzenden, Screenreadern und Browserzoom testen, Barrierefreiheit vollständig prüfen, Modelle auf Zielhardware messen und fachlich abnehmen |
| 15 · Verantwortung | [Entscheidungen](entscheidungen.md), [Wartungsentwurf](wartung.md), [Paketverfahren](releasepaket.md), [Meldeverfahren](../SECURITY.md) | Zuständigkeiten, Budget, getesteter Meldeweg, veröffentlichte Prüfschlüssel und Pflegefristen verbindlich zusagen |

## Reichweite der Labore

Die eingebauten Formulare, der Berechtigungsabgleich und die Aktenfunktionen arbeiten lokal. Die Suche liefert Fundstellen zu gespeicherten Kerneinträgen, Berichtigungen und einem Teil der Dokumenttexte. Sie erfasst weder alle PDF-Varianten noch einen dauerhaften OCR-Bestand. Ein leeres Ergebnis kann weitere Abschnitte haben. Die optionale OCR erfordert ein gesondertes Dienstprofil. Die manuellen Wege bleiben ohne Modell verfügbar.

Die Testdatei für Heilmittel ist ein eigenes Format. Das Quartalslabor verwendet fiktive Gebührenpositionen. Die TI-Probe simuliert Entscheidungen und Fehlerabläufe. Keine Daten werden an Kostenträger, Geräte oder TI-Dienste übertragen. Das Austauschlabor verarbeitet eng begrenzte Beispieldaten. Die Beispiele belegen keine Konformität, Anbieterverbindung oder Zulassung. Ein lokaler Testschlüssel bestätigt keine öffentliche Herausgeberschaft.

Der Katalog im Browser bleibt auf deklarative Module beschränkt. Die Wasm-Probe führt eine begrenzte Funktion ohne Zugriff auf Praxisdaten aus. Die Prüfwerkzeuge für Partner, Module und Modelle liegen im Quellpaket. Ein signiertes Wartungsfenster kann einen Kandidaten auf einem getrennten Laborgerät starten. Der Wechsel der führenden Installation bleibt eine eigene Entscheidung.

## Nächste Entscheidungen

- **Ab 10.1 für Psychotherapie.** Den [ersten Termin- und Abrechnungsfall](roadmap-10-20.md#110--vom-termin-zur-privatrechnung) zwischen Empfang, Behandlung und Abrechnung aufteilen. PTV-Muster, Gebührenfälle und erwartete Ergebnisse vorab mit dem Fachteam abgleichen. Teststellen, Prüfwege und offene Voraussetzungen für KV, KIM und Video getrennt dokumentieren.
- **Nächste 30 Tage.** Den Sechs-Einheiten-Fall mit einer interessierten Physiotherapiepraxis anhand erfundener Daten durchgehen. Geräte, vorhandene Software und Zuständigkeiten erfassen. Für die drei häufigsten Abweichungen Nachtests mit erwartetem Ergebnis vereinbaren. Ohne Standort bleiben diese Angaben offen. Parallel die SDK-Werkstatt unabhängig erproben lassen und die Lastproben auf einem weiteren Gerät wiederholen.
- **Erstes Quartal nach Standortwahl.** Testexport, Zielumgebung, Berechtigungsentzug, Rücksicherung und Ausfallverfahren mit zwei Verantwortlichen prüfen. Abweichungen beheben und wiederholen. Keine Übernahme echter Daten allein aufgrund der Laborergebnisse.
- **Folgequartal.** Nur nach dokumentierter Zustimmung aller zuständigen Stellen den begrenzten Pilotumfang starten. Beobachtungszeit und Serien anhand der [Kriterien](abschlusspruefung.md) ermitteln. Die Psychotherapie getrennt mit eigenem Fachteam prüfen. Fach- und Partnerfunktionen bleiben unabhängig freizugeben.

## Gemeinsam geprüfter Bestand

Die [Modulprobe](../scripts/module-rehearsal.mjs) führt alle sechs Dateien in
einem isolierten Bestand zusammen. Sie prüft 16 Personen, zwei Termine und
91 importierte Moduleinträge. Mit Freigabe und Ausgabe der Heilmitteldatei
sind es 93 Einträge. Nach dem Schlüsselwechsel müssen die erneute Ausgabe
bytegleich und alle ursprünglichen Zuordnungen erhalten sein. Nach
Deaktivierung der sechs Erweiterungen werden Bestand, Prüffassung und
Zielkennungen mit dem unabhängigen Leser abgeglichen.

## Prüfprotokoll für 10.0 Alpha

16. Dezember 2026 · Zwei erfundene Landesprofile und eine gemeinsame
Physiotherapieserie. Die Rollen der Herausgeber, die Schlüssel und die
Pflegefrist sind simuliert. Der [Beobachtungsbogen für eine spätere
unabhängige Prüfung](landesmodule.md#wiederholung-und-unabhängige-prüfung)
bleibt offen.

| Prüfung | Beobachtung im Labor |
| --- | --- |
| [Praxis-API](../server/country-profiles.test.ts) | Zwei getrennte Bestände mit eigenen Konten. Nach der Absage des 13. Januar und dem Ersatz am 14. Januar zählte jede Praxis sechs Sitzungen und 180 Minuten. Ein zweiter Ersatz und eine siebte Leistung wurden abgewiesen. |
| [Sprachwechsel und Übergabe](../scripts/country-browser.mjs) | Chromium und WebKit arbeiteten mit zwei getrennten Browserkontexten ohne Netzwerk. Sprache, Bildschirmbreite und Systemzeitzone änderten die gespeicherten Werte nicht. Beide Seiten verglichen die Dateien. Eine falsche Gegenstelle und eine andere Minutensumme wurden abgewiesen. |
| [Regeln und Format](../web/country-profile.test.ts) | Die ersten drei Leistungen verwendeten die bisherige Regel, die letzten drei die neue. Die Leistung vom Stichtag fiel unter die neue Fassung. Der gemeinsame Kern und die elf regionalen Felder wurden getrennt geprüft. |
| [Entwicklung mit dem SDK](../scripts/country-author.mjs) | Der Erstellungsprozess erhielt die eigene Aufgabenbeschreibung und einen leeren Ausgabeordner. Die anschließende SDK-Prüfung verwendete die drei erzeugten Inselprofile. Alle drei stimmten mit den Referenzen überein. Das deutsche Profil blieb unverändert. |
| [Paketvergleich](../scripts/country-build.mjs) | Zwei getrennte Arbeitsordner, andere Pfadlängen, Zeitzonen und Sprachen, derselbe Quellstand und dieselben festgelegten Abhängigkeiten. 54 Nutzdateien und beide ZIP-Dateien waren bytegleich. Geänderte Quelle, veraltete Prüfsumme und zusätzlicher ZIP-Kommentar wurden einzeln abgewiesen. |
| [Pflegewechsel](../web/country-lab.test.ts) | Übernahme mit geändertem Schlüssel und Bestätigung von Team B. Die Vorschau von Team C trägt die neue Bezeichnung. Nach dem Rückwechsel bleibt das Original der Fassung 1.1.0 unverändert. Manipulierte Pakete und unzulässige Übergaben wurden abgewiesen. |
| [Wiederherstellung](landesmodule-serverprobe.md) | Je Praxis ein eigenes leeres Wiederherstellungsziel. Die vorherige Sitzung blieb gesperrt. Dem Empfang fehlte weiterhin der Zugriff auf die Verlaufsnotizen. Serie, lokaler Beleg und Ereigniskette stimmten nach Wiederherstellung überein. |

Die beteiligten Testprozesse liefen auf einem Rechner. Für die spätere
Partnerprüfung sind getrennte Organisationen, Geräte, Herkunftsnachweise
und erreichbare Verantwortliche erforderlich. Die Übung enthält keine
anerkannten Länder- oder Abrechnungsregeln.

## Prüfprotokoll für 9.0 Alpha

16. Dezember 2026 · Getrennte Übungsbestände mit festgelegten Testdaten.
Der [Beobachtungsbogen für unabhängige Einrichtungen](entlassung-partnerprobe.md)
ist für eine spätere Durchführung vorbereitet.

| Prüfung | Beobachtung im Labor |
| --- | --- |
| [Entlassung im Browser](../scripts/discharge-browser.mjs) | Drei Anfragen blieben nach der Zustellung offen. Nach der Absage durch Pflege Nord und der Annahme der zwei Praxisaufträge waren es weiterhin drei. Mit dem vereinbarten Besuch blieben zwei, nach der Planklärung einer und nach der Rückmeldung keiner. Nur der berichtigte Laborvorgang öffnete sich erneut. |
| [Bericht und Ziel](../web/discharge.test.ts) | Die verspätete Kopie verdrängte den Endbericht nicht. Die Frage behielt die erste Fassung als Bezug. Falsche Fallkennung, Empfänger und fremde Anhänge wurden abgewiesen. |
| [Plan und Befund](../web/discharge-evidence.test.ts) | Eine alte Planantwort blieb an ihrer Quelle. Die Zuordnung zu H9-14 scheiterte. Prüfung und Rückmeldung für H9-41 blieben nach einer Berichtigung an der früheren Fassung. |
| [Ausfall und Wiederanlauf](../scripts/discharge-recovery.mjs) | Sechs verschlüsselte Stellenbestände wurden an vier Haltepunkten wieder geöffnet. Nach Belegverlust, Doppelzustellung und verspäteter Meldung stimmten die Stände nach dem Abgleich mit der ungestörten Probe überein. |
| [Persönliche Ausgabe](../scripts/discharge-personal-browser.mjs) | Chromium und WebKit prüften Übersetzung, unveränderte Zeiten auch in einer anderen Systemzeitzone, Sperre und Auswahl. Auf dem A4-Beispiel blieben der ausgewählte Kontakt, der Besuch und der offene Planwiderspruch sichtbar. Der Befund und die übrigen Kontakte fehlten. |
| [Wechsel von 8.0](../scripts/discharge-transition.mjs) | Beide Browser öffneten Majas bisherige Mappe und danach die vier getrennten Ausgaben für Lea. Nach Abschluss, Berichtigung und erneuter Rückmeldung waren nacheinander null, ein und null Punkte offen. Die ursprüngliche Mappe blieb unverändert. |
| Umfang | 444 von 444 Anwendungstests auf PostgreSQL 16 sowie 17, 57 Browserabläufe und 60 Prüfungen der Betriebswerkzeuge bestanden. Der lokale Webauftritt führt 55 Laborbeschreibungen zu 20 Zielen und 121 Stufen. Die englische Entwicklerdokumentation enthält 126 Artikel und 100 API-Operationen. |

Ein Gerät zeigt den zuletzt eingelesenen Stand. Keine der Testdateien
bestätigt die Identität des Absenders. Die JSON-Übergaben sind lesbar.
Bestätigte Besuche sind noch nicht durchgeführt. Fachliche Einordnung,
sprachliche Verständlichkeit, externe Systeme und unabhängige Erprobung
stehen aus.

## Prüfprotokoll für 8.0 Alpha

15. Dezember 2026 · Getrennte Testinstallationen mit erfundenen Daten.
Die [Übung für Personen](haushalt.md#beobachtungsbogen-für-eine-spätere-unabhängige-probe)
enthält leere Felder für die spätere Beobachtung.

| Prüfung | Beobachtung im Labor |
| --- | --- |
| [Wunsch und Buchung](../scripts/household-office-browser.mjs) | Das Einlesen des Wunsches löste keine Anfrage aus. Erst mit Bestätigung wurden Zeitraum und Kontakt übergeben. Die Zustimmung zur Umbuchung allein ließ den Praxistermin unverändert. Am Empfang blieb nach dem Abschluss derselbe Termin um 11:30 Uhr. |
| [Zwei Personen](../scripts/household-rides-browser.mjs) | Aus der Zeitüberschneidung ließ sich ein kürzerer Wunsch wählen. Die Fahrtanfrage enthielt Abholtag, Uhrzeit und Treffpunkt. Eine alte Antwort bestätigte die neue Abholung nicht. |
| [Tagesplan und Testanzeige](../scripts/household-browser.mjs) | In beiden Durchläufen mit Termindatei mussten keine Termin- oder Abholzeiten erneut eingetippt werden. Die neue Fahrt erforderte jeweils eine eigene Zusage. Bei Neustart um 10:15 Uhr erschien kein alter Hinweis. Um 11 Uhr gab es genau einen pro Kanal. Die Taste von A ließ B unverändert. |
| [Home Assistant](../scripts/household-bridge-ha.mjs) | Version 2026.12.2 mit virtueller Lampe und Taste, ohne externes Netz. Ein Lampenaufruf und eine zugeordnete Rückmeldung. In der separaten [Schnittstellenprobe](../scripts/household-bridge-test.mjs) unterblieb die Wiederholung nach unklarem Lampenergebnis. |
| [Bedienung](../scripts/household-usability.mjs) | Chromium und WebKit mit 375, 768 und 1.024 Pixeln Breite, großer Schrift, Touch, Tastatur und Sperre. Unter den simulierten Stimmen wurde nur die lokale deutsche ausgewählt. |
| [Wechsel von 7.0](../scripts/household-transition.mjs) | Fünf Kopien, Tagebuch und drei Fragen blieben erhalten. Nach Schlüsselwechsel und tatsächlicher Rücksicherung auf einer getrennten PostgreSQL-Instanz war die Umbuchung erhalten. Alte Sitzungen und Beleg waren gesperrt. Die persönliche Mappe behielt Fahrt und Quittierung. |
| Umfang | 426 Anwendungstests auf PostgreSQL 16 und 17, 54 Browserabläufe und 60 Prüfungen der Betriebswerkzeuge bestanden. Der lokale Webauftritt führt 49 Laborstufen zu 20 Zielen und 121 Schritten. Die englische API-Referenz beschreibt 100 Operationen. |

Die Dateiübergabe erfordert einen bewussten Abgleich bei jeder Änderung.
Ein überholter Plan muss in der Steuerung ersetzt werden. Die separate
Übungsuhr steuert nur die Anzeige. Eine fehlende oder verspätete Meldung
ist möglich. Für echte Endgeräte, Stimmen, barrierefreie Bedienung,
den Nutzen im gemeinsamen Haushalt und die Erprobung im Praxisbetrieb
liegen keine Abnahmen vor.

## Prüfprotokoll für 7.0 Alpha

Stand 15. Dezember 2026 mit Schema 17 und ausschließlich erfundenen Daten.
Die technische Prüfung und die [begleitete Übung mit Personen](gespraechsprobe.md)
haben getrennte Ergebnisse. Für den zweiten Teil liegen Material und
ein leerer Beobachtungsbogen vor.

| Prüfung | Beobachtung im Labor |
| --- | --- |
| [Woche](../web/home-diary.test.ts) | Vier bestätigte Übungstage, eine Pause und zwei unbekannte Tage. Am Freitag blieben 4.215 Schritte ohne Einfluss auf den Status. Die zweite Einlesung einer Messdatei fügte keinen doppelten Wert ein. |
| [Offline-Leser](../scripts/home-browser.mjs) | Die alte und die neue Planfassung ließen sich über den jeweiligen Tag öffnen. Der Rückblick unterschied alle sieben Tage. Die Suche führte zum Montag zurück. Beide HTML-Dateien der Übung liefen ohne Netzabrufe. |
| Gespräch und Papier | Vorschau, einseitiger A4-Ausdruck und Textliste enthielten die eine gewählte Frage. Eine getrennte Vorschau mit Anlage zeigte die zweite Planfassung. Beim Wechsel der Praxis musste die Auswahl erneut erfolgen. |
| [Getrennte Testpraxen](../scripts/home-network-browser.mjs) | Die HTTP-Antwort wurde nach dem Speichern unterbrochen. Die Wiederholung ergab denselben Beleg. Die neue Praxis erhielt eine Frage, die frühere keine. Die entschlüsselte Nachricht enthielt nur Frage und technische Nachrichtenkennung. |
| [Praxisakte](../server/home-network.test.ts) | Weder Eingang noch Antwort erzeugten einen Akteneintrag. Die Behandlung bestätigte eine selbst formulierte Notiz. Fünf parallele Übermittlungen lieferten denselben Beleg. Die Probe mit signierter Anlage wies eine abweichende Person zurück. |
| [Wechsel von 6.0](../scripts/home-transition.mjs) | Fünf signierte Kopien und der frühere Beleg blieben erhalten. Nach Schlüsselwechsel, Sicherung und Wiederherstellung in einer leeren Instanz ließ sich der Schriftwechsel nach Neuanmeldung lesen. Frühere Sitzung und Einladung waren gesperrt. |
| Umfang | 405 Anwendungstests auf PostgreSQL 16 und 17, 51 Browserabläufe und 60 Prüfungen der Betriebswerkzeuge bestanden. Der lokale Webauftritt führt 43 Laborstufen zu 20 Zielen und 121 Schritten. Die englische API-Referenz beschreibt 94 Operationen. |

Die lokalen Modelle ordnen ausgewählte Texte und liefern Fundstellen.
Erinnerungen setzen eine entsperrte Mappe voraus. Die Dateiimporte wurden
mit synthetischen Beispielen getestet. Offen bleiben echte Geräte,
Drucker, Vorlesesoftware, Bedienbeobachtungen, unabhängige fachliche und
technische Prüfung, verantwortliche Trägerschaft und ein Pilotstandort.

## Prüfprotokoll für 6.0 Alpha

Stand 15. Dezember 2026 mit Schema 17 und erfundenen Daten. Die lokale
[Praxiswechselprobe](unterlagenmappe.md) verwendet die Testperson Maja
Testfall, zwei Aussteller und einen getrennten Empfänger.

| Prüfung | Beobachtung |
| --- | --- |
| Anwendung | 385 Tests bestanden. Nach sechs Kontakten ließen sich Abschlussbericht, Übungsplan und spätere Berichtigung ausgeben. Ein zurückgezogener Plan und eine geänderte Vorschau sperrten die Ausgabe. |
| Persönliche Mappe | Gleichnamige Berichte aus Nord und Süd blieben getrennt. Offline ließen sich die aktuelle Fassung und der Grund der Änderung lesen. Kennwort und Wiederherstellungsschlüssel öffneten die verschlüsselte Datei. |
| Übergabe | Die Ausgabe enthielt nur den Bericht aus Nord und Planfassung 2. Die eigene Frage, die frühere Fassung und der zweite Bericht fehlten in der strukturierten Datei und in der Lesefassung. |
| [Empfangsprogramm](empfangsprogramm.md) | Bei Namensgleichheit blieb die Zuordnung offen. Die erste Bestätigung nannte eine übernommene und eine offene Unterlage. Am Ende bestanden zwei Übernahmen und eine zugeordnete Berichtigung. Eine Wiederholung erzeugte keinen weiteren Bericht. |
| Papier | Der A4-Ausdruck des Musterfalls umfasste eine Seite. Die Kennungen aus dem PDF ließen sich mit einem eigenen Papierbeleg für zwei Eingänge abgleichen. Eine tatsächliche Übergabe am Empfang steht aus. |
| Browser und Betrieb | 49 Browserabläufe und 60 Prüfungen der Betriebswerkzeuge bestanden. Der lokale Leser benötigte beim Öffnen, Sperren, Wiederherstellen und Ausgeben keine Netzverbindung. |
| Website und SDK | 20 Ziele, 121 Stufen und 37 Laborbeschreibungen abgeglichen. Der lokale Website-Export bietet ein Übungspaket mit zwei Beispielbelegen. Die Entwicklerdokumentation erfasst 91 API-Operationen. |

Die [Prüfung mit Personen](wechselprotokoll.md), reale Vorlesesoftware,
Drucker, ein fremder Softwareanbieter und eine Pilotpraxis bleiben offen.
Die Unterschrift unter jede Kopie ersetzt keine unabhängige Bestätigung
der Praxis. Die Übergabe erfolgt manuell und unverschlüsselt.

## Prüfprotokoll für 5.0 Alpha

Stand 15. Dezember 2026 mit Schema 17 und synthetischen Testfällen.

| Prüfung | Beobachtung |
| --- | --- |
| Anwendung | 378 Tests bestanden. Bei drei belegten Plätzen und zwei gleichzeitigen Anmeldungen blieben vier Buchungen und ein Wartelistenwunsch. Nach Absage und bestätigtem Nachrücken war die Warteliste leer. |
| Browser | 47 Tests bestanden. Geprüft wurden unter anderem Rollenansichten, Academy, der Import des Projekts, die getrennte Rückmeldung und der Versionswechsel. |
| [Wiederherstellung](studio.md#automatisch-wiederholen) | Die frühere Gruppenfassung ließ sich auf einer leeren PostgreSQL-Instanz erneut lesen. Die lokale Platzgrenze und persönliche Rückmeldungen blieben erhalten. |
| [Docker und Keycloak](freigabe.md) | 53 Tests der Betriebswerkzeuge und die isolierte Compose-Probe bestanden. Nach der abgewiesenen Testmigration dauerte der Rückweg ab Updateversuch einschließlich Anmeldung 111,1 Sekunden. Eine spätere Kontosperre blieb wirksam. Die Messung gilt für diesen einzelnen lokalen Versuch. |
| [Offline-Werkstatt](sdk-werkstatt.md) | Die Diagnose prüfte 63 Dateien. Die drei Projekte mit sechs, vier und erneut sechs Plätzen samt optionalem Feld in der Folgeversion bestanden die jeweilige Probe. |
| [Partnerprobe](partner-exchange.md) | Eine verspätete Zusage blieb ohne Wirkung. Bei unvollständigen Angaben ergaben beide Seiten dieselbe Spanne von zwei bis vier neu besetzten Plätzen. |
| Website | Abgleich von 20 Zielen, 121 Stufen und 31 Laborbeschreibungen, lokaler Export und Browsertest bestanden. |

Die Übernahme durch unabhängige Teams, ein Praxistest und die Besetzung
der Rollen aus dem [Entwurf zur Trägerschaft](traegerschaft.md) stehen aus.

## Prüfprotokoll für 4.0 Alpha

Stand 15. Dezember 2026 mit Schema 17 und synthetischen Testfällen.

| Prüfung | Beobachtung |
| --- | --- |
| Anwendung | 359 Tests mit isolierten Datenbankschemata bestanden. Die Migration 16 → 17 ließ sich nach einem absichtlich fehlgeschlagenen Versuch ohne Veränderung bestehender Erweiterungsdaten wiederholen. |
| Browser | 45 Tests bestanden. Darunter sind die getrennten Praxiszugänge, die Vorschau und der Download des Diagnosepakets, der Geräteeingang, Rückrufe und die gesperrte Planung bei nachträglicher Belegung. |
| [Übergabeprobe](it-wechsel.md) | Beide Varianten wurden mit drei bestätigten Sitzungen verlagert. Alte Sitzungen und Codes waren ungültig. Eine fehlende Sperrliste verhinderte Änderungen. Nach der Prüfung blieb das zurückgerufene Modul im Archiv lesbar. Die zweite Wiederherstellung bestätigte den Stand mit sechs Nachweisen. |
| [Installationsmedium](openhealth-os.md) | Debian-Prüfliste mit CD-Signatur und SHA-256 abgeglichen. Der ARM64-Versuch überprüfte Paketinhalt und Startinformationen. Installation auf neuer Hardware und Zeitvergleich offen. |
| Website | Lokaler Abgleich der 20 Ziele, 121 Stufen und 25 Laborbeschreibungen, Export und Suche im Browser bestanden. |

Die Tests auf einem Entwicklungsrechner liefern keine Aussage über das Erreichen einer vereinbarten Ausfallzeit in einer Praxis. Technische Abnahmen, praktische Bedienung und unabhängige Übergabe bleiben offen.

## Prüfprotokoll für 3.0 Alpha

Die [Standortprobe](standortprobe.md) vergleicht zwei Varianten mit synthetischen Testkonten. Beide schließen mit sechs Sitzungen ab. Jeweils eine Absage und ein Ersatztermin bleiben sichtbar. Die gleichnamige Kontrollperson bleibt für die Vertretung gesperrt. Die Gegenstelle übernimmt die erste Lieferung nur einmal und ordnet die Berichtigung der ursprünglichen Nachricht zu.

| Lokale Prüfung am 15. Dezember 2026 | Ergebnis |
| --- | --- |
| Anwendung und Datenbank | 343 von 343 Tests bestanden. Dazu gehören die beiden Varianten der Standortprobe, getrennte Praxisbestände, ein Schlüsselwechsel mit Portalbuchung und die Leseprobe für Erweiterungsdaten. |
| Bedienung im Browser | 40 von 40 Proben bestanden, darunter ein abgebrochener Hausbesuch mit erneutem Abgleich, ein Terminkonflikt nach einem Netzausfall und ein Diktat mit synthetischem Mikrofoneingang und simuliertem lokalem Sprachdienst. Die Gegenstelle prüfte in einer zusätzlichen Wiederholung den Dateieingang, einen doppelten Import und die Rückfrage im Browser. |
| Betriebswerkzeuge | 47 von 47 Tests bestanden. Die Modulprobe prüfte separat Schlüsselwechsel, Stilllegung und unabhängigen Ausstieg. |
| [Wiederanlauf mit Keycloak](freigabe.md#lokaler-prüfnachweis-für-schema-16-vom-15-dezember-2026) | Das fehlerhafte Update wurde zurückgenommen. Das frühere Paket wurde mit Schema 16 wiederhergestellt. Die später verhängte Kontosperre blieb wirksam. |

Diese Ergebnisse beziehen sich auf erfundene Daten und die lokale Arbeitskopie.

Die [Wiederherstellung der Standortprobe](standortprobe.md#beide-wege-nach-einer-sicherung-vergleichen) prüft in beiden Durchläufen die entschlüsselten fachlichen Bestände und die Ungültigkeit der alten Sitzungen. Die gesonderte [Profilübernahme für 2.0](praxisprofile.md#profilübernahme-und-wiederherstellung-im-labor) wurde mit Schema 16 wiederholt. Beide Proben verwenden lokale PostgreSQL-Instanzen und Testanmeldungen.

Die Website führt 20 Zielabschnitte, 121 Zwischenschritte und 18 konkrete Laborbeschreibungen. Der Abgleich und die Versionssuche für die sechs neuen Schritte, 3.0 Alpha und 20.0 wurden lokal geprüft. Eine Veröffentlichung ist davon unabhängig.

## Frühere lokale Prüfungen vom 15. Dezember 2026

Der Quellstand 1.6.0-alpha.1 wurde mit erfundenen Daten geprüft.
Die Zahlen beziehen sich auf diese Arbeitskopie. Sie schließen weder
Praxisabnahmen noch Lastmessungen auf späteren Zielgeräten ein.

| Probe | Beobachtung |
| --- | --- |
| Anwendung und Datenbank | 319 von 319 Tests erfolgreich. Der [Wechsel von Schema 14 auf 15](../server/today.test.ts) erhält bestehende Wartelistenwünsche auch nach einem weiteren Start. |
| Oberfläche | 33 von 33 Browserproben erfolgreich. Eine erste Eingabe im Sitzungsentwurf ging in einem früheren Lauf verloren. Der korrigierte Fokuswechsel wurde im Gesamtlauf und in zwei weiteren Durchläufen der Kontingentserie geprüft. |
| Betriebswerkzeuge | 47 von 47 Tests erfolgreich. Die [Modulprobe](../scripts/module-rehearsal.mjs) mit Schlüsselwechsel und unabhängigem Leser bestand separat. |
| [Wiederanlauf mit Keycloak](freigabe.md#lokaler-prüfnachweis-für-schema-15-vom-15-dezember-2026) | Die isolierte Compose-Probe bestand einschließlich Kontosperre, abgewiesener Testmigration, Wiederaufbau und erneuter Anmeldung. |
| Übergabe | Die [Profilprobe](praxisprofile.md#profilübernahme-und-wiederherstellung-im-labor) stellte die Anwendungsdatenbank der empfangenden Testpraxis in einer leeren PostgreSQL-Instanz wieder her. Alte Sitzungen waren ungültig. Bericht, Nachtrag und sechs Einheiten ließen sich erneut lesen. |
| Website | Der Abgleich erfasste 20 Zielabschnitte und 121 Schritte. Der Browser fand die aktuelle Alpha, 1.14, 1.17 und 20.0 auch über die Versionssuche. |

## Reproduzieren

Für die neue Laborfassung die [Testumgebung](vergleichsmessung.md)
mit separater Testdatenbank und Playwright vorbereiten.
Die vier Wiederherstellungsproben starten jeweils eigene PostgreSQL-Instanzen und
benötigen die [lokalen PostgreSQL-Werkzeuge](praxisprofile.md#profilübernahme-und-wiederherstellung-im-labor).

```sh
npm run build
npm run test:release
npm run test:browser
npm run test:ops
node --import tsx --test scripts/module-rehearsal.mjs
npm run test:profile-recovery
npm run test:site-recovery
npm run test:handoff-recovery
npm run test:group-recovery
```

Die [Home-Übung](home.md) enthält die Schritte für den Offline-Test.
Für den optionalen Versionswechsel die öffentliche 6.0-Übung entpacken.
Den Pfad zum Ordner mit `Maja.ohmappe` und `Empfang/Beleg-2.json` in
`HOME_LEGACY_KIT` setzen. Der Test startet zwei eigene PostgreSQL-Instanzen.
Er benötigt den fertigen Build und die Werkzeuge aus den anderen Wiederanlaufproben.

```sh
HOME_LEGACY_KIT=./OpenHealth-Praxiswechsel-6.0.0-alpha.1 node --import tsx --test scripts/home-transition.mjs
```

Für die Psychotherapie mit einer eigenen, über `TEST_DATABASE_URL`
erreichbaren PostgreSQL-Testdatenbank die gemeinsame Probe ausführen.

```sh
node --import tsx --test server/psychotherapy.test.ts server/modules/quota-board.test.ts server/modules/quota-drafts.test.ts
```

[Prüfanleitung](freigabe.md) mit den Voraussetzungen für Build, separate Testdatenbanken, Browser, Keycloak und Docker beachten. Für die Entwicklung prüft `npm run test:release` die Tests auf fehlende Pflichtpakete und übersprungene Fälle. `npm run test:ops` prüft die Betriebswerkzeuge. `npm run test:browser` erfordert einen aktuellen Build. `npm run rehearsal:check` umfasst beide Lastproben. Messwerte und formelle Abnahme getrennt führen.

Für den [Gerätevergleich](vergleichsmessung.md) beide Lastproben pro Gerät mit `npm run benchmark:report -- run --out probe.json` ausführen. Die Zeitgrenze der Roadmap bezieht sich auf die sichtbaren Treffer der Patientensuche im Browser. Für die vollständige Aktensuche gelten separate Messpunkte.
