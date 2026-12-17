# Signierte Pakete ab 1.0.0-rc.1

**Nur für technische Proben mit erfundenen Daten.** Die Signatur bindet
den Paketinhalt an einen Schlüssel. Eine Praxisfreigabe, die Identität des
Herausgebers und eine zweite fachliche Prüfung müssen getrennt belegt werden.

## Paket auswählen

| Zweck | Paket | Was enthalten ist |
| --- | --- | --- |
| Quellen lesen, prüfen oder weiterentwickeln | `source` | `source.zip`, `components.json`, `CHANGELOG.md` sowie `source.json` mit SHA-256 je Datei und `source.json.sig` |
| Ersatzinstallation oder Offline-Update | `package` | Dieselben drei Beilagen, dazu `runtime.tar`, `images.tar`, `package-lock.json` und `LICENSE`. Für alle Dateien gemeinsam gelten `release.json` und `release.json.sig`. |

Im Quellpaket fehlen Images, npm-Cache, Datenbanken, Standortkonfiguration,
Zugangsdaten und private Schlüssel. Für einen Neubau müssen die Werkzeuge,
Abhängigkeiten und Basis-Images bereitstehen. Für den Wiederanlauf ohne
Netz das vollständige Offline-Paket samt [Sicherungsstand](wiederanlauf.md)
vorhalten. Die getrennte Übertragung nutzt den [Tresor](tresor.md).

## Quellpaket erstellen

Auf einem vertrauenswürdigen Build-Rechner den geprüften, sauberen
Quellstand verwenden. Python ab 3.10, Node.js 24 und die unabhängig
geprüften Skripte genügen für die Quellpaketbefehle. In einem geschützten
Schlüsselordner einmalig ein Schlüsselpaar erzeugen. Einen vorhandenen
privaten Freigabeschlüssel am vorgesehenen Ort weiterverwenden. Der
passende öffentliche Schlüssel mit Endung `.pub` muss dort daneben liegen.

```sh
umask 077
python3 -B scripts/ops.py keygen --key /sicher/release.key
python3 -B scripts/ops.py source --key /sicher/release.key \
  --out /srv/ausgabe/OpenHealth-1.0.0-rc.1
```

Der Befehl liest den aktuellen Quellordner. Mit `--root PFAD` lässt sich
ein separater Checkout auswählen. Der Paketbau prüft Versionsnummer,
Lockdatei, Build-Eingaben, Pflichtdateien und Kapitel der Versionshinweise.
Die Ausgabe erhält eine Ed25519-Signatur und wird nach erfolgreicher
Gegenprüfung unter einem freien Zielnamen bereitgestellt. Mit demselben
Schlüssel nie fremde, ungeprüfte Dateien oder Praxisarchive signieren.

Für den Quellumfang gelten die Auswahllisten in
[release_bundle.py](../scripts/release_bundle.py). Sie umfassen App,
Module, Verträge, Tests, Betriebswerkzeuge, Handbücher und die leere
Konfigurationsvorlage. Auslieferungsdateien vorab auf lokale Daten
prüfen. Die automatischen Filter können vertrauliche Inhalte in einer
beliebigen Quell- oder Textdatei übersehen. Das Quellpaket enthält den
tatsächlichen Stand der ausgewählten Dateien, auch uncommittierte
Änderungen. Vor Veröffentlichung [Freigabeprüfung](freigabe.md) auf
einem sauberen Commit wiederholen und Commit sowie beide Fingerabdrücke
im Freigabeprotokoll festhalten. Die Ausgabe des Quellarchivs verwendet
feste ZIP-Zeitstempel und normalisierte Dateirechte.

## Offline prüfen

Den öffentlichen Prüfschlüssel über einen zweiten vertrauenswürdigen
Weg beziehen und seinen Fingerabdruck vergleichen. Das Prüfprogramm von
einem bereits geprüften Datenträger ausführen. Bis zur Prüfung keine
Skripte aus dem zugestellten Paket ausführen.

```sh
python3 -B scripts/ops.py inspect-source \
  --package /mnt/ausgabe/OpenHealth-1.0.0-rc.1 \
  --release-key /etc/openhealth/release.pub
```

Die Prüfung erfordert weder Docker noch Internet. Sie kontrolliert
Signatur, exakten Dateibestand, Prüfsummen und den Inhalt des ZIPs ohne
Entpacken. Sie berechnet die Komponentenliste erneut und vergleicht die
Versionshinweise mit dem Stand im Archiv. `sha256` in der Ausgabe
bezeichnet das signierte Manifest. `source.sha256` identifiziert das
Quellarchiv. Beide mit der erwarteten Version und den getrennt
übermittelten Prüfsummen abgleichen. Nur bei erfolgreichem Abschluss
und Übereinstimmung in ein neues, leeres Verzeichnis entpacken.

## Vollständiges Offline-Paket

Den [Paketbau](wiederanlauf.md#2--signiertes-offline-paket-bereitstellen)
aus demselben Stand ausführen. Bereits beim Docker-Build erfasst
[build-inputs.mjs](../scripts/build-inputs.mjs) die SHA-256-Werte der
App-Eingaben. `package` vergleicht sie im lokalen Image mit den
Quellen und bindet die tatsächlichen Image-IDs an die Signatur.
Der Vergleich deckt Verwechslungen beim Verpacken auf. Ein kompromittierter
Builder könnte auch den Nachweis verändern. Einen unabhängigen,
reproduzierbaren Neubau ersetzt die Prüfung deshalb nicht.

```sh
python3 -B scripts/ops.py inspect --package /mnt/update/KANDIDAT \
  --previous /srv/openhealth-release/0.9 --release-key /etc/openhealth/release.pub
```

Das neue Prüfwerkzeug liest auch die früheren signierten 0.x-Pakete.
Bei diesen fehlt die Quellbeilage und die Einzelprüfung liefert
`source: null`. Die Werkzeuge aus 0.9 kennen die zusätzlichen Dateien
des Kandidaten noch nicht. Die letzte Sicherung mit dem bisherigen
Paket und den zugehörigen Werkzeugen abschließen. Für Vergleiche,
Übertragung und Wiederanlauf mit neuen Paketen alle Betriebswerkzeuge
gemeinsam aktualisieren. Die [Versionshinweise](../CHANGELOG.md) und
[Schritte für den Rückweg](wiederanlauf.md#6--update-und-rückweg)
vor Beginn lesen.

## Komponentenliste auswerten

`components.json` verwendet ein lokales JSON-Format. Für jedes im
Lockfile enthaltene npm-Paket sind Installationspfad, Name, Version,
Lizenzangabe, Integritätswert, direkte Abhängigkeit, Entwicklungsstatus
und optionale Installation aufgeführt. Liefert ein Paket eine Abhängigkeit
im eigenen Archiv ohne separaten Hash mit, bleibt `integrity` für diese
Abhängigkeit auf `null`. `bundledIn` nennt den Pfad des deklarierenden Pakets
und `bundleIntegrity` den Integritätswert seines Archivs. Ohne eigene Prüfsumme
oder nachvollziehbare Archivzuordnung wird die Übergabe abgebrochen.
Die Liste enthält auch Optionen
für andere Plattformen. Die tatsächlich installierte Teilmenge hängt von
Plattform und Build ab. Für mitgelieferte Modulmanifeste enthält sie
Kennung, Version und SHA-256. `declaredImages` führt die Image-Referenzen
aus Dockerfile und Compose einschließlich optionaler Profile auf.
`packagedImages` zeigt ausschließlich die im großen Paket enthaltenen
Image-IDs. Betriebssystempakete innerhalb der Images, lokale Erweiterungen
und externe Modellbestände sind gesondert zu prüfen. Aus Lizenzangaben
oder Prüfsummen folgt keine Bewertung der Komponenten oder ihrer Sicherheit.
