# Geführte Einrichtung

Nach der lokalen Installation öffnet die Praxisleitung **Einstellungen →
Einrichtung**. Für diese Probe eine getrennte Testinstallation mit zwei
synthetischen [Keycloak-Konten](keycloak.md) verwenden. Die Anleitung
nutzt die regulären Einstellungen. Speichern, Verknüpfen, Installieren
und Aktivieren ändern den jeweiligen Bestand. Allein das Öffnen des
Assistenten legt nichts an.

## Räume und Zugänge einrichten

1. **Räume** zeigt die gespeicherte Praxis oder beim ersten Start
   Beispielwerte. Praxisname und Standort prüfen, etwa „Nord, Süd“ als
   Räume eintragen und speichern. Jeder Raumname muss praxisweit
   eindeutig sein. Öffnungszeiten und bestehende Vorlagen prüfen.
2. **Konten** zeigt auch Mitglieder ohne Zugang. Vor einer Neuanlage
   nach Name und E-Mail suchen. Für die erste Testperson die Rolle
   **Empfang** wählen. Nach der Identitätsprüfung mit dem Testkonto
   verknüpfen. Die Zuordnung ist dauerhaft. Ist die Kontoverwaltung
   eingerichtet, kann auch ein neuer Zugang ausdrücklich angelegt werden.
3. Die Ansicht nach dem Speichern verlassen und erneut öffnen. Die
   Anleitung ermittelt aus Praxis, Team und Modulen, welcher Schritt
   noch offen ist. Die zwei Räume und der erste Zugang müssen vorhanden
   sein. Für die zweite Person ein getrenntes Konto mit **Behandlung**
   einrichten. Ungespeicherte Eingaben bleiben beim Wechsel nicht erhalten.
4. Über **Rechte** die Rollen vergleichen. Die effektiven Rechte aller
   Rollen eines Kontos gelten gemeinsam. Über **Module** bei Bedarf ein
   passendes Fachmodul auswählen, etwa Physiotherapie. Herkunft,
   benötigte Rechte und Abhängigkeiten prüfen. Installation und
   Aktivierung erfolgen unabhängig voneinander. Rollen nach einer
   Moduländerung erneut prüfen.

## Zwei Rollen prüfen

Unter **Rollenprobe** Raum, Terminart und beide Konten auswählen. Die
festen Terminarten entsprechen dem Kalender. Die Auswahl verändert
keine Vorgaben und erzeugt keinen Termin.

- **Empfang prüfen** simuliert die Terminvergabe für Kim Beispiel.
  Das Konto soll den Termin verwalten können und keinen Akten- oder
  Dokumentenzugriff besitzen.
- **Behandlung prüfen** prüft die Einplanbarkeit und das Lesen und
  Schreiben der Dokumentation. Beide Fälle setzen getrennte aktive
  Identitäten ohne Verwaltungsrechte für Konten, Sitzungen, Rollen,
  Praxis und Module voraus.

Jede Prüfung liest den aktuellen Stand. Bei einer zwischenzeitlichen
Änderung **Stand neu laden** und erneut prüfen. Beide Ergebnisse einzeln
bestätigen. Der Wechsel von Raum, Terminart oder Konto löscht die
Bestätigungen. Diese gelten nur in der aktuellen Ansicht.

Die Probe liest keine Patientenakten. Sie simuliert Rechte innerhalb
einer angenommenen gültigen Zuordnung. Tatsächliche Anmeldung,
Identität, Vertretung, Behandlungsteam, Terminverfügbarkeit und
zusätzliche Fachrechte getrennt erproben. Die Simulation ersetzt keine
Freigabe für den Praxisbetrieb.
