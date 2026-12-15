# HTTPS im lokalen Netz

Die optionale Datei `compose.https.yaml` ergänzt eine Caddy-Instanz mit einer
eigenen lokalen Zertifizierungsstelle (CA). Der Zugriff über den Browser
erfolgt per HTTPS an Port 443. Caddy leitet Anfragen im Docker-Netz über
HTTP an OpenHealth und Keycloak weiter. Die beiden direkten HTTP-Ports bleiben
wie bisher an die Loopback-Adresse des Hosts gebunden. Die Einrichtung setzt
einen vertrauenswürdigen Docker-Host voraus.

## Neue Testinstallation

Die folgenden Schritte sind der manuelle Weg. Bei bereits erfolgter
[Einrichtung mit dem Assistenten](betrieb.md) dessen Startbefehl und
Zertifikatsexport verwenden. Den Abschnitt zur Keycloak-Administration
auch in diesem Fall beachten. Alle Beispiele verwenden den Projektnamen
`openhealth` und die Datei `.env`. Bei einem anderen Projekt den Namen
in jedem Aufruf ersetzen. Nach einer Wiederherstellung im
Ersatzverzeichnis zusätzlich `-f pinned.json` hinter
`-f compose.https.yaml` angeben.

1. Zwei unterschiedliche Namen in der lokalen DNS-Verwaltung einrichten.
   Für einen Einzelplatztest können `praxis.test` und `login.test` auf
   `127.0.0.1` verweisen. Die Namen müssen auch auf den Endgeräten auflösbar
   sein. Für den Netzwerkbetrieb eigene feste DNS-Namen verwenden.
2. `./scripts/setup.sh` ausführen und **vor dem ersten Start** die folgenden
   Werte in `.env` ergänzen. Keine abschließenden Schrägstriche, IP-Adressen
   oder Ports in den beiden öffentlichen Adressen verwenden.

```dotenv
APP_ORIGIN=https://praxis.test
KEYCLOAK_ORIGIN=https://login.test
HTTPS_BIND=127.0.0.1
```

3. Die Dienste mit der Zusatzdatei starten. Für weitere Compose-Befehle
   dieselbe Dateikombination und denselben Projektnamen beibehalten.

```sh
docker compose -p openhealth -f compose.yaml -f compose.https.yaml config --quiet
docker compose -p openhealth -f compose.yaml -f compose.https.yaml up -d --wait --build
docker compose -p openhealth -f compose.yaml -f compose.https.yaml cp https:/data/caddy/pki/authorities/local/root.crt ./openhealth-ca.crt
openssl x509 -in openhealth-ca.crt -noout -subject -dates -fingerprint -sha256
```

4. Die Vertrauenskette prüfen. Diese Beispiele verwenden die oben genannten
   DNS-Namen. Eine abgeschaltete Zertifikatsprüfung würde Fehler verdecken.

```sh
curl --cacert openhealth-ca.crt https://praxis.test/api/v1/health
curl --cacert openhealth-ca.crt https://login.test/realms/openhealth/.well-known/openid-configuration
```

5. Nur das **öffentliche** Zertifikat `openhealth-ca.crt` über den
   administrierten, vertrauenswürdigen Verteilweg der Praxis an die vorgesehenen
   Testgeräte verteilen. Fingerabdruck unabhängig vergleichen. Caddy installiert
   keine Zertifikate auf dem Host. Betriebssysteme und Browser können getrennte
   Vertrauensspeicher haben. Anschließend die Anwendung über die HTTPS-Adresse
   öffnen und Anmelden, Sperren, zweiten Faktor und Abmelden prüfen.
6. Erst für den LAN-Test `HTTPS_BIND` auf die konkrete private LAN-Adresse
   des Hosts umstellen und die Dienste mit demselben Befehl neu starten.
   Den Zugang auf die vorgesehenen Systeme im Praxisnetz beschränken.
   Keine Portweiterleitung aus dem Internet konfigurieren.

## Keycloak-Administration

Der Proxy leitet standardmäßig nur das Praxis-Realm und dessen Ressourcen
weiter. Das Dienstkonto arbeitet intern. Der Browser-Zugriff auf das
`master`-Realm und die Administrationskonsole ist gesperrt. Für die einmalige
Einrichtung und spätere Administrationsarbeiten den Proxy vorübergehend nur
an die Loopback-Adresse binden. Die Beispielnamen müssen dazu auf dem
Host währenddessen beide auf `127.0.0.1` auflösen. Das ist bei einer
bisherigen LAN-Bindung separat auf dem Administrationshost vorzubereiten.
In einem Wartungsfenster ausführen.

```sh
HTTPS_BIND=127.0.0.1 KEYCLOAK_ACCESS=maintenance docker compose -p openhealth -f compose.yaml -f compose.https.yaml up -d --no-deps https
```

Die Konsole auf dem Host unter `https://login.test/admin/` öffnen. Nach
der Arbeit abmelden, den regulären Modus wiederherstellen und prüfen,
dass der öffentliche Aufruf von `/admin/` wieder Status 404 liefert.

```sh
KEYCLOAK_ACCESS=public docker compose -p openhealth -f compose.yaml -f compose.https.yaml up -d --no-deps https
```

Eine vorübergehend eingerichtete Namensauflösung auf dem Host zur
ursprünglichen Bindeadresse zurückführen. Den Sperrtest für den
öffentlichen Modus mit dem tatsächlichen Anmeldenamen und der
geprüften CA ausführen. Für das Beispiel wird HTTP 404 erwartet.

```sh
curl --cacert openhealth-ca.crt -sS -o /dev/null -w '%{http_code}\n' https://login.test/admin/
```

## Betrieb und Grenzen

- Die CA und ihre privaten Schlüssel befinden sich im Docker-Volume
  `certificates`. Wer die Schlüssel kontrolliert, kann von den Clients als
  vertrauenswürdig akzeptierte Zertifikate ausstellen. Zugriff begrenzen,
  Wiederherstellung und Entzug des Vertrauens planen. Das Datenbankbackup
  enthält dieses Volume nicht. `docker compose down -v` würde auch die
  Zertifizierungsstelle und beide Datenbanken entfernen.
- Bei vorhandener Praxis-PKI deren freigegebenen Prozess für Zertifikate
  und Vertrauensverteilung bevorzugen. Das Beispiel enthält eine eigene
  lokal betriebene CA.
- **Bestehende Installation** vor dem Wechsel separat sichern und eine
  Umstellung der in Keycloak registrierten Redirect-URIs, des öffentlichen
  Ausstellers und der gespeicherten Benutzerzuordnungen planen. Auch bereits
  registrierte WebAuthn-Anmeldemittel sind an ihren Domainkontext gebunden.
  Für einen isolierten HTTPS-Test ein neues Projekt mit eigener Konfiguration,
  eigenen Volumes und freien Ports verwenden.
- Caddy setzt die Angaben zur ursprünglichen Anfrage für
  [Keycloaks Reverse-Proxy-Betrieb](https://www.keycloak.org/server/reverseproxy)
  und verwendet die [lokale Caddy-CA](https://caddyserver.com/docs/automatic-https#local-https).
  Die HTTPS-Vorlage ersetzt keine Sicherheitsprüfung der gesamten Installation.
