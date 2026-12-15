# OpenHealth lokal entwickeln und testen

Für einen ersten Rundgang genügt die [Compose-Demo](../README.md#demo-ausprobieren)
auf Port 5174. Die folgende Anleitung startet Vite und Express direkt aus
dem Quellcode. Keycloak läuft in Docker.

## Entwicklungsumgebung einrichten

Verwende eine neue Arbeitskopie, Node.js 24 mit npm, Docker Compose v2,
OpenSSL und eine POSIX-Shell. Lege eine leere PostgreSQL-Datenbank
`openhealth_dev` an. Das Entwicklungskonto muss Tabellen anlegen dürfen.
Halte Entwicklungs-, Test- und Demodaten getrennt.

Erzeuge im Projektordner die lokale Konfiguration.

```sh
./scripts/setup.sh --demo
```

Ergänze die folgenden Werte in der erzeugten `.env` vor dem ersten
Realm-Import. Passe die Datenbankadresse an deine lokale Installation an.

```dotenv
DATABASE_URL=postgresql://localhost/openhealth_dev
APP_ORIGIN=http://127.0.0.1:5173
OIDC_ISSUER=http://127.0.0.1:8080/realms/openhealth
```

```sh
docker compose up -d --wait keycloak
npm ci
npm run dev
```

Öffne [Vite auf Port 5173](http://127.0.0.1:5173) und melde dich mit
`admin@openhealth.local` und dem `ADMIN_PASSWORD` aus **`.env`** an.
Die separate Compose-Demo verwendet dafür `.env.demo`.

Vite leitet API-Aufrufe an Port 3000 weiter. Der Backchannel im mitgelieferten
Realm erreicht nur die App in Compose. Beim lokalen Node-Prozess bleibt die
regelmäßige Sitzungsprüfung aktiv. Beende die Entwicklungsserver mit
**Strg+C** und Keycloak mit `docker compose stop keycloak`.

## Build prüfen

```sh
npm run typecheck
npm run build
```

Der Build erzeugt `dist/client` und die kompilierte API in `dist/server`.
`npm start` liefert beides über denselben Port aus. Passe dafür zuvor
`APP_ORIGIN` und die in Keycloak registrierten Redirect-URIs an den
gemeinsamen Port an. Der Server führt ausstehende Migrationen beim
Start in einer Transaktion aus.

## Tests ausführen

```sh
npm test
```

Ohne Testdatenbank überspringt der Testlauf die Datenbankintegration.
Für die Integrationstests brauchst du eine eigene leere PostgreSQL-Datenbank.
Jeder Test legt ein eigenes Schema an und entfernt es am Ende wieder.

```sh
TEST_DATABASE_URL=postgresql://localhost/openhealth_test npm test
TEST_DATABASE_URL=postgresql://localhost/openhealth_test npm run test:release
```

Der zweite Befehl verlangt eine Testdatenbank und prüft, dass alle
verpflichtenden Tests gelaufen sind.

| Aufgabe | Befehl und Voraussetzungen |
| --- | --- |
| Betriebswerkzeuge testen | `npm run test:ops` mit Python ab 3.10, Node.js 24, OpenSSL, age und age-keygen |
| [Freigabe prüfen](freigabe.md) | `npm run release:check` aus einem sauberen Git-Checkout, einschließlich Keycloak mit TOTP, Schlüsselwechsel, fehlgeschlagener Migration und Wiederherstellung |
| [Technische Generalprobe](generalprobe.md#technische-probe-wiederholen) | `npm run rehearsal:check` mit vorbereitetem Playwright, zehn gleichzeitigen Sitzungen und 10.000 Testpersonen |
| [Suchzeiten messen](suchmessung.md) | `PILOT_BROWSER=1 npm run benchmark:patients` und `npm run benchmark:search` mit eigener Testdatenbank |
| [Geräte vergleichen](vergleichsmessung.md) | Nach dem Build `npm run benchmark:report -- run --out probe.json` für Browserzeiten und beide API-Messungen |

## Weiterführende Dokumentation

- [REST-API und Ereignisse](../server/README.md)
- [Modul-SDK](../modules/README.md) mit [Physiotherapie](../modules/physiotherapy/manifest.json) und [Ergotherapie](examples/ergotherapie.json) als Beispielen
- [Änderungen testen und einreichen](../CONTRIBUTING.md)
