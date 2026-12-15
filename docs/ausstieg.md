# Vollständiger Praxisausstieg an Tag 3

**OpenHealth 4.0.0-alpha.1 · Schema 17 · Format `openhealth-exit-v1`**

[Generalprobe](../ROADMAP.md#08-version-06--generalprobe-vor-ort) und
[Pilotsimulation](../ROADMAP.md#10-pilot-und-version-10) mit synthetischen Daten

Mit diesem Verfahren prüft die Praxis, ob ihr fachlicher Datenbestand
nach dem Abschalten von OpenHealth lesbar bleibt. Das lokale Werkzeug
fasst ihn als ZIP-Datei zusammen. Der [unabhängige Leser](../scripts/exit_reader.py)
braucht nur Python ab 3.10 mit Standardbibliothek. Er funktioniert ohne
Netzwerk, OpenHealth, Docker, Datenbank oder Schlüssel.

Ab Schema 14 umfasst der Gesamtausstieg auch die [privaten
Modulentwürfe](modulentwuerfe.md) für Sitzungen und Berichte. Im
Zusammenhang mit [Psychotherapie 1.2.0](psychotherapie.md) lassen sich
dadurch die zuletzt gespeicherten Zwischenstände den jeweiligen
Testkonten, Akten und Kontingenten zuordnen. Die [Aktenkopie](aktenkopie.md)
lässt persönliche Entwürfe aus. Für eine Einzelkopie daher keinesfalls
die Ausgabe des Archivlesers verwenden.

Die [Privatabrechnung](privatabrechnung.md) liegt unter `module_entries`.
Das Feld `values.data` von Entwurf und Rechnung enthält den jeweiligen
Stand als JSON-Text. Der Leser prüft die Belegnummern auf Eindeutigkeit,
die Summen und die Verweise auf Leistungen, Entwürfe und Gegenbuchungen.
Die dynamisch erzeugten PDF-Druckansichten sind keine archivierten Dateien.

Der vollständige Ausstieg umfasst [vertrauliche Dokumente](vertrauliche-dokumente.md)
und, sofern vorhanden, den Verlauf der [Heilmittelprüfung](heilmittel.md)
mit den technischen Prüfdaten im Feld `values.packet`. Der Leser ersetzt
die fachliche Prüfung der Berechnung und der Zuordnung nicht.

**Das ZIP ist unverschlüsselt.** Es enthält auch die persönlichen Entwürfe
aller Mitarbeitenden, gesperrte und abgewiesene Originaldateien, Formularwerte
deaktivierter Module, Zugriffsentscheidungen, die Änderungshistorie sowie
die internen Prüfregister und Vorfallangaben der Pilotsimulation. Ab
Schema 16 sind auch entschlüsselte Erweiterungsdaten enthalten, etwa
Kontaktdaten offener Terminanfragen, Rückmeldungen, Besuchsentwürfe und
der Wortlaut ausgetauschter Berichte. Schema 17 kann zusätzlich offene
Messungen, Gerätehistorien, Angaben zur Betreuung, Modulverzeichnisse,
beauftragte Rückrufe und befristete Zugriffe auf Planfassungen enthalten.
Auch technische Prüfsummen schützen.
Ausschließlich erfundene Daten verwenden. Das Archiv gehört auf geschützte,
verschlüsselte lokale Datenträger mit begrenztem Zugriff. Automatische
Vorschau, Synchronisation und unkontrolliertes Entpacken vermeiden.
Die [Einzelkopie einer Akte](aktenkopie.md) und die
[Wiederherstellung mit Keycloak](wiederanlauf.md) haben eigene Verfahren.

## 1 · Umfang festhalten

1. Nach der [Datenübernahme](umzug.md) die Ergebnisse beider Durchläufe und
   den unveränderten Testexport aufbewahren. Den letzten zulässigen
   Schreibzeitpunkt festlegen. Bis zum Abschluss des Vergleichs alle
   fachlichen Eingaben anhalten.
2. Unter **Generalprobe → Ausstieg** als Praxisleitung den Bestand
   aktualisieren. Die Übersicht stammt aus `GET /api/v1/exit`. Sie enthält
   Mengen, Datenbankschema, Programmversion und die Gesamtgröße der
   Originale. Ungeprüfte, gesperrte und abgewiesene Dokumente sind eine
   Teilmenge der Originale. Die Anzahl der Entwürfe zählt die vorhandenen
   Inhalte aus `chart_drafts` und ab Schema 14 zusätzlich aus
   `module_drafts`. Leere Revisionsstände bleiben als Zeilen erhalten,
   daher kann die Summe der Zeilenzahlen größer sein. Die Modulzahl umfasst alle installierten Fassungen
   einschließlich inaktiver Module.
3. Die Leitung bestätigt Zweck, Zeitpunkt, Umfang, Verantwortliche und
   geschütztes Ziel. Die UUID unter **Anleitung für den Betrieb** ist die
   lokale Kennung der freigebenden Leitung. Der ausführende Betreiber
   benötigt Zugriff auf den lokalen Docker-Socket. Die UUID dokumentiert
   seine Angabe zur Freigabe. Sie ist kein Anmeldenachweis der Leitung.
   Die Freigabe daher getrennt einholen und festhalten.
4. Eine autorisierte zweite Person prüft die Fassung des Lesewerkzeugs und
   stellt sie unabhängig vom Archiv bereit. Für die Dateien einen neuen
   eigenen Zielordner mit Modus 0700 und genügend Platz einschließlich
   der unkomprimierten Originale und aller Textdaten einrichten.

## 2 · Archiv auf dem lokalen Server erzeugen

Im Projektordner bei laufendem App-Container und laufender Praxisdatenbank
ausführen. Das Beispiel nutzt die vereinfachte Demo. Den Ordner auf einem
bereits geschützten Datenträger wählen und die UUID aus der Übersicht
einsetzen.

```sh
umask 077
ZIEL=/geschuetzt/ausstieg-test
mkdir -m 700 "$ZIEL"
python3 -B scripts/exit_export.py --project openhealth-demo --profile local \
  --env .env.demo --owner LOKALE-LEITUNGS-UUID --confirmed \
  --out "$ZIEL/ausstieg.zip"
```

Für die reguläre Testinstallation beispielsweise
`--project openhealth --profile https --env .env` verwenden. Nach einem
[Wiederanlauf](wiederanlauf.md) die neue Projektkennung und das
Ersatzverzeichnis einsetzen. Der Helfer berücksichtigt `pinned.json`.
Das Profil und die Konfiguration müssen zum tatsächlichen Projekt passen.

Der [Export](../scripts/exit_export.py) verwendet den laufenden
App-Container. Er prüft die aktive, mit einer Identität verknüpfte Leitung
mit vollständigen Rechten, den Datenschlüssel, die Protokollkette und den
Schemastand. Alle Tabellen und Originale stammen aus demselben
Datenbankstand. Beim Lesen werden nur ausgewählte Felder übergeben.
Die Anwendung entschlüsselt geschützte Felder und vergleicht jedes
Original mit seiner gespeicherten Größe und Prüfsumme. Ein paralleler
Schlüsselwechsel verhindert den Ausstieg.

Die Anwendung protokolliert die Bestandsabfrage und die Ausgabe unter
`exit.inventory`, `exit.started` und `exit.exported`. Das Archiv enthält
den Start mit derselben Ausstiegskennung. Das Abschlussereignis wird
erst danach erzeugt. Die abschließende Prüfung der Datei erfolgt durch
den Betreiber. Die ZIP-Datei wird erst nach erfolgreicher Kontrolle
unter dem gewünschten Namen bereitgestellt. Vorhandene Dateien bleiben
erhalten. Bei einem Stromausfall verbliebene temporäre `.exit-*`-Ordner
geschützt halten und nach Klärung kontrolliert beseitigen.

Die Ausgabe auf dem Terminal ist ein Beleg mit `exportId`, Zeitpunkten,
Versionen, Mengen und dem SHA-256 des **gesamten ZIP-Archivs**. Diesen
Wert getrennt auf einem vertrauenswürdigen Weg weitergeben. Bei einem
Abbruch die Ursache prüfen und einen neuen Namen verwenden. Den Betrieb
erst nach erfolgreichem Rückweg umstellen.

## 3 · Ohne OpenHealth prüfen und lesen

ZIP und unabhängig geprüfte Kopie von `exit_reader.py` auf dem
zweiten geschützten Rechner bereitstellen. Im Ordner des Lesers
folgende Befehle mit den tatsächlichen Pfaden und Werten verwenden.
Die Parameter `-I -B` isolieren Python von lokalen Projektpaketen und
unterbinden das Anlegen von Bytecode-Dateien.

```sh
DATEI=/geschuetzt/ausstieg-test/ausstieg.zip
SUMME=GETRENNT-ÜBERNOMMENER-SHA256-WERT
python3 -I -B exit_reader.py "$DATEI" --sha256 "$SUMME" \
  --report /geschuetzt/ausstieg-test/beleg.json
```

Ein erfolgreicher Aufruf endet mit Status 0. Bei Fehlern den Stand
sperren, Protokoll und Medium kontrollieren und erneut exportieren.
Ohne `--sha256` prüft der Leser die innere Konsistenz. Ein Angreifer mit
Schreibzugriff könnte Archiv und enthaltene Prüfsummen gemeinsam ändern.
Der Beleg ist keine digitale Signatur.

**Nur auf einem geschützten Bildschirm ohne Terminalaufzeichnung** die
folgenden Ausgaben verwenden. `--list` zeigt Kennungen, Namen und
Geburtsdaten. `--patient` liefert die zusammengehörigen fachlichen Zeilen
einschließlich der internen Entwürfe als JSON. Mit `--table` lassen sich
vollständige Tabellen lesen. Die Originalbezeichnung einer Datei wird
ausschließlich als Angabe ausgegeben. Ein neues Ziel für ein
freigegebenes Original immer selbst festlegen.

```sh
python3 -I -B exit_reader.py "$DATEI" --sha256 "$SUMME" --list
python3 -I -B exit_reader.py "$DATEI" --sha256 "$SUMME" --patient PERSONEN-UUID
python3 -I -B exit_reader.py "$DATEI" --sha256 "$SUMME" --table import_records
python3 -I -B exit_reader.py "$DATEI" --sha256 "$SUMME" --table module_installations
python3 -I -B exit_reader.py "$DATEI" --sha256 "$SUMME" --table pilot_runs
python3 -I -B exit_reader.py "$DATEI" --sha256 "$SUMME" --table workflow_versions
python3 -I -B exit_reader.py "$DATEI" --sha256 "$SUMME" --table module_drafts
python3 -I -B exit_reader.py "$DATEI" --sha256 "$SUMME" \
  --original DOKUMENT-UUID --out /geschuetzt/ausstieg-test/original.bin
```

Der Leser von Version 4.0.0-alpha.1 unterstützt die Schemata 11 bis 17.
Nur die zum jeweiligen Archiv gehörenden Tabellen abfragen. Jede
zugehörige Tabelle ist auch im leeren Zustand erforderlich. Für die
Erzeugung eines Archivs die zur Installation gehörende Version von
`exit_export.py` verwenden.

| Version | Schema | Tabellen | Besonderheit |
| --- | --- | --- | --- |
| 0.6 | 11 | 27 | Aufrufe für `pilot_runs`, `workflow_versions` und `module_drafts` auslassen. |
| 0.9 | 12 | 28 | `pilot_runs` vorhanden. Aufrufe für `workflow_versions` und `module_drafts` auslassen. |
| 1.0.0-rc.1 bis 1.4 Alpha | 13 | 29 | Regelversionen und die erweiterten Felder für Regeln und Aufgaben sind enthalten. Aufruf für `module_drafts` auslassen. |
| 1.5.0-alpha.1 | 14 | 30 | `module_drafts` ergänzt private Sitzungs- und Berichtsentwürfe einschließlich ihrer Zuordnung und Revision. |
| 1.6.0-alpha.1 | 15 | 30 | `calendar_waitlist` enthält zusätzlich die optionalen Wünsche `duration`, `preferred_staff` und `preferred_room`. |
| 3.0.0-alpha.1 | 16 | 31 | `extension_records` ergänzt die Daten der Laborfunktionen. |
| 4.0.0-alpha.1 | 17 | 31 | Erweiterte Kategorien in `extension_records`. Externe Spiegel und Vertrauensanker getrennt sichern. |

Der Leser prüft vor der Ausgabe das gesamte Archiv. Er behandelt
Dateinamen aus Datensätzen als Metadaten, führt keinen Archivinhalt aus
und verweigert die Einzelentnahme ungeprüfter, gesperrter oder abgewiesener
Dateien. Ein anderer ZIP-Entpacker könnte die enthaltenen Bytes dennoch
lesen. Das gesamte Archiv bleibt daher unter der Kontrolle des autorisierten
Betriebs. Auch bei freigegebenen Originalen vor dem Öffnen das vereinbarte
Verfahren zur sicheren Dateiprüfung anwenden.

## 4 · Format und Zuordnung

Der Behälter ist ein ZIP ohne Kompression mit Unterstützung für ZIP64.
`manifest.json` nennt Format, Produkt und Version, Schema, Ausstiegskennung,
lokale UUID der Leitung, Zeitstempel, Zeitzone, Standard-Praxiseinstellungen,
Mengen und jedes weitere Mitglied mit SHA-256 und Größe. Für jede Tabelle
ist auch die Anzahl der Datensätze angegeben. Daten unter
`tables/<Name>.jsonl` sind UTF-8-Text mit einem JSON-Objekt je Zeile.
Große numerische Kennungen stehen als Zeichenfolgen im Export.
Zeitstempel aus PostgreSQL verwenden UTC mit Zeitzonenangabe. Kalendertag
und Uhrzeit gelten in der Ortszeit der Praxis, hier Europe/Berlin.

| Tabellen | Inhalt und Verweise |
| --- | --- |
| `schema_versions`, `practice_settings` | Migrationsstand und Praxisprofil mit Öffnungszeiten, Räumen und Vorlagen. Bei leerem Profil gilt `defaultPractice` aus dem Manifest. |
| `users`, `user_roles`, `access_roles`, `desk_settings` | Team mit lokalen Kennungen und Zugriffsbereichen, Rollenzuweisungen und Berechtigungen sowie persönliche Arbeitsbereiche. |
| `patients`, `patient_links` | Stammdaten in `details`, GDT-Nummer, Revisionsstand und Zuordnungen einschließlich Aufhebungen. |
| `coverage_grants`, `treatment_access` | Vertretungen, Teamzuordnungen, Gründe, Entzug und Prüfung der Ausnahmen. |
| `chart_entries`, `chart_drafts`, `amendments` | Originale in `entry`, private Entwürfe in `draft`, Korrekturen und Nachträge in `amendment` mit Bezug auf Akten- oder Moduleintrag. Leere Entwürfe erhalten ihren Revisionsstand. |
| `appointments`, `calendar_absences`, `calendar_waitlist` | Termine mit Raum, Notizen, Absagen und Ersatz, Abwesenheiten und Warteliste. `series_id` und `treatment_entry_id` verweisen auf die Verordnung und die dokumentierte Behandlung. |
| `module_installations`, `module_entries` | Installierte Manifeste mit Modulversion, API-Version, Abhängigkeiten, Formular- und Felddefinitionen sowie Aktivierungsstand. `module_id` und `form_id` bestimmen die Bedeutung von `values`. Die vor einem Modulwechsel gültige historische Fassung eines einzelnen Formulars wird im System nicht gesondert gespeichert. |
| `extension_records` ab Schema 16 | Kennung, Funktionsbereich, optionaler Aktenbezug, Zeitpunkt, Revision und entschlüsselter Inhalt `data`. Noch nicht zugeordnete Anfragen und Zeitfenster nur in der vollständigen Tabelle prüfen. |
| `module_drafts` ab Schema 14 | Eigene Kennung `id`, Konto `author_id`, Akte `patient_id`, Modul `module_id`, Kontingent `parent_id`, Formular `form_id`, Revision, Änderungszeitpunkt und entschlüsselter Inhalt `draft`. Nach Übernahme oder Verwerfen bleibt die Revision mit `draft: null` erhalten. |
| `chart_documents`, `document_decisions` | Metadaten, Dateiname, Quelle, Versionsreihe, Prüfstatus, Neuzuordnung und Entscheidungen. Originalbytes unter `originals/<UUID>.bin` für Freigaben, sonst `quarantine/<UUID>.bin`. |
| `workflow_rules`, `workflow_tasks`, `task_handovers` | Regeln, Aufgaben mit Bearbeitungsstand, auslösendem Ereignis und Übernahmehistorie. Ab Schema 13 enthalten die Regeln auch Bedingung `only_actor`, Benachrichtigung `notify` und Revision. Die Aufgabe enthält `notify` und den Bezug `version_id`. |
| `workflow_versions` ab Schema 13 | Regelkennung `original_rule`, Revision, Ereignis, Aktivierung, Frist, Zuständigkeit, Bedingung, Benachrichtigung, Änderung, Zeitpunkt und verantwortliches Konto. Der technische Verlauf enthält keine Aufgabentitel oder Freitexte. |
| `audit_log`, `audit_head` | Ereignisse in Reihenfolge der Protokollkette und letzter Stand. Der Leser prüft Reihenfolge und Kopf. Die kryptografische Prüfung mit dem Datenschlüssel erfolgt bereits im App-Container. |
| `import_records`, `rehearsal_runs` | Herkunft in `origin` mit Quellkennung, Zeilennummer, Entscheidung und Fingerabdrücken sowie Generalproben in `protocol`. Bei Rückstellungen bleiben Ziel- und Personenkennung leer. Die vollständige Quelldatei getrennt aufbewahren. |
| `pilot_runs` ab Schema 12 | Durchlauf mit verantwortlichem Konto, optionalem Bezug `rehearsal_id`, Phase, Stand und Zeitangaben. In `protocol` stehen Plan, Prüfregister, Tagesabgleiche, Vorfälle und Verlauf. Der Leser prüft die Revisionsfolge, die Bezüge zur Generalprobe sowie die lokalen Konten für Team, Ereignisse und Vorfälle. |

**Modulentwürfe prüfen.** Der Leser kontrolliert, ob `parent_id` auf
ein Kontingent derselben Akte im selben Modul verweist, das Formular
`session` oder `report` dort existiert und die Revision positiv ist.
Unter `draft` steht ein Objekt mit Zwischenwerten oder `null`.
Entwürfe können unvollständig sein. Sie sind von den endgültigen
Einträgen in `module_entries` getrennt und verbrauchen keine Einheiten.

**Aufgabenregeln nachverfolgen.** Für eine neue Aufgabe verweist
`version_id` auf die beim Auslösen wirksame Fassung. Bei Löschung
der Regel bleibt dieser Bezug erhalten und `rule_id` wird leer. Der
Leser prüft die lückenlose Revisionsfolge, den letzten Stand und den
Bezug einer versionierten Aufgabe zu Ereignis, Bedingung und Benachrichtigung.
Für die Übernahme aus Schema 12 kennzeichnet `migrated` die erste bekannte
Fassung ohne handelndes Konto. Bei früher erzeugten Aufgaben bleibt
`version_id` leer, da die ursprüngliche Fassung unbekannt ist.

Der Leser prüft Tabellen, Zeilenzahlen, Größen, Prüfsummen, lokale
Kennungen und Verweise einschließlich patientengebundener Modulbezüge,
Freigabeentscheidungen und Herkunft übernommener Dateien. Das Format folgt
dem **gespeicherten** Stand. Es rekonstruiert keine gelöschten Inhalte
oder nie gespeicherten Zwischenstände. Bei großen Beständen Platz für
das Archiv und Speicher für die Kennungslisten des Lesers einplanen.
Die Ausgabe einer kompletten Tabelle benötigt zusätzlichen Arbeitsspeicher.

Ausgenommen sind Keycloak, Anmeldekennungen des Identitätsdienstes,
laufende Sitzungen, Anmelde- und Abmeldevorgänge des OIDC-Protokolls,
interne Suchindizes, Schlüsselmaterial, zwischengespeicherte Antworten der
Wiederholungslogik, technische Lesepositionen für Ereignisse,
Betriebsdateien, Container-Images und externe Dienste.

## 5 · Ergebnis der Generalprobe

- Unter **Generalprobe → Ausstieg** den Bestand erneut abrufen und
  `beleg.json` auswählen. Die Oberfläche vergleicht Mengen, Gesamtgröße,
  Schema und Version lokal. Ein passender Mengenvergleich allein belegt
  keine Inhaltsgleichheit.
- Die Quellkennungen und Rückstellungen aus beiden Importen mit
  `import_records` vergleichen. Je Testperson Geburtsdatum, Termine,
  Verordnungen, Modulformulare, Entwürfe, Nachträge, Nachweise und
  Originalprüfsummen anhand der Ausgangsdaten prüfen. Geänderte
  Zuordnungen mit der Historie abgleichen.
- Ab Schema 14 zusätzlich einen zuvor gesicherten Sitzungsentwurf
  und einen verworfenen Berichtsentwurf aus dem Labor vergleichen.
  Zuordnung, Revision und zuletzt gespeicherten Inhalt kontrollieren.
  Bei einem verworfenen Entwurf muss der Inhalt leer bleiben.
- Bei einer Pilotsimulation den Plan, die letzte Entscheidung, ungeklärte
  Abgleiche und frühere Unterbrechungen zusätzlich mit dem separat
  gesicherten Protokoll vergleichen. Ein `active` im Archiv beschreibt
  die Phase beim Export. Ein Wiederanlauf aus einer Sicherung erfordert
  eine [gesonderte Entscheidung zur Wiederaufnahme](wiederanlauf.md#5--ausfall-und-ersatzbetrieb).
- Tag 3 erst nach dem gesonderten Test der Rückübernahme in das bisherige
  Verfahren abschließen. Für einen konkreten Hersteller stehen noch
  Exportbeispiel, Zieladapter und Abnahme vor Ort aus. Abweichungen,
  Zuständigkeiten und Nachtests im Protokoll festhalten. Je Prozess
  nur einen führenden Stand zulassen. Bei Rückkehr zu einer früheren
  Sicherung den [Abgleichbogen](ausfallprotokoll.md) verwenden.
