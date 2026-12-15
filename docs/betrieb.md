# Einrichtung und lokale Betriebsübersicht

[host.py](../scripts/host.py) läuft auf dem Compose-Host unabhängig von
Anwendung und Keycloak. Auch bei gestoppter Anwendung kann der Host die
beiden Datenbanken abfragen und das Meldeprogramm starten. Die HTML-Datei
benötigt keinen Webdienst. Der Assistent richtet Konfigurationsdateien ein.
Er verändert weder Betriebssystem, DNS, Zertifikatsvertrauen, Verschlüsselung
noch Zeitserver und startet keine Container.

**OpenHealth 1.0.0-rc.1 ist ein Teststand.** Beide Betriebsarten ausschließlich
mit synthetischen Daten erproben. Der Modus `test` bedeutet Demodaten und
vereinfachte Anmeldung. Der Modus `practice` prüft die vorgesehene
Praxiskonfiguration mit regulärem Realm und HTTPS. Auch ein grüner Status
ist keine Freigabe zur Verarbeitung echter Daten.

## Neue Installation

Python ab 3.10, OpenSSL, Docker mit lokalem Unix-Socket, Compose ab Version 2
und die Werkzeuge aus [Installation](deployment.md) bereitstellen.
Die Befehle im OpenHealth-Verzeichnis ausführen. Für einen isolierten
Einzelplatztest mit der vereinfachten Anmeldung genügt folgender Aufruf.

```sh
python3 -B scripts/host.py init --mode test
```

Dieser Modus verwendet `.env.demo`, Projekt `openhealth-demo`, App-Port
5174 und Keycloak-Port 8182. Eine bestehende Demo direkt mit
`check` prüfen. Für eine neue reguläre Konfiguration einen eigenen
Projektnamen, neue Volumes und neue Vertrauensbeziehungen verwenden.
In einem Terminal fragt der Assistent nach fehlenden DNS-Namen.
Das folgende Einzelplatzbeispiel verlangt, dass beide Namen
auf dem Installationshost jeweils ausschließlich auf `127.0.0.1`
auflösen. Für den LAN-Test die tatsächliche feste private IPv4-Adresse
in DNS und `--bind` verwenden.

```sh
python3 -B scripts/host.py init --mode practice \
  --app-domain praxis.test --login-domain login.test --bind 127.0.0.1
```

1. **Host vorbereiten.** Das Beispiel verwendet die Loopback-Adresse
   für die lokale Inbetriebnahme. Für das Netz die [HTTPS-Anleitung](https.md)
   beachten und an die feste private Adresse binden. Der Assistent prüft
   Namensauflösung, lokalen Docker-Zugang, verfügbare Kapazität,
   Zeitabgleich und Hinweise auf Datenträgerverschlüsselung. Bei Fehlern
   bleibt die Konfiguration aus. Bei Warnungen kann sie zur Vorbereitung
   bereits geschrieben werden. Die offenen Punkte vor dem Betrieb prüfen.
2. **Konfiguration sichern.** `init` verwendet [setup.sh](../scripts/setup.sh)
   und validiert die Compose-Konfiguration vor der Ablage. Die neue
   Einstellungsdatei hat Modus `0600`. Bestehende Dateien, Projekte und
   Standardvolumes werden nicht überschrieben. Den
   [Datenschlüssel](data-protection.md) und die gesamte Konfiguration
   getrennt und geschützt verwahren. Das Startkennwort wird nicht ausgegeben.
3. **Starten.** Den vom Assistenten ausgegebenen Compose-Aufruf nach
   Kontrolle von Projekt, Namen, Adressen und Dateien verwenden.
   Für `practice` lauten die Vorgaben `.env` und `openhealth`. Eine Änderung
   von `SEED_DEMO` in einer bestehenden Installation ändert weder den
   importierten Realm noch die vorhandenen Konten.
4. **Zertifikat beziehen.** Nach dem Start die öffentliche Caddy-CA mit
   dem folgenden Einzelaufruf exportieren. Die Datei darf noch nicht
   bestehen. Die Ausgabe enthält Fingerabdruck und Ablaufdatum. Den
   Fingerabdruck über einen unabhängigen Weg vergleichen und nur das
   geprüfte öffentliche Zertifikat auf die Testgeräte verteilen.

```sh
python3 -B scripts/host.py certificate --mode practice --ca-file openhealth-ca.crt
```

5. **Erste Praxisleitung einrichten.** Die App unter der HTTPS-Adresse
   öffnen und mit `admin@openhealth.local` und dem einmaligen
   `ADMIN_PASSWORD` aus der geschützten Konfiguration anmelden. Dem
   Kennwortwechsel und der Einrichtung des zweiten Faktors folgen.
   Abmelden und erneut anmelden. Bei der separaten Keycloak-Verwaltung
   den [zweiten Verwaltungsweg und die Entfernung temporärer Konten](keycloak-betrieb.md)
   prüfen. Der Hostassistent entfernt keine Konten.
6. **Regelmäßige Sicherung und Alarm aktivieren.** Das Sicherungsskript
   muss einen aktuellen Status für genau dieses Projekt schreiben. Der
   Standort legt Grenzwerte und Empfänger fest. Standardmäßig warnt der
   Monitor beim Fehlen einer bestätigten Zweitkopie, bei fehlgeschlagenem
   Lauf und ab einem Datenalter von mehr als 60 Minuten. Maßgeblich ist
   der erfasste Stand `snapshotAt`, nicht die Fertigmeldung. Einen
   unabhängigen [Tresorhost](tresor.md) zusätzlich prüfen. Für
   [Sicherung, Paket und Alarmprobe](wiederanlauf.md) das gewählte
   Projekt, das Profil `https` und die tatsächlichen Speicherpfade
   übernehmen. Das Beispiel folgt der
   [Konfigurationsvorlage](../scripts/backup.example.json).
7. **Einrichtung nachprüfen.** Die laufenden Dienste mit `check` prüfen.
   Die SQL-Prüfung sucht die initiale, verknüpfte und aktive Praxisleitung
   und bei regulärem Betrieb eine Anmeldung mit hinterlegtem zweitem
   Faktor ohne offene Einrichtungsschritte. Zusätzlich prüft sie den
   vorgesehenen Anmeldeablauf und temporäre Masterkonten im mitgelieferten
   Keycloak-Schema. Die Probe auf dem konkreten Gerät bleibt erforderlich.

```sh
python3 -B scripts/host.py check --mode practice \
  --backup-status /var/lib/openhealth-status/latest.json \
  --storage /srv/openhealth-backups --storage /mnt/openhealth-inbox
```

Die [Wartungsansicht](wartung-uebergabe.md) übernimmt eine reduzierte Fassung des Berichts und zeigt den letzten erfolgreichen Wiederanlauf getrennt an. Bei ausgefallener Anwendung bleibt die lokale Statusdatei verfügbar.

## Was der Monitor prüft

`monitor` führt eine einzelne Messung aus. Anders als bei der
Ersteinrichtung darf eine andere aktive Praxisleitung die Zuständigkeit
übernommen haben. Für die laufende Überwachung das Kommando regelmäßig
auf dem Host starten.

```sh
python3 -B scripts/host.py monitor --mode practice \
  --backup-status /var/lib/openhealth-status/latest.json \
  --storage /srv/openhealth-backups --storage /mnt/openhealth-inbox \
  --output /var/lib/openhealth-monitor \
  --alarm /usr/local/sbin/openhealth-alarm
```

| Messung | Bedeutung und Grenzen |
| --- | --- |
| Host und Speicher | Freier Platz für Konfiguration, Docker unter Linux, beide Datenbankvolumes, Verzeichnis der Statusdatei und zusätzliche Ziele per `--storage`. Vorgabe `--min-free-gib 5` pro Ziel. Ein vorhandener Ordner allein belegt keine korrekte Einbindung des Sicherungsmediums. |
| Verschlüsselung | Unter Linux prüft der Assistent mit `findmnt` und `lsblk` einfache Geräteketten auf einen Verschlüsselungslayer. Unter macOS wird für das Volume der Benutzerordner der FileVault-Status abgefragt. Für Docker-VM, komplexe Datenträger und nicht erkannte Fälle sind getrennte Nachweise nötig. |
| Zeit | `timedatectl` muss unter Linux aktive Synchronisation melden. SQL-Zeit und Host dürfen weniger als 15 Sekunden voneinander abweichen. Bei fehlender automatischer Erkennung, etwa unter macOS, die tatsächliche Zeitquelle separat kontrollieren. |
| HTTPS und DNS | Die integrierte Caddy-Variante verlangt zwei verschiedene DNS-Namen ohne Pfad oder Port und eine eindeutige private Bindung. Verbindung nur zur geprüften IP mit TLS-Namensprüfung und der angegebenen einzelnen CA. Warnung bei weniger als 30 Tagen Restlaufzeit der CA oder bei bis zu `--cert-warning-hours 2` Stunden für Dienstzertifikate. |
| Anwendung und Anmeldung | Erwartete Antwort von `/api/v1/health` und erwarteter Aussteller der OIDC-Metadaten. Bei regulärer Einrichtung ist fehlendes HTTPS ein Fehler. Die lokale Demo prüft HTTP auf Loopback. |
| Container und Datenbanken | Compose-Zustand und Bereitschaft der Dienste, separater SQL-Lesezugriff in beiden Datenbanken, auch wenn die API ausfällt. Die Abfragen verwenden Nur-Lese-Transaktionen und eine kurze Zeitgrenze. |
| Warteschlangen | Meldung bei mindestens 50 Prozent belegter PostgreSQL-Benachrichtigungswarteschlange oder mehr als `--max-lag 500` Ereignissen Rückstand je registriertem Empfänger. Anzahl offener Aufgaben und ungeprüfter oder gesperrter Dokumente als Information. |
| Sicherung | Statusdatei `latest.json` mit privater Leseberechtigung, passendem Projekt und Zeitangaben mit Zeitzone. Vorgabe `--max-backup-minutes 60`. Bei einem fehlgeschlagenen Lauf bleibt der letzte erfasste Erfolg sichtbar. Die Anzeige selbst prüft weder Entschlüsselung noch Wiederherstellung. |

Für abweichende Standorte `--root`, `--env-file`, `--project`,
`--ca-file` und bei Bedarf mehrfach `--compose` für zusätzliche
Compose-Dateien angeben. Bei HTTPS wird der Caddy-Zusatz automatisch
verwendet. Eine im Installationsordner vorhandene `pinned.json` wird
als letzte Datei eingebunden. Der Assistent liest die einfachen
`NAME=Wert`-Zeilen der erzeugten Konfiguration. Er wertet keinen
Shellcode aus. Doppelte Namen und Docker- oder Compose-Überschreibungen
sind in dieser Datei nicht vorgesehen.

## Lokale Anzeige und Meldeweg

Die Dateien `index.html` und `status.json` liegen ohne `--output` bei
`monitor` unter `output/monitor/<Projekt>`. Ein eigener Zielordner muss
dem Dienstkonto gehören und Modus `0700` haben. Die Dateien werden
einzeln atomar und mit Modus `0600` bereitgestellt. Die HTML-Ansicht
lokal öffnen. Sie lädt die Datei minütlich neu und kennzeichnet
Messungen nach fünf Minuten als veraltet. Ohne JavaScript bleibt der
Hinweis auf ungeklärte Aktualität sichtbar. Die Ansicht benötigt
keinen Zugriff auf die Datenbanken, das Netzwerk oder Anmeldeinformationen.

- **Rückgabewert 0** bedeutet erfolgreiche Messung. Hinweise auf Grenzen
  der Demo bleiben sichtbar. **1** meldet Prüfpunkte, **2** eine Störung.
  Mit `--json` wird die Konsolenausgabe maschinenlesbar.
- Das optionale, ausführbare Programm nach `--alarm` erhält bei 1 oder 2
  die Messung als JSON über die Standardeingabe. Es muss unter absolutem
  Pfad liegen, dem aufrufenden Konto oder root gehören und darf weder
  gruppen- noch weltweit beschreibbar sein. Es erhält keine Kennwörter
  oder klinischen Inhalte. Die Meldung enthält Projektname und aggregierte
  Zähler. Die Weiterleitung bleibt beim lokalen Betreiber. Fehlende
  Rückmeldung nach zehn Sekunden oder ein Fehler führt zu Status 2.
- Für den Funktionstest dem Befehl `--test-alarm` hinzufügen. Der
  erwartete Rückgabewert ist dann 2. Ankunft beim
  vorgesehenen lokalen Empfänger kontrollieren und die Messung ohne
  Testalarm wiederholen. Keine echten Empfänger vor einer abgestimmten
  Alarmübung verwenden. Bei geplanten Unterbrechungen den Meldeweg und
  die erwartete Dauer vorab abstimmen. Erkennt der Monitor die aktive
  Sperre `running.lock` neben `latest.json`, verschiebt er die SQL-Abfragen
  auf die nächste Messung. Während der ersten fünf Minuten der Sperre
  sind erwartete Unterbrechungen von App, Anmeldung und Proxy als
  Hinweise sichtbar. Für eine länger bestehende Sperre oder einen
  unklaren Zeitstempel wird alarmiert. Fehlende Sicherungsstände,
  Docker-Ausfall, ausgefallene Datenbankcontainer und Hostprobleme
  bleiben auch während der kurzen Unterbrechung Störungen.
- Einen Stillstand des gesamten Hosts kann ein lokaler Prozess nicht
  melden. Auf einem unabhängigen Gerät den Eingang der Messungen und
  dessen Ausbleiben überwachen. Den Meldeweg auch bei stillstehender
  Anwendung und ausgefallenem Docker prüfen.

### Regelmäßige Messung mit systemd

[Service](../scripts/systemd/openhealth-monitor.service) und
[Timer](../scripts/systemd/openhealth-monitor.timer) sind Vorlagen
für Linux. Vor Verwendung Konto, Pfade, Speicherziele und lokales
Meldeprogramm anpassen. Das ausführende Konto benötigt lesenden Zugriff
auf Konfiguration und Status sowie Zugriff auf Docker. Docker-Zugriff ist
weitreichend. Die privaten Wiederherstellungsidentitäten bleiben getrennt
vom Host. Die Vorlagen aktivieren sich nicht selbst.

Nach lokaler Prüfung die beiden Dateien im Dienstverzeichnis von
systemd bereitstellen und den ersten Lauf kontrollieren.

```sh
systemctl daemon-reload
systemctl start openhealth-monitor.service
journalctl -u openhealth-monitor.service -n 25
systemctl enable --now openhealth-monitor.timer
systemctl list-timers openhealth-monitor.timer
```

Die [automatisierten Tests](../scripts/host_test.py) prüfen unter anderem
eine lokale TLS-Verbindung mit temporärer CA, unpassende Zertifikatsnamen,
eine gestoppte Anwendung, falsche Projektzuordnung, fehlende oder alte
Sicherungsstände und die Übergabe an ein lokales Testprogramm.

```sh
python3 -B -m unittest discover -s scripts -p 'host_test.py'
```
