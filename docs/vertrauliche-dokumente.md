# Vertrauliche Dokumente

Laborablauf mit synthetischen Daten, etwa für psychotherapeutische Unterlagen. Der Bereich gilt für Dateien einer Patientenakte. Psychotherapeutische Formulare und Sitzungsdokumentation behalten ihre eigenen Modulrechte. Ein Recht in einem Bereich erteilt keine Freigabe für den anderen.

## Zugriff einrichten und prüfen

Die Praxisleitung hat beide Rechte. Behandlung, Empfang und technische Administration erhalten sie nicht automatisch. Für berechtigte Personen unter der Rollenverwaltung eine eigene Rolle anlegen und gezielt zuweisen. Die zusätzlich benötigten allgemeinen Akten- und Dokumentenrechte werden angezeigt und mit der Rolle vergeben.

| Recht | Wirkung im vertraulichen Bereich |
| --- | --- |
| `core.documents.confidential.read` | Freigegebene Dateien auflisten, durchsuchen, anzeigen und herunterladen |
| `core.documents.confidential.write` | Zusätzlich aufnehmen, offene Prüfungen sehen, prüfen, zurückweisen und neue Versionen anlegen |

Ein allgemeines Schreibrecht zusammen mit vertraulichem Leserecht berechtigt weiterhin ausschließlich zum Lesen freigegebener vertraulicher Fassungen. Die aktuellen Aktenzuordnungen und Vertretungsfristen gelten auch hier. Bei einer geänderten Berechtigung erlischt die betroffene Sitzung. Bereits heruntergeladene Kopien liegen außerhalb der Zugriffskontrolle der Anwendung.

## Datei ablegen

1. Zielakte und Geburtsdatum prüfen. Unter **Dokumente → Hochladen** die Datei wählen. Vor **In Quarantäne aufnehmen** ausdrücklich **Dokumentbereich → Vertraulich** auswählen. Vorausgewählt ist die allgemeine Ablage. Fehlt die Auswahl, die Datei nicht aufnehmen und die Zuständigkeit klären.
2. Die Kennzeichnung **Vertraulich** und die Zielakte prüfen. Das [Eingangsverfahren für Dokumente](dokumente.md) durchführen. Erst nach Freigabe erscheint die Fassung für Personen mit vertraulichem Leserecht. Allgemeine Automationen für „Dokument abgelegt“ erzeugen aus dieser Freigabe weder Aufgaben noch Hinweise.
3. **Neue Version** übernimmt den Bereich der Vorgängerfassung. Der Server weist jeden Wechsel innerhalb einer Versionskette ab. Nur die Praxisleitung kann eine einzelne Fassung neu zuordnen. In der neuen Akte beginnt sie mit unverändertem Schutz als eigene Serie in Quarantäne. Die übrigen Versionen bleiben in der bisherigen Akte. Der Prüfverlauf ist der Praxisleitung vorbehalten.
4. Für den Prüflauf ein zweites Konto mit der Rolle Behandlung verwenden. Datei und Fundstellen dürfen dort auch bei bekannter Dokumentkennung nicht abrufbar sein. Nach Zuweisung eines reinen Leserechts darf dieses Konto erst freigegebene Fassungen sehen. Nach Entzug und Neuanmeldung den Abruf erneut prüfen.

**Wichtig** Die Software klassifiziert Inhalte nicht automatisch. Bestehende allgemeine Dokumente bleiben allgemein. Eine nachträgliche Umstufung steht nicht zur Verfügung. Bei einem Fehler im Eingang die ausstehende Datei zurückweisen und korrekt neu aufnehmen. Wurde eine Datei bereits allgemein freigegeben, den Vorfall prüfen und die organisatorischen Schutzmaßnahmen einleiten. Eine neue vertrauliche Datei hebt die frühere Freigabe nicht auf.

## Suche, Kopien und Übernahme

- Die [Aktensuche und die optionale Texterkennung](suche.md) beachten dieselben Rechte. Die Texterkennung erfordert zusätzlich die gesonderte Freigabe für lokale KI und eine Bestätigung je Datei und Seite. Es gibt keine automatische Übernahme in die Behandlung. Allgemeine Nachträge können nur auf Akteneinträge verweisen.
- Die Vorschau einer Aktenkopie und die Ausgabe werden insgesamt verweigert, wenn für eine enthaltene, noch nicht zurückgewiesene Datei das vertrauliche Leserecht fehlt. Berechtigte prüfen die im Umfang markierten Fassungen einzeln. Eine ausgelassene Fassung ergibt eine Teilkopie. Der Schutz der heruntergeladenen Datei und die Prüfung vor Weitergabe bleiben erforderlich.
- Beim manuellen Upload über `POST /api/v1/patients/:id/documents` dient `?scope=confidential` der vertraulichen Ablage. Ohne Angabe ist ein neuer Vorgang allgemein. Bei `previousId` ohne Bereich gilt der Vorgänger. Im Übernahmeformat erhält jede vertrauliche Zeile der Art `document` das zusätzliche JSON-Feld `"scope": "confidential"`. Die Übernahme prüft den Bereich auch beim wiederholten Abgleich. Übernommene Dokumente bleiben zunächst in Quarantäne.
- Der vollständige Praxisausstieg der Leitung enthält auch den vertraulichen Bestand. Im unabhängigen Leser ist die Quelle in diesem Fall ein Objekt mit `scope` und `value`. Die Entscheidungshistorie trägt dieselbe Zuordnung. Das Archiv außerhalb der App entsprechend schützen.

## Technische Grenzen

Der Bereich ist ein gemeinsames Berechtigungsprofil für alle entsprechend markierten Unterlagen innerhalb der jeweils zugänglichen Akten. Es gibt keine individuelle Freigabeliste pro Datei. Freitext, den eine berechtigte Person außerhalb dieses Bereichs manuell eingibt, fällt unter die Rechte des jeweiligen Ziels.

Die verschlüsselte Quellenangabe bindet Bereich, Akte, Dokument, Prüfstatus und Revision aneinander. Eine sichtbare Formatkennung ermöglicht die Vorfilterung bereits in PostgreSQL. Eine entfernte oder falsche Kennung verhindert das gültige Entschlüsseln. Die bisherige Datenbankstruktur und das Format allgemeiner Dateien bleiben erhalten. App, Schlüsselwechsel und Ausstiegswerkzeuge in derselben unterstützenden Fassung verwenden. Vor einem Rückwechsel auf eine ältere Fassung den vorherigen gesicherten Stand berücksichtigen.

Im Änderungsprotokoll bleiben Zeitpunkt, handelnde Person und Art des Vorgangs nachvollziehbar. Ohne vertrauliches Leserecht blendet die Ansicht für vertrauliche Ereignisse Patienten- und Objektkennungen aus und liefert bei personenbezogener Filterung keine zugehörigen Ereignisse.
