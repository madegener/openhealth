# Ergebnisprüfung für Heilmittel vorbereiten

**Interne Probe am 17.12.2026 · OpenHealth 10.0.0-alpha.1 · Heilmittel verordnen 1.0.0 · keine Freigabe**

Das Modul arbeitet ausschließlich in der Testpraxis. Für den Antrag den genauen Auslieferungsstand einschließlich Trägersystem, Variante und Clients mit der Prüfstelle abstimmen. Eine Freigabe des Laborstands für echte Verordnungen liegt nicht vor.

## Prüfbericht

Die isolierte PostgreSQL-16-Testdatenbank und die beiden synthetischen Testpersonen waren für jeden Lauf frisch eingerichtet. Der Browser Chromium 151.0.7922.34 verwendete als festes Testdatum den 16.12.2026. Node.js 24.0.2. Die Eingangsdateien sind durch die [Prüfsummenliste](heilmittelverordnung.sha256) festgelegt.

| Abgleich | Ergebnis dieser Probe | Prüfgrenze |
| --- | --- | --- |
| [Katalog 2.7](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/EXT_ITA_VGEX_Anforderungskatalog_Heilmittel.pdf) | 39 eindeutige Pflichtkennungen in PDF-Reihenfolge mit bestandenen Tests und zusätzlichem Januar-Servertest | Der Abgleich erfasst Überschriften, Zuordnung und Testerfolg. Fachlich jeden Unterpunkt anhand der [Einzelprüfung](heilmittelverordnung-abnahme.md) gegenlesen. |
| [Prüfpaket 2.5](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/KBV_ITA_AHEX_Pruefpaket_Heilmittel.pdf) | 50 Tests bestanden, keine ausgelassen. 23 Anweisungen, 27 aufgezeichnete Teilabläufe einschließlich der fünf Wiederholungen in PF01.7 | Enthält erneut Katalogtests. Keine Addition der Testzahlen. Auslegungen siehe unten. |
|[Stammdaten](heilmittelverordnung-docker.md) | 11 Python- und 5 Node-Tests bestanden. Jahreswechsel, Quartalswechsel, defekte Lieferung und Korrektur simuliert. | Zweiter amtlicher Quartalsstand und vollständiger Tageszyklus offen. Die drei Profile trennen neue Einträge. Altbestände vor einem Test berücksichtigen. |
| Statistik | 19 aktive Ausstellungen, 262 Einheiten, 11.647,32 Euro mit Prüfpreisen | Eigene Kontrollrechnung, keine echte Abrechnung. |
| Belegprüfung | 74 Seiten in PF01 bis PF08 mit jeweils 32, 4, 10, 4, 4, 11, 3 und 6 Seiten. Davon 19 A5-Testdrucke. Acht MP4-Videos vollständig dekodiert. | Seitenfolge, Testkennzeichnung, Größe, Videodauer, Integrität und Dateinamen maschinell geprüft. Persönliche Sichtprüfung und physischer Ausdruck ausstehend. |

Lokales Prüfmuster `Zert_495_LOKAL.zip` mit 25.837.289 Bytes, SHA-256 `0c6239f2c19240cdd90012de03db3479869142225d2dca549da01c9387d8c80a`. Die Prüfsumme identifiziert nur diesen Lauf. Ein neuer Lauf erzeugt andere Dateien. Rohmitschnitte, Protokolle mit Testidentitäten, Formularentwurf, Statistik und Sichtprüfbogen bleiben außerhalb des öffentlichen Repositorys und des Abgabe-ZIPs.

## Belege reproduzieren

Zuerst die [Testpraxis](heilmittelverordnung-praxis.md) und die [Katalogprüfung](heilmittelverordnung-abnahme.md) einrichten. Für den vollständigen Browserlauf mit isolierter Testdatenbank, installierten Projektabhängigkeiten, Playwright samt Chromium und Videoaufnahme, FFmpeg, pypdf und ReportLab arbeiten. Den tatsächlichen Laufordner aus der Ausgabe übernehmen.

```sh
npm run build
npm run test:hmv:updates
npm run test:hmv:catalog > tmp/hmv/abnahme.log
python3 scripts/hmv-audit.py --results tmp/hmv/abnahme.log
HMV_PROFILE=prf HMV_EVIDENCE=1 npm run test:hmv
python3 scripts/hmv-evidence.py output/hmv/run-XXXXXX
```

Nur den erfolgreichen Komplettlauf verwenden. Ohne Kennung entsteht eine lokale Probe. Erst nach Zuteilung mit `--system-id` und den letzten drei Zeichen der Prüfnummer die benannte Fassung im selben Laufordner erzeugen. Das Skript bestätigt keine Zuteilung. Die Dateiliste mit der aktuell geforderten Benennung abgleichen. Für eine korrigierte Aufnahme einen neuen Laufordner verwenden. Die SHA-256-Werte sind eine Integritätskontrolle und keine digitale Signatur.

## Offene Rückfragen an die Prüfstelle

Entwurf für die fachliche Abstimmung zum [Prüfpaket](heilmittelverordnung-pruefmatrix.md#vor-einer-offiziellen-einreichung-klären), bisher nicht versandt.

1. Akzeptieren Sie für PF01.7–9 den unveränderten Stammtext „Warmpackungen“ und die getrennte Bewertung von Akutzeitraum und Zwölfwochenregel? Welche Meldung soll beim Wechsel von EX zu ZN dokumentiert werden?
2. Soll PF06.4 im offenen Entwurf aus PF06.3 fortgesetzt werden, wenn P3-11 die Ausstellung in Schritt 3 sperrt? Unser Lauf übernimmt den Eingabestand, korrigiert auf sechs und verwirft den Entwurf.
3. Welche Trefferlisten sind für PF08.3 gefordert? Wir prüfen beide Filter getrennt und zusätzlich die Schnittmenge.
4. Welche zusätzlichen Druckbelege, Clientvarianten und Testkarten sind für diese Integration erforderlich? Wie sollen die markierten Testausdrucke und die Maßprobe vorgelegt werden?

## Gegenprüfung vor einem Antrag

- [ ] Aktuelle Originale, Katalog, Prüfpaket und Anlagen mit dem Zielstand vergleichen. [Antrag 4.3](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/KBV_ITA_FMEX_AAZ_HMV.pdf) vom 15.05.2024, SHA-256 des unveränderten Formulars `0e5772a7cdb7af46b65dfd6edc9fb6a0f90f34ea7a735f5ac9b7787f36cf4235`.
- [ ] Antragsteller, Rechtsform, Pflege, Kostenanschrift, Verantwortliche, Clients, Betrieb und Support klären. Kennung nur bei Zuteilung übernehmen. Abschnitt 2.1 bis zur verantwortlichen Prüfung aller anwendbaren Anforderungen freilassen.
- [ ] Jede PDF-Seite und jeden Clip anhand des separaten Sichtprüfbogens abzeichnen. Drucker, Treiber, Papier, Skalierung 100 %, Lage der Felder, Messwerte, Abweichungen und zweite Prüfperson für P3-38 dokumentieren. Reale Karteneinlesung in der autorisierten Testumgebung belegen.
- [ ] [Anwenderanleitung](heilmittelverordnung-praxis.md) für die konkrete Variante fertigstellen. Änderungen, Störungsbehebung und Fristen aus Antrag und Auftrag mit verantwortlicher Vertretung erfassen.
- [ ] Eingang der Antragsbestätigung bzw. des Fehlerbriefs und die Vierwochenfrist gemäß Prüfpaket festhalten. Identische Abgabekopie mit Prüfsumme sichern. Quittung, Nachlieferung und Entscheidung mit produktbezogener Prüfnummer und Ablauf geschützt ablegen.
