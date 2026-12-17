# Weitere Prüffälle für OpenHealth

[Zur aktuellen Roadmap](roadmap-10-20.md) · Stand 16. Dezember 2026

Diese fünf Szenarien bleiben ohne eigene Versionsnummer erhalten. Die Testpraxis kann den Umzug und die Heilmittelabrechnung parallel mit passenden Partnern erproben. Die lokale KIM-Probe bereitet den Austausch mit einem zweiten System in [13.0](roadmap-10-20.md#130--kim-und-earztbrief) vor. Für die Rehabilitation und die regionale Terminvermittlung entscheiden die beteiligten Praxen nach den ersten Abnahmen über einen neuen Platz im Plan.

Alle Beispiele verwenden erfundene Daten. Die Nummern in den Tabellen zählen die Schritte des jeweiligen Prüffalls.

## Wechsel aus einem Fremdsystem

Die fiktive Physiotherapiepraxis Am Mühlbach möchte nach dem Wechsel am Wochenende alle laufenden Serien fortsetzen. Aufbauend auf der [Umzugsprobe](umzug.md) und dem [Wiederanlauf](wiederanlauf.md) prüft das Team den gesamten Praxisbestand. Bis zum letzten Abgleich arbeitet es ausschließlich im Altsystem. Dafür braucht es einen dokumentierten Testexport des bisherigen Anbieters, stabile Quellkennungen und ein getrenntes Ersatzgerät.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **1 · Bestand erfassen** | Für jede Datenart festlegen, was übernommen wird und was im lesbaren Altarchiv bleibt. | Ein unbekanntes Formular erscheint mit Quelle und zuständiger Person auf der Klärungsliste. |
| **2 · Dubletten klären** | Ähnliche Stammdaten zur manuellen Prüfung vorlegen. | Zwei Personen namens Kim Berg bleiben getrennt, während ein bestätigter Doppeleintrag derselben Person auf eine Zielakte verweist. |
| **3 · Serien übertragen** | Verordnungen, Nachweise, Räume und künftige Termine gemeinsam abgleichen. | Kims Serie zeigt drei von sechs Einheiten und eine Absage ohne Verbrauch einer Einheit. |
| **4 · Änderungen nachziehen** | Seit dem ersten Abzug nur neue, geänderte oder ausdrücklich zurückgenommene Vorgänge übernehmen. | Eine vierte Sitzung und ein verschobener Montagstermin erscheinen auch nach Wiederholung genau einmal. |
| **5 · Tagesbetrieb wechseln** | Nach dem letzten Abgleich allein OpenHealth für neue Eingaben verwenden. | Der Empfang sieht die neue Uhrzeit und die Behandlung bestätigt die fünfte Einheit. |
| **6 · Rückweg üben** | Bei Abbruch Eingaben stoppen und alle seit dem Wechsel erfassten Vorgänge mit dem Altsystem abgleichen. | Die fünfte Einheit bleibt samt Nachweis erhalten und der frühere Termin bleibt frei. |

**Zielprobe** Am Montag fällt das Testsystem nach der fünften Einheit aus. Zwei Teammitglieder prüfen den Rückweg anhand unabhängiger Bestandslisten. Im wieder führenden Altsystem lässt sich die sechste Einheit genau einmal abschließen. Die zweite Akte bleibt unverändert.

**Offen** Anbieter und Praxis müssen die Übernahme für die eingesetzte Softwareversion prüfen. Bei einer Lücke im Änderungsverlauf bleibt das Altsystem führend.

## Heilmittelabrechnung bis zum Zahlungsabgleich

Die Praxis möchte erkennen, welche Positionen einer Sammelabrechnung noch offen sind. Die [Heilmittelprüfung](heilmittel.md) liefert dafür den lokalen Ausgangspunkt. Eine Testannahmestelle und eine Abrechnungsfachkraft vereinbaren Dateifassung, Antwortmuster und fiktive Beträge für drei Positionen A, B und C. Alle Bewegungen bleiben im Testbestand.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **1 · Testpaket bilden** | Jede Position mit der freigegebenen Leistung und der Paketfassung verknüpfen. | A, B und C ergeben mit erfundenen Beträgen von 80, 45 und 25 Euro zusammen 150 Euro. |
| **2 · Eingang abgleichen** | Die technische Eingangsbestätigung getrennt von der Entscheidung über einzelne Positionen anzeigen. | Eine doppelte Quittung lässt alle drei Positionen offen. |
| **3 · Teilannahme prüfen** | Die Rückmeldung der Testannahmestelle den ursprünglichen Positionen zuordnen. | A und B werden angenommen, während C wegen eines abweichenden Leistungsdatums zur Prüfung zurückkommt. |
| **4 · Korrektur vorlegen** | Nach Belegprüfung ausschließlich die beanstandete Position mit Korrekturgrund erneut vorlegen. | Die Teststelle bestätigt C in der zweiten Fassung und eine verspätete Ablehnung der ersten bleibt im Verlauf. |
| **5 · Zahlungen zuordnen** | Simulierte Gutschriften anhand ihrer Referenzen den angenommenen Positionen zuweisen. | 125 Euro für A und B sowie 24 Euro für C lassen einen Euro offen. |
| **6 · Differenz klären** | Unklare Zahlungen getrennt halten und die Zuordnung nach Gegenprüfung dokumentieren. | Ein Euro ohne Referenz bleibt ungeklärt, bis die Teststelle den Bezug zu C bestätigt. |

**Zielprobe** Die Abrechnungsstelle spielt alle Antworten und Gutschriften erneut ein. Die Praxis kann jede der drei Leistungen bis zum Nachweis zurückverfolgen. Der offene Betrag bleibt null und die erste Fassung von C bleibt lesbar.

**Offen** Partnerprüfung und fachliche Abnahme stehen aus. Die Probe löst weder Forderungen noch Zahlungen aus.

## KIM mit simulierten Postfächern

Die Praxis möchte eine Rückfrage zu einem Therapiebericht über den Dienst Kommunikation im Medizinwesen (KIM) beantworten. Die Probe verbindet das [Partnerlabor](partnerlabor.md) mit der [Dokumentprüfung](dokumente.md). Der Partner stellt synthetische Nachrichten und erwartete Antworten für zwei simulierte Postfächer bereit. Alle Nachrichten bleiben im lokalen Testaufbau.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **1 · Eingang prüfen** | Eingehende Testnachrichten samt Herkunft und Anlagen zunächst getrennt von den Akten aufbewahren. | Zwei Lieferungen derselben Nachricht ergeben einen Eingang, während eine veränderte Anlage unter gleicher Kennung eine Rückfrage auslöst. |
| **2 · Akte zuordnen** | Mehrdeutige Zuordnungen vor der Ablage klären und Anlagen einzeln prüfen. | Der Brief zu Sam Winter bleibt bei zwei passenden Akten gesperrt, bis die Teststelle eine eindeutige Zuordnung ermöglicht. |
| **3 · Antwort vorbereiten** | Eine Antwort mit Bezug zur Ausgangsnachricht und ausdrücklich ausgewählten Anlagen entwerfen. | Ein vertraulicher Gesprächsvermerk fehlt in der Vorschau und im Testpaket. |
| **4 · Empfänger bestätigen** | Die Freigabe an Empfänger, Text und Anlagen binden. | Ein Wechsel zwischen zwei ähnlich benannten Testpostfächern macht die bisherige Freigabe ungültig. |
| **5 · Rückmeldung zuordnen** | Ausstehende Bestätigung und fachliche Antwort getrennt verfolgen. | Nach einer simulierten Unterbrechung wird die verspätete Bestätigung erkannt und kein zweiter Ausgang erzeugt. |
| **6 · Verlauf archivieren** | Eingang, Antwort, Freigabe und Anlagen mit ihren jeweiligen Zugriffsrechten lesbar erhalten. | Nach Abschalten des Testpostfachs kann die berechtigte Person den Vorgang prüfen, während dem Empfang der vertrauliche Inhalt verborgen bleibt. |

**Zielprobe** Zwei Rückfragen zu Sam Winter tragen denselben Betreff. Die Antworten treffen in umgekehrter Reihenfolge ein. Beide landen über ihren Nachrichtenbezug beim richtigen Vorgang. Eine Antwort ohne Bezug bleibt zur Klärung offen.

**Offen** Die technische und fachliche KIM-Partnerprüfung steht aus. ePA und eRezept erfordern jeweils einen eigenen Prüfweg und eine gesonderte Freigabe.

## Gemeinsame Rehabilitationsplanung

„Ich möchte beim Vereinsfrühstück wieder Gäste empfangen.“ Nach der [Übergabe aus 9.0](../ROADMAP.md#zielbild-90) plant Mira mit drei Praxen, was sie in den nächsten Wochen ausprobieren möchte. Dafür brauchen die Beteiligten eigene Testkonten, ein benanntes [Behandlungsteam](behandlungsteam.md) und getrennte Freigaben für den gemeinsamen Plan.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **1 · Eigenes Alltagsziel** | Mira beschreibt in eigenen Worten, was ihr wichtig ist und woran sie Fortschritt erkennt. | Sie übernimmt „Zwei Gäste am Eingang begrüßen“ und lässt einen zweiten Vorschlag offen. |
| **2 · Beiträge der Fachrichtungen** | Physiotherapie, Ergotherapie und Logopädie verknüpfen ihre Beiträge mit demselben Ziel und vereinbaren einen Auswertungstag. | Mira sieht den Weg zum Eingang, das Vorbereiten der Namensschilder und die Begrüßung mit jeweils eigener Ansprechperson. |
| **3 · Private Bereiche** | Mira entscheidet für jede eigene Notiz, wer sie sehen darf und wie lange. | Eine nur für die Ergotherapie bestimmte Skizze fehlt in der gemeinsamen Suche, im Ausdruck und nach Widerruf auch beim erneuten Abruf. |
| **4 · Aufgaben übertragen** | Das Team schlägt einen Wechsel der Zuständigkeit vor und hält die Annahme fest. | Lehnt die Vertretung ab, bleiben die Aufgabe und ihre Frist bei der bisherigen Ansprechperson sichtbar. |
| **5 · Ziel ändern** | Mira prüft Änderungen im Vergleich zur letzten Vereinbarung und kann einzelne Vorschläge ablehnen. | Zwei gleichzeitig bearbeitete Fassungen bleiben bis zu ihrer Entscheidung getrennt. |
| **6 · Gemeinsam auswerten** | Mira und die Beteiligten halten ihre Einschätzungen getrennt fest und vereinbaren den nächsten Schritt. | Mira pausiert einen Beitrag, während die beiden anderen mit neuem Prüftermin weiterlaufen. |

**Zielprobe** Nach zwei Frühstücken möchte Mira die Gäste am Tisch begrüßen. Sie bestätigt den neuen Treffpunkt und eine Kollegin übernimmt die Vorbereitung. Alle drei Praxen sehen dieselbe aktuelle Vereinbarung, die frühere Fassung und genau eine Zuständigkeit je offener Aufgabe. Miras private Notizen bleiben geschützt.

**Offen** Die drei Praxen müssen die Sichtbarkeit gemeinsamer und persönlicher Angaben mit Testpersonen prüfen.

## Regionale Terminvermittlung

Sam sucht einen freien Nachmittagstermin in der Nähe. Eine Mitarbeiterin hilft am Telefon. Drei erfundene Praxen stellen freiwillig einzelne Zeiten aus ihren [lokalen Kalendern](kalender.md) bereit. Die Vermittlung soll ohne zentrale Patientenakte auskommen. Jede Praxis entscheidet selbst, welche Angebote sie veröffentlicht und welche Buchung sie bestätigt.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **1 · Plätze anbieten** | Eine Praxis veröffentlicht ausgewählte Zeitfenster mit Ort, Terminart, Dauer und Ablaufzeit. | Von fünf freien Zeiten erscheinen nur die zwei ausgewählten im regionalen Verzeichnis. |
| **2 · Passende Zeiten finden** | Sam grenzt die Suche nach Ort, Tageszeit und stufenlosem Zugang ein. | Die Suche funktioniert ohne Namen, Diagnose oder Aktennummer und kennzeichnet fehlende Angaben zum Zugang. |
| **3 · Unterstützung wählen** | Sam lässt sich Angebote vorlesen und prüft, welche Kontaktdaten erst bei der Buchung an die ausgewählte Praxis gehen. | Beim Abbruch vor der Freigabe erhält keine Praxis Sams Kontaktdaten. |
| **4 · Platz reservieren** | Der Kalender der anbietenden Praxis entscheidet über konkurrierende Anfragen und vergibt eine befristete Reservierungsnummer. | Bei gleichzeitiger Anfrage per Telefon und Browser erhält genau eine Person die Reservierung, die andere sieht Alternativen. |
| **5 · Buchung bestätigen** | Sam bestätigt die Auswahl und kann bei einer unterbrochenen Verbindung den Buchungsstand erneut abrufen. | Geht die Antwort verloren, liefert ein erneuter Versuch dieselbe Bestätigung für genau einen Kalendereintrag. |
| **6 · Angebot zurückziehen** | Beim Rückzug eines Angebots bleiben offene Reservierungen bis zum angezeigten Ablauf gültig. | Ein veraltetes Suchergebnis erlaubt keine neue Reservierung und eine bestätigte Buchung bleibt bestehen. |

**Zielprobe** Sam lässt eine Reservierung verstreichen und wählt telefonisch ein anderes Angebot. Währenddessen zieht die erste Praxis ihren Platz zurück. Nach einem Verbindungsabbruch kann Sam den bestätigten Termin wiederfinden und bei Bedarf direkt absagen. Nur die ausgewählte Praxis hat die freigegebenen Kontaktdaten erhalten.

**Offen** Für die Erprobung außerhalb des Labors müssen die beteiligten Praxen Zuständigkeit, Fristen und den Umgang mit abgebrochenen Buchungen festlegen.
