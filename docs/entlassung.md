# Wer kümmert sich nach der Entlassung?

**OpenHealth 9.0 Alpha · Sechs Teststellen, eine Testperson, drei Aufgaben.**
Lea Testfall Hafen kehrt am 14. Januar 2027 aus der Klinik zurück. Für den
ersten Besuch fehlt eine Zusage, die beiden Vorlagen des Testplans weichen
voneinander ab und der Auftrag `TEST-H9-41` wartet auf einen Befund.

Alle Angaben sind erfunden. Die Probe erfasst organisatorische Schritte.
Sie versendet nichts an reale Einrichtungen. Keinerlei echte Daten eingeben.

## Einstieg ohne Installation

Die ZIP-Datei vollständig entpacken und **entlassung.html** lokal im Browser
öffnen. **Probe beginnen** stellt sechs getrennte Bestände in einem Fenster
bereit. Die obere Leiste wechselt zwischen den Teststellen. Ein Schritt wird
erst übernommen, wenn Bezug und Empfänger geprüft und bestätigt wurden.
**Postfach** zeigt den Austausch, **Verlauf** die Schritte der gewählten Stelle.

Alternativ in einer neu gebauten 9.0-Installation unter **Module → OpenHealth
Studio → Connect & Research** die beiden HTML-Dateien herunterladen. Der
[Patienten-App](patienten-app.md) genügt der Leser **uebersicht.html**.
Es besteht keine Verbindung zu den Daten des Praxisservers.

## Die erste Runde

1. **Klinik am Park** wählt **Drei Aufträge vorbereiten**. Pflege Nord erhält
   die Besuchsanfrage, die Praxis am Markt die beiden anderen Aufgaben und
   den Bericht. Drei technische Empfangsbestätigungen für die Anfragen ändern
   die Zuständigkeit nicht. Die Klinik hat weiterhin drei offene Punkte.
2. **Praxis am Markt** öffnet bei **Planstände klären** die Rückfrage,
   wählt Berichtsfassung 1 und stellt die Frage. In der Klinik **Endbericht
   ausgeben** und **Verspätete Kopie simulieren**. In der Praxis bleibt
   Fassung 2 aktuell. Die Änderungen an Rückkehr, Kontakt und ausstehenden
   Unterlagen stehen neben den früheren Angaben. Die offene Frage bezieht
   sich weiterhin auf `KLINIK-H9 / 1`.
3. **Klinik am Park** beantwortet die Frage. Die Praxis nimmt Plan und
   Laborauftrag einzeln an. **Pflege Nord** wählt **Mit Begründung
   zurückgeben → Keine Kapazität**. Alle drei Punkte bleiben offen.
4. Die Klinik fragt **Pflege Süd** an. Dort den 15. Januar um 9 Uhr auswählen
   und zusagen. Erst wenn die Klinik **Besuch bestätigen** wählt, erscheint
   die Vereinbarung in Leas Datei. Die Durchführung des Besuchs bleibt offen.
   Zwei Aufgaben müssen noch koordiniert werden.
5. In der Klinik **Für Lea ausgeben** wählen und die Vorschau prüfen. Die
   verschlüsselte Datei mit der [persönlichen Übersicht](notfalluebersicht.md)
   öffnen. Für die Beispiele aus dem Paket gilt das öffentliche Kennwort
   `Lea-Testuebersicht-9`. Für selbst gespeicherte Dateien ein eigenes
   Übungskennwort wählen und getrennt behalten.
6. In der Praxis den Ausschnitt aus Planfassung 2 anfragen. Die Apotheke
   am Tor prüft ihn und bereitet ihre Antwort vor. Die Praxis vergleicht die
   beiden Quellen und dokumentiert die [Klärung](plan-und-befund.md). Ein
   Punkt bleibt offen.
7. In der Praxis den Befund anfordern. Bei **Labor West** die **Verbindung
   unterbrechen**, den Befund vorbereiten, im Postfach dessen Ausgabe prüfen
   und den **Ersatzweg simulieren**. Der Beleg bleibt aus. **Wieder verbinden**
   liefert erneut. In der Praxis steht nur eine Fassung.
8. Die Namensgleichheit prüfen. Der Eintrag `H9-14` vom 16.08.1992 wird
   abgewiesen. Die richtige Kennung `H9-41` gehört zum 18.06.1992.
   Zuordnen, Kenntnisnahme bestätigen und die erfolgte Rückmeldung
   dokumentieren. Erst jetzt zeigt die Klinik **0 von 3 offen**.
9. In der Praxis **Schichtwechsel vorbereiten** und **Als Team Abend übernehmen**.
   Im Labor eine Berichtigung vorbereiten. In der Klinik öffnet sich genau
   der Laborpunkt mit neuer Frist. Die erste Rückmeldung bleibt bei Fassung 1.
   In der Praxis alle drei Schritte für Fassung 2 wiederholen.

Die Uhrzeit bezieht sich auf Deutschland. Die Übung simuliert den 14. bis
19. Januar 2027. Fristen sind Vorgaben für die Übung. Die Reihenfolge der
lokalen Änderungen bestimmt die Nummer des Ausgabestands.

## Vier Ausgaben für Lea

In `uebersicht.html` zuerst `Lea.ohsicht` laden. Die weiteren Dateien mit
**Neuen Stand laden** vergleichen und einzeln übernehmen. Sie gehören zum
selben vorgefertigten Fall. Eine selbst gestartete Probe hat eine andere
Fallkennung. Ihre Ausgaben lassen sich nur untereinander vergleichen.

| Datei im Paket | Was ist zu prüfen? | Offen |
| --- | --- | --- |
| Lea.ohsicht | Besuch vereinbart, Plan widersprüchlich, Befund fehlt | 2 |
| Lea-Abschluss.ohsicht | Klärung und Rückmeldung für Fassung 1 | 0 |
| Lea-Berichtigung.ohsicht | Der korrigierte Befund ist noch ungeprüft | 1 |
| Lea-Neupruefung.ohsicht | Erneute Prüfung und Rückmeldung für Fassung 2 | 0 |

## Getrennte Geräte und Wiederanlauf

- Auf dem ersten Gerät die **Klinik am Park** auswählen und ohne Kennung
  **Einzelplatz starten**. Auf jedem weiteren Gerät eine eigene Stelle
  mit der Fallkennung aus dem Klinikpostfach öffnen. Für einen schon
  laufenden Fall stattdessen den eigenen gespeicherten Bestand öffnen.
- Im Ausgang jede benötigte Nachricht einzeln prüfen und speichern.
  Die JSON-Datei der angezeigten Stelle geben. Im Postfach der Gegenstelle
  **Übergabe oder Beleg** wählen, Kennung und Ziel prüfen und übernehmen.
  Den erhaltenen Beleg an den Absender zurückgeben und dort genauso
  einlesen. Über den Eingang lässt sich ein verlorener Beleg erneut ausgeben.
- Eine Annahme oder Rückgabe der Aufgabe wird gesondert an die Klinik
  übermittelt. Auch Statusänderungen, Schichtwechsel, Berichtigungen und
  Rückmeldungen benötigen diesen Austausch. Bei fehlender Vorgeschichte
  zuerst die zugehörige Anfrage abgleichen. Nach einer Störung beide
  Postfächer und offene Belege vergleichen, bevor eine neue Übersicht
  ausgegeben wird.
- Unter **Bestand sichern** je Stelle eine eigene `.ohstelle` mit Kennwort
  speichern. Nicht gesicherte Fortschritte gehen beim Schließen verloren.
  Unter **Bestand wieder öffnen** lädt die Datei ausschließlich diese
  Stelle. Zum Fortsetzen die anderen Bestände getrennt öffnen. Im Ordner
  `Stellen` liegen die sechs Beispielbestände unmittelbar nach der
  Berichtigung. Die Praxis kann dort mit der neuen Prüfung beginnen.

## Grenzen und Wiederholung

Die Kennung ordnet Nachrichten einem Übungsfall zu. Dateien und Belege sind
unsigniert. Die JSON-Übergaben sind lesbar. Ein Wechsel der Teststelle
belegt keine Identität. Auch eine Person mit der HTML-Datei kann alle
vorgegebenen Testinhalte nachlesen. Für das Üben getrennte, lokale Geräte
oder Browserfenster verwenden. Die Praxisserver-Sicherung umfasst diese
Dateien nicht. Bei einem Rückwechsel beide HTML-Dateien der Version 9
behalten. Bereits weitergegebene Kopien separat ersetzen.

Im Projekt mit Node.js 24 und Python 3 nach `npm ci` die Tests mit
`node --import tsx --test web/discharge*.test.ts` und
`npm run test:discharge-recovery` ausführen. `npm run entlassung:paket`
schreibt ein neues Archiv unter `output/`. Für einen zweiten Lauf ein leeres
Ziel als Argument angeben. Anbindung an fremde Systeme, verifizierte
Absender, unabhängige Erprobung, fachliche und sprachliche Abnahme sowie
Praxisbetrieb bleiben offen.
