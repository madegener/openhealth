# Lokaler Modulkatalog und Archiv

Für externe Pakete den [signierten Offline-Katalog](community.md) vor dem Browserimport prüfen. Lokale [Formularentwürfe](entwurfsassistent.md) durchlaufen ebenfalls die Manifestprüfung.

Stand 1.2.0-alpha.1 für synthetische Daten. Der Katalog liest lokale Dateien und
die in PostgreSQL gespeicherten Installationen. Er lädt keine Inhalte nach.
Die [SDK-Anleitung](../modules/README.md) beschreibt den Bau eines Formulars.
Der [API-Vertrag](../server/openapi-modules.json) dokumentiert Vorschau,
Import, Statuswechsel, Prüfbericht und Archiv.

## Eine Fassung prüfen

Unter **Module** nach Kennung, Name, Formular, Herausgeber, Herkunft oder Lizenz
suchen und **Paketdetails** öffnen. Zuerst Kennung und Version, dann Formulare,
angeforderte Rechte und Abhängigkeiten prüfen. Die Anzeige unterscheidet
Angaben des Herausgebers von der technischen Prüfung des Servers.

| Anzeige | Was der Server geprüft hat |
| --- | --- |
| Programmpaket | Das Manifest liegt im lokalen Modulordner oder entspricht der bekannten mitgelieferten Fassung. Frühere Installationen ohne Katalogangaben erhalten die Angaben zur Anzeige nur bei vollständiger Übereinstimmung der übrigen Inhalte oder einem geprüften Vorgänger. Die gespeicherten Daten bleiben unverändert. |
| Offline-Import | In der Vorschau bezeichnet dies den geplanten Import. Nach der Installation stimmen Modulkennung und SHA-256 mit dem lokalen Importereignis überein. |
| Gespeicherte Fassung · Herkunft offen | Die installierte Fassung kann weder dem aktuellen Paket noch einem passenden Importereignis zugeordnet werden. Das kann etwa bei älteren Importen der Fall sein. Mit dem ursprünglichen Installationsnachweis vergleichen. |
| Kompatibel | Das Manifest besteht die lokale technische Prüfung für den angezeigten Schritt. Zum Installieren müssen die exakten Abhängigkeiten installiert sein, zum Aktivieren müssen sie zusätzlich aktiv sein. Die API prüft beim Ausführen erneut. |
| Gesperrt | Die Anzeige nennt den Grund, etwa eine fehlende Abhängigkeit oder eine belegte Kennung beim Import. Ungültige Formate und nicht unterstützte Laufzeiten lehnt die Importvorschau schon beim Einlesen ab. |

**SHA-256** bezieht sich auf das von der API geprüfte und mit
`JSON.stringify` serialisierte Manifest in UTF-8. JSON und YAML mit identischen
Inhalten liefern so denselben Prüfwert. Formatierung und die Reihenfolge der
Felder in der Quelldatei können abweichen. Ein Datei-Hash des ursprünglichen
YAML eignet sich daher nicht zum Vergleich. Die Prüfsumme bestätigt weder
Urheberschaft noch fachliche Eignung. Einzelimporte haben keine eigene
Signatur. Für die Verteilung des gesamten Programms gilt das
[signierte Offline-Verfahren](wiederanlauf.md#6--update-und-rückweg).

Die Felder `source`, `license` und `changes` im optionalen Block
`publication` stammen aus dem Manifest. Fehlende Angaben bleiben offen.
Lizenz und Herkunft vor einer Weiterverwendung separat mit dem Herausgeber
klären. Links im Manifest werden als Text angezeigt.

## Ein Modul offline erproben

1. Ein Beispiel wie [Ergotherapie](examples/ergotherapie.json) lokal speichern.
   Eine freie Kennung verwenden. Keine Patientendaten oder Schlüssel im
   Manifest hinterlegen.
2. Mit `core.modules.install` unter **Module → Manifest importieren** genau
   eine Datei auswählen. JSON und YAML bis 128 KiB werden unterstützt.
   Die Vorschau verändert weder die Installation noch die Rollen.
3. **Paketdetails** und **Berechtigungen** prüfen. Bei einer Abweichung
   **Abbrechen** wählen. Änderungen am Manifest erfordern eine neue Vorschau.
4. **Installieren** speichert das geprüfte Manifest als inaktive Fassung,
   registriert die Formularrechte und protokolliert den Import. Die Leitung
   erhält alle Formularrechte. Behandlung erhält sie automatisch, ausgenommen
   [Kontingentserien](psychotherapie.md#zugriffsbereiche).
   Für Serien erhält auch der Empfang das Planungsrecht. Eigene Rollen prüfen.
5. Mit **Aktivieren** separat freigeben. Einen synthetischen Testeintrag samt
   Nachtrag erstellen. Erneut als Empfang und mit einer Rolle ohne Leserecht
   prüfen. Bei Abweichungen **Deaktivieren** wählen. Aktive abhängige Module
   müssen zuvor ebenfalls deaktiviert werden.
6. Als Praxisleitung in **Paketdetails → Lokalen Verlauf anzeigen** bis zu
   25 letzte Installationen, Importe, Aktivierungen, Deaktivierungen und
   Updates mit Zeitpunkt und Konto prüfen. Für ältere Vorgänge unter
   **Protokoll** nach der jeweiligen Aktion filtern. Die API setzt für den
   lokalen Verlauf `core.audit.read` voraus und protokolliert den Aufruf.

Der Import überschreibt keine installierte Fassung. Gesondert bestätigte
Wechsel von 1.0.0 auf 1.1.0 gibt es für [Physiotherapie](../modules/README.md#versionen-und-grenzen)
und [Psychotherapie](psychotherapie.md#wechsel-von-100). Die Leistungserfassung 1.0.0 lässt sich auf die
[Privatabrechnung 1.2.0](privatabrechnung.md#von-leistungserfassung-100-wechseln) aktualisieren.
Die vorherige Sicherung und der Rückweg bleiben dafür
erforderlich. Die Laufzeit unterstützt deklarative Formulare der API v1.
Ausführung von WebAssembly, Container-Apps und entfernte Verzeichnisse
gehören nicht zum Freigabeumfang.

## Alte Einträge ohne Aktivierung lesen

1. Als Praxisleitung die richtige synthetische Akte anhand von Name und
   Geburtsdatum prüfen. **Modularchiv** erscheint, sobald ein lesbares
   installiertes Modul inaktiv ist.
2. Unter **Archiviertes Modul** die Kennung wählen. Den **Anlass** auswählen
   und **Archiv öffnen** drücken. Die möglichen Anlässe sind Aktenabgleich
   (`review`), Weiterbehandlung (`treatment`) und Auskunft (`inquiry`).
3. Versionsangabe, Original, Zeitpunkt und Verfasser mit den darunterstehenden
   Berichtigungen und Nachträgen abgleichen. Verweise führen zum passenden
   Eintrag in derselben Akte. Danach **Archiv schließen** wählen.
4. Im Protokoll nach **Modularchiv geöffnet** filtern. Das Ereignis
   `module.archive.viewed` nennt Konto, Akte, Zeitpunkt sowie Modulkennung
   und Anlass. Freitext wird für den Anlass nicht angenommen.

Das Archiv liest das bei der Installation gespeicherte Manifest. Auch wenn
die ursprüngliche Datei fehlt, bleiben die Formularbeschriftungen erhalten.
Der Zugriff erfordert die Rolle `admin`, Akten- und Patientenleserecht,
sämtliche Formularleserechte und `entries:read` im Manifest. Die laufende
Sitzung wird vor der Antwort erneut geprüft. Bei aktiver Fassung, ohne Anlass
oder ohne passende Berechtigung verweigert der Server den Archivzugriff.

Das Modul bleibt deaktiviert. Erfassung, Korrektur, Terminplanung und
Dateiausgaben des Moduls bleiben gesperrt. Die [Aktenkopie](aktenkopie.md)
mit verwendeten inaktiven Modulen bleibt ebenfalls gesperrt. Für einen
vollständigen [Ausstieg](ausstieg.md) gibt es einen getrennten Weg samt
unabhängigem Lesewerkzeug.

## Wiederholbare Tests

Die [Manifesttests](../server/modules/manifest.test.ts) prüfen zulässige
Versionsfolgen und weisen selbst gesetzte Prüfergebnisse ab. Die
[API-Tests](../server/modules/routes.test.ts) prüfen unter anderem die
getrennten Herkunftsnachweise, fehlende Abhängigkeiten, Leserechte, zwei
synthetische Akten, Berichtigungen und die erneute Aktivierung. Die
[Upgradetests](../server/modules/upgrade.test.ts) vergleichen den Altbestand
vor und nach dem Wechsel. Eine fremde fachliche Prüfung und der Nachweis
einer unabhängigen Modulentwicklung bleiben offen.
