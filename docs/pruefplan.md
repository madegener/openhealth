# OH-02 · Datenwege, Zugriffe und offene Prüfungen

Stand 15. Dezember 2026 für das [synthetische Physiotherapie-Szenario](praxisprofil.md)
mit [0.9 und Datenbankschema 12](meilenstein-09.md).
Das Projekt hat weder eine Pilotpraxis noch eine Freigabe für echte Daten.
Die folgenden Angaben unterscheiden den technisch geprüften Aufbau von den
noch zu treffenden Entscheidungen über den Betrieb.

## Wo Daten verarbeitet werden

| Weg | Daten und Zweck | Kontrolle und verbleibende Aufgabe |
| --- | --- | --- |
| Arbeitsgerät → Praxisserver | Browser zeigt Termine, Treffer, Akten und Dateien im Klartext an. Suchtexte der Oberfläche werden im POST-Inhalt gesendet. | Demo über HTTP auf Loopback. Im LAN [HTTPS mit lokaler CA](https.md), zwei lokale DNS-Namen, Zertifikatsprüfung und verwaltete Geräte vorsehen. Caddy leitet intern per HTTP weiter. Host und Container-Netz absichern. |
| Browser ↔ Keycloak ↔ API | Persönliche Anmeldung, zweiter Faktor, einmaliger Code. Zuordnung über Aussteller und Kontokennung. Keycloak führt eigene Zugangsdaten und Sitzungen in einer separaten PostgreSQL-Datenbank. | [Konten und Wiederzugang](keycloak.md) üben. Die Demo vereinfacht den Login. Der Freigabetest und die [separate Geräteprobe](keycloak-betrieb.md) prüfen den regulären Faktor. |
| Browser ↔ OpenHealth | Sitzungscookie, Sitzungskennung je Tab, Anfragen an die API. Rollen, Formularrechte, befristete Patientenzuordnung und Sitzungsende werden auf dem Server geprüft. | Abmeldung, Entzug, Wechsel, Hintergrundtab, Rückkehr aus Standby und Netzabbruch testen. Schon geöffnete Seiten und Downloads gesondert absichern. |
| API ↔ Anwendungsdatenbank | [Feldverschlüsselung](data-protection.md) für Stammdaten, Akten, Korrekturen, Entwürfe, Formulare, Dokumente, Terminnotizen, Absagegründe und gespeicherte Antworten. Suchindex aus schlüsselabhängigen Wortanfängen. | Häufigkeiten, Verknüpfungen, Größen, Zeiträume, Aufgaben, Konten und Protokollmetadaten bleiben auswertbar. Daten- und Schlüsselzugriff trennen. Keine Falldetails in Raum, Aufgabenname oder Protokoll schreiben. |
| Lokale Transaktion → Aufgabe | Die Änderungsprotokollierung löst passende Aufgaben per Datenbanktrigger aus. Eine Vorgangskennung schützt die Wiederholung lokaler Schreibvorgänge. | Ereignis und Ergebnis innerhalb derselben Transaktion prüfen. Für externe Empfänger gibt es noch keine garantierte erneute Zustellung. |
| API → Arbeitsgerät | Dokumente, ZIP-Kopie, FHIR, GDT, CSV und lokale EML-Entwürfe können auf dem Gerät verbleiben. | Unverschlüsselte Ausgaben nur in geschützte Ziele. Dateityp und Größenlimit ersetzen keine Schadsoftwareprüfung. Vor Weitergabe Identität, Drittangaben und Umfang prüfen. Löschung und Sichtschutz organisieren. |
| API → optionale Dienste | Bei Aktivierung können Inhalte und Audio an konfigurierte Ollama- oder Whisper-Dienste gehen. JSON- und YAML-Formulare verwenden die Kern-API. | Im Referenzfall KI deaktiviert lassen. Vor Aktivierung Zielhost, Netz, Modell, Protokolle, Speicher und manuelle Freigabe getrennt testen. |
| Beide Datenbanken → Sicherungsziel | [Signierter Stand](wiederanlauf.md) für Praxis, Keycloak, Konfiguration, Zertifikate und Offline-Paket. | Getrennte age-Identitäten, Freigabe und unabhängigen [Tresor](tresor.md) vorsehen. Wiederanlauf auf Ersatzhardware testen. Das einfache Skript `backup.sh` erzeugt unverschlüsselte Dumps. Nie als geschützte Sicherung behandeln. |
| Synthetische Quelle → Import → Praxis | [Zuordnung und Rückstellungen](umzug.md) mit Quellkennung, SHA-256 und eindeutigen Zielverweisen. | Original und Berichte getrennt verwahren. Für das tatsächliche Altsystem Zuordnung und Verluste prüfen. |
| Praxis → unabhängiger Leser | [Facharchiv](ausstieg.md) mit privaten Entwürfen, Kontenzuordnung und Quarantäne. | Autorisierung der Leitung gesondert dokumentieren. Unverschlüsseltes ZIP nur auf geschütztem Datenträger. |
| Pilotbetrieb → Verlauf und Bericht | [Team, Zwecke, Zuständigkeiten, Nachweise, Abgleiche und Vorfälle](pilotbetrieb.md). | Ausschließlich synthetische Testfälle. Ausgaben und Belegsammlung geschützt aufbewahren. |
| Generalprobe → Prüfprotokoll | [Geräte, Nachweise, Befunde, Papierblätter und Prüfer](generalprobe.md). | Ausschließlich Testfälle, interne Kennungen und Verweise auf getrennte Nachweise. Keine Patientenangaben. |

Vor Ort zusätzlich Netzwerkgrenzen, ausgehenden Verkehr, Browser- und Proxyprotokolle,
Supportzugänge, Bildschirmsperren, Druckerwarteschlangen, mobile Geräte und
Entsorgung in den Datenfluss aufnehmen. Bei Rückfragen nur synthetische
Fehlerbeispiele und bereinigte Protokolle weitergeben.

## Wer darf was

Die Tabelle beschreibt einzeln zugewiesene Standardrollen. Rollen addieren
sich. Der [Rechtekatalog](../server/access.ts) ist maßgeblich. Eine
[Vertretung](vertretung.md) und die Beschränkung auf ein
[Behandlungsteam](behandlungsteam.md) sind alternative Kontoeinstellungen.

| Funktion | Empfang | Behandlung | Praxisleitung | Technische Administration | Vertretung mit Rolle Behandlung |
| --- | --- | --- | --- | --- | --- |
| Person suchen und Stammdaten lesen | ja | ja | ja | nein | nur freigegebene Personen |
| Person anlegen oder Stammdaten ändern | ja | ja | ja | nein | nein |
| Kalender inkl. Hinweis ändern | ja | ja | ja | nein | nur freigegebene Personen |
| Verordnungsdaten für die Planung, Warteliste, Absage und Ersatz | ja | ja | ja | nein | nur freigegebene Personen |
| Akte, Berichtigungen, allgemeine Dokumente und übliche klinische Formulare | nein | lesen und schreiben | lesen und schreiben | nein | nur freigegebene Personen |
| Vertrauliche Dateien, Kontingentserien, Finanzaktionen und Module mit expliziter Vergabe | nein | nur mit Zusatzrechten | ja | nein | nur mit Zusatzrechten und Freigabe |
| Praxisweite Serienübersicht und Freigabe des Modulupdates | nein | nein | ja | nein | nein |
| Eigene Aufgaben | nach Ereignisrecht | nach Ereignisrecht | nach Ereignisrecht | nein | zusätzlich nach Freigabe |
| Vollständige Aktenkopie erstellen | nein | nein | ja | nein | nein, gesonderte Exportrechte erforderlich |
| Teamzuordnungen, Ausnahmen, Vertretungen, Aktenverknüpfungen, Dokumentneuzuordnung, Audit und Aufgabenregeln verwalten | nein | nein | ja | nein | nein |
| Konten, Rollen, Sitzungen und Module verwalten | nein | nein | ja | innerhalb eigener Rechte | nein |

Die [Planungsansicht](physiotherapie.md) zeigt unter anderem Titel neuer
Verordnungen, Leistung, Umfang und Aussteller. Keine klinischen Einzelheiten
in diese Felder, Absagegründe oder Terminhinweise aufnehmen. Vorhandene
Titel aus der alten Modulversion werden für den Empfang maskiert.
Sitzungsinhalte, Befunde, Ziele und Berichte bleiben klinisch. Die
[Kalenderanleitung](kalender.md) erklärt die Grenzen der Abwesenheitsplanung.

Reguläre Konten gelten praxisweit im Rahmen ihrer Rollen. Erst die
Einschränkung auf Vertretung oder Behandlungsteam sperrt ohne gültige
Freigabe alle Personen. Für die eingeschränkte Rolle Behandlung gilt in
beiden Fällen die letzte Spalte. Eine Teamzuordnung gilt bis zum Entzug,
eine Ausnahme für 1 bis 120 Minuten mit anschließender Prüfung durch die
Leitung. Der Testwert ist vor Einsatz mit der Praxis zu klären.
Die Freigabe umfasst die Historie der jeweiligen Person. Die Zuordnung im
Kalender gewährt keine Rechte. Für einen späteren Psychotherapie-Einsatz
sind insbesondere getrennte Behandlungsbereiche und besonders vertrauliche
Inhalte noch zu klären. Host- und Datenbankadministration liegen außerhalb
dieser Rollenmatrix.

## Geräte und Umgebung

| Kombination | Nachweis oder nächster Test | Status |
| --- | --- | --- |
| Apple M1 Pro, macOS arm64, Node 24.0.2, PostgreSQL 16.11 | Lokaler API- und Browsertest mit 10.000 Testpersonen | gemessen |
| PostgreSQL 17 in Docker, zehn Chrome-Kontexte | [Suchlast nach Massenimport, Übernahme, Ausstieg und Wiederanlauf](meilenstein-06.md) | im Labor geprüft |
| Chrome 159.0.8154.59, 1360 × 850, zehn getrennte Browserkontexte | Suche, Termin- und Stammdatenkonflikt, Verbindungsabbruch | lokal geprüft |
| Chrome, 820 × 1180 mit Touch-Simulation | Behandlungsteam und Sichtbarkeit von freigegebenen Akten | simuliert |
| Docker Compose, PostgreSQL 17, Keycloak, App | Reguläre Anmeldung mit TOTP, Sicherung und Wiederaufbau mit frischen Volumes, interne Testnetze | lokal geprüft |
| Zwei getrennte Praxis-PCs mit verwaltetem Chrome, Edge oder Firefox | Zertifikate, Zwischenablage, Downloads, Druck, Standby, Sperre und Wechsel an beiden Plätzen | Kandidaten, offen |
| Verwaltetes Tablet mit Touch und Bildschirmtastatur | Akte, Kalender, Dialoge im Hoch- und Querformat, Hintergrund und Geräteverlust | offen |
| Telefon für TOTP und physischer Sicherheitsschlüssel | Registrierung, Verlust, Ersatz, Sperrung und Notzugang am Zielgerät | offen |
| Server und Ersatzhost, LAN, DNS, Uhrzeit und separates Sicherungsziel | Internet trennen, Anmeldung und Kernbetrieb prüfen. Danach Serverausfall, Wiederanlauf und Abgleich üben | vor Ort offen |
| Scanner, Drucker, Kartenleser und Therapiegeräte | Inventar, Treiber und Übertragungswege erst am Standort erfassen | außerhalb der ersten Probe |

Zu jedem Gerät Modell, Betriebssystem, Browserversion, Patchstand, Einsatzort,
Betreuung und Datum der Abnahme ergänzen. Zehn Kontexte auf einem Rechner
simulieren Parallelität. Eine Gerätefreigabe lässt sich daraus nicht ableiten.

## Prüfregister für Deutschland

Die Leitung kann den [Nachweis je Prüfthema](pruefregister.md) in der
Pilotsimulation erfassen. Beispielangaben aus den Tests führen zu keiner
Vorentscheidung für einen Praxisstandort.

Die [Quellen und Prüffragen in Kapitel 09](../ROADMAP.md#09-prüfplan-für-deutschland)
und [Kapitel 13](../ROADMAP.md#13-datenaustausch-abrechnung-und-ti) sind die
Arbeitsgrundlage. **Alle folgenden Entscheidungen sind offen.** Für jede Zeile
sind verantwortliche Person, aktuelle Quellenfassung, konkreter Geltungsgrund
oder begründete Ausnahme, Prüfdatum, Ergebnis und Nachweis noch einzutragen.
Der Dokumentstand oben ist kein rechtliches Prüfdatum.

| Funktion und Zweck | Quelle und Frage zur Anwendbarkeit | Zuständige Rolle und erwarteter Nachweis | Prüfanlass |
| --- | --- | --- | --- |
| Aufnahme, Behandlung und Suche | DSGVO Art. 5, 6, 9, 25, 30, 32 und 35. Welche Zwecke, Rechtsgrundlagen und Risiken bestehen je Datenweg? Ist eine Folgenabschätzung nötig? | Praxis und Datenschutz, Verzeichnis, Schutzkonzept, Entscheidung mit Begründung und gegebenenfalls Folgenabschätzung | Vor Echtdaten und bei neuen Datenwegen |
| Support und Hosting | DSGVO Art. 28 und § 203 StGB. Wer hat faktisch Zugang und in welcher Rolle? | Leitung, Zugriffsliste, Vertrags- und Vertraulichkeitsprüfung | Vor Zugriff und bei Anbieterwechsel |
| Dokumentation und Einsicht | §§ 630f und 630g BGB sowie DSGVO Art. 15. Welche Aufbewahrung, Sperre, Auskunft, Berichtigung und Ausnahmen gelten? | Fachliche Leitung, Verfahren für Drittangaben, Fristen, Löschung und Kopien mit Testfall | Vor Einsatz und bei Änderung des Aktenformats |
| Betrieb und Vorfälle | DSGVO Art. 32 bis 34, BSI CON.3 und je Fachrichtung KBV. Welche Maßnahmen, Ausfallziele und Meldewege gelten? | Betrieb und Datenschutz, Geräteakte, Wiederanlaufprotokoll und Vorfallübung | Vor Pilot, bei Netzänderung und regelmäßig |
| Kern, Fachmodul, KI | MDR, MDCG 2019-11 und KI-Verordnung. Welche Zweckbestimmung, Einstufung, Rollen und Schulungen gelten je Funktion und Kombination? | Produkt und Fachprüfung, dokumentierte Bewertung und Freigabe je Anwendung | Vor Änderung der Zweckbestimmung oder Aktivierung |
| Bereitstellung und Wartung | EHDS und CRA. Welche Komponenten, Betreiberrollen, Bereitstellungsformen und Übergangsfristen sind erfasst? | Produkt und Betrieb, Geltungsprüfung und Wartungsplan | Vor Veröffentlichung und bei Friständerungen |
| Heilmittel, Abrechnung und TI | Heilmittel-Richtlinie, Verträge, § 302 SGB V, KBV und gematik. Welcher Nachweis gilt für das konkrete Verfahren? | Fachteam und Anbieter, Verfahrensliste und separate Abnahme | Vor Aktivierung eines Verfahrens |
