# Aufnahme am Praxistablet

**1.6 Alpha · Laborprobe für Schritt 1.14 · Nur erfundene Daten**

Der Kontaktbogen ergänzt Telefon, E-Mail und Anschrift einer vorhandenen
Testakte. Namen und Geburtsdatum dienen dem Abgleich. Neue Akten und
abweichende Personalien klärt der Empfang. Die normale Bearbeitung der
Stammdaten bleibt möglich. Eigene Aufnahmeformulare aus dem Baukasten
sind in dieser Fassung noch nicht angebunden.

## Zwei Arbeitsplätze vorbereiten

1. Am Empfang die Testakte öffnen. Das Konto benötigt Lese- und
   Schreibrechte für Patienten und einen regulären Praxiszugang.
   Unter **Tablet-Aufnahme** die Adresse der Aufnahmeseite prüfen.
2. An einem separaten, verwalteten Gerät dieselbe Installation unter
   `/aufnahme/` öffnen. Ein Browserprofil ohne Praxis- oder Keycloak-Anmeldung
   verwenden. Im Praxisnetz nur die für das Gerät eingerichtete HTTPS-Adresse
   verwenden. Eine Adresse mit 127.0.0.1 verweist immer auf das jeweilige
   Gerät. Für einen Einzelplatztest genügt ein getrenntes Browserprofil.
3. Am Empfang **Einmalcode erstellen** wählen, den Code direkt am Tablet
   eingeben und das Fenster am Empfang bis zur Prüfung geöffnet lassen.
   Die Frist von zehn Minuten beginnt bei Ausgabe. Ein neuer Code verwirft
   den bisherigen Bogen derselben Sitzung.
4. Am Tablet den leeren Bogen ausfüllen und abgeben. Das Tablet erhält
   keine Akteninhalte. Die Bestätigung zeigt den Eingang am Server an.
5. Am Empfang **Abgabe prüfen** wählen. Vorname, Nachname, Geburtsdatum
   und Stand der Akte müssen zur Ausgabe passen. Die Identität vor Ort
   prüfen. Jede gewünschte Änderung einzeln auswählen und bestätigen.
   Leere Felder löschen keine gespeicherten Angaben. Bei zwischenzeitlicher
   Bearbeitung den Aktenstand neu laden und einen neuen Bogen ausgeben.

## Abbruch und Weitergabe

Bei Abbruch am Empfang wartet der Dialog auf eine Bestätigung. Das Tablet
fragt bei geöffnetem Bogen ungefähr alle 1,5 Sekunden nach. Ein Statusabruf
hat ein Zeitlimit von 2,5 Sekunden. Bei fehlender Verbindung direkt am Tablet
abbrechen. Den leeren Startbildschirm vor der Weitergabe immer prüfen.
Auch ein Wechsel in den Hintergrund verwirft die Eingabe.

Die Anwendung verzichtet auf lokale Entwurfsspeicherung. Das Team muss
am Gerät unter anderem Tastaturverlauf, automatisches Ausfüllen,
Bildschirmfotos und die Vorschau im App-Wechsler gesondert prüfen.
Eine Browserprobe kann das Verhalten eines konkreten Geräts nicht abdecken.

## Was bis zur Übernahme gespeichert wird

Der Server hält die Übergabe für eine einzige ausstellende Sitzung im
Arbeitsspeicher. Er hinterlegt Prüfsummen der zufälligen Codes und Tickets
und verschlüsselt die abgegebene Antwort. Die Übergabe endet bei Verbrauch,
Ablauf oder Neustart. Diese Fassung setzt einen einzelnen Anwendungsprozess
voraus. Bei einem Fehler nach Verbrauch zuerst die Akte prüfen und
gegebenenfalls einen neuen Bogen ausgeben.

Die Ausgabe, das Prüfen und die Übernahme erscheinen im Protokoll.
Die [API-Proben](../server/tablet.test.ts) prüfen unter anderem Sperre,
Widerruf, Revision und doppelte Abgabe. Die [Browserprobe](../scripts/tablet-browser.mjs)
verwendet getrennte Browserkontexte für Empfang und Tablet.
