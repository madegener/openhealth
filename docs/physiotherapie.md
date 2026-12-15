# Physiotherapie · Eine Verordnung mit sechs Einheiten

Der [Testfall aus der Roadmap](../ROADMAP.md#06-version-04--sechs-einheiten-physiotherapie)
verwendet das [Modul Physiotherapie](../modules/physiotherapy/manifest.json)
ab Version 1.1.0. Nur mit erfundenen Daten arbeiten. Das Modul unterstützt
die lokale Dokumentation. Es prüft weder die rechtliche Gültigkeit einer
Heilmittelverordnung noch die Erstattungsfähigkeit. Ein bestätigter
Nachweis ist eine Angabe des angemeldeten Teammitglieds. Eine Unterschrift
oder Abrechnung entsteht dadurch nicht. Es erfolgt kein externer Versand.

Für eine bereits abgeschlossene Serie gibt es einen getrennten
[Heilmittelprüflauf mit Beispieldatei](heilmittel.md). Für den folgenden
Sechs-Einheiten-Fall ist dieses Zusatzmodul entbehrlich.

## Vorbereiten

Unter **Module** die Version prüfen und das Modul bei Bedarf installieren
und aktivieren. Bei einer vorhandenen Version 1.0.0 prüft die Praxisleitung
vorab die [Sicherung](data-protection.md) und die zusätzlichen
Berechtigungen. Über **Update auf 1.1.0 prüfen → Update installieren**
die Übernahme bestätigen. Anschließend die Oberfläche neu laden und die
Rechte vorhandener individueller Rollen kontrollieren.

| Wer | Was in der Standardrolle möglich ist |
| --- | --- |
| Empfang | Verordnungen aufnehmen und Termine zuordnen. Bezeichnung, Nummer, Datum, ausstellende Stelle, Heilmittel und Anzahl für die Planung nutzen. Therapieziel und Behandlungsnotizen bleiben verborgen. |
| Behandlung | Verordnungen und Termine planen, Sitzungen und Nachweise erfassen, Übungspläne, Befunde und Berichte dokumentieren sowie Serien beenden. |
| Praxisleitung | Zusätzlich alle Verordnungen in der **Serienübersicht** prüfen und direkt zur betroffenen Serie wechseln. |
| Technische Administration | Kein Zugriff auf die Patientenakte und die inhaltliche Serienübersicht. |

Für [Behandlungsteam](behandlungsteam.md) und [Vertretung](vertretung.md)
gelten zusätzlich die persönlichen Freigaben. Die Terminbuchung vergibt
keinen Aktenzugriff. Für eine Vertretung zuerst die richtige Akte und den
Zeitraum freigeben. Die Anmeldung und den Entzug getrennt erproben.

## Den Fall durchspielen

1. **Aufnahme.** Unter **Patienten** die Testperson öffnen und
   **Physiotherapie → Verordnung anlegen** wählen. Als Bezeichnung etwa
   „Serie A“ verwenden. Ein Verordnungsdatum mindestens sechs Wochen vor
   heute wählen, sechs Einheiten und ein Heilmittel eintragen. Angaben
   und Zuordnung vergleichen und **Verordnung speichern** wählen. In
   derselben Akte eine zweite Verordnung „Serie B“ als Gegenprobe anlegen.
   In der Auswahl wieder „Serie A“ wählen. Bei gleichen Bezeichnungen
   helfen Datum und Kurzkennung. Beide Serien stehen bei null.
2. **Planung.** Direkt in der gewünschten Serie **Termine planen** wählen.
   Unter **Planung → Wöchentlich wiederholen** sechs Termine mit einer
   Woche Abstand ab dem Verordnungsdatum anlegen. Raum und behandelnde
   Person prüfen. Der [Kalender](kalender.md) prüft die Termine gemeinsam.
   Bei einer Kollision die Vorgaben anpassen. Für einen offenen Wunsch
   steht unter **Planung** die Warteliste bereit. Eine Buchung oder der
   Kalenderstatus „Abgeschlossen“ erhöht den Zähler allein nicht.
3. **Erste Behandlung.** Als Behandlungsperson am ersten Termin
   **Dokumentieren** wählen. Alternativ **Sitzung dokumentieren** öffnen
   und den Termin auswählen. Ziel, Verlauf und individuelle Übungen
   eintragen. Eine Vorlage fügt Text an den vorhandenen Verlauf an.
   Datum und Termin stammen aus der Buchung. Die Oberfläche erlaubt die
   Dokumentation ab dem Behandlungstag in Berliner Zeit. Mit
   **Leistungsnachweis → Bestätigt** und **Sitzung speichern** steigt der
   Stand auf 1 von 6. Der zugeordnete Termin bleibt unverändert erhalten.
4. **Absage und Ersatz.** Beim zweiten Termin **Bearbeiten → Termin
   absagen** wählen. Einen Grund ohne klinische Angaben erfassen und
   **Absage bestätigen** wählen. Der Platz ist wieder frei. Die Absage
   bleibt in der Liste der Serie sichtbar. Direkt dort über
   **Ersatztermin** einen freien Zeitpunkt bis einschließlich heute
   auswählen und die Vertretung eintragen. Der Zähler bleibt bei 1 von 6.
5. **Vertretung.** Die Vertretung dokumentiert den Ersatztermin als
   zweite Sitzung. Für die Probe **Leistungsnachweis → Offen** wählen.
   Der Stand bleibt bei 1 von 6. Im **Verlauf** die betreffende Sitzung
   aufklappen. Über **Nachweis ergänzen** den Prüfvermerk erfassen und
   **Nachweis bestätigen** wählen. Jetzt sind 2 von 6 Einheiten bestätigt.
   Den Zugriff der Vertretung beenden und die Sperre am Arbeitsplatz
   kontrollieren.
6. **Korrektur.** Über **Zur Sitzung** den Originaleintrag öffnen und
   **Berichtigen oder ergänzen** wählen. Die geänderte Übungsangabe als
   Nachtrag mit Begründung speichern. Das Original bleibt lesbar. Ein
   Nachtrag ändert weder den Terminbezug noch die Zählung. Einen
   **Übungsplan** mit Häufigkeit und einen **Zwischenbefund** erfassen.
7. **Abschluss.** Die vier übrigen Termine dokumentieren und bestätigen.
   **Bericht** öffnen, Leistungsliste und Nachträge prüfen und den
   Bericht speichern. Unter **Serie abschließen** den aktuellen Bericht mit
   allen sechs Einheiten abgleichen, die Prüfung bestätigen und
   **Abschluss bestätigen** wählen. Bei „Serie A“ müssen 6 von 6, eine
   Absage, der Ersatztermin und der Nachtrag nachvollziehbar sein.
   „Serie B“ steht weiter bei null.

Für die Abnahme den Fall mit einer zweiten erfundenen Person und einer
anderen Bedienperson am Tablet wiederholen. Die beiden Ergebnisse getrennt
festhalten. Für eine [Aktenkopie](aktenkopie.md) bei der Prüfung das Modul
und die zugehörigen Termine gemeinsam berücksichtigen.

## Fälle, die eine Prüfung brauchen

- **Zusätzlicher Kontakt.** Vor dem Abschluss in einer separaten Testserie
  mehr Sitzungen als verordnet anlegen. Sobald alle Einheiten dokumentiert
  sind, verlangt eine weitere Sitzung eine Begründung. Der tatsächliche
  Kontakt bleibt mit Termin und Verfasser sichtbar und zählt dauerhaft
  als zusätzlicher Kontakt außerhalb der verordneten Einheiten.
- **Altbestand.** Früher erfasste Sitzungen ohne Terminbezug zählen erst
  nach ausdrücklicher Zuordnung. Unter **Nachweis ergänzen** ausschließlich
  einen freien Termin derselben Serie am tatsächlichen Behandlungstag
  auswählen und den Nachweis prüfen. Fehlt eine verlässliche Grundlage,
  den Fall offen lassen und mit der Leitung klären. Der Empfang sieht für
  ältere Verordnungen eine neutrale Bezeichnung.
- **Wiederholung.** Bei ausbleibender Bestätigung weder den Termin
  wechseln noch die Eingabe verändern. Im selben geöffneten Formular
  identisch erneut speichern. Nach Neuladen oder Benutzerwechsel den
  Verlauf zuerst abgleichen. Eine bereits dokumentierte Buchung kann
  keine zweite Sitzung erhalten.
- **Abschluss fehlt.** Zuerst offene Termine dokumentieren oder absagen,
  Wartelistenwünsche erledigen und Nachweise ergänzen. Nach weiteren
  Sitzungen, Übungsplänen oder Zwischenbefunden ist ein neuer Bericht
  erforderlich. Bei vorzeitigem Ende **Serie abbrechen** wählen. Auch
  hierfür die offenen Buchungen und Wartelistenwünsche erledigen, die
  Leistungsanzahl kontrollieren und den Abbruch begründen. Beendete
  Serien lassen weiterhin Berichtigungen am Original zu.
- **Kontrolle.** In der **Serienübersicht** kann die Leitung nach Name,
  Geburtsdatum, Verordnungsdatum und Bezeichnung suchen. **Nachweis fehlt**
  zeigt dokumentierte Einheiten ohne Bestätigung oder Terminbezug.
  **Dokumentation fehlt** zeigt vergangene oder im Kalender bereits
  abgeschlossene Termine ohne Sitzungsdokumentation. **Abweichung**
  zeigt zusätzliche Kontakte, eine Überplanung oder eine abweichende
  Endzahl. Die Filter können sich überschneiden. Über **Alle** sind auch
  beendete Serien erreichbar.

Vor einem Kontowechsel die Bestätigung der Speicherung abwarten. Die
Serienformulare speichern erst nach ausdrücklicher Bestätigung. Solange
der Dialog geöffnet ist, fragt die Oberfläche bei geänderten Eingaben
vor dem Verwerfen nach. Eine Sitzungssperre oder ein Neuladen kann
ungespeicherte Eingaben verwerfen.
