# Meine Unterlagen · Praxiswechsel mit Maja Testfall

**OpenHealth 6.0 Alpha · Erfundene Daten · Keine Betriebsfreigabe**

Die Übung beginnt nach sechs Terminen in der [Standortprobe](standortprobe.md).
Maja zieht um. Die neue Physiotherapiepraxis verwendet ein eigenes
[Empfangsprogramm](empfangsprogramm.md). Die beiden Praxen haben weder
ein gemeinsames Konto noch eine Netzwerkverbindung.

## Schnell ausprobieren

1. Das Übungspaket entpacken und **unterlagen.html** in einem Browser mit
   Web Crypto öffnen. Der Leser benötigt weder eine OpenHealth-Installation
   noch eine Netzwerkverbindung. Bei einer neuen Installation lässt er sich
   auch unter **Patienten-App → Meine Unterlagen** herunterladen.
2. Unter **Mit Kennwort** die Datei **Maja.ohmappe** wählen. Das öffentliche
   Testkennwort lautet `Maja-Testmappe-6`. Es gilt ausschließlich für die
   vorbereitete Übung. Die Datei enthält fünf signierte Kopien, eine eigene
   Frage und eine schon erfasste Ausgabe an **Praxis West**.
3. In der Zeitleiste den aktuellen Übungsplan öffnen und mit der früheren
   Fassung vergleichen. Unter **Empfang** zuerst `Empfang/Beleg-1.json`
   einlesen und bestätigen. Der Bericht ist übernommen, der Plan noch offen.
   `Beleg-2.json` bestätigt auch den Plan.
4. Über **Kopie hinzufügen** die Datei `Kopien/06-Berichtigung.json`
   aufnehmen. Unter **Weitergeben** den Empfänger **Praxis West** eintragen
   und die Berichtigung separat nachreichen. Dieser neue Vorgang braucht
   einen eigenen Beleg. Die mitgelieferten Belege passen nur zu
   `lieferung.json`. Eine neue Ausgabe erhält eine neue Kennung.

## 5.1 · Vom Anfang bis zur eigenen Mappe

Den Leser lokal speichern. Die [ausstellende Praxis](mappen-ausgabe.md)
gibt pro Unterlage eine signierte JSON-Datei und getrennt den Fingerabdruck
des Praxisschlüssels aus. Für diese Übung dienen die Dateien in
`Kopien` und `Fingerabdruecke.txt` als Ersatz. Die Prüfwerte im selben
Übungspaket belegen keine externe Herkunft.

- **Neue Mappe** wählen, ein eigenes Kennwort ab 14 Zeichen setzen und den
  einmalig angezeigten Wiederherstellungsschlüssel getrennt aufbewahren.
  Ein neues Kennwort nur für diese lokale Übung verwenden.
- Die Dateien 01 bis 05 nacheinander aufnehmen. Beim ersten Dokument pro
  Praxis den getrennt erhaltenen Fingerabdruck einfügen. Name, Geburtsdatum,
  Quelle und Inhalt persönlich prüfen. Gleiche Namen sind kein Identitätsnachweis.
  Maja ist am **05.06.1996** geboren. Die namensgleiche Kontrollperson ist
  am **25.11.1985** geboren.
- **Mappe sichern** lädt eine neue verschlüsselte Datei herunter.
  Die vorherige Datei wird nicht automatisch ersetzt. Vor dem Schließen
  den Download kontrollieren und die neueste Datei noch einmal öffnen.
  Browserdaten und die Praxissicherung ersetzen diese Datei nicht.
- Beide Testportale schließen, die Verbindung trennen und die Datei auf
  einem zweiten Gerät mit dem lokalen Leser öffnen. Leser und aktuelle
  Mappe getrennt von Kennwort und Wiederherstellungsschlüssel sichern.
  Eine Rücknahme des Portalzugangs löscht keine übergebenen Kopien.
- Bei verlorenem Kennwort mit **Wiederherstellen** und dem getrennten
  Schlüssel öffnen. Unter **Gerätewechsel und Wiederzugang** beide Zugänge
  erneuern und erneut sichern. Frühere Dateien behalten ihren bisherigen
  Zugang. Ohne Datei oder ohne beide Zugangswege bleibt nur die erneute
  Ausgabe durch die Praxen. Private Fragen und bisherige Belege können
  daraus nicht rekonstruiert werden.

Nach fünf Minuten ohne Eingabe sperrt der Leser die Mappe. Beim manuellen
Sperren werden bereits abgelegte Änderungen für dieses Fenster verschlüsselt.
Nicht abgelegte Formulareingaben können verloren gehen. Die Sperre ersetzt
keinen Dateidownload. Eine entsperrte Sitzung, Browser-Erweiterungen, eine
ausgetauschte Leserdatei oder offengelegte Schlüssel bleiben Risiken.
Für die Übung nur die lokal geprüfte Fassung des Lesers verwenden.

## 5.2 und 5.3 · Was ist aktuell und was ist meine Angabe?

Die Zeitleiste ordnet nach Ereignisdatum. Der undatierte Bericht aus Süd
bleibt als **Datum unklar** sichtbar. Die gleichnamige Unterlage aus Nord
steht separat. **Aktueller Plan** bezeichnet die höchste vorliegende
Fassung der betreffenden Reihe. Der Leser kann offline keine neuere
Fassung bei der Praxis erfragen. Bei Fassung 2 erklärt die Praxis den
Wechsel der Übungskarte. Ein Knopf führt zur früheren Fassung.
**Herkunft und Originaldatei** zeigt die geprüfte Quelle und den Erstellungszeitpunkt.

Im Abschlussbericht aus Nord **Frage oder Hinweis hinzufügen** öffnen.
Das Datum 23.11.2026 markieren oder per Tastatur die zweite Zeile auswählen.
Die Abweichung vom Termin am 24.11. als persönliche Frage ablegen.
**Rückfrage vorbereiten** zeigt die einzelne Frage mit Textstelle. Erst
nach eigener Bestätigung entsteht eine unverschlüsselte Textdatei zur
manuellen Übergabe an die angegebene Praxis. Es findet kein Versand statt.
Die Frage bleibt vom Original getrennt. Nur eine signierte Berichtigung
der ausstellenden Praxis kann den Bericht ergänzen.

Die große Schrift lässt sich oben einschalten. Die Bedienung ist über
Tabulator, Eingabe- und Pfeiltasten möglich. Die persönliche Druckansicht
enthält auch den Bericht aus Süd, lässt aber private Anmerkungen aus.
Für die neue Praxis ausschließlich **Weitergeben** verwenden.

## 5.4 bis 5.6 · Übergabe, Empfang und Berichtigung

1. Als Empfänger **Praxis West** eintragen. Nur **Abschlussbericht** aus Nord
   und **Übungsplan** Fassung 2 wählen. Die Vorschau muss genau zwei
   Unterlagen zeigen. Bei Änderungen an Empfänger, Kanal oder Auswahl
   erneut prüfen. In keiner der beiden Dateien dürfen die Frage, der
   andere Bericht, die alte Übungskarte oder fremde Namen auftauchen.
   Freitexte und Angaben zu anderen Personen ausdrücklich prüfen.
2. **Übergabe herunterladen**, danach **Lesefassung speichern**.
   Beide Dateien sind unverschlüsselt. Auch Base64 ist lesbar. Einem
   Empfänger werden ausschließlich die gewählten Kopien übergeben.
   Die verschlüsselte Mappe, ihre Schlüssel und Portalzugänge bleiben bei Maja.
   **Mappe sichern**, damit die Ausgabekennung erhalten bleibt.
3. Die [Empfangsprobe](empfangsprogramm.md) zunächst mit Namensgleichheit,
   dann mit dem richtigen Geburtsdatum durchführen. Bis zum Beleg zeigt
   die Mappe **Empfang unbestätigt**. Der erste Beleg nennt zwei Eingänge,
   eine Übernahme und einen offenen Plan. Die Angaben über einen getrennten
   Weg abgleichen. Eine Quittung ist nicht signiert. Erneut eingelesene
   oder ältere Belege ändern den Stand nicht.
4. Die späte Berichtigung aus Nord aufnehmen und einzeln für **Praxis West**
   ausgeben. Bei erneuter Auswahl des Berichts gehören bereits vorhandene
   Berichtigungen immer dazu. Eine frühe Korrektur im Empfangsprogramm
   wartet auf das Original. Anschließend den Plan bestätigen und die
   neueren Belege einlesen. Zwei Originale und eine zugeordnete
   Berichtigung sind übernommen. Eine doppelte Lieferung zählt nur einmal.
5. Für den Papierdurchlauf **Weitergeben → Papier mit Empfangsabschnitt**
   wählen. Am PC die Auswahl prüfen, drucken und den Empfangsabschnitt
   persönlich unterschreiben lassen. Eine reine Papierquittung erfordert
   kein Smartphone. Die empfangende Praxis kann anhand der gedruckten
   Kennungen einen separaten Eingangsbeleg erzeugen. Das Papier ersetzt
   keine digitale Signaturprüfung und keine fachliche Übernahme.
   Ein abgebrochener Druck gilt weiterhin nur als unbestätigte Ausgabe.

## Grenzen und Wiederholung

Der Versuch umfasst strukturierte Textkopien. Umfassende Aktenarchive,
Bilddateien, ePA und die Übernahme aus einer Fremdpraxis in den
OpenHealth-Praxisbestand gehören nicht zu diesem Format. Die Referenzpraxis
ist ein lokal entwickeltes, separates Programm. Eine unabhängige
Herstellerintegration, fachliche Abnahme, reale Geräte, Drucker und
Vorlesesoftware bleiben Gegenstand des [Versuchsprotokolls](wechselprotokoll.md).

Im Quellprojekt nach Installation der Abhängigkeiten und mit verfügbaren
Python- und OpenSSL-Werkzeugen ausführen.

```sh
npm run build
node --import tsx --test web/portfolio.test.ts
node --import tsx scripts/portfolio-kit.mjs
```

Der letzte Befehl erzeugt die ZIP-Datei in `output` mit neuen, rein
synthetischen Schlüsselpaaren. Eine vorhandene Datei wird nicht ersetzt.
Alternativ einen neuen Zielordner als letztes Argument angeben.
Der [Offline-Browsertest](../scripts/portfolio-browser.mjs) gehört zu
`npm run test:browser`. Er verwendet ein Browserprofil ohne Netz und
prüft die tatsächlichen Ausgaben zusammen mit dem Python-Programm.
