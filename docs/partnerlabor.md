# Quartalsabrechnung und Telematik im Offline-Labor

Das [Laborprogramm](../scripts/partner-lab.mjs) dient der Vorbereitung
zweier getrennter Partnerproben aus [Kapitel 13](../ROADMAP.md#13-datenaustausch-abrechnung-und-ti).
Es liest lokale Testdateien und schreibt ausschließlich in die angegebenen
Arbeitsverzeichnisse. Es öffnet weder eine Verbindung zur Praxisdatenbank
noch einen Übertragungsweg. Die [Community-Werkzeuge](community.md) sind
davon unabhängig.

**Nur erfundene Testkennungen und Übungsdaten verwenden.** Die Fallprüfung
verwendet frei erfundene Positionen und Regeln. Die TI-Probe enthält nur
Kennungen und Ereignisse. Eine Arbeitsdatei ist nicht einreichbar.
Es entstehen keine Nachrichten, Befunde oder Verordnungen.

Für alle Befehle in derselben Shell vom Projektverzeichnis aus arbeiten.
Node.js 24 und die installierten Projektabhängigkeiten genügen.

```sh
umask 077
LAB="$(mktemp -d)"
mkdir -m 700 "$LAB/ti"
```

## 1. Quartalsprobe für den EBM-Arbeitsablauf

### Zwei Fälle anlegen und prüfen

```sh
node scripts/partner-lab.mjs ebm example --quarter 2026-Q4 --out "$LAB/faelle.json"
node scripts/partner-lab.mjs ebm check --file "$LAB/faelle.json"
```

Die Vorlage hat zwei fiktive Fälle und drei Zeilen. Die zweite Zeile enthält
absichtlich drei Einheiten der Position `TEST-C`. Der Prüflauf meldet
`MENGE` für `TEST-ZEILE-0002`. Bei offenen Punkten endet der Befehl
`ebm check` mit Status 2. Status 1 bedeutet einen Fehler bei den Eingaben,
dem Dateizugriff oder dem Ablauf. Status 0 bei `ebm check` bedeutet, dass
die Prüfliste des Labors leer ist.

Die [Regeln](../scripts/partner-lab-ebm.mjs) tragen den Versionsstand
`TEST-REGELN-1`. Es sind Beispiele für die Handhabung von Fehlern.

| Regel | Prüfbedingung in dieser Probe |
|---|---|
| FALL-FEHLT | Die Fallkennung einer Zeile fehlt im Fallverzeichnis. |
| ANDERES-QUARTAL | Der Kalendertag liegt außerhalb des gewählten Quartals. |
| POSITION-UNBEKANNT | Nur TEST-A, TEST-B und TEST-C sind definiert. |
| MENGE | A und B erlauben jeweils eine Einheit, C höchstens zwei. |
| DOPPELT | Dieselbe Position kommt am selben Tag für dieselbe Testperson mehrfach vor, auch über mehrere Fälle hinweg. |
| KOMBINATION | A und B kommen am selben Tag für dieselbe Testperson vor. |
| BASIS-FEHLT | Zu C fehlt A am selben Tag für dieselbe Testperson. |
| KEINE-ZEILEN | Alle Zeilen wurden aufgehoben. |

### Korrigieren, Arbeitsdatei erstellen und vergleichen

Für `SHA` den angezeigten Wert `sha256` nach Prüfung des betreffenden
Stands einsetzen. Die Korrektur lässt das Original unverändert. Sie führt
in der neuen Datei eine Liste der Änderungen mit Bezug zur jeweiligen
Vorversion. Ein veralteter Prüfwert sperrt den nächsten Schritt.

```sh
SHA='Prüfwert aus dem ersten Durchlauf'
node scripts/partner-lab.mjs ebm correct --file "$LAB/faelle.json" \
  --confirm "$SHA" --id TEST-ZEILE-0002 --field units --value 2 \
  --out "$LAB/korrigiert.json"
node scripts/partner-lab.mjs ebm check --file "$LAB/korrigiert.json"
```

Erwartet werden Revision 1, zwei Fälle, drei aktive Zeilen, vier Einheiten
und eine leere Liste `issues`. Für die Arbeitsdatei den **neuen**
Prüfwert einsetzen.

```sh
SHA='Prüfwert der korrigierten Fassung'
node scripts/partner-lab.mjs ebm export --file "$LAB/korrigiert.json" \
  --confirm "$SHA" --out "$LAB/arbeit.json"
node scripts/partner-lab.mjs ebm compare --file "$LAB/korrigiert.json" \
  --work "$LAB/arbeit.json"
```

Die Arbeitsdatei `openhealth-ebm-work-v1` gruppiert aktive Zeilen je Fall.
Sie enthält die Merkmale `synthetic: true`, `submission: false`, Prüfergebnis
und Quellprüfwert. Der Vergleich erzeugt den Sollinhalt erneut. Stimmen
die Inhalte überein, ist `workSha256` bei beiden Aufrufen gleich.
Die Hashwerte beziehen sich auf die kompakte JSON-Darstellung im Programm.
Sie sind keine Unterschrift. Die Quelldatei mit ihrer Änderungsliste immer
separat aufbewahren.

Weitere Korrekturen können `date` (Kalendertag), `visit` (Testfall),
`code` (Testposition) und `units` (ganze Anzahl) ändern.
`--field void --value TEST-FEHLER` hebt eine falsche Zeile auf.
Die nächste Korrektur auf die zuletzt geprüfte Datei anwenden und für
`--out` einen neuen Dateinamen wählen. Pro Probe sind bis zu 100 Fälle,
500 Positionen und 100 Änderungen vorgesehen.

## 2. TI-Ereignisse mit Testsignatur

### Getrennte Verfahren und Ziele

```sh
node scripts/partner-lab.mjs ti routes
node scripts/partner-lab.mjs ti keys --out "$LAB/ti-test.key"
```

Die [Simulation](../scripts/partner-lab-ti.mjs) erzeugt ein eigenes
Ed25519-Testschlüsselpaar. Der öffentliche Prüfteil endet auf `.pub`.
Ausschließlich die für diese Probe erzeugten Testschlüssel benutzen.
Keine Betriebsgeheimnisse, Identitätskarten, Zertifikate oder echten
Empfängeradressen eintragen.

| Aktion | Ziel im Labor | Was die Prüfung abdeckt |
|---|---|---|
| `kim-receive` | `TEST-PRAXIS-01` | Eingangsereignis der eigenen Testpraxis zuordnen |
| `kim-send` | `TEST-KIM-01` oder `TEST-KIM-02` | Zwei mögliche Testempfänger unterscheiden |
| `epa-read`, `epa-write` | `TEST-EPA-01` | Lese- und Schreibauftrag separat bestätigen |
| `rezept-create`, `rezept-cancel` | `TEST-ERP-01` | Erstellungs- und Stornoereignis separat prüfen |

Die Zuordnungen sind frei gewählt. Jeder Auftrag verwendet eine neue
Kennung der Form `TEST-VORGANG-0001`. Für Aufträge sind ausschließlich
Personenkennungen der Form `TEST-PERSON-0001` geeignet.
Ein Stornoereignis ändert keinen früheren Testauftrag.

### Empfänger ansehen und bestätigen

```sh
ID=TEST-VORGANG-0001
node scripts/partner-lab.mjs ti new --store "$LAB/ti" --id "$ID" \
  --key "$LAB/ti-test.key.pub" --person TEST-PERSON-0001 \
  --action kim-send --recipient TEST-KIM-02
node scripts/partner-lab.mjs ti status --store "$LAB/ti" --id "$ID" \
  --key "$LAB/ti-test.key.pub"
```

Im Zustand **PRÜFUNG** Kennung, Testperson, Aktion, Ziel und
Schlüsselfingerabdruck `anchor` kontrollieren. Für den nächsten Aufruf
`sha256` aus dem letzten geprüften Stand einsetzen und das Ziel erneut
eingeben. Zum Negativtest die zweite Zielkennung durch `TEST-KIM-01`
ersetzen. Der abgelehnte Versuch verändert den Auftrag nicht.

```sh
SHA='Prüfwert des kontrollierten Auftrags'
node scripts/partner-lab.mjs ti approve --store "$LAB/ti" --id "$ID" \
  --key "$LAB/ti-test.key" --recipient TEST-KIM-02 --confirm "$SHA"
```

### Rückmeldung und Wiederholung prüfen

Die Ausgabe zeigt jetzt **FREIGEGEBEN**. Jeder weitere Befehl braucht
den aktuellen Prüfwert des Vorgangs. Die folgenden Resultate sind jeweils
Eingaben der Testperson. Es erfolgt kein Versand.

```sh
SHA='Prüfwert nach der Freigabe'
node scripts/partner-lab.mjs ti attempt --store "$LAB/ti" --id "$ID" \
  --key "$LAB/ti-test.key" --confirm "$SHA" --result unknown
SHA='Prüfwert im Zustand ABGLEICH'
node scripts/partner-lab.mjs ti reconcile --store "$LAB/ti" --id "$ID" \
  --key "$LAB/ti-test.key" --confirm "$SHA" --result missing
SHA='Prüfwert im Zustand WIEDERHOLBAR'
node scripts/partner-lab.mjs ti attempt --store "$LAB/ti" --id "$ID" \
  --key "$LAB/ti-test.key" --confirm "$SHA" --result success
node scripts/partner-lab.mjs ti status --store "$LAB/ti" --id "$ID" \
  --key "$LAB/ti-test.key.pub"
```

Erwartet werden **BESTÄTIGT**, zwei Versuche und `network: false`.
Die Laborereignisse sind einzeln signiert, einschließlich Bezug auf den
jeweiligen Vorzustand. Beim Lesen prüft das Programm die Reihenfolge,
den Testschlüssel und die Signaturen. Das lokale Verzeichnis und frühere
Prüfwerte vor Überschreiben schützen. Die Signaturen allein erkennen
keine Rücksetzung des vollständigen Verzeichnisses auf eine alte Kopie.

| Eingabe | Folge |
|---|---|
| `attempt --result success` | Bestätigt, weitere Versuche gesperrt. |
| `attempt --result rejected` | Abgelehnt und abgeschlossen. |
| `attempt --result unavailable` | Wiederholbar bis zur Obergrenze von drei Versuchen. |
| `attempt --result unknown` | Erst abgleichen, Wiederholung und Abbruch bleiben gesperrt. |
| `reconcile --result matched` | Testgegenstelle bestätigt den Vorgang im Szenario. Kein weiterer Versuch. |
| `reconcile --result missing` | Wiederholung möglich, falls weniger als drei Versuche verbraucht sind. |
| `stop` mit Schlüssel, Speicherort, ID und Prüfwert | Abbruch vor Freigabe, vor dem ersten Versuch oder im Zustand WIEDERHOLBAR. |

## Übergang zur Partnerprüfung

Die [automatischen Tests](../server/partner-lab.test.ts) prüfen ausschließlich
die beschriebenen Laborregeln und Zustände. Zum Wiederholen
`node --import tsx --test server/partner-lab.test.ts` ausführen.

Für einen externen Prüfplan vorab je Verfahren den Partner, technischen
Versionsstand, Testzugang, zulässige Prüfdaten, erwartete Rückmeldungen,
Abbruchweg, Nachweis und Zuständigkeit festlegen. Dazu die
[Zertifizierungsinformationen der KBV](https://www.kbv.de/infothek/ita/zertifizierung)
und die [Übersicht der gematik für Primärsysteme](https://fachportal.gematik.de/zulassung/zulassungs-und-bestaetigungsuebersichten/primaersysteme)
heranziehen. Die Programme bilden weder EBM-Bestimmungen oder ein KVDT-Prüfmodul
noch TI-Protokolle, Einwilligungen, echte Empfängerprüfungen oder qualifizierte
Signaturen ab. Eine externe Erprobung und fachliche Abnahme stehen aus.
