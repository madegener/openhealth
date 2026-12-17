# Sitzungsprotokoll · Labor für 15.0

[Roadmap 15.0](roadmap-10-20.md#150--lokale-ki-für-sitzungsprotokolle) · [Lokale Dienste einrichten](ai.md) · [Modellprobe](modellprobe.md)

Die Probe verwendet ausschließlich erfundene Fälle und eigene Testdiktate. Der
persönliche Entwurf gehört zur **allgemeinen Patientenakte**. Bei einer Freigabe
können alle dafür berechtigten Personen den Eintrag lesen. Vertrauliche Inhalte
aus psychotherapeutischen Modulformularen bleiben außerhalb dieser Probe.
Eine Videoverbindung liefert keine Aufnahme. Der Ablauf löst weder
Abrechnung noch Verbrauch einer Therapieeinheit aus.

## Protokoll im Editor erstellen

1. **Patienten → Patientenakte → Neuer Eintrag → Sitzungsprotokoll** öffnen.
   Bei einem vorhandenen Entwurf heißt die Aktion **Entwurf öffnen**.
   **Manuelle Vorlage einfügen** ergänzt die drei Überschriften für Ziel,
   Verlauf und Vereinbarung in der Dokumentation. Dort direkt weiterschreiben.
   Die Vorlage funktioniert auch ohne KI-Recht und ohne laufende Modelldienste.
2. Für die optionale Assistenz sind die Rechte für Lesen und Schreiben in der
   Akte und `core.ai.use` nötig. Die lokale [KI-Konfiguration](ai.md) stellt
   Whisper und Ollama getrennt bereit. Während der Pilotsimulation sind die
   KI-Aufrufe gesperrt.
3. **Testdiktat laden** verarbeitet mit Whisper eine WAV-Datei bis 10 MiB.
   Das Ergebnis anhören, berichtigen und bestätigen. Danach das Diktat direkt
   in die Dokumentation übernehmen oder als Quelle verwenden. Bei Abbruch
   bleibt die Datei auf dem eigenen Gerät. Die App legt keine Audiodatei ab.
4. Bei aktivem Textmodell eine eigene Notiz mit einer Aussage pro Zeile
   eingeben und bei Bedarf bis zu drei freigegebene Akteneinträge auswählen.
   Vollständige Quellen einschließlich Nachträgen prüfen. **Quellen einzeln
   lokal verarbeiten** bestätigen und **Protokoll entwerfen** wählen.
   Pro Quelle sind 6.000 Zeichen und 100 nicht leere Zeilen möglich.
5. Das Modell ordnet Zeilennummern den drei Feldern zu. Die App zeigt nur
   ganze Zeilen aus derselben Quelle, in Originalreihenfolge innerhalb des
   Feldes. Leerzeichen am Zeilenrand und Leerzeilen entfallen. Falsche
   Zuordnungen und Auslassungen bleiben möglich. Nicht zugeordnete Zeilen und
   leere Felder erscheinen separat. Widersprüche, Zeitangaben und
   Verneinungen im Vergleich mit dem vollständigen Original prüfen.
6. Pro Passage korrigieren, verwerfen oder **Am Original geprüft** bestätigen
   und **In Entwurf übernehmen** wählen. Änderungen erfordern eine neue
   Bestätigung. Bei geänderten Quellen oder einem abgelaufenen Prüfbeleg
   die Auswahl erneuern. Übernommene Abschnitte werden an den persönlichen,
   verschlüsselten Entwurf angehängt. Doppelte Überschriften aus mehreren
   Quellen bei der Endkontrolle zusammenführen.
7. Bei Fehlern **Anfrage stoppen** und in der Dokumentation weiterarbeiten.
   Die lokale Berechnung kann noch auslaufen. Ausstehende Antworten ändern den
   Entwurf nicht. Vor **Protokoll schließen** noch benötigte eigene Notizen
   sichern. Der Entwurf lässt sich nach erneuter Anmeldung öffnen. Titel und
   vollständigen Text prüfen. Erst **Eintrag freigeben** veröffentlicht den
   Eintrag innerhalb der Akte.

## Vergleich mit der manuellen Vorlage

Der Versuch orientiert sich an [14.1 bis 14.6](roadmap-10-20.md#150--lokale-ki-für-sitzungsprotokolle).
Das [Messwerkzeug](../server/session-protocol-trial.ts) läuft offline mit
den installierten Projektabhängigkeiten. Die erzeugten Dateien enthalten nur
die eigens hierfür erzeugten Testfälle und deren Auswertungen. Sie gehören
außerhalb der Patientenakte in einen geschützten Arbeitsordner.

```sh
umask 077
LAB="$(mktemp -d)"
node --import tsx server/session-protocol-trial.ts cases > "$LAB/faelle.json"
node --import tsx server/session-protocol-trial.ts plan > "$LAB/paarvergleich.json"
```

- Vorab mit dem Fachteam alle 20 Fälle, erwarteten Angaben (`required`) und
  unzulässigen Ergänzungen (`forbidden`) prüfen. Im Plan unter `hardware` den
  Messrechner und unter `model` Modellfassung und Prüfwert dokumentieren.
- Je Fall zwei getrennte leere Testentwürfe verwenden. Für `manual` die
  Vorlage ausfüllen. Für `assisted` nur die Eingabe `source` als eigene
  Sitzungsnotiz verarbeiten. Die Reihenfolge zwischen den Fällen abwechseln.
  Die Sollangaben und fremde Fälle dürfen dem Modell nicht vorliegen.
- In **Zeitvergleich für Testfälle** vor jedem Durchlauf die Messung starten.
  Wartezeit und Endkontrolle gehören zur Gesamtzeit. Korrekturphasen mit den
  beiden Schaltflächen markieren. Am Ende Messung beenden und `totalMs`,
  `correctionMs` sowie den geprüften vollständigen Text unter `protocol`
  in den Plan übertragen. Der Timer speichert keine Daten. Kritische Fehler,
  etwa eine fremde Person oder erfundene Leistung, führen sofort zum Abbruch.
  Unvollständige Versuche bleiben ohne positive Bewertung.
- Nach Abschluss für zwei unabhängige Fachkräfte jeweils eine leere
  Prüfdatei erzeugen. Beide erhalten die Fälle und die gemessenen Texte.
  Unter `reviewer` ein getrenntes Kürzel eintragen. Zu jedem Text `complete`
  für vollständige Pflichtangaben und `critical` für kritische Fehler jeweils
  mit `true` oder `false` bewerten.

```sh
node --import tsx server/session-protocol-trial.ts review "$LAB/paarvergleich.json" > "$LAB/a.json"
node --import tsx server/session-protocol-trial.ts review "$LAB/paarvergleich.json" > "$LAB/b.json"
# Nach getrennter Prüfung
node --import tsx server/session-protocol-trial.ts compare "$LAB/paarvergleich.json" "$LAB/a.json" "$LAB/b.json"
```

Die Auswertung prüft Reihenfolge und Vollständigkeit der 20 Paare, verschiedene
Prüfkürzel und den gemeinsamen Fingerabdruck der Messdaten. Die tatsächliche
Unabhängigkeit der Beteiligten muss das Fachteam sicherstellen. Eine einzige
kritische Bewertung stoppt den Versuch. Für eine weitere Erprobung müssen beide
Prüfenden vollständige Angaben bestätigen und der Median der Gesamtzeiten mit
Assistenz muss mindestens 20 Prozent unter dem manuellen Median liegen.
`approved` bleibt immer `false`. Es liegen keine Messwerte aus einer
fachlichen Studie oder Nachweise für den Einsatz im Praxisbetrieb vor.

## Technische Prüfung

`POST /api/v1/patients/:id/ai/session` verarbeitet pro Aufruf eine bestätigte
Notiz oder einen freigegebenen Akteneintrag. Der Browser erhält eine Lücke
oder Abschnitte mit Zeilen, Original und jeweils eigenem verschlüsseltem
Prüfbeleg. Der Unterpfad `/accept` prüft Akte, Konto, Sitzung, Berechtigungen,
Quelle, 15 Minuten Gültigkeit, Einmalverwendung und Entwurfsrevision. Neben
`token`, `text`, `revision` und `confirmed: true` ist `corrected` erforderlich.
Das Auditprotokoll enthält weder die Texte noch das Diktat.

```sh
node --import tsx --test server/session-protocol.test.ts server/ai-report.test.ts
```

Mit `TEST_DATABASE_URL` für eine separate Testdatenbank laufen zusätzlich
die PostgreSQL-Prüfungen mit einer lokalen Modellattrappe. Die Beispielzeiten
im Rechentest dienen ausschließlich der Grenzwertprüfung.
