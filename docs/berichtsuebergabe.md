# Einen Abschlussbericht zwischen zwei Testpraxen übergeben

**Laborstand 3.0 Alpha** · [Standortprobe](standortprobe.md) · [Aktenkopie](aktenkopie.md) · [Austauschlabor](austauschlabor.md)

Nur mit erfundenen Daten testen. Die Gegenstelle benötigt eine eigene lokale Installation, einen eindeutigen Praxisnamen und eine eigene übereinstimmende Testakte. Beide Seiten verwenden ihre eigenen Konten. Es gibt keinen Netzwerkversand und keine Verbindung zu realen Postfächern. Das Format `openhealth-report-lab-v1` ist ein lokales Testformat.

## Ausgeben

1. Als uneingeschränkte Praxisleitung die Akte öffnen. Erforderlich sind Patientenleserecht, Lesen und Schreiben der Akte und Exportrecht. Zur Auswahl des Berichts muss Physiotherapie mit Leserecht für Berichte aktiv sein.
2. Unter **Berichtsübergabe** einen Abschlussbericht einer abgeschlossenen Serie wählen. Die zuletzt verknüpfte Berichtigung ersetzt bei der Ausgabe den gesamten Berichtstext. Einen Nachtrag separat in der Akte prüfen. Für eine weiterzugebende Berichtigung daher den vollständigen korrigierten Text hinterlegen.
3. Den genauen Namen der Empfängerpraxis und den Anlass eintragen. **Bericht prüfen** zeigt Person, Geburtsdatum, Absender, Ziel, Berichtsdatum, Fassung, Anlass und Wortlaut. Die Inhalte auf Fremdangaben prüfen. Der Server übernimmt keine weiteren Akteneinträge, Dateien, Sitzungsnotizen oder internen Kontokennungen.
4. Erst nach der Bestätigung **Datei erstellen** wählen. **Datei herunterladen** speichert die verschlüsselte JSON-Datei. Den zufälligen Übergabecode separat übernehmen. Die Dateierstellung dokumentiert die Ausgabe. Ein tatsächlicher Empfang muss von der Gegenstelle bestätigt werden.

## Einlesen und antworten

1. In der zweiten Installation die richtige Akte auswählen. Unter **Datei empfangen** die Übergabedatei und den getrennt erhaltenen Code einsetzen. **Eingang prüfen** öffnet die Vorschau. Die richtige Gegenstelle über einen unabhängigen Weg verifizieren. Der Besitz von Datei und Code ermöglicht die Entschlüsselung und belegt weder Absender noch Empfänger.
2. Bei abweichendem Namen, Geburtsdatum, unklarem Personenbezug, falscher Gegenstelle, fehlender Vorgängerfassung oder ungültiger Datei stoppt der Vorgang. Eine neue Akte wird nie automatisch angelegt. Erst **Eingang übernehmen** schreibt in den Verlauf. Eine Wiederholung erzeugt keine zweite Nachricht.
3. Den Eintrag im Verlauf aufklappen. **Empfang bestätigen** oder eine **Rückfrage** vorbereiten. Jede Nachricht durchläuft dieselbe Prüfung und getrennte Übergabe. Die andere Seite kann eine Frage mit Bezug zur ursprünglichen Fassung beantworten.
4. Nach einer Korrektur im Quellsystem im Verlauf **Berichtigung prüfen** wählen. Fassung 2 verweist auf Fassung 1. Falls diese noch fehlt, zunächst über **Frühere Fassung erneut prüfen** die vorherige Ausgabe mit einem neuen Code erstellen. Bei einer erneuten Ausgabe bleiben Kennung und Inhalt erhalten. Bereits ausgehändigte Dateien lassen sich nicht zurückrufen.

Die lokale Übernahme verändert keinen ursprünglichen Behandlungseintrag. Der Verlauf gehört zu den geschützten Erweiterungsdaten und zur Prüfung der Aktenkopie. Der [Gesamtausstieg](ausstieg.md) enthält die entschlüsselten Nachrichten.

## Grenzen

Das Labor verwendet einen eigenen zufälligen Dateischlüssel je Ausgabe, eine verschlüsselte Nutzlast und einen Bezug auf die jeweils vorherige Nachricht. Die Praxis muss Identität, Anlass, Freigabe und sichere Übertragungswege unabhängig klären. Der Versuch enthält weder einen verifizierten Verzeichnisdienst noch eine Signatur einer zugelassenen Gegenstelle. Eine externe Partnerprobe bleibt offen.

[Automatisierter Vergleich](../server/standortprobe.test.ts) · [Download im Browser](../scripts/handover-browser.mjs)
