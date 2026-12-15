# OpenHealth · Roadmap bis Version 20.0

**Diskussionsentwurf vom 15. Dezember 2026** · [Gesamtplan](../ROADMAP.md) · [Entwicklungsstand 1.5 Alpha](roadmap-stand.md) · [Ausgangspunkt 9.0](../ROADMAP.md#zielbild-90)

**Wer kann den nächsten Schritt eigenständig übernehmen?** Diese Frage verbindet den Einstieg aus einem Altsystem mit dem letzten Schritt, der Übergabe einer Praxis. Dazwischen stehen konkrete Aufgaben für Empfang und Behandlung, gemeinsam genutzte Dienste und ein verlässlicher Betrieb bei Ausfällen.

Die elf Hauptversionen haben jeweils sechs Zwischenstufen. So führen 9.1 bis 9.6 zu 10.0 und 19.1 bis 19.6 zu 20.0. Jede Zeile nennt ein Vorhaben und einen Prüffall. Die Zielprobe am Ende eines Abschnitts verbindet die sechs Schritte. Alle beschriebenen Erfolge und Fehler sind **erwartete Ergebnisse mit erfundenen Daten**. Die Versionsnummern enthalten keine Termin- oder Freigabezusage.

**Was in Deutschland früher beginnen kann.** Sobald Testexporte oder geeignete Partner verfügbar sind, können die Arbeiten für 11.0 bis 13.0 parallel zur ersten Physiotherapieprobe beginnen. Zugänglichkeit, Schutz der Daten, Wiederanlauf und Ausstieg gehören in jede Version. Die späteren Zielproben vertiefen diese Aufgaben. Die [Kriterien für die erste Praxisfreigabe](abschlusspruefung.md) bleiben bestehen.

**Gemeinsame technische Grundlage.** Der [Kern](../ROADMAP.md#was-im-kern-bleibt) bleibt lokal und ohne Cloud nutzbar. Neue Fachabläufe sollen sich als eigene Module über die [dokumentierte API](../server/README.md) anschließen lassen. Änderungen am Kern brauchen einen begründeten, wiederverwendbaren Anwendungsfall. Für jeden Wechsel werden Datenübernahme, Rechteentzug, Lesbarkeit alter Einträge und der Rückweg mitgeprüft.

| Stufen | Ziel der Hauptversion | Beteiligte und Voraussetzungen |
| --- | --- | --- |
| 9.1 bis 9.6 | [10.0 · Unabhängige Landesmodule](#100--unabhängige-landesmodule) | Fachteam für das zweite Landesprofil und zusätzliche Paketbetreuung |
| 10.1 bis 10.6 | [11.0 · Wechsel aus einem Fremdsystem](#110--wechsel-aus-einem-fremdsystem) | Testexport und Rückweg mit dem Altanbieter |
| 11.1 bis 11.6 | [12.0 · Heilmittelabrechnung bis zum Zahlungsabgleich](#120--heilmittelabrechnung-bis-zum-zahlungsabgleich) | Testannahmestelle und Abrechnungsfachkraft |
| 12.1 bis 12.6 | [13.0 · KIM mit simulierten Postfächern](#130--kim-mit-simulierten-postfächern) | Synthetische Nachrichten und unabhängige Partnerprüfung |
| 13.1 bis 13.6 | [14.0 · Gemeinsame Rehabilitationsplanung](#140--gemeinsame-rehabilitationsplanung) | Fachpersonen aus Physiotherapie, Ergotherapie und Logopädie |
| 14.1 bis 14.6 | [15.0 · Regionale Terminvermittlung](#150--regionale-terminvermittlung) | Praxen mit freiwillig freigegebenen Terminangeboten |
| 15.1 bis 15.6 | [16.0 · Zugängliche und mehrsprachige Bedienung](#160--zugängliche-und-mehrsprachige-bedienung) | Nutzende mit eigener assistiver Technik und geprüfte Übersetzungen |
| 16.1 bis 16.6 | [17.0 · Standorte ohne Verbindung](#170--standorte-ohne-verbindung) | Zweite Testinstallation und vereinbartes Ersatzverfahren |
| 17.1 bis 17.6 | [18.0 · Kontrollierter Modellwechsel](#180--kontrollierter-modellwechsel) | Lokale Zielhardware und geprüfte Referenzfälle |
| 18.1 bis 18.6 | [19.0 · Gemeinsame Qualitätsverbesserung](#190--gemeinsame-qualitätsverbesserung) | Gleiche Messregeln und getrennte Freigaben |
| 19.1 bis 19.6 | [20.0 · Praxisnachfolge und Langzeitarchiv](#200--praxisnachfolge-und-langzeitarchiv) | Nachfolgeteam und unabhängige Archivstelle |

## 10.0 · Unabhängige Landesmodule

Eine Praxis in Deutschland und ein zweites Team mit einem fiktiven Landesprofil bearbeiten denselben erfundenen Physiotherapiefall. Die Sprachwahl aus 8.6 bildet die Oberfläche. Das Landesmodul liefert getrennt davon die örtlichen Formate und Geschäftsregeln. Voraussetzung sind die [Modulwerkstatt](sdk-werkstatt.md), ein dokumentierter Vertrag für Erweiterungen und zwei unabhängige Betreuungsteams.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **9.1 · Zuständigkeiten** | Für eine gemeinsam gepflegte Funktion festhalten, was der Kern, das Fachmodul und das Landesmodul verantworten. | Die Teams ordnen Termin, Leistungsbeleg und regionale Kennung anhand einer veröffentlichten Beispieltabelle eindeutig zu. |
| **9.2 · Regionale Angaben** | Bezeichnungen, Adressformen, Zeitzone und Anzeigeformate je Profil austauschbar machen. | Beim Sprachwechsel bleiben Zeitpunkt, Zahlenwert und ausgewähltes Landesprofil unverändert. |
| **9.3 · Regeln mit Gültigkeit** | Eine Regel mit Herkunft, Fassung, Geltungszeitraum und Prüffällen ausliefern. | Zwei Leistungen vor und nach einem fiktiven Stichtag verwenden jeweils die richtige Fassung, auch nach einem Update. |
| **9.4 · Unabhängige Entwicklung** | Das zweite Team erstellt aus der veröffentlichten Schnittstelle ein eigenes Landesmodul ohne Zugriff auf die erste Installation. | Das Modul besteht die [SDK-Prüfung](sdk.md) und verändert weder Kerncode noch das deutsche Profil. |
| **9.5 · Unabhängiger Paketbau** | Zwei Stellen erzeugen aus derselben veröffentlichten Quelle und festgelegten Abhängigkeiten jeweils ein Offline-Paket. | Die Inhaltsprüfsummen der reproduzierbaren Bestandteile stimmen überein und abweichende Bestandteile sind vor der Freigabe erklärt. |
| **9.6 · Pflegewechsel** | Die Zuständigkeit für ein Landesmodul samt Tests, Meldeweg und angekündigter Pflegefrist übergeben. | Das zweite Team liefert eine Korrektur aus, die Praxis prüft den Wechsel und kann die vorige Fassung wiederherstellen. |

**Zielprobe 10.0** Beide Teams planen sechs Einheiten, ersetzen einen Termin und erzeugen je einen lokalen Testbeleg. Der gemeinsame Kern zählt in beiden Fällen sechs bestätigte Sitzungen. Die Belege unterscheiden sich genau in den vorher dokumentierten Feldern. Die Teams tauschen ihre Prüfergebnisse aus und wiederholen die Probe offline.

**Offen** Das zweite Landesprofil ist erfunden. Für ein reales Land braucht es ein örtliches Fachteam, eine eigene Prüfung der vorgesehenen Verfahren und eine verbindliche [Wartungszusage](wartung.md).

## 11.0 · Wechsel aus einem Fremdsystem

Die fiktive Physiotherapiepraxis Am Mühlbach möchte nach dem Wechsel am Wochenende alle laufenden Serien fortsetzen. Aufbauend auf der [Umzugsprobe](umzug.md) und dem [Wiederanlauf](wiederanlauf.md) prüft das Team den gesamten Praxisbestand. Bis zum letzten Abgleich arbeitet es ausschließlich im Altsystem. Dafür braucht es einen dokumentierten Testexport des bisherigen Anbieters, stabile Quellkennungen und ein getrenntes Ersatzgerät.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **10.1 · Bestand erfassen** | Für jede Datenart festlegen, was übernommen wird und was im lesbaren Altarchiv bleibt. | Ein unbekanntes Formular erscheint mit Quelle und zuständiger Person auf der Klärungsliste. |
| **10.2 · Dubletten klären** | Ähnliche Stammdaten zur manuellen Prüfung vorlegen. | Zwei Personen namens Kim Berg bleiben getrennt, während ein bestätigter Doppeleintrag derselben Person auf eine Zielakte verweist. |
| **10.3 · Serien übertragen** | Verordnungen, Nachweise, Räume und künftige Termine gemeinsam abgleichen. | Kims Serie zeigt drei von sechs Einheiten und eine Absage ohne Verbrauch einer Einheit. |
| **10.4 · Änderungen nachziehen** | Seit dem ersten Abzug nur neue, geänderte oder ausdrücklich zurückgenommene Vorgänge übernehmen. | Eine vierte Sitzung und ein verschobener Montagstermin erscheinen auch nach Wiederholung genau einmal. |
| **10.5 · Tagesbetrieb wechseln** | Nach dem letzten Abgleich allein OpenHealth für neue Eingaben verwenden. | Der Empfang sieht die neue Uhrzeit und die Behandlung bestätigt die fünfte Einheit. |
| **10.6 · Rückweg üben** | Bei Abbruch Eingaben stoppen und alle seit dem Wechsel erfassten Vorgänge mit dem Altsystem abgleichen. | Die fünfte Einheit bleibt samt Nachweis erhalten und der frühere Termin bleibt frei. |

**Zielprobe 11.0** Am Montag fällt das Testsystem nach der fünften Einheit aus. Zwei Teammitglieder prüfen den Rückweg anhand unabhängiger Bestandslisten. Im wieder führenden Altsystem lässt sich die sechste Einheit genau einmal abschließen. Die zweite Akte bleibt unverändert.

**Offen** Anbieter und Praxis müssen die Übernahme für die eingesetzte Softwareversion prüfen. Bei einer Lücke im Änderungsverlauf bleibt das Altsystem führend.

## 12.0 · Heilmittelabrechnung bis zum Zahlungsabgleich

Die Praxis möchte erkennen, welche Positionen einer Sammelabrechnung noch offen sind. Die [Heilmittelprüfung](heilmittel.md) liefert dafür den lokalen Ausgangspunkt. Eine Testannahmestelle und eine Abrechnungsfachkraft vereinbaren Dateifassung, Antwortmuster und fiktive Beträge für drei Positionen A, B und C. Alle Bewegungen bleiben im Testbestand.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **11.1 · Testpaket bilden** | Jede Position mit der freigegebenen Leistung und der Paketfassung verknüpfen. | A, B und C ergeben mit erfundenen Beträgen von 80, 45 und 25 Euro zusammen 150 Euro. |
| **11.2 · Eingang abgleichen** | Die technische Eingangsbestätigung getrennt von der Entscheidung über einzelne Positionen anzeigen. | Eine doppelte Quittung lässt alle drei Positionen offen. |
| **11.3 · Teilannahme prüfen** | Die Rückmeldung der Testannahmestelle den ursprünglichen Positionen zuordnen. | A und B werden angenommen, während C wegen eines abweichenden Leistungsdatums zur Prüfung zurückkommt. |
| **11.4 · Korrektur vorlegen** | Nach Belegprüfung ausschließlich die beanstandete Position mit Korrekturgrund erneut vorlegen. | Die Teststelle bestätigt C in der zweiten Fassung und eine verspätete Ablehnung der ersten bleibt im Verlauf. |
| **11.5 · Zahlungen zuordnen** | Simulierte Gutschriften anhand ihrer Referenzen den angenommenen Positionen zuweisen. | 125 Euro für A und B sowie 24 Euro für C lassen einen Euro offen. |
| **11.6 · Differenz klären** | Unklare Zahlungen getrennt halten und die Zuordnung nach Gegenprüfung dokumentieren. | Ein Euro ohne Referenz bleibt ungeklärt, bis die Teststelle den Bezug zu C bestätigt. |

**Zielprobe 12.0** Die Abrechnungsstelle spielt alle Antworten und Gutschriften erneut ein. Die Praxis kann jede der drei Leistungen bis zum Nachweis zurückverfolgen. Der offene Betrag bleibt null und die erste Fassung von C bleibt lesbar.

**Offen** Partnerprüfung und fachliche Abnahme stehen aus. Die Probe löst weder Forderungen noch Zahlungen aus.

## 13.0 · KIM mit simulierten Postfächern

Die Praxis möchte eine Rückfrage zu einem Therapiebericht über den Dienst Kommunikation im Medizinwesen (KIM) beantworten. Die Probe verbindet das [Partnerlabor](partnerlabor.md) mit der [Dokumentprüfung](dokumente.md). Der Partner stellt synthetische Nachrichten und erwartete Antworten für zwei simulierte Postfächer bereit. Alle Nachrichten bleiben im lokalen Testaufbau.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **12.1 · Eingang prüfen** | Eingehende Testnachrichten samt Herkunft und Anlagen zunächst getrennt von den Akten aufbewahren. | Zwei Lieferungen derselben Nachricht ergeben einen Eingang, während eine veränderte Anlage unter gleicher Kennung eine Rückfrage auslöst. |
| **12.2 · Akte zuordnen** | Mehrdeutige Zuordnungen vor der Ablage klären und Anlagen einzeln prüfen. | Der Brief zu Sam Winter bleibt bei zwei passenden Akten gesperrt, bis die Teststelle eine eindeutige Zuordnung ermöglicht. |
| **12.3 · Antwort vorbereiten** | Eine Antwort mit Bezug zur Ausgangsnachricht und ausdrücklich ausgewählten Anlagen entwerfen. | Ein vertraulicher Gesprächsvermerk fehlt in der Vorschau und im Testpaket. |
| **12.4 · Empfänger bestätigen** | Die Freigabe an Empfänger, Text und Anlagen binden. | Ein Wechsel zwischen zwei ähnlich benannten Testpostfächern macht die bisherige Freigabe ungültig. |
| **12.5 · Rückmeldung zuordnen** | Ausstehende Bestätigung und fachliche Antwort getrennt verfolgen. | Nach einer simulierten Unterbrechung wird die verspätete Bestätigung erkannt und kein zweiter Ausgang erzeugt. |
| **12.6 · Verlauf archivieren** | Eingang, Antwort, Freigabe und Anlagen mit ihren jeweiligen Zugriffsrechten lesbar erhalten. | Nach Abschalten des Testpostfachs kann die berechtigte Person den Vorgang prüfen, während dem Empfang der vertrauliche Inhalt verborgen bleibt. |

**Zielprobe 13.0** Zwei Rückfragen zu Sam Winter tragen denselben Betreff. Die Antworten treffen in umgekehrter Reihenfolge ein. Beide landen über ihren Nachrichtenbezug beim richtigen Vorgang. Eine Antwort ohne Bezug bleibt zur Klärung offen.

**Offen** Die technische und fachliche KIM-Partnerprüfung steht aus. ePA und eRezept erfordern jeweils einen eigenen Prüfweg und eine gesonderte Freigabe.

## 14.0 · Gemeinsame Rehabilitationsplanung

„Ich möchte beim Vereinsfrühstück wieder Gäste empfangen.“ Nach der [Übergabe aus 9.0](../ROADMAP.md#zielbild-90) plant Mira mit drei Praxen, was sie in den nächsten Wochen ausprobieren möchte. Dafür brauchen die Beteiligten eigene Testkonten, ein benanntes [Behandlungsteam](behandlungsteam.md) und getrennte Freigaben für den gemeinsamen Plan.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **13.1 · Eigenes Alltagsziel** | Mira beschreibt in eigenen Worten, was ihr wichtig ist und woran sie Fortschritt erkennt. | Sie übernimmt „Zwei Gäste am Eingang begrüßen“ und lässt einen zweiten Vorschlag offen. |
| **13.2 · Beiträge der Fachrichtungen** | Physiotherapie, Ergotherapie und Logopädie verknüpfen ihre Beiträge mit demselben Ziel und vereinbaren einen Auswertungstag. | Mira sieht den Weg zum Eingang, das Vorbereiten der Namensschilder und die Begrüßung mit jeweils eigener Ansprechperson. |
| **13.3 · Private Bereiche** | Mira entscheidet für jede eigene Notiz, wer sie sehen darf und wie lange. | Eine nur für die Ergotherapie bestimmte Skizze fehlt in der gemeinsamen Suche, im Ausdruck und nach Widerruf auch beim erneuten Abruf. |
| **13.4 · Aufgaben übertragen** | Das Team schlägt einen Wechsel der Zuständigkeit vor und hält die Annahme fest. | Lehnt die Vertretung ab, bleiben die Aufgabe und ihre Frist bei der bisherigen Ansprechperson sichtbar. |
| **13.5 · Ziel ändern** | Mira prüft Änderungen im Vergleich zur letzten Vereinbarung und kann einzelne Vorschläge ablehnen. | Zwei gleichzeitig bearbeitete Fassungen bleiben bis zu ihrer Entscheidung getrennt. |
| **13.6 · Gemeinsam auswerten** | Mira und die Beteiligten halten ihre Einschätzungen getrennt fest und vereinbaren den nächsten Schritt. | Mira pausiert einen Beitrag, während die beiden anderen mit neuem Prüftermin weiterlaufen. |

**Zielprobe 14.0** Nach zwei Frühstücken möchte Mira die Gäste am Tisch begrüßen. Sie bestätigt den neuen Treffpunkt und eine Kollegin übernimmt die Vorbereitung. Alle drei Praxen sehen dieselbe aktuelle Vereinbarung, die frühere Fassung und genau eine Zuständigkeit je offener Aufgabe. Miras private Notizen bleiben geschützt.

**Offen** Die drei Praxen müssen die Sichtbarkeit gemeinsamer und persönlicher Angaben mit Testpersonen prüfen.

## 15.0 · Regionale Terminvermittlung

Sam sucht einen freien Nachmittagstermin in der Nähe. Eine Mitarbeiterin hilft am Telefon. Drei erfundene Praxen stellen freiwillig einzelne Zeiten aus ihren [lokalen Kalendern](kalender.md) bereit. Die Vermittlung soll ohne zentrale Patientenakte auskommen. Jede Praxis entscheidet selbst, welche Angebote sie veröffentlicht und welche Buchung sie bestätigt.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **14.1 · Plätze anbieten** | Eine Praxis veröffentlicht ausgewählte Zeitfenster mit Ort, Terminart, Dauer und Ablaufzeit. | Von fünf freien Zeiten erscheinen nur die zwei ausgewählten im regionalen Verzeichnis. |
| **14.2 · Passende Zeiten finden** | Sam grenzt die Suche nach Ort, Tageszeit und stufenlosem Zugang ein. | Die Suche funktioniert ohne Namen, Diagnose oder Aktennummer und kennzeichnet fehlende Angaben zum Zugang. |
| **14.3 · Unterstützung wählen** | Sam lässt sich Angebote vorlesen und prüft, welche Kontaktdaten erst bei der Buchung an die ausgewählte Praxis gehen. | Beim Abbruch vor der Freigabe erhält keine Praxis Sams Kontaktdaten. |
| **14.4 · Platz reservieren** | Der Kalender der anbietenden Praxis entscheidet über konkurrierende Anfragen und vergibt eine befristete Reservierungsnummer. | Bei gleichzeitiger Anfrage per Telefon und Browser erhält genau eine Person die Reservierung, die andere sieht Alternativen. |
| **14.5 · Buchung bestätigen** | Sam bestätigt die Auswahl und kann bei einer unterbrochenen Verbindung den Buchungsstand erneut abrufen. | Geht die Antwort verloren, liefert ein erneuter Versuch dieselbe Bestätigung für genau einen Kalendereintrag. |
| **14.6 · Angebot zurückziehen** | Beim Rückzug eines Angebots bleiben offene Reservierungen bis zum angezeigten Ablauf gültig. | Ein veraltetes Suchergebnis erlaubt keine neue Reservierung und eine bestätigte Buchung bleibt bestehen. |

**Zielprobe 15.0** Sam lässt eine Reservierung verstreichen und wählt telefonisch ein anderes Angebot. Währenddessen zieht die erste Praxis ihren Platz zurück. Nach einem Verbindungsabbruch kann Sam den bestätigten Termin wiederfinden und bei Bedarf direkt absagen. Nur die ausgewählte Praxis hat die freigegebenen Kontaktdaten erhalten.

**Offen** Für die Erprobung außerhalb des Labors müssen die beteiligten Praxen Zuständigkeit, Fristen und den Umgang mit abgebrochenen Buchungen festlegen.

## 16.0 · Zugängliche und mehrsprachige Bedienung

Ada nutzt eine Braillezeile am Empfang. Nuri wählt beim Buchen türkische Hinweise und bedient sein Kommunikationsgerät mit einem Taster. Aufbauend auf der [Tastaturprobe](tastatur.md) und der [Sprachwahl aus 8.6](../ROADMAP.md#vorschlag-ab-81) sollen beide ihre Entscheidungen selbst prüfen, korrigieren und bestätigen können.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **15.1 · Kernwege festlegen** | Nutzende beschreiben die Schritte von Anmeldung, Suche, Termin, Akte, Dokumentation, Aufgaben, Freigabe, Abrechnung und Abmeldung einschließlich Fehlerbehebung. | Für jeden Weg gibt es eine Testaufgabe mit erkennbarem Ergebnis, Abbruch und Wiederaufnahme. |
| **15.2 · Assistive Technik** | Beschriftungen, Fokus und Statusmeldungen für Tastatur, Screenreader und Braillezeile auf allen Kernwegen prüfen. | Ada erkennt eine Terminüberschneidung, findet das betroffene Feld und liest die Bestätigung nach der Korrektur auf der Braillezeile. |
| **15.3 · Vergrößerung und Kontrast** | Oberflächen bei starker Vergrößerung, veränderten Schriftabständen und eigenen Kontrasteinstellungen erproben. | Bei vierfacher Vergrößerung bleiben Warnung, Name und Bestätigung erreichbar und die Warnung ist auch ohne Farbe eindeutig. |
| **15.4 · Mehrsprachige Abläufe** | Eingaben, Fehlermeldungen, Rückfragen und Bestätigungen in der gewählten Sprache anbieten und Originaltexte erkennbar halten. | Beim Sprachwechsel mitten in einer Buchung bleiben Eingaben und Uhrzeit erhalten und eine fehlende Übersetzung ist markiert. |
| **15.5 · Unterstützte Kommunikation** | Nuri kann mit Symbolen und schrittweiser Auswahl per Taster zustimmen, ablehnen oder um eine Erklärung bitten. | Eine Begleitperson bereitet die Auswahl vor und Nuri korrigiert sie vor der eigenen Bestätigung. |
| **15.6 · Selbstständig prüfen** | Nutzende führen die vereinbarten Aufgaben mit ihren eigenen Hilfsmitteln durch und bewerten behobene Hindernisse erneut. | Das Protokoll unterscheidet selbstständige Durchführung, gewünschte Unterstützung und unbeabsichtigte Hürden je Aufgabe. |

**Zielprobe 16.0** Nuri korrigiert einen Terminvorschlag und prüft die Bestätigung in seiner Sprache. Ada findet denselben Termin an der Braillezeile. Beide können den Vorgang ohne Anleitung wiederholen. Für jeden weiteren Kernweg dokumentieren die beteiligten Nutzenden selbst, was gelingt und welche Hindernisse offenbleiben.

**Offen** Prüfungen mit Nutzenden, ihren Geräten und fachlich gegengelesenen Sprachfassungen stehen aus.

## 17.0 · Standorte ohne Verbindung

In der [Standortprobe für 3.0](standortprobe.md) arbeiten Nord und Süd am selben Server. Bei einer Leitungsstörung soll Süd auf einem eigenen Rechner Ankünfte und Entwürfe festhalten können. Vorab legt die Praxis fest, welche Termine lokal verfügbar sind, wann [Vertretungsrechte](vertretung.md) enden und wann das [Papierverfahren](ausfallprotokoll.md) beginnt.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **16.1 · Tagesbestand auswählen** | Süd erhält nur die für den Dienst zugewiesenen Fälle und Felder. | Von zwei gleichnamigen Testpersonen erscheint nur die freigegebene Maja Testfall. |
| **16.2 · Unterbrechung anzeigen** | Beide Arbeitsplätze in Süd zeigen den letzten gemeinsamen Stand und die lokal erlaubten Aktionen. | Der Empfang kann eine Ankunft vermerken, aber keinen Raum in Nord verbindlich buchen. |
| **16.3 · Änderungen sichern** | Jede Eingabe erhält eine Kennung, den Ausgangsstand und das bearbeitende Konto. | Nach einem Neustart bleibt ein gespeicherter Entwurf der richtigen Serie zugeordnet. |
| **16.4 · Zugriff befristen** | Bei abgelaufener Freigabe oder unklarer Uhrzeit sperrt Süd den lokalen Zugriff. | Auch ein bereits geöffnetes Formular der Vertretung wird gesperrt. |
| **16.5 · Rechte abgleichen** | Nach Rückkehr der Verbindung prüft der Server zuerst Kontosperren und geänderte Zuständigkeiten. | Ein zwischenzeitlich entzogener Zugriff verhindert die automatische Übernahme des Entwurfs. |
| **16.6 · Konflikte klären** | Das zuständige Team vergleicht widersprüchliche Änderungen und dokumentiert seine Entscheidung. | Eine erneut übermittelte Ankunft erzeugt keinen zweiten Vorgang. |

**Zielprobe 17.0** Süd erfasst Majas Ankunft und die Vertretung legt eine Notiz an. Nord verschiebt denselben Termin und sperrt die Vertretung vorzeitig. Süd erfährt davon erst nach Wiederverbindung. Bis dahin begrenzt die lokale Frist den Zugriff. Beim Abgleich sieht der Empfang beide Terminangaben. Der Entwurf bleibt gesperrt, bis eine berechtigte Person ihn geprüft hat. Nach einer wiederholten Übertragung gibt es genau eine bestätigte Terminentscheidung. Majas Kontrollserie bleibt unverändert.

**Offen** Für jede Zweigstelle sind der zulässige Offline-Zeitraum, die gespeicherten Angaben und die Grenzen beim Entzug von Rechten während der Trennung vorab zu vereinbaren.

## 18.0 · Kontrollierter Modellwechsel

Zwei Praxen möchten denselben lokalen Schreibdienst mit einem anderen Modell erproben. Sie tauschen das Modellpaket und synthetische Referenzfälle aus. Aufbauend auf der [Modellprobe](modellprobe.md) braucht jede Praxis eigene Prüfkriterien, einen begrenzten Testarbeitsplatz und einen Rückweg zur bisherigen [lokalen Schreibassistenz](ai.md).

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **17.1 · Paket beschreiben** | Die Paketbeschreibung nennt Modellfassung, Laufzeit, Anweisungen und Prüfsummen. | Die zweite Praxis erkennt eine abweichende Anweisung vor dem ersten Start. |
| **17.2 · Referenzfälle teilen** | Beide Teams vereinbaren erwartete Aussagen, zulässige Varianten und Fehler, die den Wechsel stoppen. | „Keine Absage“ muss auch bei Nebengeräuschen eindeutig erhalten bleiben. |
| **17.3 · Fassungen vergleichen** | Beide Modelle bearbeiten dieselben Eingaben auf dem vorgesehenen Praxisrechner. | Die Vorschau stellt Original, Entwürfe, Laufzeit und Speicherbedarf gegenüber. |
| **17.4 · Einsatz begrenzen** | Nach manueller Prüfung schaltet die Leitung die neue Fassung für eine Aufgabe an einem Arbeitsplatz frei. | Jede Übernahme erfordert eine Bestätigung, während der zweite Arbeitsplatz die bisherige Fassung nutzt. |
| **17.5 · Fehler aufarbeiten** | Das Team findet betroffene Entwürfe anhand der Modellfassung und prüft bereits übernommene Passagen am Original. | Eine erfundene Uhrzeit wird nachvollziehbar berichtigt und als synthetischer Prüffall ergänzt. |
| **17.6 · Wechsel zurücknehmen** | Die Praxis kann das neue Modell abschalten und die vorherige geprüfte Kombination wiederherstellen. | Fehlt die passende Laufzeit, bleibt die manuelle Bearbeitung verfügbar. |

**Zielprobe 18.0** Im begrenzten Versuch ergänzt das neue Modell zu „Zeit unklar“ eine Uhrzeit. Die prüfende Person lehnt den Vorschlag ab und stoppt die weitere Verwendung. Nach dem Rückwechsel bleiben Entwürfe ihrer ursprünglichen Fassung zugeordnet. Beide Praxen prüfen die korrigierte Version mit den ergänzten Testfällen. Jede entscheidet anschließend selbst über eine erneute Freigabe.

**Offen** Prüfkriterien und zulässige Verwendung sind je Modellfassung und Aufgabe mit den beteiligten Praxen zu bestätigen.

## 19.0 · Gemeinsame Qualitätsverbesserung

Die lokale Auswertung aus [Stufe 4.5](../ROADMAP.md#vorschlag-ab-41) untersucht neu besetzte Terminlücken. Zwei Praxen wollen nun gemeinsam erproben, ob eine feste [Übergabe am Empfang](arbeitsbereich.md) die erste Reaktion auf Absagen beschleunigt. Dafür vereinbaren sie dieselbe Auswertung von [Kalender und Warteliste](kalender.md) sowie zwei vergleichbare Beobachtungszeiträume.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **18.1 · Messfrage festlegen** | Für Absagen zwei bis 24 Stunden vor Beginn zählt ein dokumentierter Nachbesetzungsversuch innerhalb einer Stunde. | Ein Versuch nach genau 60 Minuten zählt, einer nach 61 Minuten nicht. |
| **18.2 · Lokal nachrechnen** | Jede Praxis zählt passende Absagen, rechtzeitige Versuche und unklare Fälle auf ihrem eigenen Server. | Ein doppelter Absageeintrag zählt einmal, ein fehlender Zeitstempel erscheint separat. |
| **18.3 · Freigabe prüfen** | Nur nach freiwilliger Bestätigung durch die jeweilige Leitung verlassen ausgewählte Summen die Praxis. | Kleine Gruppen und daraus ableitbare Restwerte bleiben gemäß vereinbarter Grenze gesperrt. |
| **18.4 · Ergebnisse bündeln** | Die beteiligten Teams addieren ausschließlich freigegebene Zähler und Nenner derselben Auswertungsfassung. | Ein korrigierter Beitrag ersetzt den früheren Wert derselben Praxis im selben Zeitraum. |
| **18.5 · Ablauf verändern** | Beide Teams benennen je Schicht eine zuständige Person für die Übergabe offener Rückrufe. | Beim Schichtwechsel bleibt eine ungeklärte Absage genau einmal zugeordnet. |
| **18.6 · Erneut messen** | Die Praxen wiederholen die Auswertung und entscheiden erneut über die Freigabe. | Eine geänderte Absagefrist verhindert den direkten Vergleich. |

**Zielprobe 19.0** Nord und West melden zunächst 50 rechtzeitige Versuche bei 100 Absagen und 30 bei 50 Absagen. Nach der Umstellung ergeben die Testfälle 60 von 100 und 35 von 50. Die gemeinsame Ansicht zeigt 80 von 150 und 95 von 150, ohne Namen, Einzeltermine oder Notizen. Die Teams besprechen auch fehlende Angaben und Schichtbesetzung, bevor sie über die Fortführung entscheiden.

**Offen** Die Zahlen beschreiben einen erfundenen Testfall. Unterschiede bei Besetzung, Öffnungszeiten und fehlenden Angaben sind vor einer Bewertung gesondert zu prüfen.

## 20.0 · Praxisnachfolge und Langzeitarchiv

Eine Praxis beendet ihren Betrieb. Ein Teil der erfundenen Fälle wird an eine Nachfolgepraxis übergeben, der übrige Bestand geht in ein getrenntes Archiv. Die bisherige Installation wird im letzten Schritt abgeschaltet. Für den Versuch werden die [Aktenkopie](aktenkopie.md), die [Umzugsprobe](umzug.md) und der [vollständige Ausstieg](ausstieg.md) getrennt eingesetzt.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **19.1 · Bestandsverzeichnis** | Akten, offene Vorgänge, Dokumentversionen, Archivmodule und persönliche Entwürfe mit ihrem jeweiligen Bearbeitungsstand erfassen. | Bei 100 Testakten werden drei offene Aufgaben und ein unfertiger privater Entwurf getrennt ausgewiesen. |
| **19.2 · Übergabeentscheidungen** | Je Akte Ziel, freigegebenen Umfang, verantwortliche Person und ungeklärte Punkte festhalten. | 60 Akten sind zur Übergabe vorgesehen, 35 bleiben nur im Archiv und fünf sind vorerst ungeklärt. |
| **19.3 · Stichtag** | Die genehmigte Auswahl auf einem Testziel einlesen und danach alle Änderungen bis zum vereinbarten Zeitpunkt abgleichen. | Ein später Nachtrag wird einmal übernommen, der private Entwurf fehlt im Übergabepaket und eine zurückgezogene Freigabe stoppt die betroffene Ausgabe. |
| **19.4 · Unabhängige Lesbarkeit** | Archivdaten mit Quellen, Feldbedeutungen und einem separat nutzbaren Lesewerkzeug verwahren. | Ein fremdes Team öffnet eine ältere Akte mit stillgelegtem Modul, Originalanlage und Berichtigung ohne laufende OpenHealth-Installation. |
| **19.5 · Archivpflege** | Verwahrstellen, Prüfintervalle und den Wechsel von Speichermedium, Schlüsseln und Dateiformat erproben. | Eine absichtlich beschädigte Kopie fällt beim Abgleich auf und die zweite geprüfte Kopie liefert die ursprünglichen Inhalte. |
| **19.6 · Abschluss und Auskunft** | Nach geklärter Zuständigkeit den bisherigen Zugang beenden und eine spätere Anfrage mit der Archivstelle durchspielen. | Bei namensgleichen Personen erhält eine berechtigte Testperson genau die geprüfte Einzelkopie, ohne Einblick in andere Akten oder das Gesamtarchiv. |

**Zielprobe 20.0** Die fünf ungeklärten Fälle verbleiben nach dokumentierter Entscheidung im Archiv. Damit sind 60 Akten an das neue System übergeben und 40 ausschließlich archiviert. Eine unabhängige Stelle gleicht die 100 Entscheidungen, die übernommenen Daten und alle offenen Aufgaben ab. Nach Abschaltung des Testservers spielt sie eine spätere Auskunft und die Wiederherstellung auf einem neuen Gerät durch. Bei einer Abweichung bleibt die alte Testinstallation bis zur Klärung wiederanlaufbar.

**Offen** Die Zahlen gehören zum Testfall. Zuständigkeit, Befugnisse, Verwahrung, Aufbewahrung und Löschung müssen für den tatsächlichen Standort geklärt werden. Eine simulierte Alterung belegt keine jahrzehntelange Lesbarkeit.
