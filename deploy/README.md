# OpenHealth auf Dokploy

Als Docker Compose aus dem öffentlichen Git-Repository auf main mit dem Pfad
`./compose.dokploy.yaml` bereitstellen. Auf dem Zielserver müssen das externe
Netz `dokploy-network`, die Traefik-Einstiegspunkte `web` und `websecure` und
der Zertifikatsresolver `letsencrypt` vorhanden sein. Die drei Hosts werden über
Labels konfiguriert. In Dokploy keine zusätzlichen Domain-Router erzeugen.

- https://openhealth.whatifthis.works/ liefert die deutsche Website.
- https://docs.openhealth.whatifthis.works/ liefert die englische Dokumentation.
- https://demo.openhealth.whatifthis.works/ führt zur getrennten Testinstallation.

Drei DNS-A-Einträge ohne Proxy auf den Dokploy-Server setzen. Vor dem ersten
Aufruf HTTPS prüfen. Die beiden statischen Exporte teilen sich nur den Webserver.
Die Datenbanken und die interne Keycloak-Verwaltung haben keinen Host-Port.

## Testzugang und Betrieb

Nur erfundene Daten verwenden. Das App-Backend erzeugt die Beispieldaten.
Keycloak läuft absichtlich mit den regulären Vorgaben für Kennwortwechsel und
Zweitfaktor. Das anfängliche Kennwort für `admin@openhealth.local` lässt sich
einmalig in einer privaten Dokploy-Konsole des Dienstes `keycloak` ablesen.

```sh
grep '^ADMIN_PASSWORD=' /run/config/env
```

Nach der ersten Anmeldung gilt das neu gewählte Kennwort. Keinen Adminzugang
veröffentlichen. Zusätzliche Tester erhalten individuelle Konten. Der Dienst
`initialize` endet planmäßig mit Exitcode 0. Er erzeugt nur beim ersten Start
Schlüssel im Volume `state` und stellt jedem Dienst seine eigene Konfiguration
bereit. Die Volumes `state`, `pgdata` und `authdata` gehören zusammen.
Sie überstehen ein Deployment und müssen bei einer Wiederherstellung zusammenpassen.

Für die Kontrolle nach dem Deployment die Website, die direkte Doku-URL
`/api/reference/pilot/previewManifest/`, den Demo-Pfad `/api/v1/health` und
die Weiterleitung von `/api/v1/auth/login` zur Anmeldung prüfen. Auf dem
Demo-Host müssen `/admin/` und `/realms/master/` den Status 404 liefern.
