# OpenHealth OS · Installationsmedium im Labor

Ein Debian-Installationsabbild kann einen geprüften OpenHealth-Stand
mitbringen. Das Werkzeug schreibt ausschließlich eine neue ISO-Datei.
Debian wird interaktiv installiert. Die Einrichtung von OpenHealth erfolgt
danach in einem eigenen, bewusst gestarteten Schritt.

Der Bau unterstützt Debian-Hybridabbilder für UEFI auf `amd64` und
`arm64`. Die Probe mit Debian 13.8.0 für ARM64 prüfte am erzeugten
Abbild den Startkatalog, den UEFI-Eintrag, die EFI-Startdatei, die
MBR-Kennzeichnung, den signierten Paketstand und die Architektur aller
enthaltenen Images. Der Start auf konkreter Hardware, Firmware,
Netzwerkanschlüsse, Secure Boot, Datenträgerverschlüsselung und der
Vergleich mit der Installation auf einem zweiten Rechner stehen noch aus.
Es gibt keine Hardware- oder Betriebsfreigabe.

## 1 · Baurechner vorbereiten

- Eine separat beschaffte [Debian-ISO](https://www.debian.org/CD/netinst/) und ihren unabhängig bestätigten
  SHA-256-Wert bereithalten. Herkunft und [Signatur der Debian-Prüfliste](https://www.debian.org/CD/verify)
  vorab kontrollieren. Die abgeleitete ISO erhält einen eigenen Prüfwert.
- Ein [signiertes Offline-Paket](releasepaket.md) des Profils `local` mit
  vollständiger Quellbeilage verwenden. Alle Docker-Images müssen für
  Linux und die Zielarchitektur vorliegen. Den öffentlichen Ed25519-
  Prüfschlüssel getrennt beziehen. Private Schlüssel, Konfiguration,
  Sicherungen und Zugangsdaten gehören nicht auf das Installationsmedium.
- Python ab 3.10, Node.js 24 und xorriso mit Unterstützung für
  `-boot_image any replay` bereithalten. Platz für die ISO und eine
  temporäre, vollständige Kopie des Pakets einplanen. Gebaut wird mit dem
  unabhängig geprüften Werkzeug aus der Arbeitskopie. Der Zielordner muss
  bestehen und das Anlegen eines Hardlinks unterstützen.

## 2 · Abbild erstellen und unabhängig prüfen

Die Pfade an die Laborumgebung anpassen. `DEBIAN_SHA256` enthält den
geprüften Eingangswert in 64 kleinen Hexzeichen. Für einen AMD64-Rechner
`--arch amd64` und die passenden Eingabedateien verwenden.

```sh
python3 -I -B scripts/os_image.py build \
  --debian /labor/debian-arm64.iso --sha256 "$DEBIAN_SHA256" --arch arm64 \
  --release /labor/release --key /pruefstelle/software.key.pub \
  --out /labor/openhealth-arm64.iso
```

Der Befehl überprüft das Paket über `offline.release`, vergleicht die
Image-Kennungen mit den in `images.tar` enthaltenen Konfigurationen und
übernimmt mit [xorriso](https://manpages.debian.org/trixie/xorriso/xorriso.1.en.html) die Bootinformationen des Ausgangsmediums. Er fügt nur den
Ordner `/openhealth` mit Release, Werkzeugen und `media.json` hinzu.
Nach dem Bau liest er die Beilage aus der neuen ISO zurück und prüft
den Paketstand erneut. Eine belegte Zieldatei bleibt unverändert.

Den ausgegebenen Wert `sha256` für die **gesamte neue ISO** mit Version,
Architektur und `releaseSha256` außerhalb des Mediums geschützt an die
Prüfstelle übergeben. Er ist von `debianSha256` für die Debian-Vorlage
und `releaseSha256` für das signierte OpenHealth-Manifest zu unterscheiden.
Die Signatur von OpenHealth bezieht sich auf das Softwarepaket. Die
Vertrauensentscheidung für den Bootbereich und das gesamte Medium
benötigt den unabhängig bestätigten ISO-Prüfwert.

Vor dem ersten Start auf einem unabhängigen Rechner mit der geprüften
Arbeitskopie und dem übergebenen Wert `ISO_SHA256` kontrollieren.

```sh
python3 -I -B scripts/os_image.py verify \
  --iso /labor/openhealth-arm64.iso --sha256 "$ISO_SHA256" \
  --key /pruefstelle/software.key.pub
```

Bei einer Abweichung die Probe abbrechen. Die Werkzeuge zur Paketprüfung
stammen aus `source.zip`. Enthält eine frühere Quellbeilage den optionalen
ISO-Bauer noch nicht, vergleicht die Prüfung die mitgegebene Kopie von
`os_image.py` mit der getrennt verwahrten Fassung des Baurechners. Für
neue Stände müssen Werkzeug und signierte Quelle übereinstimmen.
Für die Laborprobe ein Release aus dem endgültigen Quellstand neu bauen.

## 3 · Neuinstallation im getrennten Labor

Auf einem freien Testrechner Debian interaktiv einrichten. Die Auswahl der
Datenträger und die Installation bleiben bei der zuständigen Person. Das
Abbild enthält die Docker-Images der Anwendung. Betriebssystempakete,
Treiber, Docker mit Compose, Python, OpenSSL, Node.js und deren Updates
müssen separat verfügbar sein. Insbesondere eine Debian-Netinst-Vorlage
kann zusätzliche Installationsquellen benötigen.

Nach Abschluss der Debian-Installation und Prüfung der Voraussetzungen das
verifizierte Medium schreibgeschützt einbinden. Im Beispiel liegt es unter
`/media/openhealth`. Der öffentliche Prüfschlüssel liegt auf einem anderen
Medium. Mit einem lokalen Docker-Dienst in einer leeren Laborumgebung
arbeiten. Einen **neuen**, bisher unbelegten Installationspfad wählen.

```sh
MEDIA=/media/openhealth
python3 -I -B "$MEDIA/openhealth/tools/os_image.py" install \
  --media "$MEDIA" --key /pruefstelle/software.key.pub --target "$HOME/openhealth-labor"
```

Dieser Schritt prüft nochmals Paket, Schlüssel und Zielarchitektur,
lädt die Images über `offline.install` in den lokalen Docker-Dienst,
erstellt `pinned.json` und führt das geprüfte `scripts/setup.sh` aus
`source.zip` aus. Die lokale `.env` enthält frische Geheimnisse und
`SEED_DEMO=false`. Sie verbleibt geschützt am Ziel. Die Dienste bleiben
gestoppt. Bei einem Fehler den unvollständigen Zielordner und etwaige
bereits geladene Images prüfen. Für einen neuen Versuch einen freien
Pfad benutzen.

Für eine erstmalige isolierte Probe einen bisher unbenutzten Compose-
Projektnamen wählen und die festgelegten Images verwenden.

```sh
cd "$HOME/openhealth-labor"
docker compose -p openhealth-labor -f compose.yaml -f pinned.json \
  up -d --no-build --pull never --wait
```

Die lokale [Erstanmeldung](deployment.md) und die
[Keycloak-Einrichtung](keycloak-betrieb.md) durchführen. Für eine
bestehende Praxis ist der [Wiederanlauf](wiederanlauf.md) mit der
gesicherten Konfiguration und den damaligen Schlüsseln erforderlich.
Eine frische Konfiguration kann diese Schlüssel nicht ersetzen.

## 4 · Ergebnis und Vergleich

`python3 -B scripts/os_image_test.py` prüft mit einem frisch signierten
Testpaket und simuliertem Docker-Dienst unter anderem falsche Architektur,
beschädigte Beilage, falsche Schlüssel, Bootmetadaten, Überschreibschutz und
die Erzeugung eigener Geheimnisse. Der reale ISO-Bau und die Rückprüfung
erfolgen separat mit den Befehlen aus Schritt 2.

Für den Vergleich denselben synthetischen Bestand einmal mit diesem
Medium und einmal über die [Compose-Anleitung](deployment.md)
einrichten lassen. Pro Durchlauf Hardware, Firmware, Architektur,
Release-Prüfwert, Dauer bis zur Anmeldung, notwendige Unterstützung,
fehlende Pakete und abweichende Wartungsschritte protokollieren. Erst
danach über die Pflege eines eigenen Installationsmediums entscheiden.
