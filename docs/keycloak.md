# Kontoverwaltung mit Keycloak

## Betrieb

Für die Ersteinrichtung, die Ablösung des temporären Master-Kontos,
Geräteverlust und den Abgleich nach Wiederanlauf gilt die
[Betriebsanleitung für Keycloak](keycloak-betrieb.md).

OpenHealth verwendet zwei getrennte OIDC-Clients im Realm `openhealth`.

- `openhealth` verarbeitet Anmeldungen über den Authorization Code Flow mit
  PKCE. Konten werden über Aussteller und unveränderliche Benutzer-ID verknüpft.
- `openhealth-accounts` nutzt serverseitig Client Credentials und die
  Realm-Verwaltungsrolle `manage-users`. Der Client ist für Browser- und
  Passwortanmeldungen gesperrt. Er kann Benutzer und Gruppen des gesamten
  Praxis-Realms verwalten. Das Praxis-Realm daher ausschließlich für diese
  Installation verwenden. Die Webanwendung bekommt keine Zugangsdaten des
  Keycloak-Masteradministrators. Das Geheimnis `OIDC_MANAGEMENT_SECRET` wie ein
  administratives Kennwort schützen. Der Zugriff auf den Browser des
  Mitarbeiters erfordert kein Verwaltungs-Token.

Die im Realm vergebene Berechtigung und das Keycloak-Dienstkonto sind in
[Keycloaks Administrationshandbuch](https://www.keycloak.org/docs/latest/server_admin/index.html)
beschrieben. Der Server verwendet die [Keycloak Admin REST API](https://www.keycloak.org/docs-api/latest/rest-api/index.html).

### Teamzugänge

1. Im Team die Person mit Name, E-Mail und den benötigten Rollen anlegen.
   Die Einrichtung eines neuen Keycloak-Zugangs auswählen. Alternativ ein
   vorhandenes Teammitglied ohne Anmeldung bearbeiten.
2. Das einmal eingeblendete Startkennwort geschützt an die identifizierte Person
   übermitteln. Bei der Erstanmeldung setzt sie selbst ein neues Kennwort.
   Falls ein Konto mit derselben E-Mail bereits existiert, wird keine
   automatische Verknüpfung vorgenommen. Die Praxisleitung kann die geprüfte
   UUID einer vorhandenen Identität einmalig zuordnen.
3. Nur in OpenHealth erstellte Zugänge unterstützen das administrative
   Zurücksetzen des Kennworts in der App. Die Anmeldeadresse bleibt auch
   bei Änderung der lokalen Kontaktadresse erhalten. Extern verknüpfte
   Konten und das initiale Administratorkonto sind getrennt in Keycloak
   zu verwalten.
4. Eine Deaktivierung beendet den lokalen Zugang. Bei verwalteten Konten
   versucht die Anwendung zusätzlich die Sperrung und Abmeldung in Keycloak.
   Bei einer Fehlermeldung die zentrale Sperre nachholen. Bei extern
   verknüpften Konten beide Systeme separat berücksichtigen.

### Anmeldemittel

Im regulären Realm wird beim ersten Login die Einrichtung eines
zeitbasierten Einmalcodes angeboten. Nach der Registrierung eines
WebAuthn-Sicherheitsschlüssels kann dieser alternativ als zweiter Faktor
dienen. Ein Passkey ist ein Anmeldemittel für den ersten Schritt. Der
zusätzliche zweite Schritt bleibt in der Standardinstallation aktiv.
Im Demo-Realm ist die zweite Prüfung deaktiviert.

Die App stößt Registrierungen als Keycloak-Aktionen an. Die Person meldet
sich dazu erneut persönlich an. Nach Rückkehr die Liste der hinterlegten
Anmeldemittel kontrollieren. Ein Abbruch der Aktion kann ebenfalls zur
Anwendung zurückführen. Für Passkeys und Hardware-Schlüssel eine dauerhaft
erreichbare [HTTPS-Adresse](https.md) mit geeignetem DNS-Namen verwenden.
Eine IP-Adresse ist für diese Einrichtung ungeeignet. Vor dem Praxiseinsatz
die konkreten Endgeräte, Browser, Schlüssel und Wiederherstellungsverfahren
prüfen.

## Update eines bestehenden OpenHealth-Realm

Bei Neuinstallation erledigen `./scripts/setup.sh` und der Realm-Import
die Einrichtung. Vor dem Upgrade eines vorhandenen Keycloak-Systems ein
vollständiges Sicherungspaar und die alte Konfiguration geschützt sichern.
Die Datenbankmigration aktualisiert den Keycloak-Realm nicht automatisch.

Auf dem Compose-Host mit Node.js 24 und noch laufendem Keycloak ausführen.
Für eine alte Demo statt `.env` die Datei `.env.demo` verwenden und danach
`npm run demo` starten.

```sh
node scripts/keycloak-upgrade.mjs .env
docker compose up -d --wait --build
```

Ist der alte Dienst bereits gestoppt, zunächst die fehlenden Konfigurationswerte
ergänzen und ausschließlich Keycloak samt seiner Datenbank starten. Anschließend
das vollständige Upgrade wie oben ausführen.

```sh
node scripts/keycloak-upgrade.mjs .env --prepare
docker compose up -d --wait keycloak
```

Die Datei muss privat sein (Modus `0600`). Das Skript ergänzt fehlende
`OIDC_MANAGEMENT_SECRET` und `OPENHEALTH_DATA_KEY` und behält vorhandene
Werte bei. Die ergänzte Konfiguration eigenständig und verschlüsselt sichern.
Ein verlorener Datenschlüssel lässt sich aus einem Datenbankbackup nicht
rekonstruieren. Vorhandene verschlüsselte Daten benötigen ihren bisherigen
Schlüssel.

Das Skript spricht ausschließlich den lokalen Keycloak-Port auf `127.0.0.1`
an. Es prüft die Zugehörigkeit des bekannten Anmeldeclients, legt den
Verwaltungsclient an, setzt seine Rollen und prüft dessen API-Zugriff. Das
Skript nutzt ein einmalig im lokalen Prozess bereitgestelltes, kurzlebiges
`KC_UPGRADE_TOKEN` eines berechtigten Administrators oder das bei der
Erstinstallation angelegte temporäre Bootstrap-Konto, solange dieses noch
aktiv ist. Nach der Ablösung mit `KC_BOOTSTRAP_ADMIN_PASSWORD=retired`
ist ein gültiges Token erforderlich. Ein Token nur über einen geschützten Prozesskontext übergeben,
anschließend entfernen und niemals in `.env` eintragen.

Der ursprüngliche zweistufige Anmeldeablauf wird bei erkanntem Standardaufbau
durch einen zusätzlichen Ablauf mit Sicherheitschlüssel-Option ergänzt.
Der alte Ablauf bleibt erhalten. Individuell veränderte Abläufe müssen durch
die Administration geprüft werden. Dasselbe Skript kann nach einer Unterbrechung
erneut ausgeführt werden. Nach dem Update Anmeldung, zweiten Faktor,
Kontoeinrichtung, Berechtigungen und Zugangssperre mit Testdaten prüfen.
