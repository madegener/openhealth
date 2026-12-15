# Kontingentliste für Psychotherapie und weitere Kontingentmodule

Die Liste verbindet den aktuellen Antragsstand mit dem zugehörigen Kontingent. Eine Zeile steht für einen Antrag. Eine ältere Serie ohne Antragsverweis erscheint separat als **Altserie**. Das System ordnet solche Serien auch bei gleichem Namen und Datum keinem Antrag automatisch zu.

## Wer sieht was?

Das Modul muss aktiv sein und das Profil `quotaSeries` unterstützen. Bei einem alten Modul ohne dieses Profil ist zuerst die gesondert bestätigte Aktualisierung erforderlich. Auch bei vorhandenen Daten braucht das jeweilige Konto die passenden Rechte.

| Zugriff | Sichtbarer Umfang |
| --- | --- |
| Patienten- und Aktenleserecht mit allen vier Leserechten für Antrag, Antragsstand, Kontingent und Kontingentänderung | Name und Geburtsdatum, Verfahren, Stand und Datum des Antrags, Wiedervorlage, bewilligte Menge nach Änderungen und Prüftermin |
| Zusätzlich Leserecht für Sitzung, Bericht **und** Abschluss | Nutzung, Rest, Zahl der Sitzungen, klinischer Abschluss und Hinweis auf einen fehlenden aktuellen Abschlussbericht |
| Nur ein Teil der drei klinischen Rechte | Gleiche Liste wie für die Verwaltung, sofern alle vier Verwaltungsleserechte vorliegen |
| Unvollständige Verwaltungsrechte | Kein Zugriff auf die Liste |

Die Liste zeigt keine Freitexte aus Notizen, Begründungen oder Berichten, keine Verfassernamen, keine Sitzungsdaten und keine Kontakt- oder Versicherungsangaben. Konten mit Team- oder Vertretungsbeschränkung sehen ausschließlich ihre aktuell freigegebenen Akten. Dieselbe Grenze gilt für Suchtreffer, Anzahlen und Filter. Rollenänderungen und der Widerruf von Zuordnungen erfordern eine erneute Anmeldung.

**Warum ein Prüftermin nach einem Abschluss sichtbar bleiben kann.** Die Verwaltung sieht den hinterlegten Prüftermin des Kontingents, solange er in den Verwaltungsdaten steht. Sein Verschwinden würde auf einen klinischen Abschluss oder Abbruch schließen lassen. Nur in der vollständigen klinischen Ansicht entfällt ein solcher Termin nach dem Ende der Serie. Eine administrative Wiedervorlage ist daher für sich allein kein Beleg für einen offenen Behandlungsfall.

## Termine und Filter

Für einen Antrag zählt die Wiedervorlage des jüngsten wirksamen Antragsstands. Ein neuer Stand ohne Wiedervorlage löscht die bisherige Frist aus der Liste. Nach Bewilligung oder Ablehnung entfällt sie. Für eine Serie gilt der Prüftermin des Kontingents. Ältere Module und Einträge ohne diese optionalen Felder erhalten keine erfundenen Termine.

| API-Filter | Eingeschlossene Zeilen |
| --- | --- |
| `all` | Alle sichtbaren Treffer |
| `due` | Wiedervorlage oder Prüftermin bis einschließlich heute |
| `today` | Wiedervorlage oder Prüftermin genau heute |
| `pending` | In Vorbereitung oder eingereicht |
| `approved` | Bewilligt und noch ohne Kontingent |
| `rejected` | Abgelehnt |
| `open` | Klinisch offene Serien |
| `low` | Offene Serien mit höchstens zwei verbleibenden Einheiten, einschließlich null |
| `report` | Offene Serie mit null Rest und ohne aktuellen Abschlussbericht |
| `closed` | Abgeschlossene und abgebrochene Serien |

Die letzten vier Filter und ihre Zähler sind der vollständigen klinischen Ansicht vorbehalten. Ein Abschlussbericht gilt nur als aktuell, wenn seit seiner Erfassung kein weiterer Eintrag zur Serie hinzugekommen ist. Ein Abbruch ohne Bericht erzeugt keinen offenen Berichtshinweis. Der Hinweis und die Grenze von zwei Einheiten dienen der lokalen Arbeitsplanung. Sie bilden keine Kostenträgerregel ab.

Der Kalendertag richtet sich nach Europe/Berlin. Die Liste sortiert anstehende Termine zuerst, beginnend mit dem ältesten. Bei Gleichstand folgen das Datum des Antragsstands und die stabile Kennung. Zeilen ohne Termin stehen am Ende. Eine Altserie nutzt als Datum den Beginn des Kontingents.

## API v1 und Gegenprobe

Die Anmeldung folgt der normalen Anwendungssitzung. `GET /api/v1/modules/:id/quota-board` akzeptiert `filter`, `offset` ab 0 und `limit` von 1 bis 100. Ohne Angaben liefert die API die ersten 50 Zeilen über alle Filter. Personenbezogene Suche ausschließlich im JSON-Rumpf von `POST /api/v1/modules/:id/quota-board/search` übergeben. So bleiben die Suchwörter aus der URL. Ein rein synthetisches Beispiel ist

```json
{"q":"Emil Übungsfall","filter":"due","offset":0,"limit":25}
```

Die Suche prüft alle Wörter auf Teiltreffer in Vorname, Nachname, Geburtsdatum im ISO-Format und angezeigter Bezeichnung. Bis 100 Zeichen sind möglich. `counts` enthält die Zähler aller berechtigten Filter nach Berücksichtigung der Suche. `total` ist die Zahl zum gewählten Filter vor der Seitenauswahl. `items` enthält die angeforderte Seite. Der gemeinsame [Datenvertrag](../shared/quota-board.ts) beschreibt die Felder.

Das Zugriffsprotokoll nennt die Modulkennung und `quota.board.viewed` oder `quota.board.clinical.viewed`. Es speichert dabei weder Suchwörter noch Namen, Fallkennungen oder Ergebniszahlen.

Für die [automatisierte Gegenprobe](../server/modules/quota-board.test.ts) eine eigene PostgreSQL-Testdatenbank in `TEST_DATABASE_URL` hinterlegen und im Projektordner `node --import tsx --test server/modules/quota-board.test.ts` ausführen. Die Tests erzeugen ausschließlich synthetische Akten in eigenen Wegwerfschemata und vergleichen unter anderem die Verwaltungsansicht vor und nach klinischem Abschluss oder Abbruch.
