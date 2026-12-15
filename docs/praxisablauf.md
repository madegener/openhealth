# Praxisablauf Physiotherapie

Diese Übung ergänzt [Tag 6 der Generalprobe](generalprobe.md) und den [Fall aus Kapitel 06](../ROADMAP.md#06-version-04--sechs-einheiten-physiotherapie). Die Leitung legt zwei getrennte Testakten an. Zwei Personen prüfen den Ablauf unabhängig voneinander, eine am Desktop und eine am Tablet. Die Anwendung kennt die angegebenen Prüfkürzel. Ob unterschiedliche Personen und reale Geräte beteiligt waren, muss die Praxis belegen.

## Vorbereiten

1. Einen getrennten Testbestand mit ausschließlich erfundenen Daten verwenden. Die Übung legt dauerhafte Datensätze an. Vorhandene Aufgabenregeln können ausgelöst werden. Inventar und Mengenabgleich vor der Übung abschließen oder den Zuwachs berücksichtigen.
2. Unter **Module** die lokale Physiotherapie 1.1.0 aktivieren. Vier separate Konten für Praxisleitung, Empfang, Behandlung und eine [befristete Vertretung](vertretung.md) einrichten. Für den kompletten Ablauf die reguläre Testinstallation mit Keycloak verwenden. Die vereinfachte Demo bleibt bei der Pilotprüfung gesperrt.
3. Als Leitung **Generalprobe → Praxisablauf → Durchlauf anlegen** öffnen. Bei einem vorhandenen Protokoll den passenden Durchlauf wählen oder **Neuer Durchlauf** verwenden. Standort, führendes Verfahren, Geräte und Browser benennen. In der lokalen Probe ausschließlich die Laborkonfiguration beschreiben.
4. **Desktop** wählen, **Übungsakte anlegen** anklicken, ein Prüfkürzel wie `P01` eingeben und den Testbestand bestätigen. Für **Tablet** ein zweites Kürzel vergeben. Das Kürzel besteht aus 2 bis 16 Buchstaben A–Z, Ziffern oder Bindestrichen. Die Anwendung erzeugt je Gerät eine eigene Akte „Maja Testfall-…“ mit einer Kontrollserie B über drei Einheiten. Die angezeigte Endung zum Auffinden der richtigen Testakte verwenden. Bestehende Akten lassen sich hier nicht einhängen.

## Den Fall zweimal unabhängig durchführen

Die Leitung öffnet die Übungsakte über den direkten Link. Die übrigen Rollen finden sie mit **Strg + K** über die Kennung. Im Reiter **Physiotherapie** die [Verordnung und Termine](physiotherapie.md) bearbeiten. Ein zweites Gerät braucht freie Zeitfenster oder andere Räume und Behandelnde.

| Schritt | Aufgabe im Testbestand | Kontrolle |
| --- | --- | --- |
| 1 | Empfang wählt **Verordnung anlegen** und legt A mit sechs Einheiten an. | A und die vorhandene B sind getrennt. |
| 2 | In A sechs wöchentliche Termine mit Raum und derselben behandelnden Person buchen. Die Termine und das frühere Verordnungsdatum so wählen, dass alle Einheiten schon dokumentiert werden können. | Sechs ursprüngliche Termine |
| 3 | Das eingeteilte Behandlungskonto dokumentiert Ziel, Verlauf und Übung der ersten Sitzung. Nachweis bestätigen, gespeicherten Stand prüfen. | 1 von 6, ohne Doppelung |
| 4 | Empfang sagt den zweiten Termin ab und erstellt über **Ersatztermin** einen verknüpften Termin für die Vertretung. | Eine Absage, sechs aktive Termine |
| 5 | Leitung gewährt der Vertretung zeitlich begrenzt Zugriff auf genau diese Akte. Die Vertretung dokumentiert den Ersatztermin selbst. | 2 von 6, Freigabe zur Eingabezeit |
| 6 | An der Ersatzsitzung unter **Berichtigen oder ergänzen** einen Nachtrag zur Übung speichern. Original separat lesen. | Nachtrag mit Bezug zur Ersatzsitzung |
| 7 | Die Leitung beendet die Freigabe. Mit dem Vertretungskonto den tatsächlichen Entzug prüfen. | Keine aktive oder künftige Freigabe für diese Kombination |
| 8 | Behandlung erfasst Übungsplan, Zwischenbefund und die übrigen vier Sitzungen. Fehlende Nachweise ergänzen. | Sechs Sitzungen |
| 9 | Bericht schreiben, Leistungsliste kontrollieren und A regulär abschließen. | 6 von 6 bestätigt, kein offener oder zusätzlicher Kontakt |
| 10 | Kontrollserie B erneut prüfen. | Drei verordnete Einheiten, keine Termine, Warteplätze, Nachträge oder verknüpften Einträge |

## Auswerten

Die Leitung öffnet **Generalprobe → Praxisablauf** und wählt **Stand prüfen**. Der Server liest die verknüpften Nachweise erneut. Der Prüfstand enthält Kennungen, Zähler und Kriterien. Texte aus der Sitzungsdokumentation werden nicht in die Auswertung kopiert. Ein grünes Kriterium belegt allein den gespeicherten Zustand. Das Team prüft zusätzlich die fachliche Richtigkeit, Reihenfolge, Wiederholung nach Verbindungsabbruch, Sperre des zweiten Kontos und das Ausbleiben externer Übermittlungen.

Dauer vom Beginn der Verordnung A bis zur Prüfung von B in vollen Minuten erfassen. Jede Schaltflächenbetätigung, abgeschlossene Feldänderung und ausgeführte Tastaturaktion einfach zählen. Keine Tastenfolgen oder Feldinhalte aufzeichnen. Nach zehn erfüllten Kriterien **Ergebnis bestätigen** wählen. Prüfdauer, Aktionszahl und beide Erklärungen eintragen. Das System misst diese Angaben nicht automatisch. Die Praxisleitung protokolliert sie je Gerät mit Zeit und Konto.

Ein neu begonnener Praxisablauf bleibt für die Pilotsimulation offen, bis beide Gerätestände bestätigt sind. Relevante Änderungen etwa an Terminen, Nachträgen oder Vertretungsrechten erfordern eine erneute Prüfung. Der Server kontrolliert das auch beim Abruf des Berichts und bei der Pilotprüfung. Alte Bestätigungen bleiben in der Historie der Übung verfügbar. Mit geändertem Softwarestand oder geänderten Modulen einen neuen Durchlauf beginnen. Eine vorab abgeschlossene Übung ersetzt keinen der anderen Prüfpunkte.

## Abweichungen und Nachtests

Über **Abweichung erfassen** den Schritt, die beobachtete Häufigkeit, den Befund, das erwartete Ergebnis, die Einstufung, die Wiederholungsschritte und die Zuständigkeit festhalten. Gleiche Beobachtungen vor dem Eintrag zusammenzählen. Die Angabe bleibt beim Nachtest erhalten. Keine Namen, Akteninhalte oder Zugangsdaten eintragen.

Die drei häufigsten Beobachtungen stehen bei der Übung und in der Druckfassung. Bei Gleichstand entscheidet die Einstufung, dann die Erfassungsreihenfolge. Alle offenen Befunde bleiben relevant. Unter **Befunde** nach dem tatsächlichen Nachtest Datum, Prüfkürzel und Ergebnis eintragen. Unter **Protokoll** stehen die geschützte Auswertung zum lokalen Speichern als JSON und die HTML-Druckfassung bereit. Die heruntergeladenen Dateien selbst sind unverschlüsselt und gehören in einen zugriffsgeschützten Ablageort.

Die [automatisierte Browserprobe](../scripts/physio-browser.mjs) nutzt getrennte temporäre Datenbanken auf Schemaebene und vier Konten je Format. Sie ersetzt weder den unabhängigen Praxisversuch noch die Entscheidung über einen Pilotbetrieb.
