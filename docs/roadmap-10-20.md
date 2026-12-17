# OpenHealth · Roadmap bis Version 20.0

**Diskussionsentwurf vom 16. Dezember 2026** · [Gesamtplan](../ROADMAP.md) · [Entwicklungsstand 10.0 Alpha](roadmap-stand.md) · [Ausgangspunkt 9.0](../ROADMAP.md#zielbild-90)

**Welche Lücken behindern eine Psychotherapiepraxis im Alltag?** Im [Produktvergleich](../website/content/comparison.ts) stehen OpenHealth, Elefant, EPIKUR e-therapie, psyprax und RED medical nebeneinander. Die [Quellen der Anbieter](../website/app/vergleich/page.tsx) beschreiben unterschiedliche Tarife. Eine fehlende Angabe bleibt eine offene Frage. Die Reihenfolge richtet sich nach den Folgen für den Praxisbetrieb und den fachlichen Abhängigkeiten.

Die Schritte **9.1 bis 9.6** lassen sich in der [Landesprobe für 10.0 Alpha](landesmodule.md) mit erfundenen Daten testen. Das [Prüfprotokoll](roadmap-stand.md#prüfprotokoll-für-100-alpha) dokumentiert die Ergebnisse und die noch ausstehende unabhängige Prüfung.

**Die 60 Schritte ab 10.1 sind Vorschläge.** Die ersten 30 konzentrieren sich auf die Lücken im Vergleich. Ohne korrekt zugeordnete Leistungen kann die Praxis keine verlässliche Rechnung prüfen. Deshalb bauen Privat- und KV-Abrechnung auf derselben bestätigten Sitzung auf. KIM folgt mit einem zweiten Testsystem. Video und KI bleiben optionale Ergänzungen. Eine Erprobung mit synthetischen Daten belegt keine Einsatzfreigabe. Liefertermine sind offen.

**Parallel ab 10.1.** Für die KV-Abrechnung, KIM und Video frühzeitig Teststellen gewinnen und die Prüfwege festhalten. Solange Zugänge fehlen, kann das Team lokal Fehlerfälle nachstellen. Die jeweilige Partnerprüfung bleibt dabei offen. Der [erste Physiotherapie-Pilot](abschlusspruefung.md) behält seine eigenen Kriterien. [Umzug, Heilmittelabrechnung und drei weitere Prüffälle](roadmap-weitere-prueffaelle.md) bleiben separat erhalten.

**Prüfgrundlagen für Deutschland.** Die Fachverantwortlichen prüfen die zu ihrem Verfahren passenden Fassungen der [PTV-Hinweise](https://www.kbv.de/praxis/patientenversorgung/psychotherapie/faq-psychotherapie), der [PVS-Vorgaben](https://www.kbv.de/praxis/digitalisierung/praxisverwaltungssystem), der [gematik-Unterlagen für Primärsysteme](https://fachportal.gematik.de/zielgruppen/primaersystemhersteller) und der [KBV-Hinweise zur Videosprechstunde](https://www.kbv.de/praxis/digitalisierung/anwendungen/videosprechstunde). Sie dokumentieren Version, Prüfumfang, offene Punkte und die Entscheidung für jedes Verfahren getrennt.

**Gemeinsame technische Grundlage.** Der [Kern](../ROADMAP.md#was-im-kern-bleibt) bleibt lokal und ohne Cloud nutzbar. Neue Fachabläufe sollen sich als eigene Module über die [dokumentierte API](../server/README.md) anschließen lassen. Änderungen am Kern brauchen einen begründeten, wiederverwendbaren Anwendungsfall. Für jeden Wechsel werden Datenübernahme, Rechteentzug, Lesbarkeit alter Einträge und der Rückweg mitgeprüft.

| Stufen | Ziel der Hauptversion | Beteiligte und Voraussetzungen |
| --- | --- | --- |
| 9.1 bis 9.6 | [10.0 · Unabhängige Landesmodule](#100--unabhängige-landesmodule) | Fachteam für das zweite Landesprofil und zusätzliche Paketbetreuung |
| 10.1 bis 10.6 | [11.0 · Vom Termin zur Privatrechnung](#110--vom-termin-zur-privatrechnung) | Psychotherapie und Abrechnungsfachkraft mit geprüften Musterfällen |
| 11.1 bis 11.6 | [12.0 · KV-Abrechnung für Psychotherapie](#120--kv-abrechnung-für-psychotherapie) | Abrechnungsfachkraft, Testquartal, Prüfmodul und unabhängige Gegenstelle |
| 12.1 bis 12.6 | [13.0 · KIM und eArztbrief](#130--kim-und-earztbrief) | TI-Partner mit zwei unabhängigen Testpostfächern und Testidentitäten |
| 13.1 bis 13.6 | [14.0 · Videosprechstunde aus dem Kalender](#140--videosprechstunde-aus-dem-kalender) | Videodienst mit Testschnittstelle und Testpersonen an zwei Geräten |
| 14.1 bis 14.6 | [15.0 · Lokale KI für Sitzungsprotokolle](#150--lokale-ki-für-sitzungsprotokolle) | Zwei Fachkräfte, lokale Zielhardware und zwanzig synthetische Fälle |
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

## 11.0 · Vom Termin zur Privatrechnung

In der [Psychotherapie](psychotherapie.md) erfasst das Team Bewilligungen von Hand. Die [Privatabrechnung](privatabrechnung.md) kennt Zahlungen und Stornos. Als Nächstes sollen Empfang, Behandlung und Abrechnung ohne erneute Eingabe zusammenarbeiten. Die Testpraxis begleitet zwei getrennte Fälle. Sam braucht einen Therapieantrag, Kim eine Privatrechnung.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **10.1 · Termin und Leistung verbinden** | Aus dem Kalender die passende Akte öffnen, eine Sitzung bestätigen und die Leistung zur Prüfung vormerken. | Zwei Personen heißen Kim Berg. Nach einer Absage rückt genau eine nach. Nur die bestätigte Sitzung der richtigen Kim erzeugt einen Leistungsvorschlag. |
| **10.2 · Therapieantrag vorbereiten** | Für Sam die Angaben zum PTV-Formular aus der Akte übernehmen, fehlende Felder markieren und einen prüfbaren Entwurf für PTV 2 erzeugen. | Ein fehlender Pflichtwert sperrt die Ausgabe. Nach Korrektur stimmt die Vorschau mit der freigegebenen Testvorlage überein. Private Notizen fehlen. |
| **10.3 · Kontingent fortschreiben** | Bewilligung, verbrauchte und geplante Einheiten trennen. Vor Ausschöpfung eine Wiedervorlage zum Folgeantrag anbieten. | Bei sechs bewilligten und fünf bestätigten Einheiten bleibt eine frei. Zwei gleichzeitige Anfragen für die letzte Einheit führen zu einer Reservierung und einer Wiedervorlage. Eine Absage verbraucht nichts. |
| **10.4 · Protokoll und Brief trennen** | Eigene Textbausteine und Vorlagen für Sitzungsprotokoll und Bericht versionieren. Die Fachkraft wählt die freigegebenen Teile für den Brief. | Der Empfang sieht den Bearbeitungsstand, aber keine Gesprächsnotizen. Eine spätere Vorlagenänderung lässt den bestätigten Brief unverändert. |
| **10.5 · Privatrechnung prüfen** | Kims bestätigte Leistung mit dem gültigen Stand der [Gebührenauswahl](gebuehren.md), Faktor und Begründung in den Rechnungsentwurf übernehmen. | Die Abrechnungsfachkraft rechnet einen vorab vereinbarten Satz von GOÄ- und GOP-Fällen centgenau nach. Eine doppelte Leistung und eine fehlende Begründung stoppen die Ausgabe. |
| **10.6 · Offene Posten und Mahnungen** | Teilzahlungen und Fälligkeit im Rechnungsausgang zeigen. Für den geprüften Restbetrag einen Mahnentwurf anbieten und strittige Fälle zurückstellen. | Von 120 Euro sind 80 bezahlt. Der Entwurf nennt 40 Euro. Eine weitere Zahlung oder ein Storno sperrt den bisherigen Entwurf vor der Ausgabe. |

**Zielprobe 11.0** Das Team bearbeitet beide Fälle in getrennten Rollen. Sams Antrag und Restkontingent stimmen mit der Kontrollliste überein. Kims Rechnung enthält genau eine Leistung, nach der letzten Zahlung ist der Saldo null. Weder der Empfang noch die Rechnung zeigen den vertraulichen Verlauf.

**Offen** Das Fachteam prüft Formularfassungen und Rollen. Abrechnungsfachkraft und steuerliche Beratung prüfen Gebühren, Belege und Mahnablauf. Die Testausgaben bleiben ohne Versand und ohne echte Forderung.

## 12.0 · KV-Abrechnung für Psychotherapie

Das [Quartalslabor](partnerlabor.md) arbeitet mit erfundenen Gebührenpositionen. Für die Abrechnung mit der Kassenärztlichen Vereinigung (KV) soll die Praxis einen vollständigen Testfall mit einer unabhängigen Prüfstelle abgleichen. Bereits ab 10.1 klärt das Abrechnungsteam die benötigten Vorgaben, Prüfmodule und Zugänge für ein konkretes Quartal.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **11.1 · Prüfumfang vereinbaren** | Testquartal, KV-Bereich, verfügbare EBM-Stände, Prüfverfahren und Zuständigkeit für Aktualisierungen festlegen. | Ein gültiger und ein veralteter Regelstand liegen vor. Nur der zum Quartal passende Stand kann den Prüflauf beginnen. |
| **11.2 · Abrechnungsfall anlegen** | Versichertenangaben, Kostenträger, Betriebsstätte und behandelnde Person einem Quartalsfall zuordnen. Fehlende Angaben im Arbeitsbereich bündeln. | Ein Wechsel des Kostenträgers bleibt nachvollziehbar. Ungeklärte Angaben sperren den betroffenen Fall und führen zur passenden Eingabestelle. |
| **11.3 · Leistungen prüfen** | Aus bestätigten Sitzungen EBM-Leistungen vorschlagen. Zeit, Bewilligung, Kontingent und vereinbarte Ausschlüsse vor der Übernahme prüfen. | Eine Sitzung ohne passende Bewilligung, eine Dublette und ein unzulässiges Ziffernpaar erscheinen getrennt. Eine Privatrechnung fehlt im KV-Bestand. |
| **11.4 · KVDT-Testdatei erstellen** | Für das festgelegte Quartal einen reproduzierbaren Export erzeugen und mit dem vorgesehenen Prüfmodul in der Testumgebung prüfen. | Die Prüfstelle liest die Datei ein. Fallzahl und Leistungsmenge stimmen mit der Kontrollliste überein. Ein absichtlich falsches Feld erscheint im Prüfprotokoll. |
| **11.5 · Prüfmeldung auflösen** | Aus dem Prüfprotokoll zum betroffenen Fall springen. Nach der Korrektur eine neue, nachvollziehbare Fassung erstellen. | Der gezielte Fehler verschwindet. Die ursprüngliche Fassung bleibt lesbar und die Prüfstelle bestätigt unveränderte Werte für alle anderen Fälle. |
| **11.6 · Quartal abschließen** | Abgleich, Freigabe und Rückmeldung der Teststelle getrennt anzeigen. Eine Korrektur nach Abschluss braucht einen dokumentierten Grund. | Bei unterbrochener Übergabe bleibt der Eingang ungeklärt. Eine doppelte Quittung erzeugt keinen zweiten Abschluss. Ein Nachzügler wird einmal erfasst. |

**Zielprobe 12.0** Von zehn synthetischen Fällen gehen acht ohne Befund durch. Das Team korrigiert zwei gezielt eingebaute Fehler. Die unabhängige Gegenprüfung bestätigt alle zehn Fälle, dieselben Leistungssummen und keine offenen Sperren. Ein erneuter Lauf mit demselben Bestand ergibt dieselben fachlichen Werte.

**Offen** Ohne passende Prüfstelle bleibt der externe Nachweis offen. Die für den Einsatz nötigen KBV-Verfahren, Konformitätsbewertungen, die Pflege der Quartalsstände und die Betriebsfreigabe sind gesondert nachzuweisen. Es erfolgt keine echte Einreichung.

## 13.0 · KIM und eArztbrief

Im [KIM-Labor](kim.md) prüfen zwei Testsysteme verschlüsselte Briefdateien, Quittungen und Antworten. Der Aktenverlauf verweist auf die zugeordnete Nachricht im geschützten Postfach. Der nächste Nachweis ist der Austausch mit einer unabhängigen Gegenstelle über Kommunikation im Medizinwesen (KIM) in der Testumgebung der Telematikinfrastruktur (TI).

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **12.1 · Testpostfächer anbinden** | Mit einem TI-Partner Testidentitäten, Zugangsrechte, zwei Postfächer und den Nachweis für das Primärsystem festlegen. | Zwei unabhängige Testsysteme erreichen ihre Postfächer. Bei einem Ausfall bleiben Kalender und lokale Akte bedienbar. |
| **12.2 · Eingang sichten** | Herkunft, Signaturstatus und Anlagen prüfen. Eingänge mit unklarer Zuordnung getrennt von der Akte halten. | Zwei Postfächer liefern denselben Brief. Er erscheint einmal. Ein gleich benannter Anhang mit verändertem Inhalt löst eine Prüfung aus. |
| **12.3 · Akte zuordnen** | Die berechtigte Person prüft die Identität und übernimmt den eArztbrief mit Herkunft und Bezug zum Vorgang. | Bei zwei Personen namens Sam Winter bleibt die Ablage bis zur eindeutigen Klärung gesperrt. Die zweite Akte bleibt unverändert. |
| **12.4 · Brief freigeben** | Aus einem geprüften Bericht den eArztbrief vorbereiten. Empfänger aus dem Verzeichnis, freigegebene Anlagen und Signatur gemeinsam prüfen. | Eine interne Sitzungsnotiz fehlt im Brief. Nach Änderung von Empfänger oder Anlage braucht es eine neue Bestätigung. |
| **12.5 · Versand und Fehler klären** | Freigabe, Versand, technische Rückmeldung und fachliche Antwort als getrennte Ereignisse anzeigen. | Der Partner empfängt den Brief, die Quittung verspätet sich. Der Status bleibt sichtbar ungeklärt. Nach Abgleich liegt genau ein Brief im Zielpostfach. |
| **12.6 · Antwort und Verlauf sichern** | Antworten über die Nachrichtenkennung mit dem Vorgang verbinden und die Zuordnung nach Wiederherstellung prüfen. | Zwei Antworten mit gleichem Betreff kommen in umgekehrter Reihenfolge. Beide erreichen die richtige Akte und bleiben nach Neustart auffindbar. |

**Zielprobe 13.0** Eine unabhängige Gegenstelle öffnet den synthetischen Brief, bestätigt die vereinbarten Inhalte und antwortet. Nach einem Verbindungsabbruch gleichen beide Seiten Eingänge und Ausgänge ab. Es gibt keine doppelte Zustellung, keine falsche Ablage und keine vertrauliche Zusatzanlage.

**Offen** Der Austausch mit der Gegenstelle, das jeweilige Bestätigungs- und Prüfverfahren sowie der Betrieb müssen belegt sein. ePA und E-Rezept brauchen eigene Prüfungen. Die Testpostfächer bleiben vom Versorgungsnetz getrennt.

## 14.0 · Videosprechstunde aus dem Kalender

Die [lokale Videosprechstunde](video.md) verbindet zwei Browser per WebRTC. Der Kalender widerruft veraltete Einladungen. Die Fachkraft prüft den Zutritt und bestätigt nach dem Gespräch die Dauer und den Akteneintrag. Die Probe bucht keine Leistung. Die Anbindung eines zertifizierten Anbieters bleibt offen.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **13.1 · Videodienst auswählen** | Mit einem zertifizierten Anbieter Testzugang, Schnittstelle, Datenumfang, Ausfallweg und Kündigung klären. Die Anbindung bleibt optional. | Ohne eingerichteten Dienst bleibt die normale Terminplanung nutzbar. Die Testverbindung lässt sich abschalten und ihre Berechtigung entziehen. |
| **13.2 · Videotermin anlegen** | Terminart, Zeit und zuständige Fachkraft im Kalender wählen. Nur die für die Konferenz vereinbarten Angaben weitergeben. | Ein wiederholter Klick legt nur einen Raum an. Weder Diagnose noch Aktennotiz stehen in Einladung, Protokoll oder Übergabe an den Dienst. |
| **13.3 · Einladung und Umbuchung** | Den Zugang über einen geprüften Weg bereitstellen. Bei Umbuchung oder Absage die bisherige Einladung zurückziehen. | Die alte Einladung öffnet keinen Raum mehr. Der neue Zugang gehört zum richtigen Termin. Eine fehlgeschlagene Sperre bleibt als Aufgabe sichtbar. |
| **13.4 · Sitzung starten** | Vor dem Beitritt Bild und Ton prüfen. Die Fachkraft ordnet die wartende Person dem Termin zu und bestätigt den Zutritt. | Zwei aufeinanderfolgende Sitzungen bleiben getrennt. Ein anonymer Testgast erhält ohne Bestätigung keinen Zutritt. |
| **13.5 · Abbruch und Ersatzweg** | Einen Verbindungsabbruch sichtbar machen und Wiederaufnahme, Rückruf oder Ersatztermin anbieten. | Nach einem Ausfall kann die Praxis lokal weiterarbeiten. Eine abgebrochene Verbindung erzeugt keine automatische Leistungsbuchung. |
| **13.6 · Sitzung abschließen** | Gesprächsform und tatsächliche Dauer im Protokoll bestätigen. Die Leistung über den gewählten Abrechnungsweg prüfen lassen. | Ein wiederaufgenommener Termin erscheint einmal in der Akte. Ein ausgefallener Termin bleibt ohne Verbrauch und ohne Abrechnungsposition. |

**Zielprobe 14.0** Eine Testperson öffnet die Einladung am Smartphone. Nach einer Umbuchung ist der alte Zugang gesperrt. Die Fachkraft setzt die unterbrochene Sitzung fort und bestätigt sie einmal. Der Abgleich ergibt einen Termin, ein Protokoll und höchstens eine freigegebene Leistung.

**Offen** Vor einem Einsatz sind Anbieterstatus, Schnittstelle, Datenschutz, fachlicher Umfang und Abrechnungsregeln zu prüfen. Die Videofunktion zeichnet keine Gespräche auf. Die optionale KI-Probe arbeitet getrennt.

## 15.0 · Lokale KI für Sitzungsprotokolle

Das [Sitzungsprotokoll](session-protocol.md) verbindet ein geprüftes Testdiktat und ausgewählte Notizen mit der manuellen Vorlage. Die optionale lokale KI ordnet Originalzeilen zu. Erst nach Einzelprüfung übernimmt die Fachkraft einen Abschnitt in ihren Entwurf. Die Messung an zwanzig Fallpaaren auf der Zielhardware steht aus.

| Stufe | Vorhaben | Prüffall |
| --- | --- | --- |
| **14.1 · Vergleich festlegen** | Mit dem Fachteam zwanzig synthetische Fälle, Pflichtangaben, kritische Fehler und den manuellen Zeitbedarf nach der [Modellprobe](modellprobe.md) festhalten. | Zu jedem Fall liegen erwartete Aussagen und unzulässige Ergänzungen vor. Zwei Prüfende dokumentieren ihre Entscheidungen unabhängig. |
| **14.2 · Lokal transkribieren** | Die lokale Transkription mit dem persönlichen Sitzungsentwurf verbinden. Die Fachkraft prüft das Testdiktat vor der Übernahme. | Ohne Internet gelingt die Transkription. Ein abgebrochenes Diktat hinterlässt weder einen Akteneintrag noch eine abrufbare Tondatei. |
| **14.3 · Entwurf strukturieren** | Ein konkretes lokales Modell füllt die gewählte Vorlage aus den ausgewählten Quellen. Leere Felder und widersprüchliche Angaben bleiben sichtbar. | Eine verneinte Aussage bleibt verneint. Für eine fehlende Uhrzeit erfindet das Modell keinen Wert. Die Nachbarakte trägt nichts zum Entwurf bei. |
| **14.4 · Belege und Rechte prüfen** | Die Fachkraft prüft, korrigiert oder verwirft jede Passage an der Fundstelle. Vor Übernahme die Berechtigung erneut prüfen. | Eine zurückgezogene Quelle lässt sich nicht mehr übernehmen. Ohne Bestätigung entsteht kein Eintrag. Der Empfang sieht keinen Entwurf. |
| **14.5 · Nutzen messen** | Die Bearbeitungszeit einschließlich Prüfung, Korrekturen und Wartezeit mit der manuellen Vorlage vergleichen. Kritische Fehler separat zählen. | Der Median der Bearbeitungszeiten liegt mit Assistenz mindestens ein Fünftel unter dem manuellen Vergleichswert. Eine falsche Person oder erfundene Leistung stoppt die Erprobung. |
| **14.6 · Manuell fortsetzen** | Bei Modellfehler oder Ausfall die Assistenz abschalten und den bestätigten Teil im normalen Editor weiterbearbeiten. | Nach dem Neustart bleiben bestätigte Passagen erhalten. Ein verspäteter Vorschlag überschreibt keine manuelle Änderung. |

**Zielprobe 15.0** Zwei Fachkräfte vergleichen alle zwanzig Protokolle mit den Quellen. Nur bei vollständigen Pflichtangaben, null kritischen Fehlern und erreichtem Zeitziel empfehlen sie eine weitere Erprobung. Andernfalls bleibt die manuelle Vorlage der Standard und jeder Fehler wird zum neuen Prüffall.

**Offen** Die Messgrenzen sind Vorschläge für den Test. Modellwahl, Lizenz, Zweckbestimmung, fachliche Bewertung, Datenschutz und Betrieb auf der Zielhardware bleiben zu klären. Die Assistenz trifft keine Behandlungs- oder Abrechnungsentscheidungen.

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

Zwei Praxen möchten denselben lokalen Schreibdienst mit einem anderen Modell erproben. Sie tauschen das Modellpaket und synthetische Referenzfälle aus. Nach der [Protokollprobe aus 15.0](#150--lokale-ki-für-sitzungsprotokolle) braucht jede Praxis eigene Prüfkriterien, einen begrenzten Testarbeitsplatz und einen Rückweg zur bisherigen [lokalen Schreibassistenz](ai.md).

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
