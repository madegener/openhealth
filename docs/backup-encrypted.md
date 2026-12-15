# Verschlüsselte Archivpaare bis 0.4

**Altverfahren.** Diese Anleitung dient der Übernahme früherer Sicherungen.
Für Version 0.5 die [Anleitung zu Sicherung und Wiederanlauf](wiederanlauf.md)
verwenden. Vor einer letzten Sicherung eines alten Stands Änderungen
unterbinden und App sowie Keycloak für beide Abzüge anhalten.

Die beiden PostgreSQL-Datenbanken werden getrennt ausgelesen und direkt
in [age](https://github.com/FiloSottile/age) verschlüsselt. Der Praxisserver
braucht zum Sichern nur die öffentlichen Empfängerschlüssel. Den privaten
Schlüssel an einem anderen, geschützten Ort aufbewahren. Die Skripte
benötigen Bash, Docker Compose, age und `sha256sum` oder `shasum`.

## Schlüssel einrichten

Auf einem getrennten, vertrauenswürdigen Rechner mit age und age-keygen
eine neue Schlüsseldatei erstellen und die öffentliche Empfängerliste
ableiten. Nur die zweite Datei auf den Sicherungsrechner übertragen.

```sh
umask 077
age-keygen -o openhealth-recovery.txt
age-keygen -y openhealth-recovery.txt > recipients.txt
```

Die Empfängerliste vor Änderungen schützen. Jede aufgeführte Identität
kann entschlüsseln. Die Wiederherstellbarkeit vor dem ersten planmäßigen
Einsatz mit synthetischen Testdaten prüfen. Eine Schlüsselrotation wirkt
erst für neue Sicherungen.

## Einmalig sichern

Im Projektordner absolute Pfade zum eingerichteten Ziel und zur
Empfängerliste setzen. Die Skripte verwenden die Compose-Installation
des Projekts. Für andere Installationen gegebenenfalls zuvor
`COMPOSE_PROJECT_NAME` und `COMPOSE_ENV_FILES` setzen.

```sh
export OPENHEALTH_BACKUP_RECIPIENTS=/etc/openhealth/recipients.txt
export OPENHEALTH_BACKUP_DIR=/srv/openhealth-backups
./scripts/backup-encrypted.sh
```

Bei Erfolg erscheint der Verzeichnisname. Er enthält `app.dump.age`,
`keycloak.dump.age` und `manifest.age` mit SHA-256-Prüfsummen beider
verschlüsselter Archive. Erst wenn beide Datenbankabzüge und die
Verschlüsselung erfolgreich waren, wird der Ordner freigegeben.
Laufende Anmeldungen, Sitzungen und flüchtige Keycloak-Clusterinformationen
sind von der Sicherung ausgenommen.

Prüfen, dass ein getrenntes Sicherungsmedium verfügbar ist. Zusätzlich
den zugehörigen Quellstand, die Konfiguration samt `.env`,
`OPENHEALTH_DATA_KEY` und die jeweils benötigten privaten Schlüssel
geschützt sichern. Ohne den passenden Anwendungsschlüssel können
verschlüsselte Inhalte nach der Wiederherstellung unlesbar sein.

Die Datenbanken werden nacheinander gesichert. Änderungen im laufenden
Betrieb können dadurch unterschiedliche Datenstände erzeugen. Für
einen gemeinsamen Stand in einem Wartungsfenster zuerst
`docker compose stop app keycloak` und nach dem Sichern
`docker compose up -d --wait app` ausführen.

## Zeitplanung

Vorhandene Aufrufe des alten Skripts bei der Übernahme kontrolliert
ablösen. Die mitgelieferte [Crontab](../scripts/backup.cron) gehört zum
[Verfahren ab 0.5](wiederanlauf.md). Die beiden Verfahren benötigen
unterschiedliche Konfigurationen und Archivformate.

## Prüfen und wiederherstellen

Für die Wiederherstellung ein isoliertes Ziel mit den zugehörigen
Datenbankrollen, passender Anwendungskonfiguration und laufenden
Datenbankcontainern vorbereiten. Nur vertrauenswürdige Archive verwenden.
Die Verschlüsselung ist kein Herkunftsnachweis. Die Empfängerliste ist
öffentlich und erlaubt auch anderen das Erstellen neuer Archive.

```sh
export OPENHEALTH_BACKUP_IDENTITY=/media/recovery/openhealth-recovery.txt
archive=/srv/openhealth-backups/openhealth-ZEIT-ID
docker compose up -d --wait db auth-db
./scripts/restore-encrypted.sh --verify "$archive"
```

Die Prüfung erstellt im temporären Verzeichnis eine private Kopie der
verschlüsselten Dateien. Sie vergleicht die Prüfsummen, entschlüsselt beide
Archive vollständig und prüft die Inhaltsverzeichnisse mit `pg_restore`.
Für die Kopie wird entsprechend freier Speicher benötigt. Die Prüfung
ändert keine Datenbanken und ersetzt keinen Testimport.

**Der folgende Befehl ersetzt den Datenbestand beider Datenbanken.**
Vorher auch die beiden Variablen aus „Einmalig sichern“ setzen.
Das Skript prüft zuerst das Sicherungspaar, stoppt App und Keycloak
und erstellt vor dem Import eine neue verschlüsselte Sicherung.

```sh
./scripts/restore-encrypted.sh --replace "$archive"
```

Der Import verwendet je Datenbank eine eigene Transaktion. Bei einem
Abbruch bleiben beide Dienste gestoppt. Vor einem erneuten Start beide
Datenstände prüfen und bei Bedarf die vor dem Import erzeugte Sicherung
wiederherstellen. Nach erfolgreicher Wiederherstellung Anmeldung, MFA,
gesperrte Zugänge, Berechtigungen und Patientendaten in der isolierten
Installation prüfen. Den privaten Schlüssel anschließend wieder entfernen.
