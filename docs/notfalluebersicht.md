# Persönliche Übersicht und freiwilliger Notfallauszug

OpenHealth 8.5 und 8.6 im Übungspaket 9.0. Der Fall „Lea Testfall Hafen“, alle Einrichtungen und Postfächer mit der Endung `.invalid` sind erfunden. Die Übersicht dient ausschließlich zur Probe der Übergabe. Sie ist kein Behandlungsplan und kein geprüfter Notfalldatensatz.

## Persönliche Datei öffnen

1. Im entpackten Übungspaket `uebersicht.html` lokal im Browser öffnen. Die Seite arbeitet auch bei abgeschaltetem Netz.
2. Unter **Verschlüsselte Datei** die persönliche `.ohsicht` wählen. Für die öffentliche Beispieldatei gilt `Lea-Testuebersicht-9`. Für selbst erstellte Dateien gilt das bei der Ausgabe gewählte Kennwort.
3. **Datei öffnen** wählen und Name, Geburtsdatum, Fassung des Berichts `KLINIK-H9` und Stand der Datei abgleichen.
4. Bei jedem offenen Punkt die zuständige Stelle, die Schicht und die Frist prüfen. Ein bestätigter Besuch ist ein vereinbarter Termin. Ob er stattgefunden hat, steht nicht in der Datei.
5. Mit **Große Schrift** lässt sich die Darstellung vergrößern. **Sperren** schließt die Ansicht. Die Seite sperrt auch beim Ausblenden, Verlassen oder nach fünf Minuten ohne Eingabe. Zum erneuten Öffnen braucht man Datei und Kennwort.

Die Klinik kann in `entlassung.html` nach dem Abgleich mit den anderen Stellen die persönliche Ansicht für Lea prüfen und mit **Übersicht speichern** als `Lea.ohsicht` herunterladen. Die interne Stellendatei, Nachrichten und Rückfragen bleiben bei der jeweiligen Einrichtung.

## Änderungen und Berichtigungen

Eine Datei bleibt auf dem Stand ihrer Ausgabe. Die Seite fragt keine Aktualisierungen ab. Bei Änderungen eine neue Ausgabe der Klinik anfordern.

**Neuen Stand laden** vergleicht die neue Datei mit der geöffneten Übersicht. Fallkennung und Bezüge müssen übereinstimmen, der Stand muss höher sein und keine Fassung darf zurückgehen. Nach dem Öffnen die beiden Stände vergleichen und **Stand übernehmen** oder **Verwerfen** wählen. Eine frühere Auswahl für den Notfall ist erneut zu prüfen.

Ein Widerspruch im Plan schließt die Planangabe von der Auswahl aus. Ein berichtigter Testbefund öffnet den Laborpunkt erneut. Im Übungsfall verschwindet dabei der bisherige Wert aus der aktuellen Übersicht. Erst nach dokumentierter Rückmeldung und erneuter Ausgabe erscheint die berichtigte Angabe mit Quelle, Einheit und Prüfdatum.

Nach einer Sperre kennt die Seite den zuletzt gesehenen Stand nicht mehr. Deshalb auch beim ersten Öffnen und bei jeder Papierkopie den Stand mit der neuesten bekannten Ausgabe vergleichen.

## Einen Auszug vorbereiten

1. **Notfallübersicht** öffnen. Am Anfang ist kein Eintrag gewählt. Jeden gewünschten Kontakt und jede gewünschte Angabe einzeln prüfen und ankreuzen. Auch Name und Geburtsdatum sind freiwillig.
2. **Vorschau anzeigen** wählen. Quelle, Berichtsfassung, Ausgabestand, persönlicher Prüfzeitpunkt und eine Kennung gehören zu jedem Auszug. Offene Widersprüche im Plan und ausstehende Berichtigungen bleiben als Warnhinweise sichtbar. Der Prüfzeitpunkt der Auswahl stammt von der Geräteuhr beim Erstellen der Vorschau.
3. Auf Vollständigkeit der Auswahl und richtigen Empfänger achten. **Auswahl ändern** beginnt mit einer leeren Auswahl. Erst nach Bestätigung der Vorschau ist die Ausgabe möglich.
4. Über **Drucken oder PDF sichern** eine lesbare Kopie anlegen. Papier und PDF sind unverschlüsselt. Im Browser bei Bedarf Kopf- und Fußzeilen ausschalten, damit der lokale Dateipfad nicht mitgedruckt wird.
5. Für eine verschlüsselte Kopie ein eigenes Kennwort mit mindestens 14 Zeichen zweimal eingeben und **Auszug speichern** wählen. Die Datei `Auszug.ohhilfe` enthält die ausgewählten Zeilen samt Pflichtangaben. Sie öffnet sich in derselben `uebersicht.html`. Damit kann man den Auszug lesen und nach eigener Prüfung drucken. Die übrige Übersicht ist nicht enthalten.

Datei und Kennwort getrennt aufbewahren. Alte Downloads, Ausdrucke und PDF-Dateien lassen sich nicht aus der Übersicht heraus widerrufen. Im Druckbeispiel der Browserprobe wurde die Ausgabe vom 14. Januar 2027 am 20. Januar 2027 in der simulierten Übungszeit geprüft.

## Sprache und Grenzen

**English** und **Deutsch** wechseln die Bedienung und die organisatorischen Hinweise. Ein Hinweis liegt absichtlich nur auf Deutsch vor und wird im englischen Modus mit „Translation unavailable · German original“ gekennzeichnet. Die Sprachpakete `de-1.0.0` und `en-1.0.0`, die Berichtsfassung und das Länderprofil `DE-Organisation 1.0.0` sind getrennt ausgewiesen. Originalwerte, Quellen, Einheiten, Fristen und Zuständigkeiten bleiben gleich. Zeiten beziehen sich auf Deutschland (`Europe/Berlin`). Der Sprachwechsel ändert keine Abrechnungsregeln.

Beide Dateitypen verwenden Web Crypto mit AES-256-GCM und PBKDF2-HMAC-SHA-256 (600 000 Durchläufe, je Datei zufälliger Salt und Initialisierungsvektor). Die Dateien haben keine Absendersignatur. Wer das Kennwort kennt, kann eine neue Datei erstellen. Ein verlorenes Kennwort lässt sich hier nicht wiederherstellen. Die Seite speichert die geöffneten Inhalte nicht dauerhaft im Browser. Die Seitensperre ersetzt keine Gerätesperre und löscht weder Downloads noch Druckaufträge.

Vor einem Einsatz mit echten Daten fehlen unter anderem die Erprobung mit betroffenen Personen, fachliche und sprachliche Prüfung, ein verlässlicher Herkunftsnachweis und ein abgestimmtes Verfahren für korrigierte oder verlorene Kopien.

## Automatisierte Probe

Im Projektverzeichnis mit installierten Abhängigkeiten und lokal verfügbarem Playwright samt Browser ausführen.

```sh
node --import tsx --test web/discharge-personal.test.ts
npm run build
node --import tsx --test scripts/discharge-personal-browser.mjs
```

Der Browsertest öffnet `dist/client/uebersicht.html` offline, prüft unter anderem die Sprachumschaltung in einer anderen Systemzeitzone, Druckfreigabe, Berichtigung, Sperre und Bedienung per Tastatur und Touch. Für einen separaten Build lässt sich das Verzeichnis mit `DISCHARGE_TEST_KIT` setzen. `PLAYWRIGHT_MODULE` und `DISCHARGE_READER_EXE` erlauben lokale Pfade zum Playwright-Modul und Browser. Für WebKit `DISCHARGE_READER_ENGINE=webkit` wählen. Chromium erzeugt mit `DISCHARGE_PAPER=1` zusätzlich `output/pdf/OpenHealth-9.0-Notfallbeispiel.pdf`. Mit `DISCHARGE_NO_IMAGES=1` bleiben bestehende Bildschirmfotos erhalten.
