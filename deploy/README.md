# OpenHealth auf Dokploy

Als Docker Compose aus dem öffentlichen Git-Repository auf main mit dem Pfad
`./compose.dokploy.yaml` bereitstellen. Auf dem Zielserver müssen das externe
Netz `dokploy-network`, die Traefik-Einstiegspunkte `web` und `websecure` und
der Zertifikatsresolver `letsencrypt` vorhanden sein. Die Hosts werden über
Labels konfiguriert. In Dokploy keine zusätzlichen Domain-Router erzeugen.

- https://openhealth.whatifthis.works/ liefert die deutsche Website.
- https://docs.openhealth.whatifthis.works/ liefert die englische Entwicklerdokumentation mit dem deutschsprachigen Bereich [Zertifizierung in Deutschland](https://docs.openhealth.whatifthis.works/germany/).
- https://demo.openhealth.whatifthis.works/ öffnet die Startseite mit erfundenen Terminen und Aufgaben.
- https://designsystem.openhealth.whatifthis.works/ zeigt die UI-Komponenten der OpenHealth-App.

Für jeden Host einen DNS-A-Eintrag ohne Proxy auf den Dokploy-Server setzen.
Vor dem ersten Aufruf HTTPS prüfen. Das Designsystem verwendet einen eigenen
TLS-Router für sein Zertifikat.

## Designsystem

Mit `npm run design-system` die lokale Vorschau auf Port 5176 starten.
`npm run build:design-system` erzeugt ausschließlich den Katalog unter
`dist/design-system/`. Caddy akzeptiert dafür GET und HEAD. Nach dem Deployment
den Link unter „Go deeper“ und im Abschnitt „Design system“ auf der Seite
`/contributing/` prüfen und in der Vorschau ein Codebeispiel öffnen.

## Online-Demo

Die Vite-Variante `public-demo` erzeugt die Beispieldaten im Browser. Es gibt
weder eine Anmeldung noch eine Praxis-API. Caddy akzeptiert nur GET und HEAD.
Die lokale Entwicklerinstallation mit `npm run demo` bleibt davon unabhängig.

Zum lokalen Testen im Hauptverzeichnis `npm run demo:public` starten und
[Port 5175](http://127.0.0.1:5175/) aufrufen. `npm run build:demo` erzeugt
den statischen Export unter `dist/public-demo/`.

Beim Wechsel vom bisherigen Dokploy-Stack die alten Datenbank- und
Schlüsselvolumes geschützt aufbewahren und ihre Aufbewahrungsfristen prüfen.
Die statische Demo bindet sie nicht ein. Die bisherigen Dienste für Praxis,
Anmeldung und Datenbanken werden für die öffentlichen Seiten nicht mehr benötigt.

Nach dem Deployment die Website, die direkte Doku-URL
`/api/reference/pilot/previewManifest/` sowie Tagesplan, Aufgaben und Kalender auf der Demo-Domain
prüfen. Die Demo muss ohne Konto starten und darf keine Schreibaktionen anbieten. Unter `/api/v1/me`, `/admin/` und
`/realms/openhealth/` darf keine Anwendung erreichbar sein.
