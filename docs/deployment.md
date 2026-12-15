# OpenHealth mit Keycloak betreiben

Diese Anleitung gilt für Tests mit synthetischen Daten. Compose startet
OpenHealth, Keycloak 26.8.2 und zwei getrennte PostgreSQL-17-Instanzen.
Die Praxisdaten liegen in `pgdata`, die Keycloak-Daten in `authdata`.
Beide Datenbanken sind nur im jeweiligen internen Docker-Netz erreichbar.
Für den ersten Build werden Container-Images und npm-Pakete benötigt.

Für eine neue Installation ab 0.5 zuerst [Host und HTTPS einrichten](betrieb.md).
Nach der Erstkonfiguration die [Keycloak-Administration übergeben](keycloak-betrieb.md).
Die nachfolgenden manuellen Schritte sind für lokale Tests vorgesehen.

Ein [optionales Installationsmedium](openhealth-os.md) kann die Linux-Installation
und das signierte Offline-Paket gemeinsam bereitstellen. Die direkte Einrichtung
mit Compose bleibt auch unabhängig vom Medium verfügbar.

## Neuinstallation

Docker mit Compose v2, eine POSIX-Shell und OpenSSL werden benötigt.
Die Befehle im Projektverzeichnis ausführen. Für einen Test im LAN zuerst
die [HTTPS-Adressen](#zugriff-im-praxisnetz) in der erzeugten `.env`
setzen, bevor Keycloak erstmals startet.

```sh
./scripts/setup.sh
docker compose up -d --build --wait
docker compose ps
```

`setup.sh` erzeugt eine private `.env` mit zufälligen Kennwörtern,
zwei Client-Geheimnissen, Datenschlüssel und Benutzer-ID. Es überschreibt
keine vorhandene Datei. Vor dem Start die Konfiguration mit dem
[Datenschlüssel](data-protection.md) getrennt und verschlüsselt sichern.
Das Initialisieren von Keycloak kann beim ersten Start etwas dauern.

1. [OpenHealth öffnen](http://127.0.0.1:3000) und **Mit Keycloak anmelden** wählen.
2. In Keycloak `admin@openhealth.local` und das Startkennwort `ADMIN_PASSWORD`
   aus `.env` eingeben. Den zeitbasierten Einmalcode (TOTP) per Authenticator-App
   einrichten und ein persönliches Kennwort mit mindestens 14 Zeichen setzen.
3. Die [Keycloak-Administration](http://127.0.0.1:8080/admin/) separat mit
   `KC_BOOTSTRAP_ADMIN_USERNAME` und `KC_BOOTSTRAP_ADMIN_PASSWORD` aus `.env`
   öffnen. Das temporäre Konto gehört zum Realm `master`. Persönliche
   Administrationskonten mit MFA einrichten, deren Zugriff und einen
   Wiederherstellungsweg prüfen und das temporäre Konto löschen.
   Die TOTP-Vorgabe für `openhealth` gilt nicht automatisch für `master`.

Für lokale Beispieldaten beim ersten Schritt `./scripts/setup.sh --demo`
verwenden. Der Demo-Realm erlaubt die Anmeldung mit Kennwort allein. Damit
sind weder Kennwortwechsel noch TOTP vorgeschrieben. **Eine Demo niemals
mit echten Daten betreiben.** Auch das nachträgliche Setzen von
`SEED_DEMO=false` ändert den bereits importierten Realm nicht.

## Team und Anmeldung

Die Berechtigungen für Praxisdaten werden in OpenHealth verwaltet.
Keycloak prüft die Identität. Die Zuordnung verwendet den Aussteller
(`iss`) und die unveränderliche Benutzer-ID (`sub`). Übereinstimmende
E-Mail-Adressen führen zu keiner Zuordnung.

1. In **Einstellungen → Team** eine Person mit den erforderlichen Rollen
   anlegen. Ein neues Keycloak-Konto erzeugen lassen und das einmal angezeigte
   Startkennwort geschützt übermitteln. Für reine Kalenderressourcen ist
   **Ohne Zugang einplanen** möglich.
2. Für bestehende Identitäten kann die Praxisleitung stattdessen einmalig
   die geprüfte Benutzer-ID aus dem Realm `openhealth` zuordnen. Eine weitere
   Zuordnung ist über die Oberfläche ausgeschlossen.
3. Im regulären Realm bei der Erstanmeldung das Kennwort ändern und TOTP
   einrichten. Auf einer geeigneten HTTPS-Domain lassen sich zusätzlich
   Passkeys und Sicherheitsschlüssel einrichten.

Bei Austritt den Zugang in OpenHealth deaktivieren und die Sperrung und
Sitzungen in Keycloak kontrollieren. Für extern verknüpfte Konten ist die
zentrale Sperre separat erforderlich. Bei Verlust des zweiten Faktors die
Identität prüfen, Sitzungen beenden, das verlorene Gerät in Keycloak entfernen
und die erneute Einrichtung begleiten. Das vorhandene Konto weiterverwenden,
damit die Benutzer-ID erhalten bleibt. Siehe [Kontoverwaltung](keycloak.md)
und [Berechtigungsmodell](workspace.md#konten-und-rechte).

## Upgrade mit bestehendem Keycloak

Zuerst den bisherigen Quellstand, beide Datenbanken und die Konfiguration
sichern. Das [Realm-Upgrade](keycloak.md#update-eines-bestehenden-openhealth-realm)
ergänzt den Verwaltungsclient und fehlende Geheimnisse. Vor dem ersten
Start der aktualisierten App die neue Konfiguration und insbesondere
`OPENHEALTH_DATA_KEY` getrennt sichern. Die [Migration auf Schema 7](data-protection.md)
verschlüsselt bestehende Inhalte. Bestehende Administratoren bleiben in der
Rolle Praxisleitung. Für rein technische Aufgaben ein getrenntes Konto anlegen.

Für [Schema 13](data-protection.md#umstieg-auf-schema-13) den Stand 0.9
mit beiden Datenbanken, Konfiguration und passendem signiertem Paket
sichern. In getrenntem Projekt mit frischen Volumes migrieren und
[Aufgabenregeln](workflows.md) prüfen. Rückweg vor Umschaltung erproben.

Für [Schema 12](data-protection.md#umstieg-auf-schema-12) den Stand 0.6
einschließlich beider Datenbanken und passendem Softwarepaket getrennt
sichern. [Schema 11](data-protection.md#umstieg-auf-schema-11) ist der
Zwischenstand mit Generalprobe. Auch die Betriebswerkzeuge aktualisieren.

Für den [Umstieg auf Schema 10](data-protection.md#umstieg-auf-schema-10)
die Daten beider Dienste sichern und den [Modulwechsel](physiotherapie.md)
separat prüfen und bestätigen.

Für den [Umstieg auf Schema 9](data-protection.md#umstieg-auf-schema-9)
Zeit für die Prüfung vorhandener Dokumente und den Aufbau der Protokollkette
einplanen. Den Zugriff auf ein [Behandlungsteam](behandlungsteam.md) je
Konto einrichten. Die bisherigen Rollen bleiben beim Upgrade erhalten.

## Übernahme einer Installation mit lokaler Kennwortanmeldung

Die Migration entfernt alte Kennwort-Hashes und beendet lokale Sitzungen.
Sie verbindet einmalig genau ein ausgewähltes aktives Administratorkonto mit
dem neuen Keycloak-Konto. Die übrigen Teammitglieder bleiben zunächst
ohne Anmeldung.

1. **Noch mit dem bisherigen Quellstand** die App stoppen, eine Sicherung
   erstellen und die lokale ID des gewünschten Administratorkontos ermitteln.

   ```sh
   docker compose stop app
   ./scripts/backup.sh
   docker compose exec -T db psql -U openhealth -d openhealth \
     -c "SELECT id, name, email FROM users WHERE role = 'admin' AND active"
   ```

2. Quellstand, alte `.env` und Sicherung getrennt geschützt aufbewahren.
   Beim Aktualisieren denselben Compose-Projektnamen und das vorhandene
   Volume `pgdata` beibehalten.
3. Mit der neuen Version `./scripts/setup.sh --output .env.keycloak`
   ausführen. In der neuen Datei die bisherigen Werte für
   `POSTGRES_PASSWORD` und `APP_DB_PASSWORD` sowie die gewünschten
   Adressen übernehmen. `EXISTING_ADMIN_ID` mit der **lokalen** UUID aus
   Schritt 1 ergänzen. Die neu erzeugte `OIDC_ADMIN_SUB` unverändert lassen.
   Die geprüfte neue Konfiguration als `.env` mit Dateirechten `0600` einsetzen.
4. `docker compose up -d --build --wait` ausführen und die Erstanmeldung
   mit dem neuen Startkennwort durchführen. Anschließend die übrigen
   [Teammitglieder verknüpfen](#team-und-anmeldung). Nach erfolgreicher
   Migration kann `EXISTING_ADMIN_ID` entfernt werden.

Bei einem nicht zugeordneten oder inaktiven Administratorkonto bricht
die Migration ab. Die lokale ID prüfen und die App erneut starten.
Für einen Rückweg den vorherigen Quellstand, dessen Konfiguration und
die zugehörige Sicherung zusammen wiederherstellen.

## Konfiguration

| Variable | Verwendung |
| --- | --- |
| `POSTGRES_PASSWORD`, `KEYCLOAK_POSTGRES_PASSWORD` | Kennwörter der beiden PostgreSQL-Administrationen. Nur der jeweilige Datenbankcontainer erhält sie. |
| `APP_DB_PASSWORD`, `KEYCLOAK_DB_PASSWORD` | Kennwörter der separaten Datenbankrollen `openhealth` und `keycloak`. |
| `ADMIN_PASSWORD` | Startkennwort der Praxisadministration. Nur Keycloak erhält dieses Kennwort. |
| `KC_BOOTSTRAP_ADMIN_USERNAME`, `KC_BOOTSTRAP_ADMIN_PASSWORD` | Temporärer Zugriff auf die Keycloak-Administration. |
| `OIDC_ADMIN_SUB` | UUID der ersten Keycloak-Identität, einmalig beim Einrichten verknüpft. |
| `OIDC_CLIENT_SECRET` | Gemeinsames Geheimnis des vertraulichen Clients `openhealth` und des API-Servers. |
| `OIDC_MANAGEMENT_SECRET` | Geheimnis des serverseitigen Clients `openhealth-accounts` für die Kontoverwaltung. |
| `OPENHEALTH_DATA_KEY` | 32 Byte als 64 Hexadezimalzeichen für geschützte Anwendungsdaten. Dauerhaft und getrennt vom Datenbankarchiv aufbewahren. |
| `OPENHEALTH_PORT`, `KEYCLOAK_PORT` | Lokale HTTP-Ports auf 127.0.0.1, standardmäßig 3000 und 8080. |
| `APP_ORIGIN`, `KEYCLOAK_ORIGIN` | Optionale Browser-Adressen ohne abschließenden Schrägstrich, standardmäßig HTTP auf 127.0.0.1 mit den jeweiligen Ports. |
| `OPENHEALTH_IDLE_SECONDS` | Zeit bis zur Inaktivitätssperre in Sekunden, standardmäßig 300. Keycloak-Sitzungen laufen spätestens nach acht Stunden ab. |
| `SEED_DEMO` | Nur für Testsysteme. Importiert einen vereinfachten Anmeldeablauf und legt bei der Initialisierung Beispieldaten inkl. Physiotherapie-Modul an. |

Compose bildet `OIDC_ISSUER` aus der öffentlichen Keycloak-Adresse und
`/realms/openhealth`. Serveranfragen gehen über `OIDC_INTERNAL_URL=http://keycloak:8080`
an den lokalen Dienst. Der Client `openhealth` verwendet Authorization Code
mit PKCE (S256). Registriert sind exakt `${APP_ORIGIN}/api/v1/auth/callback`
und nach der Abmeldung `${APP_ORIGIN}/`. Die Backchannel-Abmeldung geht
an `http://app:3000/api/v1/auth/backchannel-logout`.

Der [Realm-Import beim Start](https://www.keycloak.org/server/importExport)
überspringt vorhandene Realms. Eine geänderte `.env` setzt weder Konten
noch Datenbankrollen zurück. Für eine Rotation das Geheimnis auch in
Keycloak bzw. PostgreSQL ändern. Änderungen an der öffentlichen App-Adresse
erfordern angepasste Redirect-URIs im Client. Eine Änderung der öffentlichen
Keycloak-Adresse ändert den Aussteller und erfordert eine geplante Migration
der gespeicherten Zuordnungen.

## Zugriff im Praxisnetz

Die Basisdatei bindet die HTTP-Ports ausschließlich an den lokalen Host.
Für die mitgelieferte [HTTPS-Variante mit Caddy](https.md) die Zusatzdatei
`compose.https.yaml` verwenden. Die folgenden Hinweise betreffen einen
eigenen Reverse-Proxy.
Für Netzwerktests vor dem ersten Start zwei DNS-Namen und ein vertrauenswürdiges
TLS-Zertifikat am Reverse-Proxy vorsehen. Beispiel für `.env` bei einem Proxy,
der eingehende `X-Forwarded-*`-Header verwirft und selbst korrekt setzt.

```dotenv
APP_ORIGIN=https://praxis.example.org
KEYCLOAK_ORIGIN=https://login.example.org
KC_PROXY_HEADERS=xforwarded
```

Den Host-Header beibehalten und die beiden Adressen an die zugehörigen
lokalen Ports weiterleiten. Den Zugriff auf die Keycloak-Administration
separat beschränken. Die [Proxy-Hinweise von Keycloak](https://www.keycloak.org/server/reverseproxy)
beachten. Den lokalen HTTP-Zugang und die Datenbanknetze nicht freigeben.

Auch bei HTTPS am Proxy bleiben interne HTTP-Verbindungen und die Docker-
Volumes ohne zusätzliche Maßnahmen unverschlüsselt. Den Umfang der
[Feldverschlüsselung](data-protection.md) beachten. Zugriff auf Docker, das
Dateisystem und die Sicherungen begrenzen. `docker compose config` und
Container-Inspektionen können Geheimnisse anzeigen. Vor einem Einsatz mit
Patientendaten sind technische und organisatorische Schutzmaßnahmen,
Wiederanlauf, Datenschutz und rechtliche Anforderungen gesondert zu prüfen.

## Sichern und Wiederherstellen

Ab 0.5 die [Anleitung für Sicherung und Wiederanlauf](wiederanlauf.md)
und den [getrennten Tresor](tresor.md) verwenden. Für Archivpaare bis 0.4
gilt die [frühere Anleitung](backup-encrypted.md). Der Zeitplan wird nicht
automatisch auf dem Host installiert. Die folgenden Befehle mit `backup.sh`
und `restore.sh` betreffen **unverschlüsselte Archive** für isolierte Tests.

Für einen gemeinsamen Sicherungsstand ein Wartungsfenster wählen und beide
Dienste stoppen. Die Datenbanken bleiben dabei aktiv.

```sh
docker compose stop app keycloak
./scripts/backup.sh
docker compose up -d --wait app
```

Das Skript prüft die Inhaltsverzeichnisse zweier PostgreSQL-Archive im
Custom-Format und gibt das gemeinsame Verzeichnis unter `backups/` aus.
`app.dump` enthält Praxisdaten, Teamzuordnungen, Modulzustand und Audit-Verlauf.
`keycloak.dump` enthält unter anderem Konten, Passwort-Hashes, TOTP-Geheimnisse,
Signaturschlüssel und Client-Geheimnisse. Sitzungen und laufende Anmeldungen
werden ausgelassen. Bei laufendem Betrieb erfolgen die beiden Datenbankabzüge
nacheinander und können unterschiedliche Änderungsstände enthalten.

Beide Archive zusammen verschlüsselt auf einem getrennten Datenträger sichern.
Auch `.env`, den zugehörigen Quellstand samt `modules/` und `keycloak/`
geschützt aufbewahren. Automatische Sicherungen, Aufbewahrungsfristen und
regelmäßige Wiederherstellungstests müssen separat eingerichtet werden.
`docker compose down` erhält die Datenvolumes. Der Zusatz `-v` löscht beide.

Nur vertrauenswürdige Sicherungspaare mit passendem Softwarestand und
passender Konfiguration wiederherstellen. Das Beispielverzeichnis ersetzen.

```sh
docker compose up -d --wait db auth-db
./scripts/restore.sh --replace backups/openhealth-ZEIT-ID
```

Das Skript prüft beide Archive, stoppt App und Keycloak und sichert den
aktuellen Stand. Es ersetzt die enthaltenen Objekte und startet die Dienste
erst nach beiden Importen. Jede Datenbank hat eine eigene Transaktion.
Bei einem Fehler können die Stände auseinanderliegen. Beide Dienste
bis zur Klärung gestoppt lassen und das vollständige Sicherungspaar
erneut oder den zuvor gesicherten Stand einspielen.

Nach einem Import gelten die Konten und Berechtigungen des Sicherungszeitpunkts.
Vor der Freigabe spätere Sperren, Kennwortwechsel und entzogene Rechte prüfen
und erneut anwenden. Anmeldung, TOTP, Abmeldung, eine Patientenakte, Kalender
und aktive Module kontrollieren.

## Aktualisierungen

Für paketierte Installationen den [signierten Updateweg mit geprüftem Rückweg](wiederanlauf.md#6--update-und-rückweg)
verwenden. Bei einem wiederhergestellten Projekt die Bindung der Images
über `pinned.json` beibehalten.

Für den lokalen Entwicklungsaufbau vor einem Update beide Datenbanken, die Konfiguration und den bisherigen
Quellstand sichern. Nach der Aktualisierung der Quellen im Projektverzeichnis
erneut `docker compose up -d --build --wait` ausführen. Bei Diagnosebedarf helfen
`docker compose logs --tail 100 app keycloak db auth-db` und der lokale Endpunkt
[`/api/v1/health`](http://127.0.0.1:3000/api/v1/health).
[JSON-Module](../modules/README.md) lassen sich über die Oberfläche importieren.
Änderungen an den mitgelieferten Modulverzeichnissen erfordern einen neuen Build.
Ein automatischer Updateabruf ist nicht eingerichtet.
