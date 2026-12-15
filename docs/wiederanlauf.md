# Sicherung und Wiederanlauf ab 0.5

**Laborverfahren für synthetische Daten.** Die Probe verwendet mehrere
Compose-Projekte. Vor einem Praxiseinsatz fehlen die Erprobung auf
getrennter Hardware, bestätigte Zeitziele, Zuständigkeiten und die
[Abnahme vor Ort](pruefplan.md). Für ältere Archivpaare ohne
`snapshot.json` gilt das [frühere Verfahren](backup-encrypted.md).

## Was zusammengehört

| Bestandteil | Ablage und Prüfung |
| --- | --- |
| App und Keycloak | Zwei direkt mit age verschlüsselte PostgreSQL-Abzüge. Vor dem Auslesen werden Zugang, App und Identitätsdienst gestoppt. Weitere Datenbank-Clients verhindern die Sicherung. Laufende Sitzungen, OIDC-Flows und flüchtige Clusterinformationen werden nicht übernommen. |
| Konfiguration | `config.age` enthält die zur laufenden Installation passende Einstellungsdatei einschließlich des damaligen Datenschlüssels. Beim Profil `https` gehören das verschlüsselte Caddy-Datenvolume mit CA und Zertifikaten sowie der signierte öffentliche CA-Fingerabdruck dazu. Diese Dateien haben einen eigenen Empfängerkreis. |
| Programm | Unter `packages/<SHA-256>` stehen die Docker-Images, Bind-Mounts, Betriebswerkzeuge, Lizenz und festgelegten npm-Abhängigkeiten. Ab 1.0.0-rc.1 gehören Quellarchiv, Komponentenliste und Versionshinweise zum [Offline-Paket](releasepaket.md). `release.json` bindet die Dateien, Images, API, Schema, Module, Modulabhängigkeiten und Rechte. Paket und Snapshot haben getrennte Ed25519-Signaturen. |
| Sicherungsstand | `oh-…/snapshot.json` enthält Projekt, Profil, Testkennzeichnung, Zeitpunkt, Softwarefingerabdruck und SHA-256 der verschlüsselten Dateien. Die Signatur liegt daneben. Metadaten wie Zeit und Größen bleiben lesbar. |
| Spätere Änderungen | Aktuelle, gesondert geschützte Liste der Zugänge sowie schriftlich geführte Sperren, Geräteverluste, Rechteänderungen und Nachträge. Die Freigabe ist eine separate, zeitlich begrenzte Signatur für genau einen Sicherungsstand. |

Die Anwendung ist während des Sicherungsfensters kurz unerreichbar.
Geöffnete Formulare vorher speichern. Zeitfenster und Dauer vor Ort messen.
Die Skripte setzen einen einzelnen Compose-Stand ohne zusätzliche Schreiber
voraus. Keine parallelen Wartungen, direkten Datenbankänderungen, Rollouts
oder Konfigurationswechsel zulassen. Profile sind `https` für die
Caddy-Variante, `local` für die Loopback-Installation und
`offline-test` für die isolierte Automatikprobe. Die optionalen
KI-Container, Modellbestände, externe DNS-Dienste, Hardware-Token,
Hosteinstellungen und fremden Schnittstellen haben eigene Wiederanlaufpläne.

## 1 · Einrichten und Schlüssel trennen

1. [Host und Identitätsdienst einrichten](betrieb.md). Die zweite
   Administration und die Entfernung des temporären Kontos nach der
   [Keycloak-Anleitung](keycloak-betrieb.md) prüfen. Vor dem Erstbetrieb
   eine vollständige Wiederherstellung an einem isolierten Ersatzplatz üben.
2. Docker mit Compose und lokalem Unix-Socket, Python ab 3.10, Node.js 24,
   age mit age-keygen und die geprüften Werkzeuge samt Anleitung
   unabhängig vom Praxisserver verfügbar halten. Das Ziellaufwerk,
   Docker-Datenverzeichnis und temporäre Verzeichnisse schützen. Platz für
   Paket, Arbeitskopie, Docker-Images und neue Volumes einplanen.
   Docker muss die Architektur der gespeicherten Images ausführen können.
   Für die isolierte Sperrprüfung muss Compose `!reset` und
   `--pull never` unterstützen.
3. Zwei getrennte Verantwortliche erzeugen auf geschützten Rechnern
   jeweils die eigene age-Identität. Nur die beiden öffentlichen Dateien
   und die getrennten öffentlichen Prüfschlüssel zur Sicherungsstelle
   kopieren. Pro Empfängerliste kann jeder aufgeführte Empfänger seine
   zugeordneten Dateien entschlüsseln.

```sh
umask 077
age-keygen -o data.identity
age-keygen -y -o data.recipients data.identity
# An der getrennten Verwahrstelle für die Konfiguration
age-keygen -o config.identity
age-keygen -y -o config.recipients config.identity
```

Drei **verschiedene** Signaturschlüssel am jeweiligen Einsatzort erzeugen.
Das Hilfsprogramm erstellt zusätzlich die gleichnamige Datei mit Endung
`.pub`. Verzeichnisse vorher privat anlegen. Öffentliche Schlüssel über
einen unabhängigen Weg vergleichen und schreibgeschützt außerhalb der
Archive verwahren. Auf dem Praxisserver wird von den privaten
Signaturschlüsseln nur der Sicherungsschlüssel benötigt.

```sh
# Freigabestelle für Software
python3 -B scripts/ops.py keygen --key /sicher/release.key
# Sicherungsdienst
python3 -B scripts/ops.py keygen --key /etc/openhealth/backup.key
# Freigabestelle für Wiederanläufe
python3 -B scripts/ops.py keygen --key /sicher/approval.key
```

Beim Paketbau müssen `release.key` und `release.key.pub` nebeneinander
liegen. Für die Beispiele die **öffentlichen** Dateien unter den
folgenden Namen an die jeweilige Prüfstelle übertragen. Vorhandene
Vertrauensanker bei Abweichung gesondert klären. Die privaten Schlüssel
bleiben an den jeweiligen Erzeugungsorten.

| Öffentliche Datei | Zielname der geprüften Kopie | Einsatz |
| --- | --- | --- |
| `release.key.pub` | `/etc/openhealth/release.pub` | Paketprüfung, Sicherung und Wiederanlauf |
| `backup.key.pub` | `/etc/openhealth/backup.pub` | Sicherung und Wiederanlauf |
| `approval.key.pub` | `/etc/openhealth/approval.pub` | Wiederanlauf |

Auf dem [Tresorhost](tresor.md) liegen die ersten beiden öffentlichen
Kopien in `/etc/openhealth-vault/`. Für die Sicherung außerdem die
beiden öffentlichen age-Listen unter `/etc/openhealth/data.recipients`
und `/etc/openhealth/config.recipients` bereitstellen.

Privaten Schlüsseln, Betriebsdateien und Zugangslisten Modus 0600 geben.
Verwalterwechsel, Verlust und unabhängige Ersatzschlüssel üben. Alte
Entschlüsselungsidentitäten und Prüfschlüssel so lange wie die zugehörigen
Archive verfügbar halten. Eine [Rotation des Datenschlüssels](schluesselwechsel.md)
ändert den Schlüssel für künftige Nutzdaten. Sie aktualisiert frühere
Archive nicht.

## 2 · Signiertes Offline-Paket bereitstellen

Auf einem vertrauenswürdigen Build-Rechner den geprüften Quellstand
mit den erforderlichen lokalen Images bereitstellen. Für den Paketbau
genügt eine separate, synthetische Einrichtung desselben Profils. Der
Build-Rechner braucht keine Praxisgeheimnisse. Das Projekt und die
Dateien müssen genau zu den Images passen. Beispiel für das Profil HTTPS
mit bereitgestellten Testadressen in einer eigenen `.env` und dem Namen
`openhealth` für den Build.

```sh
docker compose -p openhealth -f compose.yaml -f compose.https.yaml pull --ignore-buildable
docker compose -p openhealth -f compose.yaml -f compose.https.yaml build app
python3 -B scripts/ops.py package --profile https --project openhealth \
  --key /sicher/release.key --out /srv/openhealth-release/1.0.0-rc.1
python3 -B scripts/ops.py inspect --package /srv/openhealth-release/1.0.0-rc.1 \
  --release-key /etc/openhealth/release.pub
```

Den vollständigen geprüften Paketordner auf dem Sicherungshost unter
dem in `backup.json` angegebenen Pfad bereitstellen und dort erneut
prüfen. Die separate [Quelllieferung](releasepaket.md) enthält keine
Images und reicht für die Wiederherstellung allein nicht aus.
Falls ein anderes App-Image bereitliegt, beim Paketbau `--app-image`
angeben. Das Programm ermittelt den Vertrag in einem Container ohne
Netz. Nur vertrauenswürdige Images zum Signieren verwenden. Die
Sicherungsstelle prüft die tatsächlich laufenden Image-IDs und
Konfigurationswerte. Ein abweichender Neu-Build erfordert ein dazu
passendes Paket. Die Prüfung umfasst die im Paket enthaltenen
deklarativen Module. Lokal importierte Formulare kommen mit der
Anwendungsdatenbank zurück. Unabhängige Community-Pakete erhalten
dadurch keine Herausgebersignatur.

## 3 · Sichern und Alarmierung testen

[Konfigurationsvorlage](../scripts/backup.example.json) als
`/etc/openhealth/backup.json` mit Modus 0600 hinterlegen und die absoluten
Pfade prüfen. `store` und `replica` müssen bereits vorhanden und getrennt
sein. Außerhalb des Labors wird für `replica` ein anderes Dateisystem
als für Installation und Erstkopie verlangt. `lab: true` ist nur bei
Demodaten oder im Profil `offline-test` zulässig. Keine privaten
Wiederherstellungsidentitäten in dieser Datei ablegen. Ein lokales
Meldeprogramm unter `alarm` einrichten und testen, beispielsweise
[alarm.py](../scripts/alarm.py) als ausführbare Datei
`/usr/local/sbin/openhealth-alarm` für das Linux-Systemprotokoll.

```sh
python3 -B scripts/ops.py backup --config /etc/openhealth/backup.json
python3 -B scripts/host.py monitor --mode practice --ca-file openhealth-ca.crt \
  --backup-status /var/lib/openhealth-status/latest.json \
  --alarm /usr/local/sbin/openhealth-alarm --test-alarm
```

Der Testalarm liefert absichtlich den Rückgabewert 2. Den Eingang am
vereinbarten Testziel bestätigen. Die Messung ohne `--test-alarm`
wiederholen und alle weiteren Meldungen prüfen. Der Beispielaufruf
verwendet die [öffentliche CA im Projektverzeichnis](betrieb.md).

Bei einer Störung prüft der Betrieb das Protokoll und den jüngsten
erfolgreichen Stand. Der Sicherungsdienst meldet einen Fehler und
versucht bei unterbrochenem Dump, die zuvor laufenden Dienste wieder
hochzufahren. Ein abgebrochener Prozess, ein fehlender Datenträger
oder ein Hostausfall erfordern die [unabhängige Kontrolle](betrieb.md)
und die Prüfung der ausbleibenden Übernahme am [Tresorhost](tresor.md).
Nach einem Stromausfall zunächst Zustand der Dienste und letzten
bestätigten Stand klären. `.pending-*` und `.transfer-*` sind unvollständig.
Eine parallel laufende Sicherung hält `running.lock` geöffnet.
Das Vorhandensein der Datei allein bedeutet keine aktive Sperre.

Eine reguläre Sicherung ist **erst nach erfolgreichem Neustart** in
`latest.json` grün. Mit `--hold` für einen geplanten Wechsel bleiben
die Dienste nach erfolgreicher Kopie absichtlich gestoppt. Der Status
belegt Signaturen und Dateiabgleich. Die unabhängige Entschlüsselung und
die Einspielprobe separat protokollieren.

### Zeitplan

Nach der manuellen Probe den [Dienst](../scripts/systemd/openhealth-backup.service)
und [Timer](../scripts/systemd/openhealth-backup.timer) an Pfade,
Dienstkonto und Datenträger anpassen. Docker-Zugriff ist weitreichend.
Die Vorlagen im lokalen systemd-Dienstverzeichnis bereitstellen. Den
[Monitor](betrieb.md) und die [Tresorübernahme](tresor.md) unabhängig
einrichten. Bei Installationen mit anderem Zeitplan nur eine
Sicherungsplanung verwenden. Die [Crontab](../scripts/backup.cron)
ist eine Alternative.

```sh
systemctl daemon-reload
systemctl start openhealth-backup.service
journalctl -u openhealth-backup.service -n 25
systemctl enable --now openhealth-backup.timer
systemctl list-timers openhealth-backup.timer
```

Vorgeschlagen sind 30 Minuten bis zur nächsten Sicherung, zehn Minuten
bis zur nächsten Tresorübernahme und eine Minute zwischen Messungen.
Aufwand, Unterbrechungen und Abstände mit der Praxis vereinbaren. Für die
vorgeschlagenen Ziele von 60 Minuten Verlustfenster und vier Stunden
Wiederanlauf zählt der **tatsächlich geprüfte und erreichbare** Stand.
Kein automatisches Löschen älterer Generationen. Speicher, Aufbewahrung,
zulässige Löschung und Verhalten bei Platzmangel ausdrücklich festlegen.

## 4 · Sperren und Änderungen getrennt nachführen

Die Leitung exportiert den zugelassenen Kontenstand nach jeder Änderung,
mindestens nach der Ersteinrichtung und vor einem geplanten Wechsel.
Jede Ausgabe erhält einen neuen Pfad und wird gesondert geschützt und
getrennt vom Server aufbewahrt. Sie enthält Kennungen und Fingerabdrücke
der Rollen, Zuordnungen und registrierten Anmeldemittel. Das
Sicherungsmedium allein kann spätere Sperren nicht kennen.

```sh
python3 -B scripts/ops.py roster --project openhealth --profile https \
  --out /sicher/zugang-stand.json
```

Im Ausfall die aktuelle Liste mit dem getrennten Sperrregister,
Änderungen an Rollen, zeitlichen Freigaben, Geräteverlusten,
Passwortwechseln und der Keycloak-Administration vergleichen. Bei
Unsicherheit betroffene Konten aus der Freigabeliste entfernen. Bei
Verlust eines Faktors auch die zugehörige Identität ausschließen.
Ungeklärte Änderungen einer Master-Identität sperren den Wiederanlauf.
Einen solchen Stand isoliert mit den autorisierten Administratoren
klären. Die Prüfung der Kennungen ersetzt keine Prüfung geänderter
Anmeldedaten. Es werden keine Kennwörter verglichen. Für die
Freigabe muss eine aktive Leitung mit unveränderter Zuordnung verbleiben.

## 5 · Ausfall und Ersatzbetrieb

1. Ausfallzeit erfassen, alten Server vom Praxisnetz trennen, Papierverfahren
   beginnen und parallele Eingaben verhindern. DNS, Uhr, Schutz des
   Ersatzgeräts und Zugang zu den getrennten Schlüsseln prüfen.
2. Eine neue, unbenutzte Compose-Projektkennung und ein noch nicht
   vorhandenes Zielverzeichnis nutzen. Den Speicher mit dem Unterordner
   `packages` nur lesbar einbinden. Auf dem Ersatzgerät die **unabhängig
   geprüfte** Werkzeugkopie starten. Die ursprünglichen Adressen und
   den OIDC-Aussteller erhalten. Bei HTTPS muss das isolierte Ersatznetz
   schon vor dem Start die ursprüngliche Bindeadresse des Hosts und
   beide DNS-Namen unterstützen. Die IP-Adresse ausschließlich auf dem
   abgeschotteten Ersatzsystem übernehmen. Den Zugang von Praxisgeräten bis zur
   betrieblichen Freigabe am Netzwerk gesperrt lassen.
3. Anstelle der Beispielwerte die tatsächlich gewählte Generation und die
   Ausgabe `sha256` der Prüfung einsetzen. Beide privaten age-Identitäten
   nur für die Wiederherstellung bereitstellen.

```sh
SNAP=/mnt/tresor/oh-GENERATION
python3 -B scripts/ops.py verify --snapshot "$SNAP" --profile https \
  --identity /sicher/data.identity --config-identity /sicher/config.identity \
  --verify-key /etc/openhealth/backup.pub --release-key /etc/openhealth/release.pub
```

Die Prüfung verifiziert Paketsignatur und Snapshot, Dateibestand,
Prüfsummen und Entschlüsselbarkeit aller Dateien. Beschädigte, vermischte
oder unvollständige Kopien verwerfen und die vorherige geprüfte
Generation auswählen. Auf der getrennten Freigabestation die aktuelle
Kontenliste für genau diesen Snapshot bestätigen. Für `--owner` die lokale
OpenHealth-UUID des freigebenden Leitungskontos verwenden. In der
geprüften Kontenliste unter `accounts` das Konto mit `admin: true`
und der bestätigten Keycloak-UUID im Feld `subject` identifizieren.
Den Wert von **`id`** für `--owner` übernehmen. Die
Freigabestation benötigt nur `snapshot.json`, die abgeglichene Liste und
ihren Signaturschlüssel. Der geprüfte Fingerabdruck muss übereinstimmen.

```sh
python3 -B scripts/ops.py authorize --snapshot "$SNAP" --roster /sicher/zugang-stand.json \
  --owner LOKALE-LEITUNGS-UUID --checked --key /sicher/approval.key \
  --out /sicher/freigabe.json
```

Freigabedatei und zugehörige `.sig` auf das Ersatzgerät übertragen.
Die Freigabe ist höchstens eine Stunde gültig. Vor einer erneuten
Freigabe alle Änderungen seit der ersten Entscheidung erneut prüfen.

```sh
python3 -B scripts/ops.py restore --snapshot "$SNAP" --profile https \
  --identity /sicher/data.identity --config-identity /sicher/config.identity \
  --verify-key /etc/openhealth/backup.pub --release-key /etc/openhealth/release.pub \
  --approval /sicher/freigabe.json --approval-key /etc/openhealth/approval.pub \
  --confirm SHA256-DER-SICHERUNG --project openhealth-ersatz --into /srv/openhealth-ersatz
```

Die Prüfung arbeitet auf privaten Kopien und lädt ausschließlich das
verifizierte Paket. Der Import erfolgt in leere Volumes. Bei HTTPS muss das
Caddy-Volume den Schlüssel und das zum signierten Fingerabdruck passende
CA-Zertifikat enthalten. Die öffentliche Kopie liegt nach dem Import unter
`openhealth-ca.crt`. Das Programm prüft beide HTTPS-Namen mit dieser CA
und den OIDC-Aussteller. Den Fingerabdruck vor dem Öffnen des Netzes
zusätzlich mit der unabhängig aufbewahrten Kopie vergleichen. Die Anwendung
prüft den Datenschlüssel und die Protokollkette. Abweichende Konten
werden gesperrt, neue Rechte werden durch die Freigabeliste nicht erteilt.
Der nötige Keycloak-Abgleich läuft ohne veröffentlichte Ports. Erst nach
Kontrolle der Sperren starten die regulären Dienste. Ein Fehler lässt
das neue Projekt gestoppt. Das alte Projekt bleibt unverändert.
Ab Schema 17 den [Abgleich der Modulquellen](marktplatz.md#abgleich-beim-rechnerwechsel)
für jede wiederhergestellte Quelle wiederholen. Die [Übergabeprobe](it-wechsel.md)
umfasst auch die Prüfung alter Sitzungen und externer Freigabecodes.
Den [reduzierten Wartungsbericht](wartung-uebergabe.md) erst nach dem lokalen
Abgleich mit dem Original übernehmen.

`restore-report.json` enthält Kennungen, Zeitpunkt, Sperranzahlen
und Dauer. Vorläufige Verzeichnisse mit entschlüsselter Konfiguration
geschützt halten und nach dokumentierter Prüfung gesondert entfernen.

**Pilotsimulation ab Schema 12.** Bei der Wiederherstellung hält der
Kontenabgleich einen laufenden Pilotdurchlauf vor dem Start der regulären
Dienste an. Er vermerkt die Wiederherstellung als Vorfall. Das geschieht
in derselben Transaktion wie das Sperren von Konten und das Verwerfen
alter Sitzungen. Kann der laufende Durchlauf nicht entschlüsselt werden,
scheitert die Wiederherstellung. Im `restore-report.json` meldet
`pilotPaused: true` einen angehaltenen Durchlauf und `false` das Fehlen
eines laufenden oder angehaltenen Durchlaufs. Bei älteren Paketen ohne
Pilotfunktion bleibt das Feld `null`. Ein regulärer Neustart der Dienste
nach einer Sicherung löst diesen Schritt nicht aus.

Für alle weiteren Compose-Befehle im Ersatzverzeichnis **auch
`-f pinned.json`** als letzte Datei angeben. Beispielsweise gilt für
das Profil HTTPS folgender Aufruf.

```sh
cd /srv/openhealth-ersatz
docker compose -p openhealth-ersatz -f compose.yaml -f compose.https.yaml -f pinned.json ps
```

Für die neue Betriebsprüfung den tatsächlichen Projektnamen, das
Ersatzverzeichnis und eine neue Statusdatei verwenden. Das gilt auch
für die Dienstvorlagen. Bei einer wiederhergestellten Demo
`--mode test --env-file /srv/openhealth-ersatz/.env` angeben.
Das Hilfsprogramm `host.py` berücksichtigt `pinned.json` automatisch.
Nach einem Leitungswechsel `monitor` verwenden. `check` prüft die
ursprüngliche Praxisleitung aus der Ersteinrichtung.
Die Einrichtung mit `init` auf dem Ersatzstand nicht wiederholen.

4. Login mit zweitem Faktor und zweitem Administrationsweg prüfen,
   Sperren und Rollen kontrollieren. Die frühere Browser-Sitzung muss
   ungültig sein. Stamm- und Aktendaten, Dokumentprüfsummen, Nachträge,
   Termine, Absagen, Leistungen und Aufgaben stichprobenartig abgleichen.
5. [Hostprüfung](betrieb.md), CA-Vertrauen, Zeitplan, Schlüsselbestände,
   Tresorabruf und Alarme auf die neue Projektkennung umstellen.
   Eine neue Sicherung anlegen. Den Ersatzbetrieb nach Freigabe öffnen.
   Verlustfenster ab `snapshotAt` bis zum Ausfall sowie Dauer einschließlich
   Ausfallmeldung, Hardware, Login und nutzbarer Oberfläche protokollieren.
   Papiernachträge nach dem Vier-Augen-Prinzip abgleichen.
6. Im Fall einer Pilotsimulation den Stand unter **Pilotbetrieb**
   kontrollieren. Alle seit dem Sicherungszeitpunkt erfassten Vorfälle,
   Teamänderungen und Tagesabgleiche mit getrennten Nachweisen vergleichen.
   Änderungen, die nach der Sicherung erfolgt sind, fehlen auf dem
   Ersatzstand. Bis zur Klärung das vereinbarte Ersatzverfahren fortsetzen.
   Vor Wiederaufnahme Ursache, Abgleich, Nachtest, Sicherungszeitpunkt
   und Entscheidung der Leitung dokumentieren. Eine technische Freigabe
   des Ersatzsystems allein startet die Simulation nicht wieder.

## 6 · Update und Rückweg

Vor der Betriebspause Kandidat und bisheriges Paket unabhängig prüfen.
Das Beispiel vergleicht 0.9 mit dem neuen Kandidaten. Dazu die
[Paketwerkzeuge des Kandidaten](releasepaket.md) separat ausführen.
Die bisherige Installation bis zur letzten Sicherung einschließlich
ihrer Betriebswerkzeuge unverändert lassen.

```sh
python3 -B scripts/ops.py inspect --previous /srv/openhealth-release/0.9 \
  --package /mnt/update/KANDIDAT --release-key /etc/openhealth/release.pub
```

Die Ausgabe zeigt API, Schema, Rechteänderungen, Module und geänderte
Abhängigkeiten. In dieser Version sind App-Updates mit derselben
API-Hauptversion und identischen Datenbank-, Proxy- und Keycloak-Images
vorgesehen. Infrastrukturwechsel benötigen eine eigene Migration.
Den Zeitplan vorübergehend anhalten, den letzten Stand wie oben mit
`backup --hold` sichern und getrennt prüfen. Den Wiederanlaufbefehl
mit **neuem** Ziel und Projekt um `--candidate /mnt/update/KANDIDAT`
und `--accept SHA256-DES-PAKETS` erweitern. Zusätzliche oder geänderte
Rechte benötigen nach Sichtung ausdrücklich
`--accept-rights SHA256-DES-PAKETS`. Bei abweichenden Freigaben,
fehlgeschlagenen Migrationen oder unklaren Berechtigungen den Kandidaten
gesperrt lassen.

Für den Rückweg die letzte geprüfte Generation mit ihrem ursprünglichen
Paket in ein weiteres leeres Ziel ohne Kandidaten einspielen. Niemals den
alten Programmstand auf eine bereits geänderte Datenbank richten.
Wurde der neue Stand zwischenzeitlich benutzt, diesen separat sichern
und alle späteren Änderungen zuerst vollständig abgleichen. Der
[Abgleichbogen](ausfallprotokoll.md) hält Entscheidung, Verlustfenster und
Nachträge fest. Ein automatisches Zusammenführen von Patientenakten ist
nicht vorgesehen.
