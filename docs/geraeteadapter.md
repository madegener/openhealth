# Geräteeingang mit synthetischem Zähler

**Laborstand 4.0 Alpha** · [Roadmap 3.4](../ROADMAP.md#vorschlag-ab-31) · [Austauschlabor](austauschlabor.md)

Der Simulator **OH-Sim-1** liefert über Adapter **1.0.0** einen erfundenen Zählwert. Das Beispiel prüft den Weg von der ersten Lieferung bis zur bestätigten Korrektur. Es erfordert keine Geräteverbindung. Für Tests ausschließlich selbst erzeugte Daten in einer isolierten Installation verwenden. Die Kennzeichnung `synthetic: true` kann echte Inhalte nicht erkennen.

## Beide Lieferungen lokal prüfen

Nach Installation der Projektabhängigkeiten im Projektverzeichnis ausführen.

```sh
node --import tsx scripts/exchange-lab.ts --device docs/examples/geraet-1.json
node --import tsx scripts/exchange-lab.ts --device docs/examples/geraet-2.json
```

Der erste Aufruf meldet die gültige Fassung 1, der zweite Fassung 2. Die [Dateiprüfung](../scripts/exchange-lab.ts) wertet jede Datei unabhängig aus und gibt nur Modell, Adapterversion, Fassung und Ergebnis aus. Sie hat keinen Datenbankzugang. Daher kann auch Fassung 2 allein die Dateiprüfung bestehen. Die Reihenfolge und der Abgleich mit den vorhandenen Akten werden erst im Geräteeingang geprüft.

| Datei | Seriennummer | Referenz | Fassung | Wiederholungen |
|---|---|---|---|---|
| [Erste Messung](examples/geraet-1.json) | LAB-01 | PROBE-17 | 1 | 12 |
| [Korrektur](examples/geraet-2.json) | LAB-01 | PROBE-17 | 2 | 14 |

## Schritt für Schritt in der Testinstallation

1. Als Praxisleitung mit uneingeschränktem Patientenzugriff und Lese- und Schreibrechten für die Akte anmelden. Unter **Patienten** die Testperson **Maja Testfall**, geboren am **05.06.1996**, einmal anlegen.
2. **Geräteeingang** öffnen. Unter **Messdatei** die erste Datei auswählen und **Einlesen** wählen. Alternativ liefert **Testmessung einlesen** dieselbe Messung. Die Liste zeigt einen offenen Fall und 12 Wiederholungen. Die Akte bleibt unverändert.
3. Die erste Lieferung wiederholen. Die Meldung **Bereits eingelesen** erscheint. Es bleibt bei einem offenen Fall.
4. Vorname, Nachname, Geburtsdatum, Aktenkennung, Quelle, Messdatum und Fassung mit den Testdaten vergleichen. **Person, Quelle und Fassung geprüft** markieren und **In Akte übernehmen** wählen. In der Testakte steht jetzt der Eintrag **Geräteprobe · PROBE-17**.
5. Die zweite Datei einlesen oder **Testkorrektur einlesen** wählen. Die Vorschau zeigt 14 Wiederholungen und die vorherige Lieferung mit 12. Nach erneutem Abgleich die Bestätigung markieren und **Korrektur bestätigen** wählen. Der ursprüngliche Eintrag bleibt erhalten. Die Korrektur wird als Nachtrag mit Bezug zu diesem Eintrag gespeichert.
6. In der Testinstallation `devices` zur Liste `OPENHEALTH_DISABLED_FEATURES` hinzufügen und die Anwendung mit dieser Konfiguration neu starten. Der Geräteeingang ist gesperrt. Original und Nachtrag bleiben in der Akte lesbar.

Für eine Gegenprobe die erste Datei vor dem Anlegen der Testperson einlesen. Bei keinem oder mehreren Treffern bleibt die Lieferung offen. Nach Klärung **Aktualisieren** wählen. Der Server gleicht die Person bei der Bestätigung nochmals ab. Eine einmal bestätigte Zuordnung kann durch eine Korrekturlieferung nicht auf eine andere Akte wechseln.

## Grenzen des Testprofils

- Das [Eingabeprofil](../shared/devices.ts) erwartet ein JSON-Objekt mit `format` gleich `openhealth-measurement/1`, dem Testkennzeichen und den oben genannten Modell- und Adapterangaben. Unbekannte Felder und doppelte Schlüssel werden abgewiesen. In der Oberfläche gilt eine Dateigröße bis 8 KiB.
- Seriennummer und Referenz bilden zusammen den Schlüssel. Jeweils bis zu 40 Großbuchstaben, Ziffern oder Bindestriche sind möglich. Das erste Zeichen muss ein Großbuchstabe oder eine Ziffer sein.
- Zulässig sind ganze Zählwerte von 0 bis 10.000. Das Messdatum liegt zwischen Geburtsdatum und heutigem Berliner Kalenderdatum. Vorname, Nachname und Geburtsdatum müssen genau zu einer Testakte passen.
- Die Fassungen laufen ohne Lücken von 1 bis höchstens 100. Eine identische Wiederholung wird erkannt. Bei geänderten Werten unter derselben Fassung, ausgelassenen Fassungen oder verändertem Messdatum oder Personenbezug verweigert der Server die Lieferung. Zur Freigabe steht jeweils nur die jüngste Fassung.
- Das Beispiel verwendet ein lokales Testformat. Der Gerätepartner, ein reales Gerät, die Prüfung der Herkunft und eine gemeinsame Abnahme stehen aus. Die vier Austauschprofile im [Austauschlabor](austauschlabor.md) werden separat geprüft.

[API-Tests](../server/devices.test.ts) · [Browserprobe](../scripts/devices-browser.mjs)
