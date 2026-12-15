# Keycloak beim Einrichten und Wiederanlaufen

Stand 1.0.0-rc.1 · Keycloak 26.8.2 · [Team und Anmeldemittel](keycloak.md)

Diese Anleitung beschreibt die Erprobung auf einem abgeschotteten
Testsystem mit erfundenen Daten. Die vereinfachte Demo bleibt davon
getrennt. Alle folgenden Änderungen an Konten erfordern eine autorisierte
Person. Vor dem Versuch Sicherung, Wiederzugang, Gerätezuordnung und
Verantwortliche klären. Der [Betriebsassistent](betrieb.md) prüft
Voraussetzungen des Hosts. Für die Arbeit im Praxisnetz die dauerhaften
[HTTPS-Adressen](https.md) verwenden.

## Drei getrennte Zugänge

| Konto | Zweck und Umgang |
| --- | --- |
| `bootstrap` im Realm `master` | Temporäre Einrichtung der Keycloak-Administration. Nach der Übergabe entfernen. |
| Zwei persönliche Konten im Realm `master` | Autorisierte Administration und unabhängiger Wiederzugang. Trennung von Tagesgeschäft und administrativen Tätigkeiten. |
| `admin@openhealth.local` im Realm `openhealth` | Die initiale Praxisleitung in der Anwendung. Die UUID aus `OIDC_ADMIN_SUB` bleibt beim Wechsel des Bootstrap-Kontos erhalten. |

Der [Keycloak-Leitfaden](https://www.keycloak.org/docs/26.8.2/server_admin/index.html#master-realm-access-control)
beschreibt die globale Rolle `admin`. Sie verleiht weitreichende Rechte über
alle Realms. Dieses Verfahren ist für eine dedizierte OpenHealth-Instanz mit
zwei ausdrücklich zur vollständigen Administration befugten Personen
ausgelegt. Weitere Konten nur gemäß dem genehmigten Rollenplan einrichten.
Die App-Rollen „Praxisleitung“ und „Technische Administration“ sind separat
zu vergeben. Auch eine zweite für die App freigegebene Praxisleitung und den
Zugang bei Ausfall der ersten Person erproben.

## Übergabe der Administration

1. Im regulären Testaufbau mit `SEED_DEMO=false` die Erstkennwörter aus
   der privaten Konfiguration geschützt verwenden. Die Praxisleitung
   meldet sich an, wechselt das Kennwort und richtet den zeitbasierten
   Einmalcode (TOTP) ein. Anmeldung und Abmeldung wiederholen.
2. Bei HTTPS den [lokalen Wartungszugang](https.md#keycloak-administration)
   aktivieren. Der reguläre öffentliche Modus sperrt die Konsole.
   In der Keycloak-Administration unter `/admin/master/console/` mit dem
   temporären Zugang anmelden. Unter **Users** im Realm `master` für
   beide benannten Personen je ein Konto mit persönlicher E-Mail-Adresse,
   Vor- und Nachnamen anlegen. Unter **Credentials** je ein eigenes
   temporäres Kennwort setzen. Als erforderliche Aktionen **Update
   Password** und **Configure OTP** vorgeben. Unter **Role mapping**
   die Realm-Rolle `admin` direkt zuweisen. Die vollständigen UUIDs
   der beiden Konten getrennt von den Startkennwörtern festhalten.
3. Beide Personen schließen die Ersteinrichtung separat ab und testen den
   zweiten Faktor mit getrennten Geräten. Jede Person meldet sich ab und
   in einem eigenen frischen Browserkontext wieder an. Die Benutzersicht
   der Konsole sowie die Rechte im Praxis-Realm prüfen. Beide Sitzungen
   bis zur Übergabe geöffnet halten. Keine Rechteänderungen parallel.
4. Auf dem Compose-Host mit Node.js 24 die unten verwendeten
   Shellvariablen `ADMIN_A` und `ADMIN_B` mit den vollständigen
   Master-UUIDs belegen. Die Prüfung erwartet zwei aktive Konten mit
   unterschiedlichen E-Mail-Adressen, Kennwort, OTP, direkter Rolle
   `admin`, erledigten Pflichtaktionen und einer höchstens zehn Minuten
   alten Konsolensitzung, die nach der OTP-Einrichtung begonnen hat.

```sh
node scripts/keycloak-admin.mjs status .env "$ADMIN_A" "$ADMIN_B"
```

Der [lokale Befehl](../scripts/keycloak-admin.mjs) arbeitet auf dem
Loopback-Port der Konfiguration. Er prüft beide Aussteller, die bekannte
Praxis-UUID, den Anmeldeclient und die Kennzeichnung des temporären Kontos.
Er verlangt eine eigene reguläre Konfigurationsdatei mit Modus `0600`.
Die Sitzungskontrolle prüft den hinterlegten Faktor und den Zeitpunkt.
Die beiden Personen bestätigen zusätzlich selbst die tatsächliche Abfrage
des zweiten Faktors und ihre jeweiligen Zugriffsrechte.

5. Die ausgegebene UUID mit dem temporären Benutzer in der Konsole
   abgleichen und als `BOOTSTRAP_ID` setzen. Erst bei erfolgreicher
   Gegenprüfung die Entfernung bestätigen. Der Befehl löscht ausschließlich
   das geprüfte temporäre Master-Konto. Er ersetzt nach der Bestätigung
   durch Keycloak das generierte Bootstrap-Kennwort in der Datei durch
   `retired`. Dann den Container mit der aktualisierten Konfiguration im
   selben Compose-Projekt neu erstellen. Das Beispiel gilt für die
   HTTPS-Installation mit dem Projektnamen `openhealth`. Bei einem
   anderen Projekt den Namen anpassen. Im Profil `local` die Option
   `-f compose.https.yaml` weglassen. Bei wiederhergestellten Projekten
   `-f pinned.json` als letzte Compose-Datei vor `up` angeben.

```sh
node scripts/keycloak-admin.mjs retire .env "$ADMIN_A" "$ADMIN_B" "$BOOTSTRAP_ID" --confirm-retirement
docker compose -p openhealth -f compose.yaml -f compose.https.yaml up -d --wait --no-deps --force-recreate keycloak
```

6. Beide Personen testen den persönlichen Zugang mit TOTP erneut.
   Den Wegfall von `bootstrap` in der Konsole prüfen, veraltete
   Bootstrap-Werte aus dem Startkontext entfernen, die Konsole wieder
   [öffentlich sperren](https.md#keycloak-administration), Sicherung erneuern
   und alle Schritte mit Zeit und verantwortlicher Person dokumentieren.
   Keine Kennwörter, QR-Codes, OTP-Geheimnisse oder Token protokollieren.

Die Löschung in Keycloak und die Aktualisierung der Host-Datei sind
zwei Vorgänge. Bei Unterbrechung zuerst in beiden persönlichen Sitzungen
den aktuellen Stand prüfen. Fehlt das temporäre Konto bereits, die
Zeile nach dem Abgleich auf `KC_BOOTSTRAP_ADMIN_PASSWORD=retired`
setzen und den Neustart nachholen. Das Startskript entfernt bei diesem
Wert beide Bootstrap-Variablen vor dem Start von Keycloak.
Die [Wiederherstellungsanleitung von Keycloak](https://www.keycloak.org/server/bootstrap-admin-recovery)
erläutert den gesonderten Notfallweg, wenn kein autorisiertes Konto mehr
zugänglich ist. Dafür müssen alle Keycloak-Instanzen der betroffenen
Datenbank gestoppt sein. Diesen Fall nur in einem kontrollierten
Wartungsfenster mit eigenem Wiederanlaufplan erproben.

## Geräteverlust

**Unverzüglich den betroffenen Zugang in OpenHealth und Keycloak
sperren, Sitzungen beenden und die Sperre unabhängig von der letzten
Datensicherung festhalten.** Wenn ein Konto mehrere Faktoren auf dem
verlorenen Gerät hatte, alle betroffenen Faktoren einzeln berücksichtigen.
Bei unklarer Zuordnung den Zugang gesperrt lassen.

Im Praxis-Realm die vollständige Benutzer-UUID mit der in OpenHealth
hinterlegten Verknüpfung vergleichen. Für die folgende Abfrage
`USER_ID` mit dieser UUID belegen. Das Werkzeug nutzt für diesen
Vorgang den bestehenden Verwaltungsclient des Praxis-Realms und die
[Keycloak Admin REST API](https://www.keycloak.org/docs-api/26.8.2/rest-api/index.html).
Es zeigt Typ, ID und Erfassungszeit der Faktoren an. Die Zuordnung zum
betroffenen Gerät zusätzlich anhand der Dokumentation und der Konsole
kontrollieren.

```sh
node scripts/keycloak-admin.mjs devices .env "$USER_ID"
```

Die bestätigte UUID des verlorenen Faktors in `DEVICE_ID` übernehmen.
Der nächste Befehl sperrt das Keycloak-Konto, beendet die dortigen
Sitzungen, kontrolliert den Entzug und entfernt genau den angegebenen
Faktor. Zulässig sind OTP, Sicherheitsschlüssel und Passkey. Er gibt das
Konto zu keinem Zeitpunkt wieder frei. Er ändert ausschließlich Keycloak.
Lokale Sperre und entzogene App-Sitzungen in OpenHealth gesondert prüfen.

```sh
node scripts/keycloak-admin.mjs lost .env "$USER_ID" "$DEVICE_ID" --confirm-lock
node scripts/keycloak-admin.mjs devices .env "$USER_ID"
```

Scheitert ein Schritt, beide Kontostände und verbliebene Sitzungen in der
Administration kontrollieren und die Sperre nötigenfalls nachholen.
Vor einer erneuten Freigabe Identität persönlich prüfen, verbliebenen
Zugang und Geräteschutz klären, bei Bedarf Kennwort und Faktoren neu
einrichten und den Vorgang autorisieren lassen. Für einen verlorenen
Master-Zugang übernimmt die zweite autorisierte Person die Sperre im
Realm `master`. Das Werkzeug für den Praxis-Realm kann keine Master-Faktoren
ändern. Bei synchronisierten Passkeys auch die verbundenen Geräte und
die Zugangssicherung des verwendeten Anbieters prüfen.

## Nach einer Wiederherstellung

Vor der Netzfreigabe in einem isolierten Aufbau die aktuellen
Sperrentscheidungen und Geräteverluste seit dem Sicherungszeitpunkt
gegen beide Realms und die lokale Benutzerverwaltung abgleichen. Auch
entzogene Rechte, Anmeldemittel und das möglicherweise in älteren
Sicherungen noch vorhandene temporäre Konto prüfen. Bei abweichendem Stand
Sperren und Entzug erneut ausführen und kontrollieren. Bei einer Sperre vor
dem Wiederanlauf muss ein Versuch mit der alten Sitzung scheitern.
Neue Anmeldungen beider weiterhin befugten Personen und der Praxisleitung
getrennt prüfen. Fehlen verlässliche Unterlagen, den betroffenen Zugang
bis zur Klärung gesperrt lassen.

## Technische Probe mit synthetischen Konten

```sh
node --import tsx --test server/keycloak-ops.test.ts
BROWSER_CHANNEL=chrome node scripts/keycloak-browser.mjs
```

Die [Negativtests](../server/keycloak-ops.test.ts) arbeiten mit einem
lokalen HTTP-Testserver. Der [Browserlauf](../scripts/keycloak-browser.mjs)
benötigt einen lokalen Docker-Daemon mit Compose, Node.js 24, OpenSSL,
Chrome und Playwright. Falls Playwright außerhalb des Projekts installiert
ist, `PLAYWRIGHT_MODULE` auf dessen `index.mjs` setzen. Er verwendet
eigene Ports, neue Volumes und eine frische temporäre Konfiguration.
Die vier Serverdienste laufen im isolierten Compose-Aufbau.
Der Browser verwendet HTTP auf `localhost` mit zwei virtuellen
WebAuthn-Geräten. Er prüft die Anmeldung mit Kennwort und
Sicherheitsschlüssel, die Anmeldung mit Passkey und zusätzlichem OTP,
Geräteverlust und den Wiederzugang mit dem verbliebenen Schlüssel.
In der deutschen Keycloak-Oberfläche kann auch der USB-Schlüssel
bei der Auswahl des zweiten Faktors als „Passkey“ erscheinen.
Die Prüfung vergleicht Typ und Signaturzähler beider Geräte.

Die [Passkey-Dokumentation](https://www.keycloak.org/docs/26.8.2/server_admin/index.html#passkeys)
beschreibt den Keycloak-Standardablauf. Für OpenHealth gilt der
[mitgelieferte Ablauf](../keycloak/openhealth-realm.json) mit zusätzlicher
Abfrage des zweiten Faktors. Angepasste Realms, echte Sicherheitsschlüssel,
Browser der Praxis, HTTPS, Geräteschutz und getrennte verantwortliche
Personen müssen am Standort erprobt werden.

## Lokaler Nachweis am 15. Dezember 2026

Alle drei Tests mit lokalem HTTP-Testserver und der gesonderte
Browserlauf mit Keycloak 26.8.2, Chrome und zwei virtuellen
WebAuthn-Geräten bestanden. Die Anmeldung über den USB-Schlüssel
und die kennwortlose erste Stufe über den Passkey führten jeweils
durch die vorgesehene zweite Prüfung. Nach dem Verlust des virtuellen
Passkeys war der Zugang gesperrt und die App-Sitzung ungültig.
Der verbliebene USB-Schlüssel funktionierte nach gesonderter Freigabe.
Das temporäre Konto fehlte auch nach dem Neustart des Containers.
Beide persönlichen Testkonten konnten sich mit OTP erneut an der
Admin-Konsole anmelden.

Beim schnellen Containerwechsel meldete Keycloak vorübergehend einen
Clusterkonflikt. Die reguläre Bereitschaftsprüfung wartete, bis der Dienst
selbst wieder startbereit war. Die Probe behält dafür eine Obergrenze von
240 Sekunden bei. Bei anhaltendem Fehler die Ursache klären und den
Zugang gesperrt lassen.
