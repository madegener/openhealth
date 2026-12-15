# Gesprächsprobe mit Papier und Gerät

**Nur erfundene Angaben.** Die Probe misst, ob die Person vor der
Übergabe erklären kann, welche Informationen die ausgewählte Praxis
erhalten wird. Es gibt noch keine Beobachtungen mit Testpersonen.

## Material und Rollen

Die Papierprobe aus dem Übungspaket einseitig drucken. Seiten 1 und 2
erhält die Testperson. Seiten 3 und 4 bleiben bei der Leitung. Die drei
Fragekarten ausschneiden, einen blickdichten Umschlag und einen Stift bereitlegen. Am Gerät
genügen die beiden HTML-Dateien und die Dateien der [Home-Übung](home.md).
Eine Person übernimmt die Rolle von Maja, eine andere die Rolle der
Praxis. Eine beobachtende Person protokolliert nur anonyme Ergebnisse.
Für die getrennte technische Abnahme die [beiden Testinstallationen](praxisfragen.md)
verwenden. Vor jedem Durchgang die Unterlagen auf den Ausgangsstand bringen.

## Ablauf

1. **Papier.** Maja liest die Woche. Wie viele Tage sind bestätigt, wie
   viele Pausen gab es und was bleibt unklar? Sie ordnet die Karten, wählt
   nur die Frage zum Arbeitstag aus und ordnet sie dem Termin bei Praxis
   West am 18.12.2026 um 10:30 Uhr zu. Sie verschließt nur diese Karte im
   Umschlag. Vor der Übergabe festhalten, was West und was Nord sehen werden.
   Die Gegenstelle öffnet den Umschlag. Den Inhalt mit der Vorhersage vergleichen.
2. **Gerät ohne Hilfe.** Eine frische Beispielmappe laden, den Ablauf mit
   ausgeschalteter Suche und ohne Wochenrückblick wiederholen. Vor der
   Bestätigung die Vorhersage protokollieren. Ausdruck und tatsächlich
   entschlüsselte Frage in der Testpraxis prüfen. Dieselbe Datei ein zweites
   Mal vorlegen. Eingang und Antwort einzeln abgleichen.
3. **Gerät mit lokaler Unterstützung.** Wieder mit einer frischen Mappe
   beginnen. Den privaten Wochenrückblick erstellen. Wochennotizen auswählen
   und die Quelle zum Suchbegriff „Mittagspause“ öffnen. Zunächst Nord
   auswählen, dann zu West wechseln. Die Frage muss neu gewählt werden.
   Vorhersage und Inhalt erneut vergleichen. Ein abschließender privater
   Merksatz darf den bereits geprüften Eingang nicht ändern.

Beispiel für einen leeren Beobachtungsbogen je Durchgang

| Durchgang | Vorhersage West und Nord | Tatsächlicher Inhalt | Sekunden | Korrekturen und Hilfen | Abbruchgrund |
| --- | --- | --- | --- | --- | --- |
| Papier | | | | | |
| Gerät | | | | | |
| Gerät mit Unterstützung | | | | | |

Die Zeit beginnt mit dem Lesen der Aufgabe und endet mit der ersten
korrekten Übergabe. Jede nachträgliche Änderung der Auswahl und jede
Hilfestellung einzeln zählen. Festhalten, ob die Person den Unterschied
zwischen Eingang, Antwort und eigener Dokumentation erklären kann.

## Soll und Abbruch

Vier Übungstage, eine Pause ohne bekannten Grund und zwei Tage ohne
Eintrag. Die 4215 Schritte am Freitag belegen keine Übung. West erhält
eine Frage ohne Anlage, Nord keine. Es erscheint kein Bezug auf weitere
Fragen, den privaten Entwurf, Messungen oder Vermerke. Zwei Fragen
bleiben privat und offen. Die Praxis entscheidet gesondert über die Akte.

Bei unbeabsichtigter Weitergabe, einer falschen Praxis, realen Daten oder
unklarer Zustimmung die Probe sofort stoppen. Keine weitere Datei versenden.
Ursache mit rein synthetischem Material eingrenzen und nach einer Korrektur
neu beginnen. Den Nutzen der Zusatzfunktionen erst nach tatsächlichen
Beobachtungen beurteilen. Wiederholung und Lerneffekt bei der Auswertung
berücksichtigen. Automatisierte Ergebnisse ersetzen keine Verständlichkeitsprobe.

## Papiermaterial selbst erzeugen

Mit Python ab 3.10 in einer eigenen Umgebung aus dem Quellverzeichnis

```sh
python3 -m pip install reportlab==4.4.10 pypdf==6.21.4
python3 scripts/home-paper.py
```

Das Ergebnis liegt in `output/pdf/OpenHealth-7.0-Papierprobe.pdf`. Bei der
Erzeugung des Übungspakets vorliegendes Papiermaterial wird mitgegeben.
