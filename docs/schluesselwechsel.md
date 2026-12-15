# Datenschlüssel in einer Betriebspause wechseln

OpenHealth 4.0.0-alpha.1 · Schema 17 · [Umfang der Feldverschlüsselung](data-protection.md)

Dieser Ablauf wechselt den Datenschlüssel der Anwendung. Die Schlüssel für
die Sicherungsarchive, die Signatur, TLS und Keycloak bleiben unverändert.
Die Anwendung steht bis zum erfolgreichen Abschluss oder einem bestätigten
Abbruch still. Die Dauer hängt von der Menge der Dokumente und
Protokollereignisse ab. Ausschließlich mit erfundenen Labordaten üben.

Das Werkzeug dieser Fassung setzt Schema 17 voraus. Auf einem
früheren Stand das zum damaligen Softwarepaket gehörende Verfahren
verwenden. Vor einer Aktualisierung den vollständigen bisherigen
Stand sichern. Die Migration auf Schema 17 und der Schlüsselwechsel
sind getrennte Schritte.

## Vorbereiten

Für Schema 17 eine gespeicherte [Übergabeliste](wartung-uebergabe.md),
eine [Messung](geraeteadapter.md) und eine [Telefonanfrage](terminportal.md) mit zugehörigem
Termin und einen freigegebenen [Übungsplan](uebungen.md) anlegen. Den
Zugriff und die Zuordnung vor und nach dem Wechsel prüfen. Das Werkzeug
verschlüsselt auch `extension_records.encrypted` neu. Bestehende
Übergabedateien besitzen eigene Schlüssel. Offene Vorschauen vor dem
Wechsel abschließen oder verwerfen.

Für die Probe mit [Psychotherapie 1.2.0](psychotherapie.md) vor der
Betriebspause im Testkonto einen erfundenen Sitzungsentwurf über
**Behalten und schließen** sichern und einen Berichtsentwurf verwerfen.
Die Zuordnung zu Konto, Testperson und Serie sowie den erwarteten
Speicherzustand für den Abgleich festhalten. Keine Entwurfstexte ins
Wartungsprotokoll übernehmen.

1. Den Zugriff auf den Wartungsrechner beschränken. Die neue Schlüsseldatei
   auf einem geschützten, nur für die verantwortliche Person zugänglichen
   Datenträger bereitstellen. Sie enthält eine Zeile mit 64 Hexzeichen aus
   32 zufälligen Bytes. Den Schlüssel getrennt verwahren und die
   Wiederbeschaffung prüfen. Keine Kopie in Git, Tickets oder Terminalprotokollen.
2. Freien Platz für eine zweite verschlüsselte Fassung aller Nutzdaten,
   PostgreSQL-Transaktionen, Index und WAL einplanen. Den Zeitplan für
   Sicherungen anhalten und laufende Sicherungen beenden lassen.
3. Das bisherige [Softwarepaket, beide Datenbanken und die Konfiguration](wiederanlauf.md) mit
   dem alten Schlüssel aufbewahren. Einen zusammengehörigen Stand mit
   `backup --hold` erzeugen und die getrennte Kopie prüfen. Alle App- und
   Keycloak-Instanzen müssen gestoppt sein. Nur die beiden Datenbanken
   laufen weiter. Bei unklarer Sicherung oder weiteren Schreibzugriffen
   hier abbrechen.
4. Den früheren Schlüssel so lange wie die zugehörigen Archive zugänglich
   halten. Den Zugriff auf beide Generationen getrennt regeln. Nach einem
   Schlüsselwechsel können ältere Datenbankstände nur mit dem jeweils
   passenden Stand der Konfiguration wiederhergestellt werden.

Das folgende Bash-Beispiel setzt die abgeglichene Projektbezeichnung, die
lokale Konfiguration im Installationsverzeichnis und das Quellverzeichnis
mit den Wartungswerkzeugen voraus. Die Namen vor Ort anpassen. Eine
Datei zur Schlüsselgenerierung nur neu und ohne Überschreiben anlegen.

```bash
umask 077
keyfile=/geschuetzt/wechsel/openhealth-neu.key
(set -C && openssl rand -hex 32 > "$keyfile")
```

Den nächsten Schritt erst nach Sicherung dieser neuen Datei ausführen.
Die Parameter müssen zum laufenden Compose-Projekt passen. Das Beispiel
verwendet `https`. Im lokalen Testprofil `profile=local` wählen. Wenn
ein Wiederanlauf eine `pinned.json` erzeugt hat, muss Compose die Datei
ebenfalls verwenden. Im Prozessumfeld gesetzte gleichnamige Variablen
können die Werte in der Konfiguration übersteuern. Eine saubere
Wartungsshell verwenden und keine Shell-Ablaufverfolgung einschalten.

```bash
root=/opt/openhealth
project=openhealth
profile=https
envfile="$root/.env"
dc=(docker compose --project-directory "$root" -p "$project" --env-file "$envfile" -f "$root/compose.yaml")
if [[ "$profile" != local ]]; then dc+=(-f "$root/compose.$profile.yaml"); fi
if [[ -f "$root/pinned.json" ]]; then dc+=(-f "$root/pinned.json"); fi
maintenance=("${dc[@]}" run --rm --no-deps --pull never -T app node dist/server/rotate.js)

python3 -B scripts/ops.py backup --config /etc/openhealth/backup.json --hold
```

## Stand prüfen, wechseln und fortsetzen

Der Befehl liest den alten Schlüssel aus der bisherigen Konfiguration und
den neuen ausschließlich über die Standardeingabe. Status, Schlüsseldatei
und Konfiguration vor der Übernahme getrennt prüfen.

```bash
"${maintenance[@]}" --status < "$keyfile"
```

| Status | Nächster Schritt |
| --- | --- |
| `ready` | Der bisherige Schlüssel passt zum Datenbankstand. Den geprüften Wechsel beginnen. |
| `paused` | Die Vorarbeiten wurden unterbrochen. Nur mit derselben Kombination von altem und neuem Schlüssel fortsetzen oder mit dem bisherigen Schlüssel abbrechen. |
| `complete` | Die Datenbank verwendet bereits den neuen Schlüssel. Jetzt die Konfiguration übernehmen. |
| Fehler | Keine Dienste freigeben. Datenbank, Projekt, Schlüssel, Protokoll und Sicherung prüfen. |

Für die Probe nach dem ersten geschriebenen Stapel absichtlich pausieren.
Der Zwischenstand bleibt nach Prozessende erhalten. Der reguläre
Anwendungsstart ist auch in dieser Pause blockiert.

```bash
"${maintenance[@]}" --pause-after=1 < "$keyfile"
"${maintenance[@]}" --status < "$keyfile"
```

Für den vollständigen Durchlauf oder zum Fortsetzen denselben Aufruf
ohne Pause verwenden. Wenn die Abschlussmeldung nach einer Unterbrechung
fehlt, zuerst erneut den Status abfragen.

```bash
"${maintenance[@]}" < "$keyfile"
"${maintenance[@]}" --status < "$keyfile"
```

Bei `paused` kann die verantwortliche Person alternativ mit
`"${maintenance[@]}" --abort` und dem bisherigen Schlüssel die vorbereiteten
Kopien verwerfen. Nach der Ausgabe `aborted` und erneuter Prüfung auf
`ready` ist der frühere Stand wieder startbar. Bei `complete` ist ein
Abbruch ausgeschlossen. Für eine Rückkehr dann den geprüften früheren
Stand auf einem getrennten leeren System wiederherstellen und spätere
Vorgänge abgleichen. Die Wartungstabellen niemals von Hand löschen.

## Konfiguration übernehmen und prüfen

Nur im Zustand `complete` die bisherige Datei ersetzen. Das Werkzeug
erwartet eine private reguläre Datei mit genau einer Schlüsselzeile
im Format des Einrichtungsprogramms und prüft das Ergebnis über Compose.
Das ausführende Konto muss Eigentümer der Datei sein. Die Konfigurationsdatei
und die Schlüsseldatei benötigen Modus 0600. Bei einer unterbrochenen
Dateiübernahme zunächst den tatsächlichen Konfigurationsstand prüfen.
Die Statusabfrage oben setzt die alte Konfiguration voraus.

```bash
python3 -B scripts/rotate-config.py --root "$root" --project "$project" \
  --profile "$profile" --env "$envfile" --key-file "$keyfile"
```

Nach der Erfolgsmeldung `updated` die Dienste mit der neuen Konfiguration
neu erstellen lassen.

```bash
"${dc[@]}" up -d --wait --wait-timeout 300 --pull never --no-build
```

Bei der [Probe mit Modulentwürfen](modulentwuerfe.md) vor der
Wiederfreigabe dasselbe Testkonto anmelden und dieselbe Serie öffnen.
Unter **Sitzung dokumentieren** den gespeicherten Inhalt abgleichen.
**Bericht erstellen** muss ohne den verworfenen Text öffnen. In einem
zweiten berechtigten Testkonto dürfen keine fremden Entwürfe erscheinen.
Ein bereits erzeugter [Offline-Gesamtausstieg](ausstieg.md) bleibt
unverschlüsselt und muss weiterhin separat geschützt werden.

Vor der Wiederfreigabe die Anmeldung, Protokollprüfung, Patientensuche,
eine Akte samt Termin und Serie sowie einen bekannten Anhang mit Prüfsumme
abgleichen. Bei einer Pilotsimulation vor und nach dem Wechsel Phase,
Prüfregister, Tagesabgleich und Vorfälle vergleichen. Eine neue
vollständige Sicherung und getrennte Kopie anlegen,
Sicherungszeitplan und Alarmierung wieder aktivieren. Den alten und neuen
Stand unabhängig in leeren Testumgebungen erproben. Wartungszeit,
verantwortliche Person, letzte alte Sicherung, erste neue Sicherung und
Ergebnis festhalten. Schlüsselwerte aus dem Bericht heraushalten.

## Was während der Rotation passiert

Der [Rotationsdienst](../server/rotation.ts) sperrt sich gegenseitig mit
laufenden App-Instanzen dieser Version. Die verbindliche Sperre bleibt über
einen geschützten Kontrollwert und die Wartungstabelle auch nach einem
Prozessabbruch erhalten. Jeder vollständige Stapel bleibt als verschlüsselte
Kopie erhalten. Dokumente und Durchläufe der Generalprobe und der
Pilotsimulation werden einzeln verarbeitet. Bis zur endgültigen
Transaktion bleiben die bisherigen Nutzdaten unverändert.

Der Abschluss vergleicht die entschlüsselten Quell- und Zielwerte und
kontrolliert die Größe und Prüfsumme der Dokumente. Er aktualisiert
Patientensuchindex, geschützte Felder, Entwürfe, Terminnotizen, Absagen,
Verknüpfungen, Ausnahmezugriffe, Nachträge, Dokumentdateien und Prüfungen,
Modulwerte, Importherkunft, Prüfprotokolle der Generalprobe, Pilotpläne
einschließlich Verlauf sowie gespeicherte Antworten. Die Ereigniskette und Lesepositionen
werden geprüft und mit dem neuen Schlüssel neu versiegelt. Die Positionen
bleiben erhalten. Bereits extern verwahrte Protokollprüfwerte gehören
weiterhin zum alten Stand.

Bei `module_drafts` bindet der Dienst die Verschlüsselung des Inhalts
an Konto, Akte, Modul, Kontingent, Formular und Revision. Beim Wechsel
bleibt diese Zuordnung erhalten. Gelöschte Entwurfsinhalte bleiben
leer, der Versionszähler bleibt bestehen. Die
[Entwurfsprüfungen](../server/modules/quota-drafts.test.ts) vergleichen
erhaltene und verworfene Entwürfe nach dem Schlüsselwechsel.

Alle lokalen Sitzungen und offenen Anmeldevorgänge verfallen. Bisherige
Vorgangskennungen bleiben gegen erneutes Schreiben reserviert. Der Wechsel
ersetzt keinen separaten Entzug von Keycloak-Zugängen bei Geräteverlust.
Die [Tests](../server/rotation.test.ts) prüfen Unterbrechung, Fortsetzung,
Abbruch, falsche Schlüssel und beschädigte Daten. Sie decken keinen
physischen Ausfall des Servers oder eine kompromittierte Schlüsselverwahrung ab.
