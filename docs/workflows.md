# Lokale Workflows

Über [Regel entwerfen](entwurfsassistent.md) lassen sich Auslöser, Aufgabentitel und Frist vor der Simulation aus einem Satz übernehmen.

**1.2.0-alpha.1 · Schema 13 · Nur erfundene Daten.** Unter **Aufgaben →
Workflows** können berechtigte Teammitglieder eine Aktion mit einer
Folgeaufgabe verbinden. Dafür sind `core.workflows.manage` und Zugriff
auf den jeweiligen Auslöser nötig. Die Praxisleitung prüft zusätzlich
offene Klärungsfälle.

Bei Aufgaben aus [Kontingentserien](psychotherapie.md) benötigt der
Empfänger das Leserecht für das auslösende Formular. Diese Prüfung gilt
auch für frühere Aufgaben und für die Übergabe. Die Vorschau kennt nur
den Auslöser. Kann die zugewiesene Person den konkreten Eintrag nicht
lesen, klärt die Praxisleitung die offene Aufgabe und weist sie einer
berechtigten Person zu.

## Eine Aufnahme vorbereiten

1. **Neue Regel** wählen und die Regel „Erstaufnahme“ nennen. Als
   **Auslöser** „Patient angelegt“ auswählen. Alternativ stehen je nach
   Rechten Terminereignisse, neue Akteneinträge, Dokumente und
   Modulformulare zur Verfügung.
2. Unter **Auslösen nur durch** ein bestimmtes Konto oder „Alle im Team“
   wählen. Die Bedingung bezieht sich auf die Person, die das Ereignis
   auslöst. Die Zuständigkeit für die Folgeaufgabe kann davon abweichen.
3. „Unterlagen prüfen“ als Aufgabentext eingeben. Namen, Akteninhalte
   und weitere personenbezogene Angaben aus beiden Textfeldern heraushalten.
   Das Konto für die Aufgabe auswählen oder die auslösende Person
   zuständig lassen. Zwei Tage Frist eintragen. Das Fälligkeitsdatum wird
   vom Ereignistag in Berlin aus in Kalendertagen berechnet. Null heißt
   am selben Tag, höchstens 365 Tage sind möglich.
4. **Regel aktiv** und bei Bedarf **Lokaler Hinweis** auswählen. Unter
   **Testauslöser im Team** ein Konto auswählen und **Vorschau prüfen**
   drücken. Bei einem anderen als dem zulässigen Konto entsteht keine
   Aufgabe. Mit einem passenden Konto die Vorschau wiederholen und
   Zuständigkeit, Fälligkeit, Hinweis und mögliche Probleme prüfen.
5. Mit **Speichern** die geprüfte Fassung übernehmen. Jede Änderung im
   Formular erfordert eine neue Vorschau. Die Simulation selbst legt
   keine Person, kein Ereignis, keine Regel und keine Aufgabe an. Sie
   prüft die ausgewählte Regel für den heutigen Tag ohne konkrete Akte.
   Bei eingeschränkten Konten bleibt der fallbezogene Zugriff gesondert
   zu prüfen. Weitere Regeln können eigene Aufgaben erzeugen.
6. Mit dem gewählten Konto einen erfundenen Testfall anlegen. Unter
   **Aufgaben → Offen** als zuständige Person den Eintrag kontrollieren.
   Gegebenenfalls Filter zurücksetzen und **Aktualisieren** wählen.

## Hinweise und Klärungsfälle

Der lokale Hinweis nennt nur die Anzahl der offenen markierten Aufgaben
des eigenen Kontos. Er zählt auch Aufgaben außerhalb des aktuellen
Filters. Die Glocke kennzeichnet die betroffene Zeile in der berechtigten
Ansicht. Erledigen entfernt die Aufgabe aus der Zählung. Der Hinweis
erscheint ausschließlich im entsperrten Arbeitsbereich. Es gibt keinen
Versand an das Betriebssystem, per E-Mail oder an externe Dienste.

Bei gesperrtem oder fehlendem Zugang, entzogenem Recht oder fehlendem
Zugriff auf eine Akte kann die Praxisleitung unter **Workflows →
Aktualisieren** die betroffenen offenen Aufgaben ermitteln. Die Übersicht
nennt Anlass, Zuständigkeit, Ereignis und Frist. Die Einzelheiten stehen
erst nach **Übergabe prüfen** im geschützten Übergabedialog. Zuordnung
und Zielkonto prüfen, dann **Übergabe bestätigen**. Das Zielkonto muss
bereits die erforderlichen Rechte besitzen. Bei einem Versionskonflikt
erneut laden und prüfen. Die Übergabe betrifft nur die gewählte Aufgabe.
Für künftige Fälle die Regel separat berichtigen oder pausieren.

## Änderungen zurücknehmen

Über **Version** an der Regel die Einstellungen mit Zeitpunkt und, soweit
verfügbar, dem bearbeitenden Konto prüfen. Bei Übernahme aus einem
früheren Schema beginnt der Verlauf mit der damals gespeicherten
Einstellung. Die frühere Fassung als Entwurf übernehmen, aktuelle
Bezeichnung und aktuellen Aufgabentext kontrollieren, Vorschau prüfen
und speichern. Die Übernahme ergibt eine neue Version. Der
Versionsverlauf enthält weder frühere Freitexte noch Aktenangaben.

Beim Pausieren **Regel aktiv** abwählen. Die Regel bleibt zur späteren
Bearbeitung sichtbar. Beim Löschen verschwindet sie aus der Regelübersicht.
Bestehende Aufgaben einschließlich Frist und Hinweis bleiben in beiden
Fällen erhalten. Aufgaben, Übergaben und Änderungen an Regeln sind
selbst keine Auslöser. Pro Regel und Ereignis kann nur eine Folgeaufgabe
entstehen. Die Auswahl der Auslöser und Bedingungen ist fest vorgegeben.

## Technische Prüfung

Die [gemeinsamen Typen](../shared/practice.ts) und die
[Regel-API](../server/practice.ts) beschreiben den Ablauf unter
`/api/v1`. Für Änderungen die aktuelle `revision` aus `GET /workflows`
verwenden. Bei `DELETE /workflows/{id}` die Revision als gleichnamigen
Abfrageparameter übergeben. Die Vorschau verwendet
`POST /workflows/preview` mit `rule` und `actorId`. Der Verlauf steht
unter `GET /workflows/{id}/history`. Die Leitung kann
`GET /workflows/issues` und die reguläre
[Aufgabenübergabe](arbeitsbereich.md) nutzen.

Die [Browserprobe](../scripts/workflows-browser.mjs) läuft nach dem Build
im Rahmen von `npm run test:browser` mit eigener Testdatenbank und
lokalem Playwright. Sie prüft beide Ergebnisse der Bedingung, die
wirkungslos bleibende Vorschau, die Übernahme einer früheren Einstellung,
eine Kontosperre, die Übergabe und den Hinweis bis zur Erledigung.
Die [Generalprobe](generalprobe.md) beschreibt die Voraussetzungen.
