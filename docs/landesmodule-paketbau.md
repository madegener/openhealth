# Zwei unabhängige Paketbauten vergleichen

**OpenHealth 9.5 im Übungspaket 10.0 · Nur synthetische Daten**

Ziel ist ein nachvollziehbarer Neubau der [Landesprobe](landesmodule.md).
Beide Teams erhalten dieselbe veröffentlichte Quellfassung einschließlich
der Abhängigkeitsliste und der öffentlichen Prüfbelege. Eine Praxisdatenbank,
Konten oder private Signaturschlüssel werden dafür nicht benötigt.

## Auf zwei Rechnern bauen

Jedes Team beginnt in einer neuen lokalen Kopie derselben geprüften Quelle.
Im entpackten Übungspaket liegt diese Kopie im Ordner `Quellen`.
Die freigegebene Herkunft und den erwarteten Stand vorab über einen
gesonderten Weg abgleichen. Nur vertrauenswürdige Quellen ausführen.

Für die Vergleichsprobe sind Node.js 24 mit npm und Python 3 erforderlich.
Für einen vollständig lokalen Bau muss der npm-Cache alle im Lockfile
festgelegten Pakete für die jeweilige Plattform enthalten. Den Cache vor
dem Offline-Versuch auf dem jeweiligen Baugerät mit `npm ci` vorbereiten.
Bei einem unvollständigen Cache den fehlenden Bestandteil nachprüfen und
die Offline-Probe von Anfang an wiederholen.

```sh
node --version
npm --version
python3 -c 'import sys,zlib; print(sys.version, zlib.ZLIB_RUNTIME_VERSION)'
npm ci --offline --no-fund --no-audit
npm run landesmodule:paket -- ../ergebnis
```

Team A und Team B verwenden getrennte Eingabe- und Zielverzeichnisse.
Die erzeugte ZIP-Datei und die gemessene SHA-256-Prüfsumme getrennt
aufbewahren. Noch kein vorhandenes Paket ersetzen.

## Die fertigen ZIP-Dateien vergleichen

Nach Übergabe beider lokalen Dateien den Vergleich aus einer vertrauten
Quellkopie starten. Die Namen der lokalen Kopien dürfen abweichen.

```sh
node scripts/country-build.mjs ../Team-A.zip ../Team-B.zip
```

Der Vergleich benötigt nur Node.js und Python 3. Er liest die Dateien im
Archiv, ohne sie zu entpacken oder Programme aus den Archiven zu starten.
Er prüft die Dateipfade und die Pflichtbestandteile der Landesprobe mit
beiden Profilen, berechnet SHA-256 für jede Nutzdatei und vergleicht
die vollständige Liste mit `SHA256SUMS`. Danach prüft er das Dateiverzeichnis
beider Pakete, die Prüfsummen und die vollständigen ZIP-Bytes. Der Exitcode
ist nur bei Übereinstimmung null. Die Größenbegrenzung für diese Laborprobe
liegt bei 32 MiB je ZIP-Datei, 64 MiB unkomprimiert und 2.048 Einträgen.

| Bestandteil | Erwartung im Versuch |
| --- | --- |
| Landesprofile, Regeln, Prüffälle und Freigabebelege | Dieselben veröffentlichten JSON-Dateien. Die öffentlichen Signaturen bleiben unverändert. |
| Quelltext, Abhängigkeitsliste, Lizenzen und Anleitungen | Identischer Inhalt je Datei. Keine Praxisdaten oder lokalen Zugangsdaten einfügen. |
| Leser, Belege und Prüfergebnisse | Der vorgegebene Fall erzeugt dieselben Dateien, unabhängig vom Ablageort und der Uhr des Baugeräts. |
| ZIP und Prüfliste | Sortierte Pfade, feste Dateirechte und ZIP-Zeit 01.01.1980 um 00:00 Uhr. DEFLATE mit Stufe 9. Beide ZIP-Dateien müssen bytegleich sein. |
| Externe Protokolle | Name des Bauteams, Ort, Datum, Dauer und Werkzeugfassungen dürfen sich unterscheiden. Sie bleiben außerhalb des Archivs. |

Die Erzeugung neuer Schlüssel und Signaturen gehört zu einer neuen,
separat zu prüfenden Vertrauenskette. Sie würde die Baueingaben ändern.
Die interne Prüfliste allein bestätigt weder Identität noch Herkunft des
Gesamtpakets. Öffentliche Testsignaturen gelten nur für die Landesmodule.

## Abweichungen klären

1. Bei einer fehlerhaften Prüfliste die betroffene Kopie sperren. Übertragung,
   Herkunft und Dateivollständigkeit vor einem neuen Versuch nachvollziehen.
2. Bei unterschiedlichem Inhalt trotz gültiger Listen zuerst die gemeldeten
   Pfade vergleichen. Quellfassung, `package-lock.json`, öffentliche
   Freigabedateien, Werkzeugversionen und Plattform abgleichen.
3. Bei gleichen Nutzdateien und unterschiedlicher ZIP-Hülle zusätzlich
   Reihenfolge, Zeitangaben, Dateirechte, Kommentare und Kompressionsbibliothek
   vergleichen. Den Grund im getrennten Prüfprotokoll festhalten. Beiden
   Teams dieselben korrigierten Eingaben bereitstellen und erneut bauen.

| Prüfprotokoll außerhalb des Archivs | Team A | Team B |
| --- | --- | --- |
| Quelle und Abhängigkeitsstand | | |
| Node.js, npm, Python, zlib, Plattform | | |
| Ort und Zeitpunkt der Probe | | |
| ZIP-Prüfsumme | | |
| Abweichung, Erklärung und Korrektur | | |
| Wiederholung und Entscheidung | | |

## Automatisch auf einem Gerät wiederholen

Nach Vorbereitung der Abhängigkeiten `npm run test:country-build`
ausführen. Der Test verwendet nur die [aufgeführten Paketquellen](../scripts/country-kit.mjs).
Er erstellt zwei leere Verzeichnisse mit verschiedenen Pfadlängen,
Dateizeiten, Zeitzonen und Spracheinstellungen. Beide erhalten getrennte
lokale Installationen über `npm ci --offline` und einen eigenen Paketbau.
Die Baueingaben werden vor und nach jedem Lauf geprüft. In der Gegenprobe
müssen drei Varianten scheitern, und zwar eine geänderte Anleitung mit
neu berechneter Prüfliste, ein geänderter Leser mit alter Prüfliste und
ein bloßer ZIP-Kommentar.

Der automatische Versuch verwendet dieselben Systemwerkzeuge und den
vorbereiteten npm-Cache auf einem Rechner. Der Vergleich durch unabhängig
arbeitende Teams auf getrennten Baugeräten steht aus.
