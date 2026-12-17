# Muster 13 im laufenden Docker-Betrieb

**Prüfprotokoll vom 17.12.2026 · Lokale Demo mit synthetischen Akten · Berliner Zeit**

Die Anwendung übernahm den letzten erfolgreichen Abruf um 01:09:14 im
laufenden Betrieb. Der geöffnete Browser zeigte den neuen Zeitstempel ohne
manuelles Neuladen. Während eines simulierten Netzausfalls blieben die
geprüften Daten verfügbar. Die Anwendung sperrte weiterhin alle Tage außerhalb
des gemeinsamen Gültigkeitszeitraums.

## Aufbau

Die Prüfung lief im Compose-Projekt `openhealth-demo` mit dem Profil
`hmv-auto`. Die beiden vorhandenen PostgreSQL-Datenbanken und Keycloak
liefen weiter. Die Anwendung nutzte `HMV_PROFILE=auto`. Der Aktualisierungsdienst
lief mit `--watch` im separaten Netz `openhealth-demo_hmv-downloads` und der
Neustartregel `unless-stopped`. Nur dieser Dienst durfte in den gemeinsamen
Stammdatenordner schreiben.

Das Modul **Heilmittel verordnen** wurde über die angemeldete Demo-API
installiert und aktiviert. Die Browserprüfung verwendete eine vorhandene
synthetische Akte. Es wurde keine Verordnung gespeichert.

Für diesen Lauf wurden wegen ausgelagerter iCloud-Dateien die geprüften
Quellen lokal kopiert und als `openhealth-demo-app:hmv-20261217` gebaut.
Die beiden Python-Skripte und Compose-Dateien lagen für diesen Lauf in
`tmp/hmv-docker/`. Dieser lokale Ordner muss erhalten bleiben, solange
diese Container ihn einbinden. Für einen regulären Neubau mit lokal
verfügbaren Projektdateien gilt die [Startanleitung](heilmittelverordnung-updates.md#aktivieren-und-prüfen).

## Beobachtungen mit den veröffentlichten Daten

| Prüfung | Beobachtung |
| --- | --- |
| Abgleich mit vorhandenem Cache | Um 01:01:58 meldete der Dienst den gemeinsamen Zeitraum 01.01. bis 31.03.2027. |
| Datumsgrenzen | Die angemeldete API lieferte am 01.01. und 31.03.2027 jeweils HTTP 200, 44 Diagnosegruppen und 3.047 Cent für X0501. Am 31.12.2026 und 01.04.2027 antwortete sie mit HTTP 422. |
| Download ohne Cache | Ein separater Container lud von 01:04:54 bis 01:06:29 alle benötigten Quellen in einen leeren Ordner. Der Katalog war bytegleich mit dem vorhandenen Bestand. |
| Netzfehler | Ein zusätzlicher Importcontainer ohne Netzwerk schrieb um 01:05:26 den Fehlerstatus. Der Index blieb unverändert. Im Browser erschien eine Warnung. Alle vier Datumsprüfungen lieferten dieselben Ergebnisse wie zuvor. |
| Wiederanlauf | Nach dem Neustart allein des Aktualisierungsdienstes gelang der Abgleich um 01:06:28. Beim nächsten automatischen Abruf verschwand die Warnung im Browser. Das Ausstellungsdatum blieb erhalten. |
| Erneuter Abruf | Um 01:09:14 war der Abgleich erfolgreich. Die Startzeiten beider Container blieben unverändert. Die Anwendung antwortete auf die Gesundheitsprüfung mit HTTP 200. X0501 blieb bei 3.047 Cent. |

Der Katalog aus KBV 2027.1.4 und den [GKV-Quellen](heilmittelverordnung-updates.md#quellen-und-zeitliche-zuordnung)
hatte den SHA-256-Wert `c33df7ba255fbfed0889e4bd1ed0c2c35a2fe1c5a6cd5c588db96f9c52c49424`.
Der KBV-Download enthielt keinen Vorquartalsstand für Dezember 2026.

## Isolierte Simulation einer Korrekturlieferung

Zwei weitere Container arbeiteten ohne Netzwerk auf einer Kopie der Daten.
Der erste simulierte den Abruf, der zweite las fortlaufend über die
[Katalogauswahl der Anwendung](../server/modules/hmv-updates.ts).
Eine beschädigte ZIP-Datei löste einen Fehler aus. Beim nächsten Versuch
wurde die korrigierte synthetische Lieferung eingelesen.

In 66 Lesezyklen trat kein Lesefehler auf. Bis einschließlich 14.01.2027
blieb der Preis für X0501 bei 3.047 Cent. Vom 15.01. bis 31.03.2027 galt
der simulierte Preis von 3.210 Cent. Die alte Versionsbestätigung wurde für
den geänderten Zeitraum abgelehnt. Die Simulation hatte keinen Schreibzugriff
auf den Datenbestand der Demo.

Die Schleife forderte nach Erfolg, Fehler und erneutem Erfolg Wartezeiten
von 24 Stunden, einer Stunde und 24 Stunden an. Im Test wurde jeweils nur
drei Sekunden gewartet. Der Lauf belegt die Wiederholungslogik. Ein voller
Tageszyklus und eine neue offizielle Lieferung wurden nicht beobachtet.

## Kontrolle wiederholen

Nach dem [Start der Demo](heilmittelverordnung-updates.md#aktivieren-und-prüfen)
unter **Heilmittel verordnen → Vorgaben** die letzte erfolgreiche Prüfung
und den Zeitraum ablesen. Im Projektordner einen zusätzlichen Abruf auslösen.

```sh
docker logs --tail 10 openhealth-demo-hmv-updater-1
docker exec openhealth-demo-hmv-updater-1 python3 -B /opt/hmv/hmv_update.py --out /updates
curl --fail http://127.0.0.1:5174/api/v1/health
```

In der geöffneten Ansicht sollte sich der Zeitstempel innerhalb einer Minute
aktualisieren. Ein unveränderter Katalog behält seine Prüfsumme. Für
Fehlerfälle und Datumswechsel gibt es die [automatisierten Tests](heilmittelverordnung-updates.md#nachweis)
mit eigenen Testdaten. Die technische Prüfung ersetzt keine KBV-Zulassung.
