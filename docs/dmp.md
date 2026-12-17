# DMP und eHKS im Prüflabor

**Stand 17.12.2026 · OpenHealth 10.0.0-alpha.1 · nur synthetische Übungen**

Die [14 Schnittstellen](../shared/dmp-sources.json) liefern 26 DMP-Bögen und vier eHKS-Varianten. Die fachliche Dokumentation bleibt von der Laborprobe getrennt. Es werden weder Personendaten aus einer Akte übernommen noch Laborwerte in eine Akte geschrieben. Die Musterköpfe enthalten Kennungen und Softwareangaben des jeweiligen KBV-Beispiels. Das sind keine Prüfnummern oder Prüfmodulläufe von OpenHealth. Keine dieser XML-Dateien einreichen.

## Schnellstart

Für die fertige lokale Kopie reicht ein aktueller Browser. `output/dmp/Prueflabor.html` öffnen und das Programm wählen. Im laufenden OpenHealth unter **Module → OpenHealth Studio → DMP & eHKS** die lokale Datei `output/dmp/laborprofile.json` öffnen. Die Integritätsprüfung benötigt HTTPS oder localhost. Der Einstieg ist auch in der Hausarztpraxis neben **DMP-Verlauf** und bei bestehender Betreuung unter **Hausarzt · Verlauf** neben **Programmverlauf** verfügbar.

1. E1 und Erstdokumentation wählen. **Beispiel einsetzen** und im Abschnitt **Anamnese- und Befunddaten** eine Körpergröße von 2,51 m eingeben. Die Basisprüfung blockiert den Export. Mit 1,72 m korrigieren.
2. Zur Folgedokumentation wechseln. Der Entwurf für die Erstdokumentation bleibt während der Sitzung erhalten. Mit **Entwurf sichern** jeden gewünschten Stand als Datei speichern. Beim Schließen des Labors werden die Eingaben im Arbeitsspeicher verworfen.
3. E14 und **Dermatologie · Ergänzende Verträge** auswählen. **Befunde 8007** übernehmen. Unter **Biopsie/Exzision** die Anzahl auf 100 setzen. Den fehlerhaften Entwurf sichern, neu öffnen und die Anzahl wieder auf 2 setzen. Beim Wechsel auf „Nein“ den Wegfall der abhängigen Angaben bestätigen. Den Bericht unter **Übersicht & XML** kontrollieren.
4. Eine Datei mit **Test-XML laden** erzeugen. Das XML enthält ein Kennzeichen für den Schematest. Bei der Einzelprüfung den Dateinamen beibehalten. Der Browser prüft Eingaben. Die XSD-Prüfung erfolgt separat im Projekt.

## Labor reproduzieren

Node gemäß [Projekt](../package.json), installierte npm-Abhängigkeiten und Python 3 mit lxml werden benötigt. Getestet mit Node 24 und lxml 6.1.1. Bei Bedarf eine lokale Python-Umgebung einrichten.

```sh
python3 -m venv tmp/dmp-venv
. tmp/dmp-venv/bin/activate
python3 -m pip install lxml==6.1.1
npm run dmp:data
npm run dmp:data -- --offline
npm run test:dmp
DMP_EVIDENCE=1 npm run test:dmp
npm run dmp:check -- ./SCHEMATEST-EDMP_DIABETES1_EE.xml
```

Die Variante mit `DMP_EVIDENCE=1` legt zusätzlich 30 XML-Referenzen und 30 Änderungen in einem neuen Ordner unter `output/dmp` ab. Der letzte Befehl setzt einen zuvor gespeicherten Testexport im Projektordner voraus. Für die Python-Auswahl kann auch `PYTHON` gesetzt werden. Der erste Lauf holt die fehlenden [Schnittstellenarchive](https://update.kbv.de/ita-update/Medizinische-Dokumentationen/) nach `tmp/dmp`. Für eigene lokale Archive `--offline --cache PFAD` und für die Testreihe `DMP_CACHE` setzen. Die Archive, Laborprofile und Offline-Datei bleiben lokal. Bei einem abweichenden Hash bricht die Aufbereitung ab. Vor einem Update erst Gültigkeit, Änderungen, Testköpfe und Zuordnungen je Programm prüfen und die Tests erneut ausführen. Die Prüfsummen in [dmp.ts](../shared/dmp.ts) und [Laufbericht](dmp-schema-bericht.json) erst nach dem fachlichen Abgleich übernehmen.

Für `npm run test:dmp:browser` erst das Labor erzeugen und `npm run build` ausführen. Die [Bedienprüfung](../scripts/dmp-browser.mjs) benötigt Chromium mit Playwright und eine eigene leere Testdatenbank über `TEST_DATABASE_URL`. Der Mobiltest läuft mit 375 Pixeln Breite ohne Netzwerk. Er kontrolliert alle 30 Varianten, die Wiederaufnahme einer fehlerhaften Eingabe und den Wegfall der Histopathologie.

## Abgegrenzte Nachweise

- [Referenzprüfung](../scripts/dmp-roundtrip.mjs) und [Validator](../scripts/dmp_data.py) prüfen 30 neu erzeugte Befunde einschließlich geschachtelter Beobachtungen und Mehrfachwerte. Je Profil wird eine geänderte XML validiert und eine beschädigte Fassung ohne Parameter verworfen. Die 566 bearbeitbaren Felder zählen mehrfach vorkommende Angaben pro Variante mit. Für jedes Feld werden fehlende Angaben und ungültige Zeichenfolgen getestet.
- Beim [Herzinsuffizienz-Paket](https://update.kbv.de/ita-update/Medizinische-Dokumentationen/Herzinsuffizienz/) nennen beide ausgewählten Beispiele die XSD-Version 1.03. Das Schema 1.04 weist sie ab. Nur die Angabe von XSD_EHI wird in der Prüfkopie geändert. Das ZIP wird durch seine Prüfsumme geschützt.
- Die [94 Einträge](dmp-prueffaelle.json) enthalten die nummerierten Fälle aus Kapitel 2 der jeweiligen 14 Prüfpakete samt Originalseite. Fallnummern kommen in mehreren Paketen vor. Immer Verfahren und Version mitführen. Die Abschnitte über Testdatenvalidierung und die Anhänge zusätzlich bearbeiten.
- [eHKS 3.04](https://update.kbv.de/ita-update/Medizinische-Dokumentationen/eHKS/KBV_ITA_AHEX_Pruefpaket_eHKS.pdf) ist teilweise abgebildet. Die Befunde 8001–8004 und 8007 verwenden den Kopf und gegebenenfalls das Alter des Schnittstellenbeispiels. Für 8005 werden Teile der Konstellationen 3–7 geprüft. Bei 8006 wird die fehlerhafte Zwischenfassung gespeichert, erneut geöffnet und korrigiert. Nummerndubletten und dauerhaftes Archiv sind offen. Die drei im Inhaltsverzeichnis ausdrücklich konditionalen Fälle 6515, 4515 und 8007 im passenden Verfahren beurteilen.
- [Allgemeine Plausibilitätsregeln](https://update.kbv.de/ita-update/Medizinische-Dokumentationen/EXT_ITA_VGEX_Plausi_eDMP_Uebergreifend.pdf) und [eHKS-Regeln](https://update.kbv.de/ita-update/Medizinische-Dokumentationen/eHKS/KBV_ITA_VGEX_Plausi_eHKS.pdf) sind nur auszugsweise umgesetzt. Es gibt keine automatische Bestimmung des gültigen Zielquartals. Der Testkopf kann aus einer früheren oder künftigen Periode stammen. Die konkreten Bögen bilden ausgewählte Beispiele ab. Insbesondere optionale Angaben, freie Mehrfachauswahl, altersabhängige Pflichtfelder und weitere Einheiten müssen erweitert werden.
- Die [Einzelprüfung](../scripts/dmp_data.py) vergleicht Schema, Testkopf, Parameter, Einheiten und zulässige Texte im gewählten Beispiel. Sie ersetzt die Fachprüfung der Eingaben nicht. Vor der Abgabe bleiben der vollständige [KBV-Anforderungskatalog](https://update.kbv.de/ita-update/Medizinische-Dokumentationen/KBV_ITA_VGEX_Anforderungskatalog_eDMP.pdf), Versichertendaten, Einschreibung, Dubletten, Aufbewahrung, Korrekturläufe, das zutreffende XPM, die technische Übermittlung und die Annahme durch die zuständige Stelle zu belegen.
