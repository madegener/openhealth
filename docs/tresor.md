# Getrennte Kopie auf dem Tresorhost

Der Sicherungslauf auf dem Praxisserver schreibt eine zweite Kopie in
`replica`. Ein unabhängiger Rechner liest diese Ablage über eine für ihn
schreibgeschützte Einbindung. [vault.py](../scripts/vault.py) prüft
Signaturen und Prüfsummen und übernimmt die Sicherung in seinen eigenen
Speicher. Der Praxisserver erhält weder einen Zugang zu diesem Speicher
noch Anmeldedaten für den Tresorhost.

**Vor einer Abnahme die Trennung am Standort prüfen.** Ein lokaler Test
auf einem einzigen Datenträger belegt die Trennung nicht. Das Skript
kann weder die Berechtigungen eines entfernten Systems noch die physische
Trennung oder die Unveränderbarkeit des Speichermediums nachweisen.

## Voraussetzungen

- Den Tresorhost mit einem eigenen Dienstkonto `openhealth-vault` betreiben.
  Für den Lauf werden Python ab 3.10, Node.js 24 und der geprüfte Stand von
  `scripts/vault.py`, `snapshot.py`, `offline.py`, `release_bundle.py`,
  `host.py`, `host_report.py` und `signature.mjs` im selben
  Skriptordner benötigt. Die Werkzeuge vor der ersten Übernahme eines
  [Pakets ab 1.0.0-rc.1](releasepaket.md) zusammen aktualisieren.
  Der Dienst benötigt weder Docker noch Zugang zu OpenHealth oder Keycloak.
- Das Quellverzeichnis `replica` auf dem Tresorhost als
  `/mnt/openhealth-inbox` nur lesbar einbinden. Quellseitig den lesenden
  Zugriff so zuordnen, dass die privaten Archivdateien für den Abholer
  lesbar bleiben. Keinen Schreibzugriff in Gegenrichtung einrichten.
- Den bestehenden privaten Ordner `/srv/openhealth-vault` auf einem
  anderen Dateisystem dem Dienstkonto mit Modus `0700` zuordnen. Das
  Ziel muss exklusives Umbenennen unterstützen. Unter Linux wird
  `renameat2` verwendet, unter macOS `renamex_np`. Andere Systeme oder
  fehlende Dateisystemunterstützung führen beim Ablegen zum Abbruch.
- Die **öffentlichen** Prüfschlüssel für Software und Sicherung getrennt
  vom Eingang als Kopien von `release.key.pub` und `backup.key.pub`
  nach `/etc/openhealth-vault/release.pub` und
  `/etc/openhealth-vault/backup.pub` übernehmen. Ihre Fingerabdrücke mit
  der hinterlegten vertrauenswürdigen Fassung vergleichen. Private
  Signatur- und Wiederherstellungsschlüssel werden hier nicht benötigt.
- Den lokalen Alarmempfänger als eigenes ausführbares Programm außerhalb
  des Eingangs bereitstellen. Auf dem Tresorhost nur dieses Programm und
  die überwachten Dienste für den Meldeweg voraussetzen. Bei Ausfall
  des Hosts muss ein anderer Rechner den fehlenden Lauf bemerken.

## Erste Übernahme

Im geprüften Quellstand auf dem Tresorhost als Dienstkonto ausführen.
Projekt und Profil müssen mit der Sicherung übereinstimmen.

```sh
python3 -B scripts/vault.py --project openhealth --profile https \
  --inbox /mnt/openhealth-inbox --vault /srv/openhealth-vault \
  --release-key /etc/openhealth-vault/release.pub \
  --verify-key /etc/openhealth-vault/backup.pub \
  --alarm /usr/local/sbin/openhealth-vault-alarm
```

Der Eingang enthält die Ordner `oh-…` sowie
`packages/<SHA-256 von release.json>`. Der Tresor behält dieselben
Kennungen. Bei der Übernahme werden ausschließlich erwartete reguläre
Dateien aus einer Generation in einen privaten Zwischenordner kopiert.
Der Name muss zum signierten Sicherungsstand gehören. Beide Datenbanken,
Konfiguration, bei HTTPS auch Zertifikate, und das passende Softwarepaket
werden auf Vollständigkeit und Integrität geprüft. Die Software wird
dabei weder installiert noch gestartet.

Die Dateien werden mit `0400` und abgeschlossene Ordner mit `0500`
abgelegt. Nur vollständige, geprüfte Generationen erscheinen unter
der endgültigen Kennung. Ein gültiges Paket kann bereits im Tresor
liegen, wenn die zugehörige Generation erst beim nächsten Lauf ankommt.
Bei erneutem Abruf vergleicht der Dienst die bestehende Kopie mit dem
Eingang. **Kein bereits vorhandener Stand wird ersetzt oder gelöscht.**
Das gilt auch bei abweichenden Bytes unter einer gültig signierten,
bereits vergebenen Kennung. Bei Abweichung die betroffene Generation
sperren, eine unbeschädigte Fassung an getrenntem Ziel prüfen und die
Ursache klären. Ältere Stände bleiben für die Wiederherstellung erhalten.

Das Verzeichnis ist weiterhin unter Kontrolle der Tresoradministration.
Der Eigentümer oder ein privilegiertes Konto kann die Rechte wieder
ändern. Für einen darüber hinausgehenden Schutz eine getrennt verwaltete
Aufbewahrungssperre des Speichers oder ein physisch getrenntes,
ausgeworfenes Medium einplanen. Fristen und kontrollierte Löschung liegen
bei den Verantwortlichen vor Ort. Eine automatische Bereinigung gibt es
nicht.

## Zeitplan und Auswertung

Die [Dienstvorlage](../scripts/systemd/openhealth-vault.service) und der
[Timer](../scripts/systemd/openhealth-vault.timer) gehören ausschließlich
auf den Tresorhost. Nach Prüfung von Pfaden, Dienstkonto, Mounts,
Zeitbedarf und Alarmempfänger die Dateien im Dienstverzeichnis von
systemd bereitstellen. Auf diesem Host ausführen.

```sh
systemctl daemon-reload
systemctl start openhealth-vault.service
journalctl -u openhealth-vault.service -n 20
systemctl enable --now openhealth-vault.timer
systemctl list-timers openhealth-vault.timer
```

- Der Timer prüft alle zehn Minuten mit `--incremental` alle neuen und
  die jüngste eingegangene Generation einschließlich der zugehörigen
  Pakete. Geänderte ältere Generationen werden erst im Vollabgleich
  erkannt. Den obigen vollständigen Aufruf ohne `--incremental` zusätzlich
  regelmäßig ausführen, etwa in einem täglichen Wartungsfenster. Zwischen
  den Läufen genügend Zeit für die vollständige Prüfsummenberechnung
  einplanen. Gleichzeitige Läufe auf demselben Ziel blockiert eine Sperre.
- Die Ausgabe enthält `checked` geprüfte Eingänge, `added` neue Stände,
  `snapshotAt` als Sicherungszeit des jüngsten akzeptierten Eingangs und
  `errors`. Alte Stände, die nur noch im Tresor liegen, prüft der
  Vollabgleich außerdem lokal. Ein leerer Eingang bleibt eine Störung.
- Zielwert `--max-age-minutes 60` und Platzreserve `--reserve-mib 1024`
  vor Ort festlegen. Das Alter umfasst die Zeit seit Erfassung der
  Daten auf der Quelle einschließlich Übertragungs- und Prüfzeit.
  Bei zu altem Stand, Ausfall oder Abweichung folgt Rückgabewert 2.
  Das optionale Meldeprogramm erhält die JSON-Meldung über Standardeingabe.
  Auch den Erfolg dieses Programms und den systemd-Dienst überwachen.
- Die [Betriebsübersicht](betrieb.md) der Praxis meldet den Erfolg des
  lokalen Sicherungslaufs einschließlich `replica`. Der Ausgang des
  unabhängigen Abholers wird am Tresorhost separat ausgewertet.
- Nur für isolierte Testdaten mit Demomerkmal oder Profil `offline-test`
  lässt `--lab` Quelle und Ziel auf demselben Dateisystem zu. Im regulären
  Modus werden solche Teststände abgewiesen.

Für den Wiederanlauf den ausgewählten Ordner `oh-…` und das zugehörige
Paket als geprüfte Kopien auf das Ersatzsystem bringen. Die Prüfung
verschlüsselter Bytes im Tresor ersetzt keine Entschlüsselungs- und
Wiederaufbauprobe mit den getrennt verwahrten Identitäten.

Die [Tests](../scripts/vault_test.py) arbeiten mit signierten kleinen
Testdateien. Sie prüfen unter anderem Inhaltsmanipulation, Signaturtausch,
fehlende Zertifikate, Namenskollisionen, Links, Platzmangel und den Erhalt
vorheriger Stände.

```sh
python3 -B -m unittest discover -s scripts -p 'vault_test.py'
```
