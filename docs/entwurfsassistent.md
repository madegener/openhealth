# Formulare und Aufgabenregeln entwerfen

Für die Probe genügen die lokale App und eine synthetische Testinstallation. **Keine Namen, Falldaten oder vertraulichen Angaben eingeben.** Das Satzmuster ist die Voreinstellung. Die Beschreibung dient nur dem Entwurf. Die App protokolliert Art und Methode der Anfrage ohne den Beschreibungstext.

## Formular

1. Als Praxisleitung **Module → Formular entwerfen → Beispiel einsetzen** öffnen.
2. „Formular für Erstgespräch mit Datum*, Anliegen*, Anzahl Termine und Notizen“ eingeben. Felder mit Kommas oder „ und “ trennen. Der Stern markiert Pflichtfelder.
3. **Entwurf erzeugen** wählen. Datum, Ganzzahl, Kurztext oder Langtext prüfen. Testeingaben in der Vorschau werden verworfen. **JSON anzeigen** öffnet das Manifest.
4. **Zur Manifestprüfung** wählen. Kennung, Rechte und Namenskollisionen kontrollieren. Erst mit separater Installation und Aktivierung wird das Formular verfügbar. Eigene Rollen unter **Einstellungen → Rollen & Rechte** freigeben.

Im ersten Schritt entstehen maximal zwölf Felder in einem lokalen Modul mit Präfix `praxis-`. Die App setzt die Kennung und versioniert die erste Fassung als 1.0.0. Rollen, Ausführung von Code, Abhängigkeiten und Spezialfunktionen für Abrechnung oder medizinische Abläufe können über einen Vorschlag nicht bestimmt werden. Ein bestehendes Modul wird nicht überschrieben.

## Visueller Formularbaukasten

Nach **Entwurf erzeugen** öffnet sich der Baukasten. Für eine zweite Fassung
unter **Module → Formular entwerfen → Installiertes Formular** einen einfachen
lokalen Entwurf wählen und **Als Kopie bearbeiten** öffnen. Dieser Weg liest
nur den Aufbau. Spezialisierte Module, Ausgaben und Formulare mit Zählern
oder Zahlenbegrenzungen sind keine Vorlagen für den Baukasten.

1. Unter **Bearbeiten** ein Feld auswählen. Bezeichnung, Gruppe, Feldtyp und
   Pflichtfeld ändern. **Feld ergänzen** fügt ein neues Feld an. **Nach oben**
   und **Nach unten** verschieben das ausgewählte Feld. Die Schaltflächen
   lassen sich mit Tab und der Eingabetaste bedienen.
2. Gleiche Gruppen direkt untereinander anordnen. In Vorschau und Druck
   entsteht eine Überschrift. Im gespeicherten Formular bleibt die Gruppe
   als Präfix erhalten, etwa „Kontakt · Wunschzeit“. Für **Auswahl** je Zeile
   einen eigenen Wert angeben. Möglich sind bis zu 50 Auswahlwerte pro Feld,
   50 Felder pro Formular und 20 Formulare pro Modul.
3. Über **Folgeformular** einen weiteren Bogen anlegen. Ein **Verweis** kann
   nur einen früheren Bogen derselben Fassung als Ziel haben. Der spätere
   Eintrag verweist auf eine konkrete Antwort aus derselben Akte.
4. Über **Vorschau** mit erfundenen Testangaben prüfen. **Druckansicht → Drucken**
   druckt nur das ausgewählte Leerformular. Vorschauantworten werden beim
   Wechsel verworfen. Entwürfe bleiben bis zum Schließen im Browser.
5. **Vergleich** zeigt die Unterschiede gegenüber der Vorlage. Entfernte
   Felder oder Auswahlwerte, geänderte Typen oder Verweisziele und neue
   Pflichten in vorhandenen Bögen sind als **Nicht kompatibel** markiert.
   Erst nach Bestätigung ist die Manifestprüfung für solche Fassungen möglich.

Jede übernommene Kopie bekommt eine freie Kennung, etwa
`praxis-aufnahme-v2`. Installation und Aktivierung erfolgen weiterhin
getrennt. Die neue Fassung hat eigene Rechte und eigene Einträge.
Frühere Antworten behalten ihre Feldnamen im bisherigen Modul. Vor dem
Wechsel prüfen, welche Rollen beide Fassungen einsehen dürfen.
[Prüffälle](../server/form-builder.test.ts) · [Browserprobe](../scripts/form-builder-browser.mjs)

## Aufgabenregel

Unter **Aufgaben → Workflows → Regel entwerfen** beispielsweise „Wenn Termin abgesagt, nach 2 Tagen Ersatztermin prüfen“ eingeben. Das Satzmuster erwartet die angezeigte Bezeichnung des Auslösers. Fristen reichen von 0 bis 365 Tagen. **Im Regeleditor prüfen** öffnet einen ungespeicherten Entwurf ohne feste Zuweisung und ohne Benachrichtigung. Zuständigkeit festlegen, die gewünschte Aktivierung im Editor wählen und über **Vorschau prüfen** simulieren. Erst nach fachlicher Kontrolle speichern. [Workflow-Handbuch](workflows.md).

## Optionales lokales Modell

Beide Varianten erfordern `core.ai.use`. Für Formulare gilt zusätzlich `core.modules.install`, für Regeln `core.workflows.manage` sowie das Recht am Auslöser. Die Formularoberfläche ist der Praxisleitung vorbehalten. Ohne Modelldienst bleibt das Satzmuster verwendbar.

Ist [Ollama lokal eingerichtet](ai.md), lässt sich eine freie Beschreibung wählen. Die App sendet Beschreibung, Systemvorgabe und [JSON-Schema](https://docs.ollama.com/capabilities/structured-outputs) an diesen Dienst. Die Antwort gilt als ungeprüft. Zusätzliche Felder oder unzulässige Aktionen führen zum Abbruch. Ein syntaktisch korrekter Entwurf kann fachlich falsch sein. Die [Modellprobe](modellprobe.md) und die menschliche Prüfung je Anwendungsfall bleiben erforderlich.

[Serverregeln](../server/authoring.ts) · [API-Vertrag](../server/openapi-lab.json) · [Negativtests](../server/authoring.test.ts)
