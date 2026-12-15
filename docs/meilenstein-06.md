# Version 0.6 · Generalprobe für den Praxisbetrieb

15. Dezember 2026 · OpenHealth 0.6.0-alpha.1 · Schema 11 · Physiotherapie 1.1.0

**Die Laborprobe ist bestanden. Die Standortabnahme ist offen.** Getestet wurde eine synthetische Physiotherapiepraxis. Es gibt noch keine Pilotpraxis, kein festgelegtes führendes System und keine Freigabe für echte Patientendaten. Die [Anleitung zur Generalprobe](generalprobe.md) führt durch die zehn Arbeitstage vor Ort.

## Was die Praxisleitung jetzt erproben kann

Die Praxisleitung legt unter **Generalprobe** einen Durchlauf für eine konkrete Testumgebung an. 51 Prüfpunkte verteilen sich auf zehn Tage. Dazu gehören die fünf häufigsten Aufgaben jeder der fünf Rollen und die sieben Themen des [Prüfregisters](pruefplan.md). Für eine andere Quelle, einen anderen Standort oder Gerätepark ist ein eigener Durchlauf vorgesehen.

Ergebnisse, frühere Fassungen, Verantwortliche, Papierabgleich und Nachtests stehen in einem verschlüsselten Protokoll mit Versionsprüfung. Die Anwendung dokumentiert Lese-, Änderungs- und Ausgabevorgänge. Druckfassung und JSON führen offene Punkte ausdrücklich auf. Bereits ein fehlender Nachtest oder die vereinfachte Demo-Anmeldung hält den Status auf **Testbetrieb fortsetzen**. Die Entscheidung über einen Pilotbetrieb bleibt bei der Praxis.

## Geprüfte Abläufe

| Ablauf | Beobachtung im Labor |
| --- | --- |
| [Datenumzug](umzug.md) | Die Vorschau ließ den fachlichen Bestand unverändert. Von zehn Zeilen wurden zwei Personen, zwei Termine, ein Akteneintrag, ein Originaldokument und zwei Moduleinträge übernommen. Die Dublette P103 und das ungültige Geburtsdatum P104 wurden getrennt ausgewiesen. Beim zweiten Durchlauf blieben Bestand und Dateiprüfsummen gleich. |
| Importgrenze | Eine vollständige Anfrage mit 256 KiB einschließlich Bestätigung gelang. Eine um ein Byte größere Übernahme wurde bereits bei der Vorschau abgelehnt. |
| [Ausstieg](ausstieg.md) | Der separate Python-Leser prüfte das Archiv anhand der mitgegebenen Prüfsumme. Die Stichproben umfassten eine abgeschlossene Serie mit Absage und Ersatz, beide Originaldateien, Herkunft und Modulbezüge des Imports sowie den Papierabgleich. |
| Stoßzeit | Zwei Empfangskonten bearbeiteten parallel denselben Termin einer von zwei ähnlich benannten Personen. Eine Änderung wurde angenommen, die andere als Konflikt zurückgegeben. Nach Auflösung blieben Raum, Notiz und richtige Person erhalten. Eine Doppelbelegung wurde abgelehnt. |
| [Arbeitsbereiche](arbeitsbereich.md) | Die Tests prüften persönliche Filter, Rollenrechte, Übergabe offener Aufgaben, Zuständigkeit bei parallelen Änderungen und eingeschränkte Sicht auf fremde Fälle. |
| Arbeitsplatzwechsel | Drei Browserproben mit mehreren Tabs prüften Sperren, Abmelden und Wechsel bei geöffneter Akte und privatem Entwurf. Zurück und erneuter Aufruf wurden einbezogen. Die Browserproben verwenden einen lokalen Anmeldeersatz. Der Wiederaufbau prüft Keycloak separat. |
| Bedienung und Protokoll | Befehlspalette, Tastaturfokus, schmale Ansichten bis 430 CSS-Pixel und Download beider Berichtsformate geprüft. Das [Ersatzformular](../web/public/ersatzformular.html) passte im Chrome-Drucklauf auf eine A4-Seite. Ein weiterer Test prüfte in einem 680 × 460 Pixel großen Fenster die gesperrten Gerätefelder und die frühere Fassung eines Fehlversuchs im Ausdruck. |
| Unterbrechung | Während des simulierten Ausfalls wurde ein synthetischer Papiernachtrag vorbereitet. Nach Wiederanlauf ergaben zwei identische Schreibanfragen genau einen Nachtrag. Der Test protokollierte die beiden Prüferkennungen und kontrollierte die offenen Prüfpunkte. |

## Suchlast nach der Übernahme

Apple M1 Pro, macOS arm64, Node.js 24.0.2, PostgreSQL 17.12 in Docker, Chrome 159.0.8154.59. Zehn parallele Kontexte auf einem Rechner, 10.000 synthetische Personen. Die Browserzeit umfasst die Eingabe bis zum sichtbaren dreißigsten passenden Treffer.

| Messung im letzten vollständigen Lauf | Anfragen | Median | 95. Perzentil |
| --- | ---: | ---: | ---: |
| Erste Listenseite über die API | 20 | 30 ms | 48 ms |
| Suche über die API | 100 | 15 ms | 31 ms |
| Sichtbare Ergebnisse in Chrome | 100 | 200 ms | **214 ms** |

Der erste Lauf überschritt mit 1.311 ms das Ziel von 500 ms. Nach dem Massenimport verwendete PostgreSQL zur Trefferzählung einen vollständigen Tabellendurchlauf. Nach Leeren der Warteliste des GIN-Indexes sank die gemessene Zeit der Einzelabfrage von rund 68 ms auf 2,2 ms. [Die Migration](../server/migrate.ts) leert vorhandene Einträge und aktualisiert den Index künftig direkt. Das kann die Kosten einzelner Schreibvorgänge erhöhen. Drei Wiederholungen mit unverändertem Grenzwert ergaben 217, 207 und 214 ms im Browser. Die Datenmenge und Parallelität der künftigen Praxis sind noch zu erheben.

## Aktualisierung und Wiederanlauf

Für die Migration wurde der archivierte Quellstand 0.5.0-alpha.1 in einer separaten PostgreSQL-16-Instanz mit Demodaten gestartet. Nach Wechsel von Schema 10 auf 11 und erneutem Start stimmten die vollständigen Zeilen der 40 Personen, 204 Termine, 40 Akteneinträge, vier Konten und der Modulinstallation weiterhin überein. Der ältere Stand lehnte Schema 11 ab.

Die [Ausfallprobe](../scripts/resilience_trial.py) arbeitete in drei getrennten Compose-Projekten. App, Keycloak 26.8.2 und beide Datenbanken verwendeten ausschließlich interne Testnetze. Nach der signierten Sicherung folgten Kontensperre, unterbrochener und fortgesetzter Schlüsselwechsel und die Entfernung der beiden Quellvolumes. Die absichtlich fehlerhafte Migration musste zurückrollen. Anschließend wurden das vorherige Paket und die geprüfte Tresorkopie auf leeren Volumes verwendet.

| Messung | Ergebnis |
| --- | ---: |
| Alter der Sicherung beim simulierten Ausfall | 38,8 s |
| Wiederaufbau des vorherigen Pakets bis zur technischen Betriebsbereitschaft | 66,9 s |
| Fehlgeschlagenes Update einschließlich Rückweg, Anmeldung und Fallprüfung | 99,5 s |

Die alte Sitzung war ungültig. Die spätere Sperre blieb in der Anwendung und in Keycloak wirksam. Die erneute Anmeldung mit zweitem Faktor funktionierte. Protokollkette, Rollen, Akten, Aufgabe, Formularwerte, Leistungsstand und der bereits vor der Sicherung angelegte Durchlauf stimmten überein. Die Zeiten betreffen kleine Laborbestände auf einem einzigen Rechner. Ersatzgerätebeschaffung, Übertragung aus einem externen Tresor, Papierabgleich und menschliche Freigabe sind darin nicht enthalten.

## Reproduzierbarkeit und verbleibende Aufgaben

- [Gesamtlauf wiederholen](generalprobe.md#technische-probe-wiederholen). In einem frischen Klon eines temporären lokalen Git-Repositorys mit 238 Quelldateien liefen Installation, Typprüfung, Build, 34 Betriebstests, 136 Anwendungstests auf PostgreSQL 17, elf Browserproben, Lasttest und Wiederaufbau. Kein Test wurde übersprungen. Die 136 Anwendungstests bestanden auch auf PostgreSQL 16. Die Arbeitskopie erhielt keinen Commit. Ein entfernter CI-Lauf steht aus.
- Die Umzugsdaten verwenden das Laborformat `openhealth-lab/1`. Ein neuer Anbieter erfordert einen Testexport, eine geprüfte Zuordnung und die nachgewiesene Rückübernahme. Der unabhängige Leser macht die gespeicherten Daten zugänglich. Historische Formularfassungen, die OpenHealth vor einem Modulupdate nicht separat aufbewahrt hat, kann er nicht rekonstruieren.
- Das Ausstiegsarchiv enthält unverschlüsselte Fachinformationen, Entwürfe und Quarantänedateien. Nur auf geschütztem, verschlüsseltem Speicher mit gesonderter Autorisierung verwenden. Für die Systemwiederherstellung das [Sicherungsverfahren](wiederanlauf.md) nutzen.
- Vor Ort bleiben echte Geräte, Tastaturbedienung und 200 % Vergrößerung für alle Rollen, getrennte Hardware, Internetunterbrechung im Praxisnetz, Zeitziele, Papierablauf und unabhängige fachliche und technische Berichte offen. Die [Prüfpunkte für Deutschland](../ROADMAP.md#09-prüfplan-für-deutschland) sind mit der konkreten Praxis auszuwerten.
