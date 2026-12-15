# Optionales Startfenster für ein isoliertes Ersatzziel

Das Werkzeug `scripts/update_window.py` aus dem geprüften **Quellpaket** erlaubt einem lokalen Zeitplaner genau einen Start von `ops.py restore` mit einem freigegebenen Updatekandidaten. Ohne eingerichteten Auftrag passiert nichts. Das Skript ist kein Teil des installierten Laufzeitpakets.

Dies ist eine Probe für `local` und `offline-test`. Beide Profile binden die Anwendungsports an Loopback. Der Wiederanlauf startet Dienste auf dem Ersatzgerät. Dafür ein **separates, vom Praxisnetz getrenntes Ersatzgerät** mit freiem lokalen Docker-Dienst reservieren. Keine bestehenden Installationen auf diesem Gerät betreiben. Der Schalter `--isolated-host` bestätigt diese organisatorische Prüfung. Das Werkzeug kann die Netztrennung selbst nicht nachweisen. HTTPS, produktive Umschaltung, DNS, das Stoppen der Quelle und die Abnahme bleiben im [manuellen Verfahren](wiederanlauf.md).

## Vorbereiten

1. Die [Sicherung mit zugehörigem Paket prüfen](wiederanlauf.md) und die aktuelle Kontenliste einschließlich späterer Sperren über `ops.py authorize` bestätigen lassen. Die Kontenfreigabe gilt höchstens eine Stunde. Die Sicherung und ihren benachbarten Ordner `packages` nur lesbar einbinden.
2. Beide Pakete mit `ops.py inspect --previous PFAD-ALT --package PFAD-NEU --release-key /etc/openhealth/release.pub` vergleichen. Schema, Abhängigkeiten, Berechtigungen und Rückweg prüfen. Den SHA-256-Wert des Kandidaten aus `inspect` und den der Sicherung aus `ops.py verify` unabhängig abgleichen.
3. Einen vierten, getrennten Ed25519-Schlüssel auf der Freigabestation einmalig mit `python3 -B scripts/ops.py keygen --key /sicher/window` erzeugen. Nur `window.pub` als geprüften Vertrauensanker auf das Ersatzgerät übertragen. Alle vier öffentlichen Schlüssel unabhängig von Sicherung und Updatepaket bereitstellen.
4. Eine neue Projektkennung und einen freien absoluten Zielpfad vereinbaren. Auf dem Ersatzgerät ein leeres Elternverzeichnis im Besitz des ausführenden Kontos mit Modus 0700 und ohne symbolische Links anlegen. Freien Platz für Sicherungskopie, zwei temporäre Kopien des Kandidaten, Images und Volumes einplanen. Die Uhrzeit auf beiden Geräten prüfen.

## Signieren, prüfen und einmalig starten

Die folgenden Beispielwerte vor Verwendung austauschen. Die gemeinsame Funktion unter Bash oder Zsh in der geprüften Quellkopie auf beiden Stationen definieren. Pfade für die Eingabemedien dürfen sich unterscheiden. Projektkennung und absoluter Zielpfad müssen übereinstimmen.

```bash
umask 077
openhealth_fenster() {
  python3 -B scripts/update_window.py "$@" \
    --profile offline-test --project probe02 --into /srv/probe/ersatz02 \
    --snapshot /mnt/tresor/oh-GENERATION --candidate /mnt/update/KANDIDAT \
    --approval /sicher/zugang.json --window /sicher/fenster.json \
    --verify-key /etc/openhealth/backup.pub --release-key /etc/openhealth/release.pub \
    --approval-key /etc/openhealth/approval.pub --window-key /etc/openhealth/window.pub
}
```

Auf der Freigabestation Beginn und Ende in UTC mit Sekunden angeben. Das gesamte Startfenster muss ab dem Prüftermin der Kontenfreigabe innerhalb ihrer einstündigen Gültigkeit liegen. Die Datumseinträge dienen als Beispiele.

```bash
openhealth_fenster approve --key /sicher/window \
  --start 2027-01-20T18:05:00Z --end 2027-01-20T18:20:00Z \
  --confirm SHA256-DER-SICHERUNG --accept SHA256-DES-KANDIDATEN
```

Bei neuen, geänderten oder entfallenen Rechten ist zusätzlich **im selben Aufruf** `--accept-rights SHA256-DES-KANDIDATEN` nötig. Bei unveränderten Rechten entfällt der Schalter. Eine pauschal vorab erteilte Zustimmung wird abgewiesen. Maßgeblich ist der Vergleich der signierten Rechteverträge.

Beide Freigabedateien mit ihren jeweiligen `.sig`-Dateien auf das Ersatzgerät übertragen. Die signierte Fensterfreigabe bindet die vier Schlüssel, die Kontenfreigabe, die Sicherung, beide Pakete, die Rechteentscheidung, das Profil, das Projekt, den Zielpfad und den Zeitraum. Der private Fensterschlüssel bleibt auf der Freigabestation.

```bash
openhealth_fenster check
```

`check` prüft Signaturen, Hashwerte, Paketvergleich, Zeit und Zielpfad. `waiting` meldet einen künftigen Beginn und `ready` ein offenes Startfenster. Dieser Aufruf benötigt weder Docker noch age-Identitäten und verbraucht die Freigabe nicht. Die Entschlüsselbarkeit ist separat über `ops.py verify` zu prüfen. Ob die Docker-Ressourcen frei sind, prüft erst der Wiederanlauf.

Für den einmaligen lokalen Zeitauftrag die Funktion samt folgendem Aufruf in einem geschützten Skript mit festem Arbeitsverzeichnis hinterlegen. Beide privaten age-Identitäten nur für diesen Einsatz zugänglich machen. Den Auftrag innerhalb des Fensters ohne automatischen Wiederholungsversuch einplanen.

```bash
openhealth_fenster run --isolated-host \
  --identity /sicher/data.identity --config-identity /sicher/config.identity
```

## Fehler und Nachkontrolle

Der Beginn ist eingeschlossen, das Ende ausgeschlossen. Nach der Prüfung wird ein exklusiver Beleg `.openhealth-window-<SHA256>.used` im geschützten Elternverzeichnis erstellt. Direkt vor Übergabe an den Wiederanlauf wird die Uhr nochmals geprüft. Die Endzeit begrenzt den **Start**. Ein laufender Wiederanlauf kann länger dauern. Er prüft die Kontenfreigabe vor Dienstfreigabe erneut.

Pro reserviertem Ziel auf diesem Gerät lässt der Beleg nur einen Versuch zu, auch bei Abbruch. Das setzt ein dauerhaftes, vor Änderungen geschütztes Elternverzeichnis voraus. Ein Zurücksetzen des Verzeichnisses oder Kopieren auf weitere Geräte unterläuft diesen lokalen Schutz. Freigaben nur an das reservierte Gerät verteilen, den Beleg aufbewahren und nie für einen erneuten Versuch löschen.

Bei jedem Fehler den Auftrag deaktivieren und das Gerät isoliert lassen. Den Zustand der Dienste, Volumes und Belege prüfen. Für einen neuen Versuch neue Freigaben, ein anderes Ziel und eine andere Projektkennung verwenden. Bei Erfolg `restored-isolated` und `restore-report.json` mit der Freigabe vergleichen und den [Wiederanlauf samt Rückweg](wiederanlauf.md) fachlich prüfen. Keine automatisierte Übernahme von Praxisverkehr.

Die Tests verwenden synthetische Dateien, echte Ed25519-Signaturen und eine simulierte Übergabe an den Wiederanlauf. Sie installieren keine Software.

```bash
python3 -B -m unittest discover -s scripts -p 'update_window_test.py'
```
